import { html, nothing } from "lit";
import type { LiveMeasurement } from "../live-data";
export type CalibrationTargetState =
  | "remaining"
  | "skipped"
  | "unchanged"
  | "calibrated"
  | "pending verification"
  | "failed";
export interface CalibrationVisualContext {
  connectionGeneration: number;
  connected: boolean;
  measurements?: Array<{
    label: string;
    unit: string;
    live: LiveMeasurement | null;
    reference: number | null;
    before?: number;
    predicted?: number;
    postRun?: LiveMeasurement | null;
    trend?: number[];
  }>;
  progress?: Array<{
    label: string;
    state: CalibrationTargetState;
  }>;
}
export function visualCalibration(context?: CalibrationVisualContext) {
  if (!context) return nothing;
  const number = (v: number | undefined | null, u: string) =>
    v === undefined || v === null || !Number.isFinite(v)
      ? "Unavailable"
      : `${v.toFixed(2)} ${u}`;
  const fresh = (m: LiveMeasurement | null | undefined) =>
    !!m &&
    context.connected &&
    !m.stale &&
    m.connection_generation === context.connectionGeneration;
  return html`<section
    class="measurement-evidence"
    aria-label="Live calibration comparison"
  >
    ${context.measurements?.length ? html`<h3>Live measurement comparison</h3>` : nothing}
    ${context.measurements?.length && !context.connected
      ? html`<p role="status">
          Meter offline. Fresh measurements unavailable.
        </p>`
      : nothing}${context.measurements?.map((m) => {
      const available = fresh(m.live),
        delta =
          available && m.reference !== null
            ? m.live!.value - m.reference
            : null;
      return html`<article>
        <h4>${m.label}</h4>
        <dl>
          <div>
            <dt>Live measured</dt>
            <dd>
              ${available
                ? number(m.live!.value, m.unit)
                : "Unavailable / stale"}
            </dd>
          </div>
          <div>
            <dt>Trusted reference</dt>
            <dd>${number(m.reference, m.unit)}</dd>
          </div>
          <div>
            <dt>Difference</dt>
            <dd>
              ${delta === null
                ? "Unavailable"
                : `${number(delta, m.unit)}${m.reference ? ` (${((delta / m.reference) * 100).toFixed(2)}%)` : ""}`}
            </dd>
          </div>
          <div>
            <dt>Stability trend · oldest to newest</dt>
            <dd>
              ${m.trend?.length
                ? m.trend.map((v) => number(v, m.unit)).join(" → ")
                : "Waiting for fresh samples"}
            </dd>
          </div>
          <div>
            <dt>Before calibration</dt>
            <dd>${number(m.before, m.unit)}</dd>
          </div>
          <div>
            <dt>Predicted from gain change</dt>
            <dd>${number(m.predicted, m.unit)}</dd>
          </div>
          <div>
            <dt>Measured after run</dt>
            <dd>
              ${fresh(m.postRun)
                ? number(m.postRun!.value, m.unit)
                : "Not verified by a fresh post-run sample"}
            </dd>
          </div>
        </dl>
      </article>`;
    })}${context.progress?.length
      ? html`<details><summary>Calibration across boards ·
            ${context.progress.filter((p) => p.state === "remaining").length}
            remaining ·
            ${context.progress.filter((p) => p.state === "pending verification")
              .length}
            pending verification
          </summary>
          <ul>
            ${context.progress.map(
              (p) => html`<li>${p.label}: ${p.state}</li>`,
            )}
          </ul></details>`
      : nothing}
  </section>`;
}
