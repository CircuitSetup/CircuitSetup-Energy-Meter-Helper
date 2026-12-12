import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MeterReadings } from "../src/live-data";
import { ReadingsFeed } from "../src/readings-feed";

const snapshot = (connected: boolean, generation = 1): MeterReadings => ({
  device_id: "meter", connected, connection_generation: generation,
  channels: [], voltage_references: [],
});

function setup(live = true) {
  const callbacks: Array<(value: MeterReadings) => void> = [];
  const unsubscribe = vi.fn();
  const api = {
    subscribeMeterReadings: vi.fn(async (_device: string, receive: (value: MeterReadings) => void) => {
      callbacks.push(receive);
      return unsubscribe;
    }),
  };
  const feed = new ReadingsFeed(vi.fn());
  feed.sync(api, "meter", live);
  return { api, callbacks, unsubscribe, feed };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

it("reconnects despite repeated offline events and ignores the previous subscription", async () => {
  const { callbacks, unsubscribe, feed } = setup();
  callbacks[0]!(snapshot(true));
  for (let i = 0; i < 2; i++) {
    callbacks[0]!(snapshot(false));
    await vi.advanceTimersByTimeAsync(1000);
  }
  expect(callbacks).toHaveLength(2);
  expect(unsubscribe).toHaveBeenCalledOnce();
  callbacks[1]!(snapshot(true, 2));
  callbacks[0]!(snapshot(false, 3));
  expect(feed.snapshot).toEqual(snapshot(true, 2));
  callbacks[1]!(snapshot(false, 2));
  callbacks[1]!(snapshot(true, 3));
  await vi.advanceTimersByTimeAsync(3000);
  expect(callbacks).toHaveLength(2);
  feed.stop();
});

it("backs off after failed reconnects and stops automatic retries after three attempts", async () => {
  const { callbacks, api, feed } = setup();
  api.subscribeMeterReadings.mockRejectedValue(new Error("unavailable"));
  callbacks[0]!(snapshot(false));
  await vi.advanceTimersByTimeAsync(6000);
  expect(api.subscribeMeterReadings).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(60000);
  expect(api.subscribeMeterReadings).toHaveBeenCalledTimes(4);
  expect(feed.error).toBeTruthy();
  feed.stop();
});

it("recovers a silent stream but cancels retries on navigation or calibration", async () => {
  const { callbacks, feed, api } = setup();
  callbacks[0]!(snapshot(true));
  await vi.advanceTimersByTimeAsync(7000);
  expect(callbacks).toHaveLength(2);
  callbacks[1]!(snapshot(false));
  feed.sync(api, "meter", false);
  expect(callbacks).toHaveLength(3);
  callbacks[2]!(snapshot(false));
  await vi.advanceTimersByTimeAsync(60000);
  expect(callbacks).toHaveLength(3);
  feed.stop();
  const other = setup();
  other.callbacks[0]!(snapshot(false));
  other.feed.stop();
  await vi.advanceTimersByTimeAsync(60000);
  expect(other.callbacks).toHaveLength(1);
});
