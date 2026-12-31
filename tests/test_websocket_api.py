"""Secure Home Assistant websocket contract tests."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Mapping
from copy import deepcopy
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path
from threading import get_ident
from traceback import format_exception
from types import SimpleNamespace
from typing import Any

# isort: off
import pytest
from aioesphomeapi import APIConnectionError
from aioesphomeapi import ButtonInfo as ApiButtonInfo
from aioesphomeapi import NumberInfo as ApiNumberInfo
from aioesphomeapi import SensorInfo as ApiSensorInfo
from aiohttp import ClientConnectionError, WSMessage, WSMsgType, WSServerHandshakeError
from homeassistant.components.hassio import handler as hassio_handler
from homeassistant.components.hassio.const import DOMAIN as HASSIO_DOMAIN
from homeassistant.const import __version__ as HA_VERSION
from homeassistant.exceptions import ConfigEntryNotReady, Unauthorized
import voluptuous as vol
from yarl import URL
# isort: on

try:
    from homeassistant.components.http.const import DATA_SUPERVISOR_USER
except ImportError:
    from homeassistant.components.hassio.const import (
        DATA_HASSIO_SUPERVISOR_USER as DATA_SUPERVISOR_USER,
    )

from custom_components.circuitsetup_energy_meter_helper import (
    async_setup_entry,
    async_unload_entry,
    repairs,
)
from custom_components.circuitsetup_energy_meter_helper.calibration_engine import (
    CalibrationTimingPolicy,
)
from custom_components.circuitsetup_energy_meter_helper.config_transaction import (
    ConfigTransactionManager,
    ConfigTransactionState,
    TransactionStatus,
    _safe_source_diff,
)
from custom_components.circuitsetup_energy_meter_helper.const import (
    CONF_ESPHOME_ENTRY_ID,
    DOMAIN,
)
from custom_components.circuitsetup_energy_meter_helper.ct_catalog import (
    CTPresetCatalog,
)
from custom_components.circuitsetup_energy_meter_helper.ct_inventory import (
    _esphome_object_id,
)
from custom_components.circuitsetup_energy_meter_helper.device_builder import (
    ESPHomeConfigSnapshot,
)
from custom_components.circuitsetup_energy_meter_helper.esphome_api import (
    ESPHomeApiSession,
)
from custom_components.circuitsetup_energy_meter_helper.log_parser import (
    MeterCommunicationError,
)
from custom_components.circuitsetup_energy_meter_helper.meter_configuration import (
    AutomaticTotalSettings,
    TotalOutputSettings,
    VoltageReferenceConfig,
)
from custom_components.circuitsetup_energy_meter_helper.meter_inventory import (
    MeterConfigurationCapabilities,
)
from custom_components.circuitsetup_energy_meter_helper.models import (
    ConfigMutationPlan,
    MeterTopology,
    StoredCTSelection,
    StoredInterruptedSession,
    SubstitutionChange,
    TopologyEvidence,
    TopologyEvidenceSource,
)
from custom_components.circuitsetup_energy_meter_helper.preflight import PreflightResult
from custom_components.circuitsetup_energy_meter_helper.provisioning import (
    ProvisioningCoordinator,
)
from custom_components.circuitsetup_energy_meter_helper.session_manager import (
    CalibrationBusyError,
    SessionManager,
)
from custom_components.circuitsetup_energy_meter_helper.state_tracker import (
    SensorSampleWindow,
)
from custom_components.circuitsetup_energy_meter_helper.store import (
    CalibrationSourceAuthority,
    HelperStore,
    VerifiedCalibrationRecord,
    VerifiedGainGroup,
    VerifiedOffsetGroup,
)
from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
    ALL_COMMANDS,
    MUTATION_COMMANDS,
    EntryWebsocketController,
    StaleConfirmation,
    _schema,
    _send_safe_error,
    sanitize_payload,
)
from custom_components.circuitsetup_energy_meter_helper.workflow import (
    EntryWorkflow,
    LazyDeviceBuilder,
    OffsetChipIdentityUnavailable,
    OffsetDiagnosticsIncomplete,
    WorkflowCapabilityUnavailable,
    WorkflowHandleError,
    _public_sample_window,
)

_MISSING = object()


def _native_entities(addon_count: int = 0) -> tuple[Any, ...]:
    entities: list[Any] = []
    key = 0
    for board in range(addon_count + 1):
        for group in range(2):
            start = board * 6 + group * 3 + 1
            group_name = (
                f"Meter {start}-{start + 2}"
                if board == 0
                else f"Addon{board} {start}-{start + 2}"
            )
            device_id = board + 1

            def add(
                info_type: type[Any],
                object_id: str,
                name: str,
                unit: str = "",
                device_id: int = device_id,
            ) -> None:
                nonlocal key
                key += 1
                common = {
                    "object_id": object_id,
                    "key": key,
                    "name": name,
                    "device_id": device_id,
                    "disabled_by_default": True,
                }
                entities.append(
                    info_type(**common, unit_of_measurement=unit)
                    if info_type is not ApiButtonInfo
                    else info_type(**common)
                )

            voltage_reference = f"{group_name} Ref V {group + 1}"
            add(ApiNumberInfo, _esphome_object_id(voltage_reference), voltage_reference, "V")
            for channel in range(start, start + 3):
                name = f"CT{channel} Ref Current"
                add(ApiNumberInfo, _esphome_object_id(name), name, "A")
            for prefix, action in (("3", "Run"), ("z3", "Clear")):
                name = f"{prefix}. {action} {group_name} Gain Cal"
                add(ApiButtonInfo, _esphome_object_id(name), name)
            for phase_index, phase in enumerate("ABC"):
                if board == 0 and group == 0 and phase == "A":
                    add(ApiSensorInfo, "ic1volts", "Voltage 1", "V")
                else:
                    object_id = (
                        f"meter_main{group + 1}_voltage_{phase.lower()}_calibration"
                        if board == 0
                        else f"addon{board}_{group + 1}_voltage_{phase.lower()}_calibration"
                    )
                    add(
                        ApiSensorInfo,
                        object_id,
                        f"{group_name} Voltage {phase} Calibration",
                        "V",
                    )
                channel = start + phase_index
                add(ApiSensorInfo, f"ct{channel}amps", f"CT{channel} Amps", "A")
    return tuple(entities)


async def _native_only_workflow(
    monkeypatch: pytest.MonkeyPatch,
    *,
    preflight: Any | None = None,
    addon_count: int = 0,
    voltage_layout: str = "standard",
) -> tuple[EntryWorkflow, Any, SessionManager]:
    from custom_components.circuitsetup_energy_meter_helper.topology import (
        topology_from_native,
    )

    project_name = "circuitsetup.6c-energy-meter" + (
        f"-{addon_count}-addon" if addon_count else ""
    ) + ("-2-voltages" if voltage_layout == "two_voltages" else "")
    topology = topology_from_native(project_name)
    entry = SimpleNamespace(
        domain="esphome",
        entry_id="meter",
        title="Meter",
        unique_id="aa:bb:cc:dd:ee:ff",
        data={"device_name": "meter"},
        runtime_data=SimpleNamespace(
            device_info=SimpleNamespace(project_name=topology.project_name)
        ),
    )
    hass = FakeHass((entry,))
    provisioning = ProvisioningCoordinator(hass)
    await provisioning.async_rescan()
    async def ready_preflight(*_args: Any) -> PreflightResult:
        return PreflightResult(())

    monkeypatch.setattr(
        "custom_components.circuitsetup_energy_meter_helper.workflow.async_preflight",
        preflight or ready_preflight,
    )

    class Api:
        entities = _native_entities(addon_count)
        connection_generation = 1
        meter_update_interval_s = 5

        async def async_connect(self) -> None:
            return None

    store = HelperStore(hass)

    async def selections(_mac: str) -> tuple[StoredCTSelection, ...]:
        return (
            StoredCTSelection(1, None, None, 27_518, 2.0, "0" * 64),
        )

    store.async_get_ct_selections = selections  # type: ignore[method-assign]
    sessions = SessionManager()
    workflow = EntryWorkflow(
        hass,
        provisioning,
        sessions,
        store,
        "meter",
        Api(),  # type: ignore[arg-type]
        None,
    )
    return workflow, None, sessions


def test_stability_browser_evidence_has_samples_and_standard_deviation() -> None:
    """The browser DTO excludes timestamps but retains every required statistic."""
    result = _public_sample_window(
        SensorSampleWindow((9.0, 10.0, 11.0), (1.0, 2.0, 3.0), 10.0, 9.0, 11.0, 20.0)
    )

    assert result == {
        "samples": (9.0, 10.0, 11.0),
        "mean": 10.0,
        "standard_deviation": pytest.approx(0.8164965809),
        "range_percent": 20.0,
    }
    assert "received_at" not in result


@dataclass
class FakeEntry:
    """Minimal helper config entry."""

    entry_id: str = "helper"
    data: dict[str, str] | None = None
    options: dict[str, str] | None = None


class FakeConfigEntries:
    def __init__(
        self, entries: tuple[object, ...] = (), events: list[tuple[str, Any]] | None = None
    ) -> None:
        self.entries = entries
        self.events = events if events is not None else []

    def async_entries(self, domain: str) -> list[object]:
        return [
            entry for entry in self.entries if getattr(entry, "domain", None) == domain
        ]

    def async_get_entry(self, entry_id: str) -> object | None:
        return next(
            (
                entry
                for entry in self.entries
                if getattr(entry, "entry_id", None) == entry_id
            ),
            None,
        )

    def async_update_entry(self, entry: FakeEntry, *, data: dict[str, str]) -> None:
        entry.data = data
        self.events.append(("update", data[CONF_ESPHOME_ENTRY_ID]))

    async def async_reload(self, entry_id: str) -> bool:
        self.events.append(("reload", entry_id))
        return True


class FakeHass:
    """Small HA surface sufficient for setup and async websocket handlers."""

    def __init__(
        self, entries: tuple[object, ...] = (), events: list[tuple[str, Any]] | None = None
    ) -> None:
        self.data: dict[str, Any] = {
            DATA_SUPERVISOR_USER: SimpleNamespace(
                id="supervisor-user", is_active=True, is_admin=True, system_generated=False
            )
        }
        self.config_entries = FakeConfigEntries(entries, events)
        self.loop = asyncio.get_event_loop()
        self.config = SimpleNamespace(config_dir=".", components=set(), path=lambda *parts: str(Path(".").joinpath(*parts)))
        self.tasks: list[asyncio.Task[None]] = []
        self.executor_jobs: list[tuple[Any, tuple[Any, ...]]] = []

    def verify_event_loop_thread(self, name: str) -> None:
        del name

    async def async_add_executor_job(self, target: Any, *args: Any) -> Any:
        self.executor_jobs.append((target, args))
        return target(*args)

    def async_create_task(self, coroutine: Any) -> asyncio.Task[Any]:
        return asyncio.create_task(coroutine)

    def async_create_background_task(
        self, coroutine: Any, name: str, *, eager_start: bool = False
    ) -> asyncio.Task[Any]:
        del name, eager_start
        task = asyncio.create_task(coroutine)
        self.tasks.append(task)
        return task


def _official_addon_info() -> dict[str, Any]:
    """Return the real Supervisor model shape for the official add-on."""
    return {
        "advanced": False,
        "available": True,
        "build": False,
        "description": "ESPHome Device Builder",
        "homeassistant": None,
        "icon": True,
        "logo": True,
        "log_format": "plain",
        "name": "ESPHome Device Builder",
        "repository": "5c53de3b",
        "slug": "5c53de3b_esphome",
        "stage": "stable",
        "update_available": False,
        "url": "https://esphome.io/",
        "version_latest": "2026.8.0",
        "version": "2026.8.0",
        "detached": False,
        "state": "started",
        "arch": ["amd64"],
        "documentation": True,
        "apparmor": "default",
        "auth_api": False,
        "docker_api": False,
        "full_access": False,
        "homeassistant_api": True,
        "host_network": True,
        "host_pid": False,
        "ingress": True,
        "long_description": None,
        "rating": 6,
        "signed": True,
        "hassio_api": True,
        "hassio_role": "manager",
        "hostname": "5c53de3b-esphome",
        "dns": [],
        "protected": True,
        "boot": "auto",
        "boot_config": "auto",
        "options": {},
        "schema": [],
        "machine": [],
        "network": None,
        "network_description": None,
        "host_ipc": False,
        "host_uts": False,
        "host_dbus": False,
        "privileged": [],
        "changelog": True,
        "stdin": False,
        "gpio": False,
        "usb": True,
        "uart": True,
        "kernel_modules": False,
        "devicetree": False,
        "udev": True,
        "video": False,
        "audio": False,
        "startup": "application",
        "services": [],
        "discovery": [],
        "translations": {},
        "webui": None,
        "ingress_entry": "/api/hassio_ingress/official-entry",
        "ingress_url": None,
        "ingress_port": 6052,
        "ingress_panel": True,
        "audio_input": None,
        "audio_output": None,
        "auto_update": False,
        "ip_address": "172.30.33.2",
        "watchdog": True,
        "devices": [],
        "system_managed": False,
        "system_managed_config_entry": None,
    }


class SupervisorResponse:
    """Small aiohttp response boundary consumed by aiohasupervisor."""

    def __init__(self, data: Any, status: int = 200) -> None:
        self._data = data
        self.status = status
        self.headers = {"Content-Type": "application/json"}

    async def text(self) -> str:
        return json.dumps({"result": "ok", "data": self._data})

    def close(self) -> None:
        """No network resources are held by this in-memory response."""


class BuilderTransportWebSocket:
    """Protocol transport fake; DeviceBuilderClient business methods stay real."""

    def __init__(self, content: str) -> None:
        self.content = content
        self.calls: list[str] = []
        self.received: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue()
        self.received.put_nowait({"server_version": "2026.8", "requires_auth": False})

    async def send_json(self, message: dict[str, Any]) -> None:
        command = message["command"]
        message_id = message["message_id"]
        self.calls.append(command)
        if command == "devices/list":
            result: Any = {
                "configured": [{"name": "meter", "configuration": "meter.yaml"}]
            }
        elif command == "devices/get_config":
            result = self.content
        elif command == "devices/update_config":
            self.content = message["args"]["content"]
            result = {}
        elif command == "devices/validate":
            await self.received.put(
                {
                    "message_id": message_id,
                    "event": "result",
                    "data": {"success": True, "code": 0},
                }
            )
            return
        elif command == "firmware/compile":
            result = {"job_id": "compile-1"}
        elif command == "firmware/follow_job":
            await self.received.put(
                {
                    "message_id": message_id,
                    "event": "result",
                    "data": {"status": "completed", "exit_code": 0},
                }
            )
            return
        else:
            raise AssertionError(f"unexpected command {command}")
        await self.received.put({"message_id": message_id, "result": result})

    async def receive_json(self) -> dict[str, Any] | None:
        return await self.received.get()

    async def receive(self) -> WSMessage:
        message = await self.receive_json()
        if message is None:
            return WSMessage(WSMsgType.CLOSED, None, None)
        return WSMessage(WSMsgType.TEXT, json.dumps(message), None)

    async def close(self) -> None:
        await self.received.put(None)


class SupervisorTransport:
    """Fake only Supervisor HTTP and Device Builder websocket transports."""

    def __init__(
        self,
        websocket: BuilderTransportWebSocket,
        *,
        request_error: BaseException | None = None,
        addon_status: int = 200,
        addon_overrides: Mapping[str, Any] | None = None,
        addon_missing: str | None = None,
        session_value: Any = "issued-session",
        installed_builders: Mapping[str, str] | None = None,
    ) -> None:
        self.websocket = websocket
        self.request_error = request_error
        self.addon_status = addon_status
        self.addon_overrides = dict(addon_overrides or {})
        self.addon_missing = addon_missing
        self.session_value = session_value
        self.installed_builders = dict(installed_builders) if installed_builders is not None else {
            "5c53de3b_esphome": "ESPHome Device Builder"
        }
        self.requests: list[tuple[str, str, dict[str, Any]]] = []
        self.websocket_requests: list[tuple[str, dict[str, Any]]] = []

    async def request(self, method: str, url: Any, **kwargs: Any) -> SupervisorResponse:
        self.requests.append((method, str(url), kwargs))
        if self.request_error is not None:
            raise self.request_error
        if "/addons/" in str(url) and str(url).endswith("/info"):
            slug = str(url).split("/addons/", 1)[1].removesuffix("/info")
            if slug not in self.installed_builders:
                return SupervisorResponse({}, 404)
            addon = _official_addon_info()
            addon.update(slug=slug, name=self.installed_builders[slug])
            if slug != "5c53de3b_esphome":
                addon["ingress_entry"] = f"/api/hassio_ingress/{slug}"
            addon.update(self.addon_overrides)
            if self.addon_missing is not None:
                addon.pop(self.addon_missing, None)
            return SupervisorResponse(addon, self.addon_status)
        if str(url).endswith("/ingress/session"):
            payload = kwargs.get("json")
            assert isinstance(payload, dict) and set(payload) == {"user_id"}
            assert isinstance(payload["user_id"], str) and payload["user_id"]
            return SupervisorResponse(
                {}
                if self.session_value is _MISSING
                else {"session": self.session_value}
            )
        raise AssertionError(f"unexpected Supervisor request {url}")

    async def ws_connect(self, url: str, **kwargs: Any) -> BuilderTransportWebSocket:
        self.websocket_requests.append((url, kwargs))
        return self.websocket


def _install_supervisor_transport(
    hass: FakeHass, transport: SupervisorTransport, *, unix_socket: Path | None = None
) -> None:
    """Keep HA's real client factory, replacing only its external transport."""
    hass.config.components.add(HASSIO_DOMAIN)
    if connection_type := getattr(hassio_handler, "SupervisorConnection", None):
        hass.data[hassio_handler.KEY_SUPERVISOR_CONNECTION] = connection_type(
            session=transport,
            base_url=URL("http://localhost" if unix_socket else "http://supervisor"),
            unix_socket=unix_socket,
        )
    else:
        assert unix_socket is None
        hass.data[HASSIO_DOMAIN] = hassio_handler.HassIO(
            asyncio.get_running_loop(), transport, "supervisor"
        )


class FakeConnection:
    def __init__(self, *, admin: bool = True, events: list[tuple[str, Any]] | None = None) -> None:
        self.user = SimpleNamespace(id="admin", is_admin=admin)
        self.subscriptions: dict[int, Any] = {}
        self.results: list[tuple[int, Any]] = []
        self.errors: list[tuple[int, str, str]] = []
        self.events: list[tuple[int, Any]] = []
        self._trace = events

    def send_result(self, msg_id: int, result: Any = None) -> None:
        self.results.append((msg_id, result))
        if self._trace is not None:
            self._trace.append(("result", result))

    def send_error(self, msg_id: int, code: str, message: str) -> None:
        self.errors.append((msg_id, code, message))

    def send_event(self, msg_id: int, event: Any = None) -> None:
        self.events.append((msg_id, event))


def _message(command: str, msg_id: int = 1) -> dict[str, Any]:
    base: dict[str, Any] = {"id": msg_id, "type": command, "entry_id": "helper"}
    suffix = command.rsplit("/", 1)[-1]
    if suffix == "set_installer_intent":
        base |= {"addon_count": 1, "connection_type": "wifi"}
    elif suffix in {
        "get_meter_overview",
        "subscribe_meter_readings",
        "get_topology",
        "get_ct_inventory",
        "get_meter_configuration",
        "adopt_device",
        "inspect_existing_meter",
        "prepare_calibration",
    }:
        base["device_id"] = "meter"
    elif suffix == "get_total_details":
        base |= {"device_id": "meter", "plan_id": "plan", "source_sha256": "a" * 64}
    elif suffix == "preview_ct_config":
        base |= {
            "device_id": "meter",
            "plan_id": "plan",
            "source_sha256": "a" * 64,
            "changes": [
                {
                    "channel": 1,
                    "name": "Kitchen",
                    "model_id": "sct_013_000_100a_50ma",
                }
            ],
        }
    elif suffix in ("preview_meter_configuration", "preview_total_graph"):
        base |= {
            "device_id": "meter",
            "plan_id": "plan",
            "source_sha256": "a" * 64,
            "configuration": {
                "meter": {
                    "friendly_name": "Garage Meter",
                    "electrical_system": "split_phase_120_240",
                    "line_frequency_hz": 60,
                    "update_interval_s": 5,
                    "voltage_layout": "standard",
                    "voltage_references": [{
                        "reference_id": "main", "label": "Main", "phase_label": "A",
                        "nominal_voltage_v": 120.0, "transformer_model_id": "default",
                        "gain_voltage": 7305, "group_keys": ["main_1", "main_2"],
                    }],
                },
                "channels": [{
                    "channel": 1, "enabled": True, "name": "Mains", "model_id": "custom",
                    "reporting_multiplier": 1, "role": "branch", "voltage_reference_id": "main",
                    "custom_gain_ct": 27518, "custom_label": "Mains CT",
                }],
                "aggregates": [], "power_quality": [True], "status_fields": [False],
                "default_totals": {"overall": {"watts": True, "amps": True, "kwh": True}, "boards": []},
                "automatic_totals": [],
            },
        }
    elif suffix in {"set_ha_labels", "preview_ha_labels"}:
        base |= {
            "device_id": "meter",
            "plan_id": "plan",
            "source_sha256": "a" * 64,
            "changes": [{"channel": 1, "name": "Kitchen"}],
        }
    elif suffix in {
        "apply_ct_config",
        "compile_ct_config",
        "install_ct_config",
        "abandon_ct_config",
        "rollback_ct_config",
        "subscribe_config_transaction",
    }:
        base |= {
            "device_id": "meter",
            "transaction_id": "transaction",
            "source_sha256": "a" * 64,
        }
    elif suffix == "get_active_work":
        base["device_id"] = "meter"
    elif suffix == "start_session":
        base |= {"device_id": "meter", "calibration_plan": "standard"}
    elif suffix == "preview_calibrated_gains":
        base |= {"session_id": "3" * 32, "verification_id": "1" * 32}
    elif suffix in {"get_offset_preparation", "get_offset_finalization", "restart_and_verify_gains", "preview_offset_finalization"}:
        base["session_id"] = "3" * 32
    elif suffix == "begin_offset_cycle":
        base |= {"session_id": "3" * 32, "backup_acknowledged": True}
    elif suffix == "reconcile_offset_finalization":
        base |= {"session_id": "3" * 32, "operation_id": "4" * 32}
    elif suffix in {"preview_offset_preparation", "resume_offset_calibration"}:
        base |= {"session_id": "3" * 32, "board_index": 0, "stage": 1}
        if suffix == "preview_offset_preparation":
            base["backup_acknowledged"] = True
        else:
            base |= {"operation_id": "4" * 32, "preparation_acknowledged": True}
    elif suffix == "clear_calibration_flash":
        base |= {
            "session_id": "3" * 32,
            "verification_id": "1" * 32,
            "transaction_id": "2" * 32,
        }
    elif suffix == "acknowledge_safety":
        base |= {"session_id": "session", "acknowledged": True}
    elif suffix == "check_stability":
        base |= {
            "session_id": "session",
            "target": "voltage",
            "target_id": "main",
        }
    elif suffix in {"check_offset_readiness", "calibrate_offset"}:
        base |= {"session_id": "session", "board_index": 0, "stage": 1}
        if suffix == "calibrate_offset":
            base["preparation_acknowledged"] = True
    elif suffix in {
        "skip_offset_calibration",
        "complete_calibration_without_changes",
    }:
        base["session_id"] = "session"
    elif suffix == "calibrate_voltage":
        base |= {
            "session_id": "session",
            "reference_id": "main",
            "reference_voltage": 120.0,
        }
    elif suffix == "calibrate_current":
        base |= {
            "session_id": "session",
            "references": [
                {"channel": 1, "reference": 5.0, "reporting_multiplier": 1.0}
            ],
        }
    elif suffix in {
        "reconnect_session",
        "get_session",
        "restart_and_verify",
        "cancel_session",
        "close_session",
        "subscribe_session",
    }:
        base["session_id"] = "session"
    return base


def test_stale_confirmation_and_workflow_handle_use_distinct_public_codes() -> None:
    confirmation = FakeConnection()
    handle = FakeConnection()

    _send_safe_error(confirmation, 1, StaleConfirmation())
    _send_safe_error(handle, 2, WorkflowHandleError("device is not owned"))

    assert confirmation.errors == [
        (1, "stale_confirmation", "The confirmation is stale or invalid")
    ]
    assert handle.errors == [
        (2, "stale_handle", "The selected device changed or is no longer available")
    ]


def test_offset_safe_errors_distinguish_communication_diagnostics_and_identity() -> None:
    connection = FakeConnection()

    _send_safe_error(
        connection,
        1,
        MeterCommunicationError((16,)),
        operation="preview_offset_preparation",
    )
    _send_safe_error(connection, 2, OffsetDiagnosticsIncomplete())
    _send_safe_error(connection, 3, OffsetChipIdentityUnavailable())
    _send_safe_error(connection, 4, MeterCommunicationError((16,)))

    assert connection.errors == [
        (
            1,
            "offset_communication_failed",
            "Selected meter chip communication could not be verified",
        ),
        (2, "offset_diagnostics_incomplete", "Fresh offset diagnostics are incomplete"),
        (3, "offset_chip_identity_unavailable", "The selected chip identity could not be verified"),
        (4, "meter_communication_failed", "Meter chip communication could not be verified"),
    ]


def test_start_session_reports_an_unreachable_meter_without_connection_details() -> None:
    connection = FakeConnection()

    _send_safe_error(
        connection, 1, APIConnectionError("private network address"), operation="start_session"
    )
    _send_safe_error(connection, 2, APIConnectionError("private network address"))

    assert connection.errors == [
        (1, "meter_unavailable", "The selected meter could not be reached"),
        (2, "operation_failed", "The request could not be completed"),
    ]


def test_offset_websocket_maps_meter_communication_to_offset_code() -> None:
    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]

        async def fail(*args: Any, **kwargs: Any) -> Any:
            del args, kwargs
            raise MeterCommunicationError((16,))

        controller.async_call = fail  # type: ignore[method-assign]
        connection = FakeConnection()
        await _invoke(
            hass,
            connection,
            _message(f"{DOMAIN}/preview_offset_preparation"),
        )

        assert connection.errors[-1] == (
            1,
            "offset_communication_failed",
            "Selected meter chip communication could not be verified",
        )

    asyncio.run(run())


def _assert_browser_safe(value: Any) -> None:
    serialized = repr(value).casefold()
    for forbidden in (
        "wifi-secret",
        "native-key",
        "browser-token",
        "api_encryption_key",
        "password",
        "proposed_content",
        "raw_logs",
    ):
        assert forbidden not in serialized


async def _invoke(
    hass: FakeHass, connection: FakeConnection, msg: dict[str, Any]
) -> None:
    handler, schema = hass.data["websocket_api"][msg["type"]]
    handler(hass, connection, schema(msg) if schema else msg)
    if hass.tasks:
        await asyncio.gather(*hass.tasks)
        hass.tasks.clear()


def test_installer_intent_schema_requires_a_valid_paired_firmware_selection() -> None:
    """Malformed or one-sided firmware fields fail before the handler can mutate state."""
    schema = vol.Schema(_schema(f"{DOMAIN}/set_installer_intent"))
    valid = {
        "type": f"{DOMAIN}/set_installer_intent",
        "entry_id": "helper",
        "addon_count": 1,
        "connection_type": "wifi",
        "firmware_product_id": "6chan_energy_meter_1-addon",
        "esphome_version": "2026.8.0",
        "power_quality": [True, False],
        "status_fields": [False, True],
        "electrical_system": "single_phase_230",
        "line_frequency_hz": 50,
    }

    assert schema(valid) == valid
    for partial in (
        {key: value for key, value in valid.items() if key != "firmware_product_id"},
        {key: value for key, value in valid.items() if key != "esphome_version"},
        {**valid, "firmware_product_id": "../firmware"},
        {**valid, "firmware_product_id": "firmware\x00id"},
        {**valid, "firmware_product_id": "a" * 129},
        {**valid, "esphome_version": "https://2026.8.0"},
        {**valid, "esphome_version": "2026.8.0-" + "a" * 152},
        {**valid, "line_frequency_hz": True},
        {**valid, "line_frequency_hz": "50"},
        {**valid, "line_frequency_hz": 55},
        {**valid, "electrical_system": "split_phase"},
    ):
        with pytest.raises(vol.Invalid):
            schema(partial)


@pytest.mark.parametrize("frequency", (50, 60))
def test_installer_intent_schema_accepts_attached_three_phase_profile(
    frequency: int,
) -> None:
    """The installer schema keeps the single attached three-phase value."""
    schema = vol.Schema(_schema(f"{DOMAIN}/set_installer_intent"))

    assert schema(
        {
            "type": f"{DOMAIN}/set_installer_intent",
            "entry_id": "helper",
            "addon_count": 0,
            "connection_type": "wifi",
            "electrical_system": "three_phase",
            "line_frequency_hz": frequency,
        }
    )["electrical_system"] == "three_phase"


def test_preview_ct_schema_requires_a_ct_or_package_change() -> None:
    schema = vol.Schema(_schema(f"{DOMAIN}/preview_ct_config"))
    message = {
        "type": f"{DOMAIN}/preview_ct_config",
        "entry_id": "helper",
        "device_id": "meter",
        "plan_id": "plan",
        "source_sha256": "a" * 64,
        "changes": [],
    }

    with pytest.raises(vol.Invalid, match="configuration change"):
        schema(message)
    schema(
        message
        | {
            "package_options": {
                "power_quality": [True],
                "status_fields": [False],
            }
        }
    )


def test_setup_status_exposes_only_safe_installer_firmware_identifiers() -> None:
    """Public setup status retains selection IDs without a manifest or binary URL."""

    async def run() -> None:
        hass = FakeHass()
        entry = FakeEntry(data={})
        assert await async_setup_entry(hass, entry)
        connection = FakeConnection()
        intent = _message(f"{DOMAIN}/set_installer_intent")
        intent |= {
            "firmware_product_id": "6chan_energy_meter_1-addon",
            "esphome_version": "2026.8.0",
            "power_quality": [True, False],
            "status_fields": [False, True],
            "electrical_system": "split_phase_120_240",
            "line_frequency_hz": 60,
        }
        await _invoke(hass, connection, intent)
        await _invoke(hass, connection, _message(f"{DOMAIN}/setup_status", 2))

        snapshot = connection.results[-1][1]
        assert snapshot["installer_intent"] == {
            "addon_count": 1,
            "connection_type": "wifi",
            "firmware_product_id": "6chan_energy_meter_1-addon",
            "esphome_version": "2026.8.0",
            "power_quality": [True, False],
            "status_fields": [False, True],
            "electrical_system": "split_phase_120_240",
            "line_frequency_hz": 60,
        }
        assert "url" not in repr(snapshot).casefold()

    asyncio.run(run())


def test_setup_status_exposes_the_runtime_bound_device_id() -> None:
    """Reconnect state reflects the live controller binding, including no binding."""

    async def snapshot(data: dict[str, str]) -> dict[str, Any]:
        hass = FakeHass()
        entry = FakeEntry(data=data)
        assert await async_setup_entry(hass, entry)
        connection = FakeConnection()
        await _invoke(hass, connection, _message(f"{DOMAIN}/setup_status"))
        await async_unload_entry(hass, entry)
        return connection.results[-1][1]

    async def run() -> None:
        assert (await snapshot({}))["bound_device_id"] is None
        assert (await snapshot({CONF_ESPHOME_ENTRY_ID: "meter-1"}))["bound_device_id"] == "meter-1"

    asyncio.run(run())


def test_existing_meter_listing_omits_the_controller_binding() -> None:
    """The "another meter" route excludes the ESPHome entry this helper owns."""

    async def run() -> None:
        entries = (
            SimpleNamespace(
                domain="esphome",
                entry_id="bound",
                title="Current meter",
                runtime_data=SimpleNamespace(
                    device_info=SimpleNamespace(
                        project_name="circuitsetup.6c-energy-meter"
                    )
                ),
            ),
            SimpleNamespace(
                domain="esphome",
                entry_id="other",
                title="Other meter",
                runtime_data=SimpleNamespace(
                    device_info=SimpleNamespace(project_name="legacy.custom-meter")
                ),
            ),
        )
        hass = FakeHass(entries)
        controller = EntryWebsocketController(
            ProvisioningCoordinator(hass),
            SessionManager(),
            SimpleNamespace(),  # type: ignore[arg-type]
            esphome_entry_id="bound",
        )

        result = await controller.async_call(
            f"{DOMAIN}/list_existing_meters", {}, None
        )

        assert [candidate.entry_id for candidate in result] == ["other"]
        result = await controller.async_call(
            f"{DOMAIN}/list_existing_meters", {"after_entry_id": "other"}, None
        )
        assert result == ()
        await controller.async_close()

    asyncio.run(run())


def test_setup_subscription_preserves_the_runtime_bound_device_id() -> None:
    async def run() -> None:
        hass = FakeHass()
        entry = FakeEntry(data={CONF_ESPHOME_ENTRY_ID: "meter-1"})
        assert await async_setup_entry(hass, entry)
        controller = hass.data[DOMAIN][entry.entry_id]["websocket_controller"]
        connection = FakeConnection()

        await _invoke(hass, connection, _message(f"{DOMAIN}/subscribe_setup"))
        controller.provisioning._publish()

        assert [event["bound_device_id"] for _, event in connection.events] == [
            "meter-1",
            "meter-1",
        ]

    asyncio.run(run())


@pytest.mark.parametrize("imported", (True, False))
def test_adoption_rebinds_after_sending_the_success_result(imported: bool) -> None:
    """A successful adoption persists and reloads only after its browser response."""

    class Workflow:
        async def async_adopt_device(self, device_id: str) -> dict[str, str | bool]:
            assert device_id == "new-meter"
            return {"device_id": "new-meter", "configuration": "new-meter.yaml", "imported": imported}

    async def run() -> None:
        events: list[tuple[str, Any]] = []
        entry = FakeEntry(data={CONF_ESPHOME_ENTRY_ID: "old-meter"})
        hass = FakeHass((entry,), events)
        assert await async_setup_entry(hass, entry)
        hass.data[DOMAIN][entry.entry_id]["websocket_controller"].workflow = Workflow()
        connection = FakeConnection(events=events)
        message = _message(f"{DOMAIN}/adopt_device")
        message["device_id"] = "new-meter"

        await _invoke(hass, connection, message)

        assert events == [
            ("result", {"device_id": "new-meter", "configuration": "new-meter.yaml", "imported": imported}),
            ("update", "new-meter"),
            ("reload", "helper"),
        ]
        assert entry.data == {CONF_ESPHOME_ENTRY_ID: "new-meter"}

    asyncio.run(run())


def test_adoption_rebind_keeps_the_live_panel_route(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Switching meters cannot remove the route that is displaying the helper."""

    class Workflow:
        async def async_adopt_device(self, device_id: str) -> dict[str, str]:
            return {"device_id": device_id, "configuration": f"{device_id}.yaml"}

    async def run() -> None:
        panel_events: list[str] = []

        async def register_panel(*_args: Any, **_kwargs: Any) -> None:
            panel_events.append("register")

        def unregister_panel(*_args: Any, **_kwargs: Any) -> None:
            panel_events.append("unregister")

        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.async_register_panel",
            register_panel,
        )
        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.async_unregister_panel",
            unregister_panel,
        )
        entry = FakeEntry(data={CONF_ESPHOME_ENTRY_ID: "old-meter"})
        hass = FakeHass((entry,))
        hass.http = object()
        assert await async_setup_entry(hass, entry)
        hass.data[DOMAIN][entry.entry_id]["websocket_controller"].workflow = Workflow()

        async def reload(entry_id: str) -> bool:
            panel_events.append("reload")
            assert entry_id == entry.entry_id
            assert await async_unload_entry(hass, entry)
            assert await async_setup_entry(hass, entry)
            return True

        hass.config_entries.async_reload = reload  # type: ignore[method-assign]
        message = _message(f"{DOMAIN}/adopt_device")
        message["device_id"] = "new-meter"

        await _invoke(hass, FakeConnection(), message)

        assert panel_events == ["register", "reload"]
        assert entry.data == {CONF_ESPHOME_ENTRY_ID: "new-meter"}

    asyncio.run(run())


def test_adoption_failure_does_not_change_the_existing_binding() -> None:
    """A rejected adoption cannot update or reload the helper entry."""

    class Workflow:
        async def async_adopt_device(self, _device_id: str) -> None:
            raise WorkflowHandleError("adoption failed")

    async def run() -> None:
        events: list[tuple[str, Any]] = []
        entry = FakeEntry(data={CONF_ESPHOME_ENTRY_ID: "old-meter"})
        hass = FakeHass((entry,), events)
        assert await async_setup_entry(hass, entry)
        hass.data[DOMAIN][entry.entry_id]["websocket_controller"].workflow = Workflow()
        message = _message(f"{DOMAIN}/adopt_device")
        message["device_id"] = "new-meter"

        await _invoke(hass, FakeConnection(events=events), message)

        assert entry.data == {CONF_ESPHOME_ENTRY_ID: "old-meter"}
        assert events == []

    asyncio.run(run())


def test_adoption_rebind_retries_reload_after_a_previous_reload_failure() -> None:
    """A stale runtime binding reloads even when the persisted target is already current."""

    class Workflow:
        async def async_adopt_device(self, _device_id: str) -> dict[str, str]:
            return {"device_id": "new-meter", "configuration": "new-meter.yaml"}

    async def run() -> None:
        events: list[tuple[str, Any]] = []
        entry = FakeEntry(data={CONF_ESPHOME_ENTRY_ID: "old-meter"})
        hass = FakeHass((entry,), events)
        assert await async_setup_entry(hass, entry)
        hass.data[DOMAIN][entry.entry_id]["websocket_controller"].workflow = Workflow()
        entry.data = {CONF_ESPHOME_ENTRY_ID: "new-meter"}
        connection = FakeConnection(events=events)
        message = _message(f"{DOMAIN}/adopt_device")
        message["device_id"] = "new-meter"

        await _invoke(hass, connection, message)

        assert events == [
            ("result", {"device_id": "new-meter", "configuration": "new-meter.yaml"}),
            ("reload", "helper"),
        ]

    asyncio.run(run())


@pytest.mark.parametrize("command", (f"{DOMAIN}/setup_status", f"{DOMAIN}/subscribe_setup"))
def test_reload_gap_returns_capability_unavailable(command: str) -> None:
    """Calls during controller replacement keep the websocket error contract."""

    async def run() -> None:
        hass = FakeHass()
        assert await async_setup_entry(hass, FakeEntry(data={}))
        hass.data[DOMAIN]["_websocket_router"].remove("helper")
        connection = FakeConnection()

        await _invoke(hass, connection, _message(command))

        assert connection.errors == [
            (1, "capability_unavailable", "This capability is not available")
        ]

    asyncio.run(run())


def test_adoption_rebind_serializes_concurrent_duplicate_requests() -> None:
    """Concurrent adoption requests cannot both import the same Builder device."""

    class Builder:
        def __init__(self) -> None:
            self.configured = False
            self.import_calls = 0
            self.import_started = asyncio.Event()
            self.release_import = asyncio.Event()

        async def async_list_devices(self) -> bool:
            return self.configured

        async def async_import_device(self) -> str:
            self.import_calls += 1
            self.import_started.set()
            await self.release_import.wait()
            self.configured = True
            return "new-meter.yaml"

    class Workflow:
        def __init__(self, builder: Builder) -> None:
            self.builder = builder

        async def async_adopt_device(self, _device_id: str) -> dict[str, str]:
            configuration = (
                "new-meter.yaml"
                if await self.builder.async_list_devices()
                else await self.builder.async_import_device()
            )
            return {"device_id": "new-meter", "configuration": configuration}

    async def run() -> None:
        events: list[tuple[str, Any]] = []
        entry = FakeEntry(data={CONF_ESPHOME_ENTRY_ID: "old-meter"})
        hass = FakeHass((entry,), events)
        assert await async_setup_entry(hass, entry)
        builder = Builder()
        controller = hass.data[DOMAIN][entry.entry_id]["websocket_controller"]
        controller.workflow = Workflow(builder)
        router = hass.data[DOMAIN]["_websocket_router"]

        async def reload(entry_id: str) -> bool:
            events.append(("reload", entry_id))
            replacement = EntryWebsocketController(
                controller.provisioning,
                controller.sessions,
                controller.store,
                esphome_entry_id="new-meter",
            )
            replacement.workflow = Workflow(builder)
            router.remove(entry_id)
            router.add(entry_id, replacement)
            return True

        hass.config_entries.async_reload = reload  # type: ignore[method-assign]
        connection = FakeConnection(events=events)
        first = _message(f"{DOMAIN}/adopt_device", 1)
        second = _message(f"{DOMAIN}/adopt_device", 2)
        first["device_id"] = second["device_id"] = "new-meter"
        first_task = asyncio.create_task(router.call(connection, first))
        await builder.import_started.wait()
        second_task = asyncio.create_task(router.call(connection, second))
        for _ in range(5):
            await asyncio.sleep(0)
        builder.release_import.set()
        await asyncio.gather(first_task, second_task)

        assert builder.import_calls == 1
        assert events.count(("update", "new-meter")) == 1
        assert events.count(("reload", "helper")) == 1
        assert router.controllers["helper"] is not controller
        assert router.controllers["helper"].esphome_entry_id == "new-meter"
        assert connection.errors == []

    asyncio.run(run())


@pytest.mark.parametrize(
    "operation",
    ("start_session", "preview_ct_config", "preview_calibrated_gains"),
)
def test_adoption_rebind_blocks_work_creation_until_the_live_controller_exists(
    operation: str,
) -> None:
    """Session and transaction creation cannot attach to a controller being rebound."""

    class Workflow:
        def __init__(self, label: str, calls: list[tuple[str, str]]) -> None:
            self.label = label
            self.calls = calls
            self.adoption_started = asyncio.Event()
            self.release_adoption = asyncio.Event()

        async def async_adopt_device(self, _device_id: str) -> dict[str, str]:
            self.adoption_started.set()
            await self.release_adoption.wait()
            return {"device_id": "new-meter", "configuration": "new-meter.yaml"}

        async def async_start_session(
            self, _device_id: str, _calibration_plan: str
        ) -> dict[str, str]:
            self.calls.append((self.label, "start_session"))
            return {"created_by": self.label}

        async def async_preview_ct_config(self, *_args: Any) -> dict[str, str]:
            self.calls.append((self.label, "preview_ct_config"))
            return {"created_by": self.label}

        async def async_preview_calibrated_gains(
            self, *_args: Any
        ) -> dict[str, str]:
            self.calls.append((self.label, "preview_calibrated_gains"))
            return {"created_by": self.label}

    async def run() -> None:
        entry = FakeEntry(data={CONF_ESPHOME_ENTRY_ID: "old-meter"})
        hass = FakeHass((entry,))
        assert await async_setup_entry(hass, entry)
        router = hass.data[DOMAIN]["_websocket_router"]
        controller = hass.data[DOMAIN][entry.entry_id]["websocket_controller"]
        calls: list[tuple[str, str]] = []
        old_workflow = Workflow("old", calls)
        controller.workflow = old_workflow

        async def reload(entry_id: str) -> bool:
            replacement = EntryWebsocketController(
                controller.provisioning,
                controller.sessions,
                controller.store,
                esphome_entry_id="new-meter",
            )
            replacement.workflow = Workflow("new", calls)
            router.remove(entry_id)
            router.add(entry_id, replacement)
            return True

        hass.config_entries.async_reload = reload  # type: ignore[method-assign]
        connection = FakeConnection()
        adoption = _message(f"{DOMAIN}/adopt_device", 1)
        adoption["device_id"] = "new-meter"
        adopting = asyncio.create_task(router.call(connection, adoption))
        await old_workflow.adoption_started.wait()
        creating = asyncio.create_task(
            router.call(connection, _message(f"{DOMAIN}/{operation}", 2))
        )
        await asyncio.sleep(0)
        old_workflow.release_adoption.set()
        await asyncio.gather(adopting, creating)

        assert calls == [("new", operation)]
        assert connection.errors == []

    asyncio.run(run())


def test_adoption_rebind_skips_persistence_for_an_already_bound_runtime() -> None:
    """An adopted device already serving the entry needs no lifecycle work."""

    class Workflow:
        async def async_adopt_device(self, _device_id: str) -> dict[str, str]:
            return {"device_id": "new-meter", "configuration": "new-meter.yaml"}

    async def run() -> None:
        events: list[tuple[str, Any]] = []
        entry = FakeEntry(data={CONF_ESPHOME_ENTRY_ID: "new-meter"})
        hass = FakeHass((entry,), events)
        assert await async_setup_entry(hass, entry)
        controller = hass.data[DOMAIN][entry.entry_id]["websocket_controller"]
        controller.esphome_entry_id = "new-meter"
        controller.workflow = Workflow()
        connection = FakeConnection(events=events)
        message = _message(f"{DOMAIN}/adopt_device")
        message["device_id"] = "new-meter"

        await _invoke(hass, connection, message)

        assert events == [
            ("result", {"device_id": "new-meter", "configuration": "new-meter.yaml"}),
        ]

    asyncio.run(run())


def test_adoption_rebind_records_a_reload_failure_without_a_second_response() -> None:
    """A reload failure is recoverable only after the adoption success frame."""

    class Workflow:
        async def async_adopt_device(self, _device_id: str) -> dict[str, str]:
            return {"device_id": "new-meter", "configuration": "new-meter.yaml"}

    async def run() -> None:
        events: list[tuple[str, Any]] = []
        entry = FakeEntry(data={CONF_ESPHOME_ENTRY_ID: "old-meter"})
        hass = FakeHass((entry,), events)
        assert await async_setup_entry(hass, entry)
        controller = hass.data[DOMAIN][entry.entry_id]["websocket_controller"]
        controller.workflow = Workflow()

        async def fail_reload(entry_id: str) -> None:
            events.append(("reload", entry_id))
            raise RuntimeError("reload failed")

        hass.config_entries.async_reload = fail_reload  # type: ignore[method-assign]
        connection = FakeConnection(events=events)
        message = _message(f"{DOMAIN}/adopt_device")
        message["device_id"] = "new-meter"

        await _invoke(hass, connection, message)

        assert events == [
            ("result", {"device_id": "new-meter", "configuration": "new-meter.yaml"}),
            ("update", "new-meter"),
            ("reload", "helper"),
        ]
        assert connection.errors == []
        assert list(controller.diagnostics.errors) == ["operation_failed"]

    asyncio.run(run())


def test_adoption_rebind_records_a_false_reload_result() -> None:
    """A rejected Home Assistant reload is recorded after adoption succeeds."""

    class Workflow:
        async def async_adopt_device(self, _device_id: str) -> dict[str, str]:
            return {"device_id": "new-meter", "configuration": "new-meter.yaml"}

    async def run() -> None:
        entry = FakeEntry(data={CONF_ESPHOME_ENTRY_ID: "old-meter"})
        hass = FakeHass((entry,))
        assert await async_setup_entry(hass, entry)
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        controller.workflow = Workflow()

        async def false_reload(_entry_id: str) -> bool:
            return False

        hass.config_entries.async_reload = false_reload  # type: ignore[method-assign]
        message = _message(f"{DOMAIN}/adopt_device")
        message["device_id"] = "new-meter"
        await _invoke(hass, FakeConnection(), message)

        assert list(controller.diagnostics.errors) == ["operation_failed"]

    asyncio.run(run())


def test_setup_registers_exact_commands_and_live_owners_then_unloads() -> None:
    """Production setup must own one live router/session owner and remove callbacks."""

    async def run() -> None:
        hass = FakeHass()
        entry = FakeEntry(data={})

        assert await async_setup_entry(hass, entry)
        assert set(hass.data["websocket_api"]) == set(ALL_COMMANDS)
        runtime = hass.data[DOMAIN][entry.entry_id]
        controller = runtime["websocket_controller"]
        assert isinstance(controller, EntryWebsocketController)
        assert controller.sessions is runtime["sessions"]
        assert controller.workflow is runtime["workflow"]
        assert await async_setup_entry(hass, entry)
        assert hass.data[DOMAIN][entry.entry_id] is runtime

        connection = FakeConnection()
        await _invoke(hass, connection, _message(f"{DOMAIN}/setup_status"))
        assert connection.results == [
            (
                1,
                {
                    "bound_device_id": None,
                    "configuration_authoritative": False,
                    "devices": [],
                    "state": "no_device",
                },
            )
        ]

        assert await async_unload_entry(hass, entry)
        assert await async_unload_entry(hass, entry)
        assert entry.entry_id not in hass.data[DOMAIN]
        assert not controller.has_subscribers

    asyncio.run(run())


def test_setup_primes_ct_catalog_outside_event_loop(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        event_loop_thread = get_ident()
        load_threads: list[int] = []
        load = CTPresetCatalog.load

        def tracked_load() -> CTPresetCatalog:
            load_threads.append(get_ident())
            return load()

        hass = FakeHass()
        monkeypatch.setattr(CTPresetCatalog, "load", tracked_load)
        entry = FakeEntry(data={})

        assert await async_setup_entry(hass, entry)
        assert len(load_threads) == 1
        assert load_threads[0] != event_loop_thread
        assert await async_unload_entry(hass, entry)

    asyncio.run(run())


@pytest.mark.parametrize(
    "unix_socket",
    [
        None,
        pytest.param(
            Path("/run/supervisor/supervisor.sock"),
            marks=pytest.mark.skipif(
                not hasattr(hassio_handler, "SupervisorConnection"),
                reason="Home Assistant predates Supervisor socket transport",
            ),
        ),
    ],
    ids=["tcp", "unix-socket"],
)
def test_production_builder_ingress_uses_supervisor_user_on_setup_and_reconnect(
    unix_socket: Path | None,
) -> None:
    """Supervisor requires its designated user's ID for every ingress session."""

    async def run() -> None:
        websocket = BuilderTransportWebSocket("")
        transport = SupervisorTransport(websocket)
        hass = FakeHass()
        _install_supervisor_transport(hass, transport, unix_socket=unix_socket)
        entry = FakeEntry(data={})

        assert await async_setup_entry(hass, entry)
        try:
            builder = hass.data[DOMAIN][entry.entry_id]["device_builder"]
            assert await builder.async_list_devices() == {
                "configured": [{"name": "meter", "configuration": "meter.yaml"}]
            }
            listener = builder._client._listener
            await websocket.close()
            await asyncio.wait_for(listener, timeout=1)
            hass.data[DATA_SUPERVISOR_USER] = SimpleNamespace(
                id="replacement-supervisor", is_active=True, is_admin=True
            )
            transport.websocket = BuilderTransportWebSocket("")
            assert await builder.async_list_devices() == {
                "configured": [{"name": "meter", "configuration": "meter.yaml"}]
            }
            assert [
                kwargs["json"]
                for method, url, kwargs in transport.requests
                if method == "POST" and url.endswith("/ingress/session")
            ] == [
                {"user_id": "supervisor-user"},
                {"user_id": "supervisor-user"},
                {"user_id": "replacement-supervisor"},
            ]
            base_url = "http://localhost" if unix_socket else "http://supervisor"
            assert transport.websocket_requests == [
                (
                    f"{base_url}/ingress/official-entry/ws",
                    {
                        "headers": {
                            "Cookie": "ingress_session=issued-session",
                            "X-Hass-Source": "core.ingress",
                            "X-Ingress-Path": "/api/hassio_ingress/official-entry",
                        },
                    },
                )
            ] * 2
        finally:
            await async_unload_entry(hass, entry)

    asyncio.run(run())


@pytest.mark.parametrize(
    "user",
    [
        None,
        SimpleNamespace(id="", is_active=True, is_admin=True),
        SimpleNamespace(id=123, is_active=True, is_admin=True),
        SimpleNamespace(id="supervisor-user", is_active=False, is_admin=True),
        SimpleNamespace(id="supervisor-user", is_active=True, is_admin=False),
    ],
    ids=["missing", "empty-id", "non-string-id", "inactive", "non-admin"],
)
def test_unavailable_supervisor_user_retries_without_requesting_ingress(user: Any) -> None:
    """Never open ingress with a missing or unauthorized Supervisor identity."""

    async def run() -> None:
        transport = SupervisorTransport(BuilderTransportWebSocket(""))
        hass = FakeHass()
        if user is None:
            hass.data.pop(DATA_SUPERVISOR_USER)
        else:
            hass.data[DATA_SUPERVISOR_USER] = user
        _install_supervisor_transport(hass, transport)
        entry = FakeEntry(data={})

        with pytest.raises(ConfigEntryNotReady, match="temporarily unavailable"):
            await async_setup_entry(hass, entry)

        assert entry.entry_id not in hass.data[DOMAIN]
        assert all(not url.endswith("/ingress/session") for _, url, _ in transport.requests)
        assert not transport.websocket_requests

    asyncio.run(run())


def test_production_setup_reload_reconstructs_real_owners_and_delegates_config_phases() -> None:
    """Configured setup wires real owners; tests replace only the external transport."""

    content = """esphome:
  project:
    name: circuitsetup.6c-energy-meter
substitutions:
  ct1_name: CT 1
  current_cal_ct1: '27518'
  ct2_name: CT 2
  current_cal_ct2: '27518'
  ct3_name: CT 3
  current_cal_ct3: '27518'
  ct4_name: CT 4
  current_cal_ct4: '27518'
  ct5_name: CT 5
  current_cal_ct5: '27518'
  ct6_name: CT 6
  current_cal_ct6: '27518'
packages:
  circuitsetup_meter:
    url: https://github.com/CircuitSetup/Expandable-6-Channel-ESP32-Energy-Meter
    ref: master
    files:
      #- Software/ESPHome/power_quality/6chan_main_power_quality.yaml
      - Software/ESPHome/status_fields/6chan_main_status.yaml
"""
    digest = sha256(content.encode()).hexdigest()

    async def run() -> None:
        websocket = BuilderTransportWebSocket(content)
        transport = SupervisorTransport(websocket)

        device_info = SimpleNamespace(project_name="circuitsetup.6c-energy-meter")
        esphome_entry = SimpleNamespace(
            domain="esphome",
            entry_id="meter",
            title="Meter",
            unique_id="aa:bb:cc:dd:ee:ff",
            data={"device_name": "meter"},
            runtime_data=SimpleNamespace(device_info=device_info),
        )
        hass = FakeHass((esphome_entry,))
        _install_supervisor_transport(hass, transport)
        entry = FakeEntry(data={"esphome_entry_id": "meter"})

        assert await async_setup_entry(hass, entry)
        runtime = hass.data[DOMAIN]["helper"]
        controller = runtime["websocket_controller"]
        assert controller.workflow is runtime["workflow"]
        assert controller.transactions is runtime["transactions"]
        assert controller.workflow is not None and controller.transactions is not None
        assert controller.esphome_entry_id == "meter"
        assert isinstance(runtime["esphome_api"], ESPHomeApiSession)
        assert runtime["esphome_api"].esphome_entry_id == "meter"

        topology_result = await controller.async_call(
            f"{DOMAIN}/get_topology", {"device_id": "meter"}, None
        )
        assert topology_result["package_options"] == {
            "power_quality": (False,),
            "status_fields": (True,),
        }

        inventory = await controller.async_call(
            f"{DOMAIN}/get_ct_inventory", {"device_id": "meter"}, None
        )
        assert inventory["source_sha256"] == digest
        preview = await controller.async_call(
            f"{DOMAIN}/preview_ct_config",
            {
                "device_id": "meter",
                "plan_id": inventory["plan_id"],
                "source_sha256": digest,
                "changes": (
                    {
                        "channel": 1,
                        "name": "Kitchen",
                        "model_id": "sct_013_000_100a_50ma",
                    },
                ),
                "package_options": {
                    "power_quality": (True,),
                    "status_fields": (False,),
                },
            },
            "admin",
        )
        applied = await controller.async_call(
            f"{DOMAIN}/apply_ct_config",
            {
                "device_id": "meter",
                "transaction_id": preview.transaction_id,
                "source_sha256": digest,
            },
            "admin",
        )
        assert applied.state is ConfigTransactionState.VALIDATED
        assert "      - Software/ESPHome/power_quality/6chan_main_power_quality.yaml" in websocket.content
        assert "      #- Software/ESPHome/status_fields/6chan_main_status.yaml" in websocket.content
        compiled = await controller.async_call(
            f"{DOMAIN}/compile_ct_config",
            {
                "device_id": "meter",
                "transaction_id": preview.transaction_id,
                "source_sha256": digest,
            },
            "admin",
        )
        assert compiled.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert websocket.calls == [
            "devices/list",
            "devices/list",
            "devices/get_config",
            "devices/list",
            "devices/get_config",
            "devices/list",
            "devices/get_config",
            "devices/update_config",
            "devices/validate",
            "devices/list",
            "devices/get_config",
            "firmware/compile",
            "firmware/follow_job",
            "devices/list",
            "devices/get_config",
        ]
        assert [(method, url) for method, url, _ in transport.requests] == [
            ("GET", "http://supervisor/addons/5c53de3b_esphome/info"),
            ("GET", "http://supervisor/addons/5c53de3b_esphome-beta/info"),
            ("GET", "http://supervisor/addons/5c53de3b_esphome-dev/info"),
            ("POST", "http://supervisor/ingress/session"),
            ("POST", "http://supervisor/ingress/session"),
        ]
        assert transport.websocket_requests == [
            (
                "http://supervisor/ingress/official-entry/ws",
                {
                    "headers": {
                        "Cookie": "ingress_session=issued-session",
                        "X-Hass-Source": "core.ingress",
                        "X-Ingress-Path": "/api/hassio_ingress/official-entry",
                    },
                },
            )
        ]

        await async_unload_entry(hass, entry)
        entry.data = {CONF_ESPHOME_ENTRY_ID: "new-meter"}
        transport.websocket = BuilderTransportWebSocket(content)
        assert await async_setup_entry(hass, entry)
        reloaded = hass.data[DOMAIN][entry.entry_id]
        assert reloaded["websocket_controller"].esphome_entry_id == "new-meter"
        assert isinstance(reloaded["esphome_api"], ESPHomeApiSession)
        assert reloaded["esphome_api"].esphome_entry_id == "new-meter"
        assert isinstance(reloaded["transactions"], ConfigTransactionManager)
        assert isinstance(reloaded["workflow"], EntryWorkflow)
        assert reloaded["workflow"]._esphome_entry_id == "new-meter"
        await async_unload_entry(hass, entry)

    asyncio.run(run())


@pytest.mark.parametrize(
    ("installed", "selected", "overrides", "available"),
    [
        ({"5c53de3b_esphome-beta": "ESPHome Device Builder (beta)"}, None, {}, True),
        ({"5c53de3b_esphome-dev": "ESPHome Device Builder (dev)"}, None, {}, True),
        ({"5c53de3b_esphome": "ESPHome Device Builder", "5c53de3b_esphome-dev": "ESPHome Device Builder (dev)"}, "5c53de3b_esphome-dev", {}, True),
        ({"5c53de3b_esphome": "ESPHome Device Builder"}, "5c53de3b_esphome-dev", {}, False),
        ({"5c53de3b_esphome-dev": "ESPHome Device Builder (dev)"}, None, {"state": "stopped"}, False),
    ],
)
def test_setup_uses_installed_or_selected_builder(installed, selected, overrides, available):
    """Dev-only works; a saved choice never silently falls back to stable."""
    async def run():
        websocket = BuilderTransportWebSocket("")
        transport = SupervisorTransport(websocket, installed_builders=installed, addon_overrides=overrides)
        hass = FakeHass()
        _install_supervisor_transport(hass, transport)
        entry = FakeEntry(data={}, options={"device_builder_slug": selected} if selected else {})
        assert await async_setup_entry(hass, entry)
        builder = hass.data[DOMAIN][entry.entry_id]["device_builder"]
        assert (builder is not None) is available
        if builder:
            result = await builder.async_compile("meter.yaml")
            assert result.success
            assert "firmware/compile" in websocket.calls
            expected_slug = selected or next(iter(installed))
            assert transport.websocket_requests[0][0] == f"http://supervisor/ingress/{expected_slug}/ws"
        await async_unload_entry(hass, entry)
    asyncio.run(run())


def test_setup_requires_choice_when_multiple_builders_installed():
    """An existing entry cannot silently compile with an arbitrary channel."""
    async def run():
        transport = SupervisorTransport(BuilderTransportWebSocket(""), installed_builders={
            "5c53de3b_esphome": "ESPHome Device Builder",
            "5c53de3b_esphome-dev": "ESPHome Device Builder (dev)",
        })
        hass = FakeHass()
        _install_supervisor_transport(hass, transport)
        with pytest.raises(ConfigEntryNotReady, match="Choose.*Device Builder"):
            await async_setup_entry(hass, FakeEntry(data={}))
        assert not transport.websocket_requests
    asyncio.run(run())


@pytest.mark.parametrize(
    "connect_error",
    [
        ClientConnectionError("offline"),
        WSServerHandshakeError(
            SimpleNamespace(real_url="http://supervisor/ingress/private-entry/ws"),
            (),
            status=403,
            message="Forbidden",
        ),
    ],
    ids=["connection-lost", "core-starting"],
)
def test_device_builder_connection_failure_retries_after_owner_cleanup(
    monkeypatch: pytest.MonkeyPatch, connect_error: BaseException,
) -> None:
    """A failed ingress handshake retries cleanly once Supervisor can reach Core."""

    async def run() -> None:
        stopped = 0
        original_stop = ProvisioningCoordinator.async_stop

        async def tracked_stop(owner: ProvisioningCoordinator) -> None:
            nonlocal stopped
            stopped += 1
            await original_stop(owner)

        monkeypatch.setattr(ProvisioningCoordinator, "async_stop", tracked_stop)
        transport = SupervisorTransport(BuilderTransportWebSocket(""))
        connect = transport.ws_connect

        async def unavailable(_url: str, **_kwargs: Any) -> BuilderTransportWebSocket:
            raise connect_error

        monkeypatch.setattr(transport, "ws_connect", unavailable)
        hass = FakeHass()
        _install_supervisor_transport(hass, transport)
        entry = FakeEntry(data={})

        with pytest.raises(ConfigEntryNotReady, match="temporarily unavailable") as retry:
            await async_setup_entry(hass, entry)

        assert stopped == 1
        assert entry.entry_id not in hass.data[DOMAIN]
        assert "private-entry" not in "".join(format_exception(retry.value))

        monkeypatch.setattr(transport, "ws_connect", connect)
        assert await async_setup_entry(hass, entry)
        builder = hass.data[DOMAIN][entry.entry_id]["device_builder"]
        assert await builder.async_list_devices() == {
            "configured": [{"name": "meter", "configuration": "meter.yaml"}]
        }
        await async_unload_entry(hass, entry)
        assert stopped == 2

    asyncio.run(run())


def test_supervisor_operational_failure_retries_after_setup_owner_unwind(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A transport failure is retryable, while verified add-on absence is optional."""

    async def run() -> None:
        stopped = 0
        original_stop = ProvisioningCoordinator.async_stop

        async def tracked_stop(owner: ProvisioningCoordinator) -> None:
            nonlocal stopped
            stopped += 1
            await original_stop(owner)

        monkeypatch.setattr(ProvisioningCoordinator, "async_stop", tracked_stop)
        websocket = BuilderTransportWebSocket("")
        hass = FakeHass()
        _install_supervisor_transport(
            hass,
            SupervisorTransport(websocket, request_error=ClientConnectionError("offline")),
        )
        entry = FakeEntry(data={})
        with pytest.raises(ConfigEntryNotReady, match="temporarily unavailable"):
            await async_setup_entry(hass, entry)
        assert stopped == 1
        assert entry.entry_id not in hass.data[DOMAIN]

        absent_hass = FakeHass()
        _install_supervisor_transport(
            absent_hass, SupervisorTransport(websocket, addon_status=404)
        )
        assert await async_setup_entry(absent_hass, entry)
        assert absent_hass.data[DOMAIN][entry.entry_id]["device_builder"] is None
        await async_unload_entry(absent_hass, entry)

    asyncio.run(run())


@pytest.mark.parametrize(
    ("addon_overrides", "addon_missing", "session_value"),
    (
        ({"slug": "unexpected"}, None, "issued-session"),
        ({"name": "Impostor Builder"}, None, "issued-session"),
        ({}, "slug", "issued-session"),
        ({"ingress": None}, None, "issued-session"),
        (
            {"ingress_entry": "/api/hassio_ingress/../nested"},
            None,
            "issued-session",
        ),
        (
            {"ingress_entry": "/api/hassio_ingress/control\x1btoken"},
            None,
            "issued-session",
        ),
        ({}, None, ""),
        ({}, None, _MISSING),
        ({}, None, "nested/session"),
        ({}, None, "control\r\nsession"),
    ),
    ids=(
        "wrong-slug",
        "wrong-name",
        "missing-slug",
        "null-ingress-with-entry",
        "path-shaped-ingress",
        "control-ingress",
        "empty-session",
        "missing-session",
        "path-shaped-session",
        "control-session",
    ),
)
def test_malformed_successful_supervisor_metadata_is_retryable_setup_failure(
    addon_overrides: Mapping[str, Any],
    addon_missing: str | None,
    session_value: Any,
) -> None:
    """Successful but contradictory Supervisor metadata fails closed and retries."""

    async def run() -> None:
        websocket = BuilderTransportWebSocket("")
        transport = SupervisorTransport(
            websocket,
            addon_overrides=addon_overrides,
            addon_missing=addon_missing,
            session_value=session_value,
        )
        hass = FakeHass()
        _install_supervisor_transport(hass, transport)
        entry = FakeEntry(data={})

        with pytest.raises(ConfigEntryNotReady, match="temporarily unavailable"):
            await async_setup_entry(hass, entry)

        assert entry.entry_id not in hass.data[DOMAIN]
        assert "issued-session" not in repr(hass.data.get(DOMAIN, {}))

    asyncio.run(run())


@pytest.mark.parametrize(
    "addon_overrides",
    (
        {"state": "stopped"},
        {
            "ingress": False,
            "ingress_entry": None,
            "ingress_url": None,
            "ingress_port": None,
            "ingress_panel": None,
        },
    ),
)
def test_verified_official_addon_unavailable_state_is_optional_capability(
    addon_overrides: Mapping[str, Any],
) -> None:
    """Only a correctly identified stopped/non-ingress official add-on is absent."""

    async def run() -> None:
        websocket = BuilderTransportWebSocket("")
        transport = SupervisorTransport(websocket, addon_overrides=addon_overrides)
        hass = FakeHass()
        _install_supervisor_transport(hass, transport)
        entry = FakeEntry(data={})

        assert await async_setup_entry(hass, entry)
        assert hass.data[DOMAIN][entry.entry_id]["device_builder"] is None
        assert [url for _, url, _ in transport.requests] == [
            "http://supervisor/addons/5c53de3b_esphome/info",
            "http://supervisor/addons/5c53de3b_esphome-beta/info",
            "http://supervisor/addons/5c53de3b_esphome-dev/info",
        ]
        await async_unload_entry(hass, entry)

    asyncio.run(run())


@pytest.mark.parametrize("cancel_count", (1, 3))
def test_setup_discovery_cancellation_unwinds_started_owners_before_publish(
    monkeypatch: pytest.MonkeyPatch, cancel_count: int
) -> None:
    """Repeated setup cancellation drains discovery then stops the coordinator."""

    async def run() -> None:
        entered = asyncio.Event()
        release = asyncio.Event()
        stopped = 0
        original_stop = ProvisioningCoordinator.async_stop

        async def discover(owner: Any, selected_slug: str | None = None) -> None:
            del owner, selected_slug
            entered.set()
            caller_cancelled = False
            while not release.is_set():
                try:
                    await release.wait()
                except asyncio.CancelledError:
                    caller_cancelled = True
            if caller_cancelled:
                raise asyncio.CancelledError

        async def tracked_stop(owner: ProvisioningCoordinator) -> None:
            nonlocal stopped
            stopped += 1
            await original_stop(owner)

        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.create_device_builder",
            discover,
        )
        monkeypatch.setattr(ProvisioningCoordinator, "async_stop", tracked_stop)
        hass = FakeHass()
        entry = FakeEntry(data={})
        setting_up = asyncio.create_task(async_setup_entry(hass, entry))
        await entered.wait()
        for _ in range(cancel_count):
            setting_up.cancel()
            await asyncio.sleep(0)
        assert not setting_up.done()
        assert entry.entry_id not in hass.data[DOMAIN]
        release.set()
        with pytest.raises(asyncio.CancelledError):
            await setting_up
        assert stopped == 1
        assert entry.entry_id not in hass.data[DOMAIN]

    asyncio.run(run())


def test_server_plan_and_session_handles_expire_before_use_or_subscription(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Workflow checks bounded monotonic deadlines before mutation and subscribe."""

    content = """esphome:
  project:
    name: circuitsetup.6c-energy-meter
substitutions:
  ct1_name: CT 1
  current_cal_ct1: '27518'
  ct2_name: CT 2
  current_cal_ct2: '27518'
  ct3_name: CT 3
  current_cal_ct3: '27518'
  ct4_name: CT 4
  current_cal_ct4: '27518'
  ct5_name: CT 5
  current_cal_ct5: '27518'
  ct6_name: CT 6
  current_cal_ct6: '27518'
"""
    digest = sha256(content.encode()).hexdigest()
    now = 10.0

    class Builder:
        async def async_list_devices(self) -> dict[str, Any]:
            return {"configured": [{"name": "meter", "configuration": "meter.yaml"}]}

        async def async_get_config(self, configuration: str) -> ESPHomeConfigSnapshot:
            return ESPHomeConfigSnapshot(configuration, content, digest)

        async def async_close(self) -> None:
            return None

    class Api:
        entities: tuple[Any, ...] = ()
        connection_generation = 1

        async def async_connect(self) -> None:
            return None

    async def run() -> None:
        nonlocal now
        device_info = SimpleNamespace(project_name="circuitsetup.6c-energy-meter")
        esphome_entry = SimpleNamespace(
            domain="esphome",
            entry_id="meter",
            title="Meter",
            unique_id="aa:bb:cc:dd:ee:ff",
            data={"device_name": "meter"},
            runtime_data=SimpleNamespace(device_info=device_info),
        )
        hass = FakeHass((esphome_entry,))
        provisioning = ProvisioningCoordinator(hass)
        await provisioning.async_rescan()
        fake_binding = SimpleNamespace(
            topology=topology_from_native("circuitsetup.6c-energy-meter"),
            connection_generation=1,
            groups=(),
            channels=(),
        )
        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.workflow.EntityCatalog",
            lambda *args: SimpleNamespace(),
        )
        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.workflow.bind_meter",
            lambda *args, **kwargs: fake_binding,
        )

        async def preflight(*args: Any) -> PreflightResult:
            del args
            return PreflightResult(())

        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.workflow.async_preflight",
            preflight,
        )
        store = HelperStore(hass)

        async def selections(_mac: str) -> tuple[StoredCTSelection, ...]:
            return (StoredCTSelection(1, "custom", "Mains", 27_518, 2.0, digest),)

        store.async_get_ct_selections = selections  # type: ignore[method-assign]
        workflow = EntryWorkflow(
            hass,
            provisioning,
            SessionManager(),
            store,
            "meter",
            Api(),  # type: ignore[arg-type]
            Builder(),  # type: ignore[arg-type]
            handle_ttl=5,
            clock=lambda: now,
        )
        inventory = await workflow.async_get_ct_inventory("meter")
        assert inventory["channels"][0].reporting_multiplier == 2.0
        assert inventory["channels"][0].selected_model_id == "custom"
        assert any(target.__name__ == "load" for target, _args in hass.executor_jobs)
        session = await workflow.async_start_session("meter")
        active = await workflow.async_get_active_work("meter")
        assert active == {
            "session": session,
            "transaction": None,
            "verified_calibration": None,
        }
        reloaded = await workflow._inventory_for_handle(
            workflow._sessions[session.session_id]
        )
        assert reloaded.channels[0].reporting_multiplier == 2.0
        with pytest.raises(WorkflowHandleError, match="already active"):
            await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(session.session_id, True)
        with pytest.raises(WorkflowHandleError, match="current target"):
            await workflow.async_check_stability(session.session_id, "current", "0")

        now = 14.0
        claimed, revision = workflow._claim_ready_session(session.session_id)
        assert claimed.expires_at == 19.0
        workflow._release_claim(claimed, revision)

        old_plan_id = inventory["plan_id"]
        for _ in range(12):
            latest_inventory = await workflow.async_get_ct_inventory("meter")
        assert len(workflow._plans) == 1
        with pytest.raises(WorkflowHandleError, match="plan is stale"):
            await workflow.async_preview_ct_config("meter", old_plan_id, digest, ())
        assert latest_inventory["plan_id"] in workflow._plans
        now = 20.0

        with pytest.raises(WorkflowHandleError):
            await workflow.async_preview_ct_config(
                "meter",
                inventory["plan_id"],
                digest,
                (
                    {
                        "channel": 1,
                        "name": "Kitchen",
                        "model_id": "sct_013_000_100a_50ma",
                    },
                ),
            )
        with pytest.raises(WorkflowHandleError):
            workflow.subscribe_session(session.session_id, lambda event: None)
        with pytest.raises(WorkflowHandleError):
            await workflow.async_get_session(session.session_id)

        await workflow.async_close()

    from custom_components.circuitsetup_energy_meter_helper.topology import (
        topology_from_native,
    )

    asyncio.run(run())


def test_native_only_session_starts_without_yaml_identity(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        assert workflow._api is not None
        workflow._api.meter_update_interval_s = 30

        status = await workflow.async_start_session("meter")

        handle = workflow._sessions[status.session_id]
        assert status.state == "safety_required"
        assert handle.configuration is None
        assert handle.substitutions == {}
        assert handle.meter_configuration is None
        assert handle.timing_policy == CalibrationTimingPolicy(30, 3)
        assert handle.timing_policy.sensor_window_timeout_s > 90
        await workflow.async_close()

    asyncio.run(run())


def test_preview_publishes_calibrated_voltage_gain_block_deletion() -> None:
    """Preview responses expose the managed gain block deletion safely."""

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]

        async def call(*args: Any) -> TransactionStatus:
            del args
            return TransactionStatus(
                "transaction",
                ConfigTransactionState.PREVIEWED,
                "a" * 64,
                (SubstitutionChange("calibrated_voltage_gains", "managed", "removed"),),
                "managed calibrated voltage gains removed",
            )

        controller.async_call = call  # type: ignore[method-assign]
        connection = FakeConnection()

        await _invoke(hass, connection, _message(f"{DOMAIN}/preview_ct_config", 1))

        payload = connection.results[-1][1]
        assert payload["changes"] == [
            {
                "key": "meter.calibrated_voltage_gains",
                "old_value": "managed",
                "new_value": "removed",
            }
        ]
        assert payload["redacted_diff"] == "managed calibrated voltage gains removed"

    asyncio.run(run())


def test_builder_session_uses_legacy_snapshot_configuration_for_calibration(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        from custom_components.circuitsetup_energy_meter_helper.topology import (
            topology_from_native,
        )

        project_name = "circuitsetup.6c-energy-meter-1-addon"
        content = (
            f"esphome:\n  project:\n    name: {project_name}\nsubstitutions:\n"
            "  update_time: 60s\n"
            "  voltage_cal1: 7305\n"
            + "".join(
                f"  ct{channel}_name: CT {channel}\n"
                f"  current_cal_ct{channel}: 27518\n"
                for channel in range(1, 13)
            )
            + "sensor:\n  - platform: atm90e32\n    id: meter_main1\n    phase_a:\n      offset_voltage: -928\n"
        )
        digest = sha256(content.encode()).hexdigest()
        snapshot = ESPHomeConfigSnapshot("meter.yaml", content, digest)
        topology = topology_from_native(project_name)
        entry = SimpleNamespace(
            domain="esphome",
            entry_id="meter",
            title="Meter",
            unique_id="aa:bb:cc:dd:ee:ff",
            data={"device_name": "meter"},
            runtime_data=SimpleNamespace(
                device_info=SimpleNamespace(project_name=project_name)
            ),
        )
        hass = FakeHass((entry,))
        provisioning = ProvisioningCoordinator(hass)
        await provisioning.async_rescan()

        class Builder:
            async def async_list_devices(self) -> dict[str, Any]:
                return {
                    "configured": [
                        {"name": "meter", "configuration": "meter.yaml"}
                    ]
                }

            async def async_get_config(
                self, configuration: str
            ) -> ESPHomeConfigSnapshot:
                assert configuration == snapshot.configuration
                return snapshot

            async def async_close(self) -> None:
                return None

        class Api:
            entities: tuple[Any, ...] = ()
            connection_generation = 1

            async def async_connect(self) -> None:
                return None

        groups = tuple(
            SimpleNamespace(
                key=key,
                references=(),
                buttons=(),
                voltage_sensors=(),
                current_sensors=(),
            )
            for key in ("main_1", "main_2", "addon1_1", "addon1_2")
        )
        binding = SimpleNamespace(
            topology=topology, connection_generation=1, groups=groups, channels=()
        )
        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.workflow.EntityCatalog",
            lambda *args: SimpleNamespace(),
        )
        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.workflow.bind_meter",
            lambda *args, **kwargs: binding,
        )
        preflight_calls: list[object] = []

        async def preflight(*_args: Any) -> PreflightResult:
            preflight_calls.append(object())
            return PreflightResult(())

        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.workflow.async_preflight",
            preflight,
        )

        class Store:
            async def async_get_meter_configuration_read(self, _mac: str) -> Any:
                return SimpleNamespace(configuration=None, stale=False)

            async def async_get_ct_selections(self, _mac: str) -> tuple[object, ...]:
                return ()

            async def async_get_interrupted_session(self, _mac: str) -> None:
                return None

            async def async_get_verified_calibration(self, _mac: str) -> None:
                return None

            async def async_save_interrupted_session(self, *_args: Any) -> None:
                return None

            async def async_finalize_verified_calibration(self, *_args: Any) -> None:
                return None

        workflow = EntryWorkflow(
            hass,
            provisioning,
            SessionManager(),
            Store(),  # type: ignore[arg-type]
            "meter",
            Api(),  # type: ignore[arg-type]
            Builder(),  # type: ignore[arg-type]
        )
        session = await workflow.async_start_session("meter")
        handle = workflow._sessions[session.session_id]

        assert session.configured_offset_targets == ((0, 1),)
        assert handle.meter_configuration is not None
        assert handle.meter_configuration.meter.update_interval_s == 60
        assert handle.timing_policy == CalibrationTimingPolicy(60, 3)
        assert tuple(
            group.key for group in workflow._voltage_reference_groups(handle, "main")
        ) == tuple(group.key for group in groups)

        changed = content.replace("update_time: 60s", "update_time: 30s")
        snapshot = ESPHomeConfigSnapshot(
            "meter.yaml", changed, sha256(changed.encode()).hexdigest()
        )
        with pytest.raises(WorkflowHandleError, match="calibration configuration is stale"):
            await workflow._async_calibration_snapshot(handle.mac, handle.topology)
        snapshot = ESPHomeConfigSnapshot("meter.yaml", content, digest)

        captured: list[tuple[Any, ...]] = []

        class Calibration:
            async def async_calibrate_voltages(
                self, *args: Any, **kwargs: Any
            ) -> tuple[object, ...]:
                captured.append((*args, kwargs))
                return ()

        workflow._calibration = Calibration()  # type: ignore[assignment]
        await workflow.async_acknowledge_safety(session.session_id, True)
        await workflow.async_calibrate_voltage(session.session_id, "main", 120.0, False)

        assert captured[0][3] == (
            ("main_1", 120.0, 1),
            ("main_2", 120.0, 1),
            ("addon1_1", 120.0, 1),
            ("addon1_2", 120.0, 1),
        )
        assert captured[0][-1]["timing_policy"] == CalibrationTimingPolicy(60, 3)
        await workflow.async_close()

        class MismatchedStore(Store):
            async def async_get_meter_configuration_read(self, _mac: str) -> Any:
                return SimpleNamespace(
                    configuration=SimpleNamespace(config_sha256="0" * 64), stale=False
                )

        preflight_calls.clear()
        mismatched = EntryWorkflow(
            hass,
            provisioning,
            SessionManager(),
            MismatchedStore(),  # type: ignore[arg-type]
            "meter",
            Api(),  # type: ignore[arg-type]
            Builder(),  # type: ignore[arg-type]
        )
        stale_session = await mismatched.async_start_session("meter")
        stale_handle = mismatched._sessions[stale_session.session_id]

        assert stale_handle.meter_configuration is not None
        assert stale_handle.meter_configuration.meter.update_interval_s == 60
        assert len(preflight_calls) == 1
        await mismatched.async_close()

    asyncio.run(run())


def test_native_only_addon_session_uses_complete_production_binding(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(
            monkeypatch, addon_count=1
        )

        status = await workflow.async_start_session("meter")
        binding = workflow._sessions[status.session_id].binding

        assert binding.native
        assert len(binding.groups) == 4
        assert len(binding.channels) == 12
        await workflow.async_close()

    asyncio.run(run())


@pytest.mark.parametrize("target,target_id", (("voltage", "main"), ("current", "1")))
@pytest.mark.parametrize("values,stable", (((2.0, 2.0, 2.0), True), ((2.0, 8.0, 2.0), False)))
def test_stability_measures_variation_across_fresh_readings(
    monkeypatch: pytest.MonkeyPatch, target: str, target_id: str,
    values: tuple[float, ...], stable: bool,
) -> None:
    from custom_components.circuitsetup_energy_meter_helper.state_tracker import (
        StateTracker,
    )

    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)

        async def window(
            key: int, *, device_id: int = 0, sample_count: int,
            after: float, timeout: float,
        ) -> SensorSampleWindow:
            tracker = StateTracker()
            tracker.connect(1)
            for index, value in enumerate(values, 1):
                tracker.record(
                    SimpleNamespace(key=key, device_id=device_id, state=value),
                    received_at=after + index,
                )
            return tracker.sensor_window(
                SimpleNamespace, key, device_id=device_id,
                fresh_after=after, sample_count=sample_count,
            )

        workflow._api.async_wait_for_sensor_window = window  # type: ignore[method-assign,union-attr]
        status = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(status.session_id, True)
        try:
            result = await workflow.async_check_stability(status.session_id, target, target_id)
            assert result["stable"] is stable
            assert result["windows"][0]["samples"] == values
            assert result["windows"][0]["range_percent"] == (0.0 if stable else 150.0)
        finally:
            await workflow.async_close()

    asyncio.run(run())


def test_stability_collects_all_phase_windows_concurrently(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        started: list[tuple[int, float | None, float]] = []
        sample_counts: list[int] = []
        all_started = asyncio.Event()

        async def window(
            key: int,
            *,
            device_id: int = 0,
            sample_count: int,
            after: float | None = None,
            timeout: float = 10.0,
        ) -> SensorSampleWindow:
            del device_id
            started.append((key, after, timeout))
            sample_counts.append(sample_count)
            if len(started) == 6:
                all_started.set()
            await all_started.wait()
            return SensorSampleWindow(
                (120.0,) * sample_count, (1.0,) * sample_count, 120.0, 120.0, 120.0, 0.0
            )

        workflow._api.async_wait_for_sensor_window = window  # type: ignore[method-assign,union-attr]
        status = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(status.session_id, True)
        workflow._sessions[status.session_id].meter_configuration = SimpleNamespace(
            meter=SimpleNamespace(
                voltage_references=(
                    VoltageReferenceConfig(
                        "main",
                        "Main",
                        "A",
                        120.0,
                        "default",
                        7305,
                        ("main_1", "main_2"),
                    ),
                )
            )
        )

        result = await asyncio.wait_for(
            workflow.async_check_stability(status.session_id, "voltage", "main"),
            0.2,
        )

        assert result["stable"]
        assert len(started) == 6
        assert len({after for _, after, _ in started}) == 1
        assert all(after is not None for _, after, _ in started)
        assert sample_counts == [3] * 6
        assert all(timeout >= 30 for _, _, timeout in started)
        await workflow.async_close()

    asyncio.run(run())


def test_native_only_current_requires_explicit_reporting_multiplier(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        status = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(status.session_id, True)
        workflow._sessions[status.session_id].meter_configuration = SimpleNamespace(
            meter=SimpleNamespace(
                voltage_references=(
                    VoltageReferenceConfig(
                        "main",
                        "Main",
                        "A",
                        120.0,
                        "default",
                        7305,
                        ("main_1", "main_2"),
                    ),
                )
            )
        )
        calls: list[tuple[tuple[Any, ...], dict[str, Any]]] = []

        class Calibration:
            async def async_calibrate_currents(
                self, *args: Any, **kwargs: Any
            ) -> Any:
                calls.append((args, kwargs))
                return SimpleNamespace(
                    state="applied_pending_restart_verification", gain_evidence=None
                )

        workflow._calibration = Calibration()  # type: ignore[assignment]

        with pytest.raises(
            WorkflowCapabilityUnavailable,
            match="reporting multiplier confirmation is required",
        ):
            await workflow.async_calibrate_current(
                status.session_id,
                ({"channel": 1, "reference": 5.0},),
                False,
            )

        with pytest.raises(WorkflowHandleError, match="reporting multiplier"):
            await workflow.async_calibrate_current(
                status.session_id,
                ({"channel": 1, "reference": 5.0, "reporting_multiplier": 3.0},),
                False,
            )
        with pytest.raises(WorkflowHandleError, match="reporting multiplier"):
            await workflow.async_calibrate_current(
                status.session_id,
                ({"channel": 1, "reference": 5.0, "reporting_multiplier": 1.0},),
                False,
                ({"channel": 1, "reporting_multiplier": 3.0},),
            )

        await workflow.async_calibrate_current(
            status.session_id,
            ({"channel": 1, "reference": 5.0, "reporting_multiplier": 2.0},),
            False,
        )

        assert calls[0][0][3] == ((1, 5.0, 2.0),)
        assert calls[0][1]["substitutions"] == {}
        await workflow.async_close()

    asyncio.run(run())


def test_current_calibration_schema_rejects_unknown_or_invalid_multiplier() -> None:
    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        command = f"{DOMAIN}/calibrate_current"
        _handler, schema = hass.data["websocket_api"][command]
        missing = _message(command)
        missing["references"][0].pop("reporting_multiplier")
        with pytest.raises(vol.Invalid):
            schema(missing)
        for invalid in (
            None,
            True,
            "invalid",
            float("nan"),
            float("inf"),
            0,
            0.0009,
            3,
            1000.001,
        ):
            message = _message(command)
            message["references"][0]["reporting_multiplier"] = invalid
            with pytest.raises(vol.Invalid):
                schema(message)
        for valid in (1, 2, 4, 8):
            message = _message(command)
            message["references"][0]["reporting_multiplier"] = valid
            assert schema(message)["references"][0]["reporting_multiplier"] == float(
                valid
            )

    asyncio.run(run())


def test_configuration_inventory_remains_authoritative_for_multiplier(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)

        class Builder:
            async def async_close(self) -> None:
                return None

        workflow._builder = Builder()  # type: ignore[assignment]

        async def inventory(_handle: Any) -> Any:
            return SimpleNamespace(
                channels=(SimpleNamespace(reporting_multiplier=2.0),)
            )

        workflow._inventory_for_handle = inventory  # type: ignore[method-assign]
        handle = SimpleNamespace(configuration="meter.yaml")
        assert await workflow._reporting_multiplier(handle, 1, None) == 2.0
        assert await workflow._reporting_multiplier(handle, 1, 2.0) == 2.0
        assert await workflow._reporting_multiplier(handle, 1, 1.0, {1: 1.0}) == 1.0
        with pytest.raises(WorkflowHandleError, match="confirmation is stale"):
            await workflow._reporting_multiplier(handle, 1, 1.0)
        await workflow.async_close()

    asyncio.run(run())


def test_bound_meter_uses_native_calibration_when_builder_has_no_source(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class Builder:
        async def async_list_devices(self) -> dict[str, Any]:
            return {"configured": []}

    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        workflow._builder = Builder()  # type: ignore[assignment]

        status = await workflow.async_start_session("meter")
        handle = workflow._sessions[status.session_id]

        assert handle.configuration is None
        assert await workflow._reporting_multiplier(handle, 1, 2.0) == 2.0
        assert await workflow._async_optional_calibration_snapshot(handle.mac, handle.topology) is None

    asyncio.run(run())


@pytest.mark.parametrize(
    ("addon_count", "voltage_layout", "reference_id", "expected_groups"),
    (
        (0, "standard", "main", ("main_1", "main_2")),
        (1, "standard", "main", ("main_1", "main_2", "addon1_1", "addon1_2")),
        (1, "two_voltages", "main", ("main_1", "addon1_1")),
        (1, "two_voltages", "secondary", ("main_2", "addon1_2")),
    ),
)
def test_native_only_board_voltage_calibration_needs_no_builder_snapshot(
    monkeypatch: pytest.MonkeyPatch,
    addon_count: int,
    voltage_layout: str,
    reference_id: str,
    expected_groups: tuple[str, ...],
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(
            monkeypatch, addon_count=addon_count, voltage_layout=voltage_layout
        )
        status = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(status.session_id, True)
        assert workflow._sessions[status.session_id].meter_configuration is None
        calls: list[dict[str, Any]] = []

        class Calibration:
            async def async_calibrate_voltages(
                self, *_args: Any, **kwargs: Any
            ) -> Any:
                assert _args[3] == tuple((key, 120.0, 1) for key in expected_groups)
                calls.append(kwargs)
                return tuple(
                    SimpleNamespace(
                        state="applied_pending_restart_verification",
                        gain_evidence=None,
                    ) for _ in expected_groups
                )

        workflow._calibration = Calibration()  # type: ignore[assignment]

        await workflow.async_calibrate_voltage(
            status.session_id,
            reference_id,
            120.0,
            False,
        )

        assert calls == [
            {
                "confirm_iteration": False,
                "substitutions": {},
                "timing_policy": CalibrationTimingPolicy(5, 3),
            }
        ]
        await workflow.async_close()

    asyncio.run(run())


def test_voltage_calibration_resolves_all_groups_from_one_reference(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(
            monkeypatch, addon_count=1
        )
        status = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(status.session_id, True)
        handle = workflow._sessions[status.session_id]
        handle.meter_configuration = SimpleNamespace(
            meter=SimpleNamespace(
                voltage_references=(
                    VoltageReferenceConfig(
                        "all",
                        "All",
                        "A",
                        120.0,
                        "default",
                        7305,
                        ("main_1", "main_2", "addon1_1", "addon1_2"),
                    ),
                )
            )
        )
        calls: list[tuple[tuple[tuple[str, float, int], ...], dict[str, Any]]] = []

        class Calibration:
            async def async_calibrate_voltages(
                self, *_args: Any, **kwargs: Any
            ) -> tuple[Any, ...]:
                calls.append((_args[3], kwargs))
                return tuple(
                    SimpleNamespace(
                        state="applied_pending_restart_verification",
                        gain_evidence=None,
                    )
                    for _ in _args[3]
                )

        workflow._calibration = Calibration()  # type: ignore[assignment]
        await workflow.async_calibrate_voltage(status.session_id, "all", 120.0, False)

        assert calls == [
            (
                (
                    ("main_1", 120.0, 1),
                    ("main_2", 120.0, 1),
                    ("addon1_1", 120.0, 1),
                    ("addon1_2", 120.0, 1),
                ),
                {
                    "confirm_iteration": False,
                    "substitutions": {},
                    "timing_policy": CalibrationTimingPolicy(5, 3),
                },
            )
        ]
        await workflow.async_close()

    asyncio.run(run())


def test_voltage_calibration_rejects_duplicate_group_assignment_before_hardware(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        status = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(status.session_id, True)
        workflow._sessions[status.session_id].meter_configuration = SimpleNamespace(
            meter=SimpleNamespace(
                voltage_references=(
                    VoltageReferenceConfig(
                        "main",
                        "Main",
                        "A",
                        120.0,
                        "default",
                        7305,
                        ("main_1", "main_1", "main_2"),
                    ),
                )
            )
        )

        with pytest.raises(WorkflowHandleError, match="assignments are invalid"):
            await workflow.async_calibrate_voltage(
                status.session_id, "main", 120.0, False
            )
        await workflow.async_close()

    asyncio.run(run())


@pytest.mark.parametrize(
    ("references", "reference_id", "expected"),
    (
        (
            (("all", ("main_1", "main_2", "addon1_1", "addon1_2")),),
            "all",
            ("main_1", "main_2", "addon1_1", "addon1_2"),
        ),
        (
            (("first", ("main_1", "main_2")), ("second", ("addon1_1", "addon1_2"))),
            "second",
            ("addon1_1", "addon1_2"),
        ),
        (
            (
                ("one", ("main_1",)),
                ("two", ("main_2",)),
                ("three", ("addon1_1", "addon1_2")),
            ),
            "one",
            ("main_1",),
        ),
        (
            (("single", ("main_1",)), ("rest", ("main_2", "addon1_1", "addon1_2"))),
            "single",
            ("main_1",),
        ),
    ),
)
def test_voltage_reference_resolution_supports_arbitrary_assigned_groups(
    references: tuple[tuple[str, tuple[str, ...]], ...],
    reference_id: str,
    expected: tuple[str, ...],
) -> None:
    handle = SimpleNamespace(
        binding=SimpleNamespace(
            groups=tuple(
                SimpleNamespace(key=key)
                for key in ("main_1", "main_2", "addon1_1", "addon1_2")
            )
        ),
        meter_configuration=SimpleNamespace(
            meter=SimpleNamespace(
                voltage_references=tuple(
                    VoltageReferenceConfig(
                        item_id, item_id, "A", 120.0, "default", 7305, groups
                    )
                    for item_id, groups in references
                )
            )
        ),
    )

    assert (
        tuple(
            group.key
            for group in EntryWorkflow._voltage_reference_groups(handle, reference_id)
        )
        == expected
    )


def test_native_only_restart_verification_persists_without_source_handoff(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, binding, _sessions = await _native_only_workflow(monkeypatch)
        status = await workflow.async_start_session("meter")
        binding = workflow._sessions[status.session_id].binding
        await workflow.async_acknowledge_safety(status.session_id, True)
        record = SimpleNamespace(
            config_filename=None,
            config_sha256=None,
            source_handoff_available=False,
        )

        class Calibration:
            async def async_verify_after_restart(
                self, *_args: Any, **kwargs: Any
            ) -> Any:
                assert kwargs["substitutions"] == {}
                return SimpleNamespace(record=record, binding=binding)

        workflow._calibration = Calibration()  # type: ignore[assignment]

        result = await workflow.async_restart_and_verify(status.session_id)

        assert result is record
        assert (await workflow.async_get_session(status.session_id)).state == "verified"
        await workflow.async_close()

    asyncio.run(run())


@pytest.mark.parametrize("pending_offsets", (False, True))
def test_restart_verifies_only_gain_changes_when_previous_offsets_are_saved(
    monkeypatch: pytest.MonkeyPatch, pending_offsets: bool
) -> None:
    from tests.test_restart_verification import (
        CalibrationEngine,
        EntityCatalog,
        LogFallbackRestartSession,
        RestartVerificationError,
        _ignore_marker,
        _prime_origin,
        bind_meter,
        substitutions,
        topology,
    )

    async def run() -> None:
        workflow, _, sessions = await _native_only_workflow(monkeypatch)
        async def interrupted(_mac: str) -> StoredInterruptedSession:
            return StoredInterruptedSession("gain_active", "2026-08-23T14:10:50Z", (1,))

        workflow._store.async_get_interrupted_session = interrupted  # type: ignore[method-assign]
        status = await workflow.async_start_session("meter", calibration_plan="standard")
        await workflow.async_acknowledge_safety(status.session_id, True)
        handle = workflow._sessions[status.session_id]
        lines = (
            Path(__file__).parent / "fixtures/logs/gain_restore_with_offsets.log"
        ).read_text(encoding="utf-8").splitlines()
        api = LogFallbackRestartSession(tuple(lines))
        handle.substitutions = substitutions(0)
        handle.binding = bind_meter(
            EntityCatalog(api.entities, 1), topology(0), handle.substitutions
        )
        monkeypatch.setattr(workflow, "_api", api)
        gains = ((1440, 800), (1444, 802), (1449, 804))
        await _prime_origin(
            sessions,
            api,
            handle.binding,
            {"meter_main1": gains},
            offsets={"meter_main1": ((99, -21), (12, -22), (13, -23))}
            if pending_offsets else None,
            power_offsets={"meter_main1": ((11, -21), (12, -22), (13, -23))}
            if pending_offsets else None,
        )
        saved: list[VerifiedCalibrationRecord] = []

        async def persist(record: VerifiedCalibrationRecord) -> None:
            saved.append(record)

        workflow._calibration = CalibrationEngine(
            sessions, _ignore_marker, persist_verified=persist, restart_restore_timeout=0.02
        )

        if pending_offsets:
            with pytest.raises(
                RestartVerificationError, match="restored offsets were not verified exactly"
            ):
                await workflow.async_restart_and_verify(status.session_id)
            assert not saved
            assert sessions.pending_calibration(handle.mac) is not None
        else:
            result = await workflow.async_restart_and_verify(status.session_id)
            assert saved == [result]
            assert result.groups[0].phase_gains == gains
            assert result.source_handoff_available
            assert not result.has_offset_calibration
            final_status = await workflow.async_get_session(status.session_id)
            assert final_status.state == "verified"
            assert not final_status.has_pending_calibration
            assert sessions.pending_calibration(handle.mac) is None

    asyncio.run(run())


@pytest.mark.parametrize(
    ("marker_state", "addon_source"),
    [("active", "configuration"), ("flash_saved", "flash")],
)
def test_session_requires_post_save_evidence_for_boot_only_flash_source(
    monkeypatch: pytest.MonkeyPatch, marker_state: str, addon_source: str
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(
            monkeypatch, addon_count=1
        )

        async def sources(instance_ids: set[str]) -> dict[str, str]:
            return dict.fromkeys(instance_ids, "unknown")

        async def interrupted(_mac: str) -> StoredInterruptedSession:
            return StoredInterruptedSession(
                marker_state, "2026-08-23T14:10:50Z", (7, 8, 9)
            )

        workflow._api.async_calibration_sources = sources  # type: ignore[method-assign,union-attr]
        workflow._store.async_get_interrupted_session = interrupted  # type: ignore[method-assign]

        status = await workflow.async_start_session("meter")

        assert status.calibration_sources == {
            "addon1_1": addon_source,
            "addon1_2": "configuration",
            "meter_main1": "configuration",
            "meter_main2": "configuration",
        }
        await workflow.async_close()

    asyncio.run(run())


def test_native_session_after_core_restart_cannot_verify_without_repeating_gains(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        async def interrupted(_mac: str) -> StoredInterruptedSession:
            return StoredInterruptedSession("flash_saved", "2026-08-23T14:10:50Z", (1,))

        workflow._store.async_get_interrupted_session = interrupted  # type: ignore[method-assign]
        status = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(status.session_id, True)

        assert status.has_pending_calibration
        with pytest.raises(RuntimeError, match="Repeat gain calibration"):
            await workflow.async_complete_calibration_without_changes(status.session_id)
        with pytest.raises(RuntimeError, match="Repeat gain calibration"):
            await workflow.async_restart_and_verify(status.session_id)
        await workflow.async_close()

    asyncio.run(run())


def test_controller_routes_calibration_handoff_identity_without_browser_yaml() -> None:
    """Missing routes would strand the verified backend gain transaction."""

    async def run() -> None:
        hass = FakeHass()
        controller = EntryWebsocketController(
            ProvisioningCoordinator(hass), SessionManager(), HelperStore(hass)
        )
        calls: list[tuple[object, ...]] = []

        class Workflow:
            async def async_preview_calibrated_gains(
                self,
                session_id: str,
                verification_id: str,
                changes: tuple[Mapping[str, Any], ...] = (),
                package_options: Mapping[str, Any] | None = None,
            ) -> str:
                calls.append(
                    ("preview", session_id, verification_id, changes, package_options)
                )
                return "previewed"

            async def async_clear_calibration_flash(
                self, session_id: str, verification_id: str, transaction_id: str
            ) -> str:
                calls.append(("clear", session_id, verification_id, transaction_id))
                return "configuration"

        controller.workflow = Workflow()  # type: ignore[assignment]
        assert await controller.async_call(
            f"{DOMAIN}/preview_calibrated_gains",
            {
                "session_id": "session",
                "verification_id": "1" * 32,
                "package_options": {
                    "power_quality": [True],
                    "status_fields": [False],
                },
            },
            "admin",
        ) == "previewed"
        assert await controller.async_call(
            f"{DOMAIN}/clear_calibration_flash",
            {
                "session_id": "session",
                "verification_id": "1" * 32,
                "transaction_id": "2" * 32,
            },
            "admin",
        ) == "configuration"
        assert calls == [
            (
                "preview",
                "session",
                "1" * 32,
                (),
                {"power_quality": [True], "status_fields": [False]},
            ),
            ("clear", "session", "1" * 32, "2" * 32),
        ]

    asyncio.run(run())


def test_verified_session_previews_exact_calibration_handoff(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A missing workflow bridge would leave the existing gain mutation unreachable."""

    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        status = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(status.session_id, True)
        handle = workflow._sessions[status.session_id]
        handle.state = "verified"
        calls: list[tuple[str, MeterTopology, str]] = []

        class Transactions:
            async def async_preview_calibrated_gains(
                self, mac: str, topology: MeterTopology, verification_id: str
            ) -> str:
                calls.append((mac, topology, verification_id))
                return "preview"

        workflow.transactions = Transactions()  # type: ignore[assignment]

        result = await workflow.async_preview_calibrated_gains(
            status.session_id, "1" * 32
        )

        assert result == "preview"
        assert calls == [(handle.mac, handle.topology, "1" * 32)]
        await workflow.async_close()

    asyncio.run(run())


def test_verified_session_requires_pending_multiplier_in_final_ct_changes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        status = await workflow.async_start_session("meter")
        handle = workflow._sessions[status.session_id]
        handle.state = "verified"
        handle.pending_reporting_multipliers[1] = 2.0

        class Transactions:
            async def async_preview_calibrated_gains(self, *_args: Any) -> str:
                return "preview"

        workflow.transactions = Transactions()  # type: ignore[assignment]

        with pytest.raises(WorkflowHandleError, match="missing from final CT changes"):
            await workflow.async_preview_calibrated_gains(status.session_id, "1" * 32)

        assert await workflow.async_preview_calibrated_gains(
            status.session_id,
            "1" * 32,
            ({
                "channel": 1,
                "name": "Mains",
                "model_id": "sct_013_030_30a_1v",
                "reporting_multiplier": 2.0,
            },),
        ) == "preview"
        await workflow.async_close()

    asyncio.run(run())


def test_flash_handoff_clears_only_verified_groups_after_firmware_install(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Wrong ordering or group selection could erase unrelated flash calibration."""
    from tests.test_esphome_api import FakeClient, make_session

    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        status = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(status.session_id, True)
        handle = workflow._sessions[status.session_id]
        handle.state = "verified"
        transaction_id = "2" * 32
        record = VerifiedCalibrationRecord(
            mac=handle.mac,
            config_filename="meter.yaml",
            config_sha256="a" * 64,
            topology_addon_count=handle.topology.addon_count,
            topology_project_name=handle.topology.project_name,
            topology_connection_type=handle.topology.connection_type,
            topology_voltage_layout=handle.topology.voltage_layout,
            connection_generation=handle.binding.connection_generation,
            groups=(
                VerifiedGainGroup(
                    "meter_main1",
                    ((7301, 28001), (7301, 28002), (7301, 28003)),
                ),
            ),
            verification_id="1" * 32,
            source_handoff_available=False,
            source_handoff_transaction_id=transaction_id,
            source_handoff_firmware_installed=True,
        )
        completed: list[tuple[str, str, str]] = []

        class Store:
            async def async_get_verified_calibration(
                self, mac: str
            ) -> VerifiedCalibrationRecord | None:
                return record if mac == record.mac else None

            async def async_get_ct_selections(self, mac: str) -> tuple[StoredCTSelection, ...]:
                assert mac == record.mac
                return (StoredCTSelection(2, None, None, 29002, 1.0, "b" * 64),)

            async def async_complete_verified_calibration_handoff(
                self, mac: str, verification_id: str, target_transaction_id: str
            ) -> bool:
                assert _sessions.is_calibration_locked(mac)
                assert _sessions.is_config_locked(mac)
                completed.append((mac, verification_id, target_transaction_id))
                return True

        pressed: list[tuple[int, int]] = []
        restore = handle.binding.groups[0].restore_gain.descriptor

        class ClearClient(FakeClient):
            def button_command(self, key: int, device_id: int = 0) -> None:
                assert _sessions.is_calibration_locked(handle.mac)
                assert _sessions.is_config_locked(handle.mac)
                pressed.append((key, device_id))
                assert self.on_log is not None
                self.on_log(SimpleNamespace(message="\n".join((
                    f"[I][atm90e32.button:012] {restore.name}",
                    *(f"[I][atm90e32:827] [CALIBRATION][meter_main1] {line}" for line in (
                        "Clearing stored gain calibrations and restoring config-defined values",
                        "| Phase | voltage_gain | current_gain |",
                        "| A | 7301 | 28001 |",
                        "| B | 7301 | 29002 |",
                        "| C | 7301 | 28003 |",
                        "===============================================",
                        "Gain calibrations cleared; config values verified.",
                    )),
                ))))

        capture = make_session([ClearClient()])
        await capture.async_connect()

        async def clear(*args: Any, **kwargs: Any) -> None:
            await capture.async_clear_gain_calibration(*args, **kwargs, timeout=0.01)

        workflow._store = Store()  # type: ignore[assignment]
        workflow._api.async_clear_gain_calibration = clear  # type: ignore[method-assign,union-attr]
        workflow._api.hold_connection_generation = capture.hold_connection_generation  # type: ignore[method-assign,union-attr]

        config_lease = await _sessions.async_acquire_config(handle.mac)
        try:
            with pytest.raises(CalibrationBusyError):
                await workflow.async_clear_calibration_flash(
                    status.session_id, record.verification_id, transaction_id
                )
            assert pressed == []
            assert completed == []
        finally:
            config_lease.release()

        result = await workflow.async_clear_calibration_flash(
            status.session_id, record.verification_id, transaction_id
        )

        assert pressed == [(restore.key, restore.device_id)]
        assert completed == [(record.mac, record.verification_id, transaction_id)]
        assert result.source_authority is CalibrationSourceAuthority.CONFIGURATION
        assert handle.calibration_sources["meter_main1"] == "configuration"
        assert handle.calibration_sources["meter_main2"] == "configuration"
        assert not _sessions.is_calibration_locked(handle.mac)
        assert not _sessions.is_config_locked(handle.mac)
        await capture.async_shutdown()
        await workflow.async_close()

    asyncio.run(run())


def test_flash_handoff_rejects_verified_offset_calibration(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Offset tables remain flash-backed because YAML handoff carries gains only."""

    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        status = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(status.session_id, True)
        handle = workflow._sessions[status.session_id]
        handle.state = "verified"
        transaction_id = "2" * 32
        record = VerifiedCalibrationRecord(
            mac=handle.mac,
            config_filename="meter.yaml",
            config_sha256="a" * 64,
            topology_addon_count=handle.topology.addon_count,
            topology_project_name=handle.topology.project_name,
            topology_connection_type=handle.topology.connection_type,
            topology_voltage_layout=handle.topology.voltage_layout,
            connection_generation=handle.binding.connection_generation,
            groups=(
                VerifiedGainGroup(
                    "meter_main1",
                    ((7301, 28001), (7301, 28002), (7301, 28003)),
                ),
            ),
            verification_id="1" * 32,
            offset_groups=(
                VerifiedOffsetGroup(
                    "meter_main1", ((-12, 31), (-13, 32), (-14, 33))
                ),
            ),
            source_handoff_available=False,
            source_handoff_transaction_id=transaction_id,
            source_handoff_firmware_installed=True,
        )
        completed = False

        class Store:
            async def async_get_verified_calibration(
                self, mac: str
            ) -> VerifiedCalibrationRecord | None:
                return record if mac == record.mac else None

            async def async_complete_verified_calibration_handoff(
                self, *_args: str
            ) -> bool:
                nonlocal completed
                completed = True
                return True

        async def unexpected_sources(_instances: set[str]) -> dict[str, str]:
            raise AssertionError("offset handoff must stop before reading gain sources")

        workflow._store = Store()  # type: ignore[assignment]
        workflow._api.async_calibration_sources = unexpected_sources  # type: ignore[method-assign,union-attr]

        with pytest.raises(WorkflowHandleError, match="offset calibration remains saved in flash"):
            await workflow.async_clear_calibration_flash(
                status.session_id, record.verification_id, transaction_id
            )

        assert not completed
        assert record.source_authority is CalibrationSourceAuthority.SAVED_FLASH
        await workflow.async_close()

    asyncio.run(run())


def test_session_preflight_holds_shared_config_ownership(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        entered = asyncio.Event()
        release = asyncio.Event()

        async def blocked_preflight(*_args: Any) -> PreflightResult:
            entered.set()
            await release.wait()
            return PreflightResult(())

        workflow, _binding, sessions = await _native_only_workflow(
            monkeypatch, preflight=blocked_preflight
        )
        starting = asyncio.create_task(workflow.async_start_session("meter"))
        await entered.wait()
        config = asyncio.create_task(sessions.async_acquire_config("aabbccddeeff"))
        await asyncio.sleep(0)

        assert sessions.is_config_locked("aabbccddeeff")
        assert not config.done()

        release.set()
        status = await starting
        lease = await config
        lease.release()
        await workflow.async_cancel_session(status.session_id)
        await workflow.async_close()

    asyncio.run(run())


def test_ct_preview_schemas_restrict_reporting_multipliers() -> None:
    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        for suffix in ("preview_ct_config", "preview_calibrated_gains"):
            command = f"{DOMAIN}/{suffix}"
            _handler, schema = hass.data["websocket_api"][command]
            message = _message(command)
            message["changes"] = [
                {"channel": 1, "name": "Mains", "model_id": "custom"}
            ]
            for invalid in (0.5, 3, 16):
                message["changes"][0]["reporting_multiplier"] = invalid
                with pytest.raises(vol.Invalid):
                    schema(message)
            for valid in (1, 2, 4, 8):
                message["changes"][0]["reporting_multiplier"] = valid
                assert schema(message)["changes"][0]["reporting_multiplier"] == float(
                    valid
                )

    asyncio.run(run())


def test_total_details_read_route_uses_exact_bound_snapshot_and_public_transport() -> None:
    from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
        READ_COMMANDS,
    )
    from tests.totals_browser_fixture import MAC, Fixture

    async def run() -> None:
        fixture = Fixture()
        await fixture.initialize("summary")
        inventory = await fixture.workflow.async_get_meter_configuration("meter-1")
        controller = EntryWebsocketController(ProvisioningCoordinator(FakeHass()), SessionManager(), HelperStore(FakeHass()))
        controller.workflow = fixture.workflow
        command = f"{DOMAIN}/get_total_details"
        assert command in READ_COMMANDS
        schema = vol.Schema(_schema(command))
        message = {"type": command, "entry_id": "helper", "device_id": "meter-1",
            "plan_id": inventory["plan_id"], "source_sha256": inventory["source_sha256"]}
        for invalid in ({**message, "configuration": {}}, {**message, "source_sha256": "invalid"},
            {key: value for key, value in message.items() if key != "plan_id"}):
            with pytest.raises(vol.Invalid):
                schema(invalid)
        before = list(fixture.builder.calls)
        stored = await fixture.store.async_get_meter_configuration(MAC)
        result = sanitize_payload(await controller.async_call(command, schema(message), "non-admin"))
        assert set(result) == {"plan_id", "source_sha256", "total_details"}
        assert result["plan_id"] == inventory["plan_id"]
        assert len(result["total_details"]) == 5
        assert result["total_details"][0]["public_outputs"] == ["Watts", "Amps", "kWh"]
        assert fixture.builder.calls == before
        assert await fixture.store.async_get_meter_configuration(MAC) == stored

    asyncio.run(run())


def test_total_graph_preview_route_serializes_server_graph_without_transaction() -> None:
    from dataclasses import asdict, replace

    from custom_components.circuitsetup_energy_meter_helper.meter_configuration import (
        CircuitRole,
    )
    from tests.test_workflow import _total_preview_workflow

    async def run() -> None:
        workflow, plan = _total_preview_workflow()
        controller = EntryWebsocketController(ProvisioningCoordinator(FakeHass()), SessionManager(), HelperStore(FakeHass()))
        controller.workflow = workflow
        draft = replace(plan.inventory.configuration, channels=tuple(
            replace(channel, role=CircuitRole.GRID) if channel.channel in (1, 2) else channel
            for channel in plan.inventory.configuration.channels
        ))
        command = f"{DOMAIN}/preview_total_graph"
        payload = _schema(command)({"type": command, "entry_id": "helper", "device_id": "meter", "plan_id": "plan", "source_sha256": plan.snapshot.sha256, "configuration": json.loads(json.dumps(asdict(draft)))})
        result = sanitize_payload(await controller.async_call(command, payload, "user"))
        assert result["graph"]["leaf_channels"]["auto-mains"] == [1, 2]
        assert result["configuration_impact"] == {
            "enabled_channel_count": 6, "numeric_entity_count": 34,
            "text_entity_count": 6, "energy_entity_count": 1,
            "approximate_publications_per_second": 4.0,
            "public_total_entity_count": 2, "internal_total_sensor_count": 0,
        }
        assert result["graph"]["ordered_nodes"][0]["sources"][0]["power_id"] == "ct1Watts"
        assert result["automatic_candidates"][0]["sources"] == [{"kind": "channel", "channel": 1}, {"kind": "channel", "channel": 2}]
        assert json.loads(json.dumps(result)) == result
        assert "transaction_id" not in result
        assert workflow._plans["plan"] is plan

    asyncio.run(run())


@pytest.mark.parametrize(("accepted", "success"), ((False, True), (True, False), (True, True)))
def test_parent_decision_cross_route_persists_only_after_verified_install(accepted: bool, success: bool) -> None:
    """A typed per-link decision is saved after confirmation or a verified upload."""
    from dataclasses import replace

    from tests.test_config_transaction import Job
    from tests.totals_browser_fixture import MAC, Fixture

    async def run() -> None:
        fixture = Fixture()
        await fixture.initialize("legacy-parent")
        controller = EntryWebsocketController(ProvisioningCoordinator(FakeHass()), SessionManager(), fixture.store)
        controller.workflow = fixture.workflow
        controller.transactions = fixture.manager

        async def call(operation: str, **args: Any) -> Any:
            command = f"{DOMAIN}/{operation}"
            payload = vol.Schema(_schema(command))({"type": command, "entry_id": "helper", "device_id": "meter-1", **args})
            return sanitize_payload(await controller.async_call(command, payload, "admin"))

        inventory = await call("get_meter_configuration")
        before = await fixture.store.async_get_meter_configuration(MAC)
        config = inventory["configuration"]
        config["totals_change_intent"]["legacy_parent_decisions"] = [
            {"child_id": "east", "proposed_parent_id": "building", "accepted": accepted}]
        if accepted:
            config["aggregates"][-1]["sources"] = [{"kind": "aggregate", "aggregate_id": "east"}]
        binding = {"plan_id": inventory["plan_id"], "source_sha256": inventory["source_sha256"], "configuration": config}
        graph = await call("preview_total_graph", **binding)
        assert graph["graph"]["leaf_channels"]["building"] == ([1] if accepted else [3])
        assert await fixture.store.async_get_meter_configuration(MAC) == before
        status = await call("preview_meter_configuration", **binding)
        retained = fixture.manager._transaction(status["transaction_id"])
        fixture.verifier.evidence = replace(fixture.verifier.evidence, topology=retained.topology,
            ct_names={channel.channel: channel.name for channel in retained.meter_configuration.channels},
            sensor_entities=retained.expected_sensor_entities)
        transaction = {"transaction_id": status["transaction_id"], "source_sha256": status["source_sha256"]}
        fixture.builder.upload = Job(success, code=0 if success else 1)
        final = await call("apply_ct_config", **transaction)
        if not accepted:
            assert status["redacted_diff"] == ""
            assert final["state"] == "verified"
            assert set(fixture.builder.calls) == {"read"}
        else:
            await call("compile_ct_config", **transaction)
            assert await fixture.store.async_get_meter_configuration(MAC) == before
            final = await call("install_ct_config", **transaction)
        after = await fixture.store.async_get_meter_configuration(MAC)
        if success:
            assert final["state"] == "verified"
            assert [(link.child_id, link.proposed_parent_id) for link in after.totals_migration.legacy_parent_links] == [("west", "building")]
            assert after.totals_migration.parent_review_required
            assert after.config_sha256 == sha256(fixture.builder.remote_content.encode()).hexdigest()
        else:
            assert final["state"] == "failed"
            assert after == before
        await fixture.manager.sessions.async_unload()

    asyncio.run(run())


def test_redacted_diff_preserves_lines_without_weakening_terminal_or_secret_sanitization() -> None:
    value = "Exact changes\r\n\x1b]hidden\nOSC payload\x07+ id: safe\r~ Metadata added\x00\x85"
    assert sanitize_payload({"redacted_diff": value}) == {"redacted_diff": "Exact changes\n+ id: safe\n~ Metadata added"}
    assert sanitize_payload({"detail": value}) == {"detail": "<redacted>"}
    for unsafe in ("pass\nword=canary", "token:\ncanary", "secret\r\n=canary"):
        assert sanitize_payload({"redacted_diff": unsafe}) == {"redacted_diff": "<redacted>"}
    safe_fields = "-  password: [redacted]\n   ssid: [redacted]\n-    Authorization: [redacted]\n+    Cookie: [redacted]\n-  source: [redacted]"
    assert sanitize_payload({"redacted_diff": safe_fields}) == {
        "redacted_diff": safe_fields
    }
    for unsafe in (
        "-  password: visible",
        "-  ssid: HomeNetwork",
        "-    Authorization: BearerVisible",
        "-    Cookie: session=visible",
        "-  source: https://alice:visible@example.invalid/repo",
        "-  password: [redacted]\npass\nword=visible",
    ):
        assert sanitize_payload({"redacted_diff": unsafe}) == {
            "redacted_diff": "<redacted>"
        }
    assert len(sanitize_payload({"redacted_diff": "x\n" * 20_000})["redacted_diff"].encode()) <= 32_768


def test_optional_automatic_total_name_is_omitted_only_when_absent() -> None:
    base = AutomaticTotalSettings("grid-ct1-ct2", False, TotalOutputSettings(True, False, True))
    assert sanitize_payload(base) == {
        "candidate_id": "grid-ct1-ct2", "enabled": False,
        "outputs": {"watts": True, "amps": False, "kwh": True},
    }
    assert sanitize_payload(AutomaticTotalSettings(
        "grid-ct1-ct2", False, TotalOutputSettings(True, False, True), "Dryer"
    ))["name"] == "Dryer"


def test_largest_total_review_remains_exact_or_visibly_truncated_over_transport() -> None:
    """The 32-total transport maximum cannot silently lose the technical review."""
    from dataclasses import replace

    from tests.totals_browser_fixture import MAC, Fixture

    async def run() -> None:
        fixture = Fixture()
        await fixture.initialize("main-only", addons=6)
        controller = EntryWebsocketController(ProvisioningCoordinator(FakeHass()), SessionManager(), fixture.store)
        controller.workflow = fixture.workflow
        controller.transactions = fixture.manager

        async def call(operation: str, **args: Any) -> Any:
            command = f"{DOMAIN}/{operation}"
            payload = vol.Schema(_schema(command))({"type": command, "entry_id": "helper", "device_id": "meter-1", **args})
            return sanitize_payload(await controller.async_call(command, payload, "admin"))

        for prefix in ("before", "after"):
            inventory = await call("get_meter_configuration")
            config = inventory["configuration"]
            config["channels"][-1]["role"] = "solar"
            config["aggregates"] = [{"aggregate_id": f"{prefix}-{'branch-' * 6}{index}", "name": f"Electrical Report {prefix} {index}",
                "role": "custom", "sources": [{"kind": "channel", "channel": index + 1}], "measurement_method": "direct",
                "energy_mode": "bidirectional", "outputs": {"watts": True, "amps": True, "kwh": True}, "origin": "advanced"}
                for index in range(32)]
            status = await call("preview_meter_configuration", plan_id=inventory["plan_id"], source_sha256=inventory["source_sha256"], configuration=config)
            transaction = fixture.manager._transaction(status["transaction_id"])
            raw = transaction.plan.redacted_diff
            visible = status["redacted_diff"]
            expected = _safe_source_diff(
                transaction.prior_content, transaction.plan.proposed_content
            )
            assert visible == expected
            assert "Exact generated total changes" in raw
            assert len(visible.encode()) <= 32_768
            assert len(visible.splitlines()) <= 512
            if not visible.endswith("[truncated]"):
                assert f"electricalReport{prefix.title()}31ImportEnergy" in visible
            if prefix == "before":
                fixture.verifier.evidence = replace(fixture.verifier.evidence, topology=transaction.topology,
                    ct_names={channel.channel: channel.name for channel in transaction.meter_configuration.channels},
                    current_sensor_count=42,
                    sensor_entities=transaction.expected_sensor_entities)
                binding = {"transaction_id": status["transaction_id"], "source_sha256": status["source_sha256"]}
                await call("apply_ct_config", **binding)
                await call("compile_ct_config", **binding)
                assert (await call("install_ct_config", **binding))["state"] == "verified"
            else:
                assert len(raw.encode()) > 32_768
                assert visible.endswith("[truncated]")
                assert await fixture.store.async_get_meter_configuration(MAC) is not None
        await fixture.manager.sessions.async_unload()

    asyncio.run(run())


def test_browser_fixture_transport_is_local_isolated_and_read_only_on_open() -> None:
    """Manual fixtures reject foreign origins and isolate explicit reload sessions."""
    from aiohttp import ClientSession
    from aiohttp.test_utils import TestServer, unused_port

    from tests.totals_browser_fixture import create_app

    async def run() -> None:
        port = unused_port()
        async with TestServer(create_app(port, 4173), host="127.0.0.1", port=port) as server, ClientSession() as client:
            async with client.get(server.make_url("/health")) as response:
                assert (await response.json())["service"] == "hierarchical-totals-test-fixture"
            for headers in ({"Origin": "https://foreign.example"}, {"Host": "foreign.example"}):
                async with client.get(server.make_url("/health"), headers=headers) as response:
                    assert response.status == 403
            async with client.post(server.make_url("/rpc?fixture=main-only"), json={"type": "get_meter_configuration"}) as response:
                assert response.status == 400
            url = server.make_url("/api/websocket?fixture=automatic-off&session=one")
            async with client.ws_connect(url, origin="http://127.0.0.1:4173") as socket:
                assert (await socket.receive_json())["type"] == "auth_required"
                await socket.send_json({"type": "auth", "access_token": "playwright-token"})
                assert (await socket.receive_json())["type"] == "auth_ok"
                await socket.send_json({"type": "get_meter_configuration", "id": 1})
                result = (await socket.receive_json())["result"]
                assert not result["totals"]["automatic_totals"][0]["enabled"]
            for session, name in (("one", "automatic-off"), ("two", "automatic-on")):
                async with client.post(server.make_url(f"/rpc?fixture={name}&session={session}"), json={"type": "get_meter_configuration"}) as response:
                    inventory = await response.json()
                    assert inventory["totals"]["automatic_totals"][0]["enabled"] is (session == "two")
                async with client.post(server.make_url(f"/rpc?fixture={name}&session={session}"), json={"type": "fixture_state"}) as response:
                    assert "write" not in (await response.json())["builder_calls"]

    asyncio.run(run())


def test_total_source_request_schema_and_intent_are_strict() -> None:
    from dataclasses import asdict

    from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
        _meter_configuration_request,
    )
    from tests.test_meter_configuration import request

    payload = json.loads(json.dumps(asdict(request())))
    payload["totals_change_intent"] = {"adopt_managed_totals": True, "legacy_parent_decisions": []}
    payload["aggregates"] = [{
        "aggregate_id": "house", "name": "House", "role": "custom",
        "sources": [{"kind": "native_total", "source_id": "overall"}],
        "measurement_method": "direct", "energy_mode": "consumption",
        "outputs": {"watts": True, "amps": False, "kwh": True}, "origin": "advanced",
    }]
    parsed = _meter_configuration_request(payload)
    assert parsed.aggregates[0].sources[0].source_id == "overall"
    assert parsed.totals_change_intent.adopt_managed_totals
    history = deepcopy(payload)
    history["automatic_totals"] = [
        {"candidate_id": f"grid-ct1-ct{channel}", "enabled": False, "outputs": {"watts": True, "amps": False, "kwh": True}}
        for channel in range(2, 7)
    ]
    assert len(_meter_configuration_request(history).automatic_totals) == 5
    for source in (
        {"kind": "native_total", "source_id": "overall", "power_id": "injected"},
        {"kind": "channel", "channel": True}, {"kind": "invented", "channel": 1},
        {"kind": "aggregate", "aggregate_id": "child", "channel": 1},
    ):
        invalid = deepcopy(payload)
        invalid["aggregates"][0]["sources"] = [source]
        with pytest.raises((vol.Invalid, ValueError)):
            _meter_configuration_request(invalid)
    for key, value in (("parent_id", None), ("channels", [1]), ("expose_power", True)):
        invalid = deepcopy(payload)
        invalid["aggregates"][0][key] = value
        with pytest.raises((vol.Invalid, ValueError)):
            _meter_configuration_request(invalid)
    for invalid_intent in (
        {"adopt_managed_totals": 1, "legacy_parent_decisions": []},
        {"adopt_managed_totals": False, "legacy_parent_decisions": [], "extra": True},
    ):
        invalid = deepcopy(payload)
        invalid["totals_change_intent"] = invalid_intent
        with pytest.raises((vol.Invalid, ValueError)):
            _meter_configuration_request(invalid)


def test_preview_accepts_one_voltage_reference_per_available_group() -> None:
    command = f"{DOMAIN}/preview_total_graph"
    schema = vol.Schema(_schema(command))
    message = _message(command)
    message.pop("id")
    meter = message["configuration"]["meter"]
    meter["voltage_layout"] = "multi_reference"
    base = meter["voltage_references"][0]
    refs = [
        {**base, "reference_id": f"ref-{i}", "group_keys": [f"{board}_{i%2+1}"]}
        for i, board in enumerate(["main"] * 2 + [f"addon{j}" for j in range(1, 7) for _ in range(2)])
    ]
    meter["voltage_references"] = refs
    assert len(schema(message)["configuration"]["meter"]["voltage_references"]) == 14
    refs.append({**base, "reference_id": "extra"})
    with pytest.raises(vol.Invalid):
        schema(message)


def test_meter_configuration_commands_use_a_strict_full_request_schema() -> None:
    """The public full-configuration request is bounded before it reaches a plan."""

    command = f"{DOMAIN}/preview_meter_configuration"
    schema = vol.Schema(_schema(command))
    message = {
        "type": command,
        "entry_id": "helper",
        "device_id": "meter",
        "plan_id": "plan",
        "source_sha256": "a" * 64,
        "configuration": {
            "meter": {
                "friendly_name": "Garage Meter",
                "electrical_system": "split_phase_120_240",
                "line_frequency_hz": 60,
                "update_interval_s": 5,
                "voltage_layout": "standard",
                "voltage_references": [
                    {
                        "reference_id": "main",
                        "label": "Main",
                        "phase_label": "A",
                        "nominal_voltage_v": 120.0,
                        "transformer_model_id": "default",
                        "gain_voltage": 7305,
                        "group_keys": ["main_1", "main_2"],
                    }
                ],
            },
            "channels": [
                {
                    "channel": 1,
                    "enabled": True,
                    "name": "Mains",
                    "model_id": "custom",
                    "reporting_multiplier": 1,
                    "role": "branch",
                    "voltage_reference_id": "main",
                    "custom_gain_ct": 27518,
                    "custom_label": "Mains CT",
                    "burden_output_acknowledged": False,
                }
            ],
            "aggregates": [],
            "default_totals": {"overall": {"watts": True, "amps": True, "kwh": True}, "boards": []},
            "automatic_totals": [],
            "power_quality": [True],
            "status_fields": [False],
        },
    }

    assert schema(message) == message
    for extra in (
        "board_revision",
        "harmonic_power",
        "peak_current",
        "yaml",
        "credential",
        "changes",
    ):
        invalid = deepcopy(message)
        invalid["configuration"]["channels"][0][extra] = "unsafe"
        with pytest.raises(vol.Invalid):
            schema(invalid)
    for path, value in (
        (("meter", "electrical_system"), "unsupported"),
        (("meter", "line_frequency_hz"), 55),
        (("meter", "update_interval_s"), 3),
        (("meter", "voltage_references", 0, "nominal_voltage_v"), 601),
        (("channels", 0, "channel"), 43),
        (("channels", 0, "role"), "unsupported"),
    ):
        invalid = deepcopy(message)
        target: Any = invalid["configuration"]
        for key in path[:-1]:
            target = target[key]  # type: ignore[index]
        target[path[-1]] = value  # type: ignore[index]
        with pytest.raises(vol.Invalid):
            schema(invalid)
    for path, value in (
        (("meter", "voltage_references", 0, "nominal_voltage_v"), True),
        (("meter", "voltage_references", 0, "nominal_voltage_v"), "120"),
        (("meter", "voltage_references", 0, "nominal_voltage_v"), float("nan")),
        (("meter", "voltage_references", 0, "nominal_voltage_v"), float("inf")),
        (("channels", 0, "reporting_multiplier"), True),
        (("channels", 0, "reporting_multiplier"), "1"),
        (("channels", 0, "reporting_multiplier"), float("nan")),
        (("channels", 0, "reporting_multiplier"), float("inf")),
    ):
        invalid = deepcopy(message)
        target = invalid["configuration"]
        for key in path[:-1]:
            target = target[key]  # type: ignore[index]
        target[path[-1]] = value  # type: ignore[index]
        with pytest.raises(vol.Invalid):
            schema(invalid)
    aggregate = {
        "aggregate_id": "mains", "name": "Mains", "role": "branch",
        "sources": [{"kind": "channel", "channel": 1}], "measurement_method": "direct",
        "energy_mode": "none", "origin": "advanced", "outputs": {"watts": True, "amps": False, "kwh": False},
    }
    for field, values in (
        ("channels", [message["configuration"]["channels"][0]] * 43),
        ("aggregates", [aggregate] * 33),
        (
            "meter",
            {
                **message["configuration"]["meter"],
                "voltage_references": [
                    message["configuration"]["meter"]["voltage_references"][0]
                ]
                * 15,
            },
        ),
    ):
        invalid = deepcopy(message)
        invalid["configuration"][field] = values
        with pytest.raises(vol.Invalid):
            schema(invalid)
    too_large = deepcopy(message)
    too_large["configuration"]["channels"][0]["name"] = "x" * (64 * 1024)
    with pytest.raises(vol.Invalid):
        schema(too_large)


def test_preview_meter_configuration_checks_size_then_admin_before_nested_schema() -> None:
    """The raw preview payload stays bounded before validating nested browser data."""

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        command = f"{DOMAIN}/preview_meter_configuration"
        handler, schema = hass.data["websocket_api"][command]

        oversized = _message(command)
        oversized["configuration"] = {
            "channels": [{"untrusted": "x" * 440}] * 1000,
        }
        validated = schema(oversized)
        assert len(json.dumps(validated, separators=(",", ":")).encode()) > 64 * 1024
        with pytest.raises(vol.Invalid, match="payload is too large"):
            handler(hass, FakeConnection(), validated)

        malformed = _message(command)
        malformed["configuration"] = {"untrusted": True}
        with pytest.raises(Unauthorized):
            handler(hass, FakeConnection(admin=False), schema(malformed))

    asyncio.run(run())


@pytest.mark.parametrize("failure", (None, "source_owned", "generated"))
@pytest.mark.parametrize("operation", ("preview_meter_configuration", "preview_total_graph"))
def test_controller_routes_full_meter_configuration_without_browser_changes(failure: str | None, operation: str) -> None:
    """The browser supplies a schema-validated request, never a change record."""
    from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
        ApiFailure,
    )

    async def run() -> None:
        controller = EntryWebsocketController(
            ProvisioningCoordinator(FakeHass()), SessionManager(), HelperStore(FakeHass())
        )
        received: list[object] = []

        class Workflow:
            async def async_get_meter_configuration(self, device_id: str) -> dict[str, str]:
                return {"device_id": device_id}

            async def async_preview_meter_configuration(
                self, device_id: str, plan_id: str, source_sha256: str, request: object
            ) -> str:
                received.append((device_id, plan_id, source_sha256, request))
                if failure == "source_owned":
                    from custom_components.circuitsetup_energy_meter_helper.meter_config_mutator import (
                        SourceOwnedTotalEditError,
                    )
                    raise SourceOwnedTotalEditError("private-source-canary")
                if failure == "generated":
                    from custom_components.circuitsetup_energy_meter_helper.meter_config_mutator import (
                        GeneratedTotalSensorIdConflictError,
                    )
                    raise GeneratedTotalSensorIdConflictError("private-generated-id-canary")
                return "previewed"

            async_preview_total_graph = async_preview_meter_configuration

        controller.workflow = Workflow()  # type: ignore[assignment]
        request = {
            "meter": {
                "friendly_name": "Garage Meter",
                "electrical_system": "split_phase_120_240",
                "line_frequency_hz": 60,
                "update_interval_s": 5,
                "voltage_layout": "standard",
                "voltage_references": [
                    {
                        "reference_id": "main", "label": "Main", "phase_label": "A",
                        "nominal_voltage_v": 120.0, "transformer_model_id": "default",
                        "gain_voltage": 7305, "group_keys": ["main_1", "main_2"],
                    }
                ],
            },
            "channels": [
                {"channel": 1, "enabled": True, "name": "Mains", "model_id": "custom",
                 "reporting_multiplier": 1.0, "role": "branch", "voltage_reference_id": "main",
                 "custom_gain_ct": 27518, "custom_label": "Mains CT", "burden_output_acknowledged": False}
            ],
            "aggregates": [], "power_quality": [True], "status_fields": [False],
            "default_totals": {"overall": {"watts": True, "amps": True, "kwh": True}, "boards": []},
            "automatic_totals": [],
        }
        assert await controller.async_call(
            f"{DOMAIN}/get_meter_configuration", {"device_id": "meter"}, "user"
        ) == {"device_id": "meter"}
        preview = controller.async_call(
            f"{DOMAIN}/{operation}",
            {"device_id": "meter", "plan_id": "plan", "source_sha256": "a" * 64,
             "configuration": request},
            "admin",
        )
        if failure == "source_owned":
            with pytest.raises(ApiFailure) as raised:
                await preview
            assert raised.value.code == "source_owned_totals"
            assert "Device Builder" in raised.value.safe_message
            assert "private-source-canary" not in raised.value.safe_message
        elif failure == "generated":
            with pytest.raises(ApiFailure) as raised:
                await preview
            assert raised.value.code == "generated_total_id_conflict"
            assert "Rename" in raised.value.safe_message
            assert "Device Builder" not in raised.value.safe_message
            assert "private-generated-id-canary" not in raised.value.safe_message
        else:
            assert await preview == "previewed"
        assert received and received[0][:3] == ("meter", "plan", "a" * 64)
        assert type(received[0][3]).__name__ == "MeterConfigurationRequest"

    asyncio.run(run())


@pytest.mark.parametrize("operation", ("preview_meter_configuration", "preview_total_graph"))
def test_controller_maps_preview_assertions_to_meter_configuration_invalid(operation: str) -> None:
    """Preview handlers should convert assertion failures into configuration invalid errors."""
    from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
        ApiFailure,
    )

    async def run() -> None:
        controller = EntryWebsocketController(
            ProvisioningCoordinator(FakeHass()), SessionManager(), HelperStore(FakeHass())
        )
        received: list[object] = []

        class Workflow:
            async def async_get_meter_configuration(self, device_id: str) -> dict[str, str]:
                return {"device_id": device_id}

            async def async_preview_meter_configuration(
                self, device_id: str, plan_id: str, source_sha256: str, request: object
            ) -> str:
                received.append((device_id, plan_id, source_sha256, request))
                raise AssertionError("private-canary")

            async_preview_total_graph = async_preview_meter_configuration

        controller.workflow = Workflow()  # type: ignore[assignment]
        request = {
            "meter": {
                "friendly_name": "Garage Meter",
                "electrical_system": "split_phase_120_240",
                "line_frequency_hz": 60,
                "update_interval_s": 5,
                "voltage_layout": "standard",
                "voltage_references": [
                    {
                        "reference_id": "main", "label": "Main", "phase_label": "A",
                        "nominal_voltage_v": 120.0, "transformer_model_id": "default",
                        "gain_voltage": 7305, "group_keys": ["main_1", "main_2"],
                    }
                ],
            },
            "channels": [
                {"channel": 1, "enabled": True, "name": "Mains", "model_id": "custom",
                 "reporting_multiplier": 1.0, "role": "branch", "voltage_reference_id": "main",
                 "custom_gain_ct": 27518, "custom_label": "Mains CT", "burden_output_acknowledged": False}
            ],
            "aggregates": [], "power_quality": [True], "status_fields": [False],
            "default_totals": {"overall": {"watts": True, "amps": True, "kwh": True}, "boards": []},
            "automatic_totals": [],
        }
        assert await controller.async_call(
            f"{DOMAIN}/get_meter_configuration", {"device_id": "meter"}, "admin"
        ) == {"device_id": "meter"}
        with pytest.raises(ApiFailure) as failure:
            await controller.async_call(
                f"{DOMAIN}/{operation}",
                {"device_id": "meter", "plan_id": "plan", "source_sha256": "a" * 64,
                 "configuration": request},
                "admin",
            )
        assert failure.value.code == "meter_configuration_invalid"
        assert failure.value.safe_message == "The meter configuration is invalid"
        assert received and received[0][:3] == ("meter", "plan", "a" * 64)
        assert type(received[0][3]).__name__ == "MeterConfigurationRequest"

    asyncio.run(run())


def test_start_session_persists_standard_or_full_calibration_plan(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        standard = await workflow.async_start_session("meter", "standard")
        assert standard.calibration_plan == "standard"
        assert standard.offset_disposition == "skipped"
        await workflow.async_cancel_session(standard.session_id)
        full = await workflow.async_start_session("meter", "full")
        assert full.calibration_plan == "full"
        assert full.offset_disposition == "not_started"
        with pytest.raises(WorkflowHandleError, match="calibration plan"):
            await workflow.async_start_session("other", "invalid")  # type: ignore[arg-type]
        await workflow.async_close()

    asyncio.run(run())


def test_get_meter_configuration_serializes_only_public_semantic_provenance() -> None:
    """Semantic provenance is a bounded literal without stored configuration data."""
    payload = sanitize_payload(
        {
            "capabilities": MeterConfigurationCapabilities(
                True, True, True, True, True, True, "helper_managed", ()
            )
        }
    )

    assert payload == {
        "capabilities": {
            "configuration_authoritative": True,
            "native_totals_readable": True,
            "native_totals_writable": True,
            "managed_automatic_totals": True,
            "managed_advanced_totals": True,
            "multi_reference": True,
            "semantic_source": "helper_managed",
            "reason_codes": [],
        }
    }
    assert payload["capabilities"]["semantic_source"] in {
        "helper_managed",
        "legacy_inferred",
    }
    assert "stored" not in repr(payload).casefold()


def test_new_session_waits_for_same_meter_cancellation_cleanup(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Returning to an existing meter must not race its prior session cleanup."""

    async def run() -> None:
        workflow, _binding, _sessions = await _native_only_workflow(monkeypatch)
        first = await workflow.async_start_session("meter")
        cleanup_started = asyncio.Event()
        cleanup_release = asyncio.Event()
        original_finalize = workflow._async_finalize_revoked

        async def delayed_finalize(
            handle: Any, active_task: Any, *, cancel_preparation: bool = False
        ) -> None:
            cleanup_started.set()
            await cleanup_release.wait()
            await original_finalize(
                handle, active_task, cancel_preparation=cancel_preparation
            )

        workflow._async_finalize_revoked = delayed_finalize  # type: ignore[method-assign]
        cancelling = asyncio.create_task(
            workflow.async_cancel_session(first.session_id)
        )
        try:
            await asyncio.wait_for(cleanup_started.wait(), timeout=1.0)
            starting = asyncio.create_task(workflow.async_start_session("meter"))
            await asyncio.sleep(0)
            await asyncio.sleep(0)
            assert not starting.done()
        finally:
            cleanup_release.set()
            await cancelling
        second = await starting

        assert second.session_id != first.session_id
        await workflow.async_cancel_session(second.session_id)
        await workflow.async_close()

    asyncio.run(run())


@pytest.mark.parametrize("cancel_count", (1, 3))
def test_cancel_revokes_session_before_waiting_calibration_can_mutate(
    monkeypatch: pytest.MonkeyPatch,
    cancel_count: int,
) -> None:
    """A task paused before its mutation claim cannot resume after cancellation."""

    async def run() -> None:
        topology = topology_from_native("circuitsetup.6c-energy-meter")
        content = (
            "esphome:\n  project:\n    name: circuitsetup.6c-energy-meter\n"
            "substitutions:\n"
            + "".join(
                f"  ct{channel}_name: CT {channel}\n"
                f"  current_cal_ct{channel}: '27518'\n"
                for channel in range(1, 7)
            )
        )
        digest = sha256(content.encode()).hexdigest()

        class Builder:
            async def async_list_devices(self) -> dict[str, Any]:
                return {
                    "configured": [{"name": "meter", "configuration": "meter.yaml"}]
                }

            async def async_get_config(
                self, configuration: str
            ) -> ESPHomeConfigSnapshot:
                return ESPHomeConfigSnapshot(configuration, content, digest)

            async def async_close(self) -> None:
                return None

        class Api:
            entities: tuple[Any, ...] = ()
            connection_generation = 1

            async def async_connect(self) -> None:
                return None

        device_info = SimpleNamespace(project_name=topology.project_name)
        entry = SimpleNamespace(
            domain="esphome",
            entry_id="meter",
            title="Meter",
            unique_id="aa:bb:cc:dd:ee:ff",
            data={"device_name": "meter"},
            runtime_data=SimpleNamespace(device_info=device_info),
        )
        hass = FakeHass((entry,))
        provisioning = ProvisioningCoordinator(hass)
        await provisioning.async_rescan()
        fake_binding = SimpleNamespace(
            topology=topology,
            connection_generation=1,
            groups=(),
            channels=(),
        )
        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.workflow.EntityCatalog",
            lambda *args: SimpleNamespace(),
        )
        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.workflow.bind_meter",
            lambda *args, **kwargs: fake_binding,
        )

        async def preflight(*args: Any) -> PreflightResult:
            return PreflightResult(())

        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.workflow.async_preflight",
            preflight,
        )
        workflow = EntryWorkflow(
            hass,
            provisioning,
            SessionManager(),
            HelperStore(hass),
            "meter",
            Api(),  # type: ignore[arg-type]
            Builder(),  # type: ignore[arg-type]
        )
        session = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(session.session_id, True)
        entered = asyncio.Event()
        release = asyncio.Event()
        cleanup_started = asyncio.Event()
        cleanup_release = asyncio.Event()

        async def inventory(handle: Any) -> Any:
            del handle
            entered.set()
            try:
                await release.wait()
            except asyncio.CancelledError:
                cleanup_started.set()
                await cleanup_release.wait()
                raise
            return SimpleNamespace(
                channels=(SimpleNamespace(reporting_multiplier=1.0),)
            )

        mutated: list[dict[str, str]] = []

        class Calibration:
            async def async_calibrate_currents(self, *args: Any, **kwargs: Any) -> Any:
                del args
                mutated.append(dict(kwargs["substitutions"]))
                return SimpleNamespace(state="done", gain_evidence=None)

        workflow._inventory_for_handle = inventory  # type: ignore[method-assign]
        workflow._calibration = Calibration()  # type: ignore[assignment]
        task = asyncio.create_task(
            workflow.async_calibrate_current(
                session.session_id,
                ({"channel": 1, "reference": 5.0, "reporting_multiplier": 1.0},),
                False,
            )
        )
        await entered.wait()
        handle = workflow._sessions[session.session_id]
        cancelling = asyncio.create_task(
            workflow.async_cancel_session(session.session_id)
        )
        await cleanup_started.wait()
        for _ in range(cancel_count):
            cancelling.cancel()
            await asyncio.sleep(0)
        assert handle.substitutions
        assert not cancelling.done()
        cleanup_release.set()
        with pytest.raises(asyncio.CancelledError):
            await cancelling
        with pytest.raises(asyncio.CancelledError):
            await task
        assert handle.state == "cancelled"
        assert handle.substitutions == {}
        assert mutated == []
        await workflow.async_close()

    from custom_components.circuitsetup_energy_meter_helper.topology import (
        topology_from_native,
    )

    asyncio.run(run())


def test_cancel_session_reports_attached_reference_cleanup_failure_after_scrub() -> (
    None
):
    """Expected task cancellation cannot hide zero-reference cleanup failures."""

    async def run() -> None:
        hass = FakeHass()
        workflow = EntryWorkflow(
            hass,
            ProvisioningCoordinator(hass),
            SessionManager(),
            HelperStore(hass),
            None,
            None,
            None,
        )
        active_started = asyncio.Event()

        async def active_operation() -> None:
            active_started.set()
            try:
                await asyncio.Future()
            except asyncio.CancelledError as error:
                error.cleanup_errors = (  # type: ignore[attr-defined]
                    RuntimeError("reference zero failed"),
                )
                raise

        active_task = asyncio.create_task(active_operation())
        await active_started.wait()

        class Handle:
            def __init__(self, task: asyncio.Task[None]) -> None:
                self.session_id = "session"
                self.mac = "aabbccddeeff"
                self.revoked = False
                self.revision = 0
                self.state = "ready"
                self.active_task: asyncio.Task[None] | None = task
                self.expires_at = float("inf")
                self.substitutions = {"secret": "value"}
                self.offset_preparation_id = None
                self.offset_finalization_id = None

            def status(self) -> Any:
                return SimpleNamespace(state=self.state)

            def scrub(self) -> None:
                self.substitutions.clear()

        handle = Handle(active_task)
        workflow._sessions[handle.session_id] = handle  # type: ignore[assignment]

        with pytest.raises(
            BaseExceptionGroup, match="calibration session cleanup failed"
        ) as caught:
            await workflow.async_cancel_session(handle.session_id)

        assert any(
            isinstance(error, RuntimeError) and str(error) == "reference zero failed"
            for error in caught.value.exceptions
        )
        assert handle.substitutions == {}
        assert workflow._sessions == {}
        assert workflow._session_cleanup_tasks == {}
        assert workflow._cleaning_macs == {}
        assert active_task.cancelled()
        await workflow.async_close()

    asyncio.run(run())


def test_interrupted_gain_recovery_error_is_actionable_and_redacted() -> None:
    from custom_components.circuitsetup_energy_meter_helper.calibration_engine import (
        InterruptedGainRecoveryError,
    )
    from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
        _send_safe_error,
    )

    connection = FakeConnection()
    _send_safe_error(connection, 7, InterruptedGainRecoveryError("private"))
    assert connection.errors[0][1] == "interrupted_gain_recovery"
    assert "private" not in connection.errors[0][2]


@pytest.mark.parametrize("command", ALL_COMMANDS)
def test_every_panel_command_uses_native_admin_refusal(command: str) -> None:
    """A non-admin caller cannot access admin-only data or start work."""

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        handler, schema = hass.data["websocket_api"][command]
        msg = _message(command)

        with pytest.raises(Unauthorized):
            handler(hass, FakeConnection(admin=False), schema(msg) if schema else msg)
        assert not hass.tasks

    asyncio.run(run())


def test_success_error_snapshot_and_event_are_recursively_redacted() -> None:
    """Nested provider secrets and arbitrary exception text never cross the socket."""

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        controller.set_diagnostics_provider(
            lambda: {
                "safe": "ok",
                "nested": {
                    "token": "browser-token",
                    "items": [{"name": "meter", "api_encryption_key": "native-key"}],
                },
                "changes": {"key": "current_cal_ct42"},
                "text": "password: wifi-secret",
            }
        )
        connection = FakeConnection()
        await _invoke(hass, connection, _message(f"{DOMAIN}/get_diagnostics_summary"))
        assert connection.results == [
            (
                1,
                {
                    "changes": {},
                    "nested": {"items": [{"name": "meter"}]},
                    "safe": "ok",
                    "text": "<redacted>",
                },
            )
        ]

        controller.set_diagnostics_provider(
            lambda: (_ for _ in ()).throw(RuntimeError("token=do-not-leak"))
        )
        await _invoke(
            hass,
            connection,
            _message(f"{DOMAIN}/get_diagnostics_summary", 2),
        )
        assert connection.errors[-1] == (
            2,
            "operation_failed",
            "The request could not be completed",
        )
        assert "do-not-leak" not in repr((connection.results, connection.errors))

        subscribe = _message(f"{DOMAIN}/subscribe_setup", 3)
        await _invoke(hass, connection, subscribe)
        assert connection.results[-1] == (3, None)
        assert connection.events[-1][1]["state"] == "no_device"
        controller.provisioning._publish()
        assert len([item for item in connection.events if item[0] == 3]) == 2
        connection.subscriptions[3]()
        controller.provisioning._publish()
        assert len([item for item in connection.events if item[0] == 3]) == 2

    asyncio.run(run())


def test_cancelled_compile_reconciles_interruption_then_reraises(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        created: list[str] = []
        deleted: list[str] = []
        monkeypatch.setattr(
            repairs.issue_registry,
            "async_create_issue",
            lambda _h, _d, issue_id, **_kwargs: created.append(issue_id),
        )
        monkeypatch.setattr(
            repairs.issue_registry,
            "async_delete_issue",
            lambda _h, _d, issue_id: deleted.append(issue_id),
        )

        async def cancelled(*_args: Any) -> Any:
            raise asyncio.CancelledError

        controller.async_call = cancelled  # type: ignore[method-assign]
        connection = FakeConnection()

        with pytest.raises(asyncio.CancelledError):
            await _invoke(
                hass,
                connection,
                _message(f"{DOMAIN}/compile_ct_config"),
            )

        assert created == ["compile_install_interrupted_helper"]
        assert deleted == []
        assert tuple(controller.diagnostics.errors)[-1] == "cancelled"

    asyncio.run(run())


def test_setup_uses_the_home_assistant_diagnostics_snapshot_for_the_panel() -> None:
    """The Task 19 command and HA diagnostics share one allowlisted provider."""

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        connection = FakeConnection()

        await _invoke(hass, connection, _message(f"{DOMAIN}/get_diagnostics_summary"))

        assert connection.results[-1] == (
            1,
            {
                "integration_version": "0.3.10",
                "home_assistant_version": HA_VERSION,
                "config_entry_version": 1,
                "setup_state": "no_device",
                "meter_count": 0,
                "meters": [],
                "topology": None,
                "entity_role_counts": {},
                "ct_models": [],
                "ct_presets": [],
                "last_transaction": None,
                "last_session": None,
                "error_codes": [],
            },
        )

    asyncio.run(run())


def test_transaction_confirmation_rejects_hash_device_and_replay_before_mutation() -> (
    None
):
    """Checked transaction ownership prevents forged, stale, and replayed writes."""

    class Transactions:
        def __init__(self) -> None:
            self.calls = 0
            self.used = False

        def assert_confirmation(
            self, transaction_id: str, device_id: str, source_sha256: str
        ) -> None:
            if self.used or (transaction_id, device_id, source_sha256) != (
                "transaction",
                "meter",
                "a" * 64,
            ):
                raise KeyError("private payload must not escape")

        async def async_confirm_write(
            self, transaction_id: str, user_id: str
        ) -> dict[str, str]:
            del transaction_id, user_id
            self.calls += 1
            self.used = True
            return {"state": "validated", "source_sha256": "a" * 64}

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        transactions = Transactions()
        controller.transactions = transactions
        connection = FakeConnection()

        await _invoke(hass, connection, _message(f"{DOMAIN}/apply_ct_config"))
        assert transactions.calls == 1
        assert connection.results[-1][1]["state"] == "validated"

        await _invoke(hass, connection, _message(f"{DOMAIN}/apply_ct_config", 2))
        assert transactions.calls == 1
        assert connection.errors[-1][:2] == (2, "stale_confirmation")

        forged = _message(f"{DOMAIN}/apply_ct_config", 3)
        forged["device_id"] = "other"
        await _invoke(hass, connection, forged)
        assert transactions.calls == 1
        assert connection.errors[-1][:2] == (3, "stale_confirmation")

    asyncio.run(run())



def test_abandon_routes_to_the_exact_confirmed_preview() -> None:
    """Review cancellation uses the same bound transaction identity as writes."""

    class Transactions:
        def __init__(self) -> None:
            self.confirmed: tuple[str, str, str] | None = None
            self.abandoned: str | None = None

        def assert_confirmation(
            self, transaction_id: str, device_id: str, source_sha256: str
        ) -> None:
            self.confirmed = (transaction_id, device_id, source_sha256)

        async def async_abandon(self, transaction_id: str) -> dict[str, object]:
            self.abandoned = transaction_id
            return {
                "transaction_id": transaction_id,
                "state": "failed",
                "source_sha256": "a" * 64,
                "evidence": ["cancelled"],
            }

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        transactions = Transactions()
        controller.transactions = transactions
        connection = FakeConnection()

        await _invoke(hass, connection, _message(f"{DOMAIN}/abandon_ct_config"))

        assert transactions.confirmed == ("transaction", "meter", "a" * 64)
        assert transactions.abandoned == "transaction"
        assert connection.results[-1][1]["evidence"] == ["cancelled"]

    asyncio.run(run())


def test_real_transaction_owner_binds_confirmation_to_mac_and_source_hash() -> None:
    """The real manager, not a browser DTO, owns transaction confirmation identity."""

    async def run() -> None:
        sessions = __import__(
            "custom_components.circuitsetup_energy_meter_helper.session_manager",
            fromlist=["SessionManager"],
        ).SessionManager()

        async def no_selections(_mac: str) -> tuple[StoredCTSelection, ...]:
            return ()

        manager = ConfigTransactionManager(
            SimpleNamespace(),
            SimpleNamespace(),
            SimpleNamespace(async_get_ct_selections=no_selections),
            sessions,
        )
        content = "substitutions:\n  ct1_name: Main\n"
        digest = sha256(content.encode()).hexdigest()
        topology = MeterTopology.from_addon_count(
            0,
            connection_type="wifi",
            voltage_layout="standard",
            project_name="circuitsetup.6c-energy-meter",
            evidence=(
                TopologyEvidence(
                    TopologyEvidenceSource.CONFIG_PROJECT, 0, "base project"
                ),
            ),
        )
        status = await manager.async_preview(
            "aabbccddeeff",
            topology,
            ConfigMutationPlan(
                "meter.yaml",
                digest,
                (SubstitutionChange("ct1_name", "Main", "Kitchen"),),
                "-  ct1_name: Main\n+  ct1_name: Kitchen",
                "substitutions:\n  ct1_name: Kitchen\n",
            ),
            ESPHomeConfigSnapshot("meter.yaml", content, digest),
        )

        manager.assert_confirmation(status.transaction_id, "aabbccddeeff", digest)
        with pytest.raises(KeyError):
            manager.assert_confirmation(status.transaction_id, "112233445566", digest)
        with pytest.raises(KeyError):
            manager.assert_confirmation(status.transaction_id, "aabbccddeeff", "b" * 64)
        await sessions.async_unload()

    asyncio.run(run())


def test_every_topology_and_calibration_route_delegates_and_session_events_unsubscribe() -> (
    None
):
    """Every named route reaches the existing workflow owner with validated handles."""

    class Workflow:
        def __init__(self) -> None:
            self.calls: list[tuple[str, tuple[Any, ...]]] = []
            self.callback: Any = None

        def __getattr__(self, name: str) -> Any:
            if not name.startswith("async_"):
                raise AttributeError(name)

            async def call(*args: Any) -> dict[str, str]:
                self.calls.append((name, args))
                return {"operation": name}

            return call

        def subscribe_session(self, session_id: str, callback: Any) -> Any:
            self.calls.append(("subscribe_session", (session_id,)))
            self.callback = callback
            callback({"state": "new"})

            def unsubscribe() -> None:
                self.callback = None

            return unsubscribe

    commands = (
        "get_topology",
        "get_ct_inventory",
        "get_active_work",
        "get_session",
        "adopt_device",
        "preview_ct_config",
        "start_session",
        "reconnect_session",
        "acknowledge_safety",
        "check_stability",
        "check_offset_readiness",
        "calibrate_offset",
        "skip_offset_calibration",
        "complete_calibration_without_changes",
        "calibrate_voltage",
        "calibrate_current",
        "restart_and_verify",
        "cancel_session",
        "close_session",
    )

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        workflow = Workflow()
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        controller.workflow = workflow
        connection = FakeConnection()

        for msg_id, operation in enumerate(commands, 1):
            await _invoke(hass, connection, _message(f"{DOMAIN}/{operation}", msg_id))
            assert connection.results[-1][1]["operation"] == f"async_{operation}"

        reconnect_command = f"{DOMAIN}/reconnect_session"
        _handler, reconnect_schema = hass.data["websocket_api"][reconnect_command]
        targeted = reconnect_schema(
            _message(reconnect_command, len(commands) + 2)
            | {"board_index": 1, "stage": 2}
        )
        await _invoke(hass, connection, targeted)
        assert workflow.calls[-1] == ("async_reconnect_session", ("session", 1, 2))
        for partial in ({"board_index": 1}, {"stage": 2}):
            with pytest.raises(vol.Invalid):
                reconnect_schema(_message(reconnect_command) | partial)

        await _invoke(
            hass,
            connection,
            _message(f"{DOMAIN}/subscribe_session", len(commands) + 1),
        )
        session_events = [
            event
            for event_id, event in connection.events
            if event_id == len(commands) + 1
        ]
        assert session_events == [
            {"operation": "async_get_session"},
            {"state": "new"},
        ]
        workflow.callback({"state": "live", "raw_logs": ["password=x"]})
        assert connection.events[-1][1] == {"state": "live"}
        connection.subscriptions[len(commands) + 1]()
        assert workflow.callback is None

    asyncio.run(run())


def test_complete_without_changes_is_an_admin_session_only_mutation() -> None:
    async def run() -> None:
        command = f"{DOMAIN}/complete_calibration_without_changes"
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))

        assert command in MUTATION_COMMANDS
        handler, schema = hass.data["websocket_api"][command]
        assert schema is not None
        assert schema(_message(command))["session_id"] == "session"
        with pytest.raises(vol.Invalid):
            schema(_message(command) | {"unexpected": True})
        with pytest.raises(Unauthorized):
            handler(hass, FakeConnection(admin=False), schema(_message(command)))

    asyncio.run(run())


def test_verified_session_cannot_be_reopened_through_public_routes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        workflow, _binding, sessions = await _native_only_workflow(monkeypatch)
        session = await workflow.async_start_session("meter")
        await workflow.async_acknowledge_safety(session.session_id, True)
        terminal = await workflow.async_complete_calibration_without_changes(
            session.session_id
        )
        events: list[Any] = []
        workflow.subscribe_session(session.session_id, events.append)

        hass = FakeHass()
        entry = FakeEntry(data={})
        await async_setup_entry(hass, entry)
        controller = hass.data[DOMAIN][entry.entry_id]["websocket_controller"]
        setup_workflow = controller.workflow
        controller.workflow = workflow
        connection = FakeConnection()

        acknowledge = _message(f"{DOMAIN}/acknowledge_safety")
        acknowledge["session_id"] = session.session_id
        await _invoke(hass, connection, acknowledge)

        skip = _message(f"{DOMAIN}/skip_offset_calibration", 2)
        skip["session_id"] = session.session_id
        await _invoke(hass, connection, skip)

        complete = _message(f"{DOMAIN}/complete_calibration_without_changes", 3)
        complete["session_id"] = session.session_id
        await _invoke(hass, connection, complete)

        assert connection.errors == [
            (1, "stale_handle", "The selected device changed or is no longer available"),
            (2, "stale_handle", "The selected device changed or is no longer available"),
        ]
        assert connection.results[-1] == (3, sanitize_payload(terminal))
        assert events == []
        assert (
            await workflow.async_get_session(session.session_id)
        ).state == "verified"

        controller.workflow = setup_workflow
        await async_unload_entry(hass, entry)
        await workflow.async_close()
        await sessions.async_unload()

    asyncio.run(run())


def test_stock_offset_routes_preserve_confirmations_and_private_boundary() -> None:
    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        calls = []

        class Workflow:
            def __getattr__(self, name: str) -> Any:
                async def call(*args: Any, **kwargs: Any) -> Any:
                    calls.append((name, args, kwargs))
                    return {"operation": name, "action_ready": False, "raw_logs": "private"}
                return call

        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        controller.workflow = Workflow()
        connection = FakeConnection()
        for operation in (
            "get_offset_preparation", "get_offset_finalization", "preview_offset_preparation",
            "resume_offset_calibration", "preview_offset_finalization", "restart_and_verify_gains",
            "reconcile_offset_finalization", "begin_offset_cycle",
        ):
            command = f"{DOMAIN}/{operation}"
            assert command in ALL_COMMANDS
            handler, schema = hass.data["websocket_api"][command]
            valid = _message(command)
            for key in ("allow_unverified", "offset_preparation", "offset_finalization", "reconcile_stale_metadata", "purpose", "verified_calibration"):
                with pytest.raises(vol.Invalid):
                    schema(valid | {key: True})
            with pytest.raises(vol.Invalid):
                schema(valid | {"session_id": "not-server-issued"})
            for key in ("backup_acknowledged", "preparation_acknowledged"):
                if key in valid:
                    for value in (False, 1, "yes"):
                        with pytest.raises(vol.Invalid):
                            schema(valid | {key: value})
            if command in MUTATION_COMMANDS:
                with pytest.raises(Unauthorized):
                    handler(hass, FakeConnection(admin=False), schema(valid))
            await _invoke(hass, connection, valid)
            assert connection.results[-1][1] == {"operation": f"async_{operation}", "action_ready": False}
            assert calls[-1][0] == f"async_{operation}"
            assert calls[-1][1][0] == "3" * 32
        assert calls[2][2] == {"backup_acknowledged": True}
        assert calls[3][1] == ("3" * 32, "4" * 32, 0, 1)
        assert calls[3][2] == {"preparation_acknowledged": True}
        assert calls[4][2] == {"verification_id": None, "changes": (), "package_options": None}
        assert calls[-1][2] == {"backup_acknowledged": True}
    asyncio.run(run())


def test_stock_preparation_transaction_purpose_survives_terminal_cleanup(tmp_path: Path) -> None:
    from tests.test_stock_offset_preparation import preparation

    async def run() -> None:
        sessions, _recovery, _builder, manager, preview, _prepared = await preparation(tmp_path)
        try:
            assert preview.purpose == "offset_preparation"
            owned = manager._transaction(preview.transaction_id)
            abandoned = await manager.async_abandon(preview.transaction_id)
            assert abandoned.purpose == "offset_preparation"
            assert owned.purpose == "offset_preparation"
            assert owned.prior_content is None
        finally:
            await sessions.async_unload()
    asyncio.run(run())


def test_offset_websocket_schemas_bound_board_stage_and_retry_confirmation() -> None:
    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))

        readiness = hass.data["websocket_api"][f"{DOMAIN}/check_offset_readiness"][1]
        calibrate = hass.data["websocket_api"][f"{DOMAIN}/calibrate_offset"][1]
        assert readiness is not None and calibrate is not None
        valid = _message(f"{DOMAIN}/calibrate_offset") | {
            "preparation_acknowledged": True
        }
        assert calibrate(valid)["confirm_retry"] is False

        missing = _message(f"{DOMAIN}/calibrate_offset")
        missing.pop("preparation_acknowledged")
        with pytest.raises(vol.Invalid):
            calibrate(missing)
        for invalid in (False, 0, 1, "yes"):
            with pytest.raises(vol.Invalid):
                calibrate(valid | {"preparation_acknowledged": invalid})

        for validator, command in (
            (readiness, "check_offset_readiness"),
            (calibrate, "calibrate_offset"),
        ):
            for key, value in (
                ("board_index", -1),
                ("board_index", 7),
                ("board_index", False),
                ("board_index", 0.0),
                ("stage", 0),
                ("stage", 3),
                ("stage", True),
                ("stage", 1.0),
            ):
                message = _message(f"{DOMAIN}/{command}")
                if command == "calibrate_offset":
                    message["preparation_acknowledged"] = True
                message[key] = value
                with pytest.raises(vol.Invalid):
                    validator(message)

        message = valid
        message["confirm_retry"] = "yes"
        with pytest.raises(vol.Invalid):
            calibrate(message)

    asyncio.run(run())


def test_every_command_boundary_redacts_success_event_and_error_payloads() -> None:
    """Every registered command shares the recursive redaction and stable-error gate."""

    unsafe = {
        "safe": "visible",
        "token": "browser-token",
        "nested": [
            {"api_encryption_key": "native-key"},
            {"blob": "esphome:\n  wifi:\n    password: wifi-secret"},
        ],
        "proposed_content": "wifi-secret",
        "raw_logs": ["password=wifi-secret"],
    }

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]

        async def call(*args: Any) -> Any:
            del args
            return unsafe

        async def snapshot(*args: Any) -> Any:
            del args
            return unsafe

        def subscribe(*args: Any) -> Any:
            callback = args[-1]
            callback(unsafe)
            return lambda: None

        controller.async_call = call  # type: ignore[method-assign]
        controller.async_snapshot = snapshot  # type: ignore[method-assign]
        controller.subscribe = subscribe  # type: ignore[method-assign]
        connection = FakeConnection()
        for msg_id, command in enumerate(ALL_COMMANDS, 1):
            await _invoke(hass, connection, _message(command, msg_id))
        _assert_browser_safe((connection.results, connection.events))

        async def fail(*args: Any) -> Any:
            del args
            raise RuntimeError("password=wifi-secret token=browser-token")

        controller.async_call = fail  # type: ignore[method-assign]
        controller.async_snapshot = fail  # type: ignore[method-assign]
        for msg_id, command in enumerate(ALL_COMMANDS, len(ALL_COMMANDS) + 1):
            await _invoke(hass, connection, _message(command, msg_id))
        _assert_browser_safe(connection.errors)
        assert {code for _, code, _ in connection.errors} == {"operation_failed"}

    asyncio.run(run())


def test_unsafe_initial_subscription_snapshot_removes_provider_callback() -> None:
    """A rejected initial payload cannot leave a hidden live subscription behind."""

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        active = True

        async def snapshot(*args: Any) -> Any:
            del args
            return {"items": ["x" * 1000] * 100}

        def subscribe(*args: Any) -> Any:
            del args

            def unsubscribe() -> None:
                nonlocal active
                active = False

            return unsubscribe

        controller.async_snapshot = snapshot  # type: ignore[method-assign]
        controller.subscribe = subscribe  # type: ignore[method-assign]
        connection = FakeConnection()
        await _invoke(hass, connection, _message(f"{DOMAIN}/subscribe_setup"))

        assert not active
        assert connection.results == []
        assert connection.errors == [(1, "invalid_request", "The request is invalid")]
        assert connection.subscriptions == {}

    asyncio.run(run())


def test_subscription_preserves_setup_race_fifo_and_blocks_late_callback() -> None:
    """Events emitted during snapshot setup remain ordered and stop after unsubscribe."""

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        snapshot_gate = asyncio.Event()
        callback: Any = None

        async def snapshot(*args: Any) -> Any:
            del args
            await snapshot_gate.wait()
            return {"seq": 0}

        def subscribe(*args: Any) -> Any:
            nonlocal callback
            callback = args[-1]
            return lambda: None

        controller.async_snapshot = snapshot  # type: ignore[method-assign]
        controller.subscribe = subscribe  # type: ignore[method-assign]
        connection = FakeConnection()
        task = asyncio.create_task(
            _invoke(hass, connection, _message(f"{DOMAIN}/subscribe_setup"))
        )
        while callback is None:
            await asyncio.sleep(0)
        callback({"seq": 1})
        callback({"seq": 2})
        snapshot_gate.set()
        await task

        assert [event for _, event in connection.events] == [
            {"seq": 0},
            {"seq": 1},
            {"seq": 2},
        ]
        connection.subscriptions[1]()
        callback({"seq": 3})
        assert connection.events[-1][1] == {"seq": 2}

    asyncio.run(run())


def test_failed_snapshot_disables_callback_and_retains_throwing_unsubscribe() -> None:
    """Snapshot failure deactivates first and leaves teardown retry ownership."""

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        callback: Any = None
        unsubscribe_calls = 0

        async def snapshot(*args: Any) -> Any:
            del args
            raise RuntimeError("snapshot failed")

        def subscribe(*args: Any) -> Any:
            nonlocal callback
            callback = args[-1]

            def unsubscribe() -> None:
                nonlocal unsubscribe_calls
                unsubscribe_calls += 1
                raise RuntimeError("transport cleanup failed")

            return unsubscribe

        controller.async_snapshot = snapshot  # type: ignore[method-assign]
        controller.provisioning.subscribe = subscribe  # type: ignore[method-assign]
        connection = FakeConnection()
        await _invoke(hass, connection, _message(f"{DOMAIN}/subscribe_setup"))
        callback(controller.provisioning.snapshot)

        router = hass.data[DOMAIN]["_websocket_router"]
        assert connection.events == []
        assert router.subscriptions["helper"]
        assert controller._subscriptions
        assert unsubscribe_calls == 1
        with pytest.raises(BaseExceptionGroup):
            router.remove("helper")
        assert unsubscribe_calls == 2

    asyncio.run(run())


@pytest.mark.parametrize("cancel_count", (1, 3))
def test_lazy_builder_reconnects_after_remote_drop_and_close_is_shielded(
    cancel_count: int,
) -> None:
    """The client websocket is authoritative and disconnect settles before cancel."""

    async def run() -> None:
        connected = 0
        close_started = asyncio.Event()
        close_release = asyncio.Event()

        class Client:
            _ws: object | None = None

            @property
            def connected(self) -> bool:
                return self._ws is not None

            async def async_connect(self) -> None:
                nonlocal connected
                connected += 1
                self._ws = object()

            async def async_list_devices(self) -> dict[str, Any]:
                if self._ws is None:
                    raise ConnectionError("dropped")
                return {}

            async def async_disconnect(self) -> None:
                close_started.set()
                await close_release.wait()
                self._ws = None

        client = Client()
        lazy = LazyDeviceBuilder(client)  # type: ignore[arg-type]
        assert await lazy.async_list_devices() == {}
        client._ws = None
        assert await lazy.async_list_devices() == {}
        assert connected == 2

        closing = asyncio.create_task(lazy.async_close())
        await close_started.wait()
        for _ in range(cancel_count):
            closing.cancel()
            await asyncio.sleep(0)
        assert not closing.done()
        close_release.set()
        with pytest.raises(asyncio.CancelledError):
            await closing
        assert client._ws is None

    asyncio.run(run())


@pytest.mark.parametrize("cancel_count", (1, 3))
def test_workflow_close_retains_owner_until_builder_cleanup_settles(
    cancel_count: int,
) -> None:
    """Workflow terminal state follows actual builder cleanup, even if cancelled."""

    async def run() -> None:
        started = asyncio.Event()
        release = asyncio.Event()
        closed = 0

        class Builder:
            async def async_close(self) -> None:
                nonlocal closed
                started.set()
                await release.wait()
                closed += 1

        hass = FakeHass()
        workflow = EntryWorkflow(
            hass,
            ProvisioningCoordinator(hass),
            SessionManager(),
            HelperStore(hass),
            None,
            None,
            Builder(),  # type: ignore[arg-type]
        )
        closing = asyncio.create_task(workflow.async_close())
        await started.wait()
        for _ in range(cancel_count):
            closing.cancel()
            await asyncio.sleep(0)
        assert not workflow._closed
        assert workflow._builder is not None
        assert not closing.done()
        release.set()
        with pytest.raises(asyncio.CancelledError):
            await closing
        assert workflow._closed
        assert workflow._builder is None
        assert closed == 1
        await workflow.async_close()

    asyncio.run(run())


@pytest.mark.parametrize("cancel_count", (1, 3))
def test_controller_close_retains_workflow_until_owned_cleanup_settles(
    cancel_count: int,
) -> None:
    """Repeated caller cancellation cannot detach a still-cleaning workflow."""

    async def run() -> None:
        started = asyncio.Event()
        release = asyncio.Event()

        class Workflow:
            closed = False

            async def async_close(self) -> None:
                started.set()
                await release.wait()
                self.closed = True

        hass = FakeHass()
        sessions = SessionManager()
        controller = EntryWebsocketController(
            ProvisioningCoordinator(hass), sessions, HelperStore(hass)
        )
        workflow = Workflow()
        controller.workflow = workflow  # type: ignore[assignment]
        closing = asyncio.create_task(controller.async_close())
        await started.wait()
        for _ in range(cancel_count):
            closing.cancel()
            await asyncio.sleep(0)
        assert controller.workflow is workflow
        assert not controller._closed
        assert not closing.done()
        release.set()
        with pytest.raises(asyncio.CancelledError):
            await closing
        assert workflow.closed
        assert controller.workflow is None
        assert controller._closed
        await controller.async_close()

    asyncio.run(run())


def test_subscription_overflow_requests_resync_and_terminates() -> None:
    """A setup race beyond the bounded FIFO fails explicitly without late sends."""

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        snapshot_gate = asyncio.Event()
        callback: Any = None

        async def snapshot(*args: Any) -> Any:
            del args
            await snapshot_gate.wait()
            return {"seq": 0}

        def subscribe(*args: Any) -> Any:
            nonlocal callback
            callback = args[-1]
            return lambda: None

        controller.async_snapshot = snapshot  # type: ignore[method-assign]
        controller.subscribe = subscribe  # type: ignore[method-assign]
        connection = FakeConnection()
        task = asyncio.create_task(
            _invoke(hass, connection, _message(f"{DOMAIN}/subscribe_setup"))
        )
        while callback is None:
            await asyncio.sleep(0)
        for seq in range(40):
            callback({"seq": seq})
        snapshot_gate.set()
        await task

        assert connection.results == [(1, None)]
        assert connection.events == [(1, {"error": {"code": "resync_required"}})]
        assert connection.subscriptions == {}
        callback({"seq": 41})
        assert len(connection.events) == 1

    asyncio.run(run())


def test_cleanup_failure_still_scrubs_and_unloads_all_owners() -> None:
    """A provider unsubscribe error cannot abort the remaining teardown."""

    class Workflow:
        closed = False

        async def async_close(self) -> None:
            self.closed = True

    async def run() -> None:
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]
        workflow = Workflow()
        controller.workflow = workflow  # type: ignore[assignment]
        cleanup_calls = 0

        def broken_unsubscribe() -> None:
            nonlocal cleanup_calls
            cleanup_calls += 1
            raise RuntimeError("provider cleanup failed")

        controller._subscriptions.add(broken_unsubscribe)
        with pytest.raises(BaseExceptionGroup):
            await controller.async_close()

        assert controller._subscriptions == {broken_unsubscribe}
        assert controller.workflow is workflow
        assert workflow.closed
        assert controller.sessions._closed
        with pytest.raises(BaseExceptionGroup):
            await controller.async_close()
        assert cleanup_calls == 2

    asyncio.run(run())


def test_integration_unload_reports_after_provider_cleanup_and_runtime_scrub(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Integration unload attempts independent owners and is retry-safe on errors."""

    async def run() -> None:
        hass = FakeHass()
        entry = FakeEntry(data={})
        await async_setup_entry(hass, entry)
        runtime = hass.data[DOMAIN]["helper"]
        controller = runtime["websocket_controller"]
        provisioning = runtime["provisioning"]
        original_close = controller.async_close
        original_stop = provisioning.async_stop
        calls: list[str] = []

        def unregister(*args: Any) -> None:
            del args
            calls.append("router")
            if calls.count("router") == 1:
                raise RuntimeError("router cleanup failed")

        async def close() -> None:
            calls.append("controller")
            if calls.count("controller") == 1:
                await controller.sessions.async_unload()
                raise RuntimeError("controller cleanup failed")
            await original_close()

        async def stop() -> None:
            calls.append("provisioning")
            if calls.count("provisioning") == 1:
                raise RuntimeError("provisioning cleanup failed")
            await original_stop()

        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.async_unregister_entry",
            unregister,
        )
        controller.async_close = close  # type: ignore[method-assign]
        provisioning.async_stop = stop  # type: ignore[method-assign]

        with pytest.raises(BaseExceptionGroup) as caught:
            await async_unload_entry(hass, entry)
        assert len(caught.value.exceptions) == 3
        assert calls == ["router", "controller", "provisioning"]
        assert controller.sessions._closed
        assert hass.data[DOMAIN]["helper"] is runtime
        assert await async_unload_entry(hass, entry)
        assert runtime == {}
        assert "helper" not in hass.data[DOMAIN]
        assert calls == [
            "router",
            "controller",
            "provisioning",
            "router",
            "controller",
            "provisioning",
        ]

    asyncio.run(run())


@pytest.mark.parametrize("cancel_count", (1, 3))
def test_integration_unload_retains_runtime_until_owned_cleanup_settles(
    cancel_count: int,
) -> None:
    """Repeated unload cancellation cannot discard a still-live controller owner."""

    async def run() -> None:
        hass = FakeHass()
        entry = FakeEntry(data={})
        await async_setup_entry(hass, entry)
        runtime = hass.data[DOMAIN][entry.entry_id]
        controller = runtime["websocket_controller"]
        original_close = controller.async_close
        started = asyncio.Event()
        release = asyncio.Event()

        async def gated_close() -> None:
            started.set()
            await release.wait()
            await original_close()

        controller.async_close = gated_close  # type: ignore[method-assign]
        unloading = asyncio.create_task(async_unload_entry(hass, entry))
        await started.wait()
        for _ in range(cancel_count):
            unloading.cancel()
            await asyncio.sleep(0)
        assert hass.data[DOMAIN][entry.entry_id] is runtime
        assert not unloading.done()
        release.set()
        with pytest.raises(asyncio.CancelledError):
            await unloading
        assert entry.entry_id not in hass.data[DOMAIN]
        assert await async_unload_entry(hass, entry)

    asyncio.run(run())


def test_recursive_sanitizer_removes_ansi_c0_c1_from_keys_and_values() -> None:
    """Provider-controlled keys and values are control-free before redaction."""

    assert sanitize_payload(
        {
            "\x1b[31mlabel\x07": "\x1b[32mvalue\x00",
            "nested": {"\x9b31mpassword\x9c": "secret=hidden"},
            "osc": "\x1b]0;title\x07visible",
            "document": "esphome:\n  substitutions: safe",
        }
    ) == {
        "label": "value",
        "nested": {},
        "osc": "visible",
        "document": "<redacted>",
    }


def test_recursive_sanitizer_preserves_required_raw_gain_only() -> None:
    """CT inventory gain survives while raw diagnostic fields remain private."""

    assert sanitize_payload(
        {
            "raw_gain_ct": 27518,
            "raw_gain_ct_secret": "secret",
            "raw_gain_ct_debug": "secret",
            "raw": "secret",
            "raw_log": "secret",
            "raw_logs": ["secret"],
        }
    ) == {"raw_gain_ct": 27518}


def test_recursive_sanitizer_preserves_only_approved_change_keys_in_context() -> None:
    """The exact transaction DTO keeps substitution identity without exposing keys."""

    contract = json.loads(
        (
            Path(__file__).with_name("fixtures") / "task20_sanitized_change.json"
        ).read_text(encoding="utf-8")
    )
    generic = sanitize_payload(contract["raw"])
    assert generic["changes"] == [{"old_value": "27518", "new_value": "5500"}]
    assert (
        sanitize_payload(contract["raw"], allow_transaction_change_keys=True)
        == contract["sanitized"]
    )
    assert sanitize_payload(
        {"changes": {"key": "current_cal_ct42"}},
        allow_transaction_change_keys=True,
    ) == {"changes": {}}
    assert sanitize_payload(
        {"changes": [[{"key": "current_cal_ct42", "new_value": "x"}]]},
        allow_transaction_change_keys=True,
    ) == {"changes": [[{"new_value": "x"}]]}
    assert sanitize_payload(
        {"changes": [{"nested": {"key": "current_cal_ct42"}}]},
        allow_transaction_change_keys=True,
    ) == {"changes": [{"nested": {}}]}


def test_transaction_serializer_normalizes_only_known_server_change_dtos() -> None:
    """Legacy server substitutions get canonical paths without trusting raw mappings."""

    status = TransactionStatus(
        "transaction",
        ConfigTransactionState.PREVIEWED,
        "a" * 64,
        (
            SubstitutionChange("ct1_name", "CT 1", "Kitchen"),
            SubstitutionChange("current_cal_ct1", "27518", "5500"),
            SubstitutionChange("voltage_cal1", "7305", "7306"),
            SubstitutionChange("friendly_name", "Meter", "Garage Meter"),
            SubstitutionChange("update_time", "5s", "10s"),
            SubstitutionChange("electric_freq", "60Hz", "50Hz"),
            SubstitutionChange("power_quality_main", "disabled", "enabled"),
        SubstitutionChange("status_fields_addon1", "disabled", "enabled"),
        SubstitutionChange("calibrated_voltage_gains", "managed", "removed"),
        SubstitutionChange("offset_calibration", "false", "true"),
        SubstitutionChange("gain_calibration", "false", "true"),
        SubstitutionChange("not_a_server_key", "old", "new"),
        ),
        "managed calibrated voltage gains removed",
    )

    payload = sanitize_payload(status, allow_transaction_change_keys=True)

    assert [change["key"] for change in payload["changes"]] == [
        "channel.1.name",
        "channel.1.current_gain",
        "voltage_reference.1.gain_voltage",
        "meter.friendly_name",
        "meter.update_interval_s",
        "meter.line_frequency_hz",
        "package.main.power_quality",
        "package.addon1.status_fields",
        "meter.calibrated_voltage_gains",
        "calibration.offset_calibration",
        "calibration.gain_calibration",
    ]
    assert payload["redacted_diff"] == "managed calibrated voltage gains removed"
    assert sanitize_payload(
        {"changes": [{"key": "ct1_name", "new_value": "Kitchen"}]},
        allow_transaction_change_keys=True,
    ) == {"changes": [{"new_value": "Kitchen"}]}
    assert sanitize_payload(
        {"changes": [{"key": "logger", "new_value": "x"}]},
        allow_transaction_change_keys=True,
    ) == {"changes": [{"new_value": "x"}]}
    assert sanitize_payload(
        {"changes": [{"key": "package.power_quality.main", "new_value": "enabled"}]},
        allow_transaction_change_keys=True,
    ) == {"changes": [{"key": "package.power_quality.main", "new_value": "enabled"}]}
    assert sanitize_payload(
        {
            "changes": [
                {
                    "key": "channel.1.current_gain",
                    "new_value": "password=hidden",
                }
            ]
        },
        allow_transaction_change_keys=True,
    ) == {
        "changes": [
            {"key": "channel.1.current_gain", "new_value": "<redacted>"}
        ]
    }


def test_router_scopes_change_keys_to_transaction_results_and_events() -> None:
    """Only transaction commands expose direct approved substitution keys."""

    async def run() -> None:
        contract = json.loads(
            (
                Path(__file__).with_name("fixtures") / "task20_sanitized_change.json"
            ).read_text(encoding="utf-8")
        )
        hass = FakeHass()
        await async_setup_entry(hass, FakeEntry(data={}))
        controller = hass.data[DOMAIN]["helper"]["websocket_controller"]

        async def call(*args: Any) -> Any:
            del args
            return contract["raw"]

        async def snapshot(*args: Any) -> Any:
            del args
            return contract["raw"]

        def subscribe(*args: Any) -> Any:
            args[-1](contract["raw"])
            return lambda: None

        controller.async_call = call  # type: ignore[method-assign]
        controller.async_snapshot = snapshot  # type: ignore[method-assign]
        controller.subscribe = subscribe  # type: ignore[method-assign]
        connection = FakeConnection()

        await _invoke(
            hass,
            connection,
            _message(f"{DOMAIN}/get_diagnostics_summary", 1),
        )
        assert "key" not in connection.results[-1][1]["changes"][0]
        await _invoke(hass, connection, _message(f"{DOMAIN}/preview_ct_config", 2))
        assert connection.results[-1][1] == contract["sanitized"]

        await _invoke(hass, connection, _message(f"{DOMAIN}/subscribe_setup", 3))
        setup_events = [event for event_id, event in connection.events if event_id == 3]
        assert len(setup_events) == 2
        assert all("key" not in event["changes"][0] for event in setup_events)
        await _invoke(
            hass,
            connection,
            _message(f"{DOMAIN}/subscribe_config_transaction", 4),
        )
        transaction_events = [
            event for event_id, event in connection.events if event_id == 4
        ]
        assert len(transaction_events) == 2
        assert all(
            event["changes"][0]["key"] == "channel.42.current_gain"
            for event in transaction_events
        )

    asyncio.run(run())


def test_grouped_label_bounds_are_scoped_to_explicit_label_responses() -> None:
    targets = [{"channel":index % 42 + 1,"entity_id":f"sensor.test_{index}","metric":"amps",
        "old_name":"Previous " + "a" * 64,"new_name":"Updated " + "b" * 64,"custom_name":False} for index in range(336)]
    result = sanitize_payload({"changes":targets}, allow_label_targets=True)
    assert len(result["changes"]) == 336
    assert len(sanitize_payload({"changes":targets})["changes"]) == 100
    assert len(sanitize_payload({"unrelated":targets},allow_label_targets=True)["unrelated"]) == 100
