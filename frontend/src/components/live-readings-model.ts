import type { LiveMeasurement } from "../live-data";
export function freshMeasurement(
  m: LiveMeasurement | null | undefined,
  generation: number,
): m is LiveMeasurement {
  return (
    !!m &&
    !m.stale &&
    m.connection_generation === generation &&
    Number.isFinite(m.value)
  );
}
export function stableBaseline(
  samples: LiveMeasurement[],
  generation: number,
): number | null {
  const unique = [
    ...new Map(
      samples
        .filter((m) => freshMeasurement(m, generation))
        .map((m) => [m.sample_id, m]),
    ).values(),
  ].slice(-3);
  if (unique.length < 3) return null;
  const values = unique.map((m) => m.value),
    mean = values.reduce((a, b) => a + b, 0) / 3;
  return Math.max(...values) - Math.min(...values) <=
    Math.max(5, Math.abs(mean) * 0.05)
    ? mean
    : null;
}
export function rankChanges(
  baseline: Map<
    number,
    {
      value: number;
      sample_id: string;
    }
  >,
  channels: Array<{
    channel: number;
    watts: LiveMeasurement | null;
  }>,
  generation: number,
) {
  return channels
    .flatMap((c) => {
      const b = baseline.get(c.channel);
      return b &&
        freshMeasurement(c.watts, generation) &&
        c.watts.sample_id !== b.sample_id
        ? [{ channel: c.channel, delta: c.watts.value - b.value }]
        : [];
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}
