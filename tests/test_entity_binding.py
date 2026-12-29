"""Tests for strict CircuitSetup calibration entity binding."""

from __future__ import annotations

import re
from asyncio import run
from dataclasses import dataclass, replace
from hashlib import sha256
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
from aioesphomeapi import ButtonInfo as ApiButtonInfo
from aioesphomeapi import NumberInfo as ApiNumberInfo
from aioesphomeapi import SensorInfo as ApiSensorInfo
from aioesphomeapi.model import build_device_unique_id

from custom_components.circuitsetup_energy_meter_helper.calibration_engine import (
    CalibrationEngine,
)
from custom_components.circuitsetup_energy_meter_helper.ct_inventory import (
    _esphome_object_id,
)
from custom_components.circuitsetup_energy_meter_helper.device_builder import (
    ESPHomeConfigSnapshot,
)
from custom_components.circuitsetup_energy_meter_helper.entity_binding import (
    EntityBindingAmbiguity,
    EntityBindingError,
    EntityBindingMissing,
    OffsetControlStatus,
    ResolutionSource,
    bind_meter,
    bind_native_meter,
    group_key,
)
from custom_components.circuitsetup_energy_meter_helper.entity_catalog import (
    EntityCatalog,
)
from custom_components.circuitsetup_energy_meter_helper.models import MeterTopology
from custom_components.circuitsetup_energy_meter_helper.provisioning import (
    DiscoveredDevice,
)
from custom_components.circuitsetup_energy_meter_helper.session_manager import (
    SessionManager,
)
from custom_components.circuitsetup_energy_meter_helper.store import HelperStore
from custom_components.circuitsetup_energy_meter_helper.workflow import (
    EntryWorkflow,
    WorkflowHandleError,
)


@dataclass(slots=True)
class SensorInfo:
    object_id: str
    key: int
    name: str
    unit_of_measurement: str
    device_id: int = 0
    disabled_by_default: bool = False


@dataclass(slots=True)
class NumberInfo:
    object_id: str
    key: int
    name: str
    unit_of_measurement: str
    device_id: int = 0
    disabled_by_default: bool = True


@dataclass(slots=True)
class ButtonInfo:
    object_id: str
    key: int
    name: str
    unit_of_measurement: str = ""
    device_id: int = 0
    disabled_by_default: bool = True


def slug(value: str) -> str:
    return re.sub(r"[^a-z0-9_-]", "", value.casefold().replace(" ", "_"))


def topology(addon_count: int) -> MeterTopology:
    addon_suffix = (
        ""
        if addon_count == 0
        else f"-{addon_count}-{'addon' if addon_count == 1 else 'addons'}"
    )
    return MeterTopology.from_addon_count(
        addon_count,
        connection_type="wifi",
        voltage_layout="single",
        project_name=f"circuitsetup.6c-energy-meter{addon_suffix}",
        evidence=(),
    )


def substitutions(
    addon_count: int, prefix: str = "CT", *, native: bool = False
) -> dict[str, str]:
    values = {
        f"ct{channel}_name": f"{prefix}{channel}"
        for channel in range(1, 6 * (addon_count + 1) + 1)
    }
    values.update({
        "main_meter_name1": "Meter 1-3" if native else "Main Meter 1",
        "main_meter_name2": "Meter 4-6" if native else "Main Meter 2",
    })
    for board in range(1, addon_count + 1):
        values[f"addon{board}_name1"] = (
            f"Addon{board} {board * 6 + 1}-{board * 6 + 3}"
            if native
            else f"Add-on {board} Meter 1"
        )
        values[f"addon{board}_name2"] = (
            f"Addon{board} {board * 6 + 4}-{board * 6 + 6}"
            if native
            else f"Add-on {board} Meter 2"
        )
    return values


def synthetic_entities(
    addon_count: int,
    *,
    prefix: str = "CT",
    key_offset: int = 0,
    native: bool = False,
    offset_controls: bool = False,
) -> list[object]:
    values = substitutions(addon_count, prefix, native=native)
    object_id_for = _esphome_object_id if native else slug
    entities: list[object] = []
    key = key_offset
    phases = "abc"
    for board_index in range(addon_count + 1):
        for group_index in range(2):
            group_name_key = (
                f"main_meter_name{group_index + 1}"
                if board_index == 0
                else f"addon{board_index}_name{group_index + 1}"
            )
            group_name = values[group_name_key]
            device_id = board_index + 1
            first_channel = board_index * 6 + group_index * 3 + 1

            def add(info: object) -> None:
                nonlocal key
                key += 1
                info.key = key
                entities.append(info)

            voltage_ref_name = f"{group_name} Ref V {group_index + 1}"
            add(
                NumberInfo(
                    object_id_for(voltage_ref_name),
                    0,
                    voltage_ref_name,
                    "V",
                    device_id,
                )
            )
            for channel in range(first_channel, first_channel + 3):
                ct_name = values[f"ct{channel}_name"]
                ref_name = f"{ct_name} Ref Current"
                add(NumberInfo(object_id_for(ref_name), 0, ref_name, "A", device_id))

            run_name = f"3. Run {group_name} Gain Cal"
            clear_name = f"z3. Clear {group_name} Gain Cal"
            add(ButtonInfo(object_id_for(run_name), 0, run_name, device_id=device_id))
            add(
                ButtonInfo(object_id_for(clear_name), 0, clear_name, device_id=device_id)
            )
            if offset_controls:
                for name in (
                    f"1. Run {group_name} Offset Cal",
                    f"z1. Clear {group_name} Offset Cal",
                    f"2. Run {group_name} Power Offset Cal",
                    f"z2. Clear {group_name} Power Offset Cal",
                ):
                    add(ButtonInfo(object_id_for(name), 0, name, device_id=device_id))

            for phase_index, phase in enumerate(phases):
                if board_index == 0 and group_index == 0 and phase == "a":
                    object_id = "ic1volts"
                    name = "Voltage 1"
                else:
                    object_id = (
                        f"meter_main{group_index + 1}_voltage_{phase}_calibration"
                        if board_index == 0
                        else f"addon{board_index}_{group_index + 1}_voltage_{phase}_calibration"
                    )
                    name = f"{group_name} Voltage {phase.upper()} Calibration"
                add(SensorInfo(object_id, 0, name, "V", device_id, True))

                channel = first_channel + phase_index
                ct_name = values[f"ct{channel}_name"]
                add(
                    SensorInfo(
                        f"ct{channel}amps",
                        0,
                        f"{ct_name} Amps",
                        "A",
                        device_id,
                    )
                )
    return entities


@pytest.mark.parametrize("addon_count", (0, 1))
@pytest.mark.parametrize("generated_sensor_ids", (False, True))
def test_native_binding_uses_exact_official_runtime_entity_contract(
    addon_count: int, generated_sensor_ids: bool,
) -> None:
    expected_topology = topology(addon_count)
    entities = synthetic_entities(addon_count, native=True)
    if generated_sensor_ids:
        for entity in entities:
            if isinstance(entity, SensorInfo):
                entity.object_id = _esphome_object_id(entity.name)

    binding = bind_native_meter(
        EntityCatalog(entities, 3),
        expected_topology,
    )

    assert binding.native
    assert len(binding.groups) == expected_topology.group_count
    assert binding.role(f"ct{expected_topology.ct_count}.current_sensor").descriptor.name == (
        f"CT{expected_topology.ct_count} Amps"
    )


@pytest.mark.parametrize(
    "failure", ("incomplete", "ambiguous", "misordered", "cross_device")
)
def test_native_binding_fails_closed_for_non_authoritative_catalogs(
    failure: str,
) -> None:
    entities = synthetic_entities(1, native=True)
    if failure == "incomplete":
        entities.pop()
    elif failure == "ambiguous":
        entities.append(
            replace(entities[0], key=99_999, object_id="duplicate_voltage_reference")
        )
    elif failure == "misordered":
        first = next(item for item in entities if item.object_id == "ct1amps")
        second = next(item for item in entities if item.object_id == "ct2amps")
        first.name, second.name = second.name, first.name
    else:
        target = next(item for item in entities if item.object_id == "ct7amps")
        target.device_id = 99

    with pytest.raises(EntityBindingError):
        bind_native_meter(EntityCatalog(entities, 2), topology(1))


def test_native_binding_rebinds_after_restart_without_yaml_substitutions() -> None:
    original = bind_native_meter(
        EntityCatalog(synthetic_entities(1, native=True), 3), topology(1)
    )
    session = SimpleNamespace(
        connection_generation=4,
        entities=synthetic_entities(1, native=True, key_offset=1_000),
    )

    rebound = CalibrationEngine._rebind_after_reconnect(session, original, {})

    assert rebound.native
    assert rebound.connection_generation == 4
    assert rebound.groups[0].run_gain.descriptor.key >= 1_000


def test_native_binding_preserves_available_offset_controls() -> None:
    meter = bind_native_meter(
        EntityCatalog(synthetic_entities(0, native=True, offset_controls=True), 1),
        topology(0),
    )

    assert meter.offset_capability.status is OffsetControlStatus.AVAILABLE
    assert len(meter.offset_capability.controls) == 2


@pytest.mark.parametrize("addon_count", (0, 1, 6))
def test_binds_complete_unique_topology_for_every_supported_scale(
    addon_count: int,
) -> None:
    expected_topology = topology(addon_count)
    catalog = EntityCatalog(
        synthetic_entities(addon_count), connection_generation=addon_count + 1
    )

    binding = bind_meter(catalog, expected_topology, substitutions(addon_count))

    assert len(binding.groups) == expected_topology.group_count
    assert len(binding.channels) == expected_topology.ct_count
    assert [channel.channel for channel in binding.channels] == list(
        range(1, expected_topology.ct_count + 1)
    )
    assert all(len(group.references) == 4 for group in binding.groups)
    assert all(len(group.buttons) == 2 for group in binding.groups)
    assert all(len(group.voltage_sensors) == 3 for group in binding.groups)
    assert all(len(group.current_sensors) == 3 for group in binding.groups)
    raw_keys = [entity.descriptor.raw_key for entity in binding.entities]
    assert len(raw_keys) == len(set(raw_keys)) == 12 * expected_topology.group_count
    assert any(entity.descriptor.disabled_by_default for entity in binding.entities)
    assert binding.connection_generation == addon_count + 1
    assert binding.offset_capability.status is OffsetControlStatus.UNAVAILABLE
    assert binding.offset_capability.controls == ()


def test_custom_names_without_a_physical_id_require_verified_channel_names() -> None:
    entities = synthetic_entities(0, prefix="Circuit ", native=True)
    for entity in entities:
        if entity.name.endswith(" Amps"):
            entity.object_id = _esphome_object_id(entity.name)
    names = substitutions(0, "Circuit ", native=True)
    meter = bind_meter(EntityCatalog(entities, 1), topology(0), names)
    channel = meter.channels[0]
    assert not channel.has_confirmed_identity()
    assert not replace(channel, verified_name="Circuit 2").has_confirmed_identity()
    verified = bind_meter(EntityCatalog(entities, 1), topology(0), names, verified_names={1: "Circuit 1"})
    assert verified.channels[0].has_confirmed_identity()
    assert verified.rebind(EntityCatalog(entities, 2), names).channels[0].has_confirmed_identity()


def test_disabled_current_sensor_keeps_phase_index_across_rebind() -> None:
    entities = [
        entity for entity in synthetic_entities(0) if entity.name != "CT2 Amps"
    ]
    with pytest.raises(EntityBindingMissing, match="ct2.current_sensor"):
        bind_meter(EntityCatalog(entities, 1), topology(0), substitutions(0))
    meter = bind_meter(
        EntityCatalog(entities, 1),
        topology(0),
        substitutions(0),
        enabled_channels={1, 3, 4, 5, 6},
    )
    rebound = meter.rebind(EntityCatalog(entities, 2), substitutions(0))
    for binding in (meter, rebound):
        assert binding.channels[1].current_sensor is None
        assert binding.groups[0].current_sensors[1] is None
        assert binding.groups[0].current_sensors[2].descriptor.name == "CT3 Amps"
        assert binding.groups[0].current_references[1].role == "ct2.reference_current"


def test_binds_offset_controls_for_every_calibration_group() -> None:
    meter = bind_meter(
        EntityCatalog(synthetic_entities(1, offset_controls=True), 1),
        topology(1),
        substitutions(1),
    )

    assert meter.offset_capability.status is OffsetControlStatus.AVAILABLE
    assert [controls.run_offset.role for controls in meter.offset_capability.controls] == [
        "main_1.run_offset",
        "main_2.run_offset",
        "addon1_1.run_offset",
        "addon1_2.run_offset",
    ]
    assert [
        controls.restore_power_offset.role
        for controls in meter.offset_capability.controls
    ] == [
        "main_1.restore_power_offset",
        "main_2.restore_power_offset",
        "addon1_1.restore_power_offset",
        "addon1_2.restore_power_offset",
    ]
    assert all(
        control.descriptor.device_id == group.run_gain.descriptor.device_id
        for group, controls in zip(meter.groups, meter.offset_capability.controls, strict=True)
        for control in controls.entities
    )
    assert all(len(group.buttons) == 2 for group in meter.groups)


def test_binds_run_only_offset_controls_when_clear_buttons_are_absent() -> None:
    entities = synthetic_entities(0, offset_controls=True)
    entities = [entity for entity in entities if not entity.name.startswith("z1. Clear")]
    entities = [entity for entity in entities if not entity.name.startswith("z2. Clear")]

    meter = bind_meter(
        EntityCatalog(entities, 1),
        topology(0),
        substitutions(0),
    )

    assert meter.offset_capability.status is OffsetControlStatus.AVAILABLE
    assert len(meter.offset_capability.controls) == 2
    assert all(
        control.run_offset.role == expected
        for control, expected in zip(
            meter.offset_capability.controls,
            ("main_1.run_offset", "main_2.run_offset"),
            strict=True,
        )
    )
    assert len(meter.offset_capability.run_controls) == 2


@pytest.mark.parametrize("failure", ("partial", "ambiguous", "duplicate", "cross_device"))
def test_offset_controls_are_invalid_when_catalog_is_not_a_complete_grouped_set(
    failure: str,
) -> None:
    entities = synthetic_entities(0, offset_controls=True)
    run = next(
        item
        for item in entities
        if item.name == "1. Run Main Meter 1 Offset Cal"
    )
    stored_mapping: dict[str, str] | None = None
    if failure == "partial":
        entities.remove(run)
    elif failure == "ambiguous":
        entities.append(replace(run, key=99_999))
    elif failure == "duplicate":
        stored_mapping = {
            "main_1.run_offset": run.object_id,
            "main_1.restore_offset": run.object_id,
        }
    else:
        run.device_id = 99

    meter = bind_meter(
        EntityCatalog(entities, 1),
        topology(0),
        substitutions(0),
        stored_mapping=stored_mapping,
    )

    assert meter.offset_capability.status is OffsetControlStatus.INVALID
    assert meter.offset_capability.controls == ()
    assert meter.offset_capability.repair_reason


@pytest.mark.parametrize("malformation", ("wrong_kind", "wrong_unit"))
def test_malformed_offset_controls_are_invalid_not_unavailable(
    malformation: str,
) -> None:
    entities = synthetic_entities(0, offset_controls=True)
    offset_indexes = [
        index for index, entity in enumerate(entities) if "Offset Cal" in entity.name
    ]
    if malformation == "wrong_kind":
        for index in offset_indexes:
            entity = entities[index]
            entities[index] = SensorInfo(
                entity.object_id,
                entity.key,
                entity.name,
                "",
                entity.device_id,
            )
    else:
        for index in offset_indexes:
            entities[index].unit_of_measurement = "V"

    meter = bind_meter(EntityCatalog(entities, 1), topology(0), substitutions(0))

    assert meter.offset_capability.status is OffsetControlStatus.INVALID
    assert meter.offset_capability.controls == ()
    assert meter.offset_capability.repair_reason


@pytest.mark.parametrize("malformation", ("wrong_kind", "wrong_unit"))
def test_offset_control_with_malformed_same_role_duplicate_is_invalid(
    malformation: str,
) -> None:
    entities = synthetic_entities(0, offset_controls=True)
    control = next(
        entity
        for entity in entities
        if entity.name == "1. Run Main Meter 1 Offset Cal"
    )
    if malformation == "wrong_kind":
        entities.append(
            SensorInfo(
                control.object_id,
                99_999,
                control.name,
                "",
                control.device_id,
            )
        )
    else:
        entities.append(
            ButtonInfo(
                control.object_id,
                99_999,
                control.name,
                "V",
                control.device_id,
            )
        )

    meter = bind_meter(EntityCatalog(entities, 1), topology(0), substitutions(0))

    assert meter.offset_capability.status is OffsetControlStatus.INVALID
    assert meter.offset_capability.controls == ()
    assert meter.offset_capability.repair_reason


def test_offset_control_with_home_assistant_suffixed_duplicate_is_invalid() -> None:
    entities = synthetic_entities(0, offset_controls=True)
    control = next(
        entity
        for entity in entities
        if entity.name == "1. Run Main Meter 1 Offset Cal"
    )
    entities.append(
        ButtonInfo(
            f"{control.object_id}_2",
            99_999,
            control.name,
            device_id=control.device_id,
        )
    )

    meter = bind_meter(EntityCatalog(entities, 1), topology(0), substitutions(0))

    assert meter.offset_capability.status is OffsetControlStatus.INVALID
    assert meter.offset_capability.controls == ()
    assert meter.offset_capability.repair_reason


def test_group_key_is_exact_and_bounded() -> None:
    assert group_key(0, 0) == "main_1"
    assert group_key(6, 1) == "addon6_2"
    with pytest.raises(ValueError):
        group_key(-1, 0)
    with pytest.raises(ValueError):
        group_key(0, 2)


def test_resolution_order_prefers_stored_then_id_then_name_then_pattern() -> None:
    values = substitutions(0)
    entities = synthetic_entities(0)
    ct1 = next(entity for entity in entities if entity.object_id == "ct1amps")
    manual = SensorInfo("manual_ct1", 500, "Manual channel", "A", 1)
    duplicate_name = SensorInfo("duplicate_name", 501, ct1.name, "A", 1)

    stored = bind_meter(
        EntityCatalog((*entities, manual, duplicate_name), connection_generation=1),
        topology(0),
        values,
        stored_mapping={"ct1.current_sensor": "manual_ct1"},
    )
    assert stored.role("ct1.current_sensor").descriptor.object_id == "manual_ct1"
    assert stored.role("ct1.current_sensor").source == ResolutionSource.STORED

    by_id = bind_meter(
        EntityCatalog((*entities, duplicate_name), connection_generation=1),
        topology(0),
        values,
    )
    assert by_id.role("ct1.current_sensor").descriptor.object_id == "ct1amps"
    assert by_id.role("ct1.current_sensor").source == ResolutionSource.OBJECT_ID

    by_name_entities = [
        replace(entity, object_id="legacy_current") if entity is ct1 else entity
        for entity in entities
    ]
    by_name = bind_meter(
        EntityCatalog(by_name_entities, connection_generation=1), topology(0), values
    )
    assert by_name.role("ct1.current_sensor").source == ResolutionSource.NAME_UNIT

    by_pattern_entities = [
        replace(
            entity,
            object_id="legacy_ct1_amps_sensor",
            name="Legacy CT1 channel amps",
        )
        if entity is ct1
        else entity
        for entity in entities
    ]
    by_pattern = bind_meter(
        EntityCatalog(by_pattern_entities, connection_generation=1),
        topology(0),
        values,
    )
    assert by_pattern.role("ct1.current_sensor").source == ResolutionSource.PATTERN


def test_missing_and_ambiguous_roles_fail_closed_with_manual_repair_metadata() -> None:
    values = substitutions(0)
    entities = synthetic_entities(0)
    without_ct1 = [entity for entity in entities if entity.object_id != "ct1amps"]

    with pytest.raises(EntityBindingMissing, match="ct1.current_sensor"):
        bind_meter(EntityCatalog(without_ct1, 1), topology(0), values)

    ambiguous = [
        *without_ct1,
        SensorInfo("legacy_ct1_amps_one", 700, "Legacy CT1 amps one", "A", 1),
        SensorInfo("legacy_ct1_amps_two", 701, "Legacy CT1 amps two", "A", 1),
    ]
    with pytest.raises(EntityBindingAmbiguity) as error:
        bind_meter(EntityCatalog(ambiguous, 1), topology(0), values)

    assert error.value.role == "ct1.current_sensor"
    option_ids = {option.object_id for option in error.value.manual_options}
    assert {"legacy_ct1_amps_one", "legacy_ct1_amps_two"} <= option_ids
    assert len(option_ids) == len(error.value.manual_options)
    assert all(
        "sensor" in option.label and "A" in option.label
        for option in error.value.manual_options
    )
    assert error.value.manual_options[0].persisted_mapping == {
        "ct1.current_sensor": error.value.manual_options[0].object_id
    }


def test_one_native_entity_cannot_serve_two_roles_and_offers_unused_repair() -> None:
    entities = synthetic_entities(0)
    entities.append(SensorInfo("shared", 900, "Shared", "A", 1))

    with pytest.raises(EntityBindingAmbiguity, match="already bound") as error:
        bind_meter(
            EntityCatalog(entities, 1),
            topology(0),
            substitutions(0),
            stored_mapping={
                "ct1.current_sensor": "shared",
                "ct2.current_sensor": "shared",
            },
        )

    object_ids = {option.object_id for option in error.value.manual_options}
    assert "shared" not in object_ids
    assert "ct2amps" in object_ids


def test_rebind_after_rename_discards_old_generation_keys() -> None:
    old_catalog = EntityCatalog(synthetic_entities(1), connection_generation=1)
    old_binding = bind_meter(old_catalog, topology(1), substitutions(1))
    old_keys = {entity.descriptor.raw_key for entity in old_binding.entities}

    new_catalog = EntityCatalog(
        synthetic_entities(1, prefix="Renamed Panel ", key_offset=1000),
        connection_generation=2,
    )
    new_binding = old_binding.rebind(new_catalog, substitutions(1, "Renamed Panel "))
    new_keys = {entity.descriptor.raw_key for entity in new_binding.entities}

    assert new_binding.connection_generation == 2
    assert old_keys.isdisjoint(new_keys)
    assert (
        new_binding.role("ct1.current_sensor").descriptor.name == "Renamed Panel 1 Amps"
    )
    assert (
        new_binding.role("ct1.reference_current").descriptor.name
        == "Renamed Panel 1 Ref Current"
    )
    assert new_binding.semantic_mapping["ct1.reference_current"] == slug(
        "Renamed Panel 1 Ref Current"
    )


def test_channel_pattern_requires_both_ct1_token_boundaries() -> None:
    entities = synthetic_entities(6)
    ct1 = next(entity for entity in entities if entity.object_id == "ct1amps")
    entities[entities.index(ct1)] = replace(
        ct1, object_id="legacy_ct1_amp_sensor", name="Legacy CT1 amp sensor"
    )
    entities.append(
        SensorInfo("product1_amp_sensor", 5000, "Product1 amp sensor", "A", 99)
    )

    binding = bind_meter(EntityCatalog(entities, 1), topology(6), substitutions(6))

    assert binding.role("ct1.current_sensor").source == ResolutionSource.PATTERN


@pytest.mark.parametrize(
    ("board_index", "group_index", "group_label"),
    (
        (0, 0, "Main Meter 1"),
        (1, 1, "Add-on 1 Meter 2"),
    ),
)
def test_group_pattern_matches_exact_phase_for_main_and_addon(
    board_index: int, group_index: int, group_label: str
) -> None:
    entities = synthetic_entities(1)
    key = group_key(board_index, group_index)
    for phase in "abc":
        expected_object_id = (
            "ic1volts"
            if board_index == 0 and group_index == 0 and phase == "a"
            else (
                f"meter_main{group_index + 1}_voltage_{phase}_calibration"
                if board_index == 0
                else f"addon{board_index}_{group_index + 1}_voltage_{phase}_calibration"
            )
        )
        sensor = next(
            entity
            for entity in entities
            if isinstance(entity, SensorInfo) and entity.object_id == expected_object_id
        )
        entities[entities.index(sensor)] = replace(
            sensor,
            object_id=f"legacy_{key}_voltage_{phase}_input",
            name=f"Legacy {group_label} Voltage {phase.upper()} Input",
        )

    binding = bind_meter(EntityCatalog(entities, 1), topology(1), substitutions(1))

    for phase in "abc":
        entity = binding.role(f"{key}.voltage_{phase}")
        assert entity.source == ResolutionSource.PATTERN
        assert entity.descriptor.object_id == f"legacy_{key}_voltage_{phase}_input"


def test_main_phase_a_voltage_accepts_helper_managed_name() -> None:
    entities = synthetic_entities(0)
    voltage = next(entity for entity in entities if entity.object_id == "ic1volts")
    values = substitutions(0)
    values["friendly_name"] = "CircuitSetup Energy Meter 36x 777e3c"
    entities[entities.index(voltage)] = replace(
        voltage,
        object_id="circuitsetup_energy_meter_36x_777e3c_main_voltage",
        name="CircuitSetup Energy Meter 36x 777e3c Main Voltage",
        disabled_by_default=False,
    )

    binding = bind_meter(EntityCatalog(entities, 1), topology(0), values)

    entity = binding.role("main_1.voltage_a")
    assert entity.descriptor.object_id.endswith("_main_voltage")


def test_main_group_pattern_accepts_official_name_form() -> None:
    entities = synthetic_entities(0)
    reference = next(
        entity
        for entity in entities
        if isinstance(entity, NumberInfo) and entity.name == "Main Meter 1 Ref V 1"
    )
    entities[entities.index(reference)] = replace(
        reference,
        object_id="legacy_main_reference_voltage",
        name="Legacy Main Meter 1 Ref V Input",
    )

    binding = bind_meter(EntityCatalog(entities, 1), topology(0), substitutions(0))

    assert binding.role("main_1.reference_voltage").source == ResolutionSource.PATTERN


def test_missing_heuristics_offer_unused_same_kind_unit_manual_choices() -> None:
    entities = synthetic_entities(0)
    ct1 = next(entity for entity in entities if entity.object_id == "ct1amps")
    entities[entities.index(ct1)] = replace(
        ct1, object_id="completely_custom", name="Unrelated custom input"
    )

    with pytest.raises(EntityBindingMissing) as error:
        bind_meter(EntityCatalog(entities, 1), topology(0), substitutions(0))

    options = error.value.manual_options
    assert "completely_custom" in {option.object_id for option in options}
    assert len({option.object_id for option in options}) == len(options)
    assert all("sensor" in option.label and "A" in option.label for option in options)


def test_duplicate_object_ids_are_explicitly_unrepairable() -> None:
    entities = synthetic_entities(0)
    current_sensors = [
        entity
        for entity in entities
        if isinstance(entity, SensorInfo) and entity.unit_of_measurement == "A"
    ]
    for pair_index, entity in enumerate(current_sensors):
        entities[entities.index(entity)] = replace(
            entity,
            object_id=f"duplicate_pair_{pair_index // 2}",
            name=f"Unrelated input {pair_index}",
        )

    with pytest.raises(EntityBindingMissing, match="duplicate object IDs") as error:
        bind_meter(EntityCatalog(entities, 1), topology(0), substitutions(0))

    assert error.value.manual_options == ()


class _LabelRegistry:
    def __init__(self, entities: dict[str, SimpleNamespace]) -> None:
        self.entities = entities

    def async_get_entity_id(self, domain: str, platform: str, unique_id: str) -> str | None:
        return next((entry.entity_id for entry in self.entities.values()
            if entry.domain == domain and entry.platform == platform and entry.unique_id == unique_id), None)

    def async_get(self, entity_id: str) -> SimpleNamespace | None:
        return self.entities.get(entity_id)

    def async_update_entity(self, entity_id: str, *, name: str) -> None:
        self.entities[entity_id].name = name


def _label_workflow(monkeypatch: pytest.MonkeyPatch) -> tuple[EntryWorkflow, _LabelRegistry, dict[str, int]]:
    values = substitutions(0)
    content = "esphome:\n  project:\n    name: circuitsetup.6c-energy-meter\nsubstitutions:\n" + "".join(
        f"  {key}: '{value}'\n" for key, value in values.items()
    ) + "".join(f"  current_cal_ct{channel}: '5500'\n" for channel in range(1, 7))
    digest = sha256(content.encode()).hexdigest()
    async def no_stored_selections(_store: HelperStore, _mac: str) -> tuple[Any, ...]:
        return ()

    async def no_stored_configuration(_store: HelperStore, _mac: str) -> Any:
        return SimpleNamespace(configuration=None, stale=False)

    monkeypatch.setattr(HelperStore, "async_get_ct_selections", no_stored_selections)
    monkeypatch.setattr(
        HelperStore, "async_get_meter_configuration_read", no_stored_configuration
    )
    calls = {name: 0 for name in ("list", "get", "update", "validate", "compile", "upload", "restart")}

    class Builder:
        async def async_list_devices(self) -> dict[str, Any]:
            calls["list"] += 1
            return {"configured": [{
                "name": "meter", "configuration": "meter.yaml", "mac_address": "aabbccddeeff",
            }]}

        async def async_get_config(self, configuration: str) -> ESPHomeConfigSnapshot:
            calls["get"] += 1
            return ESPHomeConfigSnapshot(configuration, content, digest)

        def __getattr__(self, name: str) -> Any:
            if name.startswith("async_"):
                async def unexpected(*_args: Any, **_kwargs: Any) -> None:
                    calls[next(key for key in calls if key in name)] += 1
                return unexpected
            raise AttributeError(name)

    api_entities: list[Any] = []
    for item in synthetic_entities(0):
        common = {
            "object_id": item.object_id,
            "key": item.key,
            "name": item.name,
            "device_id": item.device_id,
            "disabled_by_default": item.disabled_by_default,
        }
        if isinstance(item, SensorInfo):
            api_entities.append(ApiSensorInfo(**common, unit_of_measurement=item.unit_of_measurement))
        elif isinstance(item, NumberInfo):
            api_entities.append(ApiNumberInfo(**common, unit_of_measurement=item.unit_of_measurement))
        else:
            api_entities.append(ApiButtonInfo(**common))

    class Api:
        entities = tuple(api_entities)
        connection_generation = 1

        async def async_connect(self) -> None:
            return None

        async def async_restart(self) -> None:
            calls["restart"] += 1

    entry = SimpleNamespace(entry_id="meter", unique_id="aa:bb:cc:dd:ee:ff")
    registry_entries: dict[str, SimpleNamespace] = {}
    for item in api_entities:
        if isinstance(item, ApiSensorInfo) and item.unit_of_measurement == "A":
            entity_id = f"sensor.meter_{item.object_id}"
            registry_entries[entity_id] = SimpleNamespace(entity_id=entity_id, domain="sensor",
                platform="esphome", unique_id=build_device_unique_id("aabbccddeeff", item),
                config_entry_id="meter", name=None)
    registry = _LabelRegistry(registry_entries)
    async def executor_job(target: Any, *args: Any) -> Any:
        return target(*args)
    hass = SimpleNamespace(
        data={},
        config=SimpleNamespace(
            config_dir=".", path=lambda *parts: str(Path(".").joinpath(*parts)),
        ),
        config_entries=SimpleNamespace(async_get_entry=lambda entry_id: entry if entry_id == "meter" else None,
            async_entries=lambda _domain: []),
        async_add_executor_job=executor_job,
    )
    monkeypatch.setattr("custom_components.circuitsetup_energy_meter_helper.workflow.er.async_get", lambda _hass: registry)
    provisioning = SimpleNamespace(snapshot=SimpleNamespace(devices=(
        DiscoveredDevice("meter", "Meter", "circuitsetup.6c-energy-meter", "2026.8.0", False, "meter.yaml"),
    )))
    workflow = EntryWorkflow(hass, provisioning, SessionManager(), HelperStore(hass), "meter",
        Api(), Builder())  # type: ignore[arg-type]
    run(workflow.async_get_ct_inventory("meter"))
    return workflow, registry, calls


def test_ha_labels_use_task15_current_sensor_binding_and_persist_without_builder_mutation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    workflow, registry, calls = _label_workflow(monkeypatch)
    plan = next(iter(workflow._plans.values()))
    baseline = calls.copy()

    result = run(workflow.async_set_ha_labels("meter", plan.plan_id, plan.snapshot.sha256,
        ({"channel": 1, "name": "Kitchen mains"},)))
    unchanged = run(workflow.async_set_ha_labels("meter", plan.plan_id, plan.snapshot.sha256,
        ({"channel": 1, "name": "Kitchen mains"},)))

    target = next(entry for entry in registry.entities.values() if entry.unique_id.endswith("/sensor/CT1 Amps"))
    assert target.name == "Kitchen mains"
    assert result == {"mode": "home_assistant_labels", "results": [{"channel": 1, "state": "updated"}]}
    assert unchanged == {"mode": "home_assistant_labels", "results": [{"channel": 1, "state": "unchanged"}]}
    assert calls == baseline
    assert "entity_id" not in repr(result)


@pytest.mark.parametrize("changes", [
    ({"channel": 0, "name": "Unknown"},),
    ({"channel": 1, "name": "bad\nlabel"},),
    ({"channel": 1, "name": "Duplicate"}, {"channel": 1, "name": "Again"}),
])
def test_ha_labels_refuse_unknown_or_malformed_changes_without_partial_updates(
    monkeypatch: pytest.MonkeyPatch, changes: tuple[dict[str, Any], ...],
) -> None:
    workflow, registry, _calls = _label_workflow(monkeypatch)
    plan = next(iter(workflow._plans.values()))

    with pytest.raises(WorkflowHandleError):
        run(workflow.async_set_ha_labels("meter", plan.plan_id, plan.snapshot.sha256, changes))

    assert all(entry.name is None for entry in registry.entities.values())


def test_ha_labels_refuse_foreign_ownership_and_collisions_atomically(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    workflow, registry, _calls = _label_workflow(monkeypatch)
    plan = next(iter(workflow._plans.values()))
    ct2 = next(entry for entry in registry.entities.values() if entry.unique_id.endswith("/sensor/CT2 Amps"))
    ct2.config_entry_id = "foreign-meter"

    with pytest.raises(WorkflowHandleError, match="owned"):
        run(workflow.async_set_ha_labels("meter", plan.plan_id, plan.snapshot.sha256,
            ({"channel": 1, "name": "First"}, {"channel": 2, "name": "Second"})))
    assert all(entry.name is None for entry in registry.entities.values())

    ct2.config_entry_id = "meter"
    ct2.name = "Already used"
    with pytest.raises(WorkflowHandleError, match="conflicts"):
        run(workflow.async_set_ha_labels("meter", plan.plan_id, plan.snapshot.sha256,
            ({"channel": 1, "name": "Already used"},)))
    assert next(entry for entry in registry.entities.values() if entry.unique_id.endswith("/sensor/CT1 Amps")).name is None


def test_grouped_label_preview_revalidates_registry_and_preserves_legacy(monkeypatch: pytest.MonkeyPatch) -> None:
    workflow, registry, calls = _label_workflow(monkeypatch)
    plan = next(iter(workflow._plans.values()))
    changes = ({"channel": 1, "name": "Kitchen"},)
    preview = run(workflow.async_preview_ha_labels("meter",plan.plan_id,plan.snapshot.sha256,changes))
    assert preview["changes"][0]["new_name"] == "Kitchen Amps"
    registry.entities[preview["changes"][0]["entity_id"]].name = "Changed elsewhere"
    with pytest.raises(WorkflowHandleError, match="stale"):
        run(workflow.async_set_ha_labels("meter",plan.plan_id,plan.snapshot.sha256,changes,preview_id=preview["preview_id"]))
    assert calls["restart"] == 0


def test_grouped_label_apply_requires_matching_preview_and_returns_partial_failure(monkeypatch: pytest.MonkeyPatch) -> None:
    workflow, registry, calls = _label_workflow(monkeypatch)
    plan = next(iter(workflow._plans.values()))
    changes = ({"channel": 1, "name": "Kitchen"},{"channel":2,"name":"Garage"})
    preview = run(workflow.async_preview_ha_labels("meter",plan.plan_id,plan.snapshot.sha256,changes))
    original = registry.async_update_entity
    def update(entity_id: str, *, name: str) -> None:
        if name.startswith("Garage"):
            raise ValueError("registry refused")
        original(entity_id,name=name)
    monkeypatch.setattr(registry,"async_update_entity",update)
    result = run(workflow.async_set_ha_labels("meter",plan.plan_id,plan.snapshot.sha256,changes,preview_id=preview["preview_id"]))
    assert result["partial_failure"]
    assert [item["state"] for item in result["results"]] == ["updated","failed"]
    assert calls["restart"] == calls["update"] == calls["compile"] == 0


def test_overview_needs_no_builder_or_native_connection_and_reads_actual_names(monkeypatch: pytest.MonkeyPatch) -> None:
    workflow, registry, calls = _label_workflow(monkeypatch)
    for entry in registry.entities.values():
        native = next(item for item in workflow._api.entities if build_device_unique_id("aabbccddeeff",item) == entry.unique_id)
        entry.original_name = native.name
    first = next(iter(registry.entities.values()))
    first.name = "Kitchen Amps"
    async def load() -> dict[str, Any]:
        return {"meters":{}}
    monkeypatch.setattr(workflow._store,"async_load",load)
    baseline = calls.copy()
    result = run(workflow.async_get_meter_overview("meter"))
    assert result["ha_labels"][0] == {"channel":1,"name":"Kitchen"}
    assert result["last_verified_calibration_at"] is None
    assert calls == baseline


def test_readings_subscription_unsubscribe_cancels_owned_task(monkeypatch: pytest.MonkeyPatch) -> None:
    import asyncio
    workflow, _registry, _calls = _label_workflow(monkeypatch)
    async def scenario_owned() -> None:
        async def snapshot(_device_id: str, *, connect: bool = True) -> dict[str, Any]:
            return {"connected":False}
        monkeypatch.setattr(workflow,"async_get_meter_readings",snapshot)
        snapshots = []
        unsubscribe = workflow.subscribe_meter_readings("meter",snapshots.append)
        task = next(iter(workflow._reading_tasks))
        await asyncio.sleep(1.05)
        assert snapshots == [{"connected":False}]
        unsubscribe()
        await asyncio.sleep(0)
        assert task.cancelled() and not workflow._reading_tasks
    asyncio.run(scenario_owned())


def test_overview_uses_ha_metadata_before_helper_connects(monkeypatch: pytest.MonkeyPatch) -> None:
    workflow, registry, calls = _label_workflow(monkeypatch)
    plan = next(iter(workflow._plans.values()))
    channels = plan.inventory.ct_inventory.channels
    plan.inventory = replace(plan.inventory, ct_inventory=replace(plan.inventory.ct_inventory,
        channels=(replace(channels[0], name="Kitchen"), *channels[1:])))
    plan.snapshot = replace(plan.snapshot, content=plan.snapshot.content.replace("ct1_name: 'CT1'", "ct1_name: 'Kitchen'"))
    cached = {}
    for item in workflow._api.entities:
        if item.name.startswith("CT1 "):
            name = item.name.replace("CT1 ", "Kitchen ")
            item = replace(item, name=name, object_id=_esphome_object_id(name))
            if isinstance(item, ApiSensorInfo):
                entry = registry.entities["sensor.meter_ct1amps"]
                entry.unique_id = build_device_unique_id(plan.mac, item)
                entry.name = "Kitchen lights Amps"
        cached.setdefault(type(item), {})[item.device_id, item.key] = item
    workflow._entry("meter").runtime_data = SimpleNamespace(info=cached, available=True)
    workflow._api.entities = ()
    workflow._api.connection_generation = 0

    async def load():
        return {"meters": {}}

    monkeypatch.setattr(workflow._store, "async_load", load)
    baseline = calls.copy()
    result = run(workflow.async_get_meter_overview("meter"))
    assert result["ha_labels"][0] == {"channel": 1, "name": "Kitchen lights"}
    assert calls == baseline


def test_overview_refuses_swapped_builder_ct_names(monkeypatch):
    workflow, registry, _calls = _label_workflow(monkeypatch)
    plan = next(iter(workflow._plans.values()))
    channels = plan.inventory.ct_inventory.channels
    plan.inventory = replace(plan.inventory, ct_inventory=replace(plan.inventory.ct_inventory,
        channels=(replace(channels[0], name="CT2"), replace(channels[1], name="CT1"), *channels[2:])))
    for entry in registry.entities.values():
        entry.original_name = next(item.name for item in workflow._api.entities if build_device_unique_id("aabbccddeeff", item) == entry.unique_id)
        entry.name = "Wrong Amps"
    async def load():
        return {"meters": {}}
    monkeypatch.setattr(workflow._store, "async_load", load)
    result = run(workflow.async_get_meter_overview("meter"))
    assert result["ha_labels"][:2] == [{"channel": 1, "name": None}, {"channel": 2, "name": None}]


def test_grouped_labels_refuse_builder_names_swapped_since_firmware(monkeypatch):
    workflow, registry, _calls = _label_workflow(monkeypatch)
    original = workflow._builder.async_get_config
    async def swapped(configuration):
        snapshot = await original(configuration)
        content = snapshot.content.replace("ct1_name: 'CT1'", "ct1_name: 'CT2'").replace("ct2_name: 'CT2'", "ct2_name: 'CT1'")
        return replace(snapshot, content=content, sha256=sha256(content.encode()).hexdigest())
    monkeypatch.setattr(workflow._builder, "async_get_config", swapped)
    run(workflow.async_get_ct_inventory("meter"))
    plan = next(item for item in workflow._plans.values() if "ct1_name: 'CT2'" in item.snapshot.content)
    changes = ({"channel": 1, "name": "Kitchen"},)
    preview = run(workflow.async_preview_ha_labels("meter", plan.plan_id, plan.snapshot.sha256, changes))
    assert preview["changes"] == []
    run(workflow.async_set_ha_labels("meter", plan.plan_id, plan.snapshot.sha256,
        changes, preview_id=preview["preview_id"]))
    assert all(item.name is None for item in registry.entities.values())
