import { LitElement, html, css, type PropertyValues } from "lit";
import type { CtInventory } from "../types";
import type { MeterReadings, LiveMeasurement } from "../live-data";
import {
  freshMeasurement,
  stableBaseline,
  rankChanges,
} from "./live-readings-model";
export class LiveReadings extends LitElement {
  static properties = {
    snapshot: { attribute: false },
    inventory: { attribute: false },
    ctCount: { type: Number },
    writable: { type: Boolean },
    error: { type: String },
    sort: { state: true },
    stage: { state: true },
    selected: { state: true },
    name: { state: true },
  };
  static styles = css`
    :host {
      min-width: 0;
      max-width: 100%;
      overflow-wrap: anywhere;
    }
    * {
      box-sizing: border-box;
    }
    .overview {
      overflow: auto;
      max-height: 32rem;
      border: 1px solid #aaa;
    }
    .overview:focus-visible {
      outline: 3px solid #1976d2;
    }
    thead {
      position: sticky;
      top: 0;
      background: var(--card-background-color, #fff);
    }
    [data-guided] {
      padding: 1rem;
      border: 1px solid #888;
      border-radius: 0.5rem;
      margin: 1rem 0;
    }
    .cards {
      max-height: 18rem;
      overflow: auto;
    }
    .cards label {
      flex: 1 1 12rem;
      min-width: 0;
    }
    button,
    input,
    select {
      max-width: 100%;
    }
    button {
      min-height: 44px;
      white-space: normal;
    }
    input[type="checkbox"] {
      width: 24px;
      height: 24px;
      vertical-align: middle;
    }
    th,
    td {
      min-width: 7rem;
    }
    @media (max-width: 400px) {
      [data-guided] {
        padding: 0.5rem;
      }
      button {
        width: 100%;
        margin: 0.3rem 0;
      }
      .cards {
        max-height: 14rem;
      }
    }
    :host {
      display: block;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    td,
    th {
      text-align: left;
      padding: 0.55rem;
      border-bottom: 1px solid #aaa;
    }
    button,
    input,
    select {
      font: inherit;
      padding: 0.55rem;
      margin: 0.3rem;
    }
    button {
      cursor: pointer;
    }
    .warning {
      padding: 1rem;
      border: 2px solid #b97700;
    }
    .cards {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
    }
    caption {
      text-align: left;
    }
    label {
      display: inline-block;
    }
    @media (max-width: 400px) {
      button { margin: 0.3rem 0; }
    }
  `;
  snapshot: MeterReadings | null = null;
  inventory: CtInventory | null = null;
  ctCount = 6;
  writable = false;
  error = "";
  sort = "ct";
  stage = "idle";
  selected: number[] = [];
  name = "";
  private history = new Map<number, LiveMeasurement[]>();
  private baseline = new Map<
    number,
    {
      value: number;
      sample_id: string;
    }
  >();
  private generation = -1;
  private device = "";
  protected willUpdate(changed: PropertyValues) {
    if (!changed.has("snapshot")) return;
    const s = this.snapshot;
    if (!s?.connected) {
      this.history.clear();
      this.baseline.clear();
      this.stage = "idle";
      this.selected = [];
      return;
    }
    if (
      s.device_id !== this.device ||
      s.connection_generation !== this.generation
    ) {
      this.generation = s.connection_generation;
      this.device = s.device_id;
      this.history.clear();
      this.baseline.clear();
      this.stage = "idle";
      this.selected = [];
    }
    for (const c of s.channels) {
      if (freshMeasurement(c.watts, s.connection_generation)) {
        const h = this.history.get(c.channel) ?? [];
        if (h.at(-1)?.sample_id !== c.watts.sample_id)
          this.history.set(c.channel, [...h, c.watts].slice(-3));
      } else {
        this.history.delete(c.channel);
      }
    }
  }
  private capture() {
    const s = this.snapshot;
    if (!s?.connected) return;
    this.baseline.clear();
    for (const c of s.channels) {
      const value = stableBaseline(
        this.history.get(c.channel) ?? [],
        s.connection_generation,
      );
      if (value !== null && freshMeasurement(c.watts, s.connection_generation))
        this.baseline.set(c.channel, { value, sample_id: c.watts.sample_id });
    }
    this.stage = this.baseline.size ? "switch" : "idle";
    this.selected = [];
  }
  private reading(m: LiveMeasurement | null | undefined, unit: string) {
    return this.snapshot?.connected && freshMeasurement(m, this.generation)
      ? `${m.value.toFixed(2)} ${unit}`
      : "Unavailable / stale";
  }
  render() {
    const s = this.snapshot;
    const changes = s?.connected
      ? rankChanges(this.baseline, s.channels, s.connection_generation)
      : [];
    const rows = Array.from(
      { length: Math.min(42, Math.max(6, this.ctCount)) },
      (_, i) => {
        const channel = i + 1,
          c = s?.channels.find((c) => c.channel === channel);
        return {
          channel,
          c,
          delta: changes.find((x) => x.channel === channel)?.delta,
        };
      },
    );
    if (this.sort === "power")
      rows.sort(
        (a, b) =>
          Math.abs(b.c?.watts?.value ?? 0) - Math.abs(a.c?.watts?.value ?? 0),
      );
    if (this.sort === "change")
      rows.sort((a, b) => Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0));
    const ready =
      !!s?.connected &&
      s.channels.some(
        (c) =>
          freshMeasurement(c.watts, s.connection_generation) &&
          stableBaseline(
            this.history.get(c.channel) ?? [],
            s.connection_generation,
          ) !== null,
      );
    return html`<section aria-labelledby="live-heading">
      <h2 id="live-heading">Live circuit identification</h2>
      <p>
        Readings follow the meter's normal reporting cadence. Names are saved to
        the draft only after your confirmation.
      </p>
      ${this.error || !s?.connected
        ? html`<p class="warning" role="status">
            ${this.error || (s ? "Meter offline." : "Connecting to meter…")}
            ${this.error || s ? html`<button data-retry-readings
              @click=${() => this.dispatchEvent(new CustomEvent("retry-readings"))}
            >Retry connection</button>` : ""}
          </p>`
        : ""}
      <div data-guided>
        <h3>Identify a circuit</h3>
        <p>
          Keep loads steady for three fresh samples, then capture a stable
          baseline.
        </p>
        <button
          data-capture
          ?disabled=${!ready || Boolean(this.error)}
          @click=${() => this.capture()}
        >
          Capture stable baseline
        </button>
        ${this.stage === "switch"
          ? html`<p role="status">
                Baseline captured for ${this.baseline.size} CTs. Switch the
                appliance on or off, then wait for a fresh meter sample.
              </p>
              <p class="warning" role="status">
                ${changes.length === 0
                  ? "Waiting for a new measurement."
                  : Math.abs(changes[0]!.delta) < 10
                    ? "Ambiguous: no clear load change yet."
                    : changes.length > 1 &&
                        Math.abs(changes[1]!.delta) >=
                          Math.abs(changes[0]!.delta) * 0.8
                      ? "Ambiguous: multiple CTs changed similarly; inspect a possible two-pole load or other active appliances."
                      : "Largest change highlighted by ranking; confirm the circuit yourself."}
              </p>
              <p>
                Ranked changes are suggestions; other loads can change at the
                same time. Similar changes on two CTs may be a two-pole circuit.
                Confirm each channel yourself.
              </p>
              ${changes.length
                ? html`<div class="cards">
                    ${changes.map(
                      (c) =>
                        html`<label
                          ><input
                            type="checkbox"
                            ?disabled=${this.selected.length >= 2 &&
                            !this.selected.includes(c.channel)}
                            .checked=${this.selected.includes(c.channel)}
                            @change=${(e: Event) => {
                              const checked = (e.target as HTMLInputElement)
                                .checked;
                              if (!checked)
                                this.selected = this.selected.filter(
                                  (n) => n !== c.channel,
                                );
                              else if (this.selected.length < 2)
                                this.selected = [...this.selected, c.channel];
                            }}
                          />CT${c.channel}: ${c.delta.toFixed(2)} W
                          change</label
                        >`,
                    )}
                  </div>`
                : html`<p role="status">
                    Waiting for fresh post-switch samples. The result may be
                    ambiguous.
                  </p>`}
              <p role="status">
                ${this.selected.length === 2
                  ? "Two CTs selected. Deselect one to choose a different channel."
                  : `${this.selected.length} of 2 CTs selected.`}
              </p>
              <label
                >Circuit name
                <input
                  .value=${this.name}
                  @input=${(e: Event) => {
                    this.name = (e.target as HTMLInputElement).value;
                  }}
              /></label>
              <p>
                For two selected CTs, the draft uses this name with L1 / L2
                labels. No channels are selected automatically.
              </p>
              <button
                ?disabled=${Boolean(this.error) ||
                !this.writable ||
                !s?.connected ||
                !this.selected.length ||
                this.selected.length > 2 ||
                !this.name.trim() ||
                this.selected.some(
                  (c) => !changes.some((x) => x.channel === c),
                )}
                @click=${() =>
                  this.dispatchEvent(
                    new CustomEvent("confirm-circuits", {
                      detail: {
                        channels: this.selected,
                        name: this.name.trim(),
                      },
                      bubbles: true,
                      composed: true,
                    }),
                  )}
              >
                Confirm selected channels and name
              </button>`
          : ""}
      </div>
      <label
        >Sort circuits
        <select
          .value=${this.sort}
          @change=${(e: Event) => {
            this.sort = (e.target as HTMLSelectElement).value;
          }}
        >
          <option value="ct">CT number</option>
          <option value="power">Power</option>
          <option value="change">Biggest change</option>
        </select></label
      >
      <p id="overview-hint">
        All circuits are listed below. On small screens, scroll the table
        horizontally for all measurements.
      </p>
      <div
        class="overview"
        role="region"
        aria-label="Live circuit overview"
        aria-describedby="overview-hint"
        tabindex="0"
      >
        <table>
          <caption>
            All circuits · ${s?.connected ? "Connected" : "Offline"}
          </caption>
          <thead>
            <tr>
              <th>CT / location</th>
              <th>Name</th>
              <th>Power</th>
              <th>Current</th>
              <th>Freshness</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(
              ({ channel, c, delta }) =>
                html`<tr>
                  <td>
                    CT${channel} ·
                    ${channel <= 6
                      ? "Main Board"
                      : `Add-on ${Math.floor((channel - 1) / 6)}`}
                    · position ${((channel - 1) % 6) + 1}
                  </td>
                  <td>
                    ${this.inventory?.channels.find(
                      (x) => x.channel === channel,
                    )?.name || "Unnamed circuit"}
                  </td>
                  <td>${this.reading(c?.watts, "W")}</td>
                  <td>${this.reading(c?.amps, "A")}</td>
                  <td>
                    ${c?.watts
                      ? `${Math.floor(c.watts.age_seconds)}s old${freshMeasurement(c.watts, this.generation) ? "" : " · stale"}`
                      : "No sample"}
                  </td>
                  <td>
                    ${delta === undefined
                      ? "—"
                      : `${delta > 0 ? "+" : ""}${delta.toFixed(2)} W`}
                  </td>
                </tr>`,
            )}
          </tbody>
        </table>
      </div>
      <button
        @click=${() =>
          this.dispatchEvent(
            new CustomEvent("back", { bubbles: true, composed: true }),
          )}
      >
        Back
      </button>
    </section>`;
  }
}
customElements.define("csem-live-readings", LiveReadings);
