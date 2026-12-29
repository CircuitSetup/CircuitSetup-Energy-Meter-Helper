"""Conservative native and registry label identity checks."""

import asyncio
from types import SimpleNamespace as N

import pytest
from aioesphomeapi import SensorInfo
from aioesphomeapi.model import build_device_unique_id

from custom_components.circuitsetup_energy_meter_helper.ha_labels import label_preview

MAC = "aabbccddeeff"


def test_unreviewed_legacy_labels_protect_existing_names_and_report_failures(monkeypatch):
    from tests.test_entity_binding import WorkflowHandleError, _label_workflow

    workflow, registry, _ = _label_workflow(monkeypatch)
    plan = next(iter(workflow._plans.values()))
    args = ("meter", plan.plan_id, plan.snapshot.sha256,
            ({"channel": 1, "name": "A"}, {"channel": 2, "name": "B"}))
    protected = next(entry for entry in registry.entities.values() if entry.unique_id.endswith("/sensor/CT2 Amps"))
    protected.name = "Keep me"
    with pytest.raises(WorkflowHandleError, match="review"):
        asyncio.run(workflow.async_set_ha_labels(*args))
    assert protected.name == "Keep me"
    assert sum(item.name is not None for item in registry.entities.values()) == 1
    protected.name = None
    update = registry.async_update_entity

    def reject_second(entity_id, *, name):
        if entity_id == protected.entity_id:
            raise ValueError("unavailable")
        update(entity_id, name=name)

    monkeypatch.setattr(registry, "async_update_entity", reject_second)
    result = asyncio.run(workflow.async_set_ha_labels(*args))
    assert result["results"] == [{"channel": 1, "state": "updated"}, {"channel": 2, "state": "failed"}]


class Registry:
    def __init__(self, sensors):
        self.entities = {
            f"sensor.s{index}": N(
                entity_id=f"sensor.s{index}",
                name=None,
                original_name=sensor.name,
                config_entry_id="meter",
                platform="esphome",
                unique_id=build_device_unique_id(MAC, sensor),
            )
            for index, sensor in enumerate(sensors)
        }

    def async_get_entity_id(self, domain, platform, unique_id):
        return next(
            (key for key, item in self.entities.items() if item.unique_id == unique_id),
            None,
        )

    def async_get(self, entity_id):
        return self.entities.get(entity_id)


def setup():
    sensors = [
        SensorInfo(
            key=index + 1, object_id=obj, name=f"CT1 {suffix}", unit_of_measurement=unit
        )
        for index, (obj, suffix, unit) in enumerate(
            (
                ("ct1amps", "Amps", "A"),
                ("ct1watts", "Watts", "W"),
                ("ct1_va", "VA", "VA"),
            )
        )
    ]
    return sensors, Registry(sensors)


def test_preview_groups_proven_metrics_preserves_custom_and_never_voltage():
    sensors, registry = setup()
    registry.entities["sensor.s1"].name = "My special watts"
    result = label_preview(
        sensors,
        1,
        (N(channel=1, name="CT1"),),
        registry,
        "meter",
        MAC,
        ({"channel": 1, "name": "Kitchen"},),
        False,
    )
    assert [item["new_name"] for item in result["changes"]] == [
        "Kitchen Amps",
        "Kitchen VA",
    ]
    assert result["skipped"] == [
        {"channel": 1, "metric": "watts", "reason": "custom_name_preserved"}
    ]
    assert result["channel_names"] == [{"channel": 1, "name": None}]


def test_preview_rejects_boolean_channel_and_control_chars():
    sensors, registry = setup()
    for change in (
        {"channel": True, "name": "One"},
        {"channel": 1, "name": "bad\x00name"},
    ):
        with pytest.raises(ValueError):
            label_preview(
                sensors,
                1,
                (N(channel=1, name="CT1"),),
                registry,
                "meter",
                MAC,
                (change,),
                False,
            )


def test_preview_returns_empty_for_ambiguous_or_foreign_registry():
    sensors, registry = setup()
    for item in registry.entities.values():
        item.config_entry_id = "foreign"
    result = label_preview(
        sensors,
        1,
        (N(channel=1, name="CT1"),),
        registry,
        "meter",
        MAC,
        ({"channel": 1, "name": "New"},),
        False,
    )
    assert result["changes"] == []


def test_individual_energy_requires_direct_unique_power_link():
    from custom_components.circuitsetup_energy_meter_helper.config_document import (
        ESPHomeConfigDocument,
    )

    sensors, registry = setup()
    energy = SensorInfo(
        key=100, object_id="ct1_energy", name="CT1 Energy", unit_of_measurement="kWh"
    )
    sensors.append(energy)
    registry = Registry(sensors)
    document = ESPHomeConfigDocument.parse(
        "sensor:\n  - platform: total_daily_energy\n    name: CT1 Energy\n    power_id: ct1Watts\n"
    )
    result = label_preview(
        sensors,
        1,
        (N(channel=1, name="CT1"),),
        registry,
        "meter",
        MAC,
        ({"channel": 1, "name": "Kitchen"},),
        False,
        document,
    )
    assert (
        next(item for item in result["changes"] if item["metric"] == "energy")[
            "new_name"
        ]
        == "Kitchen Energy"
    )
    bad = ESPHomeConfigDocument.parse(
        document.content.replace("ct1Watts", "totalWatts")
    )
    assert all(
        item["metric"] != "energy"
        for item in label_preview(
            sensors,
            1,
            (N(channel=1, name="CT1"),),
            registry,
            "meter",
            MAC,
            ({"channel": 1, "name": "Kitchen"},),
            False,
            bad,
        )["changes"]
    )


def test_matching_names_are_skipped_for_safe_partial_retry():
    sensors, registry = setup()
    registry.entities["sensor.s0"].name = "Kitchen Amps"
    result = label_preview(
        sensors,
        1,
        (N(channel=1, name="CT1"),),
        registry,
        "meter",
        MAC,
        ({"channel": 1, "name": "Kitchen"},),
        False,
    )
    assert all(item["metric"] != "amps" for item in result["changes"])
    assert {"channel": 1, "metric": "amps", "reason": "unchanged"} in result["skipped"]


def test_preview_refuses_swapped_native_ct_names():
    sensors, registry = setup()
    result = label_preview(
        sensors,
        1,
        (N(channel=2, name="CT1"),),
        registry,
        "meter",
        MAC,
        ({"channel": 2, "name": "Wrong"},),
        False,
    )
    assert result["changes"] == []


def test_preview_refuses_cross_channel_or_cross_board_metrics():
    from dataclasses import replace

    sensors, _registry = setup()
    for bad in (
        replace(sensors[1], object_id="ct2watts"),
        replace(sensors[1], device_id=9),
    ):
        entities = [sensors[0], bad]
        result = label_preview(
            entities,
            1,
            (N(channel=1, name="CT1"),),
            Registry(entities),
            "meter",
            MAC,
            ({"channel": 1, "name": "Kitchen"},),
            False,
        )
        assert [item["metric"] for item in result["changes"]] == ["amps"]


def test_preview_retains_official_power_factor_id():
    sensors, _registry = setup()
    sensors.append(SensorInfo(key=4, object_id="ct1pf", name="CT1 Power Factor"))
    result = label_preview(
        sensors,
        1,
        (N(channel=1, name="CT1"),),
        Registry(sensors),
        "meter",
        MAC,
        ({"channel": 1, "name": "Kitchen"},),
        False,
    )
    assert result["changes"][-1]["new_name"] == "Kitchen Power Factor"


def test_preview_supports_custom_generated_ids_with_verified_current_binding():
    from custom_components.circuitsetup_energy_meter_helper.entity_catalog import (
        EntityCatalog,
    )

    sensors = [
        SensorInfo(
            key=1,
            object_id="kitchen_amps",
            name="Kitchen Amps",
            unit_of_measurement="A",
        ),
        SensorInfo(
            key=2,
            object_id="kitchen_watts",
            name="Kitchen Watts",
            unit_of_measurement="W",
        ),
    ]
    catalog = EntityCatalog(sensors, 1)
    binding = N(
        native=False,
        channels=(N(channel=1, current_sensor=N(descriptor=catalog.entities[0])),),
    )
    result = label_preview(
        sensors,
        1,
        (N(channel=1, name="Kitchen"),),
        Registry(sensors),
        "meter",
        MAC,
        ({"channel": 1, "name": "New"},),
        False,
        binding=binding,
    )
    assert [item["metric"] for item in result["changes"]] == ["amps", "watts"]
