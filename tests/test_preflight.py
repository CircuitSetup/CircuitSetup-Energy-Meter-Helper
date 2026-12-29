"""Tests for dynamic calibration preflight and zero cleanup."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, replace
from typing import Any

import pytest

from custom_components.circuitsetup_energy_meter_helper.entity_binding import (
    BoundEntity,
    ChannelBinding,
    GroupBinding,
    MeterBinding,
    OffsetControlBinding,
    OffsetControlCapability,
    OffsetControlStatus,
    ResolutionSource,
    group_key,
)
from custom_components.circuitsetup_energy_meter_helper.entity_catalog import (
    EntityDescriptor,
)
from custom_components.circuitsetup_energy_meter_helper.models import MeterTopology
from custom_components.circuitsetup_energy_meter_helper.preflight import (
    PreflightCode,
    PreflightIssue,
    ReferenceCleanupError,
    ReferenceZeroError,
    async_preflight,
    validate_offset_controls,
    zero_reference_guard,
)


@dataclass(slots=True)
class Info:
    min_value: float = 0.0
    max_value: float = 1000.0
    step: float = 0.1
    available: bool = True


@dataclass(slots=True)
class SensorState:
    key: int
    device_id: int
    state: float = 1.0
    missing_state: bool = False


@dataclass(slots=True)
class NumberState(SensorState):
    pass


class FakeSession:
    def __init__(self, failures: set[int] | None = None) -> None:
        self.failures = failures or set()
        self.number_calls: list[tuple[int, float, int, float]] = []
        self.button_calls: list[int] = []
        self.state_cache: dict[tuple[type[Any], int, int], object] = {}

    async def async_set_number(
        self,
        key: int,
        state: float,
        *,
        device_id: int = 0,
        tolerance: float = 1e-6,
        timeout: float = 10.0,
    ) -> object:
        self.number_calls.append((key, state, device_id, tolerance))
        if key in self.failures:
            raise TimeoutError(f"no acknowledgement for {key}")
        return object()


def binding(addon_count: int) -> MeterBinding:
    addon_suffix = (
        ""
        if addon_count == 0
        else f"-{addon_count}-{'addon' if addon_count == 1 else 'addons'}"
    )
    topology = MeterTopology.from_addon_count(
        addon_count,
        connection_type="wifi",
        voltage_layout="standard",
        project_name=f"circuitsetup.6c-energy-meter{addon_suffix}",
        evidence=(),
    )
    key = 0

    def bound(role: str, kind: str, unit: str, device_id: int) -> BoundEntity:
        nonlocal key
        key += 1
        object_id, name = f"entity_{key}", role
        if role.startswith("ct"):
            ct = role.split(".")[0]
            object_id = ct + ("amps" if kind == "sensor" else "_ref_current")
            name = ct.upper() + (" Amps" if kind == "sensor" else " Ref Current")
        descriptor = EntityDescriptor(
            Info(), kind, object_id, name, unit, device_id, key, False
        )
        return BoundEntity(role, descriptor, ResolutionSource.OBJECT_ID)

    groups: list[GroupBinding] = []
    channels: list[ChannelBinding] = []
    for board_index in range(topology.board_count):
        for group_index in range(2):
            name = group_key(board_index, group_index)
            device_id = board_index + 1
            first_channel = board_index * 6 + group_index * 3 + 1
            voltage_reference = bound(
                f"{name}.reference_voltage", "number", "V", device_id
            )
            current_references = tuple(
                bound(f"ct{channel}.reference_current", "number", "A", device_id)
                for channel in range(first_channel, first_channel + 3)
            )
            voltage_sensors = tuple(
                bound(f"{name}.voltage_{phase}", "sensor", "V", device_id)
                for phase in "abc"
            )
            current_sensors = tuple(
                bound(f"ct{channel}.current_sensor", "sensor", "A", device_id)
                for channel in range(first_channel, first_channel + 3)
            )
            group = GroupBinding(
                name,
                voltage_reference,
                current_references,
                bound(f"{name}.run_gain", "button", "", device_id),
                bound(f"{name}.restore_gain", "button", "", device_id),
                voltage_sensors,
                current_sensors,
            )
            groups.append(group)
            channels.extend(
                ChannelBinding(channel, reference, sensor)
                for channel, reference, sensor in zip(
                    range(first_channel, first_channel + 3),
                    current_references,
                    current_sensors,
                    strict=True,
                )
            )
    return MeterBinding(topology, 1, tuple(groups), tuple(channels))


def replace_entity_info(meter: MeterBinding, role: str, **changes: Any) -> MeterBinding:
    entity = meter.role(role)
    object.__setattr__(
        entity.descriptor, "info", replace(entity.descriptor.info, **changes)
    )
    return meter


def session_for(meter: MeterBinding, failures: set[int] | None = None) -> FakeSession:
    session = FakeSession(failures)
    for entity in meter.entities:
        descriptor = entity.descriptor
        if descriptor.kind not in {"sensor", "number"}:
            continue
        state_type = SensorState if descriptor.kind == "sensor" else NumberState
        state = state_type(descriptor.key, descriptor.device_id)
        session.state_cache[(state_type, descriptor.device_id, descriptor.key)] = state
    return session


def test_preflight_blocks_a_reference_bound_to_the_wrong_native_ct() -> None:
    meter = binding(0)
    swapped_reference = meter.role("ct1.reference_current")
    object.__setattr__(swapped_reference.descriptor, "object_id", "ct2_ref_current")
    object.__setattr__(swapped_reference.descriptor, "name", "CT2 Ref Current")
    session = session_for(meter)

    result = asyncio.run(async_preflight(session, meter, asyncio.Lock()))

    assert not result.ok
    assert [issue.role for issue in result.issues] == ["ct1.reference_current"]
    assert session.number_calls == []


def binding_with_offset_controls(addon_count: int = 0) -> MeterBinding:
    meter = binding(addon_count)
    key = 10_000

    def control(group: GroupBinding, name: str) -> BoundEntity:
        nonlocal key
        key += 1
        descriptor = EntityDescriptor(
            Info(), "button", f"offset_{key}", name, "", group.run_gain.descriptor.device_id, key, False
        )
        return BoundEntity(name, descriptor, ResolutionSource.OBJECT_ID)

    controls = tuple(
        OffsetControlBinding(
            control(group, f"{group.key}.run_offset"),
            control(group, f"{group.key}.restore_offset"),
            control(group, f"{group.key}.run_power_offset"),
            control(group, f"{group.key}.restore_power_offset"),
        )
        for group in meter.groups
    )
    return replace(
        meter,
        offset_capability=OffsetControlCapability(OffsetControlStatus.AVAILABLE, controls),
    )


def test_offset_preflight_preserves_skip_only_unavailable_and_invalid_capabilities() -> None:
    unavailable = validate_offset_controls(binding(0))
    invalid = validate_offset_controls(
        replace(
            binding(0),
            offset_capability=OffsetControlCapability(
                OffsetControlStatus.INVALID, (), "main_1 is missing an offset control"
            ),
        )
    )

    assert unavailable == (
        PreflightIssue(
            PreflightCode.UNAVAILABLE,
            "offset_controls",
            "offset calibration controls are unavailable",
        ),
    )
    assert invalid == (
        PreflightIssue(
            PreflightCode.UNAVAILABLE,
            "offset_controls",
            "main_1 is missing an offset control",
        ),
    )


def test_offset_preflight_validates_available_control_entities() -> None:
    meter = binding_with_offset_controls()
    broken = meter.offset_capability.controls[0].run_offset
    object.__setattr__(broken.descriptor, "kind", "sensor")

    issues = validate_offset_controls(meter)

    assert issues == (
        PreflightIssue(
            PreflightCode.INVALID_KIND,
            "main_1.run_offset",
            "expected button, got sensor",
        ),
    )


def test_maximum_topology_preflight_zeros_and_acknowledges_every_reference() -> None:
    async def run() -> None:
        meter = binding(6)
        session = session_for(meter)

        result = await async_preflight(session, meter, asyncio.Lock())

        assert result.ok
        assert len(result.zeroed_roles) == 14 * 4
        assert len(session.number_calls) == 14 * 4
        assert all(value == 0.0 for _, value, _, _ in session.number_calls)
        assert session.button_calls == []
        assert [role for role in result.zeroed_roles[:4]] == [
            "main_1.reference_voltage",
            "ct1.reference_current",
            "ct2.reference_current",
            "ct3.reference_current",
        ]

    asyncio.run(run())


@pytest.mark.parametrize(
    ("role", "changes", "code"),
    (
        ("main_1.reference_voltage", {"min_value": 1.0}, "invalid_range"),
        ("ct1.reference_current", {"step": float("nan")}, "invalid_step"),
        ("main_1.voltage_a", {"available": False}, "unavailable"),
    ),
)
def test_preflight_rejects_invalid_range_step_or_availability(
    role: str, changes: dict[str, Any], code: str
) -> None:
    async def run() -> None:
        meter = replace_entity_info(binding(0), role, **changes)
        session = session_for(meter)

        result = await async_preflight(session, meter, asyncio.Lock())

        assert not result.ok
        assert code in {issue.code for issue in result.issues}
        assert session.number_calls == []

    asyncio.run(run())


def test_preflight_checks_units_and_device_lock() -> None:
    async def run() -> None:
        meter = binding(0)
        entity = meter.role("ct1.reference_current")
        object.__setattr__(entity.descriptor, "unit", "V")
        invalid = await async_preflight(session_for(meter), meter, asyncio.Lock())
        assert "invalid_unit" in {issue.code for issue in invalid.issues}

        lock = asyncio.Lock()
        await lock.acquire()
        busy_session = FakeSession()
        busy = await async_preflight(busy_session, binding(0), lock)
        assert {issue.code for issue in busy.issues} == {"device_busy"}
        assert busy_session.number_calls == []
        lock.release()

    asyncio.run(run())


def test_preflight_does_not_block_on_unavailable_sensor_state() -> None:
    class UnavailableSession(FakeSession):
        waited = False

        async def async_wait_for_sensor_states(
            self, _keys: frozenset[tuple[int, int]], **_: Any
        ) -> None:
            self.waited = True

    async def run() -> None:
        meter = binding(0)
        session = UnavailableSession()
        session.state_cache.update(session_for(meter).state_cache)
        missing = meter.role("main_1.voltage_b").descriptor
        state = session.state_cache[(SensorState, missing.device_id, missing.key)]
        assert isinstance(state, SensorState)
        state.missing_state = True

        result = await async_preflight(session, meter, asyncio.Lock())

        assert result.ok
        assert not session.waited
        assert len(session.number_calls) == 8

    asyncio.run(run())


def test_preflight_uses_zero_ack_when_reference_has_no_initial_state() -> None:
    async def run() -> None:
        meter = binding(0)
        session = session_for(meter)
        reference = meter.role("main_1.reference_voltage").descriptor
        session.state_cache.pop((NumberState, reference.device_id, reference.key))

        result = await async_preflight(session, meter, asyncio.Lock())

        assert result.ok
        assert "main_1.reference_voltage" in result.zeroed_roles

    asyncio.run(run())


def test_preflight_accumulates_zero_ack_failures_and_continues() -> None:
    async def run() -> None:
        meter = binding(0)
        failed_keys = {
            meter.role("main_1.reference_voltage").descriptor.key,
            meter.role("ct4.reference_current").descriptor.key,
        }
        session = session_for(meter, failed_keys)

        result = await async_preflight(session, meter, asyncio.Lock())

        assert not result.ok
        assert len([issue for issue in result.issues if issue.code == "zero_ack"]) == 2
        assert len(session.number_calls) == 8

    asyncio.run(run())


@pytest.mark.parametrize("cancel_count", (1, 3))
def test_cancelled_preflight_drains_every_reference_before_releasing_lock(
    cancel_count: int,
) -> None:
    class GatedSession(FakeSession):
        def __init__(self) -> None:
            super().__init__()
            self.second_started = asyncio.Event()
            self.release_second = asyncio.Event()

        async def async_set_number(self, *args: Any, **kwargs: Any) -> object:
            result = await super().async_set_number(*args, **kwargs)
            if len(self.number_calls) == 2:
                self.second_started.set()
                await self.release_second.wait()
            return result

    async def run() -> None:
        meter = binding(0)
        session = GatedSession()
        seeded = session_for(meter).state_cache
        session.state_cache.update(seeded)
        lock = asyncio.Lock()
        task = asyncio.create_task(async_preflight(session, meter, lock))
        await session.second_started.wait()

        for _ in range(cancel_count):
            task.cancel()
            await asyncio.sleep(0)
            assert not task.done()
            assert lock.locked()
        session.release_second.set()

        with pytest.raises(asyncio.CancelledError):
            await task
        assert len(session.number_calls) == 8
        assert not lock.locked()

    asyncio.run(run())


def test_zero_guard_preserves_original_and_accumulates_cleanup_failures() -> None:
    class Engine:
        calls = 0

        async def async_zero_all_references(self, session: object) -> None:
            self.calls += 1
            if self.calls == 2:
                raise ReferenceZeroError((TimeoutError("ct1"), OSError("ct2")))

    async def run() -> None:
        engine = Engine()
        with pytest.raises(ValueError, match="operation failed") as error:
            async with zero_reference_guard(engine, object()):
                raise ValueError("operation failed")

        assert [str(item) for item in error.value.cleanup_errors] == ["ct1", "ct2"]
        assert engine.calls == 2

        with pytest.raises(ReferenceCleanupError) as cleanup:
            async with zero_reference_guard(Engine(), object()):
                pass
        assert len(cleanup.value.failures) == 2

    asyncio.run(run())


@pytest.mark.parametrize("cancel_count", (1, 3))
def test_zero_guard_drains_cleanup_without_unhandled_shield_exception(
    cancel_count: int,
) -> None:
    class Engine:
        def __init__(self) -> None:
            self.calls = 0
            self.cleanup_started = asyncio.Event()
            self.release_cleanup = asyncio.Event()
            self.cleanup_finished = False

        async def async_zero_all_references(self, session: object) -> None:
            self.calls += 1
            if self.calls == 1:
                return
            self.cleanup_started.set()
            await self.release_cleanup.wait()
            self.cleanup_finished = True
            raise ReferenceZeroError((TimeoutError("ct1 cleanup"),))

    async def run() -> None:
        engine = Engine()
        loop = asyncio.get_running_loop()
        unhandled: list[dict[str, object]] = []
        previous_handler = loop.get_exception_handler()
        loop.set_exception_handler(lambda _loop, context: unhandled.append(context))

        async def guarded() -> None:
            async with zero_reference_guard(engine, object()):
                pass

        try:
            task = asyncio.create_task(guarded())
            await engine.cleanup_started.wait()
            for _ in range(cancel_count):
                task.cancel()
                await asyncio.sleep(0)
                assert not task.done()
            engine.release_cleanup.set()
            with pytest.raises(asyncio.CancelledError) as cancelled:
                await task
            await asyncio.sleep(0)
            assert engine.cleanup_finished
            assert [str(item) for item in cancelled.value.cleanup_errors] == [
                "ct1 cleanup"
            ]
            assert unhandled == []
        finally:
            loop.set_exception_handler(previous_handler)

    asyncio.run(run())
