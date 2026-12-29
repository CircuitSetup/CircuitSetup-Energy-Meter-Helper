"""Production websocket workflow adapter over the existing backend owners."""

from __future__ import annotations

import asyncio
import logging
import re
from collections import Counter
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from hashlib import sha256
from http.cookies import SimpleCookie
from statistics import pstdev
from threading import RLock
from time import monotonic
from typing import Any, Literal, cast
from uuid import uuid4

from aioesphomeapi import APIConnectionError
from aioesphomeapi.model import build_device_unique_id
from aiohasupervisor import SupervisorNotFoundError, SupervisorResponseError
from aiohasupervisor.models import AddonState as SupervisorAddonState
from aiohasupervisor.models.addons import InstalledAddonComplete
from aiohasupervisor.models.ingress import CreateSessionOptions
from aiohttp import hdrs
from homeassistant.components.hassio import get_supervisor_client
from homeassistant.components.hassio import handler as hassio_handler
from homeassistant.components.hassio.const import (
    DOMAIN as HASSIO_DOMAIN,
)
from homeassistant.components.hassio.const import (
    X_HASS_SOURCE,
    X_INGRESS_PATH,
)
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady, HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.hassio import is_hassio

try:
    from homeassistant.components.http.const import DATA_SUPERVISOR_USER  # type: ignore[attr-defined]
except ImportError:
    from homeassistant.components.hassio.const import (
        DATA_HASSIO_SUPERVISOR_USER as DATA_SUPERVISOR_USER,
    )

from .calibration_engine import (
    CalibrationEngine,
    CalibrationResult,
    CalibrationState,
    CalibrationTimingPolicy,
    InterruptedGainRecoveryError,
    OffsetCalibrationResult,
    OffsetCalibrationState,
)
from .config_document import ESPHomeConfigDocument
from .config_mutator import (
    ConfigMutationError,
    CTChangeRequest,
    _read_phase_channel_states,
    build_calibration_preparation_mutation,
    calibration_preparation_capability_from_document,
    package_capabilities_from_document,
    package_options_from_document,
)
from .config_transaction import (
    ConfigTransactionManager,
    ConfigTransactionState,
    ReconnectEvidence,
    TransactionEvidenceCode,
)
from .const import (
    CONF_INSPECTION_ADMISSION,
    DOMAIN,
    ESPHOME_DEVICE_BUILDERS,
    METER_UPDATE_INTERVALS,
)
from .ct_catalog import REPORTING_MULTIPLIERS, CTPresetCatalog
from .ct_inventory import CTInventory
from .device_builder import (
    DeviceBuilderClient,
    ESPHomeConfigSnapshot,
    _wait_for_owned_cleanup,
)
from .entity_binding import (
    MeterBinding,
    OffsetControlStatus,
    bind_meter,
    bind_native_meter,
)
from .entity_catalog import EntityCatalog
from .entity_estimator import (
    estimate_configuration_impact,
    summarize_configuration_totals,
)
from .esphome_api import ESPHomeApiSession
from .log_parser import LogEvidenceError, MeterCommunicationError
from .meter_config_mutator import (
    build_meter_configuration_mutation,
    expected_meter_entity_evidence,
    validate_generated_total_sensor_ids,
)
from .meter_configuration import AutomaticTotalSettings, MeterConfigurationRequest
from .meter_inventory import (
    MeterConfigurationInventory,
    _source_aware_automatic_candidates,
    suppress_duplicate_automatic_totals,
)
from .models import (
    MeterTopology,
    StoredCTSelection,
    StoredInterruptedSession,
    canonical_mac,
)
from .offset_readiness import (
    OffsetReadinessResult,
    OffsetReadinessStage,
    async_check_offset_readiness,
)
from .offset_recovery import (
    FIRST_CALIBRATION_CONFIGURATION,
    ZERO_OFFSETS,
    OffsetRecovery,
    OffsetRecoveryRecord,
    _allowed_observation_sources,
    _validate_source,
    source_offset_cs_pins,
    source_offset_snapshots,
)
from .preflight import PreflightResult, async_preflight
from .provisioning import (
    DiscoveredDevice,
    ExistingDeviceCandidate,
    ProvisioningCoordinator,
    _project_name,
    _project_version,
    device_builder_status,
    existing_device_candidate,
)
from .session_manager import CalibrationBusyError, SessionManager
from .state_tracker import SensorSampleWindow
from .store import (
    CalibrationSourceAuthority,
    HelperStore,
    StoredMeterConfiguration,
    TotalsMigrationRecord,
)
from .topology import (
    TopologyMismatchError,
    TopologyParseError,
    is_supported_project,
    package_graph_owner_is_official,
    topology_from_config,
    topology_from_inspection,
    topology_from_native,
    verified_voltage_reference_fingerprint,
    voltage_reference_topology_from_legacy,
)
from .total_graph import (
    AutomaticTotalCandidate,
    automatic_total_candidates,
    native_total_sources,
    plan_total_graph,
    resolve_automatic_totals,
    stale_automatic_total_settings,
)
from .voltage_transformer_catalog import VoltageTransformerCatalog

_LOGGER = logging.getLogger(__name__)

DEFAULT_HANDLE_TTL = 15 * 60.0
CalibrationPlan = Literal["standard", "full"]
MAX_HANDLE_TTL = 60 * 60.0
MAX_PLAN_HANDLES = 8
MAX_INSPECTION_HANDLES = 8
_INGRESS_ENTRY_PREFIX = "/api/hassio_ingress/"
_INGRESS_SESSION_COOKIE = "ingress_session"
_SUPERVISOR_TOKEN = re.compile(r"[A-Za-z0-9_-]{1,256}\Z", re.ASCII)
_OFFSET_FIELDS_BY_STAGE = {
    1: frozenset(("offset_voltage", "offset_current")),
    2: frozenset(("offset_active_power", "offset_reactive_power")),
}


def _configured_offset_targets(
    entries: tuple[tuple[str | None, str], ...], board_count: int,
) -> tuple[tuple[int, int], ...]:
    targets = []
    for board in range(board_count):
        chips = {
            _instance_id_for_channel(board * 6 + 1),
            _instance_id_for_channel(board * 6 + 4),
        }
        for stage, names in _OFFSET_FIELDS_BY_STAGE.items():
            owners = {owner for owner, field in entries if field in names}
            if None in owners or chips & owners:
                targets.append((board, stage))
    return tuple(targets)


def _completed_configured_offset_targets(
    nonzero_entries: tuple[tuple[str | None, str], ...],
    phase_entries: tuple[tuple[str | None, str, str], ...],
    board_count: int,
) -> tuple[tuple[int, int], ...]:
    nonzero = set(nonzero_entries)
    configured = set(phase_entries)
    targets = []
    for board in range(board_count):
        chips = (
            _instance_id_for_channel(board * 6 + 1),
            _instance_id_for_channel(board * 6 + 4),
        )
        for stage, names in _OFFSET_FIELDS_BY_STAGE.items():
            if all(
                any((chip, field) in nonzero for field in names)
                and all((chip, phase, field) in configured for phase in ("a", "b", "c") for field in names)
                for chip in chips
            ):
                targets.append((board, stage))
    return tuple(targets)


def _configured_current_sensors(
    catalog: EntityCatalog,
    substitutions: Mapping[str, str],
    channels: set[int],
) -> dict[int, Any]:
    """Resolve only configured public CT readings with strict native identity."""
    current_sensors: dict[int, Any] = {}
    used_object_ids: set[str] = set()
    used_raw_keys: set[tuple[str, int, int]] = set()
    for channel in sorted(channels):
        configured_name = substitutions.get(f"ct{channel}_name")
        if not isinstance(configured_name, str) or not configured_name:
            raise WorkflowCapabilityUnavailable(
                f"configured CT{channel} name is unavailable"
            )
        expected_name = f"{configured_name} Amps"
        named = tuple(
            entity
            for entity in catalog.by_name(expected_name)
            if entity.kind == "sensor"
        )
        if len(named) != 1:
            reason = "missing" if not named else "ambiguous"
            raise WorkflowCapabilityUnavailable(
                f"configured CT{channel} current reading is {reason}"
            )
        entity = named[0]
        if entity.unit != "A":
            raise WorkflowCapabilityUnavailable(
                f"configured CT{channel} current reading has the wrong unit"
            )
        if len(catalog.by_object_id("sensor", entity.object_id)) != 1:
            raise WorkflowCapabilityUnavailable(
                f"configured CT{channel} current reading has a duplicate object ID"
            )
        if entity.object_id in used_object_ids or entity.raw_key in used_raw_keys:
            raise WorkflowCapabilityUnavailable(
                f"configured CT{channel} current reading is reused"
            )
        used_object_ids.add(entity.object_id)
        used_raw_keys.add(entity.raw_key)
        current_sensors[channel] = entity
    return current_sensors


def _configured_enabled_channels(
    document: ESPHomeConfigDocument, topology: MeterTopology
) -> set[int]:
    """Read Helper-owned unused-channel state from the authoritative YAML."""
    try:
        options = package_options_from_document(document, topology)
        states = _read_phase_channel_states(
            document.content,
            topology,
            document.substitutions,
            options["power_quality"],
        )
    except (ConfigMutationError, ValueError) as error:
        raise WorkflowCapabilityUnavailable(
            "configured CT phase ownership is unavailable"
        ) from error
    return {
        channel
        for channel in range(1, topology.ct_count + 1)
        if states.get(channel) is None or states[channel].enabled
    }
def _existing_circuit_suggestions(
    configuration: MeterConfigurationRequest,
    existing: frozenset[frozenset[int]],
    previous: tuple[AutomaticTotalSettings, ...] = (),
) -> tuple[MeterConfigurationRequest, tuple[AutomaticTotalCandidate, ...]]:
    """Hide duplicate suggestions and disable their implicit graph defaults."""
    candidates = automatic_total_candidates(configuration)
    enabled = {item.candidate_id for item in configuration.automatic_totals if item.enabled}
    hidden = tuple(item for item in candidates
        if frozenset(source.channel for source in item.sources) in existing
        and item.candidate_id not in enabled)
    hidden_ids = {item.candidate_id for item in hidden}
    configured = {item.candidate_id for item in configuration.automatic_totals}
    saved_outputs = {item.candidate_id: item.outputs for item in previous}
    saved_names = {item.candidate_id: item.name for item in previous}
    return replace(configuration, automatic_totals=(*configuration.automatic_totals, *(
        AutomaticTotalSettings(item.candidate_id, False, saved_outputs.get(item.candidate_id, item.recommended_outputs), saved_names.get(item.candidate_id))
        for item in hidden if item.candidate_id not in configured
    ))), tuple(item for item in candidates if item.candidate_id not in hidden_ids)


def _analyzer_circuit_channels(
    hass: HomeAssistant, device_id: str, inventory: MeterConfigurationInventory,
) -> frozenset[frozenset[int]]:
    """Match Analyzer sources to native ESPHome CT entities, never HA display names."""
    entries = hass.config_entries.async_entries("circuitsetup_energy_analyzer")
    if not entries:
        return frozenset()
    names = {
        f"{ct.name} {suffix}": ct.channel
        for ct in inventory.ct_inventory.channels
        for suffix in ("Watts", "Amps", "VA", "VAR", "Power Factor", "Phase Angle", "Peak A")
    }
    registry = er.async_get(hass)
    channels = {
        entity.entity_id: names[entity.original_name]
        for entity in er.async_entries_for_config_entry(registry, device_id)
        if entity.platform == "esphome" and entity.original_name in names
    }
    existing = set()
    for entry in entries:
        circuits = entry.options.get("circuits", entry.data.get("circuits", ()))
        groups = [entry.options.get("mains_source_entities", entry.data.get("mains_source_entities", ()))]
        if isinstance(circuits, (list, tuple)):
            groups.extend(
                [sensor.get("entity_id") for sensor in circuit.get("sensors", ())
                 if isinstance(sensor, Mapping) and sensor.get("role") not in ("voltage", "frequency")]
                for circuit in circuits if isinstance(circuit, Mapping)
                and isinstance(circuit.get("sensors", ()), (list, tuple))
            )
        for sources in groups:
            if isinstance(sources, (list, tuple)):
                sources = [source for source in sources if not (
                    isinstance(source, str) and source not in channels
                    and (entity := registry.async_get(source)) is not None
                    and entity.original_device_class in ("voltage", "frequency")
                )]
            if isinstance(sources, (list, tuple)) and sources and all(
                isinstance(source, str) and source in channels for source in sources
            ):
                existing.add(frozenset(channels[source] for source in sources))
    return frozenset(existing)


def _public_sample_window(window: SensorSampleWindow) -> dict[str, Any]:
    """Expose only bounded measurement evidence needed by the browser."""
    return {
        "samples": window.values,
        "mean": window.mean,
        "standard_deviation": pstdev(window.values),
        "range_percent": window.range_percent,
    }


def _instance_id_for_channel(channel: int) -> str:
    board = (channel - 1) // 6
    group = ((channel - 1) % 6) // 3 + 1
    return f"meter_main{group}" if board == 0 else f"addon{board}_{group}"


def _native_project_name(device: DiscoveredDevice) -> str | None:
    return device.project_name if device.project_name != "unknown" else None


class WorkflowCapabilityUnavailable(RuntimeError):
    """A required external runtime owner is genuinely absent."""


class OffsetTablesUnavailable(WorkflowCapabilityUnavailable):
    """Fresh diagnostics did not supply complete tables for a safe offset backup."""


class OffsetDiagnosticsIncomplete(WorkflowCapabilityUnavailable):
    """Fresh offset diagnostics ended before the selected chips were proven."""


class OffsetChipIdentityUnavailable(WorkflowCapabilityUnavailable):
    """The authoritative source could not establish the selected chip mapping."""


class WorkflowHandleError(KeyError):
    """A server-issued plan or session handle is stale, foreign, or expired."""


@dataclass(slots=True)
class _PlanHandle:
    plan_id: str
    device_id: str
    mac: str
    topology: MeterTopology
    snapshot: ESPHomeConfigSnapshot
    inventory: MeterConfigurationInventory
    expires_at: float
    issued_total_candidate_ids: set[str] = field(default_factory=set)
    existing_circuit_channels: frozenset[frozenset[int]] = frozenset()

    def display_binding(
        self, catalog: EntityCatalog, document: ESPHomeConfigDocument
    ) -> MeterBinding | None:
        """Corroborate configured names when the meter exposes calibration controls."""
        try:
            return bind_meter(catalog, self.topology,
                {key: scalar.value for key, scalar in document.substitutions.items()},
                enabled_channels={item.channel for item in self.inventory.configuration.channels if item.enabled},
            )
        except ValueError:
            # Only independently identified channels are eligible without a binding.
            return None

    def scrub(self) -> None:
        self.snapshot = ESPHomeConfigSnapshot("expired.yaml", "", "0" * 64)
        self.issued_total_candidate_ids.clear()
        self.existing_circuit_channels = frozenset()


@dataclass(slots=True)
class _InspectionHandle:
    """Short-lived proof that an explicit legacy inspection passed."""

    device_id: str
    mac: str
    configuration: str
    source_sha256: str
    topology: MeterTopology
    expires_at: float

    def scrub(self) -> None:
        self.configuration = ""
        self.source_sha256 = "0" * 64


@dataclass(frozen=True, slots=True)
class GainRecovery:
    target: Literal["voltage", "current"]
    target_id: str
    results: tuple[CalibrationResult, ...]


@dataclass(frozen=True, slots=True)
class SessionStatus:
    session_id: str
    device_id: str
    state: str
    safety_acknowledged: bool
    preflight: PreflightResult
    entity_role_counts: dict[str, int]
    calibration_sources: dict[str, str] = field(default_factory=dict)
    offset_capability: dict[str, str | None] = field(default_factory=dict)
    offset_disposition: str = "not_started"
    offset_boards: tuple[dict[str, Any], ...] = ()
    has_pending_calibration: bool = False
    calibration_plan: CalibrationPlan = "full"
    configured_offset_targets: tuple[tuple[int, int], ...] = ()
    has_pending_gain_calibration: bool = False
    gain_recovery: GainRecovery | None = None


@dataclass(slots=True)
class _SessionHandle:
    session_id: str
    device_id: str
    mac: str
    topology: MeterTopology
    configuration: str | None
    substitutions: dict[str, str]
    binding: MeterBinding
    preflight: PreflightResult
    calibration_sources: dict[str, str]
    expires_at: float
    safety_acknowledged: bool = False
    state: str = "safety_required"
    revision: int = 0
    active_task: asyncio.Task[Any] | None = None
    revoked: bool = False
    offset_results: dict[tuple[int, int], OffsetCalibrationResult] = field(
        default_factory=dict
    )
    offset_active: tuple[int, int] | None = None
    offset_skipped: bool = False
    calibrated_current_channels: set[int] = field(default_factory=set)
    pending_reporting_multipliers: dict[int, float] = field(default_factory=dict)
    meter_configuration: MeterConfigurationRequest | None = None
    configuration_sha256: str | None = None
    configuration_authoritative: bool = True
    configured_offset_targets: tuple[tuple[int, int], ...] = ()
    completed_configured_offset_targets: tuple[tuple[int, int], ...] = ()
    timing_policy: CalibrationTimingPolicy = field(
        default_factory=lambda: CalibrationTimingPolicy(5, 3)
    )
    calibration_plan: CalibrationPlan = "full"
    stock_offset_pending: bool = False
    offset_preparation_id: str | None = None
    offset_finalization_id: str | None = None
    gain_recovery: GainRecovery | None = None
    interrupted_gain_groups: frozenset[str] = frozenset()

    def status(self) -> SessionStatus:
        capability = getattr(self.binding, "offset_capability", None)
        boards: tuple[dict[str, Any], ...] = tuple(
            {
                "board_index": board_index,
                "stages": tuple(
                    {
                        "stage": stage,
                        "state": self._offset_stage_state(board_index, stage),
                    }
                    for stage in (1, 2)
                ),
            }
            for board_index in range(self.topology.board_count)
        )
        stage_states = tuple(
            stage["state"] for board in boards for stage in board["stages"]
        )
        if self.offset_skipped:
            disposition = "partial" if self.offset_results else "skipped"
        elif any(state in {"partial", "indeterminate"} for state in stage_states):
            disposition = "partial"
        elif stage_states and all(
            stage["state"] == "completed"
            for board in boards
            for stage in board["stages"]
        ):
            disposition = "completed"
        elif self.offset_active is not None or self.offset_results or self.completed_configured_offset_targets:
            disposition = "in_progress"
        else:
            disposition = "not_started"
        return SessionStatus(
            self.session_id,
            self.device_id,
            self.state,
            self.safety_acknowledged,
            self.preflight,
            {
                "references": sum(len(group.references) for group in self.binding.groups),
                "buttons": sum(len(group.buttons) for group in self.binding.groups),
                "voltage_sensors": sum(len(group.voltage_sensors) for group in self.binding.groups),
                "current_sensors": sum(item.current_sensor is not None for item in self.binding.channels),
            },
            dict(self.calibration_sources),
            {
                "status": (
                    capability.status.value
                    if capability is not None
                    else OffsetControlStatus.UNAVAILABLE.value
                ),
                "repair_reason": (
                    capability.repair_reason if capability is not None else None
                ),
            },
            disposition,
            boards,
            calibration_plan=self.calibration_plan,
            configured_offset_targets=self.configured_offset_targets,
            gain_recovery=self.gain_recovery,
        )

    def _offset_stage_state(self, board_index: int, stage: int) -> str:
        if self.offset_active == (board_index, stage):
            return "in_progress"
        result = self.offset_results.get((board_index, stage))
        if result is not None:
            if (
                result.state in {
                    OffsetCalibrationState.APPLIED_PENDING_RESTART_VERIFICATION,
                    OffsetCalibrationState.CAPTURED_PENDING_CONFIGURATION,
                }
            ):
                return "completed"
            return result.state.value
        if self.offset_skipped:
            return "skipped"
        return (
            "completed"
            if (board_index, stage) in self.completed_configured_offset_targets
            else "not_started"
        )

    def scrub(self) -> None:
        self.substitutions.clear()
        self.calibrated_current_channels.clear()
        self.pending_reporting_multipliers.clear()
        self.gain_recovery = None


def _ct_change_requests(
    changes: tuple[Mapping[str, Any], ...],
) -> tuple[CTChangeRequest, ...]:
    return tuple(
        CTChangeRequest(
            channel=int(change["channel"]),
            name=str(change["name"]),
            model_id=str(change["model_id"]),
            reporting_multiplier=float(change.get("reporting_multiplier", 1.0)),
            custom_gain_ct=(int(change["custom_gain_ct"]) if "custom_gain_ct" in change else None),
            custom_label=(str(change["custom_label"]) if "custom_label" in change else None),
            burden_output_acknowledged=bool(change.get("burden_output_acknowledged", False)),
        )
        for change in changes
    )


def _stored_reporting_multipliers(
    selections: tuple[StoredCTSelection, ...], config_sha256: str
) -> dict[int, float]:
    return {
        selection.channel: selection.reporting_multiplier
        for selection in selections
        if selection.config_sha256 == config_sha256
    }


def _selections_for_topology(
    selections: tuple[StoredCTSelection, ...], topology: MeterTopology
) -> tuple[StoredCTSelection, ...]:
    """Ignore persisted CT choices for boards no longer in the live config."""
    return tuple(selection for selection in selections if selection.channel <= topology.ct_count)


class LazyDeviceBuilder:
    """Connect the existing pinned client only when a Device Builder call is made."""

    def __init__(self, client: DeviceBuilderClient) -> None:
        self._client = client
        self._lock = asyncio.Lock()
        self._close_task: asyncio.Task[None] | None = None
        self._closed = False
        self._closing = False

    async def _ready(self) -> DeviceBuilderClient:
        if self._closed or self._closing:
            raise WorkflowCapabilityUnavailable("Device Builder is closing")
        if not self._client.connected:
            async with self._lock:
                if not self._client.connected:
                    try:
                        await self._client.async_connect()
                    except BaseException as error:
                        try:
                            await self._client.async_disconnect()
                        except BaseException as cleanup_error:  # noqa: BLE001
                            error.add_note(
                                "Device Builder connect cleanup failed with "
                                f"{type(cleanup_error).__name__}"
                            )
                        raise
        return self._client

    async def async_list_devices(self) -> dict[str, Any]:
        return await (await self._ready()).async_list_devices()

    async def async_get_config(self, configuration: str) -> ESPHomeConfigSnapshot:
        return await (await self._ready()).async_get_config(configuration)

    async def async_update_config(
        self, snapshot: ESPHomeConfigSnapshot, proposed_content: str
    ) -> None:
        await (await self._ready()).async_update_config(snapshot, proposed_content)

    async def async_import_device(self, import_data: dict[str, Any]) -> str:
        return await (await self._ready()).async_import_device(import_data)

    async def async_validate(self, configuration: str) -> Any:
        return await (await self._ready()).async_validate(configuration)

    async def async_compile(
        self, configuration: str, progress: Callable[[Any], None] | None = None
    ) -> Any:
        return await (await self._ready()).async_compile(configuration, progress)

    async def async_upload(
        self, configuration: str, progress: Callable[[Any], None] | None = None
    ) -> Any:
        return await (await self._ready()).async_upload(configuration, progress)

    async def async_restore_content(
        self,
        configuration: str,
        content: str,
        expected_current_sha256: str | None = None,
    ) -> None:
        await (await self._ready()).async_restore_content(
            configuration,
            content,
            expected_current_sha256=expected_current_sha256,
        )

    async def async_close(self) -> None:
        if self._closed:
            return
        task = self._close_task
        if task is None or (
            task.done() and (task.cancelled() or task.exception() is not None)
        ):
            if task is not None and task.done() and not task.cancelled():
                task.exception()
            self._closing = True
            task = self._close_task = asyncio.create_task(self._async_close_owned())
        caller_cancelled = await _wait_for_owned_cleanup(task)
        if caller_cancelled:
            raise asyncio.CancelledError

    async def _async_close_owned(self) -> None:
        async with self._lock:
            await self._client.async_disconnect()
            self._closed = True


class EntryWorkflow:
    """Own expiring browser handles while delegating all backend state changes."""

    def __init__(
        self,
        hass: HomeAssistant,
        provisioning: ProvisioningCoordinator,
        sessions: SessionManager,
        store: HelperStore,
        esphome_entry_id: str | None,
        api_session: ESPHomeApiSession | None,
        device_builder: LazyDeviceBuilder | None,
        *,
        handle_ttl: float = DEFAULT_HANDLE_TTL,
        clock: Callable[[], float] = monotonic,
        offset_recovery: OffsetRecovery | None = None,
    ) -> None:
        if not 1.0 <= handle_ttl <= MAX_HANDLE_TTL:
            raise ValueError("handle TTL must be between 1 and 3600 seconds")
        self._hass = hass
        self._provisioning = provisioning
        self._sessions_owner = sessions
        self._store = store
        self._offset_recovery = offset_recovery
        self._esphome_entry_id = esphome_entry_id
        self._api = api_session
        self._builder = device_builder
        self._ttl = handle_ttl
        self._clock = clock
        self._label_previews: dict[str, dict[str, Any]] = {}
        self._reading_tasks: set[asyncio.Task[None]] = set()
        self._plans: dict[str, _PlanHandle] = {}
        self._inspections: dict[str, _InspectionHandle] = {}
        self._sessions: dict[str, _SessionHandle] = {}
        self._session_guards: dict[str, RLock] = {}
        self._subscribers: dict[str, set[Callable[[SessionStatus], None]]] = {}
        self._session_cleanup_tasks: dict[str, asyncio.Task[None]] = {}
        self._cleaning_macs: dict[str, asyncio.Task[None]] = {}
        self._closed_sessions: set[str] = set()
        self._close_task: asyncio.Task[None] | None = None
        self._closing = False
        self.transactions: ConfigTransactionManager | None = None
        self._closed = False
        self._calibration = CalibrationEngine(
            sessions,
            self._async_persist_calibration_marker,
            persist_verified=store.async_finalize_verified_calibration,
            calibration_snapshot_reader=(
                self._async_optional_calibration_snapshot if device_builder is not None else None
            ),
            calibration_topology_resolver=(
                self._calibration_source_topology if device_builder is not None else None
            ),
            trusted_voltage_fingerprint_reader=(
                self._async_trusted_voltage_fingerprint
                if device_builder is not None
                else None
            ),
        )

    async def _async_persist_calibration_marker(
        self, mac: str, marker: StoredInterruptedSession | None
    ) -> None:
        previous = await self._store.async_get_interrupted_session(mac)
        if previous is not None and previous.state in {"gain_active", "flash_saved"}:
            if marker is None or marker.state not in {"gain_active", "flash_saved"}:
                return
            marker = replace(
                marker,
                changed_channels=tuple(sorted(set(previous.changed_channels) | set(marker.changed_channels))),
            )
        await self._store.async_save_interrupted_session(mac, marker)
        if marker is not None and marker.state in {"gain_active", "flash_saved"}:
            groups = frozenset(_instance_id_for_channel(channel) for channel in marker.changed_channels)
            for handle in self._sessions.values():
                if handle.mac == mac:
                    handle.interrupted_gain_groups = groups

    async def async_get_topology(
        self, device_id: str
    ) -> MeterTopology | dict[str, Any]:
        device = self._device(device_id)
        try:
            snapshot = await self._async_snapshot(device)
        except WorkflowCapabilityUnavailable:
            return topology_from_native(device.project_name)
        document = ESPHomeConfigDocument.parse(snapshot.content)
        topology = self._topology_from_document(
            document, device, snapshot.sha256, snapshot.configuration
        )
        return {
            "configuration_authoritative": snapshot.configuration_authoritative,
            "topology": topology,
            "package_options": package_options_from_document(document, topology),
            "package_capabilities": package_capabilities_from_document(
                document, topology
            ),
            "calibration_preparation": calibration_preparation_capability_from_document(
                document, topology
            ),
        }

    async def async_inspect_existing_meter(self, device_id: str) -> dict[str, Any]:
        """Inspect one selected ESPHome entry without touching the bound session."""
        candidate = self._inspection_candidate(device_id)
        entry = self._entry(device_id)
        builder = self._require_builder()
        listing = await builder.async_list_devices()
        status = device_builder_status(entry, listing, strict=True)
        configuration = status.configuration
        if configuration is None:
            raise WorkflowCapabilityUnavailable(
                "a unique Device Builder configuration is unavailable"
            )
        snapshot = await builder.async_get_config(configuration)
        if sha256(snapshot.content.encode()).hexdigest() != snapshot.sha256:
            raise WorkflowCapabilityUnavailable("configuration snapshot is untrusted")
        document = ESPHomeConfigDocument.parse(snapshot.content)
        try:
            preliminary = topology_from_inspection(
                document,
                native_project_name=candidate.project_name,
                physical_chip_count=None,
            )
        except (TopologyMismatchError, TopologyParseError) as error:
            raise WorkflowCapabilityUnavailable(
                "configuration topology cannot be safely corroborated"
            ) from error

        secondary = ESPHomeApiSession(self._hass, device_id)
        try:
            await secondary.async_connect()
            await secondary.async_check_meter_communication(preliminary.group_count)
        finally:
            await secondary.async_shutdown()
        try:
            topology = topology_from_inspection(
                document,
                native_project_name=candidate.project_name,
                physical_chip_count=preliminary.group_count,
            )
        except (TopologyMismatchError, TopologyParseError) as error:
            raise WorkflowCapabilityUnavailable(
                "configuration topology cannot be safely corroborated"
            ) from error
        self._prune_inspections()
        previous = self._inspections.pop(device_id, None)
        if previous is not None:
            previous.scrub()
        while len(self._inspections) >= MAX_INSPECTION_HANDLES:
            oldest_device_id = next(iter(self._inspections))
            oldest = self._inspections.pop(oldest_device_id)
            oldest.scrub()
        self._inspections[device_id] = _InspectionHandle(
            device_id,
            self._mac(device_id),
            configuration,
            snapshot.sha256,
            topology,
            self._deadline(),
        )
        return {
            "device": candidate,
            "configuration": configuration,
            "source_sha256": snapshot.sha256,
            "topology": topology,
            "package_options": package_options_from_document(document, topology),
            "package_capabilities": package_capabilities_from_document(
                document, topology
            ),
            "calibration_preparation": calibration_preparation_capability_from_document(
                document, topology
            ),
        }

    def transaction_device_identity(self, device_id: str) -> str:
        """Translate the browser's owned ESPHome entry handle to canonical MAC."""
        self._device(device_id)
        return self._mac(device_id)

    async def async_get_meter_configuration(self, device_id: str) -> dict[str, Any]:
        try:
            return await self._async_get_meter_configuration(device_id)
        except Exception:
            _LOGGER.exception("Meter configuration load failed for %s", device_id)
            raise

    async def _async_get_meter_configuration(
        self, device_id: str
    ) -> dict[str, Any]:
        device = self._device(device_id)
        mac = self._mac(device_id)
        snapshot = await self._async_snapshot(device)
        document = ESPHomeConfigDocument.parse(snapshot.content)
        topology = self._topology_from_document(
            document, device, snapshot.sha256, snapshot.configuration
        )
        ct_catalog = await self._hass.async_add_executor_job(CTPresetCatalog.load)
        voltage_catalog = await self._hass.async_add_executor_job(
            VoltageTransformerCatalog.load
        )
        selections = _selections_for_topology(
            await self._store.async_get_ct_selections(mac), topology
        )
        stored_read = await self._store.async_get_meter_configuration_read(mac)
        plan_id = uuid4().hex
        inventory = MeterConfigurationInventory.from_document(
            plan_id,
            document,
            topology,
            ct_catalog,
            voltage_catalog,
            snapshot.sha256,
            stored_configuration=(
                None if stored_read.stale else stored_read.configuration
            ),
            stored_ct_selections=selections,
            reporting_multipliers=_stored_reporting_multipliers(
                selections, snapshot.sha256
            ),
            configuration_authoritative=snapshot.configuration_authoritative,
            stored_semantics_stale=stored_read.stale,
        )
        existing = _analyzer_circuit_channels(self._hass, device_id, inventory)
        configuration, candidates = _existing_circuit_suggestions(inventory.configuration, existing)
        inventory = replace(inventory, configuration=configuration, automatic_candidates=candidates,
            automatic_totals=resolve_automatic_totals(candidates, configuration.automatic_totals))
        self._discard_device_plans(mac)
        while len(self._plans) >= MAX_PLAN_HANDLES:
            oldest = next(iter(self._plans))
            evicted = self._plans.pop(oldest)
            evicted.scrub()
        self._plans[plan_id] = _PlanHandle(
            plan_id,
            device_id,
            mac,
            topology,
            snapshot,
            inventory,
            self._deadline(),
            existing_circuit_channels=existing,
        )
        self._prune_plans()
        return {
            "plan_id": plan_id,
            "source_sha256": snapshot.sha256,
            "topology": inventory.topology,
            "configuration": replace(inventory.configuration, automatic_totals=tuple(
                item for item in inventory.configuration.automatic_totals
                if item.candidate_id in {candidate.candidate_id for candidate in candidates}
            )),
            "capabilities": inventory.capabilities,
            "totals": {
                "native_sources": native_total_sources(topology),
                "automatic_candidates": inventory.automatic_candidates,
                "automatic_totals": inventory.automatic_totals,
                "stale_automatic_total_settings": inventory.stale_automatic_total_settings,
                "migration": {
                    "parent_review_required": inventory.totals_parent_review_required,
                    "legacy_parent_links": inventory.legacy_parent_links,
                    "native_visibility_confirmation_required": inventory.native_visibility_confirmation_required,
                    "native_visibility_resolved": inventory.native_visibility_resolved,
                },
            },
            "voltage_topology": inventory.voltage_topology,
            "voltage_transformer_catalog": inventory.voltage_transformer_catalog,
            "ct_catalog": inventory.ct_catalog,
            "warnings": inventory.warnings,
            "configuration_impact": estimate_configuration_impact(
                inventory.configuration, inventory.topology,
                document=document, previous=inventory.configuration,
                native_visibility_resolved=inventory.native_visibility_resolved,
            ),
            "channels": inventory.ct_inventory.channels,
            "catalog": inventory.ct_catalog,
        }

    async def async_get_total_details(
        self, device_id: str, plan_id: str, source_sha256: str,
    ) -> dict[str, Any]:
        """Read Summary evidence from the same issued inventory snapshot."""
        plan = self._plan(plan_id, device_id, source_sha256)
        inventory = plan.inventory
        return {
            "plan_id": plan_id,
            "source_sha256": source_sha256,
            "total_details": summarize_configuration_totals(
                inventory.configuration, plan.topology,
                document=ESPHomeConfigDocument.parse(plan.snapshot.content),
                previous=inventory.configuration,
                native_visibility_resolved=inventory.native_visibility_resolved,
                totals_managed=inventory.totals_managed,
            ),
        }

    async def async_get_ct_inventory(self, device_id: str) -> dict[str, Any]:
        """Return the legacy CT-only response backed by a complete meter plan."""
        inventory = await self._async_get_meter_configuration(device_id)
        return {
            key: inventory[key]
            for key in ("plan_id", "source_sha256", "channels", "catalog")
        }

    async def async_get_session(self, session_id: str) -> SessionStatus:
        return self._status(self._session(session_id))

    async def async_reconnect_session(
        self,
        session_id: str,
        board_index: int | None = None,
        stage: OffsetReadinessStage | None = None,
    ) -> SessionStatus:
        handle, revision = self._claim_ready_session(session_id)
        try:
            if (board_index is None) != (stage is None):
                raise WorkflowHandleError("offset reconnect target is incomplete")
            if board_index is None:
                await self.async_verify(handle.mac)
            else:
                if stage is None:
                    raise WorkflowHandleError("offset reconnect target is incomplete")
                self._validate_offset_target(handle, board_index, stage)
                groups = handle.binding.groups[board_index * 2 : board_index * 2 + 2]
                expected_instance_ids = frozenset(
                    group.key.replace("main_", "meter_main") for group in groups
                )
                if len(expected_instance_ids) != 2:
                    raise OffsetChipIdentityUnavailable(
                        "selected offset chip identities are unavailable"
                    )
                await self.async_verify(
                    handle.mac, expected_instance_ids=expected_instance_ids
                )
            self._assert_claim(handle, revision)
            self._refresh(handle)
            return self._publish(handle)
        finally:
            self._release_claim(handle, revision)

    async def async_get_active_work(self, device_id: str) -> dict[str, Any]:
        """Return safe resumable work for one selected device."""
        self._device(device_id)
        mac = self._mac(device_id)
        with self._guard(mac):
            self._prune_device_sessions_locked(mac)
            session = next(
                (self._status(item) for item in self._sessions.values() if item.mac == mac),
                None,
            )
        return {
            "session": session,
            "transaction": (
                await self.transactions.async_recover_install(mac)
                if self.transactions is not None
                else None
            ),
            "verified_calibration": await self._store.async_get_verified_calibration(mac),
        }

    async def async_adopt_device(
        self, device_id: str, *, runtime_only: bool = False,
    ) -> dict[str, str | bool | None]:
        device = self._adoption_device(device_id)
        self._assert_rebind_idle(device_id)
        entry = self._entry(device_id)
        project_name = _project_name(entry)
        if runtime_only:
            if entry.domain != "esphome" or not is_supported_project(project_name):
                raise WorkflowCapabilityUnavailable("native calibration is unavailable")
            self._mac(device_id)
            return {"device_id": device_id, "configuration": None, "imported": False}
        builder = self._require_builder()
        inspection = None
        if not is_supported_project(project_name):
            inspection = await self._assert_inspection_current(device_id, builder)
            self._record_inspection_admission(inspection)
            return {
                "device_id": device_id,
                "configuration": inspection.configuration,
                "imported": False,
            }
        name = getattr(entry, "data", {}).get("device_name")
        if not isinstance(name, str):
            raise WorkflowCapabilityUnavailable("adoption metadata is unavailable")
        status = device_builder_status(
            entry,
            await builder.async_list_devices(),
            strict=inspection is not None,
        )
        if status.configuration is not None:
            return {"device_id": device_id, "configuration": status.configuration, "imported": False}
        import_data = status.import_data
        if import_data is None:
            info = getattr(getattr(entry, "runtime_data", None), "device_info", None)
            package_url = getattr(info, "package_import_url", None)
            if not isinstance(package_url, str):
                raise WorkflowCapabilityUnavailable("adoption metadata is unavailable")
            import_data = {
                "name": name,
                "friendly_name": device.title,
                "package_import_url": package_url,
            }
        configuration = await builder.async_import_device(
            import_data
        )
        return {"device_id": device_id, "configuration": configuration, "imported": True}

    async def async_preview_ct_config(
        self,
        device_id: str,
        plan_id: str,
        source_sha256: str,
        changes: tuple[Mapping[str, Any], ...],
        package_options: Mapping[str, Any] | None = None,
    ) -> Any:
        plan = self._plan(plan_id, device_id, source_sha256)
        requests = _ct_change_requests(changes)
        by_channel = {request.channel: request for request in requests}
        requested = replace(
            plan.inventory.configuration,
            channels=tuple(
                replace(
                    channel,
                    name=change.name,
                    model_id=change.model_id,
                    reporting_multiplier=change.reporting_multiplier,
                    custom_gain_ct=change.custom_gain_ct,
                    custom_label=change.custom_label,
                    burden_output_acknowledged=change.burden_output_acknowledged,
                )
                if (change := by_channel.get(channel.channel)) is not None
                else channel
                for channel in plan.inventory.configuration.channels
            ),
        )
        if package_options is not None:
            if set(package_options) != {"power_quality", "status_fields"}:
                raise ValueError("package options are invalid")
            options = {name: tuple(values) for name, values in package_options.items()}
            if any(
                len(values) != plan.topology.board_count
                or any(type(value) is not bool for value in values)
                for values in options.values()
            ):
                raise ValueError(
                    "package options require one state per installed board"
                )
            requested = replace(
                requested,
                power_quality=options["power_quality"],
                status_fields=options["status_fields"],
            )
        return await self._async_preview_meter_configuration(plan, requested)

    async def async_preview_total_graph(
        self, device_id: str, plan_id: str, source_sha256: str,
        requested: MeterConfigurationRequest,
    ) -> dict[str, Any]:
        """Validate a draft without source rendering, transactions, or saved choices."""
        plan = self._plan(plan_id, device_id, source_sha256)
        # Expiry can scrub the live handle while the executor is parsing the source.
        snapshot = replace(plan, issued_total_candidate_ids=plan.issued_total_candidate_ids.copy())
        result = await self._hass.async_add_executor_job(self._preview_total_graph, snapshot, requested)
        if self._plan(plan_id, device_id, source_sha256) is not plan:
            raise WorkflowHandleError("plan is stale")
        plan.issued_total_candidate_ids.update(snapshot.issued_total_candidate_ids)
        return result

    @staticmethod
    def _preview_total_graph(
        plan: _PlanHandle, requested: MeterConfigurationRequest,
    ) -> dict[str, Any]:
        document = ESPHomeConfigDocument.parse(plan.snapshot.content)
        requested, visible = _existing_circuit_suggestions(
            requested, plan.existing_circuit_channels, plan.inventory.configuration.automatic_totals,
        )
        candidates = _source_aware_automatic_candidates(requested, document)
        stale = stale_automatic_total_settings(candidates, requested.automatic_totals)
        known = plan.issued_total_candidate_ids | {
            candidate.candidate_id for candidate in plan.inventory.automatic_candidates
        } | {setting.candidate_id for setting in plan.inventory.stale_automatic_total_settings}
        if any(setting.candidate_id not in known for setting in stale):
            raise ValueError("automatic total setting has no issued candidate")
        current = replace(requested, automatic_totals=tuple(
            setting for setting in requested.automatic_totals if setting not in stale
        ))
        # Validate stale setting scalars too, without executing them in the graph.
        if len({setting.candidate_id for setting in requested.automatic_totals}) != len(requested.automatic_totals):
            raise ValueError("automatic candidate settings must be unique")
        for setting in stale:
            if type(setting.enabled) is not bool or any(type(value) is not bool for value in (setting.outputs.watts, setting.outputs.amps, setting.outputs.kwh)):
                raise ValueError("automatic candidate settings require booleans")
        plan.inventory.validate_totals_change(current, preview_only=True)
        current = suppress_duplicate_automatic_totals(current, document)
        validate_generated_total_sensor_ids(
            current, plan.topology, document, plan.inventory.configuration
        )
        graph = plan_total_graph(current, plan.topology)
        impact = estimate_configuration_impact(current, plan.topology,
            document=document, previous=plan.inventory.configuration,
            native_visibility_resolved=plan.inventory.native_visibility_resolved)
        # IDs are bounded by four roles times all distinct topology CT pairs.
        plan.issued_total_candidate_ids.update(candidate.candidate_id for candidate in candidates)
        candidates = tuple(item for item in candidates if item in visible)
        return {
            "plan_id": plan.plan_id, "source_sha256": plan.snapshot.sha256,
            "automatic_candidates": candidates,
            "automatic_totals": resolve_automatic_totals(candidates, current.automatic_totals),
            "stale_automatic_total_settings": stale,
            "configuration_impact": impact,
            "graph": {
                "native_visibility": graph.native_visibility,
                "ordered_nodes": graph.ordered_nodes,
                "leaf_channels": {key: sorted(value) for key, value in graph.leaf_channels.items()},
                "independent_overlap_warnings": [
                    {"first_id": first, "second_id": second, "leaf_channels": sorted(leaves)}
                    for first, second, leaves in graph.independent_overlap_warnings
                ],
            },
        }

    async def async_preview_meter_configuration(
        self,
        device_id: str,
        plan_id: str,
        source_sha256: str,
        requested: MeterConfigurationRequest,
    ) -> Any:
        """Preview one complete server-validated meter configuration transaction."""
        return await self._async_preview_meter_configuration(
            self._plan(plan_id, device_id, source_sha256), requested
        )

    async def async_prepare_calibration(self, device_id: str) -> Any:
        """Open a reviewed transaction for missing official calibration controls."""
        device = self._device(device_id)
        manager = self.transactions
        if manager is None:
            raise WorkflowCapabilityUnavailable("configuration writes are unavailable")
        mac = self._mac(device_id)
        with self._guard(mac):
            self._prune_device_sessions_locked(mac)
            session = next(
                (item for item in self._sessions.values() if item.mac == mac), None
            )
        if session is not None and session.active_task is not None:
            raise CalibrationBusyError(mac)
        if session is not None:
            raise CalibrationBusyError(mac)
        snapshot = await self._async_snapshot(device)
        document = ESPHomeConfigDocument.parse(snapshot.content)
        topology = self._topology_from_document(
            document, device, snapshot.sha256, snapshot.configuration
        )
        plan = build_calibration_preparation_mutation(snapshot, topology)
        if not plan.changes:
            raise ConfigMutationError(
                "native calibration support is unavailable although the reviewed "
                "official package is already enabled",
                reason_code="native_support_unavailable",
            )
        status = await manager.async_preview(mac, topology, plan, snapshot)
        unsubscribe: Callable[[], None] | None = None

        def advance_admission(update: Any) -> None:
            nonlocal unsubscribe
            if update.state is ConfigTransactionState.VERIFIED:
                self._advance_inspection_admission(
                    device_id, snapshot.sha256,
                    sha256(plan.proposed_content.encode()).hexdigest(),
                )
            if update.state in {
                ConfigTransactionState.VERIFIED,
                ConfigTransactionState.FAILED,
                ConfigTransactionState.ROLLED_BACK,
            } and unsubscribe is not None:
                unsubscribe()
                unsubscribe = None

        if self._inspection_admission(device_id) is not None:
            unsubscribe = manager.subscribe(status.transaction_id, advance_admission)
        return status

    async def _async_preview_meter_configuration(
        self, plan: _PlanHandle, requested: MeterConfigurationRequest
    ) -> Any:
        requested, _ = _existing_circuit_suggestions(
            requested, plan.existing_circuit_channels, plan.inventory.configuration.automatic_totals,
        )
        document = ESPHomeConfigDocument.parse(plan.snapshot.content)
        candidates = _source_aware_automatic_candidates(requested, document)
        stale = stale_automatic_total_settings(candidates, requested.automatic_totals)
        known = plan.issued_total_candidate_ids | {
            candidate.candidate_id for candidate in plan.inventory.automatic_candidates
        } | {setting.candidate_id for setting in plan.inventory.stale_automatic_total_settings}
        if any(setting.candidate_id not in known for setting in stale):
            raise ValueError("automatic total setting has no issued candidate")
        if len({setting.candidate_id for setting in requested.automatic_totals}) != len(requested.automatic_totals):
            raise ValueError("automatic candidate settings must be unique")
        for setting in stale:
            if type(setting.enabled) is not bool or any(type(value) is not bool for value in (
                setting.outputs.watts, setting.outputs.amps, setting.outputs.kwh
            )):
                raise ValueError("automatic candidate settings require booleans")
        requested = replace(requested, automatic_totals=tuple(
            setting for setting in requested.automatic_totals if setting not in stale
        ))
        plan.inventory.validate_totals_change(requested)
        manager = self.transactions
        if manager is None:
            raise WorkflowCapabilityUnavailable("configuration writes are unavailable")
        mutation = build_meter_configuration_mutation(
            plan.snapshot, plan.topology, plan.inventory, requested
        )
        proposed_sha256 = sha256(mutation.proposed_content.encode()).hexdigest()
        updated_inventory = CTInventory.from_document(
            ESPHomeConfigDocument.parse(mutation.proposed_content),
            plan.topology,
            plan.inventory.ct_catalog,
            proposed_sha256,
            reporting_multipliers={
                channel.channel: channel.reporting_multiplier
                for channel in requested.channels
            },
        )
        by_channel = {item.channel: item for item in updated_inventory.channels}
        selections = tuple(
            StoredCTSelection(
                channel.channel,
                channel.model_id,
                channel.custom_label,
                by_channel[channel.channel].raw_gain_ct,
                channel.reporting_multiplier,
                proposed_sha256,
            )
            for channel in requested.channels
        )
        current_candidate_ids = {item.candidate_id for item in candidates}
        stale_settings = {item.candidate_id: item for item in (
            *plan.inventory.stale_automatic_total_settings,
            *stale,
            *plan.inventory.configuration.automatic_totals,
        ) if item.candidate_id not in current_candidate_ids}
        configuration = StoredMeterConfiguration(
            proposed_sha256,
            requested.meter,
            requested.channels,
            requested.default_totals,
            (*stale_settings.values(), *requested.automatic_totals),
            requested.aggregates,
            requested.power_quality,
            requested.status_fields,
            selections,
            requested.multi_reference_preparation_acknowledged,
            TotalsMigrationRecord(
                plan.inventory.totals_parent_review_required,
                plan.inventory.legacy_parent_links,
                plan.inventory.native_visibility_confirmation_required,
            ),
            totals_managed=plan.inventory.totals_managed,
        )
        expected = expected_meter_entity_evidence(requested, plan.topology,
            document=ESPHomeConfigDocument.parse(plan.snapshot.content), previous=plan.inventory.configuration,
            native_visibility_resolved=plan.inventory.native_visibility_resolved)
        status = await manager.async_preview(
            plan.mac,
            plan.topology,
            mutation,
            plan.snapshot,
            meter_configuration=configuration,
            reconcile_stale_metadata=True,
            totals_change_intent=requested.totals_change_intent,
            native_visibility_resolved=plan.inventory.native_visibility_resolved,
            expected_sensor_entities=expected.sensor_entities,
            expected_aggregate_sensor_entities=expected.aggregate_sensor_entities,
        )
        admission_source = plan.snapshot.sha256
        unsubscribe: Callable[[], None] | None = None

        def advance_admission(update: Any) -> None:
            nonlocal unsubscribe
            retained_source = (
                update.state is ConfigTransactionState.FAILED
                and TransactionEvidenceCode.METER_COMMUNICATION_FAILED
                in update.evidence
                and TransactionEvidenceCode.CANCELLED in update.evidence
            )
            if update.state is not ConfigTransactionState.VERIFIED and not retained_source:
                if update.state not in {
                    ConfigTransactionState.FAILED,
                    ConfigTransactionState.ROLLED_BACK,
                }:
                    return
            else:
                self._advance_inspection_admission(
                    plan.device_id, admission_source, proposed_sha256
                )
            if unsubscribe is not None:
                unsubscribe()
                unsubscribe = None

        if self._inspection_admission(plan.device_id) is not None:
            unsubscribe = manager.subscribe(status.transaction_id, advance_admission)
        self._plans.pop(plan.plan_id, None)
        plan.scrub()
        return status

    async def async_get_meter_readings(self, device_id: str, *, connect: bool = True) -> dict[str, Any]:
        """Read the existing native cache; never write calibration controls."""
        from .meter_readings import readings_snapshot

        device = self._device(device_id)
        api = self._require_api()
        if getattr(api, "esphome_entry_id", device_id) != device_id:
            raise WorkflowHandleError("native API device identity changed")
        if connect and not api.connected:
            try:
                async with asyncio.timeout(5):
                    await api.async_connect()
            except (TimeoutError, ConnectionError, APIConnectionError, HomeAssistantError):
                pass
        plan = next((item for item in self._plans.values() if item.device_id == device_id), None)
        handle = next((item for item in self._sessions.values() if item.device_id == device_id), None)
        channels: tuple[Any, ...] = ()
        binding = None
        if plan is not None:
            channels = plan.inventory.ct_inventory.channels
        if handle is not None and handle.binding.connection_generation == api.connection_generation:
            binding = handle.binding
        if binding is None and api.connected:
            try:
                catalog = EntityCatalog(api.entities, api.connection_generation)
                if plan is not None:
                    document = ESPHomeConfigDocument.parse(plan.snapshot.content)
                    binding = plan.display_binding(catalog, document)
                else:
                    binding = bind_native_meter(catalog, topology_from_native(device.project_name))
            except ValueError:
                pass
        return readings_snapshot(
            device_id, api, channels, binding, now=monotonic(),
            update_interval_s=(
                handle.timing_policy.update_interval_s
                if handle is not None and handle.meter_configuration is not None
                else plan.inventory.configuration.meter.update_interval_s
                if plan is not None
                else getattr(api, "meter_update_interval_s", None) or METER_UPDATE_INTERVALS[-1]
            ),
        )

    def subscribe_meter_readings(self, device_id: str, callback: Callable[[Any], None]) -> Callable[[], None]:
        """Poll a bounded cache snapshot; disconnecting the browser cancels its task."""
        self._device(device_id)
        async def poll() -> None:
            while not self._closed and not self._closing:
                await asyncio.sleep(1)
                if self._closed or self._closing:
                    return
                callback(await self.async_get_meter_readings(device_id, connect=False))
        task = asyncio.create_task(poll())
        self._reading_tasks.add(task)
        task.add_done_callback(self._reading_tasks.discard)
        def unsubscribe() -> None:
            task.cancel()
            self._reading_tasks.discard(task)
        return unsubscribe

    async def async_get_meter_overview(self, device_id: str) -> dict[str, Any]:
        """Read known device facts without connecting or requiring editable YAML."""
        device = self._device(device_id)
        entry = self._entry(device_id)
        runtime = getattr(entry, "runtime_data", None)
        info = getattr(runtime, "device_info", None)
        api = self._api
        registry = er.async_get(self._hass)
        labels = []
        self._prune_plans()
        for plan in self._plans.values():
            if plan.device_id != device_id:
                continue
            from .ha_labels import label_preview

            # HA already has native metadata before this panel opens a Helper
            # connection. Use it for display only, never for a rename operation.
            entities = api.entities if api is not None else ()
            generation = api.connection_generation if api is not None else 0
            if not entities:
                cached = getattr(runtime, "info", None)
                if isinstance(cached, Mapping):
                    entities = tuple(item for group in cached.values()
                        if isinstance(group, Mapping) for item in group.values())
                    generation = 1  # Local catalog only. The overview reports the actual generation.
            channels = plan.inventory.ct_inventory.channels
            labels = [{"channel": ct.channel, "name": None} for ct in channels]
            if entities and generation > 0:
                try:
                    catalog = EntityCatalog(entities, generation)
                except ValueError:
                    break
                document = ESPHomeConfigDocument.parse(plan.snapshot.content)
                preview = label_preview(entities, generation, channels, registry, device_id,
                    plan.mac, (), False, binding=plan.display_binding(catalog, document))
                labels = preview["channel_names"]
            break
        data = await self._store.async_load()
        saved = data.get("meters", {}).get(self._mac(device_id), {})
        timestamp = saved.get("last_verified_calibration_at") if isinstance(saved, dict) and saved.get("verified_calibration") else None
        try:
            parsed = datetime.fromisoformat(timestamp) if isinstance(timestamp, str) else None
            timestamp = parsed.astimezone(UTC).isoformat() if parsed is not None and parsed.tzinfo is not None else None
        except ValueError:
            timestamp = None
        return {"device_id": device_id,
            "connected": bool(getattr(runtime, "available", getattr(api, "connected", False))),
            "connection_generation": getattr(api, "connection_generation", 0),
            "firmware_version": getattr(info, "esphome_version", None) or getattr(device, "project_version", None),
            "configuration_filename": device.configuration,
            "last_verified_calibration_at": timestamp,
            "ha_labels": labels}

    async def async_preview_ha_labels(
        self, device_id: str, plan_id: str, source_sha256: str,
        changes: tuple[Mapping[str, Any], ...], *, replace_custom_names: bool = False,
    ) -> dict[str, Any]:
        from .ha_labels import label_preview

        plan = self._plan(plan_id, device_id, source_sha256)
        snapshot = await self._async_snapshot(self._device(device_id))
        if snapshot.sha256 != source_sha256 or sha256(snapshot.content.encode()).hexdigest() != source_sha256:
            raise WorkflowHandleError("configuration source changed")
        api = self._require_api()
        if getattr(api, "esphome_entry_id", device_id) != device_id:
            raise WorkflowHandleError("native API device identity changed")
        await api.async_connect()
        document = ESPHomeConfigDocument.parse(plan.snapshot.content)
        binding = plan.display_binding(EntityCatalog(api.entities, api.connection_generation), document)
        result = label_preview(api.entities, api.connection_generation,
            plan.inventory.ct_inventory.channels, er.async_get(self._hass),
            device_id, plan.mac, changes, replace_custom_names,
            document if plan.snapshot.configuration_authoritative else None, binding)
        preview_id = uuid4().hex
        result["preview_id"] = preview_id
        self._label_previews.clear()
        self._label_previews[preview_id] = {"device_id": device_id, "plan_id": plan_id,
            "source_sha256": source_sha256, "changes": changes,
            "replace_custom_names": replace_custom_names, "result": result}
        return result

    async def async_set_ha_labels(
        self, device_id: str, plan_id: str, source_sha256: str, changes: tuple[Mapping[str, Any], ...],
        *, preview_id: str | None = None, replace_custom_names: bool = False,
    ) -> dict[str, Any]:
        """Persist display names only; this path never opens a transaction."""
        if replace_custom_names and preview_id is None:
            raise WorkflowHandleError("grouped label changes require a preview")
        if preview_id is not None:
            expected = self._label_previews.get(preview_id)
            if expected is None or any(expected[key] != value for key, value in (
                ("device_id", device_id), ("plan_id", plan_id), ("source_sha256", source_sha256),
                ("changes", changes), ("replace_custom_names", replace_custom_names))):
                raise WorkflowHandleError("label preview is stale")
            current = await self.async_preview_ha_labels(device_id, plan_id, source_sha256,
                changes, replace_custom_names=replace_custom_names)
            if current["changes"] != expected["result"]["changes"] or current["skipped"] != expected["result"]["skipped"]:
                raise WorkflowHandleError("label preview is stale")
            registry = er.async_get(self._hass)
            grouped_results = []
            for target in current["changes"]:
                try:
                    registry.async_update_entity(target["entity_id"], name=target["new_name"])
                except (ValueError, KeyError, OSError, HomeAssistantError):
                    grouped_results.append({**target, "state": "failed", "reason": "registry_update_failed"})
                else:
                    grouped_results.append({**target, "state": "updated", "reason": None})
            self._label_previews.clear()
            return {"mode": "home_assistant_labels", "results": grouped_results,
                "partial_failure": any(item["state"] == "failed" for item in grouped_results)}
        from .ha_labels import proven_sensors

        plan = self._plan(plan_id, device_id, source_sha256)
        api = self._require_api()
        if getattr(api, "esphome_entry_id", device_id) != device_id:
            raise WorkflowHandleError("native API device identity changed")
        await api.async_connect()
        document = ESPHomeConfigDocument.parse(plan.snapshot.content)
        binding = plan.display_binding(EntityCatalog(api.entities, api.connection_generation), document)
        sensors = proven_sensors(api.entities, api.connection_generation,
                                 plan.inventory.ct_inventory.channels, binding)
        requested: dict[int, str] = {}
        for change in changes:
            channel, name = change.get("channel"), change.get("name")
            label = name.strip() if isinstance(name, str) else ""
            if type(channel) is not int or not label or len(label) > 64 or any(ord(char) < 32 or 127 <= ord(char) <= 159 for char in label) or channel in requested:
                raise WorkflowHandleError("label changes are malformed")
            requested[channel] = label
        if not requested.keys() <= sensors.keys():
            raise WorkflowHandleError("channel is not owned by this inventory")
        registry = er.async_get(self._hass)
        targets: list[tuple[int, str, str, Any]] = []
        if len(set(requested.values())) != len(requested):
            raise WorkflowHandleError("label conflicts with another meter entity")
        registry_entries = tuple(registry.entities.values())
        for channel, label in requested.items():
            descriptor = sensors[channel]["amps"]
            unique_id = build_device_unique_id(plan.mac, descriptor.info)
            entity_id = registry.async_get_entity_id("sensor", "esphome", unique_id)
            if entity_id is None:
                raise WorkflowHandleError("bound entity is not owned by this device")
            entry = registry.async_get(entity_id)
            if entry is None or getattr(entry, "config_entry_id", None) != device_id:
                raise WorkflowHandleError("bound entity is not owned by this device")
            if entry.name is not None and entry.name != label:
                raise WorkflowHandleError("replacing a custom name requires a reviewed label preview")
            if any(
                item.entity_id != entity_id
                and getattr(item, "config_entry_id", None) == device_id
                and (getattr(item, "name", None) or getattr(item, "original_name", None)) == label
                for item in registry_entries
            ):
                raise WorkflowHandleError("label conflicts with another meter entity")
            targets.append((channel, label, entity_id, entry))
        results: list[dict[str, Any]] = []
        for channel, label, entity_id, entry in targets:
            previous = getattr(entry, "name", None)
            if previous != label:
                try:
                    registry.async_update_entity(entity_id, name=label)
                except (ValueError, KeyError, OSError, HomeAssistantError):
                    results.append({"channel": channel, "state": "failed"})
                    continue
            results.append({"channel": channel, "state": "unchanged" if previous == label else "updated"})
        return {"mode": "home_assistant_labels", "results": results}

    async def async_start_session(
        self, device_id: str, calibration_plan: CalibrationPlan = "full"
    ) -> SessionStatus:
        if calibration_plan not in {"standard", "full"}:
            raise WorkflowHandleError("calibration plan is invalid")
        device = self._device(device_id)
        api = self._require_api()
        await api.async_connect()
        configuration: str | None = None
        snapshot: ESPHomeConfigSnapshot | None = None
        substitutions: dict[str, str] = {}
        mac = self._mac(device_id)
        stored_read = await self._store.async_get_meter_configuration_read(mac)
        try:
            snapshot = await self._async_snapshot(device)
        except WorkflowCapabilityUnavailable:
            topology = topology_from_native(device.project_name)
            binding = bind_native_meter(
                EntityCatalog(api.entities, api.connection_generation), topology
            )
        else:
            if sha256(snapshot.content.encode()).hexdigest() != snapshot.sha256:
                raise WorkflowHandleError("configuration snapshot is untrusted")
            document = ESPHomeConfigDocument.parse(snapshot.content)
            topology = self._topology_from_document(
                document, device, snapshot.sha256, snapshot.configuration
            )
            configuration = snapshot.configuration
            substitutions = {
                key: scalar.value for key, scalar in document.substitutions.items()
            }
            binding = bind_meter(
                EntityCatalog(api.entities, api.connection_generation),
                topology,
                substitutions,
                enabled_channels=_configured_enabled_channels(document, topology),
                verified_names={
                    channel.channel: channel.name for channel in stored_read.configuration.channels
                } if (
                    stored_read.configuration is not None
                    and not stored_read.stale
                    and stored_read.configuration.config_sha256 == snapshot.sha256
                ) else None,
            )
        session_id = uuid4().hex
        meter_configuration: MeterConfigurationRequest | None = None
        if snapshot is not None:
            ct_catalog = await self._hass.async_add_executor_job(CTPresetCatalog.load)
            voltage_catalog = await self._hass.async_add_executor_job(
                VoltageTransformerCatalog.load
            )
            selections = _selections_for_topology(
                await self._store.async_get_ct_selections(mac), topology
            )
            meter_configuration = MeterConfigurationInventory.from_document(
                session_id,
                document,
                topology,
                ct_catalog,
                voltage_catalog,
                snapshot.sha256,
                stored_configuration=stored_read.configuration,
                stored_ct_selections=selections,
                reporting_multipliers=_stored_reporting_multipliers(
                    selections, snapshot.sha256
                ),
                configuration_authoritative=snapshot.configuration_authoritative,
                stored_semantics_stale=stored_read.stale,
            ).configuration
        cleanup = self._cleaning_macs.get(mac)
        if cleanup is not None and await _wait_for_owned_cleanup(cleanup):
            raise asyncio.CancelledError
        lease = await self._sessions_owner.async_acquire_calibration(mac)
        try:
            recovery_record = (
                await self._offset_recovery.async_load(lease)
                if self._offset_recovery is not None
                else None
            )
            preflight = await async_preflight(api, binding, asyncio.Lock())
            marker = await self._store.async_get_interrupted_session(mac)
        finally:
            lease.release()
        instance_ids = {
            group.key.replace("main_", "meter_main") for group in binding.groups
        }
        source_reader = getattr(api, "async_calibration_sources", None)
        observed_sources = (
            await source_reader(instance_ids)
            if source_reader is not None
            else {instance_id: "unknown" for instance_id in instance_ids}
        )
        verified = await self._store.async_get_verified_calibration(mac)
        saved_flash_ids = (
            {_instance_id_for_channel(channel) for channel in marker.changed_channels}
            if marker is not None and marker.state == "flash_saved"
            else set()
        )
        if (
            verified is not None
            and verified.source_authority is CalibrationSourceAuthority.SAVED_FLASH
        ):
            saved_flash_ids.update(group.instance_id for group in verified.groups)
        calibration_sources = {
            instance_id: (
                source
                if source != "unknown"
                else "flash"
                if instance_id in saved_flash_ids
                else "configuration"
            )
            for instance_id, source in observed_sources.items()
        }
        handle = _SessionHandle(
            session_id,
            device_id,
            mac,
            topology,
            configuration,
            substitutions,
            binding,
            preflight,
            calibration_sources,
            self._deadline(),
            state="safety_required" if preflight.ok else "preflight_failed",
            meter_configuration=meter_configuration,
            configuration_sha256=(snapshot.sha256 if snapshot is not None else None),
            configuration_authoritative=(
                snapshot.configuration_authoritative if snapshot is not None else True
            ),
            configured_offset_targets=(
                _configured_offset_targets(
                    document.configured_offset_entries, topology.board_count,
                )
                if snapshot is not None
                else ()
            ),
            completed_configured_offset_targets=(
                _completed_configured_offset_targets(
                    document.configured_offset_entries,
                    document.configured_offset_phase_entries,
                    topology.board_count,
                )
                if snapshot is not None
                else ()
            ),
            timing_policy=CalibrationTimingPolicy(
                (
                    meter_configuration.meter.update_interval_s
                    if meter_configuration is not None
                    else next(
                        (seconds for seconds in METER_UPDATE_INTERVALS
                         if seconds >= (getattr(api, "meter_update_interval_s", None) or METER_UPDATE_INTERVALS[-1])),
                        METER_UPDATE_INTERVALS[-1],
                    )
                ),
                3,
            ),
            offset_skipped=calibration_plan == "standard",
            calibration_plan=calibration_plan,
            interrupted_gain_groups=frozenset(
                _instance_id_for_channel(channel)
                for channel in marker.changed_channels
            ) if marker is not None and marker.state in {"gain_active", "flash_saved"} else frozenset(),
        )
        self._restore_offset_progress(handle, recovery_record)
        with self._guard(mac):
            self._prune_device_sessions_locked(mac)
            if mac in self._cleaning_macs or any(
                item.mac == mac for item in self._sessions.values()
            ):
                handle.scrub()
                raise WorkflowHandleError(
                    "a calibration session is already active for this device"
                )
            self._sessions[session_id] = handle
        return self._status(handle)

    async def async_acknowledge_safety(
        self, session_id: str, acknowledged: bool
    ) -> SessionStatus:
        handle = self._session(session_id)
        with self._guard(handle.mac):
            handle = self._session_locked(session_id)
            if handle.state == "verified":
                raise WorkflowHandleError("calibration session is already finalized")
            if not handle.preflight.ok or not acknowledged:
                raise WorkflowHandleError(
                    "session is not ready for safety confirmation"
                )
            handle.safety_acknowledged = True
            handle.state = "ready"
            self._refresh(handle)
            return self._publish(handle)

    async def async_check_stability(
        self, session_id: str, target: str, target_id: str
    ) -> dict[str, Any]:
        handle, revision = self._claim_ready_session(session_id)
        api = self._require_api()
        try:
            entities: tuple[Any, ...]
            if target == "voltage":
                groups = self._voltage_reference_groups(handle, target_id)
                entities = tuple(
                    entity for group in groups for entity in group.voltage_sensors
                )
            else:
                if not isinstance(target_id, str):
                    raise WorkflowHandleError("unknown current target")
                try:
                    channel = int(target_id)
                except ValueError:
                    raise WorkflowHandleError("unknown current target") from None
                if not 1 <= channel <= handle.topology.ct_count:
                    raise WorkflowHandleError("unknown current target")
                sensor = handle.binding.channels[channel - 1].current_sensor
                if sensor is None:
                    raise WorkflowHandleError("current target is disabled")
                entities = (sensor,)
            boundary = monotonic()
            windows = tuple(
                await asyncio.gather(
                    *(
                        api.async_wait_for_sensor_window(
                            entity.descriptor.key,
                            device_id=entity.descriptor.device_id,
                            sample_count=handle.timing_policy.sample_count,
                            after=boundary,
                            timeout=handle.timing_policy.sensor_window_timeout_s,
                        )
                        for entity in entities
                    )
                )
            )
            stable = all(window.range_percent <= 1.0 for window in windows)
            self._assert_claim(handle, revision)
            handle.state = "stable" if stable else "unstable"
            self._refresh(handle)
            self._publish(handle)
            return {
                "target": target,
                "target_id": target_id,
                "stable": stable,
                "windows": tuple(_public_sample_window(window) for window in windows),
            }
        finally:
            self._release_claim(handle, revision)

    async def async_check_offset_readiness(
        self,
        session_id: str,
        board_index: int,
        stage: OffsetReadinessStage,
    ) -> OffsetReadinessResult:
        handle, revision = self._claim_ready_session(session_id)
        try:
            self._validate_offset_target(handle, board_index, stage)
            api = self._require_api()
            group_keys = tuple(
                group.key
                for group in handle.binding.groups[
                    board_index * 2 : board_index * 2 + 2
                ]
            )
            instance_ids = {key.replace("main_", "meter_main") for key in group_keys}
            source_reader = getattr(api, "async_calibration_sources", None)
            sources = (
                await source_reader(instance_ids, offset_stage=stage)
                if source_reader is not None
                else {}
            )
            result = await async_check_offset_readiness(
                api,
                handle.binding,
                board_index,
                stage,
                timeout=handle.timing_policy.sensor_window_timeout_s,
            )
            self._assert_claim(handle, revision)
            if (
                result.stage != stage
                or result.connection_generation != handle.binding.connection_generation
                or int(api.connection_generation) != result.connection_generation
            ):
                raise WorkflowHandleError("offset readiness evidence is stale")
            self._refresh(handle)
            return replace(
                result,
                saved_offset_sources=tuple(
                    (key, sources.get(key.replace("main_", "meter_main"), "unknown"))
                    for key in group_keys
                ),
            )
        finally:
            self._release_claim(handle, revision)

    async def async_calibrate_offset(
        self,
        session_id: str,
        board_index: int,
        stage: OffsetReadinessStage,
        preparation_acknowledged: bool,
        confirm_retry: bool = False,
    ) -> OffsetCalibrationResult:
        if preparation_acknowledged is not True:
            raise WorkflowHandleError("physical preparation acknowledgement is absent")
        handle, revision = self._claim_ready_session(session_id)
        active = False
        try:
            if handle.stock_offset_pending or handle.offset_finalization_id is not None:
                raise WorkflowHandleError(
                    "stock offset preparation requires the receipt-aware resume path"
                )
            self._validate_offset_target(handle, board_index, stage)
            if handle.offset_skipped:
                raise WorkflowHandleError("offset calibration is already finalized")
            stage_one_configured = False
            if handle.configuration is not None:
                snapshot = await self._require_builder().async_get_config(
                    handle.configuration
                )
                if (
                    sha256(snapshot.content.encode()).hexdigest() != snapshot.sha256
                    or snapshot.sha256 != handle.configuration_sha256
                ):
                    raise WorkflowHandleError("calibration configuration is stale")
                document = ESPHomeConfigDocument.parse(snapshot.content)
                entries = document.configured_offset_entries
                targets = _configured_offset_targets(
                    entries,
                    handle.topology.board_count,
                )
                if (board_index, stage) in targets:
                    raise WorkflowHandleError(
                        "Config offset values must be removed before re-running this calibration"
                    )
                stage_one_configured = (board_index, 1) in _completed_configured_offset_targets(
                    entries, document.configured_offset_phase_entries,
                    handle.topology.board_count,
                )
            handle.offset_active = (board_index, stage)
            active = True
            self._publish(handle)
            result = await self._calibration.async_calibrate_offset_board(
                handle.mac,
                self._require_api(),
                handle.binding,
                board_index,
                stage,
                confirm_retry=confirm_retry,
                timing_policy=handle.timing_policy,
                stage_one_configured=stage_one_configured,
            )
            self._assert_claim(handle, revision)
            handle.offset_results[(board_index, stage)] = result
            handle.state = str(result.state)
            self._refresh(handle)
            return result
        finally:
            handle.offset_active = None
            if active and (
                self._sessions.get(handle.session_id) is handle
                and not handle.revoked
                and handle.revision == revision
            ):
                self._publish(handle)
            self._release_claim(handle, revision)

    async def async_preview_offset_preparation(
        self,
        session_id: str,
        board_index: int,
        stage: OffsetReadinessStage,
        *,
        backup_acknowledged: bool,
    ) -> dict[str, Any]:
        """Back up exact tables and review a zero baseline; internal workflow entry."""
        if backup_acknowledged is not True:
            raise WorkflowHandleError(
                "private recovery backup acknowledgement is absent"
            )
        handle, revision = self._claim_ready_session(session_id)
        try:
            self._validate_offset_target(handle, board_index, stage)
            if handle.offset_skipped:
                raise WorkflowCapabilityUnavailable(
                    "stock offset preparation is unavailable"
                )
            api = self._require_api()
            lease = await self._sessions_owner.async_acquire_calibration(handle.mac)
            try:
                source = await self._async_calibration_snapshot(
                    handle.mac, handle.topology
                )
                self._calibration._validate_binding_generation(api, handle.binding)
                old = await self._require_offset_recovery().async_load(lease)
                pending = self._sessions_owner.pending_calibration(handle.mac)
                completed = (
                    {item.instance_id for item in old.results if item.stage == stage}
                    if old is not None
                    else set()
                )
                if pending is not None:
                    completed.update(
                        pending.expected_phase_offsets
                        if stage == 1
                        else pending.expected_phase_power_offsets
                    )
                targets = tuple(
                    group.key.replace("main_", "meter_main")
                    for group in handle.binding.groups[
                        board_index * 2 : board_index * 2 + 2
                    ]
                    if group.key.replace("main_", "meter_main") not in completed
                )
                if not targets:
                    raise WorkflowHandleError(
                        "selected offset stage is already complete"
                )
                try:
                    required_instances = set(targets)
                    if pending is not None:
                        required_instances.update(pending.expected_phase_offsets)
                        required_instances.update(pending.expected_phase_power_offsets)
                    target_cs_pins = source_offset_cs_pins(
                        source, handle.topology, required_instances
                    )
                except Exception:  # noqa: BLE001 - source details stay private
                    raise OffsetChipIdentityUnavailable(
                        "selected offset chip identities are unavailable"
                    ) from None
                generation = handle.binding.connection_generation
                allowed_sources = (
                    _allowed_observation_sources(old)
                    if old is not None
                    else {source.sha256}
                )
                stored_configuration = {
                    (item.snapshot.instance_id, item.snapshot.offset_stage): replace(
                        item.snapshot, connection_generation=generation
                    )
                    for item in old.observations
                    if item.source_sha256 in allowed_sources
                    and item.snapshot.reported_state in (
                        "restored",
                        "mismatch",
                        "configuration",
                        FIRST_CALIBRATION_CONFIGURATION,
                    )
                    and item.snapshot.instance_id in targets
                } if old is not None else {}
                configured: dict[tuple[str, int], Any] | None = None
                selected_configuration_targets: set[str] = set()
                clear_targets: set[str] = set()
                captured = []
                completed_results = (
                    {(item.instance_id, item.stage) for item in old.results}
                    if old is not None
                    else set()
                )

                def first_use_allowed(instance: str, baseline_stage: int) -> bool:
                    if old is None:
                        return True
                    if any(
                        item.snapshot.instance_id == instance
                        and item.snapshot.offset_stage == baseline_stage
                        for item in old.observations
                    ):
                        return False
                    if any(
                        item.instance_id == instance and item.stage == baseline_stage
                        for item in old.results
                    ):
                        return False
                    if pending is not None and instance in (
                        pending.expected_phase_offsets
                        if baseline_stage == 1
                        else pending.expected_phase_power_offsets
                    ):
                        return False
                    return not (
                        old.preparation is not None
                        and old.preparation.stage == baseline_stage
                        and instance in old.attempted
                    )

                for baseline_stage in (1, 2):
                    missing = {
                        instance
                        for instance in targets
                        if (instance, baseline_stage) not in completed_results
                    }
                    if not missing:
                        continue
                    try:
                        snapshots = await api.async_offset_table_snapshot(
                            missing,
                            offset_stage=baseline_stage,
                            require_communication=True,
                            expected_cs_pins=frozenset(
                                target_cs_pins[instance] for instance in missing
                            ),
                        )
                    except (LogEvidenceError, TimeoutError):
                        raise OffsetDiagnosticsIncomplete(
                            "fresh offset diagnostics are incomplete"
                        ) from None
                    if not isinstance(snapshots, dict) or set(snapshots) != missing:
                        raise OffsetDiagnosticsIncomplete(
                            "fresh offset diagnostics are incomplete"
                        )
                    for instance in missing:
                        item = snapshots.get(instance)
                        if item is None:
                            item = stored_configuration.get((instance, baseline_stage))
                            if (
                                item is not None
                                and item.reported_state == "configuration"
                            ):
                                selected_configuration_targets.add(instance)
                        if (
                            item is None
                            and first_use_allowed(instance, baseline_stage)
                        ):
                            if configured is None or (
                                instance, baseline_stage
                            ) not in configured:
                                source_items = source_offset_snapshots(
                                    source,
                                    handle.topology,
                                    missing,
                                    generation,
                                    stages=(baseline_stage,),
                                )
                                configured = {
                                    **(configured or {}),
                                    **{
                                        (candidate.instance_id, candidate.offset_stage): candidate
                                        for candidate in source_items
                                    },
                                }
                            item = configured.get((instance, baseline_stage))
                        if (
                            item is None
                            or item.connection_generation != generation
                            or item.instance_id != instance
                            or item.offset_stage != baseline_stage
                        ):
                            raise OffsetTablesUnavailable(
                                "fresh exact saved offset tables are unavailable"
                            )
                        prior_attempted = bool(
                            old is not None
                            and old.preparation is not None
                            and old.preparation.stage == baseline_stage
                            and instance in old.attempted
                        )
                        if (
                            baseline_stage == stage
                            and not (
                                item.reported_state
                                == FIRST_CALIBRATION_CONFIGURATION
                                and item.phase_values == ZERO_OFFSETS
                                and not prior_attempted
                            )
                        ):
                            clear_targets.add(instance)
                        captured.append(item)
                if selected_configuration_targets:
                    selected = await api.async_offset_configuration_selection(
                        selected_configuration_targets
                    )
                    if selected != dict.fromkeys(
                        selected_configuration_targets, generation
                    ):
                        raise WorkflowCapabilityUnavailable(
                            "configured offset tables need fresh selection"
                        )
                if pending is not None:
                    retained = (
                        {(item.instance_id, item.stage) for item in old.results}
                        if old is not None
                        else set()
                    )
                    completed_stages: tuple[OffsetReadinessStage, ...] = (1, 2)
                    for completed_stage in completed_stages:
                        groups = (
                            pending.offset_groups
                            if completed_stage == 1
                            else pending.power_offset_groups
                        )
                        missing = {
                            instance
                            for instance, _ in groups
                            if (instance, completed_stage) not in retained
                        }
                        if not missing:
                            continue
                        try:
                            completed_snapshots = await api.async_offset_table_snapshot(
                                missing,
                                offset_stage=completed_stage,
                                require_communication=True,
                                expected_cs_pins=frozenset(
                                    target_cs_pins[instance] for instance in missing
                                ),
                            )
                        except (LogEvidenceError, TimeoutError):
                            raise OffsetDiagnosticsIncomplete(
                                "fresh offset diagnostics are incomplete"
                            ) from None
                        if (
                            not isinstance(completed_snapshots, dict)
                            or set(completed_snapshots) != missing
                        ):
                            raise OffsetDiagnosticsIncomplete(
                                "fresh offset diagnostics are incomplete"
                            )
                        for instance in missing:
                            item = completed_snapshots.get(instance)
                            if (
                                item is None
                                or item.connection_generation != generation
                                or item.instance_id != instance
                                or item.offset_stage != completed_stage
                            ):
                                raise OffsetTablesUnavailable(
                                    "completed saved offset tables are unavailable"
                                )
                            captured.append(item)
                self._assert_claim(handle, revision)
                self._calibration._validate_binding_generation(api, handle.binding)
                recovery = self._require_offset_recovery()
                record = await recovery.async_backup(
                    lease, source, handle.topology, tuple(captured)
                )
                prepared = await recovery.async_prepare(
                    lease,
                    record,
                    source,
                    None,
                    handle.session_id,
                    stage,
                    targets,
                    generation,
                    mode="native",
                    clear_targets=tuple(sorted(clear_targets)),
                )
                self._assert_claim(handle, revision)

                handle.offset_preparation_id = prepared.operation_id
                handle.stock_offset_pending = True

                return {
                    "operation_id": prepared.operation_id,
                    "stage": stage,
                    "targets": targets,
                    "backup_available": True,
                    "mode": prepared.mode,
                    "transaction": None,
                }
            finally:
                lease.release()
        except (
            WorkflowHandleError,
            WorkflowCapabilityUnavailable,
            CalibrationBusyError,
            MeterCommunicationError,
        ):
            raise
        except Exception:  # noqa: BLE001 - private source/native failures are not public diagnostics
            raise WorkflowCapabilityUnavailable(
                "stock offset preparation is unavailable; recovery retained"
            ) from None
        finally:
            self._release_claim(handle, revision)

    async def async_get_offset_preparation(self, session_id: str) -> dict[str, Any]:
        """Safe recovery status only; opening this surface never starts hardware work."""
        handle = self._session(session_id)
        lease = await self._sessions_owner.async_acquire_calibration(handle.mac)
        try:
            record = await self._require_offset_recovery().async_load(lease)
            self._restore_offset_progress(handle, record)
            return self._offset_preparation_status(record)
        finally:
            lease.release()

    def _offset_preparation_status(
        self,
        record: OffsetRecoveryRecord | None,
    ) -> dict[str, Any]:
        prepared = record.preparation if record is not None else None
        return {
            "backup_available": record is not None,
            "operation_id": prepared.operation_id if prepared is not None else None,
            "stage": prepared.stage if prepared is not None else None,
            "targets": prepared.targets if prepared is not None else (),
            "mode": prepared.mode if prepared is not None else None,
            "installed": bool(
                record is not None and record.installed and not record.cancelled
            ),
            "cancelled": bool(record is not None and record.cancelled),
            "action_ready": self._require_offset_recovery().is_action_ready(
                record,
                generation=getattr(self._api, "connection_generation", None),
            ),
            "attempted": record.attempted if record is not None else (),
            "completed": tuple(
                (item.instance_id, item.stage) for item in record.results
            )
            if record is not None
            else (),
        }

    def _restore_offset_progress(
        self, handle: _SessionHandle, record: OffsetRecoveryRecord | None
    ) -> None:
        if record is None:
            return
        final = record.finalization
        handle.offset_finalization_id = (
            final.operation_id if final is not None else None
        )
        handle.stock_offset_pending = not (
            self._require_offset_recovery().is_finalization_ready(record)
            and record.configuration_selected
            and final is not None
            and handle.configuration == record.original.configuration
            and handle.configuration_sha256 == final.proposed_sha256
        )
        handle.stock_offset_pending |= self._sessions_owner.pending_calibration(handle.mac) is not None
        prepared = record.preparation
        handle.offset_preparation_id = (
            prepared.operation_id if prepared is not None else None
        )
        if (
            prepared is None
            or handle.configuration != record.original.configuration
            or handle.configuration_sha256 != (final.proposed_sha256 if final is not None else prepared.proposed_sha256)
            or replace(handle.topology, evidence=())
            != replace(record.topology, evidence=())
        ):
            return  # Source drift never discards the pending/recovery guard.
        for board in range(handle.topology.board_count):
            groups = handle.binding.groups[board * 2 : board * 2 + 2]
            for stage in (1, 2):
                tables = {
                    item.instance_id: item.phase_values
                    for item in record.results
                    if item.stage == stage
                }
                captured = tuple(
                    (group.key, tables[group.key.replace("main_", "meter_main")])
                    for group in groups
                    if group.key.replace("main_", "meter_main") in tables
                )
                if captured:
                    unfinished = tuple(
                        group.key
                        for group in groups
                        if group.key.replace("main_", "meter_main") not in tables
                    )
                    handle.offset_results[(board, stage)] = OffsetCalibrationResult(
                        OffsetCalibrationState.PARTIAL
                        if unfinished
                        else OffsetCalibrationState.CAPTURED_PENDING_CONFIGURATION,
                        board,
                        stage,
                        captured,
                        unfinished,
                        False,
                    )

    async def async_get_offset_finalization(self, session_id: str) -> dict[str, Any]:
        """Persisted purpose/results only; status never performs native work."""
        handle = self._session(session_id)
        lease = await self._sessions_owner.async_acquire_calibration(handle.mac)
        try:
            record = await self._require_offset_recovery().async_load(lease)
            self._restore_offset_progress(handle, record)
            return self._offset_finalization_status(record)
        finally:
            lease.release()

    def _offset_finalization_status(
        self, record: OffsetRecoveryRecord | None
    ) -> dict[str, Any]:
        final = record.finalization if record is not None else None
        prepared = record.preparation if record is not None else None
        return {
            "purpose": "offset_finalization"
            if final is not None
            else "offset_preparation",
            "operation_id": final.operation_id if final is not None else None,
            "transaction_id": final.transaction_id if final is not None else None,
            "stage": prepared.stage if prepared is not None else None,
            "targets": final.targets if final is not None else (),
            "backup_available": record is not None,
            "installed": bool(record is not None and record.final_installed),
            "cancelled": bool(record is not None and record.final_cancelled),
            "configuration_selected": bool(
                record is not None and record.configuration_selected
            ),
            "action_ready": self._require_offset_recovery().is_finalization_ready(
                record
            ),
            "register_verified": False,
            "gain_verification_id": final.verification_id
            if final is not None
            else None,
            "board_index": (
                0
                if prepared.targets[0].startswith("meter_main")
                else int(prepared.targets[0].split("_")[0].removeprefix("addon"))
            )
            if prepared is not None
            else None,
            "results": tuple(
                (
                    item.instance_id,
                    item.stage,
                    item.phase_values,
                    item.register_verified,
                )
                for item in record.results
            )
            if record is not None
            else (),
        }

    async def async_preview_offset_finalization(
        self,
        session_id: str,
        *,
        verification_id: str | None = None,
        changes: tuple[Mapping[str, Any], ...] = (),
        package_options: Mapping[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Review captured stock candidates through the normal configuration owner."""
        handle, revision = self._claim_ready_session(session_id, allow_verified=True)
        try:
            self._require_interrupted_gain_evidence(handle)
            if handle.gain_recovery is not None:
                raise WorkflowHandleError("resolve the current gain calibration recovery first")
            if self.transactions is None:
                raise WorkflowCapabilityUnavailable(
                    "stock offset finalization is unavailable"
                )
            recovery = self._require_offset_recovery()
            api = self._require_api()
            pending = self._sessions_owner.pending_calibration(handle.mac)
            if pending is not None and pending.gain_groups:
                raise WorkflowHandleError(
                    "gains require independent restart verification before final review"
                )
            if verification_id is None and (changes or package_options is not None):
                raise WorkflowHandleError(
                    "gain verification is required for combined configuration changes"
                )
            requests = _ct_change_requests(changes)
            requested = {item.channel: item for item in requests}
            if any(
                requested.get(channel) is None
                or requested[channel].reporting_multiplier != multiplier
                for channel, multiplier in handle.pending_reporting_multipliers.items()
            ):
                raise WorkflowHandleError(
                    "calibrated reporting multiplier is missing from final CT changes"
                )

            def live_session() -> None:
                if self._session(session_id) is not handle or handle.revoked:
                    raise WorkflowHandleError("offset finalization session is stale")

            lease = await self._sessions_owner.async_acquire_calibration(handle.mac)
            try:
                record = await recovery.async_load(lease)
                if record is None or not record.results:
                    raise WorkflowHandleError("captured stock offsets are absent")
                source = await self._require_builder().async_get_config(
                    record.original.configuration
                )
                targets = {item.instance_id for item in record.results}
                try:
                    target_cs_pins = source_offset_cs_pins(
                        source, handle.topology, targets
                    )
                except Exception:  # noqa: BLE001 - source details stay private
                    raise OffsetChipIdentityUnavailable(
                        "selected offset chip identities are unavailable"
                    ) from None
                captured = {(item.instance_id, item.stage) for item in record.results}
                if record.finalization is None:
                    allowed_sources = _allowed_observation_sources(record)
                    known = set(captured)
                    configured = {
                        (item.snapshot.instance_id, item.snapshot.offset_stage): replace(
                            item.snapshot, connection_generation=api.connection_generation
                        )
                        for item in record.observations
                        if item.source_sha256 in allowed_sources
                        and item.snapshot.reported_state
                        == FIRST_CALIBRATION_CONFIGURATION
                    }
                    observations = []
                    for stage in (1, 2):
                        missing = {
                            instance
                            for instance in targets
                            if (instance, stage) not in known
                        }
                        if not missing:
                            continue
                        try:
                            snapshots = await api.async_offset_table_snapshot(
                                missing,
                                offset_stage=stage,
                                require_communication=True,
                                expected_cs_pins=frozenset(
                                    target_cs_pins[instance] for instance in missing
                                ),
                            )
                        except (LogEvidenceError, TimeoutError):
                            raise OffsetDiagnosticsIncomplete(
                                "fresh offset diagnostics are incomplete"
                            ) from None
                        for instance in missing:
                            item = snapshots.get(instance)
                            if item is None:
                                item = configured.get((instance, stage))
                            if (
                                item is None
                                or item.instance_id != instance
                                or item.offset_stage != stage
                                or item.connection_generation
                                != api.connection_generation
                            ):
                                raise WorkflowCapabilityUnavailable(
                                    "both effective offset stages must be known"
                                )
                            observations.append(item)
                    if observations:
                        record = await recovery.async_backup(
                            lease, source, handle.topology, tuple(observations)
                        )
                self._assert_claim(handle, revision)
                if verification_id is None:
                    plan = recovery.build_finalization_plan(record, source)
                    final = await recovery.async_review_finalization(
                        lease,
                        record,
                        source,
                        plan,
                        session_id,
                        api.connection_generation,
                    )
                    transaction = await self.transactions.async_preview(
                        handle.mac,
                        handle.topology,
                        plan,
                        source,
                        offset_finalization=final,
                        preparation_guard=live_session,
                    )
            finally:
                lease.release()
            if verification_id is not None:
                transaction = await self.transactions.async_preview_calibrated_gains(
                    handle.mac,
                    handle.topology,
                    verification_id,
                    requests,
                    frozenset(handle.calibrated_current_channels),
                    package_options=package_options,
                    offset_record=record,
                    offset_session_id=session_id,
                    offset_generation=api.connection_generation,
                    preparation_guard=live_session,
                )
                lease = await self._sessions_owner.async_acquire_calibration(handle.mac)
                try:
                    reviewed = await recovery.async_load(lease)
                    if reviewed is None or reviewed.finalization is None:
                        raise WorkflowHandleError("offset finalization review changed")
                    final = reviewed.finalization
                finally:
                    lease.release()
            self._assert_claim(handle, revision)
            handle.stock_offset_pending = True
            handle.offset_finalization_id = final.operation_id
            return {
                "operation_id": final.operation_id,
                "transaction": transaction,
                "purpose": "offset_finalization",
                "targets": final.targets,
            }
        except (
            WorkflowHandleError,
            WorkflowCapabilityUnavailable,
            CalibrationBusyError,
            MeterCommunicationError,
        ):
            raise
        except Exception:  # noqa: BLE001 - redact private recovery and source failures
            raise WorkflowCapabilityUnavailable(
                "stock offset finalization is unavailable; recovery retained"
            ) from None
        finally:
            self._release_claim(handle, revision)

    async def async_reconcile_offset_finalization(
        self, session_id: str, operation_id: str, *, timeout: float = 5.0
    ) -> dict[str, Any]:
        handle, revision = self._claim_ready_session(session_id, allow_verified=True)
        try:
            lease = await self._sessions_owner.async_acquire_calibration(handle.mac)
            claimed = None
            consumed = False
            record = None
            recovery = self._require_offset_recovery()
            try:
                record = await recovery.async_load(lease)
                if (
                    record is None
                    or record.finalization is None
                    or record.finalization.operation_id != operation_id
                ):
                    raise WorkflowHandleError("stock offset finalization changed")
                api = self._require_api()
                final = record.finalization
                if self._sessions_owner.pending_calibration(handle.mac) is not None:
                    claimed = self._sessions_owner.claim_calibration_origin(
                        lease, api, handle.binding
                    )

                def exact_claim() -> None:
                    self._assert_claim(handle, revision)
                    if (
                        claimed is not None
                        and self._sessions_owner.pending_calibration(handle.mac)
                        != claimed
                    ):
                        raise WorkflowHandleError("pending calibration origin changed")

                generation = api.connection_generation
                record = await recovery.async_reconcile_finalization(
                    lease,
                    final,
                    api,
                    source_reader=lambda: self._require_builder().async_get_config(
                        record.original.configuration
                    ),
                    claim_guard=exact_claim,
                    timeout=timeout,
                )
                if claimed is not None:
                    async with api.hold_connection_generation(generation):
                        source = await self._require_builder().async_get_config(
                            record.original.configuration
                        )
                        exact_claim()
                        await recovery.async_require_finalization(
                            lease, final, installed=True, require_confirmed=False
                        )
                        exact_claim()
                        self._sessions_owner.consume_finalized_offsets(
                            lease,
                            claimed.operation_id,
                            claimed.revision,
                            record,
                            source,
                        )
                        consumed = True
                handle.configuration_sha256 = final.proposed_sha256
                self._restore_offset_progress(handle, record)
                handle.stock_offset_pending |= (
                    self._sessions_owner.pending_calibration(handle.mac) is not None
                )
                handle.state = "offset_configuration_selected"
                return self._offset_finalization_status(record)
            except Exception, asyncio.CancelledError:
                if record is not None and record.finalization is not None:
                    await recovery.async_cancel_finalization(lease, record.finalization)
                raise
            finally:
                if (
                    claimed is not None
                    and not consumed
                    and self._sessions_owner.pending_calibration(handle.mac) == claimed
                ):
                    self._sessions_owner.release_calibration_origin_claim(
                        lease, claimed.operation_id, claimed.revision
                    )
                lease.release()
        except WorkflowHandleError, WorkflowCapabilityUnavailable, CalibrationBusyError:
            raise
        except Exception:  # noqa: BLE001 - redact private recovery and source failures
            raise WorkflowCapabilityUnavailable(
                "stock offset selection is unavailable; recovery retained"
            ) from None
        finally:
            self._release_claim(handle, revision)

    async def async_begin_offset_cycle(
        self, session_id: str, *, backup_acknowledged: bool, timeout: float = 5.0
    ) -> dict[str, Any]:
        handle, revision = self._claim_ready_session(session_id, allow_verified=True)
        try:
            lease = await self._sessions_owner.async_acquire_calibration(handle.mac)
            try:
                if self._sessions_owner.pending_calibration(handle.mac) is not None:
                    raise WorkflowHandleError(
                        "pending calibration groups remain unresolved"
                    )
                recovery = self._require_offset_recovery()
                record = await recovery.async_begin_new_cycle(
                    lease,
                    self._require_api(),
                    source_reader=lambda: self._async_calibration_snapshot(
                        handle.mac, handle.topology
                    ),
                    backup_acknowledged=backup_acknowledged,
                    claim_guard=lambda: self._assert_claim(handle, revision),
                    timeout=timeout,
                )
                handle.offset_results.clear()
                handle.offset_skipped = False
                handle.configuration_sha256 = record.original.sha256
                handle.state = "ready"
                self._restore_offset_progress(handle, record)
                return self._offset_preparation_status(record)
            finally:
                lease.release()
        except WorkflowHandleError, WorkflowCapabilityUnavailable, CalibrationBusyError:
            raise
        except Exception:  # noqa: BLE001 - redact private recovery and source failures
            raise WorkflowCapabilityUnavailable(
                "new offset cycle is unavailable; recovery retained"
            ) from None
        finally:
            self._release_claim(handle, revision)

    async def async_resume_offset_calibration(
        self,
        session_id: str,
        operation_id: str,
        board_index: int,
        stage: OffsetReadinessStage,
        *,
        preparation_acknowledged: bool,
    ) -> OffsetCalibrationResult:
        """Explicit resume; receipt/source reconciliation cannot restore clear authorization."""
        if preparation_acknowledged is not True:
            raise WorkflowHandleError("physical preparation acknowledgement is absent")
        handle, revision = self._claim_ready_session(session_id)
        try:
            self._validate_offset_target(handle, board_index, stage)
            if handle.offset_skipped or handle.configuration is None:
                raise WorkflowCapabilityUnavailable(
                    "stock offset calibration is unavailable"
                )
            api = self._require_api()
            lease = await self._sessions_owner.async_acquire_calibration(handle.mac)
            try:
                record = await self._require_offset_recovery().async_load(lease)
                if (
                    record is None
                    or record.preparation is None
                    or record.preparation.operation_id != operation_id
                    or record.preparation.stage != stage
                    or not self._require_offset_recovery().is_action_ready(
                        record, generation=api.connection_generation
                    )
                ):
                    native = bool(
                        record is not None
                        and record.preparation is not None
                        and record.preparation.mode == "native"
                    )
                    raise WorkflowHandleError(
                        "current Core native offset preparation is not ready; review readiness again"
                        if native
                        else "current Core offset preparation is not ready; new reviewed installation required"
                    )
                prepared = record.preparation
                source = await self._require_builder().async_get_config(
                    handle.configuration
                )
                _validate_source(source, handle.topology)
                document = ESPHomeConfigDocument.parse(source.content)
                entries = document.configured_offset_entries
                targets = _configured_offset_targets(
                    entries,
                    handle.topology.board_count,
                )
                if (board_index, stage) in targets:
                    raise WorkflowHandleError(
                        "Config offset values must be removed before re-running this calibration"
                    )
                if (
                    source.configuration != record.original.configuration
                    or source.sha256 != prepared.proposed_sha256
                ):
                    raise WorkflowHandleError(
                        "native offset source changed; review readiness again"
                        if prepared.mode == "native"
                        else "installed offset preparation source changed"
                    )
                substitutions = {
                    key: scalar.value
                    for key, scalar in document.substitutions.items()
                }
                if handle.binding.connection_generation != api.connection_generation:
                    handle.binding = self._calibration._rebind_after_reconnect(
                        api, handle.binding, substitutions
                    )
                self._assert_claim(handle, revision)
                handle.configuration_sha256 = source.sha256
                handle.substitutions = substitutions
                self._restore_offset_progress(handle, record)
            finally:
                lease.release()
            handle.offset_active = (board_index, stage)
            self._publish(handle)

            def renew_claim() -> None:
                self._assert_claim(handle, revision)
                self._refresh(handle)

            result = await self._calibration.async_calibrate_prepared_offset_board(
                handle.mac,
                api,
                handle.binding,
                board_index,
                prepared,
                self._require_offset_recovery(),
                source_reader=lambda: self._async_calibration_snapshot(
                    handle.mac, handle.topology
                ),
                claim_guard=renew_claim,
                timing_policy=handle.timing_policy,
                stage_one_configured=(board_index, 1) in _completed_configured_offset_targets(
                    entries, document.configured_offset_phase_entries,
                    handle.topology.board_count,
                ),
            )
            renew_claim()
            handle.offset_results[(board_index, stage)] = result
            handle.stock_offset_pending = True
            handle.state = str(result.state)
            return result
        except WorkflowHandleError, WorkflowCapabilityUnavailable, CalibrationBusyError:
            raise
        except Exception:  # noqa: BLE001 - private source/native failures are not public diagnostics
            raise WorkflowCapabilityUnavailable(
                "stock offset calibration is unavailable; recovery retained"
            ) from None
        finally:
            handle.offset_active = None
            self._release_claim(handle, revision)

    async def async_skip_offset_calibration(self, session_id: str) -> SessionStatus:
        handle, revision = self._claim_ready_session(session_id)
        try:
            if handle.offset_skipped or handle.status().offset_disposition == "completed":
                raise WorkflowHandleError("offset calibration is already finalized")
            self._assert_claim(handle, revision)
            handle.offset_skipped = True
            if self._has_pending_calibration(handle.mac):
                handle.state = str(
                    OffsetCalibrationState.APPLIED_PENDING_RESTART_VERIFICATION
                )
            self._refresh(handle)
            return self._publish(handle)
        finally:
            self._release_claim(handle, revision)

    async def async_calibrate_voltage(
        self,
        session_id: str,
        reference_id: str,
        reference_voltage: float,
        confirm_iteration: bool,
    ) -> Any:
        handle, revision = self._claim_ready_session(session_id)
        try:
            self._require_gain_retry_target(handle, "voltage", reference_id)
            groups = self._voltage_reference_groups(handle, reference_id)
            calibrated = tuple(
                (
                    group.key,
                    reference_voltage,
                    self._sessions_owner.next_calibration_iteration(
                        handle.mac, f"voltage:{group.key}"
                    ),
                )
                for group in groups
            )
            self._assert_claim(handle, revision)
            results = await self._calibration.async_calibrate_voltages(
                handle.mac,
                self._require_api(),
                handle.binding,
                calibrated,
                1.0,
                confirm_iteration=confirm_iteration,
                substitutions=handle.substitutions,
                timing_policy=handle.timing_policy,
            )
            self._assert_claim(handle, revision)
            for result in results:
                if result.gain_evidence is not None and result.gain_evidence.flash_saved:
                    handle.calibration_sources[result.gain_evidence.instance_id] = "flash"
            self._record_gain_outcome(handle, "voltage", reference_id, results)
            self._refresh(handle)
            self._publish(handle)
            return results
        finally:
            self._release_claim(handle, revision)

    @staticmethod
    def _require_gain_retry_target(
        handle: _SessionHandle,
        target: Literal["voltage", "current"],
        target_id: str,
        channels: tuple[int, ...] = (),
    ) -> None:
        recovery = handle.gain_recovery
        if recovery is None:
            return
        if (
            recovery.target != target
            or recovery.target_id != target_id
            or (
                target == "current"
                and channels != recovery.results[0].changed_channels
            )
            or any(
                result.state != CalibrationState.APPLIED_PENDING_RESTART_VERIFICATION
                and not result.retry_allowed
                for result in recovery.results
            )
        ):
            raise WorkflowHandleError("resolve the current gain calibration recovery first")

    @staticmethod
    def _record_gain_outcome(
        handle: _SessionHandle,
        target: Literal["voltage", "current"],
        target_id: str,
        results: tuple[CalibrationResult, ...],
    ) -> None:
        failure = next(
            (
                result
                for result in results
                if result.state != CalibrationState.APPLIED_PENDING_RESTART_VERIFICATION
            ),
            None,
        )
        handle.state = str(failure.state) if failure else "applied_pending_restart_verification"
        handle.gain_recovery = None
        if failure:
            # The panel only needs restore availability, and full tables can exceed the wire depth.
            restore_available: dict[str, object] = {"available": True}
            retained_results = tuple(
                replace(result, restore_evidence=restore_available)
                if result.restore_evidence is not None
                else result
                for result in results
            )
            handle.gain_recovery = GainRecovery(target, target_id, retained_results)

    @staticmethod
    def _voltage_reference_groups(
        handle: _SessionHandle, reference_id: str
    ) -> tuple[Any, ...]:
        configuration = handle.meter_configuration
        if configuration is None:
            if not handle.binding.native:
                raise WorkflowHandleError("meter configuration is unavailable")
            references = voltage_reference_topology_from_legacy(handle.topology).references
        else:
            references = tuple(
                (reference.reference_id, reference.group_keys)
                for reference in configuration.meter.voltage_references
            )
        groups_by_key = {group.key: group for group in handle.binding.groups}
        assigned = [key for _, group_keys in references for key in group_keys]
        if not assigned or len(assigned) != len(set(assigned)):
            raise WorkflowHandleError("voltage reference group assignments are invalid")
        if set(assigned) != set(groups_by_key):
            raise WorkflowHandleError(
                "voltage reference group assignments are incomplete"
            )
        matched = [group_keys for item_id, group_keys in references if item_id == reference_id]
        if len(matched) != 1 or not matched[0]:
            raise WorkflowHandleError("unknown voltage reference")
        try:
            return tuple(groups_by_key[key] for key in matched[0])
        except KeyError:
            raise WorkflowHandleError(
                "voltage reference group assignments are invalid"
            ) from None

    async def async_calibrate_current(
        self,
        session_id: str,
        references: tuple[Mapping[str, Any], ...],
        confirm_iteration: bool,
        pending_multipliers: tuple[Mapping[str, Any], ...] = (),
    ) -> Any:
        handle, revision = self._claim_ready_session(session_id)
        try:
            pending: dict[int, float] = {}
            for item in pending_multipliers:
                channel = int(item["channel"])
                multiplier = float(item["reporting_multiplier"])
                if (
                    channel in pending
                    or not 1 <= channel <= handle.topology.ct_count
                    or multiplier not in REPORTING_MULTIPLIERS
                ):
                    raise WorkflowHandleError("pending reporting multipliers are invalid")
                pending[channel] = multiplier
            calibrated: list[tuple[int, float, float]] = []
            for item in references:
                channel = int(item["channel"])
                if not 1 <= channel <= handle.topology.ct_count:
                    raise WorkflowHandleError("unknown current channel")
                calibrated.append(
                    (
                        channel,
                        float(item["reference"]),
                        await self._reporting_multiplier(
                            handle,
                            channel,
                            (
                                float(item["reporting_multiplier"])
                                if item.get("reporting_multiplier") is not None
                                else None
                            ),
                            pending,
                        ),
                    )
                )
            channels = tuple(item[0] for item in calibrated)
            if not channels:
                raise ValueError("current calibration requires at least one reference")
            target_id = str(channels[0])
            self._require_gain_retry_target(handle, "current", target_id, channels)
            operation = "current:" + ",".join(map(str, channels))
            iteration = self._sessions_owner.next_calibration_iteration(
                handle.mac, operation
            )
            self._assert_claim(handle, revision)
            result = await self._calibration.async_calibrate_currents(
                handle.mac,
                self._require_api(),
                handle.binding,
                tuple(calibrated),
                1.0,
                iteration=iteration,
                confirm_iteration=confirm_iteration,
                substitutions=handle.substitutions,
                timing_policy=handle.timing_policy,
            )
            self._assert_claim(handle, revision)
            if result.gain_evidence is not None and result.gain_evidence.flash_saved:
                handle.calibration_sources[result.gain_evidence.instance_id] = "flash"
                handle.calibrated_current_channels.update(result.changed_channels)
                for channel in result.changed_channels:
                    if channel in pending:
                        handle.pending_reporting_multipliers[channel] = pending[channel]
            self._record_gain_outcome(handle, "current", target_id, (result,))
            self._refresh(handle)
            self._publish(handle)
            return result
        finally:
            self._release_claim(handle, revision)

    async def async_restart_and_verify_gains(self, session_id: str) -> Any:
        """Independently verify gains without completing pending stock offsets."""
        handle, revision = self._claim_ready_session(session_id)
        try:
            self._require_interrupted_gain_evidence(handle)
            if handle.gain_recovery is not None:
                raise WorkflowHandleError("resolve the current gain calibration recovery first")
            if not handle.stock_offset_pending:
                raise WorkflowHandleError("pending stock offset recovery is absent")
            self._assert_claim(handle, revision)
            result = await self._calibration.async_verify_gains_after_restart(
                handle.mac,
                self._require_api(),
                handle.binding,
                substitutions=handle.substitutions,
            )
            self._assert_claim(handle, revision)
            handle.binding = result.binding
            handle.interrupted_gain_groups = frozenset()
            handle.state = "gains_verified_offsets_pending"
            self._refresh(handle)
            self._publish(handle)
            return result.record
        finally:
            self._release_claim(handle, revision)

    async def async_restart_and_verify(self, session_id: str) -> Any:
        handle, revision = self._claim_ready_session(session_id)
        try:
            self._require_interrupted_gain_evidence(handle)
            if handle.gain_recovery is not None:
                raise WorkflowHandleError("resolve the current gain calibration recovery first")
            self._assert_claim(handle, revision)
            if handle.stock_offset_pending:
                raise WorkflowHandleError("stock offset results require configuration handoff")
            result = await self._calibration.async_verify_after_restart(
                handle.mac,
                self._require_api(),
                handle.binding,
                substitutions=handle.substitutions,
                allow_gain_only=True,
            )
            self._assert_claim(handle, revision)
            handle.binding = result.binding
            handle.interrupted_gain_groups = frozenset()
            handle.state = "verified"
            self._refresh(handle)
            self._publish(handle)
            return result.record
        finally:
            self._release_claim(handle, revision)

    async def async_complete_calibration_without_changes(
        self, session_id: str
    ) -> SessionStatus:
        handle = self._session(session_id)
        self._require_interrupted_gain_evidence(handle)
        if handle.gain_recovery is not None:
            raise WorkflowHandleError("resolve the current gain calibration recovery first")
        if handle.stock_offset_pending:
            raise WorkflowHandleError("stock offset results require configuration handoff")
        if self._sessions_owner.pending_calibration(handle.mac) is not None or (
            handle.state != "verified"
            and handle.state not in {"ready", "stable", "unstable"}
        ):
            raise WorkflowHandleError(
                "calibration changes require restart verification"
            )
        if handle.state == "verified":
            return self._status(handle)
        handle, revision = self._claim_ready_session(session_id)
        try:
            self._assert_claim(handle, revision)
            handle.state = "verified"
            self._refresh(handle)
            return self._publish(handle)
        finally:
            self._release_claim(handle, revision)

    def _require_interrupted_gain_evidence(self, handle: _SessionHandle) -> None:
        if not handle.interrupted_gain_groups:
            return
        pending = self._sessions_owner.pending_calibration(handle.mac)
        groups = pending.expected_phase_gains.keys() if pending is not None else ()
        if not handle.interrupted_gain_groups.issubset(groups):
            raise InterruptedGainRecoveryError(
                "Repeat gain calibration on the affected meter groups before finishing."
            )

    async def async_preview_calibrated_gains(
        self,
        session_id: str,
        verification_id: str,
        changes: tuple[Mapping[str, Any], ...] = (),
        package_options: Mapping[str, Any] | None = None,
    ) -> Any:
        """Open the existing reviewed YAML transaction for a verified session."""
        handle = self._session(session_id)
        if handle.state != "verified" or self.transactions is None:
            raise WorkflowHandleError("calibration source handoff is unavailable")
        requests = _ct_change_requests(changes)
        requested_by_channel = {request.channel: request for request in requests}
        if any(
            requested_by_channel.get(channel) is None
            or requested_by_channel[channel].reporting_multiplier != multiplier
            for channel, multiplier in handle.pending_reporting_multipliers.items()
        ):
            raise WorkflowHandleError(
                "calibrated reporting multiplier is missing from final CT changes"
            )
        calibrated_channels = frozenset(handle.calibrated_current_channels)
        if requests or calibrated_channels or package_options is not None:
            args = (
                handle.mac,
                handle.topology,
                verification_id,
                requests,
                calibrated_channels,
            )
            if package_options is None:
                return await self.transactions.async_preview_calibrated_gains(*args)
            return await self.transactions.async_preview_calibrated_gains(
                *args, package_options=package_options
            )
        return await self.transactions.async_preview_calibrated_gains(
            handle.mac, handle.topology, verification_id
        )

    async def async_clear_calibration_flash(
        self, session_id: str, verification_id: str, transaction_id: str
    ) -> Any:
        """Clear only installed, gain-only groups and prove YAML is authoritative."""
        handle, revision = self._claim_ready_session(session_id, allow_verified=True)
        lease = None
        try:
            if handle.state not in {"verified", "offset_configuration_selected"} or handle.stock_offset_pending:
                raise WorkflowHandleError("calibration source handoff is unavailable")
            lease = await self._sessions_owner.async_acquire_calibration(handle.mac)
            record = await self._store.async_get_verified_calibration(handle.mac)
            if record is None or record.verification_id != verification_id:
                raise WorkflowHandleError("calibrated firmware installation is unverified")
            if record.has_offset_calibration:
                raise WorkflowHandleError(
                    "YAML handoff is unavailable; offset calibration remains saved "
                    "in flash"
                )
            if (
                record.source_handoff_transaction_id != transaction_id
                or not record.source_handoff_firmware_installed
                or record.source_handoff_available
            ):
                raise WorkflowHandleError("calibrated firmware installation is unverified")
            api = self._require_api()
            if handle.binding.connection_generation != api.connection_generation:
                handle.binding = handle.binding.rebind(
                    EntityCatalog(api.entities, api.connection_generation),
                    handle.substitutions,
                )
            groups = {
                group.key.replace("main_", "meter_main"): (group, index * 3 + 1)
                for index, group in enumerate(handle.binding.groups)
            }
            instance_ids = {group.instance_id for group in record.groups}
            if not instance_ids.issubset(groups):
                raise WorkflowHandleError("verified calibration groups are unavailable")
            # An installed CT selection can replace an uncalibrated phase's current gain.
            installed_current_gains = {
                selection.channel: selection.raw_gain_ct
                for selection in await self._store.async_get_ct_selections(handle.mac)
            }
            generation = handle.binding.connection_generation
            for verified in sorted(record.groups, key=lambda group: group.instance_id):
                group, first_channel = groups[verified.instance_id]
                restore = group.restore_gain.descriptor
                expected_gains = tuple(
                    (voltage, installed_current_gains.get(channel, current))
                    for channel, (voltage, current) in enumerate(verified.phase_gains, first_channel)
                )
                self._assert_claim(handle, revision)
                try:
                    await api.async_clear_gain_calibration(
                        restore.key,
                        device_id=restore.device_id,
                        connection_generation=generation,
                        target_instance_id=verified.instance_id,
                        button_name=restore.name,
                        expected_phase_gains=expected_gains,
                    )
                except LogEvidenceError as error:
                    raise WorkflowHandleError("flash calibration clear could not be verified") from error
            async with api.hold_connection_generation(generation):
                self._assert_claim(handle, revision)
                if not await self._store.async_complete_verified_calibration_handoff(
                    handle.mac, verification_id, transaction_id
                ):
                    raise WorkflowHandleError("calibration source handoff is stale")
            self._assert_claim(handle, revision)
            handle.calibration_sources.update(dict.fromkeys(instance_ids, "configuration"))
            self._refresh(handle)
            self._publish(handle)
            return replace(
                record, source_authority=CalibrationSourceAuthority.CONFIGURATION
            )
        finally:
            if lease is not None:
                lease.release()
            self._release_claim(handle, revision)

    async def async_cancel_session(self, session_id: str) -> SessionStatus:
        handle = self._session(session_id)
        with self._guard(handle.mac):
            handle = self._session_locked(session_id)
            if (
                (handle.offset_preparation_id is not None or handle.offset_finalization_id is not None)
                and self._sessions_owner.is_config_locked(handle.mac)
                and not self._sessions_owner.is_calibration_locked(handle.mac)
            ):
                raise CalibrationBusyError(
                    "finish the configuration transaction before cancelling preparation"
                )
            active_task = handle.active_task
            cleanup_task = self._start_session_cleanup(
                handle, active_task, cancel_preparation=True
            )
            handle.revoked = True
            handle.revision += 1
            handle.state = "cancelled"
            status = self._publish(handle)
            self._sessions.pop(session_id, None)
            self._subscribers.pop(session_id, None)
        try:
            caller_cancelled = await _wait_for_owned_cleanup(cleanup_task)
        finally:
            if cleanup_task.done():
                self._session_cleanup_tasks.pop(session_id, None)
        if caller_cancelled:
            raise asyncio.CancelledError
        return status

    async def async_close_session(self, session_id: str) -> dict[str, Any]:
        if session_id in self._closed_sessions and session_id not in self._sessions:
            return {"session_id": session_id, "closed": True}
        handle = self._session(session_id)
        with self._guard(handle.mac):
            handle = self._session_locked(session_id)
            if (
                handle.active_task is not None
                or handle.state not in {"verified", "offset_configuration_selected"}
                or handle.stock_offset_pending
                or self._sessions_owner.pending_calibration(handle.mac) is not None
            ):
                raise WorkflowHandleError("calibration session is not terminal")
            cleanup_task = self._start_session_cleanup(handle, None)
            handle.revoked = True
            handle.revision += 1
            self._sessions.pop(session_id, None)
            self._subscribers.pop(session_id, None)
            self._closed_sessions.add(session_id)
        try:
            caller_cancelled = await _wait_for_owned_cleanup(cleanup_task)
        finally:
            if cleanup_task.done():
                self._session_cleanup_tasks.pop(session_id, None)
        if caller_cancelled:
            raise asyncio.CancelledError
        return {"session_id": session_id, "closed": True}

    def subscribe_session(
        self, session_id: str, callback: Callable[[SessionStatus], None]
    ) -> Callable[[], None]:
        self._session(session_id)
        subscribers = self._subscribers.setdefault(session_id, set())
        subscribers.add(callback)

        def unsubscribe() -> None:
            subscribers.discard(callback)
            if not subscribers:
                self._subscribers.pop(session_id, None)

        return unsubscribe

    async def async_verify(
        self,
        mac: str,
        *,
        expected_instance_ids: frozenset[str] | None = None,
    ) -> ReconnectEvidence:
        api = self._require_api()
        await api.async_reconnect()
        handle = next(
            (
                item
                for item in self._sessions.values()
                if item.mac == canonical_mac(mac)
            ),
            None,
        )
        document: ESPHomeConfigDocument | None = None
        source: ESPHomeConfigSnapshot | None = None
        if handle is None:
            device_id = self._esphome_entry_id
            if device_id is None:
                raise WorkflowCapabilityUnavailable("device identity is unavailable")
            device = self._device(device_id)
            topology_result = await self.async_get_topology(device_id)
            topology = (
                topology_result["topology"]
                if isinstance(topology_result, dict)
                else topology_result
            )
            substitutions: Mapping[str, str] = {}
            if self._builder is not None:
                snapshot = await self._async_snapshot(device)
                source = snapshot
                document = ESPHomeConfigDocument.parse(snapshot.content)
                substitutions = {
                    key: scalar.value for key, scalar in document.substitutions.items()
                }
        else:
            topology = handle.topology
            substitutions = handle.substitutions
        if expected_instance_ids is None:
            await api.async_check_meter_communication(topology.group_count)
        else:
            if not expected_instance_ids:
                raise OffsetChipIdentityUnavailable(
                    "selected offset chip identities are unavailable"
                )
            if handle is not None:
                source = await self._async_calibration_snapshot(mac, topology)
            if source is None:
                raise OffsetChipIdentityUnavailable(
                    "selected offset chip identities are unavailable"
                )
            try:
                expected_cs_pins = frozenset(
                    source_offset_cs_pins(
                        source, topology, expected_instance_ids
                    ).values()
                )
            except Exception:  # noqa: BLE001 - source parser details stay private
                raise OffsetChipIdentityUnavailable(
                    "selected offset chip identities are unavailable"
                ) from None
            await api.async_check_meter_communication(
                len(expected_instance_ids), expected_cs_pins=expected_cs_pins
            )
        catalog = EntityCatalog(api.entities, api.connection_generation)
        sensors = catalog.by_kind("sensor")
        sensor_object_ids = Counter(entity.object_id for entity in sensors)
        duplicates = frozenset(
            object_id
            for object_id, count in sensor_object_ids.items()
            if count > 1
        )
        if handle is not None:
            binding = handle.binding.rebind(catalog, handle.substitutions)
            handle.binding = binding
            current_sensors = {
                channel.channel: channel.current_sensor.descriptor
                for channel in binding.channels
                if channel.current_sensor is not None
            }
        elif self._builder is None:
            binding = bind_native_meter(catalog, topology)
            current_sensors = {
                channel.channel: channel.current_sensor.descriptor
                for channel in binding.channels
                if channel.current_sensor is not None
            }
        else:
            if document is None:
                raise WorkflowCapabilityUnavailable(
                    "configuration snapshot is unavailable"
                )
            current_sensors = _configured_current_sensors(
                catalog,
                substitutions,
                _configured_enabled_channels(document, topology),
            )
        return ReconnectEvidence(
            canonical_mac(mac),
            topology,
            {
                channel: entity.name.removesuffix(" Amps")
                for channel, entity in current_sensors.items()
            },
            len(current_sensors),
            frozenset((entity.object_id, entity.name) for entity in sensors),
            duplicates,
        )

    async def async_close(self) -> None:
        if self._closed:
            return
        task = self._close_task
        if task is None or (
            task.done() and (task.cancelled() or task.exception() is not None)
        ):
            if task is not None and task.done() and not task.cancelled():
                task.exception()
            self._closing = True
            task = self._close_task = asyncio.create_task(self._async_close_owned())
        caller_cancelled = await _wait_for_owned_cleanup(task)
        if caller_cancelled:
            raise asyncio.CancelledError

    async def _async_close_owned(self) -> None:
        errors: list[BaseException] = []
        plans = tuple(self._plans.values())
        sessions = tuple(self._sessions.values())
        cleanup_tasks = set(self._session_cleanup_tasks.values())
        for session in sessions:
            with self._guard(session.mac):
                session.revoked = True
                session.revision += 1
                active_task = session.active_task
                cleanup_tasks.add(self._start_session_cleanup(session, active_task))
        if cleanup_tasks:
            results = await asyncio.gather(*cleanup_tasks, return_exceptions=True)
            errors.extend(
                result
                for result in results
                if isinstance(result, BaseException)
                and not isinstance(result, asyncio.CancelledError)
            )
        self._label_previews.clear()
        reading_tasks = tuple(self._reading_tasks)
        for reading_task in reading_tasks:
            reading_task.cancel()
        if reading_tasks:
            await asyncio.gather(*reading_tasks, return_exceptions=True)
        self._reading_tasks.clear()
        self._plans.clear()
        inspections = tuple(self._inspections.values())
        self._inspections.clear()
        self._sessions.clear()
        self._subscribers.clear()
        self._closed_sessions.clear()
        self._session_cleanup_tasks.clear()
        self._cleaning_macs.clear()
        builder = self._builder
        for plan in plans:
            try:
                plan.scrub()
            except BaseException as error:  # noqa: BLE001 - scrub every handle
                errors.append(error)
        for inspection in inspections:
            try:
                inspection.scrub()
            except BaseException as error:  # noqa: BLE001 - scrub every handle
                errors.append(error)
        if builder is not None:
            try:
                await builder.async_close()
            except BaseException as error:  # noqa: BLE001 - report after local scrub
                errors.append(error)
            else:
                self._builder = None
        if errors:
            raise BaseExceptionGroup("workflow cleanup failed", errors)
        self.transactions = None
        self._api = None
        self._session_guards.clear()
        self._closed = True
        self._closing = False

    async def _async_calibration_snapshot(
        self, mac: str, topology: MeterTopology
    ) -> ESPHomeConfigSnapshot:
        snapshot = await self._async_optional_calibration_snapshot(mac, topology)
        if snapshot is None:
            raise WorkflowCapabilityUnavailable("calibration source handoff is unavailable")
        return snapshot

    async def _async_optional_calibration_snapshot(
        self, mac: str, topology: MeterTopology
    ) -> ESPHomeConfigSnapshot | None:
        handle = next(
            (
                item
                for item in self._sessions.values()
                if item.mac == canonical_mac(mac) and item.topology == topology
            ),
            None,
        )
        if handle is None:
            raise WorkflowHandleError("calibration session is stale")
        if handle.configuration is None:
            return None
        if await self._async_builder_configuration(
            handle.device_id, handle.configuration, expected_mac=handle.mac,
        ) != handle.configuration:
            raise WorkflowCapabilityUnavailable("configuration ownership changed")
        snapshot = await self._require_builder().async_get_config(handle.configuration)
        if (
            handle.configuration_sha256 is not None
            and snapshot.sha256 != handle.configuration_sha256
        ):
            raise WorkflowHandleError("calibration configuration is stale")
        return replace(
            snapshot,
            configuration_authoritative=handle.configuration_authoritative,
        )

    async def _async_trusted_voltage_fingerprint(
        self,
        mac: str,
        document: ESPHomeConfigDocument,
        topology: MeterTopology,
    ) -> str | None:
        return verified_voltage_reference_fingerprint(
            document,
            topology,
            await self._store.async_get_meter_configuration(mac),
        )

    async def _reporting_multiplier(
        self,
        handle: _SessionHandle,
        channel: int,
        confirmed: float | None,
        pending: Mapping[int, float] | None = None,
    ) -> float:
        if handle.configuration is not None:
            authoritative = (await self._inventory_for_handle(handle)).channels[
                channel - 1
            ].reporting_multiplier
            if confirmed is not None and confirmed != authoritative:
                if pending is not None and pending.get(channel) == confirmed:
                    return confirmed
                raise WorkflowHandleError(
                    "reporting multiplier confirmation is stale"
                )
            return authoritative
        if confirmed is None:
            raise WorkflowCapabilityUnavailable(
                "reporting multiplier confirmation is required"
            )
        if (
            isinstance(confirmed, bool)
            or confirmed not in REPORTING_MULTIPLIERS
        ):
            raise WorkflowHandleError("reporting multiplier is outside supported range")
        return confirmed

    async def _inventory_for_handle(self, handle: _SessionHandle) -> CTInventory:
        if handle.configuration is None:
            raise WorkflowCapabilityUnavailable("configuration inventory is unavailable")
        snapshot = await self._require_builder().async_get_config(handle.configuration)
        selections = _selections_for_topology(
            await self._store.async_get_ct_selections(handle.mac), handle.topology
        )
        return CTInventory.from_document(
            ESPHomeConfigDocument.parse(snapshot.content),
            handle.topology,
            CTPresetCatalog.load(),
            snapshot.sha256,
            selections,
            _stored_reporting_multipliers(selections, snapshot.sha256),
        )

    async def _async_snapshot(self, device: DiscoveredDevice) -> ESPHomeConfigSnapshot:
        builder = self._require_builder()
        configuration = await self._async_builder_configuration(
            device.entry_id, device.configuration,
        )
        if configuration is None:
            raise WorkflowCapabilityUnavailable(
                "the Device Builder configuration is unavailable"
            )
        snapshot = await builder.async_get_config(configuration)
        document = ESPHomeConfigDocument.parse(snapshot.content)
        source_is_official = (
            package_graph_owner_is_official(document)
            if document.package_references or document.unresolved_package_sources
            else is_supported_project(document.project_name)
        )
        return replace(
            snapshot,
            configuration_authoritative=source_is_official,
        )

    async def async_assert_configuration_owner(
        self, mac: str, configuration: str,
    ) -> None:
        """Check the live device-to-file association before a filename-based operation."""
        device_id = self._esphome_entry_id
        if device_id is None:
            raise WorkflowHandleError("configuration meter identity changed")
        if await self._async_builder_configuration(
            device_id, configuration, expected_mac=mac,
        ) != configuration:
            raise WorkflowCapabilityUnavailable("configuration ownership changed")

    async def _async_builder_configuration(
        self, device_id: str, known_configuration: str | None,
        *, expected_mac: str | None = None,
    ) -> str | None:
        list_devices = getattr(self._require_builder(), "async_list_devices", None)
        if not callable(list_devices):
            return known_configuration
        if expected_mac is not None and self._mac(device_id) != expected_mac:
            raise WorkflowHandleError("configuration meter identity changed")
        return device_builder_status(
            self._entry(device_id), await list_devices(), strict=True,
        ).configuration

    def _calibration_source_topology(
        self,
        snapshot: ESPHomeConfigSnapshot,
        document: ESPHomeConfigDocument,
    ) -> MeterTopology:
        if self._esphome_entry_id is None:
            raise WorkflowHandleError("calibration device is not bound")
        return self._topology_from_document(
            document, self._device(self._esphome_entry_id), snapshot.sha256,
            snapshot.configuration,
        )

    def _topology_from_document(
        self,
        document: ESPHomeConfigDocument,
        device: DiscoveredDevice,
        source_sha256: str,
        configuration: str,
    ) -> MeterTopology:
        """Use strict config topology, with only a prior explicit admission escape hatch."""
        try:
            return topology_from_config(
                document, native_project_name=_native_project_name(device)
            )
        except (TopologyMismatchError, TopologyParseError) as original_error:
            admission = self._inspection_admission(device.entry_id)
            if (
                admission is None
                or admission["configuration"] != configuration
            ):
                raise
            try:
                if admission["mac"] != self._mac(device.entry_id):
                    raise TopologyMismatchError("inspection identity changed")
                if admission["source_sha256"] != source_sha256:
                    manager = self.transactions
                    if (
                        manager is None
                        or not manager._is_proposed_source_authorized(
                            admission["mac"],
                            configuration,
                            cast(str, admission["source_sha256"]),
                            document.content,
                        )
                    ):
                        raise TopologyMismatchError(
                            "configuration is not authorized by an active transaction"
                        )
                preliminary = topology_from_inspection(
                    document,
                    native_project_name=_native_project_name(device),
                    physical_chip_count=None,
                )
                if admission["physical_chip_count"] != preliminary.group_count:
                    raise TopologyMismatchError("inspection topology changed")
                return topology_from_inspection(
                    document,
                    native_project_name=_native_project_name(device),
                    physical_chip_count=admission["physical_chip_count"],
                )
            except (TopologyMismatchError, TopologyParseError, WorkflowHandleError):
                raise original_error

    def _inspection_candidate(self, device_id: str) -> ExistingDeviceCandidate:
        if self._closed or self._closing:
            raise WorkflowHandleError("workflow is closed")
        entry = self._entry(device_id)
        if getattr(entry, "domain", None) != "esphome":
            raise WorkflowHandleError("device is not available")
        candidate = existing_device_candidate(entry)
        if candidate.entry_id != device_id:
            raise WorkflowHandleError("device is not available")
        return candidate

    async def _assert_inspection_current(
        self, device_id: str, builder: LazyDeviceBuilder
    ) -> _InspectionHandle:
        self._prune_inspections()
        handle = self._inspections.get(device_id)
        if handle is None:
            raise WorkflowHandleError("inspection is stale; inspect again")
        entry = self._entry(device_id)
        status = device_builder_status(
            entry, await builder.async_list_devices(), strict=True
        )
        if status.configuration != handle.configuration:
            raise WorkflowHandleError("inspection is stale; inspect again")
        snapshot = await builder.async_get_config(handle.configuration)
        if (
            snapshot.sha256 != handle.source_sha256
            or sha256(snapshot.content.encode()).hexdigest() != snapshot.sha256
        ):
            raise WorkflowHandleError("inspection is stale; inspect again")
        if self._mac(device_id) != handle.mac:
            raise WorkflowHandleError("inspection is stale; inspect again")
        document = ESPHomeConfigDocument.parse(snapshot.content)
        try:
            topology = topology_from_inspection(
                document,
                native_project_name=_project_name(entry),
                physical_chip_count=handle.topology.group_count,
            )
        except (TopologyMismatchError, TopologyParseError) as error:
            raise WorkflowHandleError("inspection is stale; inspect again") from error
        if topology != handle.topology:
            raise WorkflowHandleError("inspection is stale; inspect again")
        handle.expires_at = self._deadline()
        return handle

    def _inspection_admission(
        self, device_id: str
    ) -> dict[str, str | int] | None:
        entries_reader = getattr(self._hass.config_entries, "async_entries", None)
        if not callable(entries_reader):
            return None
        helper = next(
            (
                entry
                for entry in entries_reader(DOMAIN)
                if getattr(entry, "domain", None) == DOMAIN
            ),
            None,
        )
        if helper is None:
            return None
        helper_data = getattr(helper, "data", {})
        if not isinstance(helper_data, Mapping):
            return None
        admission = helper_data.get(CONF_INSPECTION_ADMISSION)
        if not isinstance(admission, Mapping):
            return None
        if (
            admission.get("device_id") != device_id
            or not isinstance(admission.get("mac"), str)
            or not isinstance(admission.get("configuration"), str)
            or not isinstance(admission.get("source_sha256"), str)
            or not isinstance(admission.get("physical_chip_count"), int)
        ):
            return None
        return {
            "device_id": device_id,
            "mac": admission["mac"],
            "configuration": admission["configuration"],
            "source_sha256": admission["source_sha256"],
            "physical_chip_count": admission["physical_chip_count"],
        }

    def _record_inspection_admission(self, handle: _InspectionHandle) -> None:
        entries_reader = getattr(self._hass.config_entries, "async_entries", None)
        updater = getattr(self._hass.config_entries, "async_update_entry", None)
        if not callable(entries_reader) or not callable(updater):
            return
        helper = next(
            (
                entry
                for entry in entries_reader(DOMAIN)
                if getattr(entry, "domain", None) == DOMAIN
            ),
            None,
        )
        if helper is None:
            return
        data = dict(getattr(helper, "data", {}) or {})
        data[CONF_INSPECTION_ADMISSION] = {
            "device_id": handle.device_id,
            "mac": handle.mac,
            "configuration": handle.configuration,
            "source_sha256": handle.source_sha256,
            "physical_chip_count": handle.topology.group_count,
        }
        updater(helper, data=data)

    def _advance_inspection_admission(
        self, device_id: str, source_sha256: str, proposed_sha256: str
    ) -> None:
        """Advance custom-source admission only after a verified transaction."""
        admission = self._inspection_admission(device_id)
        if admission is None or admission["source_sha256"] != source_sha256:
            return
        entries_reader = getattr(self._hass.config_entries, "async_entries", None)
        updater = getattr(self._hass.config_entries, "async_update_entry", None)
        if not callable(entries_reader) or not callable(updater):
            return
        helper = next(
            (
                entry
                for entry in entries_reader(DOMAIN)
                if getattr(entry, "domain", None) == DOMAIN
            ),
            None,
        )
        if helper is None:
            return
        data = dict(getattr(helper, "data", {}) or {})
        current = data.get(CONF_INSPECTION_ADMISSION)
        if not isinstance(current, Mapping) or current.get("source_sha256") != source_sha256:
            return
        data[CONF_INSPECTION_ADMISSION] = {
            **dict(current),
            "source_sha256": proposed_sha256,
        }
        updater(helper, data=data)
        handle = self._inspections.get(device_id)
        if handle is not None and handle.source_sha256 == source_sha256:
            handle.source_sha256 = proposed_sha256

    def _prune_inspections(self) -> None:
        for device_id, handle in tuple(self._inspections.items()):
            if self._clock() >= handle.expires_at:
                self._inspections.pop(device_id, None)
                handle.scrub()

    def _device(self, device_id: str) -> DiscoveredDevice:
        if self._closed or self._closing:
            raise WorkflowHandleError("workflow is closed")
        if self._esphome_entry_id is not None and device_id != self._esphome_entry_id:
            raise WorkflowHandleError("device is not owned by this entry")
        device = next(
            (
                item
                for item in self._provisioning.snapshot.devices
                if item.entry_id == device_id
            ),
            None,
        )
        if device is None:
            entry = self._entry(device_id)
            project_name = getattr(
                getattr(getattr(entry, "runtime_data", None), "device_info", None),
                "project_name",
                None,
            )
            if not isinstance(project_name, str):
                if self._inspection_admission(device_id) is None:
                    raise WorkflowHandleError("device is not available")
                project_name = "unknown"
            device = DiscoveredDevice(device_id, entry.title, project_name)
        return device

    def _adoption_device(self, device_id: str) -> DiscoveredDevice:
        if self._closed or self._closing:
            raise WorkflowHandleError("workflow is closed")
        device = next(
            (
                item
                for item in self._provisioning.snapshot.devices
                if item.entry_id == device_id
            ),
            None,
        )
        if device is None:
            entry = self._entry(device_id)
            project_name = _project_name(entry)
            if getattr(entry, "domain", None) != "esphome":
                raise WorkflowHandleError("device is not available")
            if not isinstance(project_name, str):
                project_name = "unknown"
            device = DiscoveredDevice(
                device_id,
                entry.title,
                project_name,
                _project_version(entry),
            )
        return device

    def _assert_rebind_idle(self, device_id: str) -> None:
        current = self._esphome_entry_id
        if current is None or current == device_id:
            return
        if self._hass.config_entries.async_get_entry(current) is None:
            # HA may remove the old entry before the workflow releases its work.
            owned_macs = {handle.mac for handle in self._sessions.values()} | {
                transaction.mac for transaction in self._sessions_owner._transactions()
            }
            for mac in owned_macs:
                self._assert_meter_idle(mac)
            if self._cleaning_macs or self._sessions_owner.has_config_lock():
                raise CalibrationBusyError("the previous meter still has active work")
            return
        self._assert_meter_idle(self._mac(current))

    def _assert_meter_idle(self, mac: str) -> None:
        with self._guard(mac):
            self._prune_device_sessions_locked(mac)
            if any(
                handle.mac == mac and (
                    handle.state not in {"verified", "cancelled"}
                    or handle.active_task is not None
                )
                for handle in self._sessions.values()
            ):
                raise CalibrationBusyError(mac)
        if mac in self._cleaning_macs or self._sessions_owner.is_config_locked(mac):
            raise CalibrationBusyError(mac)
        if self.transactions is not None:
            transaction = self.transactions.active_status(mac)
            if transaction is not None and (
                getattr(transaction, "rollback_available", True)
                or getattr(transaction, "state", None)
                not in {"verified", "failed", "rolled_back"}
            ):
                raise CalibrationBusyError(mac)

    def _entry(self, device_id: str) -> Any:
        getter = getattr(self._hass.config_entries, "async_get_entry", None)
        entry = getter(device_id) if getter is not None else None
        if entry is None:
            raise WorkflowHandleError("device is not available")
        return entry

    def _mac(self, device_id: str) -> str:
        unique_id = getattr(self._entry(device_id), "unique_id", None)
        if not isinstance(unique_id, str):
            raise WorkflowHandleError("device identity is unavailable")
        try:
            return canonical_mac(unique_id)
        except ValueError:
            raise WorkflowHandleError("device identity is unavailable") from None

    def _plan(self, plan_id: str, device_id: str, source_sha256: str) -> _PlanHandle:
        plan = self._plans.get(plan_id)
        if (
            plan is None
            or self._clock() >= plan.expires_at
            or plan.device_id != device_id
            or plan.snapshot.sha256 != source_sha256
        ):
            if plan is not None:
                self._plans.pop(plan_id, None)
                plan.scrub()
            raise WorkflowHandleError("plan is stale")
        return plan

    def _session(self, session_id: str) -> _SessionHandle:
        handle = self._sessions.get(session_id)
        if handle is None:
            raise WorkflowHandleError("session is stale")
        with self._guard(handle.mac):
            return self._session_locked(session_id)

    def _session_locked(self, session_id: str) -> _SessionHandle:
        handle = self._sessions.get(session_id)
        if handle is None or handle.revoked or self._clock() >= handle.expires_at:
            if handle is not None:
                self._revoke_expired_locked(handle)
            raise WorkflowHandleError("session is stale")
        return handle

    def _claim_ready_session(
        self, session_id: str, *, allow_verified: bool = False
    ) -> tuple[_SessionHandle, int]:
        handle = self._session(session_id)
        task = asyncio.current_task()
        if task is None:
            raise RuntimeError("calibration operations require an asyncio task")
        with self._guard(handle.mac):
            handle = self._session_locked(session_id)
            if not handle.safety_acknowledged or not handle.preflight.ok:
                raise WorkflowHandleError("session safety confirmation is absent")
            if handle.state == "verified" and not allow_verified:
                raise WorkflowHandleError("calibration session is already finalized")
            if handle.active_task is not None:
                raise WorkflowHandleError("session already has an active operation")
            handle.revision += 1
            handle.active_task = task
            handle.expires_at = self._deadline()
            return handle, handle.revision

    def _assert_claim(self, handle: _SessionHandle, revision: int) -> None:
        with self._guard(handle.mac):
            if (
                self._sessions.get(handle.session_id) is not handle
                or handle.revoked
                or handle.revision != revision
                or handle.active_task is not asyncio.current_task()
                or self._clock() >= handle.expires_at
            ):
                raise WorkflowHandleError("session is stale")

    def _release_claim(self, handle: _SessionHandle, revision: int) -> None:
        with self._guard(handle.mac):
            if (
                handle.revision == revision
                and handle.active_task is asyncio.current_task()
            ):
                handle.active_task = None

    def _guard(self, mac: str) -> RLock:
        return self._session_guards.setdefault(mac, RLock())

    def _prune_device_sessions_locked(self, mac: str) -> None:
        for handle in tuple(self._sessions.values()):
            if handle.mac == mac and self._clock() >= handle.expires_at:
                self._revoke_expired_locked(handle)

    def _revoke_expired_locked(self, handle: _SessionHandle) -> None:
        if handle.revoked:
            return
        handle.revoked = True
        handle.revision += 1
        self._sessions.pop(handle.session_id, None)
        self._subscribers.pop(handle.session_id, None)
        task = handle.active_task
        cleanup = self._start_session_cleanup(handle, task)
        session_id = handle.session_id

        def finished(done: asyncio.Task[None]) -> None:
            if self._session_cleanup_tasks.get(session_id) is done:
                self._session_cleanup_tasks.pop(session_id)
            if not done.cancelled() and (error := done.exception()) is not None:
                _LOGGER.error("Expired calibration cleanup failed", exc_info=error)

        cleanup.add_done_callback(finished)

    def _start_session_cleanup(
        self,
        handle: _SessionHandle,
        active_task: asyncio.Task[Any] | None,
        *,
        cancel_preparation: bool = False,
    ) -> asyncio.Task[None]:
        existing = self._session_cleanup_tasks.get(handle.session_id)
        if existing is not None:
            return existing
        cleanup = asyncio.create_task(
            self._async_finalize_revoked(
                handle, active_task, cancel_preparation=cancel_preparation
            )
        )
        self._session_cleanup_tasks[handle.session_id] = cleanup
        self._cleaning_macs[handle.mac] = cleanup
        return cleanup

    async def _async_finalize_revoked(
        self,
        handle: _SessionHandle,
        active_task: asyncio.Task[Any] | None,
        *,
        cancel_preparation: bool = False,
    ) -> None:
        errors: list[BaseException] = []
        if active_task is not None and active_task is not asyncio.current_task():
            if not active_task.done():
                active_task.cancel()
            try:
                await _wait_for_owned_cleanup(active_task)
            except asyncio.CancelledError as error:
                cleanup_outcomes = getattr(error, "cleanup_errors", ())
                if cleanup_outcomes:
                    if isinstance(cleanup_outcomes, tuple) and all(
                        isinstance(item, BaseException) for item in cleanup_outcomes
                    ):
                        errors.extend(cleanup_outcomes)
                    else:
                        errors.append(
                            RuntimeError(
                                "calibration cancellation cleanup outcome was invalid"
                            )
                        )
            except BaseException as error:  # noqa: BLE001 - finish local scrub
                errors.append(error)
        if cancel_preparation and (handle.offset_preparation_id is not None or handle.offset_finalization_id is not None):
            try:
                lease = await self._sessions_owner.async_acquire_calibration(handle.mac)
                try:
                    recovery = self._require_offset_recovery()
                    record = await recovery.async_load(lease)
                    if (
                        record is not None
                        and record.finalization is not None
                        and record.finalization.operation_id
                        == handle.offset_finalization_id
                    ):
                        await recovery.async_cancel_finalization(
                            lease, record.finalization
                        )
                    elif (
                        record is not None
                        and record.preparation is not None
                        and record.preparation.operation_id
                        == handle.offset_preparation_id
                    ):
                        await recovery.async_cancel(lease, record.preparation)
                finally:
                    lease.release()
            except BaseException as error:  # noqa: BLE001 - report revocation failure after cleanup
                errors.append(error)
        try:
            self._sessions_owner.abandon_calibration(handle.mac)
        except CalibrationBusyError as error:
            errors.append(error)
        except BaseException as error:  # noqa: BLE001 - finish local scrub
            errors.append(error)
        try:
            handle.scrub()
        except BaseException as error:  # noqa: BLE001 - aggregate cleanup
            errors.append(error)
        finally:
            with self._guard(handle.mac):
                if self._cleaning_macs.get(handle.mac) is asyncio.current_task():
                    self._cleaning_macs.pop(handle.mac, None)
        if errors:
            raise BaseExceptionGroup("calibration session cleanup failed", errors)

    def _publish(self, handle: _SessionHandle) -> SessionStatus:
        status = self._status(handle)
        for callback in tuple(self._subscribers.get(handle.session_id, ())):
            try:
                callback(status)
            except Exception:  # noqa: BLE001, S110 - subscriber isolation
                pass
        return status

    def _status(self, handle: _SessionHandle) -> SessionStatus:
        status = handle.status()
        if not isinstance(status, SessionStatus):
            return status
        return replace(
            status,
            has_pending_calibration=self._has_pending_calibration(handle.mac),
            has_pending_gain_calibration=bool(
                handle.interrupted_gain_groups
                or (pending := self._sessions_owner.pending_calibration(handle.mac))
                and pending.gain_groups
            ),
        )

    def _has_pending_calibration(self, mac: str) -> bool:
        if any(
            handle.mac == mac and (handle.stock_offset_pending or handle.interrupted_gain_groups)
            for handle in self._sessions.values()
        ):
            return True
        pending = self._sessions_owner.pending_calibration(mac)
        return bool(
            pending
            and (
                pending.gain_groups
                or pending.offset_groups
                or pending.power_offset_groups
            )
        )

    @staticmethod
    def _validate_offset_target(
        handle: _SessionHandle,
        board_index: int,
        stage: OffsetReadinessStage,
    ) -> None:
        capability = getattr(handle.binding, "offset_capability", None)
        if (
            capability is None
            or capability.status is not OffsetControlStatus.AVAILABLE
        ):
            raise WorkflowCapabilityUnavailable("offset calibration is unavailable")
        if (
            type(board_index) is not int
            or type(stage) is not int
            or not 0 <= board_index < handle.topology.board_count
            or stage not in (1, 2)
        ):
            raise WorkflowHandleError("offset calibration target is invalid")

    def _require_offset_recovery(self) -> OffsetRecovery:
        if self._offset_recovery is None:
            raise WorkflowCapabilityUnavailable("private offset recovery is unavailable")
        return self._offset_recovery

    def _require_builder(self) -> LazyDeviceBuilder:
        if self._builder is None:
            raise WorkflowCapabilityUnavailable("Device Builder is unavailable")
        return self._builder

    def _require_api(self) -> ESPHomeApiSession:
        if self._api is None:
            raise WorkflowCapabilityUnavailable("ESPHome API is unavailable")
        return self._api

    def _deadline(self) -> float:
        return self._clock() + self._ttl

    def _refresh(self, handle: _SessionHandle) -> None:
        handle.expires_at = self._deadline()

    def _prune_plans(self) -> None:
        for plan_id, plan in tuple(self._plans.items()):
            if self._clock() >= plan.expires_at:
                self._plans.pop(plan_id)
                plan.scrub()

    def _discard_device_plans(self, mac: str) -> None:
        for plan_id, plan in tuple(self._plans.items()):
            if plan.mac == mac:
                self._plans.pop(plan_id)
                plan.scrub()


async def async_installed_device_builders(
    hass: HomeAssistant,
) -> dict[str, InstalledAddonComplete]:
    """Discover installed official channels, including stopped add-ons."""
    if not is_hassio(hass):
        return {}
    supervisor = get_supervisor_client(hass)
    installed = {}
    for slug, name in ESPHOME_DEVICE_BUILDERS.items():
        try:
            addon = await supervisor.addons.addon_info(slug)
        except SupervisorNotFoundError:
            continue
        except (LookupError, TypeError, ValueError) as error:
            raise SupervisorResponseError(
                "Supervisor returned malformed Device Builder metadata"
            ) from error
        if addon.slug != slug or addon.name != name:
            raise SupervisorResponseError(
                "Supervisor returned inconsistent Device Builder identity"
            )
        installed[slug] = addon
    return installed


async def create_device_builder(
    hass: HomeAssistant, selected_slug: str | None = None
) -> LazyDeviceBuilder | None:
    """Use the chosen official builder, or the sole installed channel."""
    installed = await async_installed_device_builders(hass)
    if selected_slug is None and len(installed) > 1:
        raise ConfigEntryNotReady(
            "Choose an ESPHome Device Builder in the Helper integration's options "
            "(Settings > Devices & services > CircuitSetup Energy Meter Helper)"
        )
    addon = installed.get(selected_slug) if selected_slug is not None else next(
        iter(installed.values()), None
    )
    if addon is None:
        return None
    supervisor = get_supervisor_client(hass)
    if addon.available is not True:
        raise SupervisorResponseError(
            "Supervisor returned inconsistent Device Builder availability"
        )
    if addon.ingress is False:
        if addon.state not in (
            SupervisorAddonState.STARTED,
            SupervisorAddonState.STOPPED,
        ) or any(
            (
                addon.ingress_entry,
                addon.ingress_url,
                addon.ingress_port,
                addon.ingress_panel,
            )
        ):
            raise SupervisorResponseError(
                "Supervisor returned malformed Device Builder ingress metadata"
            )
        return None
    if addon.state is SupervisorAddonState.STOPPED:
        return None
    if addon.state is not SupervisorAddonState.STARTED or addon.ingress is not True:
        raise SupervisorResponseError(
            "Supervisor returned inconsistent Device Builder availability"
        )
    ingress_entry = addon.ingress_entry
    if not isinstance(ingress_entry, str) or not ingress_entry.startswith(
        _INGRESS_ENTRY_PREFIX
    ):
        raise SupervisorResponseError(
            "Supervisor returned malformed Device Builder ingress metadata"
        )
    ingress_token = ingress_entry.removeprefix(_INGRESS_ENTRY_PREFIX)
    _validate_supervisor_token(ingress_token, "Device Builder ingress")
    await _async_validated_ingress_session(hass, supervisor)
    if get_connection := getattr(hassio_handler, "get_supervisor_connection", None):
        connection = get_connection(hass)
        base_url, websession = connection.base_url, connection.session
    else:
        # Older HA releases keep the shared TCP transport on the HassIO client.
        hassio = hass.data[HASSIO_DOMAIN]
        base_url, websession = hassio.base_url, hassio.websession
    url = str(base_url.with_path(f"/ingress/{ingress_token}"))

    async def connect(websocket_url: str) -> Any:
        session = await _async_validated_ingress_session(hass, supervisor)
        cookie = SimpleCookie()
        cookie[_INGRESS_SESSION_COOKIE] = session
        return await websession.ws_connect(
            websocket_url,
            headers={
                hdrs.COOKIE: cookie.output(header="", sep="").strip(),
                X_HASS_SOURCE: "core.ingress",
                X_INGRESS_PATH: ingress_entry,
            },
        )

    return LazyDeviceBuilder(DeviceBuilderClient(url, connect=connect))


def _validate_supervisor_token(value: Any, label: str) -> None:
    """Reject control, cookie, and path-shaped successful Supervisor tokens."""
    if not isinstance(value, str) or _SUPERVISOR_TOKEN.fullmatch(value) is None:
        raise SupervisorResponseError(f"Supervisor returned malformed {label} metadata")


async def _async_validated_ingress_session(
    hass: HomeAssistant, supervisor: Any
) -> str:
    """Issue one safe Supervisor cookie token or raise a retryable response error."""
    user = hass.data.get(DATA_SUPERVISOR_USER)
    if (
        user is None
        or not isinstance(user.id, str)
        or not user.id
        or not user.is_active
        or not user.is_admin
    ):
        raise SupervisorResponseError("Home Assistant Supervisor user is unavailable")
    try:
        session = await supervisor.ingress.create_session(
            CreateSessionOptions(user_id=user.id)
        )
    except (LookupError, TypeError, ValueError) as error:
        raise SupervisorResponseError(
            "Supervisor returned malformed ingress session metadata"
        ) from error
    _validate_supervisor_token(session, "ingress session")
    return session
