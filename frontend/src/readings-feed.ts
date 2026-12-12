import type { HelperApi } from "./api";
import type { MeterReadings } from "./live-data";
import { CalibrationLiveTracker } from "./components/calibration-live-model";

type ReadingsApi = Pick<HelperApi, "subscribeMeterReadings">;
const retryDelays = [2000, 5000, 15000] as const;

/** A display-only feed. Never substitutes for an explicit stability or verification request. */
export class ReadingsFeed {
  readonly tracker = new CalibrationLiveTracker();
  snapshot: MeterReadings | null = null;
  error = "";
  private device: string | null = null;
  private scope = 0;
  private unsubscribe?: () => void;
  private timer: number | undefined;
  private retryTimer: number | undefined;
  private autoRetry = false;
  private generation = -1;

  constructor(private readonly update: () => void) {}

  stop(): void {
    ++this.scope;
    this.device = null;
    this.snapshot = null;
    this.error = "";
    this.generation = -1;
    window.clearTimeout(this.timer);
    window.clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    this.tracker.clear();
    try { this.unsubscribe?.(); } catch { /* The HA socket may already be closed. */ }
    delete this.unsubscribe;
  }

  sync(api: ReadingsApi | null, device: string | null, autoRetry: boolean): void {
    if (device === this.device && api && autoRetry === this.autoRetry) return;
    if (!api || !device) return this.stop();
    this.start(api, device, autoRetry, 0);
  }

  private start(api: ReadingsApi, device: string, autoRetry: boolean, attempt: number): void {
    this.stop();
    this.autoRetry = autoRetry;
    this.device = device;
    const current = this.scope;
    // Only a new subscription requests a native connection. Offline snapshots
    // arrive every second, so they must not postpone a pending retry.
    const retry = () => {
      const delay = retryDelays[attempt];
      if (!autoRetry || delay === undefined || this.retryTimer !== undefined) return;
      this.retryTimer = window.setTimeout(() => {
        if (this.scope !== current) return;
        this.start(api, device, true, attempt + 1);
        this.update();
      }, delay);
    };
    const stale = () => {
      if (this.scope !== current) return;
      this.error = "Readings interrupted.";
      this.snapshot = null;
      this.tracker.clear();
      retry();
      this.update();
    };
    this.timer = window.setTimeout(stale, 8000);
    void api.subscribeMeterReadings(device, value => {
      if (this.scope !== current || value.device_id !== device || value.connection_generation < this.generation) return;
      this.generation = value.connection_generation;
      this.error = "";
      this.snapshot = value;
      if (value.connected) {
        window.clearTimeout(this.retryTimer);
        this.retryTimer = undefined;
        attempt = 0;
        this.tracker.observe(value);
      } else {
        this.tracker.clear();
        retry();
      }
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
      this.error = "Readings unavailable.";
      this.snapshot = null;
      this.tracker.clear();
      retry();
      this.update();
    });
  }
}
