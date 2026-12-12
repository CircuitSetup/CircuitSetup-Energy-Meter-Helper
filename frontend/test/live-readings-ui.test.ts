import { render } from "lit";
import { expect, it } from "vitest";
import { visualCalibration } from "../src/components/calibration-visual";
import { parseMeterReadings } from "../src/live-data";
import { LiveReadings } from "../src/components/live-readings";
const m = (value: number, sample_id: string) => ({
  value,
  sample_id,
  connection_generation: 1,
  unit: "W",
  stale: false,
  age_seconds: 0,
});
it("validates the subscription boundary and rejects invalid and duplicate channels", () => {
  const s = {
    device_id: "x",
    connected: true,
    connection_generation: 1,
    channels: [{ channel: 1, watts: m(2, "a"), amps: null }],
    voltage_references: [],
  };
  expect(parseMeterReadings(s).channels).toHaveLength(1);
  expect(() =>
    parseMeterReadings({ ...s, channels: [s.channels[0], s.channels[0]] }),
  ).toThrow();
  expect(() =>
    parseMeterReadings({
      ...s,
      channels: [
        { channel: 1, watts: { ...m(2, "a"), value: NaN }, amps: null },
      ],
    }),
  ).toThrow();
});
it("distinguishes prediction from unavailable post-run verification", () => {
  const root = document.createElement("div");
  render(
    visualCalibration({
      connectionGeneration: 1,
      connected: true,
      measurements: [
        {
          label: "CT1",
          unit: "A",
          reference: 10,
          live: m(9, "a"),
          before: 8,
          predicted: 10,
          postRun: { ...m(10, "b"), stale: true },
        },
      ],
      progress: [{ label: "CT1", state: "pending verification" }],
    }),
    root,
  );
  expect(root.textContent).toContain("-1.00 A (-10.00%)");
  expect(root.textContent).toContain("Predicted from gain change");
  expect(root.textContent).toContain("Not verified by a fresh post-run sample");
});
it("never selects or names circuits automatically and resets evidence on reconnect", async () => {
  const el = new LiveReadings();
  el.ctCount = 42;
  el.writable = true;
  document.body.append(el);
  for (const id of ["a", "b", "c"]) {
    el.snapshot = {
      device_id: "x",
      connected: true,
      connection_generation: 1,
      channels: [{ channel: 1, watts: m(100, id), amps: null }],
      voltage_references: [],
    };
    await el.updateComplete;
  }
  const button = Array.from(el.shadowRoot!.querySelectorAll("button")).find(
    (x) => x.textContent?.includes("Capture"),
  )!;
  expect(button.disabled).toBe(false);
  button.click();
  await el.updateComplete;
  el.snapshot = {
    ...el.snapshot!,
    channels: [{ channel: 1, watts: m(500, "d"), amps: null }],
  };
  await el.updateComplete;
  expect(el.shadowRoot!.querySelectorAll("tbody tr")).toHaveLength(42);
  expect(el.selected).toEqual([]);
  el.snapshot = { ...el.snapshot!, connection_generation: 2 };
  await el.updateComplete;
  expect(el.stage).toBe("idle");
  expect(el.selected).toEqual([]);
  el.remove();
});
it("clears baseline and sample history on disconnect with unchanged generation", async () => {
  const el = new LiveReadings();
  document.body.append(el);
  for (const id of ["a", "b", "c"]) {
    el.snapshot = {
      device_id: "x",
      connected: true,
      connection_generation: 1,
      channels: [{ channel: 1, watts: m(100, id), amps: null }],
      voltage_references: [],
    };
    await el.updateComplete;
  }
  el.shadowRoot!.querySelector<HTMLButtonElement>("[data-capture]")!.click();
  await el.updateComplete;
  expect(el.stage).toBe("switch");
  el.snapshot = { ...el.snapshot!, connected: false };
  await el.updateComplete;
  expect(el.stage).toBe("idle");
  let retries = 0;
  el.addEventListener("retry-readings", () => retries++);
  el.shadowRoot!.querySelector<HTMLButtonElement>("[data-retry-readings]")!.click();
  expect(retries).toBe(1);
  el.snapshot = { ...el.snapshot!, connected: true };
  await el.updateComplete;
  expect(el.shadowRoot!.querySelector("[data-retry-readings]")).toBeNull();
  expect(
    el.shadowRoot!.querySelector<HTMLButtonElement>("[data-capture]")!.disabled,
  ).toBe(true);
  el.remove();
});
it("cannot reuse historical samples while the current sample is stale", async () => {
  const el = new LiveReadings();
  document.body.append(el);
  for (const id of ["a", "b", "c"]) {
    el.snapshot = {
      device_id: "x",
      connected: true,
      connection_generation: 1,
      channels: [{ channel: 1, watts: m(100, id), amps: null }],
      voltage_references: [],
    };
    await el.updateComplete;
  }
  el.snapshot = {
    ...el.snapshot!,
    channels: [
      {
        channel: 1,
        watts: { ...m(100, "c"), stale: true, age_seconds: 60 },
        amps: null,
      },
    ],
  };
  await el.updateComplete;
  expect(
    el.shadowRoot!.querySelector<HTMLButtonElement>("[data-capture]")!.disabled,
  ).toBe(true);
  el.remove();
});
it("limits naming to two CTs and places guided controls before the full overview", async () => {
  const el = new LiveReadings();
  el.ctCount = 42;
  el.writable = true;
  document.body.append(el);
  for (const id of ["a", "b", "c"]) {
    el.snapshot = {
      device_id: "x",
      connected: true,
      connection_generation: 1,
      channels: [1, 2, 3].map((channel) => ({
        channel,
        watts: m(100, id),
        amps: null,
      })),
      voltage_references: [],
    };
    await el.updateComplete;
  }
  el.shadowRoot!.querySelector<HTMLButtonElement>("[data-capture]")!.click();
  await el.updateComplete;
  el.snapshot = {
    ...el.snapshot!,
    channels: [1, 2, 3].map((channel) => ({
      channel,
      watts: m(300, "d"),
      amps: null,
    })),
  };
  await el.updateComplete;
  const checkboxes = el.shadowRoot!.querySelectorAll<HTMLInputElement>(
    "input[type=checkbox]",
  );
  checkboxes[0]!.click();
  await el.updateComplete;
  checkboxes[1]!.click();
  await el.updateComplete;
  expect(checkboxes[2]!.disabled).toBe(true);
  expect(el.selected).toHaveLength(2);
  expect(el.shadowRoot!.textContent).toContain("Two CTs selected");
  expect(
    el
      .shadowRoot!.querySelector("[data-guided]")!
      .compareDocumentPosition(el.shadowRoot!.querySelector("table")!) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    el.shadowRoot!.querySelector("[role=region]")?.getAttribute("tabindex"),
  ).toBe("0");
  el.remove();
});
