import { expect, it } from "vitest";
import {
  CalibrationLiveTracker,
  buildCalibrationVisual,
} from "../src/components/calibration-live-model";
import type { MeterReadings } from "../src/live-data";
import type { CalibrationResult } from "../src/types";
const snapshot = (id: string, generation = 1): MeterReadings => ({
  device_id: "d",
  connected: true,
  connection_generation: generation,
  channels: [
    {
      channel: 2,
      watts: null,
      amps: {
        value: 2,
        unit: "A",
        stale: false,
        age_seconds: 0,
        connection_generation: generation,
        sample_id: id,
      },
    },
  ],
  voltage_references: [],
});
const result: CalibrationResult = {
  state: "applied_pending_restart_verification",
  group_key: "main_1",
  phase: "B",
  changed_channels: [2],
  iteration: 1,
  before_values: [1],
  after_values: [2],
  error_percent_values: [0],
  retry_allowed: false,
  gain_evidence: null,
  restore_evidence: null,
};
it("gates post-run display on new samples after completion in the same connection", () => {
  const tracker = new CalibrationLiveTracker();
  tracker.observe(snapshot("a"));
  tracker.markCompleted("current:2", snapshot("a"));
  const args = {
    target: "current" as const,
    snapshot: snapshot("a"),
    ctCount: 6,
    currentReferences: new Map([[2, 2]]),
    results: new Map([["current:2", result]]),
    tracker,
  };
  expect(
    buildCalibrationVisual(args).measurements?.find((m) =>
      m.label.includes("CT2"),
    )?.postRun,
  ).toBeUndefined();
  tracker.observe(snapshot("b"));
  expect(
    buildCalibrationVisual({
      ...args,
      snapshot: snapshot("b"),
    }).measurements?.find((m) => m.label.includes("CT2"))?.postRun?.value,
  ).toBe(2);
  tracker.observe(snapshot("c", 2));
  expect(
    buildCalibrationVisual({
      ...args,
      snapshot: snapshot("c", 2),
    }).measurements?.find((m) => m.label.includes("CT2"))?.postRun,
  ).toBeUndefined();
});
it("maps arbitrary voltage references to their explicit group results", () => {
  const context = buildCalibrationVisual({
    target: "voltage",
    snapshot: null,
    ctCount: 12,
    voltageReferences: [
      { reference_id: "custom", label: "Garage", group_keys: ["addon1_2"] },
    ],
    voltageValues: new Map([["custom", 240]]),
    results: new Map([["voltage:addon1_2", result]]),
    tracker: new CalibrationLiveTracker(),
  });
  expect(context.measurements?.[0]?.label).toBe("Garage");
  expect(context.measurements?.[0]?.reference).toBe(240);
  expect(
    context.progress?.find((p) =>
      p.label.includes("Add-on 1 · voltage group 2"),
    )?.state,
  ).toBe("pending verification");
});
it("uses explicit group and phase metadata when voltage UI ids differ from sensor roles", () => {
  const s: MeterReadings = {
    ...snapshot("a"),
    voltage_references: [
      {
        reference_id: "main_1.voltage_reference",
        group_key: "main_1",
        phase: "A",
        volts: { ...snapshot("a").channels[0]!.amps!, unit: "V", value: 239 },
      },
    ],
  };
  const voltage = {
    ...result,
    phase: null,
    group_key: "main_1",
    before_values: [230, 231, 232],
    after_values: [240, 241, 242],
  };
  const context = buildCalibrationVisual({
    target: "voltage",
    snapshot: s,
    ctCount: 6,
    voltageReferences: [
      { reference_id: "custom", label: "Supply", group_keys: ["main_1"] },
    ],
    voltageValues: new Map([["custom", 240]]),
    results: new Map([["voltage:main_1", voltage]]),
    tracker: new CalibrationLiveTracker(),
  });
  expect(context.measurements?.[0]?.live?.value).toBe(239);
  expect(context.measurements?.[0]?.before).toBe(230);
  expect(context.measurements?.[0]?.predicted).toBe(240);
});

it("rejects a newly delivered reading sampled before calibration finished",()=>{
  const tracker = new CalibrationLiveTracker();
  tracker.markCompleted("current:2",snapshot("pre-run"));
  const delayed=snapshot("in-flight");
  delayed.channels[0]!.amps!.age_seconds = 6;
  tracker.observe(delayed);
  expect(tracker.postRun("current:2",delayed)).toBeUndefined();
});
