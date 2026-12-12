"""Display reading freshness and unavailable data guarantees."""

from types import SimpleNamespace as N

import pytest
from aioesphomeapi import SensorInfo, SensorState

from custom_components.circuitsetup_energy_meter_helper.meter_readings import (
    readings_snapshot,
)
from custom_components.circuitsetup_energy_meter_helper.state_tracker import CachedState


def test_snapshot_tracks_age_generation_freshness_and_finite_values():
    sensor = SensorInfo(
        key=3, object_id="ct1amps", name="CT1 Amps", unit_of_measurement="A"
    )
    api = N(
        connected=True,
        connection_generation=2,
        entities=(sensor,),
        state_cache={
            (SensorState, 0, 3): CachedState(SensorState(key=3, state=4.0), 10.0)
        },
    )
    snapshot = readings_snapshot(
        "meter", api, (N(channel=1, name="CT1"),), None, now=15.0
    )
    amps = snapshot["channels"][0]["amps"]
    assert amps == {
        "value": 4.0,
        "unit": "A",
        "stale": False,
        "age_seconds": 5.0,
        "connection_generation": 2,
        "sample_id": "2:10.0",
    }
    assert readings_snapshot("meter", api, (N(channel=1, name="CT1"),), None, now=21.0)[
        "channels"
    ][0]["amps"]["stale"]
    api.state_cache[(SensorState, 0, 3)] = CachedState(
        SensorState(key=3, state=float("nan")), 15.0
    )
    assert (
        readings_snapshot("meter", api, (N(channel=1, name="CT1"),), None, now=16.0)[
            "channels"
        ][0]["amps"]
        is None
    )


def test_empty_cache_does_not_invent_zero_measurements():
    api = N(connected=False, connection_generation=0, entities=(), state_cache={})
    assert readings_snapshot("meter", api, (), None, now=1.0) == {
        "device_id": "meter",
        "connected": False,
        "connection_generation": 0,
        "channels": [],
        "voltage_references": [],
    }


def test_slow_display_cadence_allows_collecting_samples_but_expires_a_missed_report():
    sensor = SensorInfo(
        key=3, object_id="ct1amps", name="CT1 Amps", unit_of_measurement="A"
    )
    cached = CachedState(SensorState(key=3, state=4.0), 10.0)
    api = N(
        connected=True,
        connection_generation=2,
        entities=(sensor,),
        state_cache={(SensorState, 0, 3): cached},
    )

    def amps(now):
        return readings_snapshot(
            "meter",
            api,
            (N(channel=1, name="CT1"),),
            None,
            now=now,
            update_interval_s=60,
        )["channels"][0]["amps"]

    assert not amps(69)["stale"]
    assert amps(80)["stale"]
    api.connected = False
    assert amps(11)["stale"]


def test_native_binding_resolves_runtime_watts_without_plan():
    from test_entity_binding import SensorInfo as FixtureSensor
    from test_entity_binding import synthetic_entities, topology

    from custom_components.circuitsetup_energy_meter_helper.entity_binding import (
        bind_native_meter,
    )
    from custom_components.circuitsetup_energy_meter_helper.entity_catalog import (
        EntityCatalog,
    )

    entities = synthetic_entities(0, native=True)
    entities += [
        FixtureSensor(f"ct{ct}watts", 1000 + ct, f"CT{ct} Watts", "W", 1)
        for ct in range(1, 7)
    ]
    binding = bind_native_meter(EntityCatalog(entities, 1), topology(0))
    api = N(
        connected=True,
        connection_generation=1,
        entities=entities,
        state_cache={
            (SensorState, 1, 1000 + ct): CachedState(
                SensorState(key=1000 + ct, state=ct * 10.0), 10.0
            )
            for ct in range(1, 7)
        },
    )
    result = readings_snapshot("meter", api, (), binding, now=11.0)
    assert [item["watts"]["value"] for item in result["channels"]] == [
        10.0,
        20.0,
        30.0,
        40.0,
        50.0,
        60.0,
    ]


@pytest.mark.parametrize("generated_ids", [False, True])
def test_swapped_builder_names_do_not_pair_current_and_power_from_different_cts(
    generated_ids,
):
    from test_entity_binding import SensorInfo as FixtureSensor
    from test_entity_binding import substitutions, synthetic_entities, topology

    from custom_components.circuitsetup_energy_meter_helper.entity_binding import (
        bind_meter,
    )
    from custom_components.circuitsetup_energy_meter_helper.entity_catalog import (
        EntityCatalog,
    )

    entities = synthetic_entities(0)
    if generated_ids:
        for entity in entities:
            if entity.object_id.endswith("amps"):
                entity.object_id = entity.object_id.replace("amps", "_amps")
    entities.append(FixtureSensor("ct2watts", 1002, "CT2 Watts", "W", 1))
    names = substitutions(0)
    names["ct1_name"], names["ct2_name"] = "CT2", "CT1"
    binding = bind_meter(EntityCatalog(entities, 1), topology(0), names)
    amps = binding.channels[0].current_sensor.descriptor
    api = N(
        connected=True,
        connection_generation=1,
        entities=entities,
        state_cache={
            (SensorState, 1, key): CachedState(SensorState(key=key, state=value), 10.0)
            for key, value in ((amps.key, 1.0), (1002, 200.0))
        },
    )
    snapshot = readings_snapshot(
        "meter", api, (N(channel=1, name="CT2"),), binding, now=11.0
    )
    if generated_ids:
        assert amps.object_id == "ct2_amps"
        assert snapshot["channels"][0]["amps"] is None
    else:
        assert snapshot["channels"][0]["amps"]["value"] == 1.0
    assert snapshot["channels"][0]["watts"] is None
