"""Confirmed Device Builder configuration and OTA install transactions."""

from __future__ import annotations

import asyncio
import logging
import re
from collections.abc import AsyncIterator, Awaitable, Callable, Coroutine, Mapping
from contextlib import asynccontextmanager
from dataclasses import asdict, dataclass, field, replace
from difflib import unified_diff
from enum import StrEnum
from hashlib import sha256
from math import isfinite
from time import monotonic
from typing import Any, Literal, Protocol
from uuid import uuid4

import yaml  # type: ignore[import-untyped]
from yaml.events import AliasEvent  # type: ignore[import-untyped]
from yaml.nodes import (  # type: ignore[import-untyped]
    MappingNode,
    ScalarNode,
    SequenceNode,
)

from .config_document import ESPHomeConfigDocument
from .config_mutator import (
    ConfigMutationError,
    CTChangeRequest,
    build_calibrated_gain_mutation,
    package_options_from_document,
)
from .ct_catalog import CTPresetCatalog
from .ct_inventory import CTInventory
from .device_builder import (
    ConfigChangedError,
    ESPHomeConfigSnapshot,
    JobProgress,
    JobProgressStage,
    JobResult,
)
from .log_parser import MeterCommunicationError
from .meter_config_mutator import expected_meter_entity_evidence
from .meter_configuration import (
    ChannelSettings,
    MeterConfigurationRequest,
    TotalsChangeIntent,
)
from .meter_inventory import (
    MeterConfigurationInventory,
    _source_normalized_default_totals,
)
from .models import (
    ConfigMutationPlan,
    MeterTopology,
    StoredCTSelection,
    StoredMeterRecord,
    StoredTopology,
    StoredTopologyEvidence,
    SubstitutionChange,
    TopologyEvidence,
    TopologyEvidenceSource,
    canonical_mac,
)
from .offset_recovery import (
    OffsetRecovery,
    OffsetRecoveryRecord,
    StockOffsetFinalization,
    StockOffsetPreparation,
)
from .package_contract import SUPPORTED_PACKAGE_CONTRACTS
from .session_manager import ConfigLease, SessionManager
from .store import (
    StoredMeterConfiguration,
    TotalsMigrationRecord,
    VerifiedCalibrationRecord,
    _current_topology,
    _deserialize_meter_configuration,
    _serialize_meter_configuration,
    serialize_meter_record,
)
from .topology import (
    package_graph_owner_is_official,
    verified_voltage_reference_fingerprint,
    voltage_reference_fingerprint_for_meter,
    voltage_reference_topology_from_config,
)
from .total_graph import automatic_total_candidates
from .voltage_transformer_catalog import VoltageTransformerCatalog

MAX_VISIBLE_DIFF_BYTES = 32_768
MAX_VISIBLE_DIFF_LINES = 512
MAX_EVIDENCE_BYTES = 2_048
MAX_EVIDENCE_LINES = 32
MAX_UPLOAD_PROGRESS_BYTES = 2_048
MAX_UPLOAD_PROGRESS_LINES = 32
DEFAULT_CONFIRMATION_TTL = 15 * 60.0
MAX_CONFIRMATION_TTL = 60 * 60.0
DEFAULT_RECONNECT_TIMEOUT = 120.0
DEFAULT_RECONNECT_BACKOFF_INITIAL = 0.5
_LOGGER = logging.getLogger(__name__)


class ConfigTransactionState(StrEnum):
    """The only legal visible configuration transaction states."""

    PREVIEWED = "previewed"
    WRITE_CONFIRMED = "write_confirmed"
    WRITTEN = "written"
    VALIDATED = "validated"
    COMPILED = "compiled"
    INSTALL_CONFIRMATION_REQUIRED = "install_confirmation_required"
    INSTALLING = "installing"
    RECONNECTING = "reconnecting"
    VERIFIED = "verified"
    ROLLED_BACK = "rolled_back"
    FAILED = "failed"


_PROPOSED_SOURCE_STATES = frozenset(
    {
        ConfigTransactionState.WRITTEN,
        ConfigTransactionState.VALIDATED,
        ConfigTransactionState.COMPILED,
        ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED,
        ConfigTransactionState.INSTALLING,
        ConfigTransactionState.RECONNECTING,
    }
)


class TransactionEvidenceCode(StrEnum):
    """Allowlisted failure evidence safe to serialize to the panel."""

    WRITE_FAILED = "write_failed"
    WRITE_NOT_APPLIED = "write_not_applied"
    WRITE_RECOVERY_REQUIRED = "write_recovery_required"
    SOURCE_CHANGED = "source_changed"
    VALIDATION_FAILED = "validation_failed"
    VALIDATION_UNAVAILABLE = "validation_unavailable"
    COMPILE_FAILED = "compile_failed"
    UPLOAD_FAILED = "upload_failed"
    UPLOAD_OUTCOME_UNKNOWN = "upload_outcome_unknown"
    RECONNECT_UNAVAILABLE = "reconnect_unavailable"
    METER_COMMUNICATION_FAILED = "meter_communication_failed"
    IDENTITY_MISMATCH = "identity_mismatch"
    TOPOLOGY_MISMATCH = "topology_mismatch"
    ENTITY_MISMATCH = "entity_mismatch"
    SENSOR_COUNT_MISMATCH = "sensor_count_mismatch"
    PERSISTENCE_FAILED = "persistence_failed"
    ROLLBACK_FAILED = "rollback_failed"
    CANCELLED = "cancelled"


class TransactionProgress(StrEnum):
    """Allowlisted progress markers; Device Builder text is never forwarded."""

    CONFIG_WRITTEN = "config_written"
    CONFIG_VALIDATED = "config_validated"
    FIRMWARE_COMPILED = "firmware_compiled"
    OTA_ATTEMPTED = "ota_attempted"
    OTA_UPLOADED = "ota_uploaded"
    DEVICE_VERIFIED = "device_verified"
    METADATA_PERSISTED = "metadata_persisted"
    CONFIG_RESTORED = "config_restored"


class TransactionFailureStage(StrEnum):
    VALIDATING = "validating"
    BUILDING = "building"
    INSTALLING = "installing"
    VERIFYING_METER = "verifying_meter"


class TransactionFailureReason(StrEnum):
    UNKNOWN = "unknown"
    MISSING_PACKAGE = "missing_package"
    UNSUPPORTED_COMPONENT_OPTION = "unsupported_component_option"
    REQUIRED_SECRET = "required_secret"
    CONFLICTING_MANAGED_OVERRIDE = "conflicting_managed_override"
    VALIDATION_REJECTED = "validation_rejected"
    COMPILE_REJECTED = "compile_rejected"
    UPLOAD_FAILED = "upload_failed"
    VERIFICATION_INCOMPLETE = "verification_incomplete"
    METER_COMMUNICATION_FAILED = "meter_communication_failed"


@dataclass(frozen=True, slots=True)
class TransactionFailure:
    stage: TransactionFailureStage
    reason_code: TransactionFailureReason
    context: tuple[tuple[str, str], ...] = ()

    def __post_init__(self) -> None:
        if len(self.context) > 4 or len(dict(self.context)) != len(self.context) or any(
            not isinstance(value, str) or not (
                key == "secret_name" and re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,63}", value)
                or key == "component" and value == "sensor.atm90e32"
                or key == "field" and value in _DIAGNOSTIC_FIELDS
                or key == "package" and value in SUPPORTED_PACKAGE_CONTRACTS
            ) for key, value in self.context
        ):
            raise ValueError("transaction failure context is not allowlisted")


_RETRYABLE_INSTALL_EVIDENCE = {
    TransactionEvidenceCode.UPLOAD_OUTCOME_UNKNOWN,
    TransactionEvidenceCode.RECONNECT_UNAVAILABLE,
    TransactionEvidenceCode.METER_COMMUNICATION_FAILED,
    TransactionEvidenceCode.ENTITY_MISMATCH,
    TransactionEvidenceCode.SENSOR_COUNT_MISMATCH,
    TransactionEvidenceCode.PERSISTENCE_FAILED,
}


class RollbackFailedError(RuntimeError):
    """The original configuration could not be safely restored."""


class DeviceBuilder(Protocol):
    async def async_get_config(self, configuration: str) -> ESPHomeConfigSnapshot: ...

    async def async_update_config(
        self, snapshot: ESPHomeConfigSnapshot, proposed_content: str
    ) -> None: ...

    async def async_validate(self, configuration: str) -> JobResult: ...

    async def async_compile(
        self,
        configuration: str,
        progress: Callable[[JobProgress], None] | None = None,
    ) -> JobResult: ...

    async def async_upload(
        self,
        configuration: str,
        progress: Callable[[JobProgress], None] | None = None,
    ) -> JobResult: ...

    async def async_restore_content(
        self,
        configuration: str,
        content: str,
        expected_current_sha256: str | None = None,
    ) -> None: ...


class VerifiedPersistence(Protocol):
    async def async_get_install_recovery(self, mac: str) -> dict[str, Any] | None: ...

    async def async_save_install_recovery(
        self, mac: str, transaction_id: str, checkpoint: dict[str, Any] | None
    ) -> None: ...

    async def async_advance_offset_configuration_source(
        self,
        mac: str,
        expected_source_sha256: str,
        proposed_sha256: str,
        record: StoredMeterRecord,
    ) -> bool: ...

    async def async_get_meter_record_fingerprint(self, mac: str) -> str: ...

    async def async_get_meter_configuration(
        self, mac: str
    ) -> StoredMeterConfiguration | None: ...

    async def async_get_ct_selections(
        self, mac: str
    ) -> tuple[StoredCTSelection, ...]: ...

    async def async_save_verified_ct_selections(
        self, mac: str, selections: tuple[StoredCTSelection, ...]
    ) -> None: ...

    async def async_save_verified_ct_selections_and_mark_verified_calibration_installed(
        self,
        mac: str,
        expected_source_sha256: str,
        proposed_sha256: str,
        record: StoredMeterRecord,
        selections: tuple[StoredCTSelection, ...],
        verification_id: str,
        transaction_id: str,
    ) -> bool: ...

    async def async_save_verified_meter_configuration(
        self,
        mac: str,
        expected_source_sha256: str,
        configuration: StoredMeterConfiguration,
        record: StoredMeterRecord,
        *,
        expected_record_fingerprint: str | None = None,
    ) -> None: ...

    async def async_save_verified_meter_configuration_and_mark_verified_calibration_installed(
        self,
        mac: str,
        expected_source_sha256: str,
        configuration: StoredMeterConfiguration,
        verification_id: str,
        transaction_id: str,
        record: StoredMeterRecord,
    ) -> bool: ...

    async def async_get_verified_calibration(
        self, mac: str
    ) -> VerifiedCalibrationRecord | None: ...

    async def async_revoke_installed_calibration(
        self, mac: str, *, expected_record_fingerprint: str | None = None
    ) -> str | None: ...

    async def async_claim_verified_calibration(
        self, mac: str, verification_id: str, transaction_id: str
    ) -> bool: ...

    async def async_revalidate_verified_calibration(
        self, mac: str, verification_id: str, transaction_id: str
    ) -> bool: ...

    async def async_release_verified_calibration(
        self, mac: str, verification_id: str, transaction_id: str
    ) -> bool: ...

    async def async_mark_verified_calibration_installed(
        self, mac: str, verification_id: str, transaction_id: str
    ) -> bool: ...


@dataclass(frozen=True, slots=True)
class ReconnectEvidence:
    """Minimal native-API verification result injected until Task 14."""

    mac: str
    topology: MeterTopology
    ct_names: Mapping[int, str]
    current_sensor_count: int
    sensor_entities: frozenset[tuple[str, str]] = frozenset()
    duplicate_sensor_object_ids: frozenset[str] = frozenset()


class ReconnectVerifier(Protocol):
    async def async_verify(
        self,
        mac: str,
        *,
        expected_instance_ids: frozenset[str] | None = None,
    ) -> ReconnectEvidence: ...


@dataclass(frozen=True, slots=True)
class ValidationDetail:
    """Useful validation counts and code without arbitrary builder text."""

    code: int | None
    reported_error_count: int | None
    reported_warning_count: int | None
    error_record_count: int
    warning_record_count: int


type TransactionPurpose = Literal["install_configuration", "save_calibration", "offset_preparation", "offset_finalization"]


@dataclass(frozen=True, slots=True)
class TransactionStatus:
    """The complete and deliberately YAML-free public transaction surface."""

    transaction_id: str
    state: ConfigTransactionState
    source_sha256: str
    changes: tuple[SubstitutionChange, ...]
    redacted_diff: str
    rollback_available: bool = False
    evidence: tuple[TransactionEvidenceCode, ...] = ()
    progress: tuple[TransactionProgress, ...] = ()
    validation_detail: ValidationDetail | None = None
    upload_progress: tuple[JobProgress, ...] = ()
    aggregate_entity_mismatch: bool = False
    full_meter_configuration_verified: bool = False
    purpose: TransactionPurpose = "install_configuration"

    communication_failed_cs_pins: tuple[int, ...] = ()
    failure: TransactionFailure | None = None


@dataclass(slots=True)
class _ConfigTransaction:
    """Sensitive in-memory transaction data; never return this object."""

    transaction_id: str
    expires_at: float
    mac: str
    topology: MeterTopology
    source_sha256: str
    changes: tuple[SubstitutionChange, ...]
    redacted_diff: str
    plan: ConfigMutationPlan | None = field(repr=False)
    prior_content: str | None = field(repr=False)
    meter_configuration: StoredMeterConfiguration | None = field(
        default=None, repr=False
    )
    expected_sensor_entities: frozenset[tuple[str, str]] = field(
        default_factory=frozenset, repr=False
    )
    expected_aggregate_sensor_entities: frozenset[tuple[str, str]] = field(
        default_factory=frozenset, repr=False
    )
    meter_record: StoredMeterRecord | None = field(default=None, repr=False)
    meter_record_fingerprint: str | None = field(default=None, repr=False)
    _legacy_ct_selections: tuple[StoredCTSelection, ...] = field(default=(), repr=False)
    verification_id: str | None = field(default=None, repr=False)
    totals_change_intent: TotalsChangeIntent = field(
        default_factory=TotalsChangeIntent, repr=False
    )
    state: ConfigTransactionState = ConfigTransactionState.PREVIEWED
    rollback_available: bool = False
    evidence: list[TransactionEvidenceCode] = field(default_factory=list)
    progress: list[TransactionProgress] = field(default_factory=list)
    validation_detail: ValidationDetail | None = None
    upload_progress: list[JobProgress] = field(default_factory=list)
    aggregate_entity_mismatch: bool = False
    lease: ConfigLease | None = field(default=None, repr=False)
    communication_failed_cs_pins: tuple[int, ...] = ()
    operation_lock: asyncio.Lock = field(default_factory=asyncio.Lock, repr=False)
    active_tasks: set[asyncio.Task[object]] = field(default_factory=set, repr=False)
    reservation_release: Callable[[], Awaitable[bool]] | None = field(
        default=None, repr=False
    )
    reservation_claimed: bool = field(default=False, repr=False)
    write_started: bool = field(default=False, repr=False)
    persistence_commit_started: bool = field(default=False, repr=False)
    expiry_cleanup_started: bool = field(default=False, repr=False)
    closed: bool = field(default=False, repr=False)
    failure: TransactionFailure | None = field(default=None, repr=False)
    offset_preparation: StockOffsetPreparation | None = field(default=None, repr=False)
    offset_finalization: StockOffsetFinalization | None = field(default=None, repr=False)
    preparation_guard: Callable[[], None] | None = field(default=None, repr=False)
    purpose: TransactionPurpose = "install_configuration"

    recovered: bool = field(default=False, repr=False)
    checkpoint_saved: bool = field(default=False, repr=False)
    recovery_proposed_sha256: str | None = field(default=None, repr=False)

    async def async_release_reservation(self) -> None:
        """Drain an exact pre-write release even if this caller is cancelled."""
        if (
            not self.reservation_claimed
            or self.write_started
            or self.reservation_release is None
        ):
            return
        cleanup: asyncio.Future[bool] = asyncio.ensure_future(
            self.reservation_release()
        )
        cancelled = False
        while not cleanup.done():
            try:
                await asyncio.shield(cleanup)
            except asyncio.CancelledError:
                cancelled = True
        cleanup.result()
        self.reservation_claimed = False
        if cancelled:
            raise asyncio.CancelledError

    def scrub(self) -> None:
        """Erase full YAML and selections when this transaction no longer owns work."""
        self.plan = None
        self.prior_content = None
        self.meter_configuration = None
        self.totals_change_intent = TotalsChangeIntent()
        self.expected_sensor_entities = frozenset()
        self.expected_aggregate_sensor_entities = frozenset()
        self.meter_record = None
        self.meter_record_fingerprint = None
        self._legacy_ct_selections = ()
        self.preparation_guard = None
        self.closed = True

    @property
    def selections(self) -> tuple[StoredCTSelection, ...]:
        """Compatibility reader; full transactions source this from configuration."""
        if self.meter_configuration is not None:
            return self.meter_configuration.ct_selections
        return self._legacy_ct_selections

    def mark_unresolved(self) -> None:
        """Record safe recovery evidence before bounded unload cleanup."""
        self.state = ConfigTransactionState.FAILED
        self.rollback_available = False
        if TransactionEvidenceCode.WRITE_RECOVERY_REQUIRED not in self.evidence:
            self.evidence.append(TransactionEvidenceCode.WRITE_RECOVERY_REQUIRED)


class ConfigTransactionManager:
    """Serialize confirmed config write, build, OTA, reconnect, and persistence."""

    def __init__(
        self,
        device_builder: DeviceBuilder,
        verifier: ReconnectVerifier,
        persistence: VerifiedPersistence,
        sessions: SessionManager,
        *,
        reconciliation_timeout: float = 30.0,
        reconnect_timeout: float = DEFAULT_RECONNECT_TIMEOUT,
        reconnect_backoff_initial: float = DEFAULT_RECONNECT_BACKOFF_INITIAL,
        confirmation_ttl: float = DEFAULT_CONFIRMATION_TTL,
        clock: Callable[[], float] = monotonic,
        offset_recovery: OffsetRecovery | None = None,
        verify_source_owner: Callable[[str, str], Awaitable[None]] | None = None,
    ) -> None:
        if not 1.0 <= confirmation_ttl <= MAX_CONFIRMATION_TTL:
            raise ValueError("confirmation TTL must be between 1 and 3600 seconds")
        if not all(
            isfinite(value) and value > 0
            for value in (reconnect_timeout, reconnect_backoff_initial)
        ):
            raise ValueError("reconnect timing must be positive")
        self._device_builder = device_builder
        self._verifier = verifier
        self._persistence = persistence
        self.sessions = sessions
        self._reconciliation_timeout = reconciliation_timeout
        self._reconnect_timeout = reconnect_timeout
        self._reconnect_backoff_initial = reconnect_backoff_initial
        self._confirmation_ttl = confirmation_ttl
        self._clock = clock
        self._offset_recovery = offset_recovery
        self._verify_source_owner = verify_source_owner
        self._subscribers: dict[str, set[Callable[[TransactionStatus], None]]] = {}

    def assert_confirmation(
        self, transaction_id: str, device_id: str, source_sha256: str
    ) -> None:
        """Require the exact live device/hash-bound server transaction."""
        try:
            canonical_device_id = canonical_mac(device_id)
        except ValueError:
            raise KeyError("stale configuration transaction") from None
        try:
            transaction = self._transaction(transaction_id)
        except KeyError:
            raise KeyError("stale configuration transaction") from None
        if (
            transaction.mac != canonical_device_id
            or transaction.source_sha256 != source_sha256
            or transaction.closed
        ):
            raise KeyError("stale configuration transaction")

    def active_status(self, mac: str) -> TransactionStatus | None:
        """Return the newest live safe transaction status for one meter."""
        mac = canonical_mac(mac)
        for candidate in reversed(self.sessions._transactions()):
            if not isinstance(candidate, _ConfigTransaction) or candidate.mac != mac:
                continue
            try:
                transaction = self._transaction(candidate.transaction_id)
            except KeyError:
                continue
            return _status(transaction)
        return None

    async def async_recover_install(self, mac: str) -> TransactionStatus | None:
        """Reopen confirmed installs for verification or uncertain installs for retry."""
        mac = canonical_mac(mac)
        active = self.active_status(mac)
        if active is not None:
            return active
        checkpoint = await self._persistence.async_get_install_recovery(mac)
        if checkpoint is None or self.sessions.is_config_locked(mac):
            return None
        lease = await self.sessions.async_acquire_config(mac)
        try:
            transaction = _restore_install_checkpoint(checkpoint, mac)
            transaction.checkpoint_saved = True
            source = await self._device_builder.async_get_config(
                _meter_record(transaction).config_filename  # type: ignore[arg-type]
            )
            self._adopt_recovered_source(transaction, source)
            transaction.lease = lease
            if transaction.purpose == "offset_finalization":
                if self._offset_recovery is None:
                    raise ValueError("offset recovery is unavailable")
                record = await self._offset_recovery.async_load(lease)
                if (
                    record is None or record.finalization is None
                    or record.finalization.transaction_id != transaction.transaction_id
                    or record.finalization.proposed_sha256 != transaction.recovery_proposed_sha256
                    or record.finalization.source_sha256 != transaction.source_sha256
                    or record.finalization.verification_id != transaction.verification_id
                    or record.final_cancelled
                ):
                    raise ValueError("offset finalization recovery changed")
                transaction.offset_finalization = record.finalization
            if checkpoint != await self._persistence.async_get_install_recovery(mac):
                raise ValueError("install recovery changed")
            self._refresh_deadline(transaction)
            self.sessions._register_transaction(transaction.transaction_id, transaction)
            return _status(transaction)
        except BaseException:
            lease.release()
            raise

    @staticmethod
    def _adopt_recovered_source(
        transaction: _ConfigTransaction, source: ESPHomeConfigSnapshot
    ) -> bool:
        """Restore a plan only from the exact YAML named by the checkpoint."""
        if (
            source.configuration_authoritative is not True
            or source.configuration != _meter_record(transaction).config_filename
            or source.sha256 != transaction.recovery_proposed_sha256
            or sha256(source.content.encode()).hexdigest() != source.sha256
        ):
            transaction.plan = None
            transaction.prior_content = None
            _evidence(transaction, TransactionEvidenceCode.SOURCE_CHANGED)
            return False
        transaction.plan = ConfigMutationPlan(
            source.configuration, transaction.source_sha256,
            transaction.changes, "", source.content,
        )
        transaction.prior_content = ""  # Recovery cannot restore absent original YAML.
        return True

    async def _clear_install_checkpoint(self, transaction: _ConfigTransaction) -> None:
        if transaction.offset_preparation is None:
            await self._persistence.async_save_install_recovery(
                transaction.mac, transaction.transaction_id, None
            )
            transaction.checkpoint_saved = False

    async def _finish_terminal_install_failure(
        self, transaction: _ConfigTransaction, code: TransactionEvidenceCode
    ) -> TransactionStatus:
        """Keep an install retryable if its durable checkpoint cannot be cleared."""
        try:
            _, cancelled = await self._drain_persistence_commit(
                transaction, self._clear_install_checkpoint(transaction)
            )
        except asyncio.CancelledError:
            _evidence(transaction, code)
            self._retain_install_retry(transaction, TransactionEvidenceCode.PERSISTENCE_FAILED)
            raise
        except Exception:  # noqa: BLE001 - failed cleanup must retain the recovery handle
            _evidence(transaction, code)
            return self._retain_install_retry(
                transaction, TransactionEvidenceCode.PERSISTENCE_FAILED
            )
        finally:
            transaction.persistence_commit_started = False
        status = self._finish(transaction, ConfigTransactionState.FAILED, code)
        if cancelled:
            raise asyncio.CancelledError
        return status

    def _is_proposed_source_authorized(
        self,
        mac: str,
        configuration: str,
        source_sha256: str,
        content: str,
    ) -> bool:
        """Authorize only the exact applied content held by a live transaction."""
        try:
            mac = canonical_mac(mac)
        except ValueError:
            return False
        proposed_sha256 = sha256(content.encode()).hexdigest()
        for candidate in reversed(self.sessions._transactions()):
            if not isinstance(candidate, _ConfigTransaction):
                continue
            if (
                candidate.mac != mac
                or candidate.closed
                or candidate.state not in _PROPOSED_SOURCE_STATES
                or candidate.source_sha256 != source_sha256
                or candidate.plan is None
                or candidate.plan.configuration != configuration
            ):
                continue
            if sha256(candidate.plan.proposed_content.encode()).hexdigest() == proposed_sha256:
                return True
        return False

    def subscribe(
        self,
        transaction_id: str,
        callback: Callable[[TransactionStatus], None],
    ) -> Callable[[], None]:
        """Subscribe to safe DTO updates without retaining transaction history."""
        self._transaction(transaction_id)
        subscribers = self._subscribers.setdefault(transaction_id, set())
        subscribers.add(callback)

        def unsubscribe() -> None:
            subscribers.discard(callback)
            if not subscribers:
                self._subscribers.pop(transaction_id, None)

        return unsubscribe

    def publish_status(self, status: TransactionStatus) -> None:
        """Publish one already-bounded public status to current subscribers."""
        for callback in tuple(self._subscribers.get(status.transaction_id, ())):
            try:
                callback(status)
            except Exception:  # noqa: BLE001, S110 - subscriber isolation
                pass

    def clear_subscribers(self) -> None:
        """Drop websocket callbacks during provider unload."""
        self._subscribers.clear()

    async def async_preview(
        self,
        mac: str,
        topology: MeterTopology,
        plan: ConfigMutationPlan,
        source_snapshot: ESPHomeConfigSnapshot,
        selections: tuple[StoredCTSelection, ...] = (),
        *,
        meter_configuration: StoredMeterConfiguration | None = None,
        totals_change_intent: TotalsChangeIntent = TotalsChangeIntent(),  # noqa: B008 - frozen value
        native_visibility_resolved: bool | None = None,
        expected_sensor_entities: frozenset[tuple[str, str]] = frozenset(),
        expected_aggregate_sensor_entities: frozenset[tuple[str, str]] = frozenset(),
        offset_preparation: StockOffsetPreparation | None = None,
        offset_finalization: StockOffsetFinalization | None = None,
        preparation_guard: Callable[[], None] | None = None,
        reconcile_stale_metadata: bool = False,
    ) -> TransactionStatus:
        """Retain full content only in memory and return a safe review surface."""
        if (
            source_snapshot.configuration != plan.configuration
            or source_snapshot.sha256 != plan.source_sha256
            or sha256(source_snapshot.content.encode()).hexdigest()
            != source_snapshot.sha256
        ):
            raise ValueError("source snapshot does not match mutation plan")
        _validate_changes(plan.changes)
        _validate_expected_sensor_entities(expected_sensor_entities)
        _validate_expected_sensor_entities(expected_aggregate_sensor_entities)
        if not expected_aggregate_sensor_entities <= expected_sensor_entities:
            raise ValueError("aggregate sensor entities are invalid")
        mac = canonical_mac(mac)
        if offset_preparation is not None and offset_finalization is not None:
            raise ValueError("offset transaction has conflicting purposes")
        offset_operation = offset_preparation or offset_finalization
        if offset_operation is not None and getattr(offset_operation, "mode", None) == "native":
            raise ValueError("native offset preparation has no configuration transaction")
        if offset_operation is not None and (
            self._offset_recovery is None
            or offset_operation.source_sha256 != source_snapshot.sha256
            or offset_operation.proposed_sha256
            != sha256(plan.proposed_content.encode()).hexdigest()
            or not isinstance(offset_operation.transaction_id, str)
            or self.sessions._get_transaction(offset_operation.transaction_id) is not None
        ):
            raise ValueError("stock offset preparation does not match transaction")
        transaction_id = (
            offset_operation.transaction_id
            if offset_operation is not None
            else uuid4().hex
        )
        if not isinstance(transaction_id, str):
            raise TypeError("stock offset preparation does not match transaction")
        if type(reconcile_stale_metadata) is not bool or (
            reconcile_stale_metadata and meter_configuration is None
        ):
            raise ValueError("metadata reconciliation requires a full meter configuration")
        if reconcile_stale_metadata and offset_operation is not None:
            raise ValueError("metadata reconciliation is only for ordinary configuration")
        record_fingerprint = (
            await self._persistence.async_get_meter_record_fingerprint(mac)
            if reconcile_stale_metadata else None
        )
        if meter_configuration is not None:
            if not isinstance(meter_configuration, StoredMeterConfiguration):
                raise TypeError("meter configuration must be StoredMeterConfiguration")
            proposed_sha256 = sha256(plan.proposed_content.encode()).hexdigest()
            if meter_configuration.config_sha256 != proposed_sha256:
                raise ValueError("meter configuration does not match mutation plan")
            request = MeterConfigurationRequest(
                meter_configuration.meter,
                meter_configuration.channels,
                meter_configuration.default_totals,
                (),
                meter_configuration.aggregates,
                meter_configuration.power_quality,
                meter_configuration.status_fields,
                meter_configuration.multi_reference_preparation_acknowledged,
            )
            candidate_ids = {
                item.candidate_id for item in automatic_total_candidates(request)
            }
            request = replace(
                request,
                automatic_totals=tuple(
                    item
                    for item in meter_configuration.automatic_totals
                    if item.candidate_id in candidate_ids
                ),
            )
            request = replace(request, totals_change_intent=totals_change_intent)
            if totals_change_intent != TotalsChangeIntent():
                current = MeterConfigurationInventory.from_document(
                    "transaction",
                    ESPHomeConfigDocument.parse(source_snapshot.content),
                    topology,
                    CTPresetCatalog.load(),
                    VoltageTransformerCatalog.load(),
                    source_snapshot.sha256,
                    stored_configuration=await self._persistence.async_get_meter_configuration(
                        mac
                    ),
                )
                current.validate_totals_change(request)
                native_visibility_resolved = current.native_visibility_resolved
                meter_configuration = replace(
                    meter_configuration,
                    totals_managed=current.totals_managed,
                    totals_migration=TotalsMigrationRecord(
                        current.totals_parent_review_required,
                        current.legacy_parent_links,
                        current.native_visibility_confirmation_required,
                    ),
                )
            document = ESPHomeConfigDocument.parse(plan.proposed_content)
            expected = expected_meter_entity_evidence(
                request, topology, document=document,
                native_visibility_resolved=native_visibility_resolved,
            )
            managed_blocks = document.managed_blocks
            expected_aggregate_sensor_entities = (
                expected.aggregate_sensor_entities
                if "aggregates" in managed_blocks
                else expected.native_sensor_entities
                | expected.source_owned_sensor_entities
            )
            expected_sensor_entities = expected_aggregate_sensor_entities
            if "voltage_references" in managed_blocks:
                expected_sensor_entities |= (
                    expected.sensor_entities - expected.aggregate_sensor_entities
                )
            _validate_expected_sensor_entities(expected_sensor_entities)
            _validate_expected_sensor_entities(expected_aggregate_sensor_entities)
            selections = ()
        else:
            merged = {
                selection.channel: selection
                for selection in await self._persistence.async_get_ct_selections(mac)
                if selection.config_sha256 == source_snapshot.sha256
            }
            merged.update({selection.channel: selection for selection in selections})
            selections = tuple(merged[channel] for channel in sorted(merged))
        transaction = _ConfigTransaction(
            transaction_id,
            self._clock() + self._confirmation_ttl,
            mac,
            topology,
            plan.source_sha256,
            plan.changes,
            _safe_source_diff(source_snapshot.content, plan.proposed_content),
            plan,
            source_snapshot.content,
            meter_configuration,
            expected_sensor_entities,
            expected_aggregate_sensor_entities,
            _legacy_ct_selections=selections,
            meter_record=_trusted_meter_record(mac, topology, source_snapshot),
            meter_record_fingerprint=record_fingerprint,
            totals_change_intent=totals_change_intent,
            offset_preparation=offset_preparation,
            offset_finalization=offset_finalization,
            preparation_guard=preparation_guard,
            purpose="offset_preparation" if offset_preparation is not None else "offset_finalization" if offset_finalization is not None else "install_configuration",
        )
        self.sessions._register_transaction(transaction.transaction_id, transaction)
        return _status(transaction)

    async def async_preview_calibrated_gains(
        self,
        mac: str,
        topology: MeterTopology,
        verification_id: str,
        requested_channels: tuple[CTChangeRequest, ...] = (),
        calibrated_current_channels: frozenset[int] = frozenset(),
        *,
        package_options: Mapping[str, Any] | None = None,
        offset_record: OffsetRecoveryRecord | None = None,
        offset_session_id: str | None = None,
        offset_generation: int | None = None,
        preparation_guard: Callable[[], None] | None = None,
    ) -> TransactionStatus:
        """Re-read YAML and open the normal reviewed transaction for final gains."""
        mac = canonical_mac(mac)
        lease = await self.sessions.async_acquire_config(mac)
        transaction: _ConfigTransaction | None = None
        try:
            verified = await self._persistence.async_get_verified_calibration(mac)
            if verified is None or verified.verification_id != verification_id:
                raise ConfigMutationError(
                    "request does not identify the current verified calibration"
                )
            if verified.mac != mac:
                raise ConfigMutationError(
                    "verified calibration belongs to another device"
                )
            if verified.has_offset_calibration:
                raise ConfigMutationError(
                    "YAML handoff is unavailable; offset calibration remains saved "
                    "in flash"
                )
            if (
                not verified.source_handoff_available
                or verified.config_filename is None
                or verified.config_sha256 is None
            ):
                raise ConfigMutationError("verified calibration has already been used")
            snapshot = await self._device_builder.async_get_config(
                verified.config_filename
            )
            document = ESPHomeConfigDocument.parse(snapshot.content)
            snapshot = replace(
                snapshot,
                configuration_authoritative=(
                    not document.unresolved_package_sources
                    and (not document.package_references or package_graph_owner_is_official(document))
                ),
            )
            stored_configuration = await self._persistence.async_get_meter_configuration(
                mac
            )
            trusted_voltage_fingerprint = verified_voltage_reference_fingerprint(
                document,
                topology,
                stored_configuration,
            )
            try:
                current_voltage_fingerprint = voltage_reference_topology_from_config(
                    document,
                    topology,
                    trusted_fingerprint=trusted_voltage_fingerprint,
                ).fingerprint
            except ValueError as error:
                if trusted_voltage_fingerprint is not None:
                    raise ConfigMutationError(
                        "verified calibration topology does not match target"
                    ) from error
                current_voltage_fingerprint = voltage_reference_fingerprint_for_meter(
                    topology
                )
            if (
                verified.topology_addon_count != topology.addon_count
                or verified.topology_project_name != topology.project_name
                or verified.topology_connection_type != topology.connection_type
                or verified.topology_voltage_fingerprint != current_voltage_fingerprint
            ):
                raise ConfigMutationError(
                    "verified calibration topology does not match target"
                )
            plan = build_calibrated_gain_mutation(
                snapshot,
                topology,
                verified,
                requested_channels,
                calibrated_current_channels,
                package_options=package_options,
                trusted_voltage_fingerprint=trusted_voltage_fingerprint,
            )
            finalization = None
            if offset_record is not None:
                if (
                    self._offset_recovery is None
                    or offset_session_id is None
                    or offset_generation is None
                ):
                    raise ConfigMutationError("offset finalization context is absent")
                gain_plan = plan
                plan = self._offset_recovery.build_finalization_plan(
                    offset_record, snapshot, gain_plan=gain_plan
                )
                finalization = await self._offset_recovery.async_review_finalization(
                    lease,
                    offset_record,
                    snapshot,
                    plan,
                    offset_session_id,
                    offset_generation,
                    gain_plan=gain_plan,
                    verification_id=verification_id,
                )
            selections: tuple[StoredCTSelection, ...] = ()
            meter_configuration: StoredMeterConfiguration | None = None
            expected_sensor_entities: frozenset[tuple[str, str]] = frozenset()
            expected_aggregate_sensor_entities: frozenset[tuple[str, str]] = frozenset()
            has_stored_configuration = (
                stored_configuration is not None
                and stored_configuration.config_sha256 == snapshot.sha256
            )
            native_visibility_resolved = None
            channels: tuple[ChannelSettings, ...] = (
                _channels_with_requests(
                    stored_configuration.channels, requested_channels
                )
                if has_stored_configuration and stored_configuration is not None
                else ()
            )
            selection_channels: tuple[ChannelSettings | CTChangeRequest, ...] = (
                channels if channels else requested_channels
            )
            if selection_channels:
                proposed_sha256 = sha256(plan.proposed_content.encode()).hexdigest()
                try:
                    selections = _selections_from_document(
                        plan.proposed_content,
                        topology,
                        proposed_sha256,
                        selection_channels,
                    )
                except ValueError:
                    if requested_channels:
                        raise
                else:
                    if has_stored_configuration and stored_configuration is not None:
                        current = MeterConfigurationInventory.from_document(
                            "calibration", document, topology, CTPresetCatalog.load(),
                            VoltageTransformerCatalog.load(), snapshot.sha256,
                            stored_configuration=stored_configuration,
                        )
                        native_visibility_resolved = current.native_visibility_resolved
                        options = package_options_from_document(
                            ESPHomeConfigDocument.parse(plan.proposed_content), topology
                        )
                        defaults = stored_configuration.default_totals
                        if not stored_configuration.totals_managed or (
                            stored_configuration.totals_migration is not None
                            and stored_configuration.totals_migration.native_visibility_confirmation_required
                        ):
                            normalized = _source_normalized_default_totals(
                                document, topology
                            )
                            if normalized is not None:
                                defaults = normalized
                            elif (
                                stored_configuration.totals_migration is not None
                                and stored_configuration.totals_migration.native_visibility_confirmation_required
                            ):
                                raise ConfigMutationError(
                                    "native total visibility must be confirmed before calibration replay"
                                )
                        meter_configuration = replace(
                            stored_configuration,
                            config_sha256=proposed_sha256,
                            channels=channels,
                            default_totals=defaults,
                            power_quality=options["power_quality"],
                            status_fields=options["status_fields"],
                            ct_selections=selections,
                        )
            status = await self.async_preview(
                mac,
                topology,
                plan,
                snapshot,
                selections,
                meter_configuration=meter_configuration,
                native_visibility_resolved=native_visibility_resolved,
                expected_sensor_entities=expected_sensor_entities,
                expected_aggregate_sensor_entities=expected_aggregate_sensor_entities,
                offset_finalization=finalization,
                preparation_guard=preparation_guard,
            )
            transaction = self._transaction(status.transaction_id)
            transaction.verification_id = verification_id
            if finalization is None:
                transaction.purpose = "save_calibration"
            transaction.reservation_release = lambda: (
                self._persistence.async_release_verified_calibration(
                    mac, verification_id, transaction.transaction_id
                )
            )
            async with _operation(transaction):
                if not await self._claim_verified_calibration(transaction):
                    self._finish(transaction, ConfigTransactionState.FAILED)
                    raise ConfigMutationError(
                        "verified calibration has already been used"
                    )
            return _status(transaction)
        except BaseException as error:
            if transaction is not None and not transaction.closed:
                cleanup_error: BaseException | None = None
                try:
                    await transaction.async_release_reservation()
                except BaseException as release_error:  # noqa: BLE001 - preserve cause
                    cleanup_error = release_error
                if not transaction.reservation_claimed:
                    self._finish(transaction, ConfigTransactionState.FAILED)
                if cleanup_error is not None and cleanup_error is not error:
                    error.add_note(
                        "exact reservation release reconciliation also failed with "
                        f"{type(cleanup_error).__name__}"
                    )
            raise
        finally:
            lease.release()

    def status(self, transaction_id: str) -> TransactionStatus:
        """Return only the safe DTO for a live transaction."""
        return _status(self._transaction(transaction_id))

    async def async_abandon(self, transaction_id: str) -> TransactionStatus:
        """Abandon a preview or a safe ordinary install retry."""
        transaction = self._transaction(transaction_id)
        async with _operation(transaction):
            retryable = (
                transaction.purpose == "install_configuration"
                and transaction.state
                is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
                and TransactionProgress.OTA_ATTEMPTED in transaction.progress
                and any(
                    code in transaction.evidence
                    for code in (
                        TransactionEvidenceCode.UPLOAD_OUTCOME_UNKNOWN,
                        TransactionEvidenceCode.RECONNECT_UNAVAILABLE,
                        TransactionEvidenceCode.ENTITY_MISMATCH,
                        TransactionEvidenceCode.SENSOR_COUNT_MISMATCH,
                        TransactionEvidenceCode.METER_COMMUNICATION_FAILED,
                        TransactionEvidenceCode.PERSISTENCE_FAILED,
                        TransactionEvidenceCode.SOURCE_CHANGED,
                    )
                )
            )
            if transaction.state is ConfigTransactionState.PREVIEWED:
                await transaction.async_release_reservation()
            elif retryable:
                await self._clear_install_checkpoint(transaction)
            else:
                raise RuntimeError(
                    "only an unconfirmed preview or post-upload install retry "
                    "can be abandoned"
                )
            return self._finish(
                transaction,
                ConfigTransactionState.FAILED,
                TransactionEvidenceCode.CANCELLED,
            )

    async def async_confirm_write(
        self, transaction_id: str, confirmed_by_admin_user_id: str
    ) -> TransactionStatus:
        """Write and validate after the first administrator confirmation."""
        _require_confirmation(confirmed_by_admin_user_id)
        transaction = self._transaction(transaction_id)
        async with _operation(transaction):
            if transaction.state is not ConfigTransactionState.PREVIEWED:
                raise RuntimeError(
                    "write confirmation is not legal in the current state"
                )
            transaction.lease = await self.sessions.async_acquire_config(
                transaction.mac
            )
            try:
                verification_current = (
                    transaction.verification_id is None
                    or await self._persistence.async_revalidate_verified_calibration(
                        transaction.mac,
                        transaction.verification_id,
                        transaction.transaction_id,
                    )
                )
            except BaseException as error:
                try:
                    await transaction.async_release_reservation()
                finally:
                    if not transaction.reservation_claimed:
                        self._finish(
                            transaction,
                            ConfigTransactionState.FAILED,
                            (
                                TransactionEvidenceCode.CANCELLED
                                if isinstance(error, asyncio.CancelledError)
                                else TransactionEvidenceCode.SOURCE_CHANGED
                            ),
                        )
                raise
            if not verification_current:
                try:
                    await transaction.async_release_reservation()
                finally:
                    if not transaction.reservation_claimed:
                        self._finish(
                            transaction,
                            ConfigTransactionState.FAILED,
                            TransactionEvidenceCode.SOURCE_CHANGED,
                        )
                raise ConfigMutationError("verified calibration preview was superseded")
            await self._check_configuration_source(transaction, proposed=False)
            plan, prior_content = _sensitive(transaction)
            if (
                transaction.purpose == "install_configuration"
                and plan.proposed_content == prior_content
            ):
                try:
                    saved, cancelled = await self._drain_persistence_commit(
                        transaction, self._persist_configuration_metadata(transaction, plan)
                    )
                except asyncio.CancelledError:
                    self._finish(
                        transaction, ConfigTransactionState.FAILED,
                        TransactionEvidenceCode.PERSISTENCE_FAILED,
                    )
                    raise
                except Exception:  # noqa: BLE001 - storage failure must not imply firmware installation
                    return self._finish(
                        transaction, ConfigTransactionState.FAILED,
                        TransactionEvidenceCode.PERSISTENCE_FAILED,
                    )
                if not saved:
                    return self._finish(
                        transaction, ConfigTransactionState.FAILED,
                        TransactionEvidenceCode.PERSISTENCE_FAILED,
                    )
                _progress(transaction, TransactionProgress.METADATA_PERSISTED)
                status = self._finish(transaction, ConfigTransactionState.VERIFIED)
                if cancelled:
                    raise asyncio.CancelledError
                return status
            transaction.state = ConfigTransactionState.WRITE_CONFIRMED
            snapshot = ESPHomeConfigSnapshot(
                plan.configuration, prior_content, transaction.source_sha256
            )
            transaction.write_started = True
            try:
                await self._device_builder.async_update_config(
                    snapshot, plan.proposed_content
                )
            except ConfigChangedError as error:
                transaction.write_started = False
                try:
                    await transaction.async_release_reservation()
                except BaseException as cleanup_error:  # noqa: BLE001 - preserve conflict
                    error.add_note(
                        "exact reservation release also failed with "
                        f"{type(cleanup_error).__name__}"
                    )
                if not transaction.reservation_claimed:
                    self._finish(
                        transaction,
                        ConfigTransactionState.FAILED,
                        TransactionEvidenceCode.SOURCE_CHANGED,
                    )
                raise
            except asyncio.CancelledError:
                await self._drain_uncertain_update(
                    transaction, TransactionEvidenceCode.CANCELLED
                )
                raise
            except Exception:
                return await self._drain_uncertain_update(
                    transaction, TransactionEvidenceCode.WRITE_FAILED
                )
                raise
            transaction.state = ConfigTransactionState.WRITTEN
            _progress(transaction, TransactionProgress.CONFIG_WRITTEN)
            self.publish_status(_status(transaction))
            try:
                validation = await self._device_builder.async_validate(
                    plan.configuration
                )
            except asyncio.CancelledError:
                await self._rollback_after_cancellation(transaction)
                raise
            except Exception:  # noqa: BLE001 - external validation boundary
                transaction.validation_detail = ValidationDetail(None, None, None, 0, 0)
                transaction.failure = TransactionFailure(
                    TransactionFailureStage.VALIDATING,
                    TransactionFailureReason.UNKNOWN,
                )
                return await self._rollback_locked(
                    transaction, TransactionEvidenceCode.VALIDATION_UNAVAILABLE
                )
            if not validation.success:
                transaction.validation_detail = _validation_detail(validation)
                transaction.failure = _job_failure(
                    TransactionFailureStage.VALIDATING,
                    validation,
                    TransactionFailureReason.VALIDATION_REJECTED,
                    plan.proposed_content,
                )
                return await self._rollback_locked(
                    transaction, TransactionEvidenceCode.VALIDATION_FAILED
                )
            transaction.state = ConfigTransactionState.VALIDATED
            _progress(transaction, TransactionProgress.CONFIG_VALIDATED)
            self._refresh_deadline(transaction)
            self.publish_status(_status(transaction))
            return _status(transaction)

    async def _claim_verified_calibration(
        self, transaction: _ConfigTransaction
    ) -> bool:
        """Own a claim through its atomic result and preserve caller cancellation."""
        if transaction.verification_id is None:
            raise RuntimeError("verified calibration ID is absent")
        transaction.reservation_claimed = True
        claim = asyncio.create_task(
            self._persistence.async_claim_verified_calibration(
                transaction.mac,
                transaction.verification_id,
                transaction.transaction_id,
            )
        )
        cancelled = False
        while not claim.done():
            try:
                await asyncio.shield(claim)
            except asyncio.CancelledError:
                cancelled = True
        try:
            claimed = claim.result()
        except BaseException as error:
            if cancelled and not isinstance(error, asyncio.CancelledError):
                cancellation = asyncio.CancelledError()
                cancellation.add_note(
                    f"claim completion also failed with {type(error).__name__}"
                )
                raise cancellation from error
            raise
        transaction.reservation_claimed = claimed
        if cancelled:
            raise asyncio.CancelledError
        return claimed

    async def _drain_uncertain_update(
        self,
        transaction: _ConfigTransaction,
        cause: TransactionEvidenceCode,
    ) -> TransactionStatus:
        """Finish reconciliation even when the initiating caller is cancelled."""
        cleanup = asyncio.create_task(
            self._reconcile_uncertain_update(transaction, cause)
        )
        transaction.active_tasks.add(cleanup)
        try:
            while not cleanup.done():
                try:
                    await asyncio.shield(cleanup)
                except asyncio.CancelledError:
                    continue
            return cleanup.result()
        finally:
            transaction.active_tasks.discard(cleanup)

    async def _reconcile_uncertain_update(
        self,
        transaction: _ConfigTransaction,
        cause: TransactionEvidenceCode,
    ) -> TransactionStatus:
        plan, _ = _sensitive(transaction)
        _evidence(transaction, cause)
        try:
            async with asyncio.timeout(self._reconciliation_timeout):
                await self._assert_source_owner(transaction, plan.configuration)
                current = await self._device_builder.async_get_config(
                    plan.configuration
                )
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - uncertainty must remain recoverable
            return self._retain_write_recovery(transaction)
        if transaction.closed:
            return _status(transaction)
        if current.sha256 == transaction.source_sha256:
            return self._finish(
                transaction,
                ConfigTransactionState.FAILED,
                TransactionEvidenceCode.WRITE_NOT_APPLIED,
            )
        proposed_sha256 = sha256(plan.proposed_content.encode()).hexdigest()
        if current.sha256 == proposed_sha256:
            return await self._rollback_locked(
                transaction, expected_current_sha256=proposed_sha256
            )
        return self._retain_write_recovery(transaction)

    def _retain_write_recovery(
        self,
        transaction: _ConfigTransaction,
    ) -> TransactionStatus:
        if transaction.closed:
            return _status(transaction)
        if transaction.recovered:
            return self._retain_install_retry(transaction, TransactionEvidenceCode.RECONNECT_UNAVAILABLE)
        if TransactionProgress.OTA_ATTEMPTED in transaction.progress:
            return self._retain_install_retry(transaction, TransactionEvidenceCode.SOURCE_CHANGED)
        transaction.state = ConfigTransactionState.FAILED
        transaction.rollback_available = (
            transaction.plan is not None and transaction.prior_content is not None
            and TransactionProgress.OTA_ATTEMPTED not in transaction.progress
        )
        self._refresh_deadline(transaction)
        _evidence(transaction, TransactionEvidenceCode.WRITE_RECOVERY_REQUIRED)
        status = _status(transaction)
        self.publish_status(status)
        return status

    async def async_compile(self, transaction_id: str) -> TransactionStatus:
        """Compile one valid edit; concurrent/replayed calls cannot claim it twice."""
        transaction = self._transaction(transaction_id)
        async with _operation(transaction):
            return await self._compile_locked(transaction)

    async def _compile_locked(
        self, transaction: _ConfigTransaction
    ) -> TransactionStatus:
        if transaction.state is not ConfigTransactionState.VALIDATED:
            raise RuntimeError("compile is not legal in the current state")
        plan, _ = _sensitive(transaction)
        await self._check_configuration_source(transaction, proposed=True)
        transaction.upload_progress.clear()
        self.publish_status(_status(transaction))
        try:
            result = await self._device_builder.async_compile(
                plan.configuration,
                lambda update: self._publish_upload_progress(transaction, update),
            )
        except asyncio.CancelledError:
            await self._rollback_after_cancellation(transaction)
            raise
        except Exception:  # noqa: BLE001 - external job boundary
            result = None
        if result is None or not result.success:
            transaction.state = ConfigTransactionState.FAILED
            transaction.rollback_available = True
            _evidence(transaction, TransactionEvidenceCode.COMPILE_FAILED)
            transaction.failure = _job_failure(
                TransactionFailureStage.BUILDING, result, TransactionFailureReason.COMPILE_REJECTED,
                plan.proposed_content,
            )
            status = _status(transaction)
            self.publish_status(status)
            return status
        await self._check_configuration_source(transaction, proposed=True)
        transaction.upload_progress.clear()
        transaction.state = ConfigTransactionState.COMPILED
        _progress(transaction, TransactionProgress.FIRMWARE_COMPILED)
        transaction.state = ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        self._refresh_deadline(transaction)
        self.publish_status(_status(transaction))
        return _status(transaction)

    async def async_confirm_install(
        self, transaction_id: str, confirmed_by_admin_user_id: str
    ) -> TransactionStatus:
        """Run OTA only after the second confirmation, then verify and persist."""
        _require_confirmation(confirmed_by_admin_user_id)
        transaction = self._transaction(transaction_id)
        async with _operation(transaction):
            if (
                transaction.state
                is not ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
            ):
                raise RuntimeError(
                    "install confirmation is not legal in the current state"
                )
            if TransactionProgress.OTA_ATTEMPTED in transaction.progress:
                if transaction.recovered:
                    source = await self._device_builder.async_get_config(
                        _meter_record(transaction).config_filename  # type: ignore[arg-type]
                    )
                    if not self._adopt_recovered_source(transaction, source):
                        return self._retain_install_retry(
                            transaction, TransactionEvidenceCode.SOURCE_CHANGED
                        )
                await self._check_configuration_source(transaction, proposed=True)
                transaction.evidence[:] = [
                    code
                    for code in transaction.evidence
                    if code not in _RETRYABLE_INSTALL_EVIDENCE
                    and code not in (
                        TransactionEvidenceCode.SOURCE_CHANGED,
                        TransactionEvidenceCode.UPLOAD_FAILED,
                        TransactionEvidenceCode.IDENTITY_MISMATCH,
                        TransactionEvidenceCode.TOPOLOGY_MISMATCH,
                    )
                ]
                if TransactionProgress.OTA_UPLOADED in transaction.progress:
                    return await self._verify_existing_upload_locked(transaction)
                return await self._upload_locked(transaction)
            if transaction.verification_id is not None:
                verified = await self._persistence.async_get_verified_calibration(
                    transaction.mac
                )
                if (
                    verified is not None
                    and verified.verification_id == transaction.verification_id
                    and verified.has_offset_calibration
                ):
                    raise RuntimeError(
                        "YAML handoff is unavailable; offset calibration remains "
                        "saved in flash"
                    )
            await self._check_configuration_source(transaction, proposed=True)
            try:
                # OTA can succeed even when its response or later verification fails.
                fingerprint, cancelled = await self._drain_persistence_commit(
                    transaction,
                    self._persistence.async_revoke_installed_calibration(
                        transaction.mac,
                        expected_record_fingerprint=transaction.meter_record_fingerprint,
                    ),
                )
                transaction.meter_record_fingerprint = fingerprint
                if cancelled:
                    raise asyncio.CancelledError
            except asyncio.CancelledError:
                self._finish(
                    transaction,
                    ConfigTransactionState.FAILED,
                    TransactionEvidenceCode.CANCELLED,
                )
                raise
            except Exception:  # noqa: BLE001 - failed revocation must prevent OTA
                return self._finish(
                    transaction,
                    ConfigTransactionState.FAILED,
                    TransactionEvidenceCode.PERSISTENCE_FAILED,
                )
            finally:
                transaction.persistence_commit_started = False
            transaction.upload_progress.clear()
            transaction.evidence[:] = [
                code
                for code in transaction.evidence
                if code not in _RETRYABLE_INSTALL_EVIDENCE
            ]
            transaction.aggregate_entity_mismatch = False
            transaction.communication_failed_cs_pins = ()
            transaction.state = ConfigTransactionState.INSTALLING
            self.publish_status(_status(transaction))
            if transaction.offset_preparation is None:
                try:
                    _, cancelled = await self._drain_persistence_commit(
                        transaction,
                        self._persistence.async_save_install_recovery(
                            transaction.mac, transaction.transaction_id,
                            _install_checkpoint(transaction),
                        ),
                    )
                    transaction.checkpoint_saved = True
                    if cancelled:
                        raise asyncio.CancelledError
                except asyncio.CancelledError:
                    await self._drain_persistence_commit(transaction, self._clear_install_checkpoint(transaction))
                    self._finish(transaction, ConfigTransactionState.FAILED, TransactionEvidenceCode.CANCELLED)
                    raise
                except Exception:  # noqa: BLE001 - durable recovery must precede OTA
                    return self._finish(transaction, ConfigTransactionState.FAILED,
                                        TransactionEvidenceCode.PERSISTENCE_FAILED)
                finally:
                    transaction.persistence_commit_started = False
            await self._check_configuration_source(transaction, proposed=True)
            if self.sessions.unloading:
                # A protected checkpoint save may have drained during teardown.
                return await self._rollback_locked(transaction, TransactionEvidenceCode.CANCELLED)
            return await self._upload_locked(transaction)

    async def _upload_locked(self, transaction: _ConfigTransaction) -> TransactionStatus:
        """Run or explicitly retry an OTA whose prior outcome is unknown."""
        plan, _ = _sensitive(transaction)
        transaction.upload_progress.clear()
        transaction.state = ConfigTransactionState.INSTALLING
        transaction.rollback_available = False
        self.publish_status(_status(transaction))
        _progress(transaction, TransactionProgress.OTA_ATTEMPTED)
        try:
            result = await self._device_builder.async_upload(
                plan.configuration,
                lambda update: self._publish_upload_progress(transaction, update),
            )
        except asyncio.CancelledError:
            self._retain_install_retry(transaction, TransactionEvidenceCode.UPLOAD_OUTCOME_UNKNOWN)
            raise
        except Exception:  # noqa: BLE001 - external transport boundary
            result = None
        if result is None or not result.success and result.code is None:
            return self._retain_install_retry(transaction, TransactionEvidenceCode.UPLOAD_OUTCOME_UNKNOWN)
        if not result.success:
            transaction.failure = _job_failure(
                TransactionFailureStage.INSTALLING, result, TransactionFailureReason.UPLOAD_FAILED,
                plan.proposed_content,
            )
            return await self._finish_terminal_install_failure(
                transaction, TransactionEvidenceCode.UPLOAD_FAILED
            )
        _progress(transaction, TransactionProgress.OTA_UPLOADED)
        if transaction.checkpoint_saved:
            try:
                _, cancelled = await self._drain_persistence_commit(
                    transaction,
                    self._persistence.async_save_install_recovery(
                        transaction.mac, transaction.transaction_id,
                        _install_checkpoint(transaction),
                    ),
                )
            except asyncio.CancelledError:
                self._retain_install_retry(transaction, TransactionEvidenceCode.PERSISTENCE_FAILED)
                raise
            except Exception:  # noqa: BLE001 - recovery must retain acknowledged upload
                return self._retain_install_retry(transaction, TransactionEvidenceCode.PERSISTENCE_FAILED)
            finally:
                transaction.persistence_commit_started = False
            if cancelled:
                self._retain_install_retry(transaction, TransactionEvidenceCode.RECONNECT_UNAVAILABLE)
                raise asyncio.CancelledError
        return await self._verify_existing_upload_locked(transaction)

    async def _verify_existing_upload_locked(
        self, transaction: _ConfigTransaction
    ) -> TransactionStatus:
        plan, _ = _sensitive(transaction)
        transaction.failure = None
        transaction.aggregate_entity_mismatch = False
        transaction.communication_failed_cs_pins = ()
        transaction.state = ConfigTransactionState.RECONNECTING
        self.publish_status(_status(transaction))
        error: TransactionEvidenceCode | None = None
        deadline = self._clock() + self._reconnect_timeout
        attempt = 0
        try:
            while (remaining := deadline - self._clock()) > 0:
                transaction.aggregate_entity_mismatch = False
                try:
                    target_instance_ids = (
                        frozenset(transaction.offset_preparation.targets)
                        if transaction.offset_preparation is not None
                        else frozenset(transaction.offset_finalization.targets)
                        if transaction.offset_finalization is not None
                        else None
                    )
                    async with asyncio.timeout(remaining):
                        if target_instance_ids is None:
                            verification = await self._verifier.async_verify(
                                transaction.mac
                            )
                        else:
                            verification = await self._verifier.async_verify(
                                transaction.mac,
                                expected_instance_ids=target_instance_ids,
                            )
                except MeterCommunicationError as communication_error:
                    transaction.communication_failed_cs_pins = communication_error.cs_pins
                    return self._retain_install_retry(
                        transaction, TransactionEvidenceCode.METER_COMMUNICATION_FAILED
                    )
                except Exception:  # noqa: BLE001 - external verifier boundary
                    error = TransactionEvidenceCode.RECONNECT_UNAVAILABLE
                else:
                    error = _verify_reconnect(transaction, verification)
                if error is None or error not in _RETRYABLE_INSTALL_EVIDENCE:
                    break
                delay = min(
                    self._reconnect_backoff_initial * (2**attempt),
                    5.0,
                    max(0.0, deadline - self._clock()),
                )
                attempt += 1
                if delay:
                    await asyncio.sleep(delay)
        except asyncio.CancelledError:
            self._retain_install_retry(transaction, TransactionEvidenceCode.RECONNECT_UNAVAILABLE)
            raise
        if error is not None:
            if error in _RETRYABLE_INSTALL_EVIDENCE:
                return self._retain_install_retry(transaction, error)
            transaction.failure = TransactionFailure(
                TransactionFailureStage.VERIFYING_METER,
                TransactionFailureReason.UNKNOWN,
            )
            return await self._finish_terminal_install_failure(transaction, error)
        _progress(transaction, TransactionProgress.DEVICE_VERIFIED)
        self.publish_status(_status(transaction))
        try:
            installed, cancelled = await self._drain_persistence_commit(
                transaction, self._persist_verified_metadata(transaction, plan)
            )
        except asyncio.CancelledError:
            self._retain_install_retry(transaction, TransactionEvidenceCode.PERSISTENCE_FAILED)
            raise
        except Exception:  # noqa: BLE001 - external storage boundary
            return self._persistence_failure_status(transaction)
        if not installed:
            status = self._persistence_failure_status(transaction)
            if cancelled:
                raise asyncio.CancelledError
            return status
        if transaction.offset_preparation is not None or transaction.offset_finalization is not None:
            revoked = cancelled and transaction.offset_preparation is not None
            if transaction.preparation_guard is not None:
                try:
                    transaction.preparation_guard()
                except Exception:  # noqa: BLE001 - stale workflow claim revokes authority
                    revoked = True
            if revoked:

                async def revoke_receipt() -> bool:
                    assert (
                        self._offset_recovery is not None
                        and transaction.lease is not None
                    )
                    if transaction.offset_finalization is not None:
                        await self._offset_recovery.async_cancel_finalization(
                            transaction.lease, transaction.offset_finalization
                        )
                    else:
                        assert transaction.offset_preparation is not None
                        await self._offset_recovery.async_cancel(
                            transaction.lease, transaction.offset_preparation
                        )
                    return True

                try:
                    await self._drain_persistence_commit(
                        transaction, revoke_receipt()
                    )
                finally:
                    status = self._finish(
                        transaction,
                        ConfigTransactionState.FAILED,
                        TransactionEvidenceCode.CANCELLED,
                    )
                if cancelled:
                    raise asyncio.CancelledError
                return status
        _progress(transaction, TransactionProgress.METADATA_PERSISTED)
        try:
            _, cleanup_cancelled = await self._drain_persistence_commit(
                transaction, self._clear_install_checkpoint(transaction)
            )
            cancelled |= cleanup_cancelled
        except asyncio.CancelledError:
            self._retain_install_retry(transaction, TransactionEvidenceCode.PERSISTENCE_FAILED)
            raise
        except Exception:  # noqa: BLE001 - retain idempotent completion after cleanup failure
            return self._retain_install_retry(transaction, TransactionEvidenceCode.PERSISTENCE_FAILED)
        status = self._finish(transaction, ConfigTransactionState.VERIFIED)
        if cancelled:
            raise asyncio.CancelledError
        return status

    async def _persist_verified_metadata(
        self, transaction: _ConfigTransaction, plan: ConfigMutationPlan
    ) -> bool:
        installed = await self._persist_configuration_metadata(transaction, plan)
        if installed and transaction.offset_finalization is not None:
            await self._check_configuration_source(transaction, proposed=True)
            assert self._offset_recovery is not None and transaction.lease is not None
            await self._offset_recovery.async_mark_final_installed(
                transaction.lease, transaction.offset_finalization
            )
            try:
                await self._check_configuration_source(
                    transaction, proposed=True, final_installed=True
                )
            except Exception, asyncio.CancelledError:
                await self._offset_recovery.async_cancel_finalization(
                    transaction.lease, transaction.offset_finalization
                )
                raise
        return installed

    async def _persist_configuration_metadata(
        self, transaction: _ConfigTransaction, plan: ConfigMutationPlan
    ) -> bool:
        """Commit only post-reconnect metadata, including its exact source CAS."""
        await self._check_configuration_source(transaction, proposed=True)
        if transaction.offset_preparation is not None or (
            transaction.offset_finalization is not None
            and transaction.verification_id is None
        ):
            await self._persistence.async_advance_offset_configuration_source(
                transaction.mac,
                transaction.source_sha256,
                sha256(plan.proposed_content.encode()).hexdigest(),
                _meter_record(transaction),
            )
            await self._check_configuration_source(transaction, proposed=True)
            if transaction.offset_finalization is not None:
                return True
        if transaction.offset_preparation is not None:
            # Preparation is not final calibration metadata. Its private receipt is
            # committed only here, after the normal successful OTA/reconnect path.
            assert self._offset_recovery is not None and transaction.lease is not None
            await self._offset_recovery.async_mark_installed(
                transaction.lease, transaction.offset_preparation
            )
            return True
        if transaction.meter_configuration is not None:
            configuration = _configuration_to_persist(transaction, plan)
            if transaction.verification_id is None:
                await self._persistence.async_save_verified_meter_configuration(
                    transaction.mac,
                    transaction.source_sha256,
                    configuration,
                    _meter_record(transaction),
                    **({"expected_record_fingerprint": transaction.meter_record_fingerprint}
                       if transaction.meter_record_fingerprint is not None else {}),
                )
                return True
            return await self._persistence.async_save_verified_meter_configuration_and_mark_verified_calibration_installed(
                transaction.mac,
                transaction.source_sha256,
                configuration,
                transaction.verification_id,
                transaction.transaction_id,
                _meter_record(transaction),
            )
        selections = tuple(
            replace(
                selection,
                config_sha256=sha256(plan.proposed_content.encode()).hexdigest(),
            )
            for selection in transaction.selections
        )
        if transaction.verification_id is None:
            await self._persistence.async_save_verified_ct_selections(
                transaction.mac, selections
            )
            return True
        return await self._persistence.async_save_verified_ct_selections_and_mark_verified_calibration_installed(
            transaction.mac,
            transaction.source_sha256,
            sha256(plan.proposed_content.encode()).hexdigest(),
            _meter_record(transaction),
            selections,
            transaction.verification_id,
            transaction.transaction_id,
        )

    async def _check_configuration_source(
        self, transaction: _ConfigTransaction, *, proposed: bool, final_installed: bool = False
    ) -> None:
        preparation = transaction.offset_preparation or transaction.offset_finalization
        try:
            if transaction.preparation_guard is not None:
                transaction.preparation_guard()
            plan, prior = _sensitive(transaction)
            await self._assert_source_owner(transaction, plan.configuration)
            # Device Builder checks the original content immediately before writing.
            if preparation is None and not proposed:
                return
            if preparation is not None:
                if self._offset_recovery is None or transaction.lease is None:
                    raise ValueError("stock offset preparation is unavailable")
                if isinstance(preparation, StockOffsetFinalization):
                    if transaction.recovered:
                        current = await self._offset_recovery.async_load(transaction.lease)
                        final_installed = bool(current is not None and current.final_installed)
                    record = await self._offset_recovery.async_require_finalization(
                        transaction.lease, preparation, installed=final_installed,
                        require_confirmed=not transaction.recovered,
                    )
                    if preparation.verification_id != transaction.verification_id:
                        raise ValueError("finalization gain reservation changed")
                else:
                    record = await self._offset_recovery.async_require(
                        transaction.lease, preparation, installed=False
                    )
                if replace(record.topology, evidence=()) != replace(
                    transaction.topology, evidence=()
                ):
                    raise ValueError("stock offset topology changed")
            source = await self._device_builder.async_get_config(plan.configuration)
            content = plan.proposed_content if proposed else prior
            if (
                getattr(source, "configuration_authoritative", True) is not True
                or source.configuration != plan.configuration
                or source.content != content
                or source.sha256 != sha256(content.encode()).hexdigest()
            ):
                raise ValueError("stock offset preparation source changed")
            if transaction.preparation_guard is not None:
                transaction.preparation_guard()
        except BaseException as error:
            if transaction.write_started:
                _evidence(transaction, TransactionEvidenceCode.SOURCE_CHANGED)
                self._retain_write_recovery(transaction)
            else:
                try:
                    await transaction.async_release_reservation()
                finally:
                    if not transaction.reservation_claimed:
                        self._finish(
                            transaction,
                            ConfigTransactionState.FAILED,
                            TransactionEvidenceCode.SOURCE_CHANGED,
                        )
            if isinstance(error, Exception):
                raise ValueError(  # noqa: TRY004 - sanitize an external failure, not an invalid argument type
                    "stock offset preparation is stale or unavailable"
                    if preparation is not None
                    else "confirmed configuration source is stale or unavailable"
                ) from None
            raise

    async def _assert_source_owner(
        self, transaction: _ConfigTransaction, configuration: str,
    ) -> None:
        if self._verify_source_owner is not None:
            await self._verify_source_owner(transaction.mac, configuration)

    async def _drain_persistence_commit[T](
        self, transaction: _ConfigTransaction, commit: Coroutine[Any, Any, T]
    ) -> tuple[T, bool]:
        """Drain a started durable commit before reconciling caller cancellation."""
        transaction.persistence_commit_started = True
        task: asyncio.Task[T] = asyncio.create_task(commit)
        cancelled = False
        while not task.done():
            try:
                await asyncio.shield(task)
            except asyncio.CancelledError:
                cancelled = True
        try:
            return task.result(), cancelled
        except BaseException as error:
            if cancelled:
                cancellation = asyncio.CancelledError()
                cancellation.add_note(
                    f"persistence completion also failed with {type(error).__name__}"
                )
                raise cancellation from error
            raise

    def _publish_upload_progress(
        self, transaction: _ConfigTransaction, progress: JobProgress
    ) -> None:
        _upload_progress(transaction, progress)
        self.publish_status(_status(transaction))

    def _retain_install_retry(
        self,
        transaction: _ConfigTransaction,
        code: TransactionEvidenceCode,
    ) -> TransactionStatus:
        transaction.state = ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        persistence_failed = code is TransactionEvidenceCode.PERSISTENCE_FAILED
        transaction.rollback_available = (
            not persistence_failed and not transaction.recovered
            and TransactionProgress.OTA_ATTEMPTED not in transaction.progress
        )
        transaction.failure = None if persistence_failed else TransactionFailure(
            TransactionFailureStage.VERIFYING_METER,
            TransactionFailureReason.METER_COMMUNICATION_FAILED
            if code is TransactionEvidenceCode.METER_COMMUNICATION_FAILED
            else TransactionFailureReason.VERIFICATION_INCOMPLETE,
        )
        self._refresh_deadline(transaction)
        _evidence(transaction, code)
        status = _status(transaction)
        self.publish_status(status)
        return status

    def _persistence_failure_status(
        self, transaction: _ConfigTransaction
    ) -> TransactionStatus:
        if transaction.purpose == "offset_preparation" or (
            transaction.purpose == "offset_finalization"
            and TransactionEvidenceCode.SOURCE_CHANGED in transaction.evidence
        ):
            return self._finish(
                transaction,
                ConfigTransactionState.FAILED,
                TransactionEvidenceCode.PERSISTENCE_FAILED,
            )
        return self._retain_install_retry(
            transaction, TransactionEvidenceCode.PERSISTENCE_FAILED
        )

    async def async_restore_before_unload(self) -> None:
        """Restore outstanding local writes after operations drain, before losing YAML."""
        for transaction in self.sessions._transactions():
            if any(not task.done() for task in transaction.active_tasks):
                raise RollbackFailedError("configuration operation is still active")
            if (
                transaction.recovered
                or TransactionProgress.OTA_ATTEMPTED in transaction.progress
                or not (transaction.write_started or transaction.rollback_available)
            ):
                continue
            async with _operation(transaction):
                await self._rollback_locked(transaction)
                if not transaction.closed:
                    raise RollbackFailedError("configuration rollback requires attention")

    async def async_rollback(self, transaction_id: str) -> TransactionStatus:
        """Consume the one available rollback and restore through Device Builder once."""
        transaction = self._transaction(transaction_id)
        async with _operation(transaction):
            if (
                transaction.state
                not in {
                    ConfigTransactionState.FAILED,
                    ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED,
                }
                or not transaction.rollback_available
            ):
                raise RuntimeError("rollback is not available in the current state")
            return await self._rollback_locked(transaction)

    async def _rollback_locked(
        self,
        transaction: _ConfigTransaction,
        cause: TransactionEvidenceCode | None = None,
        *,
        expected_current_sha256: str | None = None,
    ) -> TransactionStatus:
        if transaction.recovered:
            raise RuntimeError("recovered installation cannot restore the original YAML")
        if TransactionProgress.OTA_ATTEMPTED in transaction.progress:
            raise RuntimeError("rollback is unavailable after an OTA attempt")
        transaction.rollback_available = False
        if cause is not None:
            _evidence(transaction, cause)
        plan, prior_content = _sensitive(transaction)
        expected_current_sha256 = (
            expected_current_sha256
            or sha256(plan.proposed_content.encode()).hexdigest()
        )
        final_state = ConfigTransactionState.ROLLED_BACK
        if TransactionProgress.CONFIG_RESTORED not in transaction.progress:
            try:
                # DeviceBuilder.async_restore_content owns restore plus exactly one validation.
                async with asyncio.timeout(self._reconciliation_timeout):
                    await self._assert_source_owner(transaction, plan.configuration)
                    await self._device_builder.async_restore_content(
                        plan.configuration,
                        prior_content,
                        expected_current_sha256=expected_current_sha256,
                    )
            except asyncio.CancelledError:
                _evidence(transaction, TransactionEvidenceCode.CANCELLED)
                self._retain_write_recovery(transaction)
                raise
            except ConfigChangedError as error:
                if not self.sessions.unloading or error.actual in (
                    expected_current_sha256, transaction.source_sha256,
                ):
                    return self._retain_write_recovery(transaction)
                # An external edit has already replaced our write.
                _evidence(transaction, TransactionEvidenceCode.SOURCE_CHANGED)
                final_state = ConfigTransactionState.FAILED
            except TimeoutError:
                return self._retain_write_recovery(transaction)
            except Exception as error:
                _evidence(transaction, TransactionEvidenceCode.ROLLBACK_FAILED)
                self._retain_write_recovery(transaction)
                raise RollbackFailedError("configuration rollback failed") from error
            else:
                _progress(transaction, TransactionProgress.CONFIG_RESTORED)
                self.publish_status(_status(transaction))
        transaction.write_started = False
        try:
            await transaction.async_release_reservation()
        except asyncio.CancelledError:
            if not transaction.reservation_claimed and not transaction.checkpoint_saved:
                self._finish(transaction, final_state)
            else:
                self._retain_write_recovery(transaction)
            raise
        except Exception as error:
            _evidence(transaction, TransactionEvidenceCode.ROLLBACK_FAILED)
            self._retain_write_recovery(transaction)
            raise RollbackFailedError("configuration rollback cleanup failed") from error
        if transaction.checkpoint_saved:
            try:
                await self._clear_install_checkpoint(transaction)
            except asyncio.CancelledError:
                self._retain_write_recovery(transaction)
                raise
            except Exception as error:
                _evidence(transaction, TransactionEvidenceCode.ROLLBACK_FAILED)
                self._retain_write_recovery(transaction)
                raise RollbackFailedError("configuration rollback cleanup failed") from error
        return self._finish(transaction, final_state)

    async def _rollback_after_cancellation(
        self, transaction: _ConfigTransaction
    ) -> None:
        try:
            await self._rollback_locked(
                transaction, TransactionEvidenceCode.VALIDATION_UNAVAILABLE
            )
        except RollbackFailedError:
            pass

    def _transaction(self, transaction_id: str) -> _ConfigTransaction:
        transaction = self.sessions._get_transaction(transaction_id)
        if not isinstance(transaction, _ConfigTransaction):
            raise KeyError("unknown configuration transaction")
        if self._clock() >= transaction.expires_at and not transaction.active_tasks:
            self._expire(transaction)
            raise KeyError("expired configuration transaction")
        return transaction

    def _refresh_deadline(self, transaction: _ConfigTransaction) -> None:
        transaction.expires_at = self._clock() + self._confirmation_ttl

    def _expire(self, transaction: _ConfigTransaction) -> None:
        """Refuse an expired handle and restore any write before an OTA attempt."""
        if (
            transaction.closed
            or transaction.expiry_cleanup_started
            or transaction.persistence_commit_started
            or transaction.active_tasks
        ):
            return
        recover_write = (
            not transaction.recovered
            and transaction.write_started
            and TransactionProgress.OTA_ATTEMPTED not in transaction.progress
        )
        transaction.state = ConfigTransactionState.FAILED
        if recover_write:
            transaction.rollback_available = True
            self._refresh_deadline(transaction)
            self.publish_status(_status(transaction))

            async def recover_then_settle() -> None:
                try:
                    async with _operation(transaction):
                        await self._rollback_locked(transaction)
                except RollbackFailedError, asyncio.CancelledError:
                    pass
                finally:
                    transaction.expiry_cleanup_started = False

            transaction.expiry_cleanup_started = True
            cleanup = asyncio.create_task(recover_then_settle())
            transaction.active_tasks.add(cleanup)
            cleanup.add_done_callback(transaction.active_tasks.discard)
            return
        self.publish_status(_status(transaction))
        if transaction.reservation_claimed and not transaction.write_started:
            _release(transaction)

            async def release_then_scrub() -> None:
                try:
                    await transaction.async_release_reservation()
                except BaseException:
                    _LOGGER.exception("configuration reservation release failed")
                    raise
                finally:
                    transaction.scrub()
                    self.sessions._remove_transaction(transaction.transaction_id)
                    self._subscribers.pop(transaction.transaction_id, None)

            transaction.expiry_cleanup_started = True
            cleanup = asyncio.create_task(release_then_scrub())
            transaction.active_tasks.add(cleanup)
            return
        _release(transaction)
        transaction.scrub()
        self.sessions._remove_transaction(transaction.transaction_id)
        self._subscribers.pop(transaction.transaction_id, None)

    def _finish(
        self,
        transaction: _ConfigTransaction,
        state: ConfigTransactionState,
        code: TransactionEvidenceCode | None = None,
    ) -> TransactionStatus:
        if transaction.closed:
            return _status(transaction)
        transaction.state = state
        transaction.rollback_available = False
        if code is not None:
            _evidence(transaction, code)
        status = _status(transaction)
        self.publish_status(status)
        _release(transaction)
        transaction.scrub()
        self.sessions._remove_transaction(transaction.transaction_id)
        return status


@asynccontextmanager
async def _operation(transaction: _ConfigTransaction) -> AsyncIterator[None]:
    task = asyncio.current_task()
    if task is None:
        raise RuntimeError("configuration transaction requires an asyncio task")
    transaction.active_tasks.add(task)
    try:
        async with transaction.operation_lock:
            yield
    finally:
        transaction.active_tasks.discard(task)


def _require_confirmation(user_id: str) -> None:
    if not user_id:
        raise PermissionError("administrator confirmation is required")


def _channels_with_requests(
    channels: tuple[ChannelSettings, ...], requests: tuple[CTChangeRequest, ...]
) -> tuple[ChannelSettings, ...]:
    requested = {request.channel: request for request in requests}
    return tuple(
        replace(
            channel,
            name=change.name,
            model_id=change.model_id,
            reporting_multiplier=change.reporting_multiplier,
            custom_gain_ct=change.custom_gain_ct,
            custom_label=change.custom_label,
            burden_output_acknowledged=change.burden_output_acknowledged,
        )
        if (change := requested.get(channel.channel)) is not None
        else channel
        for channel in channels
    )


def _selections_from_document(
    content: str,
    topology: MeterTopology,
    config_sha256: str,
    channels: tuple[ChannelSettings | CTChangeRequest, ...],
) -> tuple[StoredCTSelection, ...]:
    inventory = CTInventory.from_document(
        ESPHomeConfigDocument.parse(content),
        topology,
        CTPresetCatalog.load(),
        config_sha256,
        reporting_multipliers={
            channel.channel: channel.reporting_multiplier for channel in channels
        },
    )
    by_channel = {item.channel: item for item in inventory.channels}
    return tuple(
        StoredCTSelection(
            channel.channel,
            channel.model_id,
            channel.custom_label,
            by_channel[channel.channel].raw_gain_ct,
            channel.reporting_multiplier,
            config_sha256,
        )
        for channel in channels
    )


def _install_checkpoint(transaction: _ConfigTransaction) -> dict[str, Any]:
    """Retain intended semantics and digests, never YAML or physical readiness."""
    plan, _ = _sensitive(transaction)
    return {
        "version": 2,
        "ota_uploaded": TransactionProgress.OTA_UPLOADED in transaction.progress,
        "mac": transaction.mac,
        "transaction_id": transaction.transaction_id,
        "record": serialize_meter_record(_meter_record(transaction)),
        "source_sha256": transaction.source_sha256,
        "proposed_sha256": sha256(plan.proposed_content.encode()).hexdigest(),
        "changes": [asdict(item) for item in transaction.changes],
        "meter_configuration": _serialize_meter_configuration(
            _configuration_to_persist(transaction, plan), transaction.topology
        ) if transaction.meter_configuration is not None else None,
        "selections": [asdict(replace(item, config_sha256=sha256(plan.proposed_content.encode()).hexdigest()))
                       for item in transaction.selections],
        "expected_entities": sorted(transaction.expected_sensor_entities),
        "expected_aggregates": sorted(transaction.expected_aggregate_sensor_entities),
        "record_fingerprint": transaction.meter_record_fingerprint,
        "verification_id": transaction.verification_id,
        "purpose": transaction.purpose,
    }


def _restore_install_checkpoint(raw: dict[str, Any], mac: str) -> _ConfigTransaction:
    """Validate private persisted input before reconstructing install recovery."""
    try:
        fields = {
            "version", "mac", "transaction_id", "record", "source_sha256",
            "proposed_sha256", "changes", "meter_configuration", "selections",
            "expected_entities", "expected_aggregates", "record_fingerprint",
            "verification_id", "purpose",
        }
        version = raw["version"]
        if (
            type(version) is not int or version not in {1, 2}
            or set(raw) != (fields if version == 1 else fields | {"ota_uploaded"})
            or (version == 2 and type(raw["ota_uploaded"]) is not bool)
            or raw["mac"] != mac
        ):
            raise ValueError("invalid checkpoint schema")
        for key, size in (("transaction_id", 32), ("source_sha256", 64), ("proposed_sha256", 64)):
            if not isinstance(raw[key], str) or re.fullmatch(rf"[0-9a-f]{{{size}}}", raw[key]) is None:
                raise ValueError("invalid checkpoint identity")
        for key, size in (("record_fingerprint", 64), ("verification_id", 32)):
            if raw[key] is not None and (
                not isinstance(raw[key], str) or re.fullmatch(rf"[0-9a-f]{{{size}}}", raw[key]) is None
            ):
                raise ValueError("invalid checkpoint reservation")
        purpose = raw["purpose"]
        if purpose not in {"install_configuration", "save_calibration", "offset_finalization"}:
            raise ValueError("unsupported recovery purpose")
        record = raw["record"]
        topology = _current_topology(record)
        topology = replace(topology, evidence=tuple(
            TopologyEvidence(TopologyEvidenceSource(item["source"]), item["addon_count"], item["detail"])
            for item in record["topology"]["evidence"]
        ))
        if record["mac"] != mac or record["config_sha256"] != raw["source_sha256"]:
            raise ValueError("checkpoint record identity changed")
        configuration = record["config_filename"]
        if not isinstance(configuration, str):
            raise TypeError("invalid checkpoint configuration")
        trusted = _trusted_meter_record(mac, topology, ESPHomeConfigSnapshot(configuration, "", raw["source_sha256"]))
        if record != serialize_meter_record(trusted):
            raise ValueError("checkpoint contains unexpected meter data")
        if not isinstance(raw["changes"], list) or len(raw["changes"]) > 100:
            raise ValueError("invalid checkpoint changes")
        changes = tuple(SubstitutionChange(**item) for item in raw["changes"])
        _validate_changes(changes)
        for key in ("expected_entities", "expected_aggregates"):
            if not isinstance(raw[key], list) or len(raw[key]) > 1024:
                raise ValueError("invalid checkpoint entities")
        entities = frozenset(tuple(item) for item in raw["expected_entities"])
        aggregates = frozenset(tuple(item) for item in raw["expected_aggregates"])
        _validate_expected_sensor_entities(entities)
        _validate_expected_sensor_entities(aggregates)
        if not aggregates <= entities or len(entities) != len(raw["expected_entities"]) or len(aggregates) != len(raw["expected_aggregates"]):
            raise ValueError("invalid aggregate checkpoint evidence")
        if not isinstance(raw["selections"], list) or len(raw["selections"]) > topology.ct_count:
            raise ValueError("invalid checkpoint selections")
        selections = tuple(StoredCTSelection(**item) for item in raw["selections"])
        if len({item.channel for item in selections}) != len(selections) or any(
            item.channel > topology.ct_count
            or item.config_sha256 not in {raw["source_sha256"], raw["proposed_sha256"]}
            for item in selections
        ):
            raise ValueError("invalid checkpoint selections")
        meter_configuration = (
            _deserialize_meter_configuration(raw["meter_configuration"], topology)
            if raw["meter_configuration"] is not None else None
        )
        if meter_configuration is not None and meter_configuration.config_sha256 != raw["proposed_sha256"]:
            raise ValueError("checkpoint metadata does not match proposed source")
        return _ConfigTransaction(
            raw["transaction_id"], 0, mac, topology, raw["source_sha256"], changes, "",
            None, None, meter_configuration=meter_configuration,
            meter_record=trusted, meter_record_fingerprint=raw["record_fingerprint"],
            _legacy_ct_selections=selections, verification_id=raw["verification_id"],
            expected_sensor_entities=entities, expected_aggregate_sensor_entities=aggregates,
            purpose=purpose, recovered=True,
            recovery_proposed_sha256=raw["proposed_sha256"],
            state=ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED,
            evidence=[
                TransactionEvidenceCode.RECONNECT_UNAVAILABLE
                if version == 2 and raw["ota_uploaded"]
                else TransactionEvidenceCode.UPLOAD_OUTCOME_UNKNOWN
            ],
            progress=[TransactionProgress.OTA_ATTEMPTED] + (
                [TransactionProgress.OTA_UPLOADED]
                if version == 2 and raw["ota_uploaded"] else []
            ),
            write_started=True,
        )
    except (KeyError, TypeError, ValueError, AttributeError):
        raise ValueError("invalid install recovery checkpoint") from None


def _configuration_to_persist(
    transaction: _ConfigTransaction, plan: ConfigMutationPlan
) -> StoredMeterConfiguration:
    assert transaction.meter_configuration is not None
    configuration = transaction.meter_configuration
    migration = configuration.totals_migration
    if migration is not None:
        reviewed = {
            (item.child_id, item.proposed_parent_id)
            for item in transaction.totals_change_intent.legacy_parent_decisions
        }
        remaining = tuple(
            link
            for link in migration.legacy_parent_links
            if (link.child_id, link.proposed_parent_id) not in reviewed
        )
        resolved = (
            _source_normalized_default_totals(
                ESPHomeConfigDocument.parse(plan.proposed_content),
                transaction.topology,
            )
            is not None
        )
        migration = TotalsMigrationRecord(
            bool(remaining),
            remaining,
            migration.native_visibility_confirmation_required and not resolved,
        )
    configuration = replace(
        configuration,
        totals_migration=migration,
        totals_managed=configuration.totals_managed
        or transaction.totals_change_intent.adopt_managed_totals,
    )
    return configuration


def _sensitive(
    transaction: _ConfigTransaction,
) -> tuple[ConfigMutationPlan, str]:
    if transaction.plan is None or transaction.prior_content is None:
        raise RuntimeError("configuration transaction has been cleaned up")
    return transaction.plan, transaction.prior_content


def _trusted_meter_record(
    mac: str, topology: MeterTopology, snapshot: ESPHomeConfigSnapshot
) -> StoredMeterRecord:
    """Bind initial persistence to server-owned source identity and topology."""
    return StoredMeterRecord(
        mac,
        "meter_configuration",
        snapshot.configuration,
        StoredTopology(
            topology.addon_count,
            topology.board_count,
            topology.ct_count,
            topology.group_count,
            topology.connection_type,
            topology.voltage_layout,
            topology.project_name,
            tuple(
                StoredTopologyEvidence(
                    evidence.source.value, evidence.addon_count, evidence.detail
                )
                for evidence in topology.evidence
            ),
        ),
        snapshot.sha256,
    )


def _meter_record(transaction: _ConfigTransaction) -> StoredMeterRecord:
    if transaction.meter_record is None:
        raise RuntimeError("trusted meter record is absent")
    return transaction.meter_record


def _release(transaction: _ConfigTransaction) -> None:
    if transaction.lease is not None:
        transaction.lease.release()
        transaction.lease = None


def _status(transaction: _ConfigTransaction) -> TransactionStatus:
    evidence = tuple(transaction.evidence[-MAX_EVIDENCE_LINES:])
    progress = tuple(transaction.progress[-MAX_EVIDENCE_LINES:])
    if len("\n".join((*evidence, *progress)).encode()) > MAX_EVIDENCE_BYTES:
        raise RuntimeError("allowlisted transaction evidence exceeded its byte cap")
    if len(repr(transaction.upload_progress).encode()) > MAX_UPLOAD_PROGRESS_BYTES:
        raise RuntimeError("structured upload progress exceeded its byte cap")
    return TransactionStatus(
        transaction.transaction_id,
        transaction.state,
        transaction.source_sha256,
        transaction.changes,
        transaction.redacted_diff,
        transaction.rollback_available,
        evidence,
        progress,
        transaction.validation_detail,
        tuple(transaction.upload_progress),
        transaction.aggregate_entity_mismatch,
        transaction.meter_configuration is not None
        and transaction.state is ConfigTransactionState.VERIFIED
        and TransactionProgress.DEVICE_VERIFIED in transaction.progress,
        transaction.purpose,
        transaction.communication_failed_cs_pins,
        transaction.failure,
    )


def _evidence(transaction: _ConfigTransaction, code: TransactionEvidenceCode) -> None:
    if code not in transaction.evidence:
        transaction.evidence.append(code)


def _progress(transaction: _ConfigTransaction, progress: TransactionProgress) -> None:
    if progress not in transaction.progress:
        transaction.progress.append(progress)


def _upload_progress(transaction: _ConfigTransaction, progress: JobProgress) -> None:
    """Retain only bounded, typed stage/percentage upload progress."""
    if (
        not isinstance(progress, JobProgress)
        or not isinstance(progress.stage, JobProgressStage)
        or progress.percentage is not None
        and not 0 <= progress.percentage <= 100
    ):
        return
    transaction.upload_progress.append(progress)
    del transaction.upload_progress[:-MAX_UPLOAD_PROGRESS_LINES]
    while (
        transaction.upload_progress
        and len(repr(transaction.upload_progress).encode()) > MAX_UPLOAD_PROGRESS_BYTES
    ):
        del transaction.upload_progress[0]


_DIAGNOSTIC_FIELDS = frozenset({
    "current", "power", "voltage", "reactive_power", "apparent_power", "power_factor",
    "phase_angle", "harmonic_power", "peak_current", "phase_status", "frequency_status",
    "update_interval",
})


def _job_failure(
    stage: TransactionFailureStage,
    result: JobResult | None,
    fallback: TransactionFailureReason,
    source: str = "",
) -> TransactionFailure:
    """Classify provider failures without exposing provider text or secrets."""
    if result is None:
        return TransactionFailure(stage, fallback)
    secret_names = set(re.findall(r"!secret\s+([A-Za-z_][A-Za-z0-9_]{0,63})(?=\s|$)", source))
    for record in (result.summary, *result.output_tail[-32:]):
        for line in record[:2048].splitlines():
            line = line.strip().removeprefix("ERROR ")
            secret = re.fullmatch(r"Secret '([A-Za-z_][A-Za-z0-9_]{0,63})' not defined", line)
            if secret is not None and secret[1] in secret_names:
                return TransactionFailure(stage, TransactionFailureReason.REQUIRED_SECRET,
                                          (("secret_name", secret[1]),))
            option = re.match(r"\[([a-z_]+)\] is an invalid option for \[sensor\.atm90e32\]\.", line)
            if option is not None and option[1] in _DIAGNOSTIC_FIELDS:
                return TransactionFailure(stage, TransactionFailureReason.UNSUPPORTED_COMPONENT_OPTION,
                                          (("component", "sensor.atm90e32"), ("field", option[1])))
            for feature, contract in SUPPORTED_PACKAGE_CONTRACTS.items():
                if any(line == f"{path} does not exist in repository"
                       for board in range(7)
                       for path in (contract.path(board), contract.path(board).removeprefix("Software/ESPHome/"))):
                    return TransactionFailure(stage, TransactionFailureReason.MISSING_PACKAGE,
                                              (("package", feature),))
            if line in {"duplicate managed block", "nested managed block", "mismatched managed block marker"}:
                return TransactionFailure(stage, TransactionFailureReason.CONFLICTING_MANAGED_OVERRIDE)
    return TransactionFailure(stage, fallback)


_DIAGNOSTIC_RECORD = re.compile(
    r"^\s*(?:\[[^\]\r\n]{1,64}\]\s*)?(ERROR|WARNING)\b", re.IGNORECASE
)


def _validation_detail(result: JobResult) -> ValidationDetail:
    """Count only anchored diagnostic records without retaining their text."""
    error_records = 0
    warning_records = 0
    bytes_seen = 0
    lines_seen = 0
    for value in (result.summary, *result.output_tail):
        for line in value.splitlines():
            if lines_seen >= MAX_EVIDENCE_LINES or bytes_seen >= MAX_EVIDENCE_BYTES:
                break
            lines_seen += 1
            remaining = MAX_EVIDENCE_BYTES - bytes_seen
            encoded = line.encode()[:remaining]
            bytes_seen += len(encoded)
            visible = encoded.decode("utf-8", "ignore")
            if visible.strip().casefold() == "failed config":
                error_records = min(999, error_records + 1)
                continue
            match = _DIAGNOSTIC_RECORD.match(visible)
            if match is None:
                continue
            if match.group(1).lower() == "error":
                error_records = min(999, error_records + 1)
            else:
                warning_records = min(999, warning_records + 1)
    code = result.code
    return ValidationDetail(
        code
        if isinstance(code, int)
        and not isinstance(code, bool)
        and -32_768 <= code <= 32_767
        else None,
        _safe_protocol_count(result.error_count),
        _safe_protocol_count(result.warning_count),
        error_records,
        warning_records,
    )


def _safe_protocol_count(value: object) -> int | None:
    return (
        value
        if isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= 999
        else None
    )


def _validate_changes(changes: tuple[SubstitutionChange, ...]) -> None:
    if len(changes) > 100:
        raise ValueError("too many configuration changes")
    if any(
        value is not None
        and (
            len(value.encode()) > 512 or any(ord(character) < 32 for character in value)
        )
        for change in changes
        for value in (change.key, change.old_value, change.new_value)
    ):
        raise ValueError("configuration change is not safe for display")


def _validate_expected_sensor_entities(
    sensor_entities: frozenset[tuple[str, str]],
) -> None:
    """Require bounded, one-to-one native sensor object-ID/name evidence."""
    # Explicit safety policy, not a universal configuration maximum: source-owned
    # supported W/A totals are not limited to the 32-row helper request ceiling.
    # Fail closed; never truncate confirmed surviving publications to fit.
    if type(sensor_entities) is not frozenset or len(sensor_entities) > 1024:
        raise ValueError("expected sensor entities are invalid")
    object_ids: set[str] = set()
    for pair in sensor_entities:
        if type(pair) is not tuple or len(pair) != 2:
            raise ValueError("expected sensor entities are invalid")
        object_id, _name = pair
        if object_id in object_ids or any(
            type(value) is not str
            or not value
            or len(value.encode()) > 120
            or any(ord(character) < 32 for character in value)
            for value in pair
        ):
            raise ValueError("expected sensor entities are invalid")
        object_ids.add(object_id)


_DIFF_HUNK_RE = re.compile(r"^@@ -(?P<old>\d+)(?:,\d+)? \+(?P<new>\d+)(?:,\d+)? @@")
_DIFF_SENSITIVE_RE = re.compile(
    r"(?:api[_ -]?key|authorization|cookie|credential|encryption[_ -]?key|"
    r"noise[_ -]?psk|password|passphrase|secret|ssid|token|!secret)",
    re.IGNORECASE,
)
_DIFF_URI_USERINFO_RE = re.compile(
    r"[a-z][a-z0-9+.-]*://[^/\s:@]+:[^/\s@]+@", re.IGNORECASE
)
_DIFF_BLOCK_SCALAR_RE = re.compile(r"(?:^|[ \t])[|>][1-9+-]*(?:[ \t]+#.*)?$")
_DIFF_MAPPING_KEY_RE = re.compile(
    r"^(?P<indent>[ \t]*)(?:-[ \t]+)?(?P<key>[A-Za-z0-9_-]+|'[^']*'|\"[^\"]*\")[ \t]*:"
)
_DIFF_SENSITIVE_CONTEXT = frozenset(
    {"api", "auth", "authentication", "credential", "credentials", "encryption", "headers", "private", "secret", "secrets", "tls"}
)


def _safe_source_diff(prior_content: str, proposed_content: str) -> str:
    """Return the exact bounded diff while masking sensitive YAML scalars."""
    prior = _classified_yaml_lines(prior_content)
    proposed = _classified_yaml_lines(proposed_content)
    raw = list(
        unified_diff(
            [line for line, _sensitive in prior],
            [line for line, _sensitive in proposed],
            n=3,
            lineterm="",
        )
    )[2:]
    visible: list[str] = []
    prior_index = proposed_index = 0
    for raw_line in raw:
        hunk = _DIFF_HUNK_RE.match(raw_line)
        if hunk is not None:
            prior_index = int(hunk["old"]) - 1
            proposed_index = int(hunk["new"]) - 1
            visible.append(_clean_diff_line(raw_line, "", False))
            continue
        prefix = raw_line[:1]
        if prefix == " ":
            sensitive = (
                prior_index < len(prior) and prior[prior_index][1]
            ) or (proposed_index < len(proposed) and proposed[proposed_index][1])
            visible.append(_clean_diff_line(raw_line[1:], prefix, sensitive))
            prior_index += 1
            proposed_index += 1
        elif prefix == "-":
            sensitive = prior_index < len(prior) and prior[prior_index][1]
            visible.append(_clean_diff_line(raw_line[1:], prefix, sensitive))
            prior_index += 1
        elif prefix == "+":
            sensitive = proposed_index < len(proposed) and proposed[proposed_index][1]
            visible.append(_clean_diff_line(raw_line[1:], prefix, sensitive))
            proposed_index += 1
        else:
            visible.append(_clean_diff_line(raw_line, "", False))
    return _bounded_diff(visible)


def _classified_yaml_lines(content: str) -> list[tuple[str, bool]]:
    """Classify source lines from YAML nodes and fail closed on parse errors."""
    lines = content.splitlines()
    sensitive_lines: set[int] = set()
    try:
        roots = tuple(yaml.compose_all(content, Loader=yaml.BaseLoader))
        for root in roots:
            _mark_sensitive_yaml_node(root, sensitive_lines)
        _mark_sensitive_aliases(content, sensitive_lines)
    except Exception:  # noqa: BLE001 - unsafe classification must fail closed
        sensitive_lines.update(range(len(lines)))
    return [(line, index in sensitive_lines) for index, line in enumerate(lines)]


def _mark_sensitive_yaml_node(
    node: MappingNode | ScalarNode | SequenceNode,
    sensitive_lines: set[int],
    *,
    parent_sensitive: bool = False,
    all_values_sensitive: bool = False,
) -> None:
    if _yaml_node_is_sensitive(node):
        _mark_yaml_node_lines(node, sensitive_lines)
        return
    if isinstance(node, MappingNode):
        for key_node, value_node in node.value:
            key = key_node.value if isinstance(key_node, ScalarNode) else None
            if key is None or _sensitive_yaml_key(key, parent_sensitive=parent_sensitive):
                _mark_yaml_node_lines(key_node, sensitive_lines)
                _mark_yaml_node_lines(value_node, sensitive_lines)
                continue
            context_sensitive = key.casefold() in _DIFF_SENSITIVE_CONTEXT
            if all_values_sensitive and not isinstance(value_node, MappingNode):
                _mark_yaml_node_lines(value_node, sensitive_lines)
                continue
            if context_sensitive and not isinstance(value_node, MappingNode):
                _mark_yaml_node_lines(value_node, sensitive_lines)
                continue
            _mark_sensitive_yaml_node(
                value_node,
                sensitive_lines,
                parent_sensitive=parent_sensitive or context_sensitive,
                all_values_sensitive=all_values_sensitive
                or key.casefold()
                in {
                    "auth",
                    "authentication",
                    "credential",
                    "credentials",
                    "headers",
                    "private",
                    "secret",
                    "secrets",
                },
            )
    elif isinstance(node, SequenceNode):
        for child in node.value:
            _mark_sensitive_yaml_node(
                child,
                sensitive_lines,
                parent_sensitive=parent_sensitive,
                all_values_sensitive=all_values_sensitive,
            )


def _mark_sensitive_aliases(content: str, sensitive_lines: set[int]) -> None:
    anchors: dict[str, bool] = {}
    for event in yaml.parse(content, Loader=yaml.BaseLoader):
        anchor = getattr(event, "anchor", None)
        if isinstance(event, AliasEvent):
            if isinstance(anchor, str) and anchors.get(anchor):
                _mark_yaml_mark_lines(event.start_mark, event.end_mark, sensitive_lines)
        elif isinstance(anchor, str):
            anchors[anchor] = _yaml_mark_overlaps_lines(
                event.start_mark, event.end_mark, sensitive_lines
            )


def _yaml_node_is_sensitive(node: MappingNode | ScalarNode | SequenceNode) -> bool:
    tag = getattr(node, "tag", "")
    return (
        isinstance(tag, str) and _DIFF_SENSITIVE_RE.search(tag) is not None
    ) or (
        isinstance(node, ScalarNode)
        and _DIFF_URI_USERINFO_RE.search(node.value) is not None
    )


def _sensitive_yaml_key(key: str, *, parent_sensitive: bool) -> bool:
    return _DIFF_SENSITIVE_RE.search(key) is not None or (
        key.casefold() == "key" and parent_sensitive
    )


def _mark_yaml_node_lines(
    node: MappingNode | ScalarNode | SequenceNode, sensitive_lines: set[int]
) -> None:
    _mark_yaml_mark_lines(node.start_mark, node.end_mark, sensitive_lines)


def _mark_yaml_mark_lines(start_mark: Any, end_mark: Any, lines: set[int]) -> None:
    lines.update(range(start_mark.line, end_mark.line + 1))


def _yaml_mark_overlaps_lines(start_mark: Any, end_mark: Any, lines: set[int]) -> bool:
    return any(line in lines for line in range(start_mark.line, end_mark.line + 1))


def _safe_diff(diff: str) -> str:
    """Redact a diff fallback, including multiline secret continuations."""
    visible: list[str] = []
    block_indents: dict[str, int] = {}
    raw_lines = diff.splitlines()
    for raw_line in raw_lines:
        if raw_line.startswith("@@"):
            block_indents.clear()
        prefix = raw_line[:1] if raw_line[:1] in {" ", "+", "-"} else ""
        body = raw_line[1:] if prefix else raw_line
        indent = _diff_indent(body)
        sensitive = _sensitive_yaml_line(body, broad_key=True)
        block = block_indents.get(prefix)
        if block is not None:
            if not body.strip() or indent > block:
                sensitive = True
            else:
                block_indents.pop(prefix, None)
        visible.append(_clean_diff_line(body, prefix, sensitive))
        if sensitive and _DIFF_BLOCK_SCALAR_RE.search(body):
            block_indents[prefix] = indent
    return _bounded_diff(visible)


def _sensitive_yaml_line(
    line: str, *, parent_sensitive: bool = False, broad_key: bool = False
) -> bool:
    if _DIFF_SENSITIVE_RE.search(line) is not None:
        return True
    key = _DIFF_MAPPING_KEY_RE.match(line)
    normalized_key = "" if key is None else _normalize_diff_key(key["key"])
    return bool(
        key is not None
        and normalized_key == "key"
        and (parent_sensitive or broad_key)
    )


def _normalize_diff_key(key: str) -> str:
    if len(key) >= 2 and key[0] == key[-1] and key[0] in "\"'":
        return key[1:-1].casefold()
    return key.casefold()


def _diff_indent(line: str) -> int:
    return len(line) - len(line.lstrip(" \t"))


def _clean_diff_line(line: str, prefix: str, sensitive: bool) -> str:
    if sensitive:
        key = _DIFF_MAPPING_KEY_RE.match(line)
        line = (
            line[: key.end()] + " [redacted]"
            if key is not None
            else line[:_diff_indent(line)] + "[redacted]"
        )
    else:
        line = "".join(
            character
            for character in line
            if character == "\t" or ord(character) >= 32 and ord(character) != 127
        )
    return prefix + line


def _bounded_diff(lines: list[str]) -> str:
    visible = "\n".join(lines)
    if len(lines) <= MAX_VISIBLE_DIFF_LINES and len(visible.encode()) <= MAX_VISIBLE_DIFF_BYTES:
        return visible
    suffix = ("\n" if visible else "") + "[truncated]"
    visible = "\n".join(lines[: MAX_VISIBLE_DIFF_LINES - 1])
    limit = MAX_VISIBLE_DIFF_BYTES - len(suffix.encode())
    return visible.encode()[:limit].decode("utf-8", "ignore") + suffix


def _verify_reconnect(
    transaction: _ConfigTransaction, evidence: ReconnectEvidence
) -> TransactionEvidenceCode | None:
    try:
        evidence_mac = canonical_mac(evidence.mac)
    except ValueError:
        return TransactionEvidenceCode.IDENTITY_MISMATCH
    if evidence_mac != transaction.mac:
        return TransactionEvidenceCode.IDENTITY_MISMATCH
    if evidence.topology != transaction.topology:
        return TransactionEvidenceCode.TOPOLOGY_MISMATCH
    expected_channels = set(range(1, transaction.topology.ct_count + 1))
    if transaction.meter_configuration is not None:
        expected_channels = {
            channel.channel
            for channel in transaction.meter_configuration.channels
            if channel.enabled
        }
    if set(evidence.ct_names) != expected_channels:
        return TransactionEvidenceCode.ENTITY_MISMATCH
    if transaction.meter_configuration is not None:
        if any(
            evidence.ct_names.get(channel.channel) != channel.name
            for channel in transaction.meter_configuration.channels
            if channel.enabled
        ):
            return TransactionEvidenceCode.ENTITY_MISMATCH
    else:
        plan, _ = _sensitive(transaction)
        for change in plan.changes:
            if change.key.startswith("ct") and change.key.endswith("_name"):
                channel = int(change.key.removeprefix("ct").removesuffix("_name"))
                if evidence.ct_names.get(channel) != change.new_value:
                    return TransactionEvidenceCode.ENTITY_MISMATCH
    sensor_evidence_invalid = (
        type(evidence.sensor_entities) is not frozenset
        or type(evidence.duplicate_sensor_object_ids) is not frozenset
        or any(
            type(object_id) is not str or not object_id
            for object_id in evidence.duplicate_sensor_object_ids
        )
        or {object_id for object_id, _name in transaction.expected_sensor_entities}
        & evidence.duplicate_sensor_object_ids
        or not transaction.expected_sensor_entities.issubset(evidence.sensor_entities)
    )
    if sensor_evidence_invalid:
        transaction.aggregate_entity_mismatch = _aggregate_entity_evidence_missing(
            transaction, evidence
        )
        return TransactionEvidenceCode.ENTITY_MISMATCH
    if evidence.current_sensor_count != len(expected_channels):
        return TransactionEvidenceCode.SENSOR_COUNT_MISMATCH
    return None


def _aggregate_entity_evidence_missing(
    transaction: _ConfigTransaction, evidence: ReconnectEvidence
) -> bool:
    """Mark only a missing or duplicate aggregate entity from verified inventory."""
    expected = transaction.expected_aggregate_sensor_entities
    if (
        type(evidence.sensor_entities) is not frozenset
        or type(evidence.duplicate_sensor_object_ids) is not frozenset
    ):
        return False
    return bool(expected) and (
        not expected.issubset(evidence.sensor_entities)
        or bool(
            {object_id for object_id, _name in expected}
            & evidence.duplicate_sensor_object_ids
        )
    )
