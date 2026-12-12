export interface LiveMeasurement {
  value: number;
  unit: string;
  stale: boolean;
  age_seconds: number;
  connection_generation: number;
  sample_id: string;
}
export interface MeterReadings {
  device_id: string;
  connected: boolean;
  connection_generation: number;
  channels: Array<{
    channel: number;
    watts: LiveMeasurement | null;
    amps: LiveMeasurement | null;
  }>;
  voltage_references: Array<{
    reference_id: string;
    label?: string;
    group_key?: string;
    phase?: "A";
    volts: LiveMeasurement | null;
  }>;
}
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
export function parseMeterReadings(value: unknown): MeterReadings {
  const fail = (): never => {
    throw new Error("Invalid live meter readings");
  };
  if (
    !object(value) ||
    typeof value.device_id !== "string" ||
    typeof value.connected !== "boolean" ||
    !Number.isInteger(value.connection_generation) ||
    Number(value.connection_generation) < 0 ||
    !Array.isArray(value.channels) ||
    !Array.isArray(value.voltage_references)
  )
    return fail();
  const measurement = (v: unknown): LiveMeasurement | null => {
    if (v === null) return null;
    if (
      !object(v) ||
      typeof v.value !== "number" ||
      !Number.isFinite(v.value) ||
      typeof v.unit !== "string" ||
      typeof v.stale !== "boolean" ||
      typeof v.age_seconds !== "number" ||
      !Number.isFinite(v.age_seconds) ||
      v.age_seconds < 0 ||
      !Number.isInteger(v.connection_generation) ||
      Number(v.connection_generation) < 0 ||
      typeof v.sample_id !== "string" ||
      !v.sample_id
    )
      return fail();
    return v as unknown as LiveMeasurement;
  };
  const channels = value.channels.map((c) => {
    if (
      !object(c) ||
      !Number.isInteger(c.channel) ||
      Number(c.channel) < 1 ||
      Number(c.channel) > 42
    )
      return fail();
    return {
      channel: Number(c.channel),
      watts: measurement(c.watts),
      amps: measurement(c.amps),
    };
  });
  if (
    new Set(channels.map((c) => c.channel)).size !== channels.length ||
    channels.some(
      (c) =>
        (c.watts && c.watts.unit !== "W") || (c.amps && c.amps.unit !== "A"),
    )
  )
    return fail();
  const voltage_references = value.voltage_references.map((v) => {
    if (
      !object(v) ||
      typeof v.reference_id !== "string" ||
      (v.label !== undefined && typeof v.label !== "string") ||
      (v.group_key !== undefined && typeof v.group_key !== "string") ||
      (v.phase !== undefined && v.phase !== "A")
    )
      return fail();
    return {
      reference_id: v.reference_id,
      ...(v.label === undefined ? {} : { label: v.label as string }),
      ...(v.group_key === undefined
        ? {}
        : { group_key: v.group_key as string }),
      ...(v.phase === undefined ? {} : { phase: v.phase as "A" }),
      volts: measurement(v.volts),
    };
  });
  if (
    new Set(voltage_references.map((v) => v.reference_id)).size !==
      voltage_references.length ||
    voltage_references.some(
      (v) => !v.reference_id || (v.volts && v.volts.unit !== "V"),
    )
  )
    return fail();
  return {
    device_id: value.device_id,
    connected: value.connected,
    connection_generation: Number(value.connection_generation),
    channels,
    voltage_references,
  };
}
