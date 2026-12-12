import { describe, it, expect } from "vitest";
import {
  freshMeasurement,
  stableBaseline,
  rankChanges,
} from "../src/components/live-readings-model";
const m = (value: number, sample_id: string, connection_generation = 1) => ({
  value,
  sample_id,
  connection_generation,
  unit: "W",
  stale: false,
  age_seconds: 0,
});
describe("live identification evidence", () => {
  it("rejects stale and previous connection readings", () => {
    expect(freshMeasurement({ ...m(1, "a"), stale: true }, 1)).toBe(false);
    expect(freshMeasurement(m(1, "a", 0), 1)).toBe(false);
  });
  it("needs three distinct stable samples", () => {
    expect(stableBaseline([m(10, "a"), m(10, "a"), m(10, "a")], 1)).toBeNull();
    expect(stableBaseline([m(10, "a"), m(11, "b"), m(10, "c")], 1)).toBeCloseTo(
      10.333,
    );
    expect(stableBaseline([m(10, "a"), m(100, "b"), m(10, "c")], 1)).toBeNull();
  });
  it("ranks absolute changes from fresh new samples", () => {
    const b = new Map([
      [1, { value: 100, sample_id: "a" }],
      [2, { value: 100, sample_id: "b" }],
    ]);
    expect(
      rankChanges(
        b,
        [
          { channel: 1, watts: m(20, "c") },
          { channel: 2, watts: m(120, "d") },
        ],
        1,
      ).map((x) => x.channel),
    ).toEqual([1, 2]);
    expect(rankChanges(b, [{ channel: 1, watts: m(200, "a") }], 1)).toEqual([]);
  });
});
