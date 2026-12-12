import { html, nothing, type TemplateResult } from "lit";
import type { ConfigurationImpact, MeterConfigurationRequest, TotalsInventory, TransactionStatus } from "../types";
import { sourceFormula } from "../total-graph";

const emptyTotals: TotalsInventory = { native_sources: [], automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [],
  migration: { parent_review_required: false, legacy_parent_links: [], native_visibility_confirmation_required: false, native_visibility_resolved: false } };

export function configReview(
  status: TransactionStatus | null,
  configuration: MeterConfigurationRequest | null = null,
  impact: ConfigurationImpact | null = null,
  totals: TotalsInventory | null = null,
  unchanged = false,
  semantic: TemplateResult | typeof nothing | null = null,
): TemplateResult {
  const settings = status?.changes.length ? html`<table aria-label="Changed settings"><thead><tr><th>Setting</th><th>Before</th><th>After</th></tr></thead><tbody>${status.changes.map((change) => html`<tr><td>${change.key}</td><td>${change.old_value ?? "Not previously set"}</td><td>${change.new_value}</td></tr>`)}</tbody></table>` : nothing;
  const diff = (status?.redacted_diff || (unchanged ? "No configuration file changes." : "No reviewed configuration changes yet.")).split(/\r?\n/);
  const diffLine = (line: string) => {
    const kind = line.startsWith("+") ? "added" : line.startsWith("-") ? "removed" : "context";
    const prefixed = line.startsWith(" ") || line.startsWith("+") || line.startsWith("-");
    return { kind, value: prefixed ? line.slice(1) : line };
  };
  const channels = configuration?.channels ?? [];
  const pqBoards = configuration?.power_quality.flatMap((enabled, board) => enabled ? [board + 1] : []) ?? [];
  const statusBoards = configuration?.status_fields.flatMap((enabled, board) => enabled ? [board + 1] : []) ?? [];
  const formula = (aggregate: MeterConfigurationRequest["aggregates"][number]) => {
    let value: string;
    try { value = sourceFormula(aggregate.sources, totals ?? emptyTotals, configuration?.aggregates ?? []); }
    catch { return "Source labels unavailable; refresh the configuration review."; }
    return aggregate.measurement_method === "one_ct_double_power" ? `2 × ${value}`
      : aggregate.measurement_method === "both_conductors_one_ct" ? `${value} (both conductors)` : value;
  };
  const outputs = (value: { watts: boolean; amps: boolean; kwh: boolean }) =>
    `${value.watts ? "Public" : "Hidden"} Watts; ${value.amps ? "public" : "hidden"} Amps; ${value.kwh ? "kWh energy sensor exists" : "kWh sensor removed"}`;
  return html`
    <section class="review-region" aria-labelledby="review-heading">
      <h2 id="review-heading">Review changes</h2>
      ${unchanged ? html`<p>Review the configuration before confirming the unchanged file.</p>`
        : html`<p class="warning-band">Firmware edits can change entity IDs. Check dashboards, automations and energy history after installation.</p>`}
      ${semantic ?? nothing}
      ${settings !== nothing && semantic && semantic !== nothing ? html`<details><summary>Changed settings and technical keys</summary>
        <div class="review-table">${settings}</div></details>` : settings}
      ${configuration ? html`<details class="full-configuration"><summary>Full configuration</summary>
        <h3>Meter</h3>
        <dl class="status-list"><div><dt>Electrical profile</dt><dd>${configuration.meter.electrical_system.replaceAll("_", " ")} · ${configuration.meter.line_frequency_hz} Hz</dd></div><div><dt>Reporting interval</dt><dd>${configuration.meter.update_interval_s} seconds</dd></div><div><dt>Friendly name</dt><dd>${configuration.meter.friendly_name}</dd></div></dl>
        <h3>Voltage references</h3>
        <ul class="status-list">${configuration.meter.voltage_references.map((reference) => html`<li>${reference.label} (${reference.phase_label}): ${reference.nominal_voltage_v} V · ${reference.transformer_model_id} · ${reference.group_keys.join(", ")}</li>`)}</ul>
        ${configuration.meter.voltage_references.length > 1 ? html`<p class=${configuration.multi_reference_preparation_acknowledged ? "info-band" : "warning-band"}>Multi-reference hardware preparation: ${configuration.multi_reference_preparation_acknowledged ? "acknowledged" : "not acknowledged"}.</p>` : ""}
        <h3>Channels</h3>
        <ul class="status-list">${channels.map((channel) => html`<li>CT${channel.channel} ${channel.name}: ${channel.enabled ? `${channel.role.replaceAll("_", " ")} on ${channel.voltage_reference_id}; ${channel.model_id || "no model"} × ${channel.reporting_multiplier}` : "unused"}</li>`)}</ul>
        <h3>Default meter totals</h3>
        <ul><li>Overall meter total: ${outputs(configuration.default_totals.overall)}</li>${configuration.default_totals.boards.map((board) => html`<li>${board.board_index === 0 ? "Main Board" : `Add-on ${board.board_index}`} total: ${outputs(board.outputs)}</li>`)}</ul>
        ${totals?.automatic_totals.length ? html`<h3>Suggested circuit totals</h3><ul>${totals.automatic_totals.map((item) => html`<li>${item.candidate.name}: ${item.enabled ? outputs(item.outputs) : "Disabled"}</li>`)}</ul>` : ""}
        ${configuration.aggregates.length ? html`<h3>Advanced total hierarchy</h3><ul class="status-list">${configuration.aggregates.map((aggregate) => html`<li>${aggregate.name} = ${formula(aggregate)} · ${aggregate.measurement_method.replaceAll("_", " ")} · ${aggregate.energy_mode} energy · ${outputs(aggregate.outputs)}</li>`)}</ul>` : ""}
        ${configuration.totals_change_intent?.legacy_parent_decisions.length ? html`<h3>Legacy relationship migration</h3><ul>${configuration.totals_change_intent.legacy_parent_decisions.map((decision) => html`<li>${configuration.aggregates.find((item) => item.aggregate_id === decision.child_id)?.name ?? decision.child_id} → ${configuration.aggregates.find((item) => item.aggregate_id === decision.proposed_parent_id)?.name ?? decision.proposed_parent_id}: ${decision.accepted ? "Use this parent relationship" : "Keep totals independent"}; awaiting successful commit.</li>`)}</ul>` : ""}
        ${impact ? html`<p>${impact.public_total_entity_count} public total entities; ${impact.internal_total_sensor_count} internal total sensors. Hidden outputs can remain internal dependencies.</p>` : html`<p>Current total counts are unavailable.</p>`}
        <h3>Package and entity impact</h3>
        <dl class="status-list"><div><dt>Power quality</dt><dd>${pqBoards.length ? `Boards ${pqBoards.join(", ")} · reactive power, apparent power, and power factor for each used CT` : "Not selected"}</dd></div><div><dt>Phase status</dt><dd>${statusBoards.length ? `Boards ${statusBoards.join(", ")} · native API diagnostics, disabled by default in Home Assistant` : "Not selected"}</dd></div>${impact ? html`<div><dt>Helper-managed measurements</dt><dd>${impact.numeric_entity_count} numeric, ${impact.text_entity_count} text, ${impact.energy_entity_count} energy; ~${impact.approximate_publications_per_second.toFixed(1)} publications/sec</dd></div>` : ""}</dl>
      </details>` : ""}
      <dl class="status-list">
        <div><dt>Validation</dt><dd>${unchanged ? "Not needed" : status?.state === "validated" || status?.progress.includes("config_validated") ? "Validated" : "Pending"}</dd></div>
        <div><dt>Compile</dt><dd>${unchanged ? "Not needed" : status?.state === "compiled" || status?.progress.includes("firmware_compiled") ? "Compiled" : "Pending"}</dd></div>
        <div><dt>Install</dt><dd>${unchanged ? "Not needed" : status?.state === "install_confirmation_required" ? "Confirmation required" : status?.state ?? "Pending"}</dd></div>
      </dl>
      <details>
        <summary>Configuration differences</summary>
        <pre class="config-diff" aria-label="Configuration file diff"><code>${diff.map((line) => { const item = diffLine(line); return html`<span class=${`diff-line ${item.kind}`}>${item.value}</span>`; })}</code></pre>
      </details>
    </section>
  `;
}
