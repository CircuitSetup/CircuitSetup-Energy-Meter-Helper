import type { LiveMeasurement, MeterReadings } from "../live-data";
import type { CalibrationResult, StabilityResult } from "../types";
import type {
  CalibrationVisualContext,
  CalibrationTargetState,
} from "./calibration-visual";
import { freshMeasurement } from "./live-readings-model";
const readings = (s: MeterReadings) =>
  new Map<string, LiveMeasurement | null>([
    ...s.channels.map(
      (c) =>
        [`current:${c.channel}`, c.amps] as [string, LiveMeasurement | null],
    ),
    ...s.voltage_references.map(
      (v) =>
        [`voltage:${v.reference_id}`, v.volts] as [
          string,
          LiveMeasurement | null,
        ],
    ),
  ]);
export class CalibrationLiveTracker {
  private generation = -1;
  private device = "";
  private fences = new Map<
    string,
    {
      generation: number;
      sample: string | undefined;
      completedAt: number;
    }
  >();
  private histories = new Map<string, LiveMeasurement[]>();
  private receivedAt = new WeakMap<LiveMeasurement, number>();
  clear() {
    this.generation = -1;
    this.device = "";
    this.fences.clear();
    this.histories.clear();
  }
  observe(snapshot: MeterReadings) {
    if (
      snapshot.device_id !== this.device ||
      snapshot.connection_generation !== this.generation
    ) {
      this.clear();
      this.generation = snapshot.connection_generation;
      this.device = snapshot.device_id;
    }
    if (!snapshot.connected) return;
    for (const [key, m] of readings(snapshot)) {
      if (!freshMeasurement(m, snapshot.connection_generation)) continue;
      if (!this.receivedAt.has(m)) this.receivedAt.set(m, performance.now());
      const h = this.histories.get(key) ?? [];
      if (h.at(-1)?.sample_id !== m.sample_id)
        this.histories.set(key, [...h, m].slice(-6));
    }
  }
  /** Call after the calibration request resolves, with the latest subscription snapshot. */
  markCompleted(key: string, snapshot: MeterReadings | null) {
    if (!snapshot) return;
    this.observe(snapshot);
    this.fences.set(key, {
      generation: snapshot.connection_generation,
      sample: readings(snapshot).get(key)?.sample_id,
      completedAt: performance.now(),
    });
  }
  markVoltageCompleted(
    groupKeys: readonly string[],
    snapshot: MeterReadings | null,
  ) {
    if (!snapshot) return;
    for (const v of snapshot.voltage_references) {
      if (v.group_key && groupKeys.includes(v.group_key))
        this.markCompleted(`voltage:${v.reference_id}`, snapshot);
    }
  }
  postRun(key: string, snapshot: MeterReadings | null) {
    if (!snapshot?.connected) return undefined;
    const fence = this.fences.get(key),
      m = readings(snapshot).get(key);
    return fence &&
      fence.generation === snapshot.connection_generation &&
      freshMeasurement(m, snapshot.connection_generation) &&
      m.sample_id !== fence.sample &&
      m.age_seconds * 1000 <= (this.receivedAt.get(m) ?? performance.now()) - fence.completedAt
      ? m
      : undefined;
  }
  trend(key: string) {
    return this.histories.get(key)?.map((m) => m.value) ?? [];
  }
}
export interface CalibrationVisualInput {
  target: "current" | "voltage";
  snapshot: MeterReadings | null;
  ctCount: number;
  tracker: CalibrationLiveTracker;
  currentReferences?: ReadonlyMap<number, number>;
  voltageReferences?: ReadonlyArray<{
    reference_id: string;
    label: string;
    group_keys: string[];
  }>;
  voltageValues?: ReadonlyMap<string, number>;
  results: ReadonlyMap<string, CalibrationResult>;
  stability?: ReadonlyMap<string, StabilityResult>;
  skipped?: ReadonlySet<string>;
  unchanged?: ReadonlySet<string>;
  verified?: ReadonlySet<string>;
}
export function buildCalibrationVisual(
  input: CalibrationVisualInput,
): CalibrationVisualContext {
  const { snapshot, tracker } = input;
  const generation = snapshot?.connection_generation ?? -1;
  const live = snapshot
    ? readings(snapshot)
    : new Map<string, LiveMeasurement | null>();
  const group = (index: number) => {
    const board = Math.floor(index / 2);
    return board === 0
      ? `main_${(index % 2) + 1}`
      : `addon${board}_${(index % 2) + 1}`;
  };
  const boardLabel = (index: number) =>
    index === 0 ? "Main Board" : `Add-on ${index}`;
  const targets =
    input.target === "current"
      ? Array.from({ length: input.ctCount }, (_, i) => ({
          key: `current:${i + 1}`,
          label: `${boardLabel(Math.floor(i / 6))} · CT${i + 1}`,
          reference: input.currentReferences?.get(i + 1) ?? null,
          results: [input.results.get(`current:${i + 1}`)].filter(
            (r): r is CalibrationResult => !!r,
          ),
          channel: i + 1,
        }))
      : (input.voltageReferences ?? []).map((v) => ({
          key: `voltage:${v.reference_id}`,
          label: v.label,
          reference: input.voltageValues?.get(v.reference_id) ?? null,
          results: v.group_keys.flatMap((g) => {
            const r = input.results.get(`voltage:${g}`);
            return r ? [r] : [];
          }),
          channel: 0,
        }));
  const state = (
    key: string,
    results: CalibrationResult[],
  ): CalibrationTargetState =>
    input.skipped?.has(key)
      ? "skipped"
      : input.unchanged?.has(key)
        ? "unchanged"
        : results.some(
              (r) => r.state !== "applied_pending_restart_verification",
            )
          ? "failed"
          : results.length
            ? input.verified?.has(key) || input.target === "voltage" && results.every(r => input.verified?.has(`voltage:${r.group_key}`))
              ? "calibrated"
              : "pending verification"
            : "remaining";
  const measurements = targets.map((t) => {
    const reference = input.voltageReferences?.find(
      (v) => `voltage:${v.reference_id}` === t.key,
    );
    const source = snapshot?.voltage_references.find(
      (v) =>
        v.group_key !== undefined &&
        reference?.group_keys.includes(v.group_key) &&
        v.phase === "A",
    );
    const r =
      input.target === "voltage"
        ? t.results.find((r) => r.group_key === source?.group_key)
        : t.results[0];
    const index =
      input.target === "current"
        ? (r?.changed_channels.indexOf(t.channel) ?? -1)
        : source
          ? 0
          : -1;
    const sampleKey =
      input.target === "voltage" && source
        ? `voltage:${source.reference_id}`
        : t.key;
    return {
      label: t.label,
      unit: input.target === "current" ? "A" : "V",
      live: live.get(sampleKey) ?? null,
      reference: t.reference,
      ...(r && index >= 0
        ? { before: r.before_values[index], predicted: r.after_values[index] }
        : {}),
      ...(tracker.postRun(sampleKey, snapshot)
        ? { postRun: tracker.postRun(sampleKey, snapshot)! }
        : {}),
      trend: tracker.trend(sampleKey),
    };
  });
  const progress =
    input.target === "current"
      ? targets.map((t) => ({ label: t.label, state: state(t.key, t.results) }))
      : Array.from({ length: Math.ceil(input.ctCount / 3) }, (_, i) => {
          const key = group(i),
            r = input.results.get(`voltage:${key}`);
          const reference = input.voltageReferences?.find((v) =>
            v.group_keys.includes(key),
          );
          return {
            label: `${boardLabel(Math.floor(i / 2))} · voltage group ${(i % 2) + 1}${reference ? ` · ${reference.label}` : ""}`,
            state: state(
              `voltage:${reference?.reference_id ?? key}`,
              r ? [r] : [],
            ),
          };
        });
  return {
    connectionGeneration: generation,
    connected: snapshot?.connected ?? false,
    measurements,
    progress,
  };
}
