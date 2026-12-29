"""Adversarial tests for configuration/install transactions."""

import asyncio
from collections.abc import Callable
from dataclasses import dataclass, replace
from hashlib import sha256

import pytest

from custom_components.circuitsetup_energy_meter_helper.config_transaction import (
    ConfigTransactionManager,
    ConfigTransactionState,
    ReconnectEvidence,
    RollbackFailedError,
    TransactionEvidenceCode,
    TransactionStatus,
    _safe_source_diff,
)
from custom_components.circuitsetup_energy_meter_helper.device_builder import (
    ConfigChangedError,
    ESPHomeConfigSnapshot,
    JobProgress,
    JobProgressStage,
)
from custom_components.circuitsetup_energy_meter_helper.meter_config_mutator import (
    expected_meter_entity_evidence,
)
from custom_components.circuitsetup_energy_meter_helper.meter_configuration import (
    ChannelSettings,
    ChannelTotalSource,
    CircuitAggregate,
    CircuitRole,
    ElectricalSystem,
    EnergyMode,
    MeasurementMethod,
    MeterConfigurationRequest,
    MeterSettings,
    TotalOutputSettings,
    VoltageLayout,
    VoltageReferenceConfig,
)
from custom_components.circuitsetup_energy_meter_helper.models import (
    ConfigMutationPlan,
    MeterTopology,
    StoredCTSelection,
    StoredMeterRecord,
    SubstitutionChange,
)
from custom_components.circuitsetup_energy_meter_helper.session_manager import (
    SessionManager,
)
from custom_components.circuitsetup_energy_meter_helper.store import (
    StoredMeterConfiguration,
)
from custom_components.circuitsetup_energy_meter_helper.total_graph import (
    default_total_settings,
)


@dataclass
class Job:
    success: bool
    summary: str = ""
    output_tail: tuple[str, ...] = ()
    code: int | None = None
    error_count: int | None = None
    warning_count: int | None = None


class Builder:
    def __init__(
        self,
        *,
        validation: tuple[Job | BaseException, ...] | None = None,
        compile: Job | BaseException | None = None,
        upload: Job | BaseException | None = None,
        restore_error: BaseException | None = None,
        remote_content: str = "prior",
    ) -> None:
        self.validation = list(validation or (Job(True),))
        self.compile = compile if compile is not None else Job(True)
        self.upload = upload if upload is not None else Job(True)
        self.restore_error = restore_error
        self.remote_content = remote_content
        self.calls: list[str] = []
        self.restored_content: str | None = None
        self.pauses: dict[str, asyncio.Event] = {}
        self.started: dict[str, asyncio.Event] = {}

    def pause(self, operation: str) -> asyncio.Event:
        self.pauses[operation] = asyncio.Event()
        self.started[operation] = asyncio.Event()
        return self.pauses[operation]

    async def _enter(self, operation: str) -> None:
        self.calls.append(operation)
        if operation in self.started:
            self.started[operation].set()
            await self.pauses[operation].wait()

    async def async_update_config(
        self, snapshot: ESPHomeConfigSnapshot, proposed: str
    ) -> None:
        del snapshot
        await self._enter("write")
        self.remote_content = proposed

    async def async_get_config(self, configuration: str) -> ESPHomeConfigSnapshot:
        await self._enter("read")
        return ESPHomeConfigSnapshot(
            configuration,
            self.remote_content,
            sha256(self.remote_content.encode()).hexdigest(),
        )

    async def async_validate(self, configuration: str) -> Job:
        del configuration
        await self._enter("validate")
        result = (
            self.validation.pop(0) if len(self.validation) > 1 else self.validation[0]
        )
        if isinstance(result, BaseException):
            raise result
        return result

    async def async_compile(
        self,
        configuration: str,
        progress: Callable[[JobProgress], None] | None = None,
    ) -> Job:
        del configuration
        if progress is not None:
            progress(JobProgress(JobProgressStage.TRANSFER, 65))
        await self._enter("compile")
        if isinstance(self.compile, BaseException):
            raise self.compile
        return self.compile

    async def async_upload(
        self,
        configuration: str,
        progress: Callable[[JobProgress], None] | None = None,
    ) -> Job:
        del configuration
        if progress is not None:
            for percentage in range(101):
                progress(JobProgress(JobProgressStage.UPLOADING, percentage))
        await self._enter("upload")
        if isinstance(self.upload, BaseException):
            raise self.upload
        return self.upload

    async def async_restore_content(
        self,
        configuration: str,
        content: str,
        expected_current_sha256: str | None = None,
    ) -> None:
        del configuration
        await self._enter("restore")
        if (
            expected_current_sha256 is not None
            and sha256(self.remote_content.encode()).hexdigest()
            != expected_current_sha256
            and self.remote_content != content
        ):
            raise ConfigChangedError(
                expected_current_sha256,
                sha256(self.remote_content.encode()).hexdigest(),
            )
        self.restored_content = content
        self.remote_content = content
        if self.restore_error is not None:
            raise self.restore_error


class UncertainUpdateBuilder(Builder):
    """Commit a selected remote outcome, then lose or withhold the response."""

    def __init__(self, outcome: str, *, block: bool = False) -> None:
        super().__init__()
        self.outcome = outcome
        if block:
            self.pause("write")

    async def async_update_config(
        self, snapshot: ESPHomeConfigSnapshot, proposed: str
    ) -> None:
        self.calls.append("write")
        self.remote_content = {
            "source": snapshot.content,
            "proposed": proposed,
            "foreign": "foreign concurrent content",
        }[self.outcome]
        if "write" in self.started:
            self.started["write"].set()
            await self.pauses["write"].wait()
        raise ConnectionError("response lost after remote outcome")


class Persistence:
    async def async_get_install_recovery(self, mac):
        return getattr(self, "checkpoints", {}).get(mac)

    async def async_save_install_recovery(self, mac, transaction_id, checkpoint):
        if not hasattr(self, "checkpoints"):
            self.checkpoints = {}
        if checkpoint is None:
            self.checkpoints.pop(mac, None)
        else:
            self.checkpoints[mac] = checkpoint

    async def async_revoke_installed_calibration(
        self, mac: str, *, expected_record_fingerprint: str | None = None
    ) -> str | None:
        """This fake has no stored installation receipt."""
        return expected_record_fingerprint

    async def async_advance_offset_configuration_source(
        self,
        mac: str,
        expected_source_sha256: str,
        proposed_sha256: str,
        record: StoredMeterRecord,
    ) -> bool:
        return False  # This fake has no authoritative meter metadata; real Store tests cover advancement.

    def __init__(
        self,
        error: BaseException | None = None,
        selections: tuple[StoredCTSelection, ...] = (),
    ) -> None:
        self.saved: list[object] = []
        self.error = error
        self.selections = selections
        self.meter_configuration: object | None = None

    async def async_get_meter_configuration(self, _mac: str) -> object | None:
        return self.meter_configuration

    async def async_get_ct_selections(self, _mac: str) -> tuple[StoredCTSelection, ...]:
        return self.selections

    async def async_save_verified_ct_selections(
        self, mac: str, selections: tuple[StoredCTSelection, ...]
    ) -> None:
        if self.error is not None:
            raise self.error
        self.selections = selections
        self.saved.append((mac, selections))

    async def async_save_verified_ct_selections_and_mark_verified_calibration_installed(
        self,
        mac: str,
        _expected_source_sha256: str,
        _proposed_sha256: str,
        _record: object,
        selections: tuple[StoredCTSelection, ...],
        verification_id: str,
        transaction_id: str,
    ) -> bool:
        if self.error is not None:
            raise self.error
        self.selections = selections
        self.saved.append((mac, selections, verification_id, transaction_id))
        return True

    async def async_save_verified_meter_configuration(
        self,
        mac: str,
        expected_source_sha256: str,
        configuration: StoredMeterConfiguration,
        _record: object,
    ) -> None:
        if self.error is not None:
            raise self.error
        self.meter_configuration = configuration
        self.selections = configuration.ct_selections
        self.saved.append((mac, configuration))

    async def async_save_verified_meter_configuration_and_mark_verified_calibration_installed(
        self,
        mac: str,
        expected_source_sha256: str,
        configuration: StoredMeterConfiguration,
        verification_id: str,
        transaction_id: str,
        _record: object,
    ) -> bool:
        if self.error is not None:
            raise self.error
        self.meter_configuration = configuration
        self.selections = configuration.ct_selections
        self.saved.append((mac, configuration, verification_id, transaction_id))
        return True


class Verifier:
    def __init__(
        self,
        evidence: ReconnectEvidence
        | BaseException
        | list[ReconnectEvidence | BaseException],
    ) -> None:
        self.evidence = evidence
        self.calls = 0
        self.expected_instance_ids_calls: list[frozenset[str] | None] = []

    async def async_verify(
        self,
        mac: str,
        *,
        expected_instance_ids: frozenset[str] | None = None,
    ) -> ReconnectEvidence:
        del mac
        self.expected_instance_ids_calls.append(expected_instance_ids)
        self.calls += 1
        evidence = (
            self.evidence.pop(0)
            if isinstance(self.evidence, list) and len(self.evidence) > 1
            else self.evidence[-1]
            if isinstance(self.evidence, list)
            else self.evidence
        )
        if isinstance(evidence, BaseException):
            raise evidence
        return evidence


def _topology(addons: int = 0) -> MeterTopology:
    return MeterTopology.from_addon_count(
        addons,
        connection_type="wifi",
        voltage_layout="standard",
        project_name=(
            "circuitsetup.6c-energy-meter"
            if not addons
            else f"circuitsetup.6c-energy-meter-{addons}-addon"
        ),
        evidence=(),
    )


def _source(content: str = "prior") -> ESPHomeConfigSnapshot:
    return ESPHomeConfigSnapshot(
        "meter.yaml", content, sha256(content.encode()).hexdigest()
    )


def _plan(
    content: str = "prior", *, diff: str = "+ ct1_name: Kitchen"
) -> ConfigMutationPlan:
    return ConfigMutationPlan(
        "meter.yaml",
        sha256(content.encode()).hexdigest(),
        (SubstitutionChange("ct1_name", "CT 1", "Kitchen"),),
        diff,
        "api:\n  encryption_key: top-secret\nsubstitutions:\n  ct1_name: Kitchen\n",
    )


def _managed_entity_plan() -> ConfigMutationPlan:
    plan = _plan()
    return replace(
        plan,
        proposed_content=(
            plan.proposed_content
            + "sensor:\n"
            + "# CircuitSetup Energy Meter Helper: voltage references v1\n"
            + "# End CircuitSetup Energy Meter Helper: voltage references v1\n"
            + "# CircuitSetup Energy Meter Helper: aggregates v1\n"
            + "# End CircuitSetup Energy Meter Helper: aggregates v1\n"
        ),
    )


def _selection() -> StoredCTSelection:
    return StoredCTSelection(1, "split-core-100a", "Kitchen", 27518, 1.0, "0" * 64)


def _meter_configuration(plan: ConfigMutationPlan) -> StoredMeterConfiguration:
    config_sha256 = sha256(plan.proposed_content.encode()).hexdigest()
    meter = MeterSettings(
        "Energy meter",
        ElectricalSystem.SPLIT_PHASE_120_240,
        60,
        5,
        VoltageLayout.STANDARD,
        (VoltageReferenceConfig("main", "Main", "A", 120.0, "vt", 1, ("main_1", "main_2")),),
    )
    channels = tuple(
        ChannelSettings(
            channel, True, f"CT {channel}", "ct", 1.0, CircuitRole.BRANCH, "main"
        )
        for channel in range(1, 7)
    )
    aggregate = CircuitAggregate(
        "grid",
        "Grid",
        CircuitRole.GRID,
        (ChannelTotalSource("channel", 1), ChannelTotalSource("channel", 2)),
        MeasurementMethod.TWO_CT_SUM,
        EnergyMode.CONSUMPTION,
        TotalOutputSettings(True, False, True),
    )
    return StoredMeterConfiguration(
        config_sha256,
        meter,
        channels,
        default_total_settings(_topology()),
        (),
        (aggregate,),
        (False,),
        (False,),
        tuple(
            StoredCTSelection(channel, "ct", None, 27518, 1.0, config_sha256)
            for channel in range(1, 7)
        ),
    )


def _supported_source_totals(count: int) -> str:
    return "sensor:\n" + "".join(
        "  - platform: template\n"
        f"    id: totalExternal{index}{kind}\n"
        f"    name: External {index} {kind}\n"
        f"    lambda: return id(ct1{kind}).state;\n"
        f"    unit_of_measurement: {unit}\n"
        f"    device_class: {device_class}\n"
        for index in range(count)
        for kind, unit, device_class in (
            ("Watts", "W", "power"),
            ("Amps", "A", "current"),
        )
    )


def test_reconnect_evidence_accepts_simultaneous_supported_maximum() -> None:
    from custom_components.circuitsetup_energy_meter_helper.config_document import (
        ESPHomeConfigDocument,
    )
    from custom_components.circuitsetup_energy_meter_helper.config_transaction import (
        _validate_expected_sensor_entities,
    )
    from custom_components.circuitsetup_energy_meter_helper.meter_configuration import (
        AutomaticTotalSettings,
        ChannelTotalSource,
        TotalOutputSettings,
    )
    from custom_components.circuitsetup_energy_meter_helper.total_graph import (
        automatic_total_candidates,
    )
    from tests.test_meter_configuration import request, topology

    configuration = request(addons=6)
    refs = tuple(
        replace(
            configuration.meter.voltage_references[0],
            reference_id=f"ref{index}",
            label=f"Reference {index}",
            group_keys=(group,),
        )
        for index, group in enumerate(
            configuration.meter.voltage_references[0].group_keys
        )
    )
    roles = (
        CircuitRole.GRID,
        CircuitRole.SOLAR,
        CircuitRole.SUBPANEL,
        CircuitRole.TWO_POLE,
    )
    configuration = replace(
        configuration,
        meter=replace(configuration.meter, voltage_references=refs),
        multi_reference_preparation_acknowledged=True,
        channels=tuple(
            replace(
                channel,
                role=roles[(channel.channel - 1) // 2]
                if channel.channel <= 8
                else CircuitRole.BRANCH,
                voltage_reference_id=f"ref{(channel.channel - 1) // 3}",
            )
            for channel in configuration.channels
        ),
        aggregates=tuple(
            CircuitAggregate(
                f"load{index}",
                f"Load {index}",
                CircuitRole.CUSTOM,
                (ChannelTotalSource("channel", 1),),
                MeasurementMethod.DIRECT,
                EnergyMode.BIDIRECTIONAL,
                TotalOutputSettings(True, True, True),
            )
            for index in range(32)
        ),
    )
    configuration = replace(
        configuration,
        automatic_totals=tuple(
            AutomaticTotalSettings(
                candidate.candidate_id, True, TotalOutputSettings(True, True, True)
            )
            for candidate in automatic_total_candidates(configuration)
        ),
    )
    evidence = expected_meter_entity_evidence(configuration, topology(6))
    assert len(evidence.sensor_entities) == 343
    _validate_expected_sensor_entities(evidence.sensor_entities)
    document = ESPHomeConfigDocument.parse(_supported_source_totals(40))
    evidence = expected_meter_entity_evidence(
        configuration, topology(6), document=document, native_visibility_resolved=True
    )
    assert len(evidence.source_owned_sensor_entities) == 80
    assert len(evidence.sensor_entities) == 423
    _validate_expected_sensor_entities(evidence.sensor_entities)
    _validate_expected_sensor_entities(
        frozenset((f"s{index}", f"Sensor {index}") for index in range(1024))
    )
    with pytest.raises(ValueError):
        _validate_expected_sensor_entities(
            frozenset((f"s{index}", f"Sensor {index}") for index in range(1025))
        )


def test_recomputed_source_evidence_overflow_refuses_preview_without_writes() -> None:
    async def run() -> None:
        content = _supported_source_totals(513)
        plan = replace(_plan(content), proposed_content=content)
        builder = Builder(remote_content=content)
        manager = _manager(builder, Persistence())
        with pytest.raises(ValueError, match="expected sensor entities"):
            await manager.async_preview(
                "aabbccddeeff",
                _topology(),
                plan,
                _source(content),
                meter_configuration=_meter_configuration(plan),
            )
        assert builder.calls == []

    asyncio.run(run())


def _evidence(mac: str = "aabbccddeeff") -> ReconnectEvidence:
    return ReconnectEvidence(
        mac,
        _topology(),
        {
            channel: "Kitchen" if channel == 1 else f"CT {channel}"
            for channel in range(1, 7)
        },
        6,
    )


def _max_power_quality_configuration(
    plan: ConfigMutationPlan,
) -> StoredMeterConfiguration:
    topology = _topology(6)
    meter = MeterSettings(
        "Energy meter",
        ElectricalSystem.SPLIT_PHASE_120_240,
        60,
        5,
        VoltageLayout.STANDARD,
        (
            VoltageReferenceConfig(
                "main",
                "Main",
                "A",
                120.0,
                "vt",
                1,
                tuple(
                    f"{('main' if board == 0 else f'addon{board}')}_{group}"
                    for board in range(7)
                    for group in (1, 2)
                ),
            ),
        ),
    )
    channels = tuple(
        ChannelSettings(
            channel,
            True,
            f"CT {channel}",
            "ct",
            1.0,
            CircuitRole.BRANCH,
            "main",
        )
        for channel in range(1, topology.ct_count + 1)
    )
    config_sha256 = sha256(plan.proposed_content.encode()).hexdigest()
    return StoredMeterConfiguration(
        config_sha256,
        meter,
        channels,
        default_total_settings(topology), (), (),
        (True,) * topology.board_count,
        (False,) * topology.board_count,
        tuple(
            StoredCTSelection(channel, "ct", None, 27518, 1.0, config_sha256)
            for channel in range(1, topology.ct_count + 1)
        ),
    )


def test_max_topology_power_quality_fits_transaction_review_bound() -> None:
    async def run() -> None:
        manager = _manager(Builder(), Persistence())
        plan = _managed_entity_plan()
        configuration = _max_power_quality_configuration(plan)
        status = await manager.async_preview(
            "aabbccddeeff",
            _topology(6),
            plan,
            _source(),
            meter_configuration=configuration,
        )

        transaction = manager._transaction(status.transaction_id)
        assert len(transaction.expected_sensor_entities) == 212

    asyncio.run(run())


def _manager(
    builder: Builder,
    persistence: Persistence,
    *,
    evidence: ReconnectEvidence | BaseException | None = None,
    sessions: SessionManager | None = None,
    reconciliation_timeout: float = 30,
    reconnect_timeout: float = 0.01,
) -> ConfigTransactionManager:
    return ConfigTransactionManager(
        builder,
        Verifier(evidence or _evidence()),
        persistence,
        sessions or SessionManager(),
        reconciliation_timeout=reconciliation_timeout,
        reconnect_timeout=reconnect_timeout,
        reconnect_backoff_initial=0.001,
    )


async def _preview(
    manager: ConfigTransactionManager,
    *,
    mac: str = "aabbccddeeff",
    content: str = "prior",
) -> TransactionStatus:
    return await manager.async_preview(
        mac, _topology(), _plan(content), _source(content), (_selection(),)
    )


@pytest.mark.parametrize("failure", (
    "upload_cancel", "upload_response_lost", "reconnect_cancel",
    "reconnect_timeout", "metadata_save", "receipt_save",
))
def test_new_upload_revokes_previous_flash_clear_authority_before_side_effects(failure: str) -> None:
    """Failed or uncertain OTA cannot leave an older firmware receipt usable."""
    from custom_components.circuitsetup_energy_meter_helper.store import (
        HelperStore,
        VerifiedCalibrationRecord,
        VerifiedGainGroup,
    )
    from tests.test_store import _CopyingStorage, _record

    class Storage(_CopyingStorage):
        fail = False

        async def async_save(self, data: dict[str, object]) -> None:
            if self.fail:
                raise OSError("storage unavailable")
            await super().async_save(data)

    async def run() -> None:
        store = object.__new__(HelperStore)
        store._store = backend = Storage()  # type: ignore[assignment]
        store._update_lock = asyncio.Lock()
        await store.async_save_meter(_record(_source().sha256))
        record = VerifiedCalibrationRecord(
            "aabbccddeeff", "meter.yaml", _source().sha256, 0,
            _topology().project_name, "wifi", "standard", 1,
            (VerifiedGainGroup("meter_main1", ((7301, 28001),) * 3),),
            "1" * 32, source_handoff_available=False,
            source_handoff_transaction_id="2" * 32,
            source_handoff_firmware_installed=True,
        )
        await store.async_save_verified_calibration(record)
        upload_receipts = []

        class UploadBuilder(Builder):
            async def async_upload(self, configuration, progress=None):
                upload_receipts.append(await store.async_get_verified_calibration(record.mac))
                backend.fail = failure == "metadata_save"
                return await super().async_upload(configuration, progress)

        builder = UploadBuilder(upload=(
            asyncio.CancelledError() if failure == "upload_cancel" else
            ConnectionError() if failure == "upload_response_lost" else None
        ))
        manager = _manager(builder, store, evidence=(  # type: ignore[arg-type]
            asyncio.CancelledError() if failure == "reconnect_cancel" else
            ConnectionError() if failure == "reconnect_timeout" else None
        ))
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        backend.fail = failure == "receipt_save"
        if failure in {"upload_cancel", "reconnect_cancel"}:
            with pytest.raises(asyncio.CancelledError):
                await manager.async_confirm_install(preview.transaction_id, "admin")
        else:
            result = await manager.async_confirm_install(preview.transaction_id, "admin")
            if failure == "reconnect_timeout":
                assert not result.rollback_available
                await manager.async_abandon(preview.transaction_id)
            elif failure == "metadata_save":
                assert result.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
                backend.fail = False
                assert (
                    await manager.async_confirm_install(preview.transaction_id, "admin")
                ).state is ConfigTransactionState.VERIFIED
            elif failure == "upload_response_lost":
                assert result.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
            else:
                assert result.state is ConfigTransactionState.ROLLED_BACK
                assert builder.remote_content == "prior"
        backend.fail = False
        assert manager.sessions.is_config_locked(record.mac) is (
            failure in {"upload_cancel", "upload_response_lost", "reconnect_cancel"}
        )
        if failure == "receipt_save":
            assert "upload" not in builder.calls
            assert await store.async_get_verified_calibration(record.mac) == record
        else:
            assert "upload" in builder.calls
            assert upload_receipts == [None]
            assert not await store.async_complete_verified_calibration_handoff(
                record.mac, record.verification_id, "2" * 32
            )

    asyncio.run(run())


@pytest.mark.parametrize("restart", (False, True))
def test_real_store_swallowed_ack_checkpoint_failure_retries_safely(
    tmp_path, monkeypatch: pytest.MonkeyPatch, restart: bool,
) -> None:
    """An unpersisted upload acknowledgement needs another upload after restart."""
    from types import SimpleNamespace

    from homeassistant.core import CoreState
    from homeassistant.util.file import WriteError

    from custom_components.circuitsetup_energy_meter_helper.store import (
        HelperStore,
        VerifiedCalibrationRecord,
        VerifiedGainGroup,
    )
    from tests.test_store import _record

    async def run() -> None:
        async def executor(function, *args):
            return await asyncio.to_thread(function, *args)

        hass = SimpleNamespace(
            data={}, state=CoreState.running, loop=asyncio.get_running_loop(),
            config=SimpleNamespace(
                config_dir=str(tmp_path),
                path=lambda *parts: str(tmp_path.joinpath(*parts)),
            ),
            async_add_executor_job=executor,
            bus=SimpleNamespace(async_listen_once=lambda *_args: lambda: None),
        )
        store = HelperStore(hass)
        await store.async_save_meter(_record(_source().sha256))
        record = VerifiedCalibrationRecord(
            "aabbccddeeff", "meter.yaml", _source().sha256, 0,
            _topology().project_name, "wifi", "standard", 1,
            (VerifiedGainGroup("meter_main1", ((7301, 28001),) * 3),),
            "1" * 32, source_handoff_available=True,
        )
        await store.async_save_verified_calibration(record)
        write = store._store._async_write_data

        async def failed_write(_data):
            raise WriteError("disk full")

        class UploadBuilder(Builder):
            fault_injected = False

            async def async_upload(self, configuration, progress=None):
                result = await super().async_upload(configuration, progress)
                if not self.fault_injected:
                    monkeypatch.setattr(store._store, "_async_write_data", failed_write)
                    self.fault_injected = True
                return result

        builder = UploadBuilder()
        manager = _manager(builder, store)  # type: ignore[arg-type]
        preview = await _preview(manager)
        transaction = manager._transaction(preview.transaction_id)
        transaction.verification_id = record.verification_id
        transaction.reservation_claimed = True
        assert await store.async_claim_verified_calibration(
            record.mac, record.verification_id, preview.transaction_id
        )
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        first = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert first.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        persisted = await store.async_get_verified_calibration(record.mac)
        assert persisted is not None and not persisted.source_handoff_firmware_installed
        monkeypatch.setattr(store._store, "_async_write_data", write)
        if restart:
            await manager.sessions.async_unload()
            store = HelperStore(hass)
            manager = _manager(builder, store)
            recovered = await manager.async_recover_install(record.mac)
            assert recovered is not None and recovered.transaction_id == preview.transaction_id
        retry = await manager.async_confirm_install(preview.transaction_id, "admin")
        assert retry.state is ConfigTransactionState.VERIFIED
        assert builder.calls.count("upload") == (2 if restart else 1)

    asyncio.run(run())


@pytest.mark.parametrize("external_change", (False, True))
def test_receipt_revocation_advances_only_its_own_stale_metadata_fingerprint(external_change: bool) -> None:
    from custom_components.circuitsetup_energy_meter_helper.store import (
        HelperStore,
        VerifiedCalibrationRecord,
        VerifiedGainGroup,
    )
    from tests.test_store import _CopyingStorage, _record

    async def run() -> None:
        store = object.__new__(HelperStore)
        store._store = _CopyingStorage()  # type: ignore[assignment]
        store._update_lock = asyncio.Lock()
        await store.async_save_meter(_record())
        record = VerifiedCalibrationRecord(
            "aabbccddeeff", "meter.yaml", "a" * 64, 0,
            _topology().project_name, "wifi", "standard", 1,
            (VerifiedGainGroup("meter_main1", ((7301, 28001),) * 3),),
            "1" * 32, source_handoff_available=False,
            source_handoff_transaction_id="2" * 32,
            source_handoff_firmware_installed=True,
        )
        await store.async_save_verified_calibration(record)
        plan = _plan()
        configuration = _meter_configuration(plan)
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(
                configuration.meter, configuration.channels,
                configuration.default_totals, configuration.automatic_totals,
                configuration.aggregates, configuration.power_quality,
                configuration.status_fields,
            ), _topology(),
        )
        builder = Builder()
        manager = _manager(builder, store, evidence=ReconnectEvidence(  # type: ignore[arg-type]
            record.mac, _topology(),
            {channel.channel: channel.name for channel in configuration.channels},
            6, expected.sensor_entities,
        ))
        preview = await manager.async_preview(
            record.mac, _topology(), plan, _source(),
            meter_configuration=configuration, reconcile_stale_metadata=True,
        )
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        if external_change:
            await store.async_save_verified_calibration(replace(record, verification_id="3" * 32))
        status = await manager.async_confirm_install(preview.transaction_id, "admin")
        if external_change:
            assert status.state is ConfigTransactionState.ROLLED_BACK
            assert builder.remote_content == "prior"
            assert "upload" not in builder.calls
            assert await store.async_get_verified_calibration(record.mac) == replace(record, verification_id="3" * 32)
        else:
            assert status.state is ConfigTransactionState.VERIFIED
            assert await store.async_get_meter_configuration(record.mac) == configuration
            assert await store.async_get_verified_calibration(record.mac) is None

    asyncio.run(run())


def test_cancelling_receipt_revocation_drains_storage_before_releasing_meter() -> None:
    async def run() -> None:
        started, finish = asyncio.Event(), asyncio.Event()

        class BlockingPersistence(Persistence):
            async def async_revoke_installed_calibration(
                self, mac: str, *, expected_record_fingerprint: str | None = None
            ) -> str | None:
                started.set()
                await finish.wait()
                return expected_record_fingerprint

        builder = Builder()
        manager = _manager(builder, BlockingPersistence())
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        task = asyncio.create_task(manager.async_confirm_install(preview.transaction_id, "admin"))
        await started.wait()
        for _ in range(2):
            task.cancel()
            await asyncio.sleep(0)
            assert not task.done()
            assert manager.sessions.is_config_locked("aabbccddeeff")
        finish.set()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert "upload" not in builder.calls
        assert not manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


def test_preview_binds_source_and_exposes_only_bounded_safe_dto() -> None:
    async def run() -> None:
        manager = _manager(Builder(), Persistence())
        prior_content = "prior baselineExampleValue"
        status = await manager.async_preview(
            "AABBCCDDEEFF",
            _topology(),
            replace(
                _plan(
                    prior_content,
                    diff=" api_encryption_key: rawDiffExampleValue\n+ ct1_name: Kitchen",
                ),
                proposed_content=(
                    "api:\n  encryption_key: abc123ExampleValue\n"
                    "substitutions:\n  ct1_name: Kitchen\n"
                ),
            ),
            _source(prior_content),
        )
        assert isinstance(status, TransactionStatus)
        assert not hasattr(status, "plan") and not hasattr(status, "prior_content")
        assert "abc123ExampleValue" not in repr(status)
        assert "rawDiffExampleValue" not in status.redacted_diff
        assert len(status.redacted_diff.encode()) <= 32_768

        bad = ESPHomeConfigSnapshot("meter.yaml", "different", _source().sha256)
        with pytest.raises(ValueError, match="source snapshot"):
            await manager.async_preview("aabbccddeeff", _topology(), _plan(), bad)

    asyncio.run(run())


def test_preview_exposes_exact_safe_source_diff() -> None:
    async def run() -> None:
        source = """substitutions:
  ct1_name: Old
sensor:
  - platform: atm90e32
    current_cal_ct1: 100
    filters:
      - lambda: return x;
api:
  encryption:
    key: abc123ExampleValue
  token: |
    abc456ExampleValue
    abc789ExampleValue
wifi:
  password: |
    abc111ExampleValue
    abc222ExampleValue
secrets:
  wifi_password: !secret abc333ExampleValue
"""
        proposed = """substitutions:
  ct1_name: New
sensor:
  - platform: atm90e32
    current_cal_ct1: 200
    filters:
      - lambda: return y;
api:
  encryption:
    key: xyz123ExampleValue
  token: |
    xyz456ExampleValue
    xyz789ExampleValue
wifi:
  password: |
    xyz111ExampleValue
    xyz222ExampleValue
secrets:
  wifi_password: !secret xyz333ExampleValue
"""
        plan = replace(_plan(source), proposed_content=proposed)
        manager = _manager(Builder(), Persistence())
        status = await manager.async_preview(
            "aabbccddeeff", _topology(), plan, _source(source)
        )

        diff = status.redacted_diff
        assert "-  ct1_name: Old" in diff
        assert "+  ct1_name: New" in diff
        assert "-    current_cal_ct1: 100" in diff
        assert "+    current_cal_ct1: 200" in diff
        assert "-      - lambda: return x;" in diff
        assert "+      - lambda: return y;" in diff
        for secret in (
            "abc123ExampleValue", "xyz123ExampleValue", "abc111ExampleValue",
            "xyz111ExampleValue", "abc222ExampleValue", "xyz222ExampleValue",
            "abc456ExampleValue", "xyz456ExampleValue", "abc789ExampleValue",
            "xyz789ExampleValue", "abc333ExampleValue", "xyz333ExampleValue",
        ):
            assert secret not in diff
        assert diff.count("[redacted]") >= 6

    asyncio.run(run())


def test_unparseable_preview_never_falls_back_to_plain_diff_lines() -> None:
    async def run() -> None:
        prior = "credentials: [\n  old-private-value\n"
        proposed = "credentials: [\n  new-private-value\n"
        manager = _manager(Builder(), Persistence())
        status = await manager.async_preview(
            "aabbccddeeff", _topology(), replace(_plan(prior), proposed_content=proposed), _source(prior)
        )
        assert "private-value" not in status.redacted_diff
        assert status.redacted_diff.count("[redacted]") >= 2

    asyncio.run(run())


def test_source_diff_fails_closed_for_quoted_flow_and_alias_secrets() -> None:
    source = '''"api": {
  "encryption": {
    "key": abcApiFlowExampleValue
  },
  "port": 6052,
  "password": abcStableExampleValue
}
"password": &pw abcAnchorExampleValue
copy: *pw
flow_sequence: [
  {"password": abcFlowSequenceExampleValue},
  {"token": abcFlowSequenceTokenExampleValue}
]
"credentials": [
  abcCredentialOneExampleValue,
  abcCredentialTwoExampleValue
]
auth: abcAuthScalarExampleValue
tls:
  - abcTlsListExampleValue
  - abcTlsListContinuationExampleValue
"multiline_token": >-
  abcFoldedExampleValue
  abcFoldedContinuationExampleValue
substitutions:
  "wifi_password": |-
    abcSubstitutionExampleValue
    abcSubstitutionContinuationExampleValue
opaque_ref: !secret abcTaggedExampleValue
'''
    proposed = source.replace("abcApiFlowExampleValue", "xyzApiFlowExampleValue") \
        .replace("6052", "6053") \
        .replace("abcAnchorExampleValue", "xyzAnchorExampleValue") \
        .replace("abcFlowSequenceExampleValue", "xyzFlowSequenceExampleValue") \
        .replace("abcFlowSequenceTokenExampleValue", "xyzFlowSequenceTokenExampleValue") \
        .replace("abcCredentialOneExampleValue", "xyzCredentialOneExampleValue") \
        .replace("abcCredentialTwoExampleValue", "xyzCredentialTwoExampleValue") \
        .replace("abcAuthScalarExampleValue", "xyzAuthScalarExampleValue") \
        .replace("abcTlsListExampleValue", "xyzTlsListExampleValue") \
        .replace("abcTlsListContinuationExampleValue", "xyzTlsListContinuationExampleValue") \
        .replace("abcFoldedExampleValue", "xyzFoldedExampleValue") \
        .replace("abcFoldedContinuationExampleValue", "xyzFoldedContinuationExampleValue") \
        .replace("abcSubstitutionExampleValue", "xyzSubstitutionExampleValue") \
        .replace("abcSubstitutionContinuationExampleValue", "xyzSubstitutionContinuationExampleValue") \
        .replace("abcTaggedExampleValue", "xyzTaggedExampleValue")

    diff = _safe_source_diff(source, proposed)

    for secret in (
        "abcApiFlowExampleValue", "xyzApiFlowExampleValue", "abcAnchorExampleValue",
        "xyzAnchorExampleValue", "abcFoldedExampleValue", "xyzFoldedExampleValue",
        "abcFlowSequenceExampleValue", "xyzFlowSequenceExampleValue",
        "abcFlowSequenceTokenExampleValue", "xyzFlowSequenceTokenExampleValue",
        "abcCredentialOneExampleValue", "xyzCredentialOneExampleValue",
        "abcCredentialTwoExampleValue", "xyzCredentialTwoExampleValue",
        "abcStableExampleValue",
        "abcAuthScalarExampleValue", "xyzAuthScalarExampleValue",
        "abcTlsListExampleValue", "xyzTlsListExampleValue",
        "abcTlsListContinuationExampleValue", "xyzTlsListContinuationExampleValue",
        "abcFoldedContinuationExampleValue", "xyzFoldedContinuationExampleValue",
        "abcSubstitutionExampleValue", "xyzSubstitutionExampleValue",
        "abcSubstitutionContinuationExampleValue", "xyzSubstitutionContinuationExampleValue",
        "abcTaggedExampleValue", "xyzTaggedExampleValue",
    ):
        assert secret not in diff
    assert '"port": 6052' in diff
    assert '"port": 6053' in diff
    assert "copy: [redacted]" in diff

    malformed = _safe_source_diff("safe: abcNeutralValue\nbroken: [\n", "safe: xyzNeutralValue\nbroken: [\n")
    assert "abcNeutralValue" not in malformed and "xyzNeutralValue" not in malformed
    assert "[redacted]" in malformed


def test_source_diff_redacts_credentials_and_keeps_field_names() -> None:
    source = """wifi:
  ssid: HomeNetwork
  password: oldWifiValue
web_server:
  auth:
    username: oldAdminName
http_request:
  headers:
    Authorization: BearerOldValue
    Cookie: session=oldCookieValue
package:
  source: https://alice:oldUrlValue@example.invalid/repo
"""
    proposed = (
        source.replace("oldWifiValue", "newWifiValue")
        .replace("oldAdminName", "newAdminName")
        .replace("BearerOldValue", "BearerNewValue")
        .replace("oldCookieValue", "newCookieValue")
        .replace("oldUrlValue", "newUrlValue")
    )

    diff = _safe_source_diff(source, proposed)

    for value in (
        "HomeNetwork",
        "oldWifiValue",
        "newWifiValue",
        "oldAdminName",
        "newAdminName",
        "BearerOldValue",
        "BearerNewValue",
        "oldCookieValue",
        "newCookieValue",
        "oldUrlValue",
        "newUrlValue",
    ):
        assert value not in diff
    for key in ("ssid:", "password:", "username:", "Authorization:", "Cookie:", "source:"):
        assert key in diff


def test_preview_diff_marks_line_truncation() -> None:
    async def run() -> None:
        source = "\n".join(f"setting_{index}: old" for index in range(600))
        proposed = "\n".join(f"setting_{index}: new" for index in range(600))
        plan = replace(_plan(source), proposed_content=proposed)
        status = await _manager(Builder(), Persistence()).async_preview(
            "aabbccddeeff", _topology(), plan, _source(source)
        )

        assert status.redacted_diff.endswith("[truncated]")
        assert len(status.redacted_diff.encode()) <= 32_768
        assert len(status.redacted_diff.splitlines()) <= 512

    asyncio.run(run())


def test_chip_failure_can_abandon_without_rollback_and_release_lock() -> None:
    from custom_components.circuitsetup_energy_meter_helper.log_parser import (
        MeterCommunicationError,
    )

    async def run() -> None:
        builder = Builder()
        persistence = Persistence()
        manager = _manager(
            builder, persistence, evidence=MeterCommunicationError((0, 16))
        )
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        failed = await manager.async_confirm_install(preview.transaction_id, "admin")
        internal = manager._transaction(preview.transaction_id)
        proposed = internal.plan.proposed_content

        abandoned = await manager.async_abandon(preview.transaction_id)

        assert abandoned.state is ConfigTransactionState.FAILED
        assert TransactionEvidenceCode.CANCELLED in abandoned.evidence
        assert builder.remote_content == proposed
        assert "restore" not in builder.calls
        assert not persistence.saved
        assert not manager.sessions.is_config_locked("aabbccddeeff")
        with pytest.raises(KeyError):
            manager.status(preview.transaction_id)
        assert failed.communication_failed_cs_pins == (0, 16)

    asyncio.run(run())


def test_abandon_after_uncertain_upload_preserves_external_source_changes() -> None:
    async def run() -> None:
        builder = Builder(upload=ConnectionError())
        persistence = Persistence()
        manager = _manager(builder, persistence)
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        result = await manager.async_confirm_install(preview.transaction_id, "admin")
        assert TransactionEvidenceCode.UPLOAD_OUTCOME_UNKNOWN in result.evidence
        assert await persistence.async_get_install_recovery("aabbccddeeff")
        builder.remote_content = "external edit"
        calls = builder.calls.copy()
        abandoned = await manager.async_abandon(preview.transaction_id)
        assert TransactionEvidenceCode.CANCELLED in abandoned.evidence
        assert builder.calls == calls
        assert builder.remote_content == "external edit"
        assert await persistence.async_get_install_recovery("aabbccddeeff") is None
        assert not manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


@pytest.mark.parametrize("phase", ("validated", "compiled", "compiling", "external_edit", "ota_attempted"))
def test_controller_unload_restores_only_pre_ota_writes(phase: str) -> None:
    from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
        EntryWebsocketController,
    )

    async def run() -> None:
        builder = Builder(upload=ConnectionError())
        persistence = Persistence()
        manager = _manager(builder, persistence)
        controller = EntryWebsocketController(None, manager.sessions, persistence)
        controller.transactions = manager
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        if phase == "external_edit":
            builder.remote_content = "edited outside Helper"
        internal = manager._transaction(preview.transaction_id)
        if phase in ("compiled", "ota_attempted"):
            await manager.async_compile(preview.transaction_id)
        if phase == "ota_attempted":
            await manager.async_confirm_install(preview.transaction_id, "admin")
        compile_task = None
        if phase == "compiling":
            builder.pause("compile")
            compile_task = asyncio.create_task(manager.async_compile(preview.transaction_id))
            await builder.started["compile"].wait()

        class Workflow:
            async def async_close(self) -> None:
                builder.calls.append("close")

        controller.workflow = Workflow()
        await controller.async_close()
        assert builder.calls[-1] == "close"
        if phase == "ota_attempted":
            assert "restore" not in builder.calls
            assert await persistence.async_get_install_recovery("aabbccddeeff")
        elif phase == "external_edit":
            assert builder.remote_content == "edited outside Helper"
            assert builder.restored_content is None
            assert TransactionEvidenceCode.SOURCE_CHANGED in internal.evidence
        else:
            assert builder.calls[-2] == "restore" and builder.calls.count("restore") == 1
            assert builder.remote_content == "prior"
        if compile_task is not None:
            assert compile_task.cancelled()
        assert not manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


def test_controller_unload_preserves_rollback_and_builder_for_retry() -> None:
    from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
        EntryWebsocketController,
    )

    async def run() -> None:
        builder = Builder()
        manager = _manager(builder, Persistence())
        controller = EntryWebsocketController(None, manager.sessions, None)
        controller.transactions = manager

        class Workflow:
            async def async_close(self) -> None:
                builder.calls.append("close")

        controller.workflow = Workflow()
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        builder.restore_error = ConnectionError("restore acknowledgment was lost")
        with pytest.raises(ExceptionGroup):
            await controller.async_close()
        assert "close" not in builder.calls
        assert manager.sessions.is_config_locked("aabbccddeeff")
        assert manager._transaction(preview.transaction_id).prior_content == "prior"
        builder.restore_error = None
        await controller.async_close()
        assert builder.remote_content == "prior"
        assert builder.calls[-1] == "close"
        assert not manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


def test_unload_during_pre_ota_checkpoint_drains_save_and_restores_yaml() -> None:
    from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
        EntryWebsocketController,
    )

    async def run() -> None:
        saving = asyncio.Event()
        release = asyncio.Event()

        class BlockingPersistence(Persistence):
            async def async_save_install_recovery(self, mac, transaction_id, checkpoint):
                if checkpoint is not None:
                    saving.set()
                    await release.wait()
                await super().async_save_install_recovery(mac, transaction_id, checkpoint)

        builder = Builder()
        persistence = BlockingPersistence()
        manager = _manager(builder, persistence)
        controller = EntryWebsocketController(None, manager.sessions, persistence)
        controller.transactions = manager
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        install = asyncio.create_task(manager.async_confirm_install(preview.transaction_id, "admin"))
        await saving.wait()
        close = asyncio.create_task(controller.async_close())
        while not manager.sessions.unloading:
            await asyncio.sleep(0)
        assert not close.done()
        release.set()
        await close
        assert (await install).state is ConfigTransactionState.ROLLED_BACK
        assert "upload" not in builder.calls
        assert builder.remote_content == "prior"
        assert await persistence.async_get_install_recovery("aabbccddeeff") is None

    asyncio.run(run())


@pytest.mark.parametrize("outcome", ("source_hash", "validation", "compile", "resume"))
def test_hierarchical_totals_transaction_preserves_graph_and_public_only_evidence(outcome: str) -> None:
    """A stale source, failed build or reconnect cannot commit a different graph."""
    from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
        sanitize_payload,
    )
    from tests.totals_browser_fixture import MAC, Fixture

    async def run() -> None:
        fixture = Fixture()
        await fixture.initialize("child-parent")
        inventory = sanitize_payload(await fixture.call({"type": "get_meter_configuration"}))
        draft = inventory["configuration"]
        draft["default_totals"]["overall"] = {"watts": False, "amps": False, "kwh": False}
        for aggregate in draft["aggregates"]:
            aggregate["outputs"] = {"watts": False, "amps": False, "kwh": aggregate["aggregate_id"] == "building"}
        before = await fixture.store.async_get_meter_configuration(MAC)
        source = fixture.builder.remote_content
        message = {"type": "preview_meter_configuration", "plan_id": inventory["plan_id"],
            "source_sha256": "f" * 64 if outcome == "source_hash" else inventory["source_sha256"], "configuration": draft}
        if outcome == "source_hash":
            from custom_components.circuitsetup_energy_meter_helper.workflow import (
                WorkflowHandleError,
            )
            with pytest.raises(WorkflowHandleError):
                await fixture.call(message)
            assert "write" not in fixture.builder.calls
            assert await fixture.store.async_get_meter_configuration(MAC) == before
            return
        preview = await fixture.call(message)
        retained = fixture.manager._transaction(preview.transaction_id)
        graph = retained.meter_configuration.aggregates
        assert graph[-1].sources[0].aggregate_id == "east"
        assert graph[-1].sources[1].aggregate_id == "west"
        public_ids = {identifier for identifier, _ in retained.expected_sensor_entities}
        assert public_ids == {"whole_building_energy"}
        if outcome == "validation":
            fixture.builder.validation = [Job(False)]
        if outcome == "compile":
            fixture.builder.compile = Job(False)
        written = await fixture.manager.async_confirm_write(preview.transaction_id, "admin")
        if outcome == "validation":
            assert written.state is ConfigTransactionState.ROLLED_BACK
        else:
            compiled = await fixture.manager.async_compile(preview.transaction_id)
            if outcome == "compile":
                assert compiled.state is ConfigTransactionState.FAILED
            else:
                public_evidence = fixture.verifier.evidence
                fixture.verifier.evidence = replace(public_evidence, sensor_entities=frozenset())
                interrupted = await fixture.manager.async_confirm_install(preview.transaction_id, "admin")
                assert interrupted.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
                assert fixture.manager.active_status(MAC).transaction_id == preview.transaction_id
                assert retained.meter_configuration.aggregates == graph
                assert await fixture.store.async_get_meter_configuration(MAC) == before
                fixture.verifier.evidence = public_evidence
                finished = await fixture.manager.async_confirm_install(preview.transaction_id, "admin")
                assert finished.state is ConfigTransactionState.VERIFIED
                assert (await fixture.store.async_get_meter_configuration(MAC)).aggregates == graph
                return
        assert await fixture.store.async_get_meter_configuration(MAC) == before
        rollback = written if outcome == "validation" else await fixture.manager.async_rollback(preview.transaction_id)
        assert rollback.state is ConfigTransactionState.ROLLED_BACK
        assert fixture.builder.remote_content == source
        assert fixture.builder.calls.count("restore") == 1
        assert "csemh_building_power" not in fixture.builder.remote_content

    asyncio.run(run())


def test_preview_preserves_unchanged_hash_bound_ct_selections() -> None:
    """A later CT edit must retain a previously installed CT multiplier."""

    async def run() -> None:
        source = _source()
        existing = StoredCTSelection(1, "custom", "Mains", 13_759, 2.0, source.sha256)
        update = StoredCTSelection(2, "custom", "Kitchen", 27_518, 1.0, source.sha256)
        persistence = Persistence(selections=(existing,))
        manager = _manager(Builder(), persistence)

        preview = await manager.async_preview(
            "aabbccddeeff", _topology(), _plan(), source, (update,)
        )

        transaction = manager._transaction(preview.transaction_id)
        assert [selection.channel for selection in transaction.selections] == [1, 2]
        assert transaction.selections[0].reporting_multiplier == 2.0

    asyncio.run(run())


def test_abandon_preview_releases_and_scrubs_pending_transaction() -> None:
    """Build Back must remove the consumed preview before another plan is issued."""

    async def run() -> None:
        manager = _manager(Builder(), Persistence())
        preview = await _preview(manager)

        abandoned = await manager.async_abandon(preview.transaction_id)

        assert abandoned.state is ConfigTransactionState.FAILED
        assert TransactionEvidenceCode.CANCELLED in abandoned.evidence
        assert manager.active_status("aabbccddeeff") is None
        with pytest.raises(KeyError):
            manager.status(preview.transaction_id)

    asyncio.run(run())


def test_write_and_compile_are_distinct_confirmed_phases() -> None:
    """Apply stops at validated and the standalone compile owns compilation."""

    async def run() -> None:
        builder = Builder()
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)

        written = await manager.async_confirm_write(preview.transaction_id, "admin")
        assert written.state is ConfigTransactionState.VALIDATED
        assert builder.calls == ["write", "validate"]

        compiled = await manager.async_compile(preview.transaction_id)
        assert compiled.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert builder.calls == ["write", "validate", "read", "compile", "read"]

    asyncio.run(run())


@pytest.mark.parametrize("stage", ("before_compile", "during_compile", "before_upload"))
def test_changed_confirmed_source_blocks_build_or_install(stage: str) -> None:
    """A filename never authorizes building or installing someone else's YAML."""
    async def run() -> None:
        builder = Builder()
        persistence = Persistence()
        manager = _manager(builder, persistence)
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        foreign = builder.remote_content + "  ct1_cal: 1234\n"
        if stage == "before_upload":
            await manager.async_compile(preview.transaction_id)
        if stage == "during_compile":
            resume = builder.pause("compile")
            compile_task = asyncio.create_task(manager.async_compile(preview.transaction_id))
            await builder.started["compile"].wait()
            builder.remote_content = foreign
            resume.set()
            operation = compile_task
        else:
            builder.remote_content = foreign
            operation = (
                manager.async_confirm_install(preview.transaction_id, "admin")
                if stage == "before_upload"
                else manager.async_compile(preview.transaction_id)
            )
        with pytest.raises(ValueError, match="source.*stale|source.*changed"):
            await operation
        status = manager.status(preview.transaction_id)
        assert status.state is ConfigTransactionState.FAILED
        assert TransactionEvidenceCode.SOURCE_CHANGED in status.evidence
        assert "upload" not in builder.calls
        if stage == "before_compile":
            assert "compile" not in builder.calls
        assert not persistence.saved
        await manager.async_rollback(preview.transaction_id)
        assert builder.remote_content == foreign
        assert builder.restored_content is None

    asyncio.run(run())


@pytest.mark.parametrize("with_aggregate", (True, False))
def test_full_meter_configuration_persists_only_after_verified_reconnect(
    with_aggregate: bool,
) -> None:
    """Full meter metadata is not durable until the flashed device proves it."""

    async def run() -> None:
        plan = _managed_entity_plan()
        configuration = _meter_configuration(plan)
        if not with_aggregate:
            configuration = replace(configuration, aggregates=())
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(configuration.meter, configuration.channels, configuration.default_totals, configuration.automatic_totals, configuration.aggregates, configuration.power_quality,
            configuration.status_fields,),
            _topology(),
        )
        evidence = ReconnectEvidence(
            "aabbccddeeff",
            _topology(),
            {channel.channel: channel.name for channel in configuration.channels},
            6,
            expected.sensor_entities,
        )
        persistence = Persistence()
        manager = _manager(Builder(), persistence, evidence=evidence)
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=frozenset(),
            expected_aggregate_sensor_entities=frozenset(),
        )

        assert persistence.meter_configuration is None
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        status = await manager.async_confirm_install(preview.transaction_id, "admin")
        assert status.state is ConfigTransactionState.VERIFIED
        assert status.full_meter_configuration_verified
        assert persistence.meter_configuration == configuration
        assert persistence.selections == configuration.ct_selections

    asyncio.run(run())


def test_verified_reconnect_scopes_entity_and_name_checks_to_enabled_channels() -> None:
    """Disabled CTs may stay internal without blocking the install proof."""

    async def run() -> None:
        plan = _managed_entity_plan()
        base_configuration = _meter_configuration(plan)
        configuration = replace(
            base_configuration,
            channels=tuple(
                replace(
                    channel,
                    enabled=channel.channel != 6,
                    role=(
                        CircuitRole.UNUSED
                        if channel.channel == 6
                        else channel.role
                    ),
                )
                for channel in base_configuration.channels
            ),
        )
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(
                configuration.meter,
                configuration.channels,
                configuration.default_totals, configuration.automatic_totals, configuration.aggregates,
                configuration.power_quality,
                configuration.status_fields,
            ),
            _topology(),
        )
        evidence = ReconnectEvidence(
            "aabbccddeeff",
            _topology(),
            {
                channel.channel: channel.name
                for channel in configuration.channels
                if channel.enabled
            },
            5,
            expected.sensor_entities,
        )
        persistence = Persistence()
        manager = _manager(Builder(), persistence, evidence=evidence)
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
        )

        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        status = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert status.state is ConfigTransactionState.VERIFIED
        assert persistence.meter_configuration == configuration

    asyncio.run(run())


def test_calibration_handoff_saves_full_metadata_and_install_marker_together() -> None:
    """A full transaction cannot persist config first and calibration second."""

    class AtomicPersistence(Persistence):
        def __init__(self) -> None:
            super().__init__()
            self.combined: list[tuple[str, StoredMeterConfiguration, str, str]] = []

        async def async_revalidate_verified_calibration(
            self, _mac: str, _verification_id: str, _transaction_id: str
        ) -> bool:
            return True

        async def async_get_verified_calibration(self, _mac: str) -> None:
            return None

        async def async_save_verified_meter_configuration_and_mark_verified_calibration_installed(
            self,
            mac: str,
            expected_source_sha256: str,
            configuration: StoredMeterConfiguration,
            verification_id: str,
            transaction_id: str,
            _record: object,
        ) -> bool:
            self.combined.append((mac, configuration, verification_id, transaction_id))
            return True

        async def async_mark_verified_calibration_installed(
            self, *_args: object
        ) -> bool:
            raise AssertionError("full handoff must use the combined persistence call")

    async def run() -> None:
        plan = _plan()
        configuration = _meter_configuration(plan)
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(configuration.meter, configuration.channels, configuration.default_totals, configuration.automatic_totals, configuration.aggregates, configuration.power_quality,
            configuration.status_fields,),
            _topology(),
        )
        persistence = AtomicPersistence()
        manager = _manager(
            Builder(),
            persistence,
            evidence=ReconnectEvidence(
                "aabbccddeeff",
                _topology(),
                {channel.channel: channel.name for channel in configuration.channels},
                6,
                expected.sensor_entities,
            ),
        )
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=expected.sensor_entities,
        )
        manager._transaction(preview.transaction_id).verification_id = "a" * 32

        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        status = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert status.state is ConfigTransactionState.VERIFIED
        assert len(persistence.combined) == 1 and not persistence.saved

    asyncio.run(run())


def test_missing_full_reconnect_entity_retains_retry_without_persisting() -> (
    None
):
    """Transient reconnect failure keeps the upload retryable without metadata."""

    async def run() -> None:
        plan = _managed_entity_plan()
        configuration = _meter_configuration(plan)
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(configuration.meter, configuration.channels, configuration.default_totals, configuration.automatic_totals, configuration.aggregates, configuration.power_quality,
            configuration.status_fields,),
            _topology(),
        )
        persistence = Persistence()
        non_aggregate = next(
            iter(expected.sensor_entities - expected.aggregate_sensor_entities)
        )
        manager = _manager(
            Builder(),
            persistence,
            evidence=ReconnectEvidence(
                "aabbccddeeff",
                _topology(),
                {channel.channel: channel.name for channel in configuration.channels},
                6,
                expected.sensor_entities - {non_aggregate},
            ),
        )
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=expected.sensor_entities,
        )
        internal = manager._transaction(preview.transaction_id)

        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        status = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert status.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert TransactionEvidenceCode.ENTITY_MISMATCH in status.evidence
        assert not status.aggregate_entity_mismatch
        assert persistence.meter_configuration is None
        assert internal.plan is not None and internal.prior_content is not None
        assert internal.meter_configuration is not None
        assert internal.expected_sensor_entities
        assert not status.rollback_available
        assert manager.sessions.is_config_locked("aabbccddeeff")
        assert "top-secret" not in repr(status) and "top-secret" not in repr(internal)

        with pytest.raises(RuntimeError, match="rollback"):
            await manager.async_rollback(preview.transaction_id)
        abandoned = await manager.async_abandon(preview.transaction_id)
        assert abandoned.state is ConfigTransactionState.FAILED
        assert "restore" not in manager._device_builder.calls

    asyncio.run(run())


def test_legacy_yaml_does_not_require_unmanaged_entity_names_after_install() -> None:
    """CT-only changes must not invent helper-managed voltage or aggregate entities."""

    async def run() -> None:
        plan = _plan()
        configuration = _meter_configuration(plan)
        persistence = Persistence()
        manager = _manager(
            Builder(),
            persistence,
            evidence=ReconnectEvidence(
                "aabbccddeeff",
                _topology(),
                {channel.channel: channel.name for channel in configuration.channels},
                6,
                frozenset({("energy_meter_total_watts_main", "Energy meter Total Watts Main"),
                    ("energy_meter_total_amps_main", "Energy meter Total Amps Main"),
                    ("energy_meter_total_kwh", "Energy meter Total kWh")}),
            ),
        )
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
        )

        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        status = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert status.state is ConfigTransactionState.VERIFIED
        assert persistence.meter_configuration == configuration

    asyncio.run(run())


def test_verified_reconnect_marks_only_missing_aggregate_entities() -> None:
    """Aggregate repair evidence comes from the verified post-install entity inventory."""

    async def run() -> None:
        plan = _managed_entity_plan()
        configuration = _meter_configuration(plan)
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(configuration.meter, configuration.channels, configuration.default_totals, configuration.automatic_totals, configuration.aggregates, configuration.power_quality,
            configuration.status_fields,),
            _topology(),
        )
        assert expected.aggregate_sensor_entities
        observed = expected.sensor_entities - expected.aggregate_sensor_entities
        mismatch = ReconnectEvidence(
            "aabbccddeeff",
            _topology(),
            {channel.channel: channel.name for channel in configuration.channels},
            6,
            observed,
        )
        verifier = Verifier(
            [
                mismatch,
                mismatch,
                mismatch,
                mismatch,
                ReconnectEvidence(
                    "aabbccddeeff",
                    _topology(),
                    {
                        channel.channel: channel.name
                        for channel in configuration.channels
                    },
                    6,
                    expected.sensor_entities,
                ),
            ]
        )
        manager = ConfigTransactionManager(
            Builder(),
            verifier,
            Persistence(),
            SessionManager(),
            reconnect_timeout=1,
            reconnect_backoff_initial=0.001,
        )
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=frozenset(),
            expected_aggregate_sensor_entities=frozenset(),
        )
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        status = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert status.state is ConfigTransactionState.VERIFIED
        assert verifier.calls == 5
        assert not status.aggregate_entity_mismatch

    asyncio.run(run())


def test_full_reconnect_requires_exact_sensor_object_id_name_pairs() -> None:
    """A different sensor or a non-sensor cannot satisfy a required object ID."""

    async def run() -> None:
        plan = _managed_entity_plan()
        configuration = _meter_configuration(plan)
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(configuration.meter, configuration.channels, configuration.default_totals, configuration.automatic_totals, configuration.aggregates, configuration.power_quality,
            configuration.status_fields,),
            _topology(),
        )
        pairs = tuple(expected.sensor_entities)
        swapped = frozenset(
            (object_id, pairs[(index + 1) % len(pairs)][1])
            for index, (object_id, _name) in enumerate(pairs)
        )
        manager = _manager(
            Builder(),
            Persistence(),
            evidence=ReconnectEvidence(
                "aabbccddeeff",
                _topology(),
                {channel.channel: channel.name for channel in configuration.channels},
                6,
                swapped,
            ),
        )
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=expected.sensor_entities,
        )
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)

        assert (
            await manager.async_confirm_install(preview.transaction_id, "admin")
        ).state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED

    asyncio.run(run())


def test_full_reconnect_rejects_duplicate_required_sensor_object_id() -> None:
    """Duplicate native sensor IDs cannot satisfy a one-to-one reconnect proof."""

    async def run() -> None:
        plan = _managed_entity_plan()
        configuration = _meter_configuration(plan)
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(configuration.meter, configuration.channels, configuration.default_totals, configuration.automatic_totals, configuration.aggregates, configuration.power_quality,
            configuration.status_fields,),
            _topology(),
        )
        # Source-unresolved native totals are not required by this managed-block fixture.
        duplicate = min(
            expected.aggregate_sensor_entities - expected.native_sensor_entities
        )[0]
        manager = _manager(
            Builder(),
            Persistence(),
            evidence=ReconnectEvidence(
                "aabbccddeeff",
                _topology(),
                {channel.channel: channel.name for channel in configuration.channels},
                6,
                expected.sensor_entities,
                frozenset({duplicate}),
            ),
        )
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=expected.sensor_entities,
        )
        assert duplicate in {identifier for identifier, _ in manager._transaction(preview.transaction_id).expected_sensor_entities}
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)

        assert (
            await manager.async_confirm_install(preview.transaction_id, "admin")
        ).state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED

    asyncio.run(run())


def test_cancellation_during_verified_commit_finishes_durable_metadata() -> None:
    """A cancelled waiter cannot turn a completed metadata CAS into a failure."""

    class BlockingPersistence(Persistence):
        def __init__(self) -> None:
            super().__init__()
            self.started = asyncio.Event()
            self.finish = asyncio.Event()

        async def async_save_verified_meter_configuration(
            self,
            mac: str,
            expected_source_sha256: str,
            configuration: StoredMeterConfiguration,
            record: object,
        ) -> None:
            self.started.set()
            await self.finish.wait()
            await super().async_save_verified_meter_configuration(
                mac, expected_source_sha256, configuration, record
            )

    async def run() -> None:
        plan = _plan()
        configuration = _meter_configuration(plan)
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(configuration.meter, configuration.channels, configuration.default_totals, configuration.automatic_totals, configuration.aggregates, configuration.power_quality,
            configuration.status_fields,),
            _topology(),
        )
        persistence = BlockingPersistence()
        manager = _manager(
            Builder(),
            persistence,
            evidence=ReconnectEvidence(
                "aabbccddeeff",
                _topology(),
                {channel.channel: channel.name for channel in configuration.channels},
                6,
                expected.sensor_entities,
            ),
        )
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=expected.sensor_entities,
        )
        states: list[ConfigTransactionState] = []
        manager.subscribe(preview.transaction_id, lambda status: states.append(status.state))
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        install = asyncio.create_task(
            manager.async_confirm_install(preview.transaction_id, "admin")
        )
        await persistence.started.wait()
        install.cancel()
        persistence.finish.set()

        with pytest.raises(asyncio.CancelledError):
            await install
        assert persistence.meter_configuration == configuration
        assert states[-1] is ConfigTransactionState.VERIFIED
        with pytest.raises(KeyError):
            manager.status(preview.transaction_id)

        before_commit_builder = Builder()
        before_commit_builder.pause("upload")
        before_commit = Persistence()
        before_commit_manager = _manager(
            before_commit_builder,
            before_commit,
            evidence=ReconnectEvidence(
                "aabbccddeeff",
                _topology(),
                {channel.channel: channel.name for channel in configuration.channels},
                6,
                expected.sensor_entities,
            ),
        )
        before_preview = await before_commit_manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=expected.sensor_entities,
        )
        await before_commit_manager.async_confirm_write(
            before_preview.transaction_id, "admin"
        )
        await before_commit_manager.async_compile(before_preview.transaction_id)
        before_install = asyncio.create_task(
            before_commit_manager.async_confirm_install(
                before_preview.transaction_id, "admin"
            )
        )
        await before_commit_builder.started["upload"].wait()
        before_install.cancel()
        with pytest.raises(asyncio.CancelledError):
            await before_install
        assert before_commit.meter_configuration is None

    asyncio.run(run())


def test_unload_keeps_started_store_commit_owned_until_terminal_state() -> None:
    """Unload cannot publish failure or scrub while a shielded save still drains."""

    class BlockingPersistence(Persistence):
        def __init__(self) -> None:
            super().__init__()
            self.started = asyncio.Event()
            self.finish = asyncio.Event()

        async def async_save_verified_meter_configuration(
            self,
            mac: str,
            expected_source_sha256: str,
            configuration: StoredMeterConfiguration,
            record: object,
        ) -> None:
            self.started.set()
            await self.finish.wait()
            await super().async_save_verified_meter_configuration(
                mac, expected_source_sha256, configuration, record
            )

    async def run() -> None:
        plan = _plan()
        configuration = _meter_configuration(plan)
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(configuration.meter, configuration.channels, configuration.default_totals, configuration.automatic_totals, configuration.aggregates, configuration.power_quality,
            configuration.status_fields,),
            _topology(),
        )
        sessions = SessionManager(unload_timeout=0.001)
        persistence = BlockingPersistence()
        manager = _manager(
            Builder(),
            persistence,
            sessions=sessions,
            evidence=ReconnectEvidence(
                "aabbccddeeff",
                _topology(),
                {channel.channel: channel.name for channel in configuration.channels},
                6,
                expected.sensor_entities,
            ),
        )
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=expected.sensor_entities,
        )
        states: list[ConfigTransactionState] = []
        manager.subscribe(preview.transaction_id, lambda status: states.append(status.state))
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        install = asyncio.create_task(
            manager.async_confirm_install(preview.transaction_id, "admin")
        )
        await persistence.started.wait()
        transaction = manager._transaction(preview.transaction_id)
        transaction.expires_at = 0
        assert manager.status(preview.transaction_id).state is ConfigTransactionState.RECONNECTING
        assert transaction.meter_configuration == configuration and not transaction.closed

        unload = asyncio.create_task(sessions.async_unload())
        await asyncio.sleep(0.01)
        assert not unload.done()
        transaction = sessions._get_transaction(preview.transaction_id)
        assert transaction is not None and not transaction.closed
        assert transaction.meter_configuration == configuration
        assert ConfigTransactionState.FAILED not in states
        assert persistence.meter_configuration is None
        persistence.finish.set()

        assert (await install).state is ConfigTransactionState.VERIFIED
        await unload
        assert persistence.meter_configuration == configuration
        assert states[-1] is ConfigTransactionState.VERIFIED
        assert sessions._get_transaction(preview.transaction_id) is None
        assert transaction.closed and transaction.meter_configuration is None

    asyncio.run(run())


def test_unload_drains_started_store_failure_before_returning() -> None:
    """A durable-save error reaches retry state before unload closes the transaction."""

    class FailingPersistence(Persistence):
        def __init__(self) -> None:
            super().__init__()
            self.started = asyncio.Event()
            self.finish = asyncio.Event()

        async def async_save_verified_meter_configuration(
            self,
            _mac: str,
            _expected_source_sha256: str,
            _configuration: StoredMeterConfiguration,
            _record: object,
        ) -> None:
            self.started.set()
            await self.finish.wait()
            raise OSError("store unavailable")

    async def run() -> None:
        plan = _plan()
        configuration = _meter_configuration(plan)
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(configuration.meter, configuration.channels, configuration.default_totals, configuration.automatic_totals, configuration.aggregates, configuration.power_quality,
            configuration.status_fields,),
            _topology(),
        )
        sessions = SessionManager(unload_timeout=0.001)
        persistence = FailingPersistence()
        manager = _manager(
            Builder(),
            persistence,
            sessions=sessions,
            evidence=ReconnectEvidence(
                "aabbccddeeff",
                _topology(),
                {channel.channel: channel.name for channel in configuration.channels},
                6,
                expected.sensor_entities,
            ),
        )
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=expected.sensor_entities,
        )
        states: list[ConfigTransactionState] = []
        manager.subscribe(preview.transaction_id, lambda status: states.append(status.state))
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        install = asyncio.create_task(
            manager.async_confirm_install(preview.transaction_id, "admin")
        )
        await persistence.started.wait()
        transaction = manager._transaction(preview.transaction_id)

        unload = asyncio.create_task(sessions.async_unload())
        await asyncio.sleep(0.01)
        assert not unload.done()
        persistence.finish.set()

        assert (
            await install
        ).state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        await unload
        assert states[-1] is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert persistence.meter_configuration is None
        assert sessions._get_transaction(preview.transaction_id) is None
        assert transaction.closed and transaction.meter_configuration is None

    asyncio.run(run())


def test_cancelled_unload_drains_started_store_commit_before_propagating() -> None:
    """Cancelling unload cannot orphan a started durable write or private state."""

    class BlockingPersistence(Persistence):
        def __init__(self) -> None:
            super().__init__()
            self.started = asyncio.Event()
            self.finish = asyncio.Event()

        async def async_save_verified_meter_configuration(
            self,
            mac: str,
            expected_source_sha256: str,
            configuration: StoredMeterConfiguration,
            record: object,
        ) -> None:
            self.started.set()
            await self.finish.wait()
            await super().async_save_verified_meter_configuration(
                mac, expected_source_sha256, configuration, record
            )

    async def run() -> None:
        plan = _plan()
        configuration = _meter_configuration(plan)
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(configuration.meter, configuration.channels, configuration.default_totals, configuration.automatic_totals, configuration.aggregates, configuration.power_quality,
            configuration.status_fields,),
            _topology(),
        )
        sessions = SessionManager(unload_timeout=0.001)
        persistence = BlockingPersistence()
        manager = _manager(
            Builder(),
            persistence,
            sessions=sessions,
            evidence=ReconnectEvidence(
                "aabbccddeeff",
                _topology(),
                {channel.channel: channel.name for channel in configuration.channels},
                6,
                expected.sensor_entities,
            ),
        )
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=expected.sensor_entities,
        )
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        install = asyncio.create_task(
            manager.async_confirm_install(preview.transaction_id, "admin")
        )
        await persistence.started.wait()
        transaction = manager._transaction(preview.transaction_id)

        unload = asyncio.create_task(sessions.async_unload())
        await asyncio.sleep(0.01)
        unload.cancel()
        await asyncio.sleep(0)
        assert not unload.done()
        persistence.finish.set()

        assert (await install).state is ConfigTransactionState.VERIFIED
        with pytest.raises(asyncio.CancelledError):
            await unload
        assert persistence.meter_configuration == configuration
        assert sessions._get_transaction(preview.transaction_id) is None
        assert transaction.closed and transaction.meter_configuration is None

    asyncio.run(run())


def test_expiry_release_failure_or_cancellation_always_scrubs_transaction() -> None:
    """Expiry never leaves private YAML, requested metadata, or evidence retained."""

    async def run() -> None:
        now = 0.0
        manager = ConfigTransactionManager(
            Builder(),
            Verifier(_evidence()),
            Persistence(),
            SessionManager(),
            confirmation_ttl=1.0,
            clock=lambda: now,
        )
        plan = _plan()
        configuration = _meter_configuration(plan)
        expected = expected_meter_entity_evidence(
            MeterConfigurationRequest(configuration.meter, configuration.channels, configuration.default_totals, configuration.automatic_totals, configuration.aggregates, configuration.power_quality,
            configuration.status_fields,),
            _topology(),
        )
        preview = await manager.async_preview(
            "aabbccddeeff",
            _topology(),
            plan,
            _source(),
            meter_configuration=configuration,
            expected_sensor_entities=expected.sensor_entities,
        )
        transaction = manager._transaction(preview.transaction_id)
        started = asyncio.Event()
        release = asyncio.Event()
        calls = 0

        async def release_reservation() -> bool:
            nonlocal calls
            calls += 1
            started.set()
            await release.wait()
            raise OSError("release failed")

        transaction.reservation_claimed = True
        transaction.reservation_release = release_reservation
        now = 2.0
        with pytest.raises(KeyError, match="expired"):
            manager.status(preview.transaction_id)
        await started.wait()
        cleanup = next(iter(transaction.active_tasks))
        cleanup.cancel()
        await asyncio.sleep(0)
        release.set()
        with pytest.raises(OSError, match="release failed"):
            await cleanup

        assert calls == 1
        assert transaction.plan is None and transaction.prior_content is None
        assert transaction.meter_configuration is None
        assert not transaction.expected_sensor_entities
        assert manager.sessions._get_transaction(preview.transaction_id) is None

    asyncio.run(run())


@pytest.mark.parametrize("operation", ("compile", "upload"))
def test_status_after_deadline_preserves_active_operation_and_meter_lock(
    operation: str,
) -> None:
    async def run() -> None:
        now = 0.0
        builder = Builder()
        release = builder.pause(operation)
        sessions = SessionManager()
        manager = ConfigTransactionManager(
            builder, Verifier(_evidence()), Persistence(), sessions,
            confirmation_ttl=5.0, clock=lambda: now, reconnect_timeout=0.01,
        )
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        if operation == "upload":
            await manager.async_compile(preview.transaction_id)
        task = asyncio.create_task(
            manager.async_confirm_install(preview.transaction_id, "admin")
            if operation == "upload" else manager.async_compile(preview.transaction_id)
        )
        await asyncio.wait_for(builder.started[operation].wait(), 1)
        try:
            now = 6.0
            status = manager.active_status("aabbccddeeff")
            assert status is not None
            assert status.transaction_id == preview.transaction_id
            assert status.state is (
                ConfigTransactionState.INSTALLING if operation == "upload"
                else ConfigTransactionState.VALIDATED
            )
            assert manager.status(preview.transaction_id) == status
            assert await manager.async_recover_install("aabbccddeeff") == status
            assert sessions.is_config_locked("aabbccddeeff")
            assert not task.done()
            assert builder.calls.count(operation) == 1
            assert "restore" not in builder.calls
        finally:
            release.set()
            await asyncio.gather(task, return_exceptions=True)
        assert (await task).state is (
            ConfigTransactionState.VERIFIED if operation == "upload"
            else ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        )

    asyncio.run(run())


def test_confirmation_expiry_refuses_and_scrubs_transaction() -> None:
    """Monotonic confirmation deadlines are checked before any mutation."""

    async def run() -> None:
        now = 100.0
        manager = ConfigTransactionManager(
            Builder(),
            Verifier(_evidence()),
            Persistence(),
            SessionManager(),
            confirmation_ttl=5.0,
            clock=lambda: now,
        )
        preview = await _preview(manager)
        now = 106.0

        with pytest.raises(KeyError):
            manager.assert_confirmation(
                preview.transaction_id, "aabbccddeeff", preview.source_sha256
            )
        with pytest.raises(KeyError):
            manager.status(preview.transaction_id)

    asyncio.run(run())


def test_compile_failure_publishes_terminal_status() -> None:
    """Subscribers observe the terminal compile failure before the call returns."""

    async def run() -> None:
        manager = _manager(Builder(compile=Job(False)), Persistence())
        preview = await _preview(manager)
        observed: list[ConfigTransactionState] = []
        manager.subscribe(
            preview.transaction_id, lambda status: observed.append(status.state)
        )

        await manager.async_confirm_write(preview.transaction_id, "admin")
        failed = await manager.async_compile(preview.transaction_id)

        assert failed.state is ConfigTransactionState.FAILED
        assert observed[-1] is ConfigTransactionState.FAILED

    asyncio.run(run())


@pytest.mark.parametrize(
    ("outcome", "state", "code", "restore_count", "retained"),
    (
        (
            "source",
            ConfigTransactionState.FAILED,
            TransactionEvidenceCode.WRITE_NOT_APPLIED,
            0,
            False,
        ),
        (
            "proposed",
            ConfigTransactionState.ROLLED_BACK,
            TransactionEvidenceCode.WRITE_FAILED,
            1,
            False,
        ),
        (
            "foreign",
            ConfigTransactionState.FAILED,
            TransactionEvidenceCode.WRITE_RECOVERY_REQUIRED,
            0,
            True,
        ),
    ),
)
def test_lost_update_response_reconciles_without_overwriting_foreign_content(
    outcome: str,
    state: ConfigTransactionState,
    code: TransactionEvidenceCode,
    restore_count: int,
    retained: bool,
) -> None:
    async def run() -> None:
        builder = UncertainUpdateBuilder(outcome)
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)

        status = await manager.async_confirm_write(preview.transaction_id, "admin")

        assert status.state is state and code in status.evidence
        assert builder.calls.count("restore") == restore_count
        assert builder.remote_content == (
            "foreign concurrent content" if outcome == "foreign" else "prior"
        )
        assert manager.sessions.is_config_locked("aabbccddeeff") is retained
        if retained:
            assert manager.status(preview.transaction_id) == status
            await manager.sessions.async_unload()
        else:
            with pytest.raises(KeyError):
                manager.status(preview.transaction_id)

    asyncio.run(run())


def test_cancellation_after_remote_write_commit_is_reconciled_before_cleanup() -> None:
    async def run() -> None:
        builder = UncertainUpdateBuilder("proposed", block=True)
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)
        task = asyncio.create_task(
            manager.async_confirm_write(preview.transaction_id, "admin")
        )
        await asyncio.wait_for(builder.started["write"].wait(), 1)

        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await asyncio.wait_for(task, 1)

        assert builder.remote_content == "prior"
        assert builder.calls == ["write", "read", "restore"]
        assert not manager.sessions.is_config_locked("aabbccddeeff")
        with pytest.raises(KeyError):
            manager.status(preview.transaction_id)

    asyncio.run(run())


def test_indeterminate_update_retains_typed_recovery_state_and_owned_lease() -> None:
    class IndeterminateBuilder(UncertainUpdateBuilder):
        async def async_get_config(self, configuration: str) -> ESPHomeConfigSnapshot:
            del configuration
            self.calls.append("read")
            raise ConnectionError("cannot determine current content")

    async def run() -> None:
        builder = IndeterminateBuilder("proposed")
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)

        status = await manager.async_confirm_write(preview.transaction_id, "admin")

        assert status.evidence[-1] is TransactionEvidenceCode.WRITE_RECOVERY_REQUIRED
        assert builder.calls == ["write", "read"]
        assert manager.sessions.is_config_locked("aabbccddeeff")
        assert manager.status(preview.transaction_id) == status
        internal = manager.sessions._get_transaction(preview.transaction_id)
        assert internal.plan is not None and internal.prior_content == "prior"
        await manager.sessions.async_unload()
        assert not manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


def test_foreign_change_between_reconcile_read_and_restore_is_not_overwritten() -> None:
    class RacedBuilder(UncertainUpdateBuilder):
        async def async_get_config(self, configuration: str) -> ESPHomeConfigSnapshot:
            snapshot = await super().async_get_config(configuration)
            self.remote_content = "foreign after reconciliation read"
            return snapshot

    async def run() -> None:
        builder = RacedBuilder("proposed")
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)

        status = await manager.async_confirm_write(preview.transaction_id, "admin")

        assert status.evidence[-1] is TransactionEvidenceCode.WRITE_RECOVERY_REQUIRED
        assert builder.remote_content == "foreign after reconciliation read"
        assert builder.restored_content is None
        assert manager.sessions.is_config_locked("aabbccddeeff")
        await manager.sessions.async_unload()

    asyncio.run(run())


def test_hung_reconciliation_read_times_out_to_retained_recovery() -> None:
    class HungReadBuilder(UncertainUpdateBuilder):
        def __init__(self) -> None:
            super().__init__("proposed")
            self.read_started = asyncio.Event()

        async def async_get_config(self, configuration: str) -> ESPHomeConfigSnapshot:
            del configuration
            self.calls.append("read")
            self.read_started.set()
            await asyncio.Event().wait()
            raise AssertionError("unreachable")

    async def run() -> None:
        builder = HungReadBuilder()
        manager = _manager(builder, Persistence(), reconciliation_timeout=0.01)
        preview = await _preview(manager)

        status = await asyncio.wait_for(
            manager.async_confirm_write(preview.transaction_id, "admin"), 1
        )

        assert status.evidence[-1] is TransactionEvidenceCode.WRITE_RECOVERY_REQUIRED
        assert manager.sessions.is_config_locked("aabbccddeeff")
        await manager.sessions.async_unload()

    asyncio.run(run())


def test_hung_reconciliation_restore_times_out_to_retained_recovery() -> None:
    class HungRestoreBuilder(UncertainUpdateBuilder):
        async def async_restore_content(
            self,
            configuration: str,
            content: str,
            expected_current_sha256: str | None = None,
        ) -> None:
            del configuration, content, expected_current_sha256
            self.calls.append("restore")
            await asyncio.Event().wait()

    async def run() -> None:
        builder = HungRestoreBuilder("proposed")
        manager = _manager(builder, Persistence(), reconciliation_timeout=0.01)
        preview = await _preview(manager)

        status = await asyncio.wait_for(
            manager.async_confirm_write(preview.transaction_id, "admin"), 1
        )

        assert status.evidence[-1] is TransactionEvidenceCode.WRITE_RECOVERY_REQUIRED
        assert manager.sessions.is_config_locked("aabbccddeeff")
        await manager.sessions.async_unload()

    asyncio.run(run())


def test_unload_bounds_hung_reconciliation_then_marks_and_scrubs() -> None:
    class HungReadBuilder(UncertainUpdateBuilder):
        def __init__(self) -> None:
            super().__init__("proposed")
            self.read_started = asyncio.Event()

        async def async_get_config(self, configuration: str) -> ESPHomeConfigSnapshot:
            del configuration
            self.calls.append("read")
            self.read_started.set()
            await asyncio.Event().wait()
            raise AssertionError("unreachable")

    async def run() -> None:
        sessions = SessionManager(unload_timeout=0.01)
        builder = HungReadBuilder()
        manager = _manager(
            builder,
            Persistence(),
            sessions=sessions,
            reconciliation_timeout=10,
        )
        preview = await _preview(manager)
        internal = sessions._get_transaction(preview.transaction_id)
        write = asyncio.create_task(
            manager.async_confirm_write(preview.transaction_id, "admin")
        )
        await asyncio.wait_for(builder.read_started.wait(), 1)

        await asyncio.wait_for(sessions.async_unload(), 1)

        assert not sessions.is_config_locked("aabbccddeeff")
        assert internal.evidence[-1] is TransactionEvidenceCode.WRITE_RECOVERY_REQUIRED
        assert internal.plan is None and internal.prior_content is None
        assert write.done()

    asyncio.run(run())


@pytest.mark.parametrize("with_controller", (False, True))
def test_unload_timeout_does_not_wait_for_cancellation_suppression(with_controller: bool) -> None:
    from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
        EntryWebsocketController,
    )

    class CancellationSuppressingBuilder(UncertainUpdateBuilder):
        def __init__(self) -> None:
            super().__init__("proposed")
            self.read_started = asyncio.Event()
            self.cancel_seen = asyncio.Event()
            self.release = asyncio.Event()

        async def async_get_config(self, configuration: str) -> ESPHomeConfigSnapshot:
            del configuration
            self.calls.append("read")
            self.read_started.set()
            try:
                await asyncio.Event().wait()
            except asyncio.CancelledError:
                self.cancel_seen.set()
                await self.release.wait()
            return _source("proposed")

    async def run() -> None:
        sessions = SessionManager(unload_timeout=0.01)
        builder = CancellationSuppressingBuilder()
        manager = _manager(
            builder,
            Persistence(),
            sessions=sessions,
            reconciliation_timeout=10,
        )
        preview = await _preview(manager)
        internal = sessions._get_transaction(preview.transaction_id)
        write = asyncio.create_task(
            manager.async_confirm_write(preview.transaction_id, "admin")
        )
        await asyncio.wait_for(builder.read_started.wait(), 1)

        if with_controller:
            controller = EntryWebsocketController(None, sessions, None)
            controller.transactions = manager
            with pytest.raises(ExceptionGroup):
                await asyncio.wait_for(controller.async_close(), 1)
            assert sessions.is_config_locked("aabbccddeeff")
            assert internal.plan is not None and internal.prior_content == "prior"
        else:
            await asyncio.wait_for(sessions.async_unload(), 1)
            assert not sessions.is_config_locked("aabbccddeeff")
            assert internal.plan is None and internal.prior_content is None
            assert not write.done()
        assert builder.cancel_seen.is_set()
        assert internal.evidence[-1] is TransactionEvidenceCode.WRITE_RECOVERY_REQUIRED
        builder.release.set()
        with pytest.raises(asyncio.CancelledError):
            await asyncio.wait_for(write, 1)
        if with_controller:
            await controller.async_close()
            assert builder.remote_content == "prior"
            assert internal.closed

    asyncio.run(run())


def test_confirmations_and_verified_persistence_are_separate() -> None:
    async def run() -> None:
        builder, persistence = Builder(), Persistence()
        manager = _manager(builder, persistence)
        preview = await _preview(manager)
        with pytest.raises(PermissionError):
            await manager.async_confirm_write(preview.transaction_id, "")
        status = await manager.async_confirm_write(preview.transaction_id, "admin")
        assert status.state is ConfigTransactionState.VALIDATED
        status = await manager.async_compile(preview.transaction_id)
        assert status.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert not persistence.saved
        with pytest.raises(PermissionError):
            await manager.async_confirm_install(preview.transaction_id, "")
        status = await manager.async_confirm_install(preview.transaction_id, "admin")
        assert status.state is ConfigTransactionState.VERIFIED
        assert not status.full_meter_configuration_verified
        assert builder.calls == [
            "write", "validate", "read", "compile", "read", "read", "read", "upload", "read"
        ]
        saved = persistence.saved[0][1][0]  # type: ignore[index]
        assert (
            saved.config_sha256 == sha256(_plan().proposed_content.encode()).hexdigest()
        )
        assert not manager.sessions.is_config_locked("aabbccddeeff")
        with pytest.raises(KeyError):
            manager.status(preview.transaction_id)

    asyncio.run(run())


@pytest.mark.parametrize(
    "validation",
    (
        Job(False, "server says credential-without-a-label"),
        ConnectionError("lost secret"),
    ),
)
def test_validation_failure_or_disconnect_restores_exact_source_once(
    validation: Job | BaseException,
) -> None:
    async def run() -> None:
        builder = Builder(validation=(validation,))
        manager = _manager(builder, Persistence())
        preview = await _preview(manager, content="exact prior bytes\n")
        status = await manager.async_confirm_write(preview.transaction_id, "admin")
        assert status.state is ConfigTransactionState.ROLLED_BACK
        assert builder.calls == ["write", "validate", "restore"]
        assert builder.restored_content == "exact prior bytes\n"
        assert "secret" not in repr(status)
        assert not manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


def test_validation_detail_is_useful_bounded_and_never_contains_raw_text() -> None:
    async def run() -> None:
        summary = "0 errors; errorless; 2 warnings; token=top-secret"
        output = (
            "ERROR: one real diagnostic",
            "WARNING: one real diagnostic",
            "123 errors in arbitrary numeric text password=hunter2",
        )
        builder = Builder(validation=(Job(False, summary, output, 17),))
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)

        status = await manager.async_confirm_write(preview.transaction_id, "admin")

        assert status.validation_detail is not None
        assert status.validation_detail.code == 17
        assert status.validation_detail.reported_error_count is None
        assert status.validation_detail.reported_warning_count is None
        assert status.validation_detail.error_record_count == 1
        assert status.validation_detail.warning_record_count == 1
        assert "top-secret" not in repr(status) and "hunter2" not in repr(status)

    asyncio.run(run())


def test_validation_detail_prefers_structured_protocol_counts() -> None:
    async def run() -> None:
        builder = Builder(
            validation=(Job(False, "arbitrary errorless text", (), 17, 0, 2),)
        )
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)

        status = await manager.async_confirm_write(preview.transaction_id, "admin")

        assert status.validation_detail is not None
        assert status.validation_detail.reported_error_count == 0
        assert status.validation_detail.reported_warning_count == 2
        assert status.validation_detail.error_record_count == 0
        assert status.validation_detail.warning_record_count == 0

    asyncio.run(run())


def test_validation_detail_counts_esphome_failed_config_without_exposing_output() -> None:
    async def run() -> None:
        builder = Builder(
            validation=(
                Job(
                    False,
                    "",
                    (
                        "Failed config",
                        "sensor.atm90e32: [source meter.yaml:42]",
                        "  invalid value token=top-secret",
                    ),
                    2,
                ),
            )
        )
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)

        status = await manager.async_confirm_write(preview.transaction_id, "admin")

        assert status.validation_detail is not None
        assert status.validation_detail.code == 2
        assert status.validation_detail.error_record_count == 1
        assert "meter.yaml" not in repr(status)
        assert "top-secret" not in repr(status)

    asyncio.run(run())


def test_rollback_failure_retains_exact_source_and_retry_handle() -> None:
    async def run() -> None:
        builder = Builder(
            validation=(ConnectionError("validation disconnected"),),
            restore_error=ConnectionError("restore failed"),
        )
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)
        with pytest.raises(RollbackFailedError, match="rollback failed"):
            await manager.async_confirm_write(preview.transaction_id, "admin")
        assert builder.calls == ["write", "validate", "restore"]
        status = manager.status(preview.transaction_id)
        internal = manager.sessions._get_transaction(preview.transaction_id)
        assert status.rollback_available
        assert internal.prior_content == "prior"
        assert manager.sessions.is_config_locked("aabbccddeeff")

        builder.restore_error = None
        restored = await manager.async_rollback(preview.transaction_id)

        assert restored.state is ConfigTransactionState.ROLLED_BACK
        assert builder.remote_content == "prior"
        assert not manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


@pytest.mark.parametrize("compiled", (False, True))
def test_expiry_owns_restore_before_scrubbing_written_configuration(compiled: bool) -> None:
    async def run() -> None:
        now = 0.0
        builder = Builder()
        manager = ConfigTransactionManager(
            builder,
            Verifier(_evidence()),
            Persistence(),
            SessionManager(),
            confirmation_ttl=1,
            clock=lambda: now,
        )
        preview = await _preview(manager, content="exact prior bytes\n")
        await manager.async_confirm_write(preview.transaction_id, "admin")
        if compiled:
            assert (await manager.async_compile(preview.transaction_id)).state is (
                ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
            )
        internal = manager.sessions._get_transaction(preview.transaction_id)
        now = 2.0

        with pytest.raises(KeyError, match="expired"):
            manager.status(preview.transaction_id)
        for _ in range(10):
            if manager.sessions._get_transaction(preview.transaction_id) is None:
                break
            await asyncio.sleep(0)

        assert builder.calls[-1] == "restore"
        assert builder.remote_content == "exact prior bytes\n"
        assert internal.prior_content is None
        assert manager.sessions._get_transaction(preview.transaction_id) is None
        assert not manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


def test_compile_failure_has_one_shot_rollback_and_no_raw_output() -> None:
    async def run() -> None:
        huge = "credential-without-label-" + "x" * 1_000_000
        builder = Builder(compile=Job(False, huge, (huge,) * 200))
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        status = await manager.async_compile(preview.transaction_id)
        internal = manager.sessions._get_transaction(preview.transaction_id)
        assert (
            status.state is ConfigTransactionState.FAILED and status.rollback_available
        )
        assert status.evidence == (TransactionEvidenceCode.COMPILE_FAILED,)
        assert "credential" not in repr(status) and len(repr(status)) < 4_096
        assert "upload" not in builder.calls and manager.sessions.is_config_locked(
            "aabbccddeeff"
        )
        assert (
            await manager.async_rollback(preview.transaction_id)
        ).state is ConfigTransactionState.ROLLED_BACK
        assert internal.plan is None
        assert internal.prior_content is None
        assert builder.calls.count("restore") == 1
        with pytest.raises(KeyError):
            await manager.async_rollback(preview.transaction_id)

    asyncio.run(run())


def test_write_and_compile_claims_are_atomic_across_awaits() -> None:
    async def run() -> None:
        builder = Builder()
        release = builder.pause("write")
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)
        first = asyncio.create_task(
            manager.async_confirm_write(preview.transaction_id, "admin")
        )
        await asyncio.wait_for(builder.started["write"].wait(), 1)
        duplicate = asyncio.create_task(
            manager.async_confirm_write(preview.transaction_id, "admin")
        )
        release.set()
        await first
        with pytest.raises(RuntimeError):
            await duplicate
        assert builder.calls.count("write") == 1

        builder2 = Builder()
        release2 = builder2.pause("compile")
        manager2 = _manager(builder2, Persistence())
        preview2 = await _preview(manager2)
        await manager2.async_confirm_write(preview2.transaction_id, "admin")
        first2 = asyncio.create_task(manager2.async_compile(preview2.transaction_id))
        await asyncio.wait_for(builder2.started["compile"].wait(), 1)
        duplicate2 = asyncio.create_task(
            manager2.async_compile(preview2.transaction_id)
        )
        release2.set()
        await first2
        with pytest.raises(RuntimeError):
            await duplicate2
        assert builder2.calls.count("compile") == 1

    asyncio.run(run())


def test_rollback_claim_is_atomic_and_replay_safe() -> None:
    async def run() -> None:
        builder = Builder(compile=Job(False))
        release = builder.pause("restore")
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        first = asyncio.create_task(manager.async_rollback(preview.transaction_id))
        await asyncio.wait_for(builder.started["restore"].wait(), 1)
        duplicate = asyncio.create_task(manager.async_rollback(preview.transaction_id))
        release.set()
        await first
        with pytest.raises((KeyError, RuntimeError)):
            await duplicate
        assert builder.calls.count("restore") == 1

    asyncio.run(run())


def test_upload_disconnect_retains_verification_and_never_persists() -> None:
    async def run() -> None:
        persistence = Persistence()
        manager = _manager(
            Builder(upload=ConnectionError("token value leaked")), persistence
        )
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        status = await manager.async_confirm_install(preview.transaction_id, "admin")
        assert status.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert status.evidence == (TransactionEvidenceCode.UPLOAD_OUTCOME_UNKNOWN,)
        assert "token" not in repr(status) and not persistence.saved
        assert manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


def test_upload_progress_is_live_structured_and_bounded() -> None:
    async def run() -> None:
        builder = Builder()
        release = builder.pause("upload")
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        install = asyncio.create_task(
            manager.async_confirm_install(preview.transaction_id, "admin")
        )
        await asyncio.wait_for(builder.started["upload"].wait(), 1)

        live = manager.status(preview.transaction_id)
        assert live.state is ConfigTransactionState.INSTALLING
        assert len(live.upload_progress) <= 32
        assert live.upload_progress[-1].percentage == 100
        assert all(
            item.stage is JobProgressStage.UPLOADING for item in live.upload_progress
        )
        assert len(repr(live.upload_progress).encode()) <= 2_048

        release.set()
        assert (await install).state is ConfigTransactionState.VERIFIED

    asyncio.run(run())


def test_compile_progress_is_live_and_structured() -> None:
    async def run() -> None:
        builder = Builder()
        release = builder.pause("compile")
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        compile_job = asyncio.create_task(manager.async_compile(preview.transaction_id))
        await asyncio.wait_for(builder.started["compile"].wait(), 1)

        live = manager.status(preview.transaction_id)
        assert live.state is ConfigTransactionState.VALIDATED
        assert live.upload_progress == (
            JobProgress(JobProgressStage.TRANSFER, 65),
        )

        release.set()
        completed = await compile_job
        assert completed.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert completed.upload_progress == ()

    asyncio.run(run())


def test_persistent_entity_mismatch_preserves_install_retry() -> None:
    async def run() -> None:
        mismatch = ReconnectEvidence(
            "aabbccddeeff", _topology(), {**_evidence().ct_names, 1: "Wrong"}, 6
        )
        verifier = Verifier(mismatch)
        sessions = SessionManager()
        manager = ConfigTransactionManager(
            Builder(),
            verifier,
            Persistence(),
            sessions,
            reconnect_timeout=0.01,
            reconnect_backoff_initial=0.001,
        )
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)

        retry = await manager.async_confirm_install(preview.transaction_id, "admin")
        assert retry.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert retry.evidence == (TransactionEvidenceCode.ENTITY_MISMATCH,)
        assert sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


def test_rebooting_meter_waits_and_verifies_without_second_upload(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        delays: list[float] = []

        async def wait(delay: float) -> None:
            delays.append(delay)

        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.config_transaction.asyncio.sleep",
            wait,
        )
        verifier = Verifier(
            [
                OSError("meter is rebooting"),
                OSError("meter is rebooting"),
                OSError("meter is rebooting"),
                _evidence(),
            ]
        )
        builder = Builder()
        manager = ConfigTransactionManager(
            builder, verifier, Persistence(), SessionManager()
        )
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)

        completed = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert completed.state is ConfigTransactionState.VERIFIED
        assert verifier.calls == 4
        assert delays
        assert builder.calls.count("upload") == 1

    asyncio.run(run())


def test_cancellation_during_reboot_wait_retains_verification(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        waiting = asyncio.Event()

        async def wait(_delay: float) -> None:
            waiting.set()
            await asyncio.Event().wait()

        monkeypatch.setattr(
            "custom_components.circuitsetup_energy_meter_helper.config_transaction.asyncio.sleep",
            wait,
        )
        manager = ConfigTransactionManager(
            Builder(),
            Verifier(OSError("meter is rebooting")),
            Persistence(),
            SessionManager(),
        )
        preview = await _preview(manager)
        statuses: list[TransactionStatus] = []
        manager.subscribe(preview.transaction_id, statuses.append)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        install = asyncio.create_task(
            manager.async_confirm_install(preview.transaction_id, "admin")
        )
        await waiting.wait()

        install.cancel()
        with pytest.raises(asyncio.CancelledError):
            await install

        assert statuses[-1].state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert statuses[-1].evidence == (TransactionEvidenceCode.RECONNECT_UNAVAILABLE,)
        assert manager.active_status("aabbccddeeff") is not None

    asyncio.run(run())


def test_transient_reconnect_error_recovers_during_install_verification() -> None:
    async def run() -> None:
        verifier = Verifier([ConnectionError("device still booting"), _evidence()])
        persistence = Persistence()
        manager = ConfigTransactionManager(
            Builder(), verifier, persistence, SessionManager()
        )
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)

        completed = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert completed.state is ConfigTransactionState.VERIFIED
        assert verifier.calls == 2
        assert persistence.saved

    asyncio.run(run())


@pytest.mark.parametrize(
    ("reconnect_timeout", "reconnect_backoff_initial"),
    ((float("nan"), 1.0), (1.0, float("inf"))),
)
def test_reconnect_timing_must_be_finite(
    reconnect_timeout: float, reconnect_backoff_initial: float
) -> None:
    with pytest.raises(ValueError, match="reconnect timing"):
        ConfigTransactionManager(
            Builder(),
            Verifier(_evidence()),
            Persistence(),
            SessionManager(),
            reconnect_timeout=reconnect_timeout,
            reconnect_backoff_initial=reconnect_backoff_initial,
        )


def test_reconnect_exhaustion_preserves_manual_install_retry() -> None:
    async def run() -> None:
        unavailable = ConnectionError("device still booting")
        verifier = Verifier(unavailable)
        sessions = SessionManager()
        manager = ConfigTransactionManager(
            Builder(),
            verifier,
            Persistence(),
            sessions,
            reconnect_timeout=0.01,
            reconnect_backoff_initial=0.001,
        )
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)

        retry = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert verifier.calls >= 1
        assert retry.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert retry.evidence == (TransactionEvidenceCode.RECONNECT_UNAVAILABLE,)
        assert not retry.rollback_available
        assert sessions.is_config_locked("aabbccddeeff")

        exhausted_calls = verifier.calls
        verifier.evidence = _evidence()
        completed = await manager.async_confirm_install(preview.transaction_id, "admin")
        assert completed.state is ConfigTransactionState.VERIFIED
        assert completed.evidence == ()
        assert verifier.calls == exhausted_calls + 1
        assert manager._device_builder.calls.count("upload") == 1

    asyncio.run(run())


@pytest.mark.parametrize(
    ("evidence", "code"),
    (
        (_evidence("bb"), TransactionEvidenceCode.IDENTITY_MISMATCH),
        (
            ReconnectEvidence("aabbccddeeff", _topology(1), _evidence().ct_names, 6),
            TransactionEvidenceCode.TOPOLOGY_MISMATCH,
        ),
        (
            ReconnectEvidence("aabbccddeeff", _topology(), {}, 6),
            TransactionEvidenceCode.ENTITY_MISMATCH,
        ),
        (
            ReconnectEvidence(
                "aabbccddeeff", _topology(), {**_evidence().ct_names, 1: "Wrong"}, 6
            ),
            TransactionEvidenceCode.ENTITY_MISMATCH,
        ),
        (
            ReconnectEvidence("aabbccddeeff", _topology(), _evidence().ct_names, 5),
            TransactionEvidenceCode.SENSOR_COUNT_MISMATCH,
        ),
    ),
)
def test_reconnect_rejects_wrong_identity_topology_entities_or_count(
    evidence: ReconnectEvidence,
    code: TransactionEvidenceCode,
) -> None:
    async def run() -> None:
        persistence = Persistence()
        manager = _manager(Builder(), persistence, evidence=evidence)
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        status = await manager.async_confirm_install(preview.transaction_id, "admin")
        retryable = code in {
            TransactionEvidenceCode.ENTITY_MISMATCH,
            TransactionEvidenceCode.SENSOR_COUNT_MISMATCH,
        }
        assert status.state is (
            ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
            if retryable
            else ConfigTransactionState.FAILED
        )
        assert status.evidence == (code,)
        assert not persistence.saved
        assert manager.sessions.is_config_locked("aabbccddeeff") is retryable

    asyncio.run(run())


def test_persistence_failure_retries_metadata_without_uploading_again() -> None:
    async def run() -> None:
        builder = Builder()
        persistence = Persistence(OSError("disk secret"))
        manager = _manager(builder, persistence)
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        status = await manager.async_confirm_install(preview.transaction_id, "admin")
        assert status.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert status.evidence == (TransactionEvidenceCode.PERSISTENCE_FAILED,)
        assert not status.rollback_available
        assert "secret" not in repr(status)
        assert manager.sessions.is_config_locked("aabbccddeeff")

        persistence.error = None
        status = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert status.state is ConfigTransactionState.VERIFIED
        assert status.evidence == ()
        assert builder.calls.count("upload") == 1
        assert not manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


def test_persistence_retry_can_be_abandoned_without_rollback() -> None:
    async def run() -> None:
        builder = Builder()
        manager = _manager(builder, Persistence(OSError("disk secret")))
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        retry = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert retry.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert not retry.rollback_available
        abandoned = await manager.async_abandon(preview.transaction_id)

        assert abandoned.state is ConfigTransactionState.FAILED
        assert abandoned.evidence[-1] is TransactionEvidenceCode.CANCELLED
        assert builder.restored_content is None
        assert not manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())


def test_cancellation_after_write_restores_and_upload_cancel_retains_verification() -> None:
    async def run() -> None:
        builder = Builder()
        builder.pause("validate")
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)
        task = asyncio.create_task(
            manager.async_confirm_write(preview.transaction_id, "admin")
        )
        await asyncio.wait_for(builder.started["validate"].wait(), 1)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert builder.calls == ["write", "validate", "restore"]
        assert not manager.sessions.is_config_locked("aabbccddeeff")

        builder2, persistence2 = Builder(), Persistence()
        builder2.pause("upload")
        manager2 = _manager(builder2, persistence2)
        preview2 = await _preview(manager2)
        await manager2.async_confirm_write(preview2.transaction_id, "admin")
        await manager2.async_compile(preview2.transaction_id)
        task2 = asyncio.create_task(
            manager2.async_confirm_install(preview2.transaction_id, "admin")
        )
        await asyncio.wait_for(builder2.started["upload"].wait(), 1)
        task2.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task2
        assert not persistence2.saved and manager2.sessions.is_config_locked(
            "aabbccddeeff"
        )
        assert manager2.status(preview2.transaction_id).state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED

    asyncio.run(run())


def test_unload_cancels_tasks_and_mac_case_uses_one_lock() -> None:
    async def run() -> None:
        sessions, builder = SessionManager(), Builder()
        builder.pause("validate")
        manager = _manager(builder, Persistence(), sessions=sessions)
        first, second = (
            await _preview(manager, mac="AABBCCDDEEFF"),
            await _preview(manager, mac="aabbccddeeff"),
        )
        task1 = asyncio.create_task(
            manager.async_confirm_write(first.transaction_id, "admin")
        )
        await asyncio.wait_for(builder.started["validate"].wait(), 1)
        task2 = asyncio.create_task(
            manager.async_confirm_write(second.transaction_id, "admin")
        )
        await asyncio.sleep(0)
        assert (
            sessions.is_config_locked("AABBCCDDEEFF")
            and builder.calls.count("write") == 1
        )
        await sessions.async_unload()
        assert task1.cancelled() and task2.cancelled()
        assert not sessions.is_config_locked("aabbccddeeff")
        with pytest.raises(KeyError):
            manager.status(first.transaction_id)

    asyncio.run(run())


def test_stale_rollback_cannot_release_new_lease() -> None:
    async def run() -> None:
        sessions, builder = SessionManager(), Builder(compile=Job(False))
        manager = _manager(builder, Persistence(), sessions=sessions)
        first = await _preview(manager, mac="AABBCCDDEEFF")
        await manager.async_confirm_write(first.transaction_id, "admin")
        await manager.async_compile(first.transaction_id)
        builder.pause("validate")
        second = await _preview(manager, mac="aabbccddeeff")
        second_task = asyncio.create_task(
            manager.async_confirm_write(second.transaction_id, "admin")
        )
        await asyncio.sleep(0)
        await manager.async_rollback(first.transaction_id)
        await asyncio.wait_for(builder.started["validate"].wait(), 1)
        assert sessions.is_config_locked("aabbccddeeff")
        with pytest.raises(KeyError):
            await manager.async_rollback(first.transaction_id)
        assert sessions.is_config_locked("aabbccddeeff")
        await sessions.async_unload()
        with pytest.raises(asyncio.CancelledError):
            await second_task

    asyncio.run(run())


def test_spi_failure_retains_pin_evidence_and_blocks_verified_persistence() -> None:
    from custom_components.circuitsetup_energy_meter_helper import log_parser
    from custom_components.circuitsetup_energy_meter_helper.websocket_api import (
        sanitize_payload,
    )

    async def run() -> None:
        builder = Builder()
        persistence = Persistence()
        manager = _manager(
            builder, persistence, evidence=log_parser.MeterCommunicationError((0, 16))
        )
        preview = await _preview(manager)
        await manager.async_confirm_write(preview.transaction_id, "admin")
        await manager.async_compile(preview.transaction_id)
        status = await manager.async_confirm_install(preview.transaction_id, "admin")

        assert status.state is ConfigTransactionState.INSTALL_CONFIRMATION_REQUIRED
        assert status.evidence == (TransactionEvidenceCode.METER_COMMUNICATION_FAILED,)
        assert status.communication_failed_cs_pins == (0, 16)
        assert not status.rollback_available
        assert not persistence.saved
        assert "device_verified" not in status.progress
        assert sanitize_payload(status)["communication_failed_cs_pins"] == [0, 16]

        manager._verifier.evidence = _evidence()
        recovered = await manager.async_confirm_install(preview.transaction_id, "admin")
        assert recovered.state is ConfigTransactionState.VERIFIED
        assert recovered.communication_failed_cs_pins == ()
        assert recovered.evidence == ()
        assert persistence.saved

    asyncio.run(run())


def test_concurrent_edit_does_not_restore_foreign_content() -> None:
    class ChangedBuilder(Builder):
        async def async_update_config(
            self, snapshot: ESPHomeConfigSnapshot, proposed: str
        ) -> None:
            del snapshot, proposed
            self.calls.append("write")
            raise ConfigChangedError("expected", "actual")

    async def run() -> None:
        builder = ChangedBuilder()
        manager = _manager(builder, Persistence())
        preview = await _preview(manager)
        with pytest.raises(ConfigChangedError):
            await manager.async_confirm_write(preview.transaction_id, "admin")
        assert builder.calls == ["write"]
        assert not manager.sessions.is_config_locked("aabbccddeeff")

    asyncio.run(run())
