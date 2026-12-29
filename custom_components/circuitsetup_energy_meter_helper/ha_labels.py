"""Conservative grouping of public native CT sensors for registry display names."""

import re
import unicodedata
from collections.abc import Iterable, Mapping
from typing import Any

from aioesphomeapi.model import build_device_unique_id

from .config_document import ESPHomeConfigDocument
from .ct_inventory import _esphome_object_id
from .entity_binding import MeterBinding
from .entity_catalog import EntityCatalog, EntityDescriptor
from .meter_inventory import _plain_sensor_scalar, _root_sensor_items

# Only these official, individual CT measurements are eligible. Shared voltage,
# totals, diagnostic controls and energy with unproven integration links are excluded.
METRICS = (
    ("amps", "Amps", "A"),
    ("watts", "Watts", "W"),
    ("apparent_power", "VA", "VA"),
    ("reactive_power", "VAR", "var"),
    ("power_factor", "Power Factor", ""),
    ("phase_angle", "Phase Angle", "\u00b0"),
    ("peak_current", "Peak A", "A"),
)


def matches_sensor_id(
    sensor: EntityDescriptor, channel: int, suffix: str, bound: bool
) -> bool:
    """Reject a different native CT even if its name matches the Builder file."""
    object_id = sensor.object_id.casefold()
    metric = _esphome_object_id(suffix)
    if object_id in {f"ct{channel}{metric}", f"ct{channel}_{metric}"}:
        return True
    if suffix == "Power Factor" and object_id == f"ct{channel}pf":
        return True
    # Some meters generate the object ID from the configured name. Never
    # let that fallback override a native channel number or a missing binding.
    prefix = re.match(r"ct([0-9]+)", object_id)
    return (
        bound
        and (prefix is None or prefix[1] == str(channel))
        and object_id == _esphome_object_id(sensor.name)
    )


def proven_sensors(
    entities: Iterable[Any],
    generation: int,
    channels: Iterable[Any],
    binding: MeterBinding | None = None,
) -> dict[int, dict[str, EntityDescriptor]]:
    """Require exact configured native names, units and one-to-one object identity."""
    catalog = EntityCatalog(entities, generation)
    anchors = (
        {
            item.channel: item.current_sensor.descriptor
            for item in binding.channels
            if item.current_sensor is not None
        }
        if binding
        else {}
    )
    # bind_native_meter has already checked the exact default CT names.
    names = (
        [(number, f"CT{number}") for number in anchors]
        if binding and binding.native
        else [(item.channel, item.name) for item in channels]
    )
    result: dict[int, dict[str, EntityDescriptor]] = {}
    for number, name in names:
        metrics = {}
        for metric, suffix, unit in METRICS:
            candidates = catalog.by_name_unit("sensor", f"{name} {suffix}", unit)
            if (
                len(candidates) == 1
                and len(catalog.by_object_id("sensor", candidates[0].object_id)) == 1
                and matches_sensor_id(candidates[0], number, suffix, number in anchors)
            ):
                metrics[metric] = candidates[0]
        # An installed CT current sensor anchors all related measurement ownership.
        if "amps" in metrics and (
            number not in anchors or metrics["amps"] == anchors[number]
        ):
            anchor = metrics["amps"]
            result[number] = {
                metric: sensor
                for metric, sensor in metrics.items()
                if sensor.device_id == anchor.device_id
            }
    keys = [
        sensor.raw_key for metrics in result.values() for sensor in metrics.values()
    ]
    return {
        channel: metrics
        for channel, metrics in result.items()
        if all(keys.count(sensor.raw_key) == 1 for sensor in metrics.values())
    }


def label_preview(
    entities: Iterable[Any],
    generation: int,
    channels: Iterable[Any],
    registry: Any,
    device_id: str,
    mac: str,
    changes: tuple[Mapping[str, Any], ...],
    replace_custom_names: bool,
    document: ESPHomeConfigDocument | None = None,
    binding: MeterBinding | None = None,
) -> dict[str, Any]:
    """Return only targets corroborated by native metadata and ESPHome registry IDs."""
    channels = tuple(channels)
    owned = {item.channel for item in channels}
    requested = {}
    for change in changes:
        channel, name = change.get("channel"), change.get("name")
        if (
            type(channel) is not int
            or channel not in owned
            or channel in requested
            or not isinstance(name, str)
            or not name.strip()
            or len(name.strip()) > 64
            or any(unicodedata.category(char).startswith("C") for char in name)
        ):
            raise ValueError("label changes are malformed")
        requested[channel] = name.strip()
    sensors = proven_sensors(entities, generation, channels, binding)
    energy_suffixes = {}
    if document is not None:
        catalog = EntityCatalog(entities, generation)
        roots = _root_sensor_items(document)
        for channel, metrics in sensors.items():
            power = metrics.get("watts")
            if power is None:
                continue
            linked = [
                item
                for item in roots
                if _plain_sensor_scalar(item.get("platform", ""))
                == "total_daily_energy"
                and _plain_sensor_scalar(item.get("power_id", ""))
                == f"ct{channel}Watts"
            ]
            if len(linked) != 1:
                continue
            item = linked[0]
            name = item.get("name", "").strip()
            if len(name) >= 2 and name[0] == name[-1] and name[0] in {chr(34), chr(39)}:
                name = name[1:-1]
            if any(char in name for char in "!#\\\"'\n\r"):
                continue
            for key, scalar in document.substitutions.items():
                name = name.replace("${" + key + "}", scalar.value)
            base = next(ct.name for ct in channels if ct.channel == channel)
            if not name.startswith(base + " ") or any(char in name for char in "$!{}"):
                continue
            matches = catalog.by_name(name)
            matches = tuple(
                sensor
                for sensor in matches
                if sensor.kind == "sensor"
                and sensor.unit in {"kWh", "Wh"}
                and sensor.object_id == _esphome_object_id(name)
            )
            if (
                len(matches) != 1
                or len(catalog.by_object_id("sensor", matches[0].object_id)) != 1
                or matches[0].device_id != power.device_id
            ):
                continue
            metrics["energy"] = matches[0]
            energy_suffixes[channel] = name[len(base) + 1 :]
    targets, skipped, channel_names = [], [], []
    for channel in channels:
        metrics = sensors.get(channel.channel, {})
        current = metrics.get("amps")
        current_entry = None
        if current is not None:
            entity_id = registry.async_get_entity_id(
                "sensor", "esphome", build_device_unique_id(mac, current.info)
            )
            current_entry = registry.async_get(entity_id) if entity_id else None
        label = None
        if (
            current_entry is not None
            and getattr(current_entry, "config_entry_id", None) == device_id
        ):
            label = current_entry.name
            if label and label.endswith(" Amps"):
                label = label[:-5]
        channel_names.append({"channel": channel.channel, "name": label})
    for channel, name in requested.items():
        metrics = sensors.get(channel, {})
        anchor = metrics.get("amps")
        anchor_id = (
            registry.async_get_entity_id(
                "sensor", "esphome", build_device_unique_id(mac, anchor.info)
            )
            if anchor
            else None
        )
        anchor_entry = registry.async_get(anchor_id) if anchor_id else None
        if (
            anchor_entry is None
            or getattr(anchor_entry, "config_entry_id", None) != device_id
        ):
            metrics = {}
        if not metrics:
            skipped.append(
                {"channel": channel, "metric": "amps", "reason": "unproven_identity"}
            )
        for metric, sensor in metrics.items():
            unique_id = build_device_unique_id(mac, sensor.info)
            entity_id = registry.async_get_entity_id("sensor", "esphome", unique_id)
            entry = registry.async_get(entity_id) if entity_id else None
            if (
                entry is None
                or getattr(entry, "config_entry_id", None) != device_id
                or getattr(entry, "unique_id", None) != unique_id
                or getattr(entry, "platform", None) != "esphome"
            ):
                skipped.append(
                    {
                        "channel": channel,
                        "metric": metric,
                        "reason": "unproven_identity",
                    }
                )
                continue
            suffix = (
                energy_suffixes[channel]
                if metric == "energy"
                else next(suffix for kind, suffix, _unit in METRICS if kind == metric)
            )
            new_name = f"{name} {suffix}"
            previous = entry.name
            if previous == new_name:
                skipped.append(
                    {"channel": channel, "metric": metric, "reason": "unchanged"}
                )
                continue
            if (
                previous is not None
                and previous != new_name
                and not replace_custom_names
            ):
                skipped.append(
                    {
                        "channel": channel,
                        "metric": metric,
                        "reason": "custom_name_preserved",
                    }
                )
                continue
            targets.append(
                {
                    "channel": channel,
                    "entity_id": entity_id,
                    "metric": metric,
                    "old_name": previous or sensor.name,
                    "new_name": new_name,
                    "custom_name": previous is not None,
                }
            )
    names = [item["new_name"] for item in targets]
    if len(set(names)) != len(names) or any(
        getattr(entry, "config_entry_id", None) == device_id
        and entry.entity_id != target["entity_id"]
        and (getattr(entry, "name", None) or getattr(entry, "original_name", None))
        == target["new_name"]
        for target in targets
        for entry in registry.entities.values()
    ):
        raise ValueError("label conflicts with another meter entity")
    return {"changes": targets, "skipped": skipped, "channel_names": channel_names}
