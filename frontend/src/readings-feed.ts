import type { HelperApi } from "./api";
import type { MeterReadings } from "./live-data";
import { CalibrationLiveTracker } from "./components/calibration-live-model";

/** A display-only feed. Never substitutes for an explicit stability or verification request. */
export class ReadingsFeed {
  readonly tracker = new CalibrationLiveTracker();
  snapshot: MeterReadings | null = null;
  error = "";
  private device: string | null = null;
  private scope = 0;
  private unsubscribe?: () => void;
  private timer: number | undefined;
  private generation = -1;

  constructor(private readonly update: () => void) {}

  stop(): void {
    ++this.scope;
    this.device = null;
    this.snapshot = null;
    this.error = "";
    this.generation = -1;
    window.clearTimeout(this.timer);
    this.tracker.clear();
    try { this.unsubscribe?.(); } catch { /* The HA socket may already be closed. */ }
    delete this.unsubscribe;
  }

  sync(api: HelperApi | null, device: string | null): void {
    if (device === this.device && api) return;
    this.stop();
    if (!api || !device) return;
    this.device = device;
    const current = this.scope;
    const stale = () => {
      if (this.scope !== current) return;
      this.error = "Readings interrupted. Waiting for fresh measurements.";
      this.snapshot = null;
      this.tracker.clear();
      this.update();
    };
    this.timer = window.setTimeout(stale, 8000);
    void api.subscribeMeterReadings(device, value => {
      if (this.scope !== current || value.device_id !== device || value.connection_generation < this.generation) return;
      this.generation = value.connection_generation;
      this.error = "";
      this.snapshot = value;
      if (value.connected) this.tracker.observe(value);
      else this.tracker.clear();
      // Cache snapshots arrive every second even when the meter's reporting interval is longer.
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(stale, 5000);
      this.update();
    }).then(unsubscribe => {
      if (this.scope !== current) unsubscribe();
      else this.unsubscribe = unsubscribe;
    }).catch(() => {
      if (this.scope !== current) return;
      window.clearTimeout(this.timer);
      this.error = "Readings unavailable. Go back and retry when the meter is connected.";
      this.snapshot = null;
      this.update();
    });
  }
}
