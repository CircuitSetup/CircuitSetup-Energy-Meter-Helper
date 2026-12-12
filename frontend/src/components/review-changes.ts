import { html, nothing } from "lit";
import type { MeterConfiguration, TotalOutputSettings } from "../types";
import { sourceFormula } from "../total-graph";

interface Total {
  name: string;
  formula: string;
  outputs: TotalOutputSettings;
}

const boardName = (board: number) => board ? `Add-on ${board}` : "Main Board";
const readable = (value: string) => value.replaceAll("_", " ");

function totalRows({configuration: config, totals}: MeterConfiguration) {
  const rows = new Map<string, Total>();
  rows.set("overall", { name: "Overall meter total", formula: "", outputs: config.default_totals.overall });
  for (const {board_index, outputs} of config.default_totals.boards) {
    rows.set(`board:${board_index}`, { name: `${boardName(board_index)} total`, formula: "", outputs });
  }
  const enabled = totals.automatic_totals.flatMap(({candidate, enabled, outputs}) =>
    enabled ? [{ ...candidate, outputs }] : []);
  for (const item of [...enabled, ...config.aggregates]) {
    let formula: string;
    try {
      formula = sourceFormula(item.sources, totals, config.aggregates);
      if (item.measurement_method === "one_ct_double_power") formula = `2 × ${formula}`;
      formula += ` · ${readable(item.role)} · ${readable(item.measurement_method)} · ${readable(item.energy_mode)}`;
    } catch {
      formula = "Source labels unavailable";
    }
    rows.set("total:" + item.aggregate_id, { name: item.name, formula, outputs: item.outputs });
  }
  return rows;
}

export function reviewChanges(source: MeterConfiguration, next: MeterConfiguration) {
  const before = source.configuration, after = next.configuration;
  const sections = new Map<string, string[]>();
  const add = (section: string, text: string) => {
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section)!.push(text);
  };
  const compare = (section: string, label: string, oldValue: string | number, newValue: string | number) => {
    if (oldValue !== newValue) add(section, `${label} · ${oldValue} → ${newValue}`);
  };

  const meter = "Meter and voltage references";
  compare(meter, "Meter name", before.meter.friendly_name, after.meter.friendly_name);
  compare(meter, "Electrical system", readable(before.meter.electrical_system), readable(after.meter.electrical_system));
  compare(meter, "Line frequency (Hz)", before.meter.line_frequency_hz, after.meter.line_frequency_hz);
  compare(meter, "Reporting interval (seconds)", before.meter.update_interval_s, after.meter.update_interval_s);
  compare(meter, "Voltage layout", readable(before.meter.voltage_layout), readable(after.meter.voltage_layout));
  const refs = (config: typeof before) => new Map(config.meter.voltage_references.map(v =>
    [v.reference_id, `${v.label} · ${v.phase_label} · ${v.nominal_voltage_v} V · ${v.transformer_model_id} · gain ${v.gain_voltage} · ${v.group_keys.join(", ")}`]));
  const oldRefs = refs(before), newRefs = refs(after);
  for (const key of new Set([...oldRefs.keys(), ...newRefs.keys()])) {
    compare(meter, "Voltage reference", oldRefs.get(key) ?? "None", newRefs.get(key) ?? "Removed");
  }

  const entities = "Home Assistant impact";
  const model = (ct: typeof before.channels[number]) => ct.model_id === "custom"
    ? `${ct.custom_label ?? "Custom"} · gain ${ct.custom_gain_ct ?? "unchanged"}`
    : next.catalog.presets.find(p => p.model_id === ct.model_id)?.label ?? (ct.model_id || "Unassigned");
  for (const ct of after.channels) {
    const old = before.channels.find(c => c.channel === ct.channel);
    if (!old) continue;
    const section = `Circuits · ${boardName(Math.floor((ct.channel - 1) / 6))}`;
    const key = `CT${ct.channel}`;
    compare(section, `${key} name`, old.name, ct.name);
    compare(section, `${key} use`, old.enabled ? "Used" : "Unused", ct.enabled ? "Used" : "Unused");
    compare(section, `${key} role`, readable(old.role), readable(ct.role));
    compare(section, `${key} model`, model(old), model(ct));
    compare(section, `${key} reporting multiplier`, `×${old.reporting_multiplier}`, `×${ct.reporting_multiplier}`);
    compare(section, `${key} voltage reference`, old.voltage_reference_id, ct.voltage_reference_id);
    if (ct.enabled !== old.enabled) add(entities, `${key} · ${ct.enabled ? "Add" : "Remove"} circuit measurements`);
    else if (ct.enabled && ct.name !== old.name) add(entities, `${key} · Rename measurements from ${old.name} to ${ct.name}`);
  }

  for (const key of ["power_quality", "status_fields"] as const) {
    after[key].forEach((enabled, board) => {
      if (enabled === before[key][board]) return;
      const scope = `${boardName(board)} · ${key === "power_quality" ? "Power quality" : "Phase status"}`;
      add("Measurement packages", `${scope} · ${enabled ? "Enable" : "Disable"}`);
      add(entities, `${scope} · ${enabled ? "Add" : "Remove"} measurements`);
    });
  }
  const previous = totalRows(source), proposed = totalRows(next);
  let energyRisk = false;
  for (const key of new Set([...previous.keys(), ...proposed.keys()])) {
    const old = previous.get(key), current = proposed.get(key);
    const name = current?.name ?? old!.name;
    if (!old || !current) add("Totals", `${current ? "Add" : "Remove"} ${name} · ${(current ?? old!).formula}`);
    else {
      compare("Totals", "Total name", old.name, current.name);
      compare("Totals", name, old.formula, current.formula);
      if (old.name !== current.name) add(entities, `Rename total · ${old.name} → ${current.name}`);
    }
    for (const metric of ["watts", "amps", "kwh"] as const) {
      if (!!old?.outputs[metric] === !!current?.outputs[metric]) continue;
      const action = current?.outputs[metric] ? "Add" : metric === "kwh" || !current ? "Remove" : "Hide";
      add(entities, `${name} · ${action} ${metric === "kwh" ? "kWh" : metric === "watts" ? "Watts" : "Amps"}`);
    }
    if (old?.outputs.kwh && (!current?.outputs.kwh || old.name !== current.name || old.formula !== current.formula)) energyRisk = true;
  }
  if (after.totals_change_intent?.adopt_managed_totals) add("Totals", "Adopt existing totals for management by Helper");
  for (const decision of after.totals_change_intent?.legacy_parent_decisions ?? []) {
    const label = (id: string) => after.aggregates.find(item => item.aggregate_id === id)?.name ?? id;
    add("Totals", `${label(decision.child_id)} · ${decision.accepted ? "Include in" : "Keep separate from"} ${label(decision.proposed_parent_id)}`);
  }
  const describe = (category: string) => html`<h3>${category}</h3><ul>
    ${sections.get(category)?.map(row => html`<li>${row}</li>`)}</ul>`;
  if (!sections.size) return nothing;
  return html`<div class="review-changes">
    ${[...sections.keys()].filter(key => key !== entities).map(describe)}
    ${sections.has(entities) ? describe(entities) : nothing}
    ${energyRisk ? html`<p class="warning-band">Changing an energy sensor can interrupt history or change what its statistics represent. Check the Energy dashboard after installation.</p>` : nothing}
  </div>`;
}
