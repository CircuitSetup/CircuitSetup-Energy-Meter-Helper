"""Finite, generation-scoped display readings from the existing native cache."""

import math
from typing import Any

from .ha_labels import matches_sensor_id, proven_sensors


def readings_snapshot(
    device_id: str,
    api: Any,
    channels: tuple[Any, ...],
    binding: Any,
    *,
    now: float,
    update_interval_s: int = 5,
) -> dict[str, Any]:
    # This is a display window only. The calibration engine still requires
    # its own fresh samples and explicit stability checks.
    expiry_s = max(10, update_interval_s + 5)
    generation = api.connection_generation
    connected = api.connected
    cache = api.state_cache

    def measurement(sensor: Any) -> dict[str, Any] | None:
        if sensor is None:
            return None
        records = [
            record
            for (kind, native_device, key), record in cache.items()
            if kind.__name__ == "SensorState"
            and native_device == sensor.device_id
            and key == sensor.key
        ]
        if len(records) != 1:
            return None
        record = records[0]
        value = getattr(record.state, "state", None)
        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
            or getattr(record.state, "missing_state", False)
            or not math.isfinite(record.received_at)
        ):
            return None
        age = max(0.0, now - record.received_at)
        return {
            "value": value,
            "unit": sensor.unit,
            "stale": bool(record.stale or not connected or age >= expiry_s),
            "age_seconds": age,
            "connection_generation": generation,
            "sample_id": f"{generation}:{record.received_at!r}",
        }

    sensors = (
        proven_sensors(api.entities, generation, channels, binding)
        if generation > 0
        else {}
    )
    if binding is not None:
        for channel in binding.channels:
            if channel.current_sensor is None:
                continue
            # A name-based binding can point at another CT after a Builder
            # rename. Keep the channel visible, but suppress conflicting data.
            current = channel.current_sensor.descriptor
            metrics = sensors.setdefault(channel.channel, {})
            if matches_sensor_id(current, channel.channel, "Amps", bound=True):
                metrics["amps"] = current
    references = {}
    if binding is not None:
        for group in binding.groups:
            sensor = group.voltage_sensors[0].descriptor
            references[group.voltage_reference.role] = (group.key, measurement(sensor))
    return {
        "device_id": device_id,
        "connected": connected,
        "connection_generation": generation,
        "channels": [
            {
                "channel": channel,
                "amps": measurement(metrics.get("amps")),
                "watts": measurement(metrics.get("watts")),
            }
            for channel, metrics in sorted(sensors.items())
        ],
        "voltage_references": [
            {"reference_id": key, "group_key": group_key, "phase": "A", "volts": value}
            for key, (group_key, value) in references.items()
        ],
    }
