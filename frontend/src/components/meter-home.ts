import { css, html, nothing } from "lit";
import type { MeterOverview } from "../api";
import type { ConfigurationMode } from "../workflow-model";

export type HomeAction = "edit-circuits" | "configure-meter" | "calibrate" | "totals" | "live" | "choose" | "retry";

interface HomeData {
  overview: MeterOverview;
  mode: ConfigurationMode;
  channels: number | undefined;
  authority: "saved_flash" | "configuration" | undefined;
  meterEdits: number;
  nameEdits: number;
  busy: boolean;
  blocked: boolean;
  stale: boolean;
  devices: number;
}

export function meterHome(data: HomeData, open: (action: HomeAction) => void) {
  const { overview, mode, busy, blocked, authority } = data;
  const date = overview.last_verified_calibration_at;
  const legacy = mode === "legacy_editable";
  const editable = mode === "helper_managed";
  const action = (id: HomeAction, title: string, description: string, primary = false) =>
    html`<button class=${primary ? "primary" : "secondary"} data-action=${id}
      ?disabled=${busy || data.stale && id !== "live" && id !== "retry"} @click=${() => open(id)}><strong>${title}</strong><span>${description}</span></button>`;

  return html`<section aria-labelledby="step-heading">
    <div class="meter-facts">
      <div class="meter-connection">
        <strong class=${overview.connected ? "connected" : ""}>${overview.connected ? "Connected" : "Offline"}</strong>
        ${data.channels ? html`<span>${data.channels} CTs · ${data.channels / 6} ${data.channels === 6 ? "board" : "boards"}</span>` : nothing}
      </div>
      <dl>
        <div><dt>Firmware</dt><dd>${overview.firmware_version ?? "Unknown"}</dd></div>
        <div><dt>Configuration</dt><dd>${overview.configuration_filename ?? "No linked file"}
          ${!blocked ? html`<div>${editable ? "Managed by Helper" : legacy ? "Existing configuration" : "Runtime access only"}</div>` : nothing}</dd></div>
        <div><dt>Last verified calibration</dt><dd>
          ${date ? html`<time datetime=${date}>${new Date(date).toLocaleString()}</time>` : authority ? "Date unknown" : "No verified date"}
          ${authority ? html`<div>${authority === "configuration" ? "Saved in configuration" : "Saved in meter flash"}</div>` : nothing}
        </dd></div>
      </dl>
    </div>
    ${data.meterEdits || data.nameEdits ? html`<p class="info-band" role="status">
      Unsaved in this tab · ${data.meterEdits} meter changes · ${data.nameEdits} Home Assistant name changes</p>` : nothing}
    ${blocked ? html`<p class="warning-band">Showing last known details. Reconnect the meter and retry to check for unfinished work.</p>` :
      html`<h2>Meter tasks</h2>
        ${legacy ? html`<p>Review the existing configuration before choosing to manage circuits or totals with Helper.</p>` : nothing}
        ${mode === "runtime_only" ? html`<p>View readings or calibrate the meter. Editing circuits and totals requires a linked configuration.</p>` : nothing}`}
    <div class="meter-tasks">
      ${blocked ? action("retry", "Retry connection", "Check this meter again", true) : html`
        ${editable ? action("edit-circuits", "Edit circuits", "Names, CT models and circuit roles", true) : nothing}
        ${action("live", "Live readings", "View power and current or identify a circuit", !editable)}
        ${action("calibrate", "Calibrate", "Use the saved meter settings")}
        ${editable ? action("totals", "Manage totals", "Review sources and formulas") : nothing}
        ${editable || legacy ? action("configure-meter", legacy ? "Review existing configuration" : "Configure meter",
          legacy ? "Choose calibration only or manage with Helper" : "Electrical profile, reporting and measurements") : nothing}
      `}
    </div>
    <button class="secondary" data-action="choose" ?disabled=${busy} @click=${() => open("choose")}>
      ${data.devices > 1 ? "Choose another meter" : "Set up another meter"}</button>
  </section>`;
}

export const meterStyles = css`
  .meter-home { max-width: 960px; margin: auto; overflow-wrap: anywhere; }
  .meter-home h1 { margin: 8px 0 18px; }
  .meter-home h2 { margin: 24px 0 10px; }
  .meter-facts { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 16px 20px; }
  .meter-connection { display: flex; flex-wrap: wrap; gap: 12px; align-items: baseline; }
  .meter-connection .connected { color: var(--success); }
  .meter-connection strong::before { content: "●"; margin-right: 6px; }
  .meter-facts dl, .meter-tasks { display: grid; gap: 12px; margin: 14px 0 0; }
  .meter-facts dl { grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); border-top: 1px solid var(--border); padding-top: 12px; }
  .meter-facts dt { color: var(--muted); }
  .meter-facts dd { margin: 0; font-weight: 500; }
  .meter-tasks { grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); margin: 0 0 22px; }
  .meter-tasks button { text-align: start; display: grid; gap: 2px; padding: 14px 18px; }
  .meter-tasks strong { font-size: 1.1rem; }
  .meter-tasks span { font-weight: normal; }
  .change-list { list-style: none; padding: 0; }
  .change-list li { padding: 10px 0; border-bottom: 1px solid var(--border); overflow-wrap: anywhere; }
  .label-review .action-footer { gap: 8px; }
  .label-review .action-footer button { min-width: 0; white-space: normal; }
  @media(max-width: 530px) {
    .meter-facts dl { gap: 8px; }
    .meter-facts dl > div { display: grid; grid-template-columns: 42% 1fr; gap: 6px; }
    .meter-tasks button { padding: 10px 14px; }
    .meter-tasks { gap: 8px; }
  }
`;
