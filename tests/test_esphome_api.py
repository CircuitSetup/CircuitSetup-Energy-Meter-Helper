"""Tests for the isolated secondary ESPHome API connection."""

from __future__ import annotations

import asyncio
import sys
from collections.abc import Callable, Coroutine
from dataclasses import dataclass, replace
from enum import IntEnum
from pathlib import Path
from time import monotonic
from types import ModuleType, SimpleNamespace
from typing import Any

import pytest

try:
    from aioesphomeapi import (
        InvalidEncryptionKeyAPIError,
        LogLevel,
        RequiresEncryptionAPIError,
    )
except ModuleNotFoundError:

    class LogLevel(IntEnum):
        LOG_LEVEL_NONE = 0
        LOG_LEVEL_DEBUG = 5

    class InvalidEncryptionKeyAPIError(RuntimeError):
        pass

    class RequiresEncryptionAPIError(RuntimeError):
        pass

    aioesphomeapi = ModuleType("aioesphomeapi")
    aioesphomeapi.LogLevel = LogLevel  # type: ignore[attr-defined]
    sys.modules["aioesphomeapi"] = aioesphomeapi

from custom_components.circuitsetup_energy_meter_helper.calibration_engine import (
    CalibrationEngine,
)
from custom_components.circuitsetup_energy_meter_helper.esphome_api import (
    ESPHomeApiRepairRequired,
    ESPHomeApiSession,
    ESPHomeIdentityError,
    ESPHomeReconnectError,
    ESPHomeSecurityError,
    ESPHomeSessionDisconnectedError,
    sanitize_control_text,
)
from custom_components.circuitsetup_energy_meter_helper.log_parser import (
    LogEvidenceError,
    MeterCommunicationError,
    OffsetTableSnapshot,
)
from custom_components.circuitsetup_energy_meter_helper.session_manager import (
    SessionManager,
)
from custom_components.circuitsetup_energy_meter_helper.state_tracker import (
    FreshWindowError,
)


def test_line_preserving_controls_strip_whole_multiline_terminal_sequences() -> None:
    value = "First\r\n\x1b]hidden\nOSC payload\x07Second\rThird\x00\x85\x1b[31m"
    assert sanitize_control_text(value) == "FirstSecondThird"
    assert (
        sanitize_control_text(value, preserve_line_breaks=True)
        == "First\nSecond\nThird"
    )


@dataclass(slots=True)
class NumberState:
    key: int
    state: float
    device_id: int = 0
    missing_state: bool = False


@dataclass(slots=True)
class SensorState:
    key: int
    state: float
    device_id: int = 0


@dataclass(slots=True)
class FakeEntry:
    entry_id: str = "meter"
    unique_id: str = "AA:BB:CC:DD:EE:FF"
    data: dict[str, Any] | None = None
    runtime_data: object | None = None

    def __post_init__(self) -> None:
        if self.data is None:
            self.data = {
                "host": "meter.local",
                "port": 6053,
                "password": "do-not-retain",
                "noise_psk": "also-do-not-retain",
            }
        if self.runtime_data is None:
            self.runtime_data = object()


class FakeConfigEntries:
    def __init__(self, entry: FakeEntry | None) -> None:
        self.entry = entry

    def async_get_entry(self, entry_id: str) -> FakeEntry | None:
        if self.entry is not None and self.entry.entry_id == entry_id:
            return self.entry
        return None

    def async_entries(self, domain: str) -> list[FakeEntry]:
        del domain
        return []


class FakeHass:
    def __init__(self, entry: FakeEntry | None = None) -> None:
        self.config_entries = FakeConfigEntries(entry or FakeEntry())
        self.config = SimpleNamespace(
            components=set(),
            time_zone="America/New_York", config_dir=".",
            path=lambda *parts: str(Path(".").joinpath(*parts)),
        )
        self.data: dict[str, object] = {}

    def async_create_task(
        self, coroutine: Coroutine[Any, Any, Any]
    ) -> asyncio.Task[Any]:
        return asyncio.create_task(coroutine)

    def verify_event_loop_thread(self, name: str) -> None:
        del name


class FakeClient:
    def __init__(
        self,
        mac: str = "aa-bb-cc-dd-ee-ff",
        *,
        connect_error: Exception | None = None,
        acknowledge_numbers: bool = True,
        unsubscribe_error: Exception | None = None,
    ) -> None:
        self.mac = mac
        self.connect_error = connect_error
        self.acknowledge_numbers = acknowledge_numbers
        self.unsubscribe_error = unsubscribe_error
        self.events: list[str] = []
        self.on_stop: Callable[[bool], Coroutine[Any, Any, None]] | None = None
        self.on_state: Callable[[object], None] | None = None
        self.on_log: Callable[[object], None] | None = None
        self.log_unsubscribed = 0
        self.disconnects = 0
        self.log_levels: list[object] = []
        self.dump_configs: list[bool | None] = []

    async def connect(
        self,
        on_stop: Callable[[bool], Coroutine[Any, Any, None]],
        *,
        login: bool,
    ) -> None:
        self.events.append(f"connect:{login}")
        self.on_stop = on_stop
        if self.connect_error is not None:
            raise self.connect_error

    async def device_info_and_list_entities(
        self,
    ) -> tuple[object, list[object], list[object]]:
        self.events.append("list")
        return SimpleNamespace(mac_address=self.mac), [SimpleNamespace(key=7)], []

    def subscribe_states(self, callback: Callable[[object], None]) -> None:
        self.events.append("states")
        self.on_state = callback

    def subscribe_logs(
        self,
        callback: Callable[[object], None],
        log_level: object,
        dump_config: bool | None = None,
    ) -> Callable[[], None]:
        self.events.append("logs")
        self.on_log = callback
        self.log_levels.append(log_level)
        self.dump_configs.append(dump_config)

        def unsubscribe() -> None:
            self.log_unsubscribed += 1
            if self.on_log is callback:
                self.on_log = None
            if self.unsubscribe_error is not None:
                raise self.unsubscribe_error

        return unsubscribe

    def number_command(self, key: int, state: float, device_id: int = 0) -> None:
        self.events.append(f"number:{device_id}:{key}:{state}")
        if self.acknowledge_numbers:
            assert self.on_state is not None
            self.on_state(NumberState(key, state, device_id))

    def button_command(self, key: int, device_id: int = 0) -> None:
        self.events.append(f"button:{device_id}:{key}")

    async def disconnect(self, force: bool = False) -> None:
        self.events.append(f"disconnect:{force}")
        self.disconnects += 1


class GatedClient(FakeClient):
    def __init__(
        self, *, gate_connect: bool = False, gate_disconnect: bool = False
    ) -> None:
        super().__init__()
        self.gate_connect = gate_connect
        self.gate_disconnect = gate_disconnect
        self.connect_started = asyncio.Event()
        self.connect_release = asyncio.Event()
        self.disconnect_started = asyncio.Event()
        self.disconnect_release = asyncio.Event()
        self.disconnect_finished = False

    async def connect(
        self,
        on_stop: Callable[[bool], Coroutine[Any, Any, None]],
        *,
        login: bool,
    ) -> None:
        await super().connect(on_stop, login=login)
        self.connect_started.set()
        if self.gate_connect:
            await self.connect_release.wait()

    async def disconnect(self, force: bool = False) -> None:
        self.disconnect_started.set()
        if self.gate_disconnect:
            await self.disconnect_release.wait()
        await super().disconnect(force)
        self.disconnect_finished = True


class StopDuringReadyClient(FakeClient):
    def __init__(
        self, stop_during: str, *, unsubscribe_error: Exception | None = None
    ) -> None:
        super().__init__(unsubscribe_error=unsubscribe_error)
        self.stop_during = stop_during

    async def device_info_and_list_entities(
        self,
    ) -> tuple[object, list[object], list[object]]:
        result = await super().device_info_and_list_entities()
        if self.stop_during == "list":
            assert self.on_stop is not None
            await self.on_stop(False)
        return result

    def subscribe_states(self, callback: Callable[[object], None]) -> None:
        super().subscribe_states(callback)
        if self.stop_during == "states":
            self._stop_synchronously()

    def subscribe_logs(
        self,
        callback: Callable[[object], None],
        log_level: object,
        dump_config: bool | None = None,
    ) -> Callable[[], None]:
        unsubscribe = super().subscribe_logs(callback, log_level, dump_config)
        if self.stop_during == "logs":
            self._stop_synchronously()
        return unsubscribe

    def _stop_synchronously(self) -> None:
        """Run the callback inline to probe the no-await subscription boundary."""
        assert self.on_stop is not None
        stopped = self.on_stop(False)
        with pytest.raises(StopIteration):
            stopped.send(None)


def make_session(
    clients: list[FakeClient],
    *,
    entry: FakeEntry | None = None,
    hass: FakeHass | None = None,
    max_log_lines: int = 200,
    max_log_bytes: int = 64 * 1024,
) -> ESPHomeApiSession:
    hass = hass or FakeHass(entry)

    async def get_zeroconf(_: object) -> object:
        return "zeroconf"

    def create_client(
        received_hass: object,
        received_entry: FakeEntry,
        zeroconf: object,
        *,
        noise_psk: str | None,
    ) -> FakeClient:
        assert received_hass is hass
        assert received_entry is hass.config_entries.entry
        assert zeroconf == "zeroconf"
        assert noise_psk == "also-do-not-retain"
        return clients.pop(0)

    return ESPHomeApiSession(
        hass,
        "meter",
        client_factory=create_client,
        zeroconf_factory=get_zeroconf,
        max_log_lines=max_log_lines,
        max_log_bytes=max_log_bytes,
    )


def test_connect_uses_loaded_entry_and_subscribes_before_ready() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])

        await session.async_connect()

        assert session.connection_generation == 1
        assert session.entities == (SimpleNamespace(key=7),)
        assert client.events == ["connect:True", "list", "states", "logs"]
        assert "do-not-retain" not in repr(session)
        assert "also-do-not-retain" not in repr(session)

    asyncio.run(run())


def test_connect_keeps_initial_states_emitted_during_subscription() -> None:
    class ImmediateStateClient(FakeClient):
        def subscribe_states(self, callback: Callable[[object], None]) -> None:
            super().subscribe_states(callback)
            callback(SensorState(7, 12.5))

    async def run() -> None:
        session = make_session([ImmediateStateClient()])

        await session.async_connect()

        assert next(iter(session.state_cache.values())).state.state == 12.5

    asyncio.run(run())


def test_wait_for_sensor_states_accepts_zero_state_after_connect() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()

        waiting = asyncio.create_task(
            session.async_wait_for_sensor_states(frozenset({(0, 7)}), timeout=1)
        )
        await asyncio.sleep(0)
        assert not waiting.done()
        assert client.on_state is not None
        client.on_state(SensorState(7, 0.0))

        await waiting

    asyncio.run(run())


def test_wrong_mac_disconnects_without_becoming_ready() -> None:
    async def run() -> None:
        client = FakeClient("11:22:33:44:55:66")
        session = make_session([client])

        with pytest.raises(ESPHomeIdentityError, match="different ESPHome device"):
            await session.async_connect()

        assert session.connection_generation == 0
        assert client.disconnects == 1

    asyncio.run(run())


@pytest.mark.parametrize(
    "error",
    (
        RequiresEncryptionAPIError("encryption required"),
        InvalidEncryptionKeyAPIError("invalid key"),
    ),
)
def test_encryption_mismatch_fails_closed(error: Exception) -> None:
    async def run() -> None:
        session = make_session([FakeClient(connect_error=error)])

        with pytest.raises(ESPHomeSecurityError, match="ESPHome API encryption"):
            await session.async_connect()

        assert "invalid key" not in repr(session)

    asyncio.run(run())


def test_reconnect_clears_stale_keys_and_states_and_increments_generation() -> None:
    async def run() -> None:
        first = FakeClient()
        second = FakeClient()
        session = make_session([first, second])
        await session.async_connect()
        assert first.on_state is not None
        first.on_state(SensorState(3, 12.0))
        session.key_resolutions["voltage_a"] = (0, 3)

        await session.async_reconnect()

        assert session.connection_generation == 2
        assert session.key_resolutions == {}
        assert session.state_cache == {}
        assert first.disconnects == 1
        assert second.events[:4] == ["connect:True", "list", "states", "logs"]

        assert second.on_stop is not None
        await second.on_stop(False)
        assert not session.connected
        assert session.state_cache == {}

    asyncio.run(run())


def test_commands_register_acknowledgement_first_and_wait_for_fresh_samples() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()

        acknowledged = await session.async_set_number(4, 123.5, device_id=2)
        await session.async_press_button(9, device_id=2)
        boundary = monotonic()
        waiter = asyncio.create_task(
            session.async_wait_for_sensor_window(
                5, device_id=2, sample_count=2, after=boundary, timeout=0.5
            )
        )
        await asyncio.sleep(0)
        assert client.on_state is not None
        client.on_state(SensorState(5, 10.0, 2))
        client.on_state(SensorState(5, 12.0, 2))

        assert acknowledged.state == 123.5
        assert (await waiter).values == (10.0, 12.0)
        assert client.events[-2:] == ["number:2:4:123.5", "button:2:9"]

    asyncio.run(run())


def test_absolute_sensor_window_accepts_zero_on_the_requested_generation() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        boundary = monotonic()
        waiter = asyncio.create_task(
            session.async_wait_for_absolute_sensor_window(
                5,
                sample_count=3,
                connection_generation=1,
                after=boundary,
                timeout=0.5,
            )
        )
        await asyncio.sleep(0)
        assert client.on_state is not None
        for value in (0.0, -0.1, 0.1):
            client.on_state(SensorState(5, value))

        window = await waiter

        assert window.connection_generation == 1
        assert window.mean == 0.0
        assert window.absolute_peak == 0.1
        assert window.absolute_spread == 0.2

    asyncio.run(run())


def test_absolute_sensor_window_rejects_another_connection_generation() -> None:
    async def run() -> None:
        session = make_session([FakeClient()])
        await session.async_connect()

        with pytest.raises(FreshWindowError, match="generation"):
            await session.async_wait_for_absolute_sensor_window(
                5,
                sample_count=3,
                connection_generation=2,
                timeout=0.5,
            )

    asyncio.run(run())


def test_number_ack_waits_through_transient_unavailable_state() -> None:
    async def run() -> None:
        client = FakeClient(acknowledge_numbers=False)
        session = make_session([client])
        await session.async_connect()
        pending = asyncio.create_task(session.async_set_number(4, 0.0, timeout=0.5))
        await asyncio.sleep(0)
        assert client.on_state is not None

        client.on_state(NumberState(4, 0.0, missing_state=True))
        await asyncio.sleep(0)
        assert not pending.done()

        client.on_state(NumberState(4, 0.0))
        assert (await pending).state == 0.0

    asyncio.run(run())


def test_log_buffer_filters_redacts_and_enforces_both_caps() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client], max_log_lines=2, max_log_bytes=70)
        await session.async_connect()
        assert client.on_log is not None

        client.on_log(SimpleNamespace(message=b"wifi connected\n"))
        client.on_log(
            SimpleNamespace(
                message=(
                    b"\x1b[31mGain calibration started password=secret\x00\n"
                    b"Current gain register verified\n"
                    b"Restore calibration successful\n"
                )
            )
        )

        assert len(session.log_lines) <= 2
        assert sum(len(line.encode()) for line in session.log_lines) <= 70
        assert all(
            "\x1b" not in line and "\x00" not in line for line in session.log_lines
        )
        assert "secret" not in "\n".join(session.log_lines)
        assert "wifi connected" not in session.log_lines

    asyncio.run(run())


def test_log_buffer_retains_exact_offset_button_dispatch_lines() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        assert client.on_log is not None

        client.on_log(
            SimpleNamespace(
                message=(
                    b"[I][atm90e32.button:037] 1. Run Main Meter 1 Offset Cal\n"
                    b"[I][atm90e32.button:060] 2. Run Main Meter 1 Power Offset Cal\n"
                )
            )
        )

        assert session.log_lines[-2:] == (
            "[I][atm90e32.button:037] 1. Run Main Meter 1 Offset Cal",
            "[I][atm90e32.button:060] 2. Run Main Meter 1 Power Offset Cal",
        )

    asyncio.run(run())


def _restore_dump(instance_ids: tuple[str, ...]) -> str:
    return "\n".join(
        line
        for instance_id in instance_ids
        for line in (
            f"[I] [CALIBRATION][{instance_id}] Restoring saved gain calibrations to registers",
            f"[I] [CALIBRATION][{instance_id}] | Phase | voltage_gain | current_gain |",
            f"[I] [CALIBRATION][{instance_id}] | A | 7305 | 27518 |",
            f"[I] [CALIBRATION][{instance_id}] | B | 7305 | 28312 |",
            f"[I] [CALIBRATION][{instance_id}] | C | 7305 | 27518 |",
            f"[I] [CALIBRATION][{instance_id}] Gain calibration loaded and verified successfully.",
        )
    )


def test_engine_waits_for_complete_native_restore_dump() -> None:
    async def ignore_marker(mac: str, marker: object) -> None:
        del mac, marker

    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        engine = CalibrationEngine(SessionManager(), ignore_marker, evidence_timeout=0.02)
        instance_id = "meter_main1"
        restored = asyncio.create_task(
            engine._wait_restore(
                session,
                generation=session.connection_generation,
                expected_instance_ids={instance_id},
                allowed_instance_ids={instance_id},
                expected_categories={instance_id: {"gain"}},
                operation_sequence=1,
                started_after=monotonic(),
                baseline=session.log_lines,
                require_connection=True,
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(SimpleNamespace(message=_restore_dump((instance_id,))))

        assert set(await restored) == {instance_id}

    asyncio.run(run())


def test_restore_capture_survives_public_ring_rollover_and_checks_late_failure() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client], max_log_lines=2, max_log_bytes=120)
        await session.async_connect()
        instance_ids = (
            "meter_main1",
            "meter_main2",
            *(f"addon{board}_{group}" for board in range(1, 7) for group in (1, 2)),
        )
        pending = asyncio.create_task(
            session.async_wait_for_restore(
                connection_generation=session.connection_generation,
                expected_instance_ids=set(instance_ids),
                allowed_instance_ids=set(instance_ids),
                expected_categories={instance_id: {"gain"} for instance_id in instance_ids},
                operation_sequence=7,
                started_after=0.0,
                timeout=0.02,
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(SimpleNamespace(message=_restore_dump(instance_ids)))
        for index in range(250):
            client.on_log(SimpleNamespace(message=f"[CALIBRATION][noise] gain diagnostic {index}"))

        restored = await pending
        assert set(restored) == set(instance_ids)
        assert len(session.log_lines) <= 2

        delayed = asyncio.create_task(
            session.async_wait_for_restore(
                connection_generation=session.connection_generation,
                expected_instance_ids={"addon1_1"},
                allowed_instance_ids={"addon1_1"},
                expected_categories={"addon1_1": {"gain"}},
                operation_sequence=8,
                started_after=0.0,
                timeout=0.02,
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(SimpleNamespace(message=_restore_dump(("addon1_1",))))
        # Deliver the failure on the next loop turn without racing the capture deadline.
        await asyncio.sleep(0)
        client.on_log(
            SimpleNamespace(
                message="[E] [CALIBRATION][addon1_1] Gain verification failed!"
            )
        )
        with pytest.raises(LogEvidenceError, match="verification failed"):
            await delayed

    asyncio.run(run())


def test_restore_capture_rejects_connection_discontinuity_and_overflow() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        disconnected = asyncio.create_task(
            session.async_wait_for_restore(
                connection_generation=session.connection_generation,
                expected_instance_ids={"meter_main1"},
                expected_categories={"meter_main1": {"gain"}},
                operation_sequence=7,
                started_after=0.0,
                timeout=0.02,
            )
        )
        await asyncio.sleep(0)
        assert client.on_stop is not None
        await client.on_stop(False)
        with pytest.raises(ESPHomeSessionDisconnectedError, match="generation"):
            await disconnected

        overflow_client = FakeClient()
        overflow_session = make_session([overflow_client])
        await overflow_session.async_connect()
        overflow = asyncio.create_task(
            overflow_session.async_wait_for_restore(
                connection_generation=overflow_session.connection_generation,
                expected_instance_ids={"meter_main1"},
                expected_categories={"meter_main1": {"gain"}},
                operation_sequence=7,
                started_after=0.0,
                timeout=0.02,
            )
        )
        await asyncio.sleep(0)
        assert overflow_client.on_log is not None
        overflow_client.on_log(
            SimpleNamespace(
                message="\n".join(
                    f"[CALIBRATION][meter_main1] gain diagnostic {index}"
                    for index in range(4097)
                )
            )
        )
        with pytest.raises(ESPHomeApiRepairRequired, match="capture limit"):
            await overflow

    asyncio.run(run())


def test_gain_capture_survives_public_ring_rollover() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client], max_log_lines=2, max_log_bytes=120)
        await session.async_connect()
        dispatched_after = monotonic()
        pending = session.expect_gain_run(
            connection_generation=session.connection_generation,
            operation_sequence=7,
            target_instance_id="meter_main1",
            button_name="3. Run Main Meter 1 Gain Cal",
            dispatched_after=dispatched_after,
            timeout=0.02,
        )
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message=(
                    Path(__file__).parent / "fixtures" / "logs" / "gain_success.log"
                ).read_text(encoding="utf-8")
            )
        )
        for index in range(250):
            client.on_log(SimpleNamespace(message=f"gain diagnostic {index}"))

        assert (await pending).instance_id == "meter_main1"
        assert len(session.log_lines) <= 2

    asyncio.run(run())


def test_native_meter_cadence_uses_fresh_atm_dump_and_resets_on_reconnect() -> None:
    async def run() -> None:
        first, second = FakeClient(), FakeClient()
        session = make_session([first, second])
        await session.async_connect()
        assert first.dump_configs == [True]
        assert first.on_log is not None
        first.on_log(SimpleNamespace(
            message="[C][sensor:111]: Update Interval: 60.0s\n"
                    "[C][atm90e32:366]:   Update Interval: 30.0s\n"
                    "[C][atm90e32:366]:   Update Interval: 5.0s"
        ))
        assert session.meter_update_interval_s == 30
        await session.async_reconnect()
        assert session.meter_update_interval_s is None
        assert second.on_log is not None
        second.on_log(SimpleNamespace(message="[C][atm90e32:366]: Update Interval: 60.0s"))
        assert session.meter_update_interval_s == 60

    asyncio.run(run())


@pytest.mark.parametrize(
    ("version", "responses", "accepted"),
    (
        ("2026.8.2", ("cleared", "empty"), (True, True)),
        ("2026.12.0", ("empty",), (True,)),
        ("2026.8.2", ("empty",), (False,)),
        ("2026.12.0", ("wrong_table",), (False,)),
        ("2026.12.0", ("wrong_chip",), (False,)),
        ("2026.12.0", ("stale",), (False,)),
        ("2026.12.0", ("no_terminal",), (False,)),
        ("2026.8.2", ("failed", "empty"), (False, False)),
    ),
)
def test_gain_clear_checks_fresh_targeted_firmware_evidence(
    version: str, responses: tuple[str, ...], accepted: tuple[bool, ...]
) -> None:
    button = "4. Restore Main Meter 1 Gain Cal"
    phases = ((7301, 28001), (7301, 28002), (7301, 28003))

    def transcript(response: str) -> str:
        target = "meter_main2" if response == "wrong_chip" else "meter_main1"
        header = (
            "No stored gain calibrations to clear. Current values:"
            if response in {"empty", "wrong_table"}
            else "Clearing stored gain calibrations and restoring config-defined values"
        )
        lines = [
            header,
            "| Phase | voltage_gain | current_gain |",
            f"| A | 7301 | {28000 if response == 'wrong_table' else 28001} |",
            "| B | 7301 | 28002 |",
            "| C | 7301 | 28003 |",
            "===============================================",
        ]
        if response in {"cleared", "wrong_chip", "stale"}:
            lines.append("Gain calibrations cleared; config values verified.")
        if response == "failed":
            lines.append("Failed to clear gain calibrations!")
        return "\n".join((
            f"[I][atm90e32.button:012] {button}",
            *(f"[I][atm90e32:827] [CALIBRATION][{target}] {line}" for line in lines),
        ))

    remaining = iter(responses)

    class ClearClient(FakeClient):
        async def device_info_and_list_entities(self) -> tuple[object, list[object], list[object]]:
            _, entities, services = await super().device_info_and_list_entities()
            return SimpleNamespace(mac_address=self.mac, esphome_version=version), entities, services

        def button_command(self, key: int, device_id: int = 0) -> None:
            super().button_command(key, device_id)
            assert self.on_log is not None
            response = next(remaining)
            if response != "stale":
                self.on_log(SimpleNamespace(message=transcript(response)))

    async def run() -> None:
        client = ClearClient()
        session = make_session([client])
        await session.async_connect()
        assert client.on_log is not None
        if "stale" in responses:
            client.on_log(SimpleNamespace(message=transcript("stale")))
        for success in accepted:
            attempt = session.async_clear_gain_calibration(
                47,
                device_id=3,
                connection_generation=session.connection_generation,
                target_instance_id="meter_main1",
                button_name=button,
                expected_phase_gains=phases,
                timeout=0.01,
            )
            if success:
                await attempt
            else:
                with pytest.raises(LogEvidenceError):
                    await attempt
        assert client.events.count("button:3:47") == len(responses)
        await session.async_shutdown()

    asyncio.run(run())


def test_engine_gain_waiter_uses_real_session_capture_signature() -> None:
    async def ignore_marker(mac: str, marker: object) -> None:
        del mac, marker

    async def run() -> None:
        client = FakeClient()
        session = make_session([client], max_log_lines=2, max_log_bytes=120)
        await session.async_connect()
        engine = CalibrationEngine(SessionManager(), ignore_marker, evidence_timeout=0.02)
        dispatched_after = monotonic()
        pending = engine._gain_waiter(
            session,
            generation=session.connection_generation,
            sequence=7,
            instance_id="meter_main1",
            button_name="3. Run Main Meter 1 Gain Cal",
            dispatched_after=dispatched_after,
            timeout=0.02,
        )
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message=(
                    Path(__file__).parent / "fixtures" / "logs" / "gain_success.log"
                ).read_text(encoding="utf-8")
            )
        )
        assert (await pending).instance_id == "meter_main1"

    asyncio.run(run())


@pytest.mark.parametrize("late_failure", [False, True])
def test_prepared_offset_action_reads_direct_capture_after_ring_rollover(late_failure) -> None:
    from test_preflight import binding_with_offset_controls

    fixture = (Path(__file__).parent / "fixtures" / "logs" / "offset_success.log").read_text(encoding="utf-8")
    button_name = fixture.splitlines()[0].split("] ")[-1]
    controls = binding_with_offset_controls().offset_capability.controls[0]
    button = replace(controls.run_offset, descriptor=replace(controls.run_offset.descriptor, name=button_name))

    class OffsetClient(FakeClient):
        def button_command(self, key: int, device_id: int = 0) -> None:
            super().button_command(key, device_id)
            assert self.on_log is not None
            self.on_log(SimpleNamespace(message=fixture))
            if late_failure:
                asyncio.get_running_loop().call_later(
                    0.005, self.on_log,
                    SimpleNamespace(message="[E][atm90e32] SPI read mismatch"),
                )

    async def run() -> None:
        session = make_session([OffsetClient()], max_log_lines=1)
        await session.async_connect()
        engine = CalibrationEngine(SessionManager(), lambda *_: asyncio.sleep(0), evidence_timeout=0.02)
        action = engine._prepared_offset_action(
            "aabbccddeeff", session, button, "meter_main1", 1,
            session.connection_generation, clear=False, timing_policy=None,
        )
        if late_failure:
            with pytest.raises(LogEvidenceError, match="SPI read mismatch"):
                await action
        else:
            assert (await action).flash_saved

    asyncio.run(run())


def test_requests_dump_config_and_reports_current_calibration_sources() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()

        pending = asyncio.create_task(
            session.async_calibration_sources({"meter_main1", "meter_main2"})
        )
        await asyncio.sleep(0)
        assert client.dump_configs[-1] is True
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message=(
                    b"[CALIBRATION][meter_main1] Gain calibration loaded and verified successfully.\n"
                    b"[CALIBRATION][meter_main2] No stored gain calibrations found. Using config file values.\n"
                )
            )
        )

        assert await pending == {
            "meter_main1": "flash",
            "meter_main2": "configuration",
        }

    asyncio.run(run())


def test_source_dump_revokes_an_earlier_report_after_restore_failure() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        pending = asyncio.create_task(
            session.async_calibration_sources({"meter_main1"}, timeout=0.2)
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message="[CALIBRATION][meter_main1] Restoring saved gain calibrations to registers"
            )
        )
        await asyncio.sleep(0.07)
        client.on_log(
            SimpleNamespace(
                message="[CALIBRATION][meter_main1] gain calibration restore and config fallback both failed verification."
            )
        )
        assert await pending == {"meter_main1": "unknown"}
        await session.async_shutdown()

    asyncio.run(run())


def test_missing_saved_gain_evidence_remains_unknown_for_workflow_reconciliation() -> (
    None
):
    """Dump-config does not repeat boot-only ATM90E32 flash-source evidence."""

    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()

        pending = asyncio.create_task(
            session.async_calibration_sources(
                {"meter_main1", "meter_main2"}, timeout=0.01
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message=b"[CALIBRATION][meter_main1] Gain calibration loaded and verified successfully.\n"
            )
        )

        assert await pending == {
            "meter_main1": "flash",
            "meter_main2": "unknown",
        }

    asyncio.run(run())


def test_fresh_offset_sources_ignore_cached_status_and_survive_large_dump() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message="[CALIBRATION][meter_main2] Restored offset calibration from memory"
            )
        )
        pending = asyncio.create_task(
            session.async_calibration_sources(
                {"meter_main1", "meter_main2"}, offset_stage=1, timeout=0.01
            )
        )
        await asyncio.sleep(0)
        assert client.dump_configs[-1] is True
        client.on_log(
            SimpleNamespace(
                message="[CALIBRATION][meter_main1] Restored offset calibration from memory"
            )
        )
        for index in range(250):
            client.on_log(
                SimpleNamespace(
                    message=f"[CALIBRATION][addon1_1] offset diagnostic {index}"
                )
            )
        assert await pending == {"meter_main1": "flash", "meter_main2": "unknown"}

    asyncio.run(run())


def test_offset_table_snapshot_reads_full_fresh_dump_outside_public_log_ring() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client], max_log_lines=2, max_log_bytes=120)
        await session.async_connect()
        pending = asyncio.create_task(
            session.async_offset_table_snapshot(
                {"meter_main1"}, offset_stage=1, timeout=0.2
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message=(
                    "\n".join(
                        [
                            f"[CALIBRATION][noise] offset diagnostic {index}"
                            for index in range(250)
                        ]
                        + [
                            "[CALIBRATION][meter_main1] Restored offset calibration from memory",
                            "[CALIBRATION][meter_main1] | Phase | offset_voltage | offset_current |",
                            "[CALIBRATION][meter_main1] | A | 0 | 0 |",
                            "[CALIBRATION][meter_main1] | B | 0 | 0 |",
                            "[CALIBRATION][meter_main1] | C | 0 | 0 |",
                        ]
                    )
                )
            )
        )

        assert await pending == {
            "meter_main1": OffsetTableSnapshot(
                1,
                "meter_main1",
                1,
                ((0, 0), (0, 0), (0, 0)),
                "restored",
                False,
                False,
            )
        }
        assert len(session.log_lines) <= 2
        assert client.log_unsubscribed == 2

    asyncio.run(run())


def test_offset_table_snapshot_qualifies_missing_stage_from_the_same_healthy_dump() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        pending = asyncio.create_task(
            session.async_offset_table_snapshot(
                {"meter_main1"},
                offset_stage=2,
                require_communication=True,
                timeout=0.02,
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message=(
                    "ATM90E32:\nCS Pin: GPIO5\nUpdate Interval: 5s\n"
                    "[CALIBRATION][meter_main1] Restored offset calibration from memory\n"
                    "[CALIBRATION][meter_main1] | Phase | offset_voltage | offset_current |\n"
                    "[CALIBRATION][meter_main1] | A | -10 | 30 |\n"
                    "[CALIBRATION][meter_main1] | B | 0 | 0 |\n"
                    "[CALIBRATION][meter_main1] | C | 11 | -31 |"
                )
            )
        )

        assert await pending == {"meter_main1": None}
        await session.async_shutdown()

    asyncio.run(run())


def test_offset_table_snapshot_scopes_communication_to_selected_cs_pins() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        pending = asyncio.create_task(
            session.async_offset_table_snapshot(
                {"meter_main1"},
                offset_stage=1,
                require_communication=True,
                expected_cs_pins={5},
                timeout=0.02,
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message=(
                    "ATM90E32:\nCS Pin: GPIO5\nUpdate Interval: 5s\n"
                    "ATM90E32:\nCS Pin: GPIO16\nCommunication failed\n"
                    "Update Interval: 5s"
                )
            )
        )
        assert await pending == {"meter_main1": None}
        await session.async_shutdown()

    asyncio.run(run())


@pytest.mark.parametrize(
    ("message", "error"),
    (
        (
            (
                "ATM90E32:\nCS Pin: GPIO5\nUpdate Interval: 5s\n"
                "ATM90E32:\nCommunication failed\nUpdate Interval: 5s"
            ),
            MeterCommunicationError,
        ),
        (
            "ATM90E32:\nCommunication failed\nUpdate Interval: 5s",
            MeterCommunicationError,
        ),
    ),
)
def test_scoped_offset_communication_fails_closed_for_target_or_unattributed_failure(
    message: str, error: type[Exception]
) -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        pending = asyncio.create_task(
            session.async_offset_table_snapshot(
                {"meter_main1"},
                offset_stage=1,
                require_communication=True,
                expected_cs_pins={5},
                timeout=0.02,
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(SimpleNamespace(message=message))
        with pytest.raises(error):
            await pending
        await session.async_shutdown()

    asyncio.run(run())


@pytest.mark.parametrize(
    ("message", "error"),
    (
        ("", TimeoutError),
        ("ATM90E32:\nCS Pin: GPIO5\nCommunication failed", MeterCommunicationError),
        ("ATM90E32:\nCS Pin: GPIO5", TimeoutError),
    ),
)
def test_offset_table_snapshot_never_qualifies_empty_failed_or_truncated_dump(
    message: str, error: type[Exception]
) -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        pending = asyncio.create_task(
            session.async_offset_table_snapshot(
                {"meter_main1"},
                offset_stage=1,
                require_communication=True,
                timeout=0.02,
            )
        )
        await asyncio.sleep(0)
        if message:
            assert client.on_log is not None
            client.on_log(SimpleNamespace(message=message))
        with pytest.raises(error):
            await pending
        await session.async_shutdown()

    asyncio.run(run())


def test_offset_configuration_selection_reads_exact_fresh_dump() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        pending = asyncio.create_task(
            session.async_offset_configuration_selection(
                {"meter_main1", "meter_main2"}, timeout=0.2
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        message = (
            "[I][atm90e32:1010] [CALIBRATION][meter_main1] "
            "Power & Voltage/Current offset calibration is disabled. Using config file values.\n"
            "[I][atm90e32:1011] [CALIBRATION][meter_main2] "
            "Power & Voltage/Current offset calibration is disabled. Using config file values."
        )
        client.on_log(
            SimpleNamespace(message=message)
        )

        assert client.dump_configs[-1] is True
        assert await pending == {"meter_main1": 1, "meter_main2": 1}

    asyncio.run(run())


def test_offset_table_snapshot_cancellation_and_generation_change_stop_capture() -> (
    None
):
    async def run() -> None:
        first = FakeClient()
        session = make_session([first])
        await session.async_connect()
        cancelled = asyncio.create_task(
            session.async_offset_table_snapshot({"meter_main1"}, offset_stage=1)
        )
        await asyncio.sleep(0)
        cancelled.cancel()
        with pytest.raises(asyncio.CancelledError):
            await cancelled
        assert first.log_unsubscribed == 2

        pending = asyncio.create_task(
            session.async_offset_table_snapshot({"meter_main1"}, offset_stage=1)
        )
        await asyncio.sleep(0)
        assert first.on_stop is not None
        await first.on_stop(False)
        with pytest.raises(ESPHomeSessionDisconnectedError, match="generation"):
            await pending
        assert first.log_unsubscribed == 4

    asyncio.run(run())


def test_offset_snapshot_restores_normal_log_subscription_after_success_and_cancel() -> (
    None
):
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()

        completed = asyncio.create_task(
            session.async_offset_table_snapshot(
                {"meter_main1"}, offset_stage=1, timeout=0.01
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(SimpleNamespace(message="snapshot diagnostic"))
        await completed
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message="[CALIBRATION][meter_main1] Gain calibration loaded and verified successfully."
            )
        )
        assert "Gain calibration loaded" in session.log_lines[-1]

        cancelled = asyncio.create_task(
            session.async_offset_table_snapshot({"meter_main1"}, offset_stage=1)
        )
        await asyncio.sleep(0)
        cancelled.cancel()
        with pytest.raises(asyncio.CancelledError):
            await cancelled
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message="[CALIBRATION][meter_main1] Offset calibration saved to memory."
            )
        )
        assert "Offset calibration saved" in session.log_lines[-1]

    asyncio.run(run())


def test_log_callback_preserves_untagged_spi_read_mismatch() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message="[W][atm90e32] SPI read mismatch: expected 0x55AA, got 0x0000"
            )
        )
        assert "SPI read mismatch" in session.log_lines[-1]

    asyncio.run(run())


def test_shutdown_cancels_waiters_unsubscribes_logs_and_is_idempotent() -> None:
    async def run() -> None:
        client = FakeClient(acknowledge_numbers=False)
        session = make_session([client])
        await session.async_connect()
        pending = asyncio.create_task(session.async_set_number(1, 2.0, timeout=30))
        await asyncio.sleep(0)

        await session.async_shutdown()
        await session.async_shutdown()

        with pytest.raises(asyncio.CancelledError):
            await pending
        assert client.log_unsubscribed == 1
        assert client.disconnects == 1
        assert client.log_levels[-1] is LogLevel.LOG_LEVEL_NONE

    asyncio.run(run())


def test_missing_or_unloaded_esphome_entry_requires_repair() -> None:
    async def run() -> None:
        hass = FakeHass()
        hass.config_entries.entry = None
        session = make_session([FakeClient()], hass=hass)

        with pytest.raises(ESPHomeApiRepairRequired, match="select.*ESPHome"):
            await session.async_connect()

    asyncio.run(run())


def test_helper_entry_owns_session_lifecycle(monkeypatch: pytest.MonkeyPatch) -> None:
    async def run() -> None:
        import custom_components.circuitsetup_energy_meter_helper as integration
        from custom_components.circuitsetup_energy_meter_helper import (
            async_setup_entry,
            async_unload_entry,
        )

        stopped = 0

        class FakeSession:
            def __init__(self, hass: object, entry_id: str) -> None:
                assert entry_id == "meter"
                assert hass is fake_hass

            async def async_shutdown(self) -> None:
                nonlocal stopped
                stopped += 1

        fake_hass = FakeHass()
        helper_entry = SimpleNamespace(
            entry_id="helper", data={"esphome_entry_id": "meter"}
        )
        monkeypatch.setattr(integration, "ESPHomeApiSession", FakeSession)

        assert await async_setup_entry(fake_hass, helper_entry)
        runtime = fake_hass.data["circuitsetup_energy_meter_helper"]["helper"]
        assert runtime["esphome_api"].__class__ is FakeSession
        assert await async_unload_entry(fake_hass, helper_entry)
        assert stopped == 1

    asyncio.run(run())


def test_concurrent_connects_share_one_client_and_generation() -> None:
    async def run() -> None:
        first = GatedClient(gate_connect=True)
        unused = FakeClient()
        session = make_session([first, unused])

        one = asyncio.create_task(session.async_connect())
        await first.connect_started.wait()
        two = asyncio.create_task(session.async_connect())
        await asyncio.sleep(0)
        first.connect_release.set()
        await asyncio.gather(one, two)
        await session.async_shutdown()

        assert session.connection_generation == 1
        assert first.disconnects == 1
        assert unused.events == []

    asyncio.run(run())


def test_unexpected_disconnect_fails_number_and_sensor_waiters_with_session_error() -> (
    None
):
    async def run() -> None:
        client = FakeClient(acknowledge_numbers=False)
        session = make_session([client])
        await session.async_connect()
        number = asyncio.create_task(session.async_set_number(1, 2.0, timeout=30))
        sensor = asyncio.create_task(
            session.async_wait_for_sensor_window(2, sample_count=1, timeout=30)
        )
        await asyncio.sleep(0)
        assert client.on_stop is not None

        await client.on_stop(False)
        outcomes = await asyncio.gather(number, sensor, return_exceptions=True)

        assert all(
            isinstance(outcome, ESPHomeSessionDisconnectedError) for outcome in outcomes
        )

    asyncio.run(run())


def test_generation_guard_linearizes_verified_persistence_before_stop() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        assert client.on_stop is not None

        async with session.hold_connection_generation(1):
            stop = asyncio.create_task(client.on_stop(False))
            await asyncio.sleep(0)
            assert session.connected
            assert not stop.done()

        await stop
        assert not session.connected
        assert session.entities == ()

    asyncio.run(run())


def test_cancelled_shutdown_retains_cleanup_for_the_next_caller() -> None:
    async def run() -> None:
        client = GatedClient(gate_disconnect=True)
        session = make_session([client])
        await session.async_connect()

        first = asyncio.create_task(session.async_shutdown())
        await client.disconnect_started.wait()
        first.cancel()
        with pytest.raises(asyncio.CancelledError):
            await first

        second = asyncio.create_task(session.async_shutdown())
        await asyncio.sleep(0)
        assert not second.done()
        assert not client.disconnect_finished
        client.disconnect_release.set()
        await second

        assert client.disconnect_finished
        assert client.disconnects == 1

    asyncio.run(run())


def test_shutdown_waits_for_reconnect_and_leaves_no_live_client() -> None:
    async def run() -> None:
        first = FakeClient()
        second = GatedClient(gate_connect=True)
        session = make_session([first, second])
        await session.async_connect()

        reconnect = asyncio.create_task(session.async_reconnect())
        await second.connect_started.wait()
        shutdown = asyncio.create_task(session.async_shutdown())
        await asyncio.sleep(0)
        assert not shutdown.done()
        second.connect_release.set()
        await asyncio.gather(reconnect, shutdown)

        assert not session.connected
        assert first.disconnects == 1
        assert second.disconnects == 1
        assert session.connection_generation == 2

    asyncio.run(run())


def test_cancelled_connect_still_disconnects_created_client() -> None:
    async def run() -> None:
        client = GatedClient(gate_connect=True)
        session = make_session([client])
        connecting = asyncio.create_task(session.async_connect())
        await client.connect_started.wait()

        connecting.cancel()
        with pytest.raises(asyncio.CancelledError):
            await connecting

        assert client.disconnects == 1
        assert not session.connected

    asyncio.run(run())


def test_unsubscribe_failure_does_not_skip_disconnect() -> None:
    async def run() -> None:
        client = FakeClient(unsubscribe_error=RuntimeError("unsubscribe failed"))
        session = make_session([client])
        await session.async_connect()

        await session.async_shutdown()

        assert client.log_unsubscribed == 1
        assert client.disconnects == 1

    asyncio.run(run())


def test_unload_retains_runtime_until_api_cleanup_retry_succeeds() -> None:
    async def run() -> None:
        from custom_components.circuitsetup_energy_meter_helper import (
            async_unload_entry,
        )

        stopped = 0
        shutdowns = 0

        class FailingSession:
            async def async_shutdown(self) -> None:
                nonlocal shutdowns
                shutdowns += 1
                if shutdowns == 1:
                    raise RuntimeError("cleanup failed")

        class Provisioning:
            async def async_stop(self) -> None:
                nonlocal stopped
                stopped += 1

        hass = FakeHass()
        entry = SimpleNamespace(entry_id="helper")
        runtime = {
            "esphome_api": FailingSession(),
            "provisioning": Provisioning(),
        }
        hass.data["circuitsetup_energy_meter_helper"] = {"helper": runtime}
        with pytest.raises(BaseExceptionGroup) as caught:
            await async_unload_entry(hass, entry)

        assert stopped == 1
        assert len(caught.value.exceptions) == 1
        assert isinstance(caught.value.exceptions[0], RuntimeError)
        assert hass.data["circuitsetup_energy_meter_helper"]["helper"] is runtime
        assert await async_unload_entry(hass, entry)
        assert shutdowns == 2
        assert stopped == 2
        assert runtime == {}
        assert "helper" not in hass.data["circuitsetup_energy_meter_helper"]

    asyncio.run(run())


def test_log_sanitizer_removes_quoted_unquoted_secrets_and_complete_osc() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        assert client.on_log is not None

        client.on_log(
            SimpleNamespace(
                message=(
                    b'Voltage calibration password="secret phrase" retained\n'
                    b"Current gain api_key=unquoted secret phrase\n"
                    b"Gain calibration encryption\x1b[31m_key='enc value'\x1b[0m\n"
                    b"Restore voltage to\x00ken=token value\n"
                    b"Current register se\x1b]0;hidden\x07cret: secret value\n"
                    b"Voltage \x1b]0;OSC private payload\x07calibration complete\n"
                )
            )
        )
        logs = "\n".join(session.log_lines)

        assert "secret phrase" not in logs
        assert "secret value" not in logs
        assert "phrase" not in logs
        assert "enc value" not in logs
        assert "token value" not in logs
        assert "OSC private payload" not in logs
        assert "calibration complete" in logs

    asyncio.run(run())


def test_legacy_non_mac_identity_requires_repair_before_client_creation() -> None:
    async def run() -> None:
        unused = FakeClient()
        session = make_session([unused], entry=FakeEntry(unique_id="meter-name"))

        with pytest.raises(ESPHomeApiRepairRequired, match="device identity"):
            await session.async_connect()

        assert unused.events == []

    asyncio.run(run())


def test_real_home_assistant_factory_import_path_and_noise_contract(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run() -> None:
        from homeassistant import components

        entry = FakeEntry()
        hass = FakeHass(entry)
        client = FakeClient()
        calls: list[tuple[object, object, object, str | None]] = []

        async def async_get_instance(received_hass: object) -> object:
            assert received_hass is hass
            return "real-path-zeroconf"

        def async_create_api_client(
            received_hass: object,
            received_entry: object,
            zeroconf_instance: object,
            *,
            noise_psk: str | None,
        ) -> FakeClient:
            calls.append((received_hass, received_entry, zeroconf_instance, noise_psk))
            return client

        zeroconf_module = ModuleType("homeassistant.components.zeroconf")
        zeroconf_module.async_get_instance = async_get_instance  # type: ignore[attr-defined]
        const_module = ModuleType("homeassistant.components.esphome.const")
        const_module.CONF_NOISE_PSK = "noise_psk"  # type: ignore[attr-defined]
        manager_module = ModuleType("homeassistant.components.esphome.manager")
        manager_module.async_create_api_client = async_create_api_client  # type: ignore[attr-defined]
        esphome_module = ModuleType("homeassistant.components.esphome")
        esphome_module.__path__ = []  # type: ignore[attr-defined]
        monkeypatch.setattr(components, "zeroconf", zeroconf_module, raising=False)
        monkeypatch.setattr(components, "esphome", esphome_module, raising=False)
        monkeypatch.setitem(sys.modules, zeroconf_module.__name__, zeroconf_module)
        monkeypatch.setitem(sys.modules, esphome_module.__name__, esphome_module)
        monkeypatch.setitem(sys.modules, const_module.__name__, const_module)
        monkeypatch.setitem(sys.modules, manager_module.__name__, manager_module)

        session = ESPHomeApiSession(hass, "meter")
        await session.async_connect()

        assert calls == [(hass, entry, "real-path-zeroconf", "also-do-not-retain")]
        await session.async_shutdown()

    asyncio.run(run())


@pytest.mark.parametrize("stop_during", ("list", "states", "logs"))
def test_stop_during_ready_handshake_never_marks_dead_client_connected(
    stop_during: str,
) -> None:
    async def run() -> None:
        client = StopDuringReadyClient(stop_during)
        session = make_session([client])

        with pytest.raises(ESPHomeSessionDisconnectedError):
            await session.async_connect()

        assert not session.connected
        assert session.connection_generation == 0
        assert session.entities == ()
        assert client.disconnects == 1

    asyncio.run(run())


def test_repeated_cancellation_of_reconnect_finishes_old_client_cleanup() -> None:
    async def run() -> None:
        old = GatedClient(gate_disconnect=True)
        replacement = FakeClient()
        session = make_session([old, replacement])
        await session.async_connect()

        reconnect = asyncio.create_task(session.async_reconnect())
        await old.disconnect_started.wait()
        reconnect.cancel()
        await asyncio.sleep(0)
        reconnect.cancel()
        old.disconnect_release.set()
        with pytest.raises(asyncio.CancelledError):
            await reconnect

        assert old.disconnect_finished
        assert old.disconnects == 1
        assert not session.connected
        await session.async_connect()
        assert session.connected
        assert session.connection_generation == 2
        await session.async_shutdown()

    asyncio.run(run())


@pytest.mark.parametrize("callback_raises", (False, True))
def test_failed_log_subscription_cleanup_is_idempotent_and_suppresses_callback_error(
    callback_raises: bool,
) -> None:
    async def run() -> None:
        client = StopDuringReadyClient(
            "logs",
            unsubscribe_error=(
                RuntimeError("unsubscribe failed") if callback_raises else None
            ),
        )
        session = make_session([client])

        with pytest.raises(ESPHomeSessionDisconnectedError):
            await session.async_connect()

        assert client.log_unsubscribed == 1
        assert session._unsubscribe_logs is None
        assert client.disconnects == 1
        await session.async_shutdown()
        assert client.log_unsubscribed == 1
        assert session._unsubscribe_logs is None

    asyncio.run(run())


def test_disconnect_future_is_armed_before_restart_and_reconnect_dumps_config() -> None:
    async def run() -> None:
        original = FakeClient()
        replacement = FakeClient()
        session = make_session([original, replacement])
        await session.async_connect()

        disconnected = session.expect_disconnect()
        assert original.on_stop is not None
        await original.on_stop(False)
        await disconnected
        await session.async_reconnect(dump_config=True)

        assert replacement.dump_configs == [True]
        assert session.connection_generation == 2
        await session.async_shutdown()

    asyncio.run(run())


@pytest.mark.parametrize("failed_pins", [(), (0, 16)])
def test_meter_communication_checks_fresh_complete_dump_despite_log_eviction(
    failed_pins: tuple[int, ...],
) -> None:
    from custom_components.circuitsetup_energy_meter_helper import log_parser

    async def run() -> None:
        client = FakeClient()
        session = make_session([client], max_log_lines=2, max_log_bytes=100)
        await session.async_connect()
        assert client.on_log is not None
        client.on_log(SimpleNamespace(message="ATM90E32:\nCS Pin: GPIO22\nCommunication failed"))
        pending = asyncio.create_task(
            session.async_check_meter_communication(4, timeout=0.1)
        )
        await asyncio.sleep(0)
        assert client.dump_configs[-1] is True
        assert client.on_log is not None
        for pin in (5, 4, 0, 16):
            client.on_log(SimpleNamespace(message=f"ATM90E32:\nCS Pin: GPIO{pin}"))
            if pin in failed_pins:
                client.on_log(SimpleNamespace(message="[E][atm90e32:123]: Communication failed"))
            client.on_log(SimpleNamespace(message="[C][atm90e32:125]: Update Interval: 5s"))
            client.on_log(SimpleNamespace(message="Voltage sensor: 120\n" * 250))
        if failed_pins:
            with pytest.raises(log_parser.MeterCommunicationError) as caught:
                await pending
            assert caught.value.cs_pins == failed_pins
        else:
            await pending
        assert client.dump_configs[-1] is None
        assert len(session.log_lines) <= 2
        await session.async_shutdown()

    asyncio.run(run())


def test_meter_communication_checks_current_esphome_trailing_component_failure() -> (
    None
):
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        pending = asyncio.create_task(
            session.async_check_meter_communication(
                1, expected_cs_pins={5}, timeout=0.25
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message=(
                    "[C][:402]: ATM90E32:\n[C][atm90e32:403]:   CS Pin: GPIO5\n"
                    "[C][atm90e32:366]:   Update Interval: 5.0s"
                )
            )
        )
        # The API can deliver the component's final status in a later packet.
        await asyncio.sleep(0.07)
        client.on_log(
            SimpleNamespace(
                message=(
                    "[E][component:143]:   atm90e32.sensor is marked FAILED: Communication failed"
                )
            )
        )
        with pytest.raises(MeterCommunicationError) as caught:
            await pending
        assert caught.value.cs_pins == (5,)
        await session.async_shutdown()

    asyncio.run(run())


def test_meter_communication_scope_ignores_unselected_failed_chip() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        pending = asyncio.create_task(
            session.async_check_meter_communication(
                1, expected_cs_pins={5}, timeout=0.1
            )
        )
        await asyncio.sleep(0)
        assert client.on_log is not None
        client.on_log(
            SimpleNamespace(
                message=(
                    "ATM90E32:\nCS Pin: GPIO5\nUpdate Interval: 5s\n"
                    "ATM90E32:\nCS Pin: GPIO16\nCommunication failed\n"
                    "Update Interval: 5s"
                )
            )
        )
        await pending
        await session.async_shutdown()

    asyncio.run(run())


def test_meter_communication_disconnect_after_dump_never_means_healthy() -> None:
    async def run() -> None:
        client = FakeClient()
        session = make_session([client])
        await session.async_connect()
        pending = asyncio.create_task(session.async_check_meter_communication(2))
        await asyncio.sleep(0)
        assert client.on_log is not None and client.on_stop is not None
        client.on_log(SimpleNamespace(message=(
            "ATM90E32:\nCS Pin: GPIO5\nUpdate Interval: 5s\n"
            "ATM90E32:\nCS Pin: GPIO4\nUpdate Interval: 5s\n"
        )))
        await client.on_stop(False)
        with pytest.raises(ESPHomeApiRepairRequired):
            await pending
        await session.async_shutdown()

    asyncio.run(run())


def test_meter_communication_missing_dump_never_means_healthy() -> None:
    async def run() -> None:
        session = make_session([FakeClient()])
        await session.async_connect()
        with pytest.raises(TimeoutError):
            await session.async_check_meter_communication(2, timeout=0.01)
        await session.async_shutdown()

    asyncio.run(run())


def test_reconnect_wraps_transient_client_start_failure_for_bounded_retry() -> None:
    async def run() -> None:
        session = make_session(
            [FakeClient(), FakeClient(connect_error=RuntimeError("still booting"))]
        )
        await session.async_connect()
        with pytest.raises(ESPHomeReconnectError, match="reconnect failed"):
            await session.async_reconnect(dump_config=True)
        assert not session.connected

    asyncio.run(run())
