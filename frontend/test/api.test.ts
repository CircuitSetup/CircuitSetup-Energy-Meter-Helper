import { describe, expect, it } from "vitest";

import { HelperApi, type HomeAssistant } from "../src/api";
import type { MeterConfiguration, MeterTopology, OffsetReadinessResult } from "../src/types";
import sanitizerContract from "../../tests/fixtures/task20_sanitized_change.json";

class FakeHass implements HomeAssistant {
  public messages: Record<string, unknown>[] = [];
  public callbacks: Array<(message: unknown) => void> = [];
  public responses: Record<string, unknown> = {};
  public connection: HomeAssistant["connection"] = {
    subscribeMessage: async <T>(
      callback: (message: T) => void,
      message: Record<string, unknown>,
    ) => {
      this.messages.push(message);
      this.callbacks.push(callback as (message: unknown) => void);
      return () => undefined;
    },
  };

  public async callWS<T>(message: Record<string, unknown>): Promise<T> {
    this.messages.push(message);
    const operation = String(message.type).split("/").at(-1) ?? "";
    return (this.responses[operation] ?? validResponse(operation)) as T;
  }
}

it.each([33, 128])("lists all %i ESPHome entries through bounded pages", async (count) => {
  const entries = Array.from({ length: count }, (_, index) => ({
    entry_id: `device-${String(index).padStart(3, "0")}`, title: `Device ${index}`,
    project_name: null, project_version: null, compatibility: ["project_label_missing"],
  }));
  const hass = new FakeHass();
  hass.callWS = async <T>(message: Record<string, unknown>) => {
    hass.messages.push(message);
    return entries.filter((entry) => entry.entry_id > String(message.after_entry_id ?? "")).slice(0, 32) as T;
  };
  expect(await new HelperApi(hass, "helper").listExistingMeters()).toEqual(entries);
  expect(hass.messages).toHaveLength(Math.floor(count / 32) + 1);
});

it("rejects a repeated discovery page instead of looping indefinitely", async () => {
  const hass = new FakeHass();
  hass.responses.list_existing_meters = Array.from({ length: 32 }, (_, index) => ({
    entry_id: `device-${String(index).padStart(3, "0")}`, title: `Device ${index}`,
    project_name: null, project_version: null, compatibility: [],
  }));
  await expect(new HelperApi(hass, "helper").listExistingMeters()).rejects.toThrow();
});

it("scopes offset reconnects and closes a completed session", async () => {
  const hass = new FakeHass();
  const api = new HelperApi(hass, "entry-1");
  hass.responses.reconnect_session = { session_id: "session-1", device_id: "meter-1", state: "ready", safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
  await api.reconnectSession("session-1", 1, 2);
  expect(hass.messages.at(-1)).toMatchObject({ board_index: 1, stage: 2 });
  hass.responses.close_session = { session_id: "session-1", closed: true };
  await api.closeSession("session-1");
  expect(hass.messages.at(-1)).toMatchObject({ session_id: "session-1" });
});

const device = {
  entry_id: "meter-1", title: "Meter", project_name: "circuitsetup.6c-energy-meter",
  project_version: "2026.8.0", importable: true, configuration: null,
};
const topology: MeterTopology = {
  addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
  connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
  evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime project metadata" }],
};
const inventory = {
  plan_id: "plan-1", source_sha256: "a".repeat(64),
  channels: Array.from({ length: 6 }, (_, index) => ({ channel: index + 1, name: `CT${index + 1}`,
    raw_gain_ct: 5500, reporting_multiplier: 1, selected_model_id: "model",
    selection_verified_against_config: true, address: { channel: index + 1, board_index: 0,
      group_index: Math.floor(index / 3), phase: (["A", "B", "C"] as const)[index % 3] },
    display_label: null, stored_selection_present: false })),
  catalog: { presets: [{ model_id: "model", label: "Model", rated_current_a: 100,
    secondary: "50 mA", default_gain_ct: 5500, requires_burden_jumper_cut: false, notes: "Approved" }],
    source_repository: "CircuitSetup/repo", source_ref: "approved", schema_version: 1 },
};
const meterConfiguration: MeterConfiguration = {
  plan_id: "b".repeat(32), source_sha256: "a".repeat(64), topology,
  configuration: {
    meter: {
      friendly_name: "Energy meter", electrical_system: "split_phase_120_240", line_frequency_hz: 60,
      update_interval_s: 30, voltage_layout: "standard", voltage_references: [{
        reference_id: "main", label: "Main", phase_label: "A", nominal_voltage_v: 120,
        transformer_model_id: "default", gain_voltage: 7305, group_keys: ["main_1", "main_2"],
      }],
    },
    channels: inventory.channels.map((channel) => ({
      channel: channel.channel, enabled: true, name: channel.name, model_id: "model",
      reporting_multiplier: 1, role: "branch", voltage_reference_id: "main",
      custom_gain_ct: null, custom_label: null, burden_output_acknowledged: false,
    })),
    default_totals: { overall: { watts: true, amps: true, kwh: true }, boards: [] },
    automatic_totals: [],
    totals_change_intent: { adopt_managed_totals: false, legacy_parent_decisions: [] },
    aggregates: [{
      aggregate_id: "main-load", name: "Main load", role: "grid", sources: [{ kind: "channel", channel: 1 }, { kind: "channel", channel: 2 }],
      measurement_method: "two_ct_sum", energy_mode: "bidirectional",
      outputs: { watts: true, amps: false, kwh: true }, origin: "advanced",
    }],
    power_quality: [true], status_fields: [false], multi_reference_preparation_acknowledged: false,
  },
  capabilities: {
    configuration_authoritative: true, native_totals_readable: true, native_totals_writable: true,
    managed_automatic_totals: true, managed_advanced_totals: true, multi_reference: true,
    semantic_source: "helper_managed", reason_codes: [],
  },
  totals: {
    native_sources: [{ source_id: "overall", label: "Overall meter total", leaf_channels: [1, 2, 3, 4, 5, 6], power_id: "totalWattsMain", current_id: "totalAmpsMain", existing_energy_id: "totalEnergyDaily", upstream_defaults: { watts: true, amps: true, kwh: true } }],
    automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [],
    migration: { parent_review_required: false, legacy_parent_links: [], native_visibility_confirmation_required: false, native_visibility_resolved: true },
  },
  voltage_topology: { references: [["main", ["main_1", "main_2"]]], source: "legacy" },
  voltage_transformer_catalog: {
    presets: [{ model_id: "default", label: "Default", primary_nominal_v: 120,
      secondary_nominal_v: 9, default_gain_voltage: 7305, notes: "Approved" }],
    source_repository: "CircuitSetup/repo", source_ref: "a".repeat(40), schema_version: 1,
  },
  ct_catalog: inventory.catalog, warnings: ["slow_interval_extends_calibration"], total_details: [],
  configuration_impact: { enabled_channel_count: 6, numeric_entity_count: 43, text_entity_count: 0, energy_entity_count: 2, public_total_entity_count: 9, internal_total_sensor_count: 1, approximate_publications_per_second: 43 / 30 },
  channels: inventory.channels as MeterConfiguration["channels"], catalog: inventory.catalog,
};
const { total_details: _details, ...meterInventory } = meterConfiguration;
const detailResponse = { plan_id: meterConfiguration.plan_id, source_sha256: meterConfiguration.source_sha256,
  total_details: meterConfiguration.total_details };
const transaction = { transaction_id: "tx-1", state: "previewed", source_sha256: "a".repeat(64),
  changes: [], redacted_diff: "- old\n+ new", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [],
  purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: true };
const session = { session_id: "session-1", device_id: "meter-1", state: "ready", safety_acknowledged: true,
  preflight: { issues: [], zeroed_roles: ["reference"] }, entity_role_counts: {},
  offset_capability: { status: "available", repair_reason: null }, offset_disposition: "not_started",
  offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "not_started" }, { stage: 2, state: "not_started" }] }],
  has_pending_calibration: false };
const stability = { target: "current", target_id: "1", stable: true,
  windows: [{ samples: [1], mean: 1, standard_deviation: 0, range_percent: 0 }] };
const gainEvidence = (instanceId: string, target: "voltage" | "current", reference: number, phase = "A") => ({
  connection_generation: 1,
  operation_sequence: 1,
  instance_id: instanceId,
  phases: (["A", "B", "C"] as const).map((item) => ({
    phase: item,
    measured_voltage: 120,
    measured_current: 10,
    reference_voltage: target === "voltage" ? reference : 0,
    reference_current: target === "current" && item === phase ? reference : 0,
    old_voltage_gain: 7305,
    new_voltage_gain: target === "voltage" ? 7310 : 7305,
    old_current_gain: 27518,
    new_current_gain: target === "current" && item === phase ? 28000 : 27518,
  })),
  flash_saved: true,
  register_mismatch_phases: [],
  calibration_disabled: false,
  matching_lines: ["[CALIBRATION] verified gain evidence"],
});
const calibration = { state: "applied_pending_restart_verification", group_key: "main_1", phase: "A",
  changed_channels: [1], iteration: 1, before_values: [4.9], after_values: [5], error_percent_values: [0],
  gain_evidence: gainEvidence("meter_main1", "current", 5), restore_evidence: null, retry_allowed: false };
const restart = { mac: "aabbccddeeff", config_filename: "meter.yaml", config_sha256: "a".repeat(64),
  topology_addon_count: 0, topology_project_name: device.project_name, topology_connection_type: "wifi",
  topology_voltage_layout: "two_groups", connection_generation: 2,
  groups: ["meter_main1", "meter_main2"].map((instance_id) => ({
    instance_id, phase_gains: [[7305, 5500], [7305, 5500], [7305, 5500]],
  })), verification_id: "1".repeat(32),
  offset_groups: [], power_offset_groups: [], source_authority: "saved_flash",
  source_handoff_available: true, source_handoff_transaction_id: null,
  source_handoff_firmware_installed: false };
const readinessEntities = (board: number, voltage = 0): OffsetReadinessResult["entities"] => [0, 1].flatMap((groupOffset) => {
  const group = board === 0 ? `main_${groupOffset + 1}` : `addon${board}_${groupOffset + 1}`;
  const channel = board * 6 + groupOffset * 3;
  return [
    ...["a", "b", "c"].map((phase) => ({ role: `${group}.voltage_${phase}`, quantity: "voltage" as const, ready: true, reasons: [],
      window: { values: [voltage, voltage, voltage], received_at: [1, 2, 3], connection_generation: 4,
        mean: voltage, minimum: voltage, maximum: voltage, absolute_peak: Math.abs(voltage), absolute_spread: 0 } })),
    ...[1, 2, 3].map((offset) => ({ role: `ct${channel + offset}.current_sensor`, quantity: "current" as const, ready: true, reasons: [],
      window: { values: [0, 0, 0], received_at: [1, 2, 3], connection_generation: 4,
        mean: 0, minimum: 0, maximum: 0, absolute_peak: 0, absolute_spread: 0 } })),
  ];
});
const readiness = { stage: 1, ready: true, connection_generation: 4,
  saved_offset_sources: [["main_1", "flash"], ["main_2", "unknown"]],
  entities: readinessEntities(0), reasons: [], thresholds: { sample_count: 3, zero_voltage_peak_volts: 1,
    zero_voltage_spread_volts: 0.5, zero_current_peak_amps: 0.25, zero_current_spread_amps: 0.1,
    voltage_present_minimum_volts: 90, voltage_present_spread_volts: 2 } };
const offsetResult = { state: "applied_pending_restart_verification", board_index: 0, stage: 1,
  expected_tables: [
    ["main_1", [[1, -1], [2, -2], [3, -3]]],
    ["main_2", [[4, -4], [5, -5], [6, -6]]],
  ], unfinished_group_keys: [], retry_allowed: false, error: null };

function validResponse(operation: string): unknown {
  if (operation === "get_total_details") return detailResponse;
  if (["setup_status", "set_installer_intent", "rescan"].includes(operation)) return { state: "device_discovered", devices: [device] };
  if (operation === "list_meters") return [device];
  if (operation === "get_topology") return topology;
  if (operation === "get_ct_inventory") return inventory;
  if (["preview_ct_config", "preview_calibrated_gains", "apply_ct_config", "compile_ct_config", "install_ct_config", "abandon_ct_config", "rollback_ct_config"].includes(operation)) return transaction;
  if (["start_session", "get_session", "acknowledge_safety", "cancel_session"].includes(operation)) return session;
  if (operation === "skip_offset_calibration") return session;
  if (operation === "complete_calibration_without_changes") return { ...session, state: "verified" };
  if (operation === "check_offset_readiness") return readiness;
  if (operation === "calibrate_offset") return offsetResult;
  if (operation === "check_stability") return stability;
  if (operation === "calibrate_voltage") return { ...calibration, group_key: "addon6_2", phase: null,
    changed_channels: [40, 41, 42], before_values: [119, 119, 119], after_values: [120, 120, 120], error_percent_values: [0, 0, 0],
    gain_evidence: gainEvidence("addon6_2", "voltage", 120) };
  if (operation === "calibrate_current") return { ...calibration, group_key: "addon6_2", phase: "C",
    changed_channels: [42], before_values: [24.9], after_values: [25], error_percent_values: [0],
    gain_evidence: gainEvidence("addon6_2", "current", 25, "C") };
  if (operation === "restart_and_verify") return restart;
  if (operation === "adopt_device") return { device_id: "meter-1", configuration: "meter.yaml" };
  if (operation === "get_diagnostics_summary") return { setup_state: "device_discovered", meter_count: 1 };
  throw new Error(`missing fixture for ${operation}`);
}

describe("HelperApi", () => {
  it("validates the target and retry data for retained gain recovery", async () => {
    const hass = new FakeHass(); const api = new HelperApi(hass, "entry-1");
    const result = { state: "indeterminate", group_key: "main_2", phase: "B", changed_channels: [5], iteration: 1,
      before_values: [], after_values: [], error_percent_values: [], retry_allowed: false, gain_evidence: null, restore_evidence: null };
    const gain_recovery = { target: "current", target_id: "5", results: [result] };
    hass.responses.get_session = { ...session, state: "indeterminate", gain_recovery };
    await expect(api.getSession("session-1")).resolves.toMatchObject({ gain_recovery });
    hass.responses.get_session = { ...session, gain_recovery: { ...gain_recovery, target_id: "6" } };
    await expect(api.getSession("session-1")).rejects.toThrow("get_session");
    hass.responses.get_session = { ...session, gain_recovery: { ...gain_recovery, results: [{ ...result, retry_allowed: true }] } };
    await expect(api.getSession("session-1")).rejects.toThrow("get_session");
    const outside = { ...calibration, state: "result_outside_tolerance", after_values: [4.8], error_percent_values: [4], retry_allowed: true };
    hass.responses.get_session = { ...session, state: "result_outside_tolerance",
      gain_recovery: { target: "current", target_id: "1", results: [outside] } };
    await expect(api.getSession("session-1")).resolves.toMatchObject({ gain_recovery: { results: [outside] } });
  });

  it("accepts server purpose and captured stock results without inventing retry or register proof", async () => {
    const hass = new FakeHass(); const api = new HelperApi(hass, "entry-1");
    hass.responses.preview_ct_config = { ...transaction, purpose: "offset_preparation" };
    await expect(api.previewCtConfig("meter-1", "plan", "a".repeat(64), [])).resolves.toMatchObject({ purpose: "offset_preparation" });
    hass.responses.calibrate_offset = { ...offsetResult, state: "captured_pending_configuration" };
    await expect(api.calibrateOffset("session-1", 0, 1, true, false)).resolves.toMatchObject({ state: "captured_pending_configuration", retry_allowed: false });
    hass.responses.calibrate_offset = { ...offsetResult, state: "partial", expected_tables: offsetResult.expected_tables.slice(0, 1),
      unfinished_group_keys: ["main_2"], error: "Calibration incomplete", retry_allowed: false };
    await expect(api.calibrateOffset("session-1", 0, 1, true, false)).resolves.toMatchObject({ state: "partial", retry_allowed: false });
    for (const state of ["gains_verified_offsets_pending", "offset_configuration_selected"]) {
      hass.responses.get_session = { ...session, state };
      await expect(api.getSession("session-1")).resolves.toMatchObject({ state });
    }
  });

  it("validates exact stock status and nested normal review boundaries", async () => {
    const hass = new FakeHass(); const api = new HelperApi(hass, "entry-1");
    const status = { backup_available: true, operation_id: "4".repeat(32), stage: 1,
      targets: ["meter_main1", "meter_main2"], mode: "legacy", installed: true, cancelled: false, action_ready: false,
      attempted: ["meter_main1"], completed: [["meter_main1", 1]] };
    hass.responses.get_offset_preparation = status;
    await expect(api.getOffsetPreparation("3".repeat(32))).resolves.toEqual(status);
    const native = { ...status, mode: "native", installed: false, action_ready: true, attempted: [], completed: [] };
    hass.responses.get_offset_preparation = native;
    await expect(api.getOffsetPreparation("3".repeat(32))).resolves.toEqual(native);
    hass.responses.preview_offset_preparation = { operation_id: status.operation_id, stage: 1,
      targets: status.targets, backup_available: true, mode: "legacy", transaction: { ...transaction, purpose: "offset_preparation",
        changes: [{ key: "meter.calibrated_offsets", old_value: "existing", new_value: "zero" }] } };
    await expect(api.previewOffsetPreparation("3".repeat(32), 0, 1, true)).resolves.toMatchObject({ transaction: { purpose: "offset_preparation" } });
    expect(hass.messages.at(-1)).toEqual({ type: "circuitsetup_energy_meter_helper/preview_offset_preparation", entry_id: "entry-1",
      session_id: "3".repeat(32), board_index: 0, stage: 1, backup_acknowledged: true });
    await expect(api.previewOffsetPreparation("3".repeat(32), 0, 1, true)).resolves.toMatchObject({ transaction: { purpose: "offset_preparation" } });
    expect(hass.messages.at(-1)).not.toHaveProperty("first_calibration_confirmed");
    hass.responses.preview_offset_preparation = { operation_id: native.operation_id, stage: 1,
      targets: native.targets, backup_available: true, mode: "native", transaction: null };
    await expect(api.previewOffsetPreparation("3".repeat(32), 0, 1, true)).resolves.toMatchObject({ mode: "native", transaction: null });
    for (const invalid of [{ ...status, action_ready: true, installed: false }, { ...status, stage: true },
      { ...status, operation_id: "bad" }, { ...status, targets: ["meter_main1", "meter_main1"] }, { ...status, private_binding: {} }]) {
      hass.responses.get_offset_preparation = invalid;
      await expect(api.getOffsetPreparation("3".repeat(32))).rejects.toThrow();
    }
    const final = { purpose: "offset_finalization", operation_id: status.operation_id, transaction_id: "5".repeat(32),
      stage: 1, board_index: 0, targets: status.targets, backup_available: true, installed: true, cancelled: false,
      configuration_selected: true, action_ready: false, register_verified: false, gain_verification_id: null,
      results: [["meter_main1", 1, [[0, 0], [-32768, 32767], [1, -1]], false]] };
    hass.responses.get_offset_finalization = final;
    await expect(api.getOffsetFinalization("3".repeat(32))).resolves.toEqual(final);
    for (const invalid of [{ ...final, register_verified: true }, { ...final, results: [...final.results, ...final.results] },
      { ...final, results: [["meter_main1", 1, [[0, 0], [0, 0], [0, 32768]], false]] }, { ...final, raw_logs: [] }]) {
      hass.responses.get_offset_finalization = invalid;
      await expect(api.getOffsetFinalization("3".repeat(32))).rejects.toThrow();
    }
  });
  it("accepts voltage stability windows for every group assigned to one reference", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const window = { samples: [120], mean: 120, standard_deviation: 0, range_percent: 0 };
    hass.responses.check_stability = { target: "voltage", target_id: "main", stable: true,
      windows: Array.from({ length: 6 }, () => window) };
    await expect(api.checkStability("session-1", "voltage", "main")).resolves.toMatchObject({ windows: expect.any(Array) });
    hass.responses.check_stability = { target: "voltage", target_id: "crossboard", stable: true,
      windows: Array.from({ length: 12 }, () => window) };
    await expect(api.checkStability("session-1", "voltage", "crossboard")).resolves.toMatchObject({ windows: expect.any(Array) });
    for (const count of [0, 4, 45]) {
      hass.responses.check_stability = { target: "voltage", target_id: "main", stable: true,
        windows: Array.from({ length: count }, () => window) };
      await expect(api.checkStability("session-1", "voltage", "main")).rejects.toThrow("check_stability");
    }
  });

  it("keeps the slow-interval warning from the full meter configuration", async () => {
    const hass = new FakeHass();
    hass.responses.get_meter_configuration = meterInventory;

    await expect(new HelperApi(hass, "entry-1").getMeterConfiguration("meter-1")).resolves.toMatchObject({
      configuration: { meter: { update_interval_s: 30 } }, warnings: ["slow_interval_extends_calibration"],
    });
  });

  it("decodes the full hash-bound meter configuration plan", async () => {
    const hass = new FakeHass();
    hass.responses.get_meter_configuration = meterInventory;

    await expect(new HelperApi(hass, "entry-1").getMeterConfiguration("meter-1")).resolves.toMatchObject({
      plan_id: "b".repeat(32), source_sha256: "a".repeat(64),
      configuration: { meter: { voltage_layout: "standard", update_interval_s: 30 }, aggregates: [{ aggregate_id: "main-load" }] },
      capabilities: { native_totals_writable: true }, voltage_topology: { source: "legacy" },
      voltage_transformer_catalog: { presets: [{ default_gain_voltage: 7305 }] }, ct_catalog: inventory.catalog,
      warnings: ["slow_interval_extends_calibration"], channels: inventory.channels, catalog: inventory.catalog,
    });
  });

  it("accepts overlapping aggregate memberships from the meter configuration API", async () => {
    const hass = new FakeHass();
    const configuration = {
      ...meterInventory.configuration,
      aggregates: [
        ...meterInventory.configuration.aggregates,
        {
          ...meterInventory.configuration.aggregates[0]!,
          aggregate_id: "meter-total",
          name: "Meter total",
          sources: [1, 2, 3, 4, 5, 6].map((channel) => ({ kind: "channel" as const, channel })),
          measurement_method: "direct" as const,
        },
      ],
    };
    hass.responses.get_meter_configuration = {
      ...meterInventory,
      configuration,
      configuration_impact: { ...meterInventory.configuration_impact, numeric_entity_count: 48, energy_entity_count: 4, approximate_publications_per_second: 48 / 30 },
    };

    await expect(new HelperApi(hass, "entry-1").getMeterConfiguration("meter-1"))
      .resolves.toMatchObject({ configuration: { aggregates: [{ aggregate_id: "main-load" }, { aggregate_id: "meter-total" }] } });
  });

  it("sends the exact full meter preview payload", async () => {
    const hass = new FakeHass();
    hass.responses.preview_meter_configuration = transaction;
    const api = new HelperApi(hass, "entry-1");

    await expect(api.previewMeterConfiguration("meter-1", "b".repeat(32), "a".repeat(64), meterConfiguration.configuration)).resolves.toMatchObject({ state: "previewed" });
    expect(hass.messages).toContainEqual({
      type: "circuitsetup_energy_meter_helper/preview_meter_configuration", entry_id: "entry-1",
      device_id: "meter-1", plan_id: "b".repeat(32), source_sha256: "a".repeat(64), configuration: meterConfiguration.configuration,
    });
  });

  it("validates server impact counts and publication arithmetic against each requested interval", async () => {
    const hass = new FakeHass(); const api = new HelperApi(hass, "entry-1");
    const preview = { plan_id: meterConfiguration.plan_id, source_sha256: meterConfiguration.source_sha256,
      automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [],
      graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] },
      configuration_impact: { ...meterInventory.configuration_impact, public_total_entity_count: 12, internal_total_sensor_count: 7 } };
    hass.responses.get_meter_configuration = { ...meterInventory, configuration_impact: preview.configuration_impact };
    await expect(api.getMeterConfiguration("meter-1")).resolves.toMatchObject({ configuration_impact: preview.configuration_impact });
    for (const interval of [1, 10, 60] as const) {
      const configuration = { ...meterConfiguration.configuration, meter: { ...meterConfiguration.configuration.meter, update_interval_s: interval } };
      const valid = { ...preview.configuration_impact, approximate_publications_per_second: 43 / interval };
      hass.responses.preview_total_graph = { ...preview, configuration_impact: valid };
      await expect(api.previewTotalGraph("meter-1", preview.plan_id, preview.source_sha256, configuration)).resolves.toMatchObject({ configuration_impact: valid });
      for (const patch of [{ public_total_entity_count: -1 }, { internal_total_sensor_count: 1.5 }, { public_total_entity_count: true }, { internal_total_sensor_count: undefined }, { approximate_publications_per_second: 43 / 30 }, { extra: 1 }]) {
        hass.responses.preview_total_graph = { ...preview, configuration_impact: { ...valid, ...patch } };
        await expect(api.previewTotalGraph("meter-1", preview.plan_id, preview.source_sha256, configuration)).rejects.toThrow("preview_total_graph");
      }
    }
  });

  it("accepts bounded source-aware Summary evidence and rejects malformed rows", async () => {
    const hass = new FakeHass(); const api = new HelperApi(hass, "entry-1");
    const row = { total_id: "overall", kind: "native_total", ownership: "source_owned",
      public_outputs: ["Watts"], internal_outputs: ["Amps"], unverified_outputs: ["kWh"],
      native_sources: [] };
    hass.responses.get_meter_configuration = meterInventory;
    hass.responses.get_total_details = { ...detailResponse, total_details: [row] };
    await expect(api.getMeterConfiguration("meter-1")).resolves.toMatchObject({ total_details: [row] });
    for (const rows of [[{ ...row, ownership: "browser" }], [{ ...row, native_sources: ["absent"] }],
      [{ ...row, public_outputs: [true] }], [{ ...row, public_outputs: ["invented"] }],
      [{ ...row, total_id: "absent" }], [{ ...row, native_sources: ["overall"] }],
      [{ ...row, extra: true }], [row, row], Array(45).fill(row)]) {
      hass.responses.get_total_details = { ...detailResponse, total_details: rows };
      await expect(api.getMeterConfiguration("meter-1")).rejects.toThrow();
    }
  });

  it.each([
    { total_id: "overall", native_sources: [] },
    { total_id: "overall", native_sources: ["board-main"] },
    { total_id: "board-main", native_sources: ["board-addon-1"] },
  ])("rejects incomplete or misplaced native formula sources: $total_id $native_sources", async (invalid) => {
    const hass = new FakeHass(); const api = new HelperApi(hass, "entry-1");
    const meter = structuredClone(meterInventory);
    meter.topology = { ...meter.topology, addon_count: 1, board_count: 2, ct_count: 12, group_count: 4 };
    meter.configuration.channels.push(...meter.configuration.channels.map((channel) => ({ ...channel, channel: channel.channel + 6 })));
    meter.channels.push(...meter.channels.map((channel) => ({ ...channel, channel: channel.channel + 6,
      address: { ...channel.address, channel: channel.channel + 6, board_index: 1 } })));
    meter.configuration.meter.voltage_references[0]!.group_keys.push("addon1_1", "addon1_2");
    meter.voltage_topology.references[0]![1].push("addon1_1", "addon1_2");
    meter.configuration.power_quality.push(true); meter.configuration.status_fields.push(false);
    meter.configuration.default_totals.boards = [0, 1].map((board_index) => ({ board_index,
      outputs: { watts: true, amps: true, kwh: true } }));
    meter.configuration_impact = { ...meter.configuration_impact, enabled_channel_count: 12,
      numeric_entity_count: 79, approximate_publications_per_second: 79 / 30 };
    const main = meter.totals.native_sources[0]!;
    meter.totals.native_sources = [
      { ...main, leaf_channels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
      { ...main, source_id: "board-main", label: "Main Board total" },
      { ...main, source_id: "board-addon-1", label: "Add-on 1 total", leaf_channels: [7, 8, 9, 10, 11, 12] },
    ];
    const row = { total_id: "overall", kind: "native_total", ownership: "helper_managed",
      public_outputs: ["Watts", "Amps", "kWh"], internal_outputs: [], unverified_outputs: [],
      native_sources: ["board-main", "board-addon-1"] };
    const valid = [row, { ...row, total_id: "board-main", native_sources: [] },
      { ...row, total_id: "board-addon-1", native_sources: [] }];
    hass.responses.get_meter_configuration = meter;
    hass.responses.get_total_details = { ...detailResponse, total_details: valid };
    await expect(api.getMeterConfiguration("meter-1")).resolves.toMatchObject({ total_details: valid });
    hass.responses.get_total_details = { ...detailResponse, total_details: [{ ...row, ...invalid }] };
    await expect(api.getMeterConfiguration("meter-1")).rejects.toThrow("get_total_details");
  });

  it("loads separately bound details atomically and keeps existing request source shapes", async () => {
    const hass = new FakeHass(); const api = new HelperApi(hass, "entry-1");
    const leaf = meterInventory.configuration.aggregates[0]!;
    const wire = { ...meterInventory, configuration: { ...meterInventory.configuration, aggregates: [leaf,
      { ...leaf, aggregate_id: "parent", measurement_method: "direct", sources: [{ kind: "aggregate", aggregate_id: "main-load" }] },
      { ...leaf, aggregate_id: "native", measurement_method: "direct", sources: [{ kind: "native_total", source_id: "overall" }] },
    ] } };
    const before = structuredClone(wire);
    hass.responses.get_meter_configuration = wire;
    const decoded = await api.getMeterConfiguration("meter-1");
    expect(decoded.configuration.aggregates.map((item) => item.sources)).toEqual([
      [{ kind: "channel", channel: 1 }, { kind: "channel", channel: 2 }],
      [{ kind: "aggregate", aggregate_id: "main-load" }], [{ kind: "native_total", source_id: "overall" }],
    ]);
    expect(wire).toEqual(before);
    expect(hass.messages).toEqual([
      { type: "circuitsetup_energy_meter_helper/get_meter_configuration", entry_id: "entry-1", device_id: "meter-1" },
      { type: "circuitsetup_energy_meter_helper/get_total_details", entry_id: "entry-1", device_id: "meter-1",
        plan_id: wire.plan_id, source_sha256: wire.source_sha256 },
    ]);
    hass.responses.preview_meter_configuration = transaction;
    await api.previewMeterConfiguration("meter-1", decoded.plan_id, decoded.source_sha256, decoded.configuration);
    expect(hass.messages.at(-1)).toMatchObject({ configuration: decoded.configuration });
    for (const invalid of [{ ...detailResponse, plan_id: "c".repeat(32) },
      { ...detailResponse, source_sha256: "c".repeat(64) }, { ...detailResponse, extra: true },
      { plan_id: wire.plan_id, source_sha256: wire.source_sha256 }]) {
      hass.responses.get_total_details = invalid;
      await expect(api.getMeterConfiguration("meter-1")).rejects.toThrow("get_total_details");
    }
    hass.responses.get_total_details = Promise.reject(new Error("detail unavailable"));
    await expect(api.getMeterConfiguration("meter-1")).rejects.toThrow("detail unavailable");
  });

  it("validates the read-only graph preview and binds it to the requested plan", async () => {
    const hass = new FakeHass(); const api = new HelperApi(hass, "entry-1");
    const preview = { plan_id: "b".repeat(32), source_sha256: "a".repeat(64), automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [], configuration_impact: meterConfiguration.configuration_impact, graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] } };
    hass.responses.preview_total_graph = preview;
    await expect(api.previewTotalGraph("meter-1", preview.plan_id, preview.source_sha256, meterConfiguration.configuration)).resolves.toEqual(preview);
    expect(hass.messages[0]).toMatchObject({ type: "circuitsetup_energy_meter_helper/preview_total_graph", configuration: meterConfiguration.configuration });
    for (const invalid of [
      { ...preview, plan_id: "other" }, { ...preview, source_sha256: "c".repeat(64) },
      { ...preview, graph: { ...preview.graph, native_visibility: [{ sensor_id: "totalWatts", internal: 1 }] } },
      { ...preview, graph: { ...preview.graph, leaf_channels: { invalid: [0] } } },
    ]) { hass.responses.preview_total_graph = invalid; await expect(api.previewTotalGraph("meter-1", preview.plan_id, preview.source_sha256, meterConfiguration.configuration)).rejects.toThrow("preview_total_graph"); }
  });

  it.each([[12, 5], [42, 21]])("accepts all %i-channel two-pole suggestions (%i named pairs)", async (channels, pairs) => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const candidates = Array.from({ length: pairs }, (_, index) => ({
      candidate_id: `two-pole-ct${2 * index + 1}-ct${2 * index + 2}`,
      aggregate_id: `auto-two-pole-ct${2 * index + 1}-ct${2 * index + 2}`,
      name: `Appliance ${index + 1}`, role: "two_pole",
      sources: [{ kind: "channel", channel: 2 * index + 1 }, { kind: "channel", channel: 2 * index + 2 }],
      measurement_method: "two_ct_sum", energy_mode: "consumption",
      recommended_outputs: { watts: true, amps: true, kwh: true },
    }));
    const ids = [...Array.from({ length: 32 }, (_, i) => `report-${i}`), ...candidates.map(c => c.aggregate_id)];
    const nodes = ids.map(aggregate_id => ({
      aggregate: { ...meterConfiguration.configuration.aggregates[0], aggregate_id },
      power_id: `${aggregate_id}-watts`, current_id: `${aggregate_id}-amps`, sources: [],
      power_required: true, current_required: true, energy_required: true,
    }));
    const overlaps = ids.slice(0, 32).flatMap((first_id, i) =>
      ids.slice(i + 1).map(second_id => ({ first_id, second_id, leaf_channels: [1] })));
    const preview = {
      plan_id: "b".repeat(32), source_sha256: "a".repeat(64),
      automatic_candidates: candidates,
      automatic_totals: candidates.map(candidate => ({ candidate, enabled: true, outputs: candidate.recommended_outputs })),
      stale_automatic_total_settings: [],
      configuration_impact: meterConfiguration.configuration_impact,
      graph: { native_visibility: [], ordered_nodes: nodes, leaf_channels: {}, independent_overlap_warnings: overlaps },
    };
    hass.responses.preview_total_graph = preview;
    const configuration = { ...meterConfiguration.configuration,
      channels: Array.from({ length: channels }, (_, index) => ({ ...meterConfiguration.configuration.channels[0]!, channel: index + 1 })),
    };
    await expect(api.previewTotalGraph("meter-1", preview.plan_id, preview.source_sha256, configuration))
      .resolves.toMatchObject({ automatic_candidates: candidates, automatic_totals: preview.automatic_totals });
  });

  it("rejects malformed total sources, outputs, capabilities, and intent", async () => {
    const hass = new FakeHass(); const api = new HelperApi(hass, "entry-1");
    const config = meterInventory.configuration;
    for (const source of [{ kind: "native_total", source_id: "overall", power_id: "injected" }, { kind: "native_total", source_id: "unknown" }, { kind: "unexpected", channel: 1 }, { kind: "channel", channel: true }]) {
      hass.responses.get_meter_configuration = { ...meterInventory, configuration: { ...config, aggregates: [{ ...config.aggregates[0], sources: [source] }] } };
      await expect(api.getMeterConfiguration("meter-1")).rejects.toThrow("get_meter_configuration");
    }
    for (const invalid of [
      { ...meterInventory, capabilities: { ...meterConfiguration.capabilities, native_totals_writable: undefined } },
      { ...meterInventory, configuration: { ...config, default_totals: { overall: { watts: 1, amps: false, kwh: true }, boards: [] } } },
      { ...meterInventory, configuration: { ...config, automatic_totals: [{ candidate_id: "unknown", enabled: true, outputs: { watts: true, amps: false, kwh: true } }] } },
      { ...meterInventory, configuration: { ...config, totals_change_intent: { adopt_managed_totals: 1, legacy_parent_decisions: [] } } },
    ]) { hass.responses.get_meter_configuration = invalid; await expect(api.getMeterConfiguration("meter-1")).rejects.toThrow("get_meter_configuration"); }
  });

  it("rejects malformed full meter configuration nesting before rendering", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const inconsistentReferences = { ...meterInventory.configuration,
      meter: { ...meterInventory.configuration.meter, voltage_layout: "multi_reference" as const, voltage_references: [
        { ...meterInventory.configuration.meter.voltage_references[0]!, group_keys: ["main_1"] },
        { ...meterInventory.configuration.meter.voltage_references[0]!, reference_id: "reference-2", label: "Reference 2", group_keys: ["main_2"] },
      ] } };
    for (const invalid of [
      { ...meterInventory, configuration: { ...meterInventory.configuration, meter: { ...meterInventory.configuration.meter, voltage_layout: "unknown" } } },
      { ...meterInventory, configuration: { ...meterInventory.configuration, meter: { ...meterInventory.configuration.meter, voltage_references: [{ ...meterInventory.configuration.meter.voltage_references[0], gain_voltage: Number.NaN }] } } },
      { ...meterInventory, configuration: { ...meterInventory.configuration, channels: [{ ...meterInventory.configuration.channels[0], role: "invented" }] } },
      { ...meterInventory, configuration: inconsistentReferences,
        configuration_impact: meterConfiguration.configuration_impact,
        voltage_topology: { references: [["main", ["main_1"]], ["reference-2", ["main_2"]]], source: "helper" } },
      { ...meterInventory, configuration: { ...meterInventory.configuration, aggregates: [{ ...meterInventory.configuration.aggregates[0], channels: ["1"] }] } },
      { ...meterInventory, voltage_transformer_catalog: { ...meterConfiguration.voltage_transformer_catalog, presets: [{ ...meterConfiguration.voltage_transformer_catalog.presets[0], default_gain_voltage: "7305" }] } },
      { ...meterInventory, configuration_impact: { enabled_channel_count: 6, numeric_entity_count: -1, text_entity_count: 0, energy_entity_count: 2, approximate_publications_per_second: 43 / 30 } },
      { ...meterInventory, configuration_impact: { enabled_channel_count: 6, numeric_entity_count: 43, text_entity_count: 1, energy_entity_count: 2, approximate_publications_per_second: 44 / 30 } },
    ]) {
      hass.responses.get_meter_configuration = invalid;
      await expect(api.getMeterConfiguration("meter-1")).rejects.toThrow("get_meter_configuration");
    }
  });

  it("requires every full-plan boundary and rejects unsupported nested fields", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const withoutTopology = { ...meterInventory } as Partial<typeof meterInventory>;
    delete withoutTopology.topology;
    for (const invalid of [
      withoutTopology,
      { ...meterInventory, configuration: { ...meterInventory.configuration, aggregates: [{ ...meterInventory.configuration.aggregates[0], channels: [7] }] } },
      { ...meterInventory, configuration: { ...meterInventory.configuration, aggregates: [{ ...meterInventory.configuration.aggregates[0], measurement_method: "two_ct_sum", channels: [1] }] } },
      { ...meterInventory, configuration: { ...meterInventory.configuration, aggregates: [{ ...meterInventory.configuration.aggregates[0], parent_id: "missing" }] } },
      { ...meterInventory, configuration: { ...meterInventory.configuration, meter: { ...meterInventory.configuration.meter, voltage_references: [{ ...meterInventory.configuration.meter.voltage_references[0], group_keys: ["main_1", "main_1"] }] } } },
      { ...meterInventory, voltage_topology: { ...meterConfiguration.voltage_topology, references: [["main", ["main_1"]]] } },
      { ...meterInventory, voltage_transformer_catalog: { ...meterConfiguration.voltage_transformer_catalog, source_ref: "a".repeat(39) } },
      { ...meterInventory, ct_catalog: { ...meterConfiguration.ct_catalog, extra: true } },
    ]) {
      hass.responses.get_meter_configuration = invalid;
      await expect(api.getMeterConfiguration("meter-1")).rejects.toThrow("get_meter_configuration");
    }
    hass.responses.get_ct_inventory = { ...inventory, channels: [{ ...inventory.channels[0], board_revision: "x" }] };
    await expect(api.getCtInventory("meter-1")).rejects.toThrow("get_ct_inventory");
  });

  it("validates structured SPI failure pins without accepting raw diagnostic text", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const failed = { ...transaction, evidence: ["meter_communication_failed"], communication_failed_cs_pins: [0, 16] };
    hass.responses.preview_ct_config = failed;
    await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).resolves.toMatchObject({
      communication_failed_cs_pins: [0, 16],
    });
    for (const pins of [[-1], [64], ["GPIO5"], [1, 1], Array.from({ length: 15 }, (_, i) => i), null]) {
      hass.responses.preview_ct_config = { ...failed, communication_failed_cs_pins: pins };
      await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).rejects.toThrow("preview_ct_config");
    }
    hass.responses.preview_ct_config = { ...failed, evidence: [] };
    await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).rejects.toThrow("preview_ct_config");
  });

  it("requires complete aggregate verification transaction fields", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.preview_ct_config = transaction;
    await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).resolves.toMatchObject({
      purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: true,
    });
    for (const field of ["aggregate_entity_mismatch", "full_meter_configuration_verified"] as const) {
      const invalid = { ...transaction } as Partial<typeof transaction>;
      delete invalid[field]; hass.responses.preview_ct_config = invalid;
      await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).rejects.toThrow("preview_ct_config");
    }
  });

  it("accepts no-op previews and rejects extra nested transaction fields", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.preview_ct_config = { ...transaction, redacted_diff: "" };
    await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).resolves.toMatchObject({ redacted_diff: "" });
    for (const invalid of [
      { ...transaction, changes: [{ key: "channel.1.name", old_value: "CT1", new_value: "Load", extra: true }] },
      { ...transaction, validation_detail: { code: null, reported_error_count: null, reported_warning_count: null, error_record_count: 0, warning_record_count: 0, extra: true } },
      { ...transaction, upload_progress: [{ stage: "uploading", percentage: 65, extra: true }] },
      { ...transaction, upload_progress: [{ stage: "uploading", progress: 65 }] },
    ]) {
      hass.responses.preview_ct_config = invalid;
      await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).rejects.toThrow("preview_ct_config");
    }
  });

  it("fails closed on the exact meter configuration and preview contract", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const configuration = meterConfiguration.configuration;
    const disabled = { ...configuration.channels[0], enabled: false, role: "unused" };
    const invalidConfigurations = [
      { ...configuration, channels: [{ ...configuration.channels[0], enabled: false }, ...configuration.channels.slice(1)] },
      { ...configuration, channels: [{ ...configuration.channels[0], role: "unused" }, ...configuration.channels.slice(1)] },
      { ...configuration, channels: [disabled, ...configuration.channels.slice(1)], aggregates: [{ ...configuration.aggregates[0], channels: [1, 2] }] },
      { ...configuration, aggregates: [{ ...configuration.aggregates[0], aggregate_id: "Main_Load" }] },
    ];
    for (const invalid of invalidConfigurations) {
      hass.responses.get_meter_configuration = { ...meterInventory, configuration: invalid };
      await expect(api.getMeterConfiguration("meter-1")).rejects.toThrow("get_meter_configuration");
    }
    for (const field of ["display_label", "stored_selection_present"] as const) {
      const channel = { ...inventory.channels[0] } as Partial<(typeof inventory.channels)[number]>;
      delete channel[field]; hass.responses.get_ct_inventory = { ...inventory, channels: [channel] };
      await expect(api.getCtInventory("meter-1")).rejects.toThrow("get_ct_inventory");
    }
    for (const invalid of [
      { ...transaction, source_sha256: "z".repeat(64) },
      { ...transaction, validation_detail: undefined },
      { ...transaction, upload_progress: undefined },
      { ...transaction, extra: true },
    ]) {
      hass.responses.preview_ct_config = invalid;
      await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).rejects.toThrow("preview_ct_config");
    }
  });

  it("sends paired selected firmware identifiers without a manifest URL", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");

    await api.setInstallerIntent(1, "wifi", {
      productId: "6chan_energy_meter_1-addon",
      version: "2026.8.0",
    });

    expect(hass.messages).toContainEqual({
      type: "circuitsetup_energy_meter_helper/set_installer_intent",
      entry_id: "entry-1",
      addon_count: 1,
      connection_type: "wifi",
      firmware_product_id: "6chan_energy_meter_1-addon",
      esphome_version: "2026.8.0",
    });
    expect(JSON.stringify(hass.messages)).not.toMatch(/manifest|firmware_url|binary_url/i);
  });

  it("sends a confirmed electrical profile independently of firmware selection", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");

    await api.setInstallerIntent(1, "wifi", null, undefined, "single_phase_230", 50);

    expect(hass.messages.at(-1)).toMatchObject({
      electrical_system: "single_phase_230",
      line_frequency_hz: 50,
    });
  });

  it("sends the attached three-phase profile with an explicit frequency", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");

    await api.setInstallerIntent(1, "wifi", null, undefined, "three_phase", 60);

    expect(hass.messages.at(-1)).toMatchObject({
      electrical_system: "three_phase",
      line_frequency_hz: 60,
    });
  });

  it("omits both firmware identifiers without a catalog selection", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");

    await api.setInstallerIntent(1, "wifi", null);

    expect(hass.messages.at(-1)).toEqual({
      type: "circuitsetup_energy_meter_helper/set_installer_intent",
      entry_id: "entry-1",
      addon_count: 1,
      connection_type: "wifi",
    });
  });

  it("sends per-board package choices through installer and review requests", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const packageOptions = {
      power_quality: [true, false],
      status_fields: [false, true],
    };

    await api.setInstallerIntent(1, "wifi", null, packageOptions);
    await api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [], packageOptions);
    await api.previewCalibratedGains("session-1", "1".repeat(32), [], packageOptions);

    expect(hass.messages).toEqual([
      expect.objectContaining({ type: "circuitsetup_energy_meter_helper/set_installer_intent", ...packageOptions }),
      expect.objectContaining({ type: "circuitsetup_energy_meter_helper/preview_ct_config", package_options: packageOptions }),
      expect.objectContaining({ type: "circuitsetup_energy_meter_helper/preview_calibrated_gains", package_options: packageOptions }),
    ]);
  });

  it("accepts current per-board package state only when it matches topology", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.get_topology = {
      topology,
      package_options: { power_quality: [false], status_fields: [true] },
    };

    await expect(api.getTopology("meter-1")).resolves.toMatchObject({
      package_options: { power_quality: [false], status_fields: [true] },
    });

    hass.responses.get_topology = {
      topology,
      package_options: { power_quality: [false, true], status_fields: [true] },
    };
    await expect(api.getTopology("meter-1")).rejects.toThrow("get_topology");
  });

  it("loads the authoritative active work for one device", async () => {
    const hass = new FakeHass();
    const activeTransaction = {
      ...transaction,
      changes: [{ key: "channel.1.name", old_value: "CT1", new_value: "Main load" }],
    };
    hass.responses.get_active_work = {
      session,
      transaction: activeTransaction,
      verified_calibration: restart,
    };
    const api = new HelperApi(hass, "entry-1");

    const active = await api.getActiveWork("meter-1", topology);

    expect(active).toEqual({ session, transaction: activeTransaction, verified_calibration: restart });
    expect(hass.messages).toEqual([{
      type: "circuitsetup_energy_meter_helper/get_active_work",
      entry_id: "entry-1",
      device_id: "meter-1",
    }]);

    for (const invalid of [
      { session: null, transaction: null, verified_calibration: null,
        changes: [{ key: "channel.1.name", old_value: "CT1", new_value: "Main load" }] },
      { session: null, transaction: { ...activeTransaction,
        nested: { changes: [{ key: "channel.1.name", old_value: "CT1", new_value: "Main load" }] } },
      verified_calibration: null },
    ]) {
      hass.responses.get_active_work = invalid;
      await expect(api.getActiveWork("meter-1", topology)).rejects.toThrow("private field key refused");
    }
  });

  it("accepts verification-only recovered installation status", async () => {
    const hass = new FakeHass();
    const recovered = { ...transaction, state: "install_confirmation_required", changes: [], redacted_diff: "",
      progress: ["ota_attempted"], evidence: ["upload_outcome_unknown"], rollback_available: false };
    hass.responses.get_active_work = { session: null, transaction: recovered, verified_calibration: null };
    const active = await new HelperApi(hass, "entry-1").getActiveWork("meter-1", topology);
    expect(active.transaction).toEqual(recovered);
  });

  it("sends the exact Task 19 command identifiers and confirmation handles", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const hash = "a".repeat(64);

    await api.setupStatus();
    await api.listMeters();
    await api.getTopology("meter-1");
    await api.getCtInventory("meter-1");
    await api.setInstallerIntent(6, "ethernet_waveshare", null);
    await api.rescan();
    await api.adoptDevice("meter-1");
    await api.previewCtConfig("meter-1", "plan-1", hash, [
      {
        channel: 42,
        name: "Workshop",
        model_id: "custom",
        reporting_multiplier: 2,
        custom_gain_ct: 32000,
        custom_label: "Clamp",
        burden_output_acknowledged: true,
      },
    ]);
    await api.applyCtConfig("meter-1", "tx-1", hash);
    await api.compileCtConfig("meter-1", "tx-1", hash);
    await api.installCtConfig("meter-1", "tx-1", hash);
    await api.abandonCtConfig("meter-1", "tx-1", hash);
    await api.rollbackCtConfig("meter-1", "tx-1", hash);
    await api.startSession("meter-1");
    await api.getSession("session-1");
    await api.acknowledgeSafety("session-1");
    hass.responses.check_stability = { ...stability, target_id: "42" };
    await api.checkStability("session-1", "current", "42");
    await api.checkOffsetReadiness("session-1", 0, 1);
    await api.calibrateOffset("session-1", 0, 1, true, false);
    await api.skipOffsetCalibration("session-1");
    hass.responses.check_stability = {
      target: "voltage", target_id: "addon6", stable: true,
      windows: Array.from({ length: 3 }, () => ({ samples: [120], mean: 120,
        standard_deviation: 0, range_percent: 0 })),
    };
    await api.checkStability("session-1", "voltage", "addon6");
    hass.responses.calibrate_voltage = [
      { ...calibration, group_key: "addon6_1", phase: null, changed_channels: [37, 38, 39],
        before_values: [120, 120, 120], after_values: [120, 120, 120], error_percent_values: [0, 0, 0],
        gain_evidence: gainEvidence("addon6_1", "voltage", 120) },
      { ...calibration, group_key: "addon6_2", phase: null, changed_channels: [40, 41, 42],
        before_values: [120, 120, 120], after_values: [120, 120, 120], error_percent_values: [0, 0, 0],
        gain_evidence: gainEvidence("addon6_2", "voltage", 120) },
    ];
    await api.calibrateVoltage("session-1", "addon6", 120, true);
    await api.calibrateCurrent("session-1", [{ channel: 42, reference: 25, reporting_multiplier: 1 }], true,
      [{ channel: 42, reporting_multiplier: 1 }]);
    await api.restartAndVerify("session-1", topology);
    await api.completeCalibrationWithoutChanges("session-1");
    await api.previewCalibratedGains("session-1", "1".repeat(32), [{
      channel: 1, name: "Mains", model_id: "cs-ct-200a", reporting_multiplier: 2,
    }]);
    hass.responses.clear_calibration_flash = {
      ...restart,
      source_authority: "configuration",
      source_handoff_available: false,
      source_handoff_transaction_id: "2".repeat(32),
      source_handoff_firmware_installed: true,
    };
    await api.clearCalibrationFlash(
      "session-1", "1".repeat(32), "2".repeat(32), topology,
    );
    await api.cancelSession("session-1");
    await api.getDiagnosticsSummary();
    await api.subscribeSetup(() => undefined);
    await api.subscribeConfigTransaction("meter-1", "tx-1", hash, () => undefined);
    await api.subscribeSession("session-1", () => undefined);

    expect(hass.messages.map((message) => message.type)).toEqual([
      "circuitsetup_energy_meter_helper/setup_status",
      "circuitsetup_energy_meter_helper/list_meters",
      "circuitsetup_energy_meter_helper/get_topology",
      "circuitsetup_energy_meter_helper/get_ct_inventory",
      "circuitsetup_energy_meter_helper/set_installer_intent",
      "circuitsetup_energy_meter_helper/rescan",
      "circuitsetup_energy_meter_helper/adopt_device",
      "circuitsetup_energy_meter_helper/preview_ct_config",
      "circuitsetup_energy_meter_helper/apply_ct_config",
      "circuitsetup_energy_meter_helper/compile_ct_config",
      "circuitsetup_energy_meter_helper/install_ct_config",
      "circuitsetup_energy_meter_helper/abandon_ct_config",
      "circuitsetup_energy_meter_helper/rollback_ct_config",
      "circuitsetup_energy_meter_helper/start_session",
      "circuitsetup_energy_meter_helper/get_session",
      "circuitsetup_energy_meter_helper/acknowledge_safety",
      "circuitsetup_energy_meter_helper/check_stability",
      "circuitsetup_energy_meter_helper/check_offset_readiness",
      "circuitsetup_energy_meter_helper/calibrate_offset",
      "circuitsetup_energy_meter_helper/skip_offset_calibration",
      "circuitsetup_energy_meter_helper/check_stability",
      "circuitsetup_energy_meter_helper/calibrate_voltage",
      "circuitsetup_energy_meter_helper/calibrate_current",
      "circuitsetup_energy_meter_helper/restart_and_verify",
      "circuitsetup_energy_meter_helper/complete_calibration_without_changes",
      "circuitsetup_energy_meter_helper/preview_calibrated_gains",
      "circuitsetup_energy_meter_helper/clear_calibration_flash",
      "circuitsetup_energy_meter_helper/cancel_session",
      "circuitsetup_energy_meter_helper/get_diagnostics_summary",
      "circuitsetup_energy_meter_helper/subscribe_setup",
      "circuitsetup_energy_meter_helper/subscribe_config_transaction",
      "circuitsetup_energy_meter_helper/subscribe_session",
    ]);
    expect(hass.messages.find((message) => String(message.type).endsWith("preview_calibrated_gains")))
      .toMatchObject({ changes: [{ channel: 1, name: "Mains", model_id: "cs-ct-200a", reporting_multiplier: 2 }] });
    expect(hass.messages.find((message) => String(message.type).endsWith("calibrate_current")))
      .toMatchObject({ pending_multipliers: [{ channel: 42, reporting_multiplier: 1 }] });
    expect(hass.messages.find((message) => String(message.type).endsWith("check_stability")
      && message.target === "voltage"))
      .toEqual({ type: "circuitsetup_energy_meter_helper/check_stability", entry_id: "entry-1",
        session_id: "session-1", target: "voltage", target_id: "addon6" });
    expect(hass.messages.find((message) => String(message.type).endsWith("calibrate_voltage")))
      .toEqual({ type: "circuitsetup_energy_meter_helper/calibrate_voltage", entry_id: "entry-1",
        session_id: "session-1", reference_id: "addon6", reference_voltage: 120, confirm_iteration: true });
    expect(hass.messages[7]).toEqual({
      type: "circuitsetup_energy_meter_helper/preview_ct_config",
      entry_id: "entry-1",
      device_id: "meter-1",
      plan_id: "plan-1",
      source_sha256: hash,
      changes: [
        {
          channel: 42,
          name: "Workshop",
          model_id: "custom",
          reporting_multiplier: 2,
          custom_gain_ct: 32000,
          custom_label: "Clamp",
          burden_output_acknowledged: true,
        },
      ],
    });
    expect(hass.messages.find((message) => String(message.type).endsWith("/calibrate_current"))).toMatchObject({
      references: [{ channel: 42, reference: 25, reporting_multiplier: 1 }],
    });
    expect(hass.messages.find((message) => String(message.type).endsWith("/calibrate_offset"))).toMatchObject({
      preparation_acknowledged: true,
    });
  });

  it.each([0, 5, 6])("accepts readiness with %i enabled current sensors and requires all voltage roles", async count => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const voltages = readiness.entities.filter(entity => entity.quantity === "voltage");
    const current = readiness.entities.filter(entity => entity.quantity === "current");
    const currents = current.slice(0, count);
    hass.responses.check_offset_readiness = { ...readiness, entities: [...voltages, ...currents] };
    await expect(api.checkOffsetReadiness("session-1", 0, 1)).resolves.toMatchObject({ ready: true, entities: [...voltages, ...currents] });
    for (const invalid of [
      [...voltages.slice(1), ...currents],
      [...voltages, current[0]!, current[0]!],
      [...voltages, { ...current[0]!, role: "ct7.current_sensor" }],
    ]) {
      hass.responses.check_offset_readiness = { ...readiness, entities: invalid };
      await expect(api.checkOffsetReadiness("session-1", 0, 1)).rejects.toThrow("check_offset_readiness");
    }
  });

  it("rejects malformed offset session, readiness, and calibration payloads", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.get_session = { ...session, offset_capability: { status: "invalid", repair_reason: null } };
    await expect(api.getSession("session-1")).rejects.toThrow("get_session");
    hass.responses.check_offset_readiness = { ...readiness, ready: false };
    await expect(api.checkOffsetReadiness("session-1", 0, 1)).rejects.toThrow("check_offset_readiness");
    hass.responses.check_offset_readiness = { ...readiness, ready: false, entities: readiness.entities.map((entity, index) => index === 0
      ? { ...entity, ready: false, reasons: ["voltage is not near zero"] }
      : entity) };
    await expect(api.checkOffsetReadiness("session-1", 0, 1)).rejects.toThrow("check_offset_readiness");
    hass.responses.check_offset_readiness = { ...readiness, entities: readiness.entities.map((entity, index) => index === 0
      ? { ...entity, role: "addon1_1.voltage_a" }
      : entity) };
    await expect(api.checkOffsetReadiness("session-1", 0, 1)).rejects.toThrow("check_offset_readiness");
    hass.responses.check_offset_readiness = { ...readiness, entities: readinessEntities(0, 120) };
    await expect(api.checkOffsetReadiness("session-1", 0, 1)).rejects.toThrow("check_offset_readiness");
    hass.responses.calibrate_offset = { ...offsetResult,
      expected_tables: [["main_1", [[1, -1], [2, -2], [3, 32768]]]] };
    await expect(api.calibrateOffset("session-1", 0, 1, true, false)).rejects.toThrow("calibrate_offset");
  });

  it("accepts Stage 2 present-voltage evidence for the exact requested board", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.check_offset_readiness = { ...readiness, stage: 2, entities: readinessEntities(1, 120),
      saved_offset_sources: [["addon1_1", "configuration"], ["addon1_2", "flash"]] };

    await expect(api.checkOffsetReadiness("session-1", 1, 2)).resolves.toMatchObject({ stage: 2, ready: true });
  });

  it.each([
    [["main_1", "flash"], ["main_1", "unknown"]],
    [["addon1_1", "flash"], ["main_2", "unknown"]],
    [["main_1", "verified"], ["main_2", "unknown"]],
    [["main_1", "flash"]],
  ])("rejects invalid per-chip saved-offset source observations: %j", async (...sources) => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.check_offset_readiness = { ...readiness, saved_offset_sources: sources };
    await expect(api.checkOffsetReadiness("session-1", 0, 1)).rejects.toThrow("check_offset_readiness");
  });

  it("accepts backend-coherent Stage 1 voltage-present failure evidence", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const entities = readinessEntities(0);
    entities[0] = { ...entities[0]!, ready: false, reasons: ["absolute peak exceeds zero_voltage_peak_volts"],
      window: { ...entities[0]!.window!, values: [120, 120, 120], mean: 120, minimum: 120,
        maximum: 120, absolute_peak: 120 } };
    hass.responses.check_offset_readiness = { ...readiness, ready: false, entities,
      reasons: ["main_1.voltage_a: absolute peak exceeds zero_voltage_peak_volts"] };

    await expect(api.checkOffsetReadiness("session-1", 0, 1)).resolves.toMatchObject({ ready: false });
  });

  it("accepts the backend collection-generation failure suffix", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.check_offset_readiness = { ...readiness, ready: false,
      reasons: ["connection generation changed while collecting readiness"] };

    await expect(api.checkOffsetReadiness("session-1", 0, 1)).resolves.toMatchObject({ ready: false });
  });

  it("accepts exact disconnected and gather-failure null windows but rejects invented reasons", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const disconnected = "entity binding is not on the active connection generation";
    hass.responses.check_offset_readiness = { ...readiness, ready: false,
      entities: readiness.entities.map((entity) => ({ ...entity, ready: false, reasons: [disconnected], window: null })),
      reasons: [disconnected] };
    await expect(api.checkOffsetReadiness("session-1", 0, 1)).resolves.toMatchObject({ ready: false });

    const unavailable = "fresh window unavailable: timed out";
    hass.responses.check_offset_readiness = { ...readiness, ready: false,
      entities: readiness.entities.map((entity, index) => index === 0
        ? { ...entity, ready: false, reasons: [unavailable], window: null }
        : entity),
      reasons: [`main_1.voltage_a: ${unavailable}`] };
    await expect(api.checkOffsetReadiness("session-1", 0, 1)).resolves.toMatchObject({ ready: false });

    for (const invented of ["sensor unavailable", "fresh window unavailable: "]) {
      hass.responses.check_offset_readiness = { ...readiness, ready: false,
        entities: readiness.entities.map((entity, index) => index === 0
          ? { ...entity, ready: false, reasons: [invented], window: null }
          : entity),
        reasons: [`main_1.voltage_a: ${invented}`] };
      await expect(api.checkOffsetReadiness("session-1", 0, 1)).rejects.toThrow("check_offset_readiness");
    }
  });

  it("requires an authoritative no-change terminal response for the requested session", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const verified = { ...session, state: "verified" };
    hass.responses.complete_calibration_without_changes = verified;
    await expect(api.completeCalibrationWithoutChanges("session-1")).resolves.toMatchObject({ state: "verified" });
    for (const invalid of [
      { ...verified, session_id: "session-2" },
      { ...verified, state: "ready" },
      { ...verified, has_pending_calibration: true },
    ]) {
      hass.responses.complete_calibration_without_changes = invalid;
      await expect(api.completeCalibrationWithoutChanges("session-1")).rejects.toThrow("complete_calibration_without_changes");
    }
  });

  it("accepts offset-only restart evidence and rejects malformed signed tables", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const offsetOnly = { ...restart, groups: [], source_handoff_available: false, offset_groups: [
      { instance_id: "meter_main1", phase_offsets: [[1, -1], [2, -2], [3, -3]] },
    ] };
    hass.responses.restart_and_verify = offsetOnly;
    await expect(api.restartAndVerify("session-1", topology)).resolves.toMatchObject({ groups: [], offset_groups: offsetOnly.offset_groups });
    hass.responses.restart_and_verify = { ...offsetOnly,
      offset_groups: [{ instance_id: "meter_main1", phase_offsets: [[1, -1], [2, -2], [3, 32768]] }] };
    await expect(api.restartAndVerify("session-1", topology)).rejects.toThrow("restart_and_verify");
  });

  it("accepts flash-backed mixed calibration and rejects YAML handoff capability", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const mixed = { ...restart, source_handoff_available: false, offset_groups: [
      { instance_id: "meter_main1", phase_offsets: [[1, -1], [2, -2], [3, -3]] },
    ] };
    hass.responses.restart_and_verify = mixed;
    await expect(api.restartAndVerify("session-1", topology)).resolves.toMatchObject({
      source_authority: "saved_flash", source_handoff_available: false,
    });

    hass.responses.restart_and_verify = { ...mixed, source_handoff_available: true };
    await expect(api.restartAndVerify("session-1", topology)).rejects.toThrow("restart_and_verify");
  });

  it("refuses recursively nested browser payload fields that may contain secrets", () => {
    expect(() => HelperApi.assertPublicPayload({ raw_gain_ct: 27518 })).not.toThrow();
    expect(() => HelperApi.assertPublicPayload({ raw_gain_ct_secret: "no" })).toThrow(
      "private field",
    );
    expect(() => HelperApi.assertPublicPayload({ raw_gain_ct_debug: "no" })).toThrow(
      "private field",
    );
    expect(() =>
      HelperApi.assertPublicPayload({
        safe: [{ nested: { api_key: "must never render" } }],
      }),
    ).toThrow("private field");
    for (const key of ["raw", "raw_log", "raw_logs"]) {
      expect(() => HelperApi.assertPublicPayload({ [key]: ["line"] })).toThrow(
        "private field",
      );
    }
    expect(() => HelperApi.assertPublicPayload({ nested: { wifi_password: "no" } })).toThrow(
      "private field",
    );
    expect(() => HelperApi.assertPublicPayload({ ssid: "private network" })).toThrow("private field");
    expect(() => HelperApi.assertPublicPayload({ nested: { credentials: { token: "no" } } })).toThrow("private field");
    expect(() => HelperApi.assertPublicPayload({ authentication_token_value: "no" })).toThrow(
      "private field",
    );
    for (const hostile of ["safe\tlabel", "line one\nline two", "safe\u001b[31mred", "safe\u0085next", "password=secret"]) {
      expect(() => HelperApi.assertPublicPayload({ detail: hostile })).toThrow("unsafe string");
    }
    expect(() => HelperApi.assertPublicPayload({ detail: "ordinary safe whitespace" })).not.toThrow();
    expect(() => HelperApi.assertPublicPayload({ redacted_diff: "- old\n+ new" })).not.toThrow();
    expect(() => HelperApi.assertPublicPayload({ redacted_diff:
      "-  password: [redacted]\n   ssid: [redacted]\n-    Authorization: [redacted]\n+    Cookie: [redacted]\n-  source: [redacted]" })).not.toThrow();
    for (const unsafe of [
      "-  password: visible",
      "-  ssid: HomeNetwork",
      "-    Authorization: BearerVisible",
      "-    Cookie: session=visible",
      "-  source: https://alice:visible@example.invalid/repo",
      "-  password: [redacted]\npass\nword=visible",
    ]) expect(() => HelperApi.assertPublicPayload({ redacted_diff: unsafe })).toThrow("unsafe string");
    for (const key of ["safe\tkey", "api\tkey", "safe\nkey", "x".repeat(257)]) {
      expect(() => HelperApi.assertPublicPayload({ evidence: [{ [key]: "value" }] })).toThrow();
    }
  });

  it("rejects impossible stability statistics and rendered collection sizes", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    for (const window of [
      { samples: Array(101).fill(1), mean: 1, standard_deviation: 0, range_percent: 0 },
      { samples: [1, 1, 1], mean: 2, standard_deviation: 0, range_percent: 0 },
      { samples: [1, 2, 3], mean: 2, standard_deviation: 0, range_percent: 100 },
      { samples: [1, 2, 3], mean: 2, standard_deviation: Math.sqrt(2 / 3), range_percent: 1 },
    ]) {
      hass.responses.check_stability = { ...stability, windows: [window] };
      await expect(api.checkStability("session-1", "current", "1")).rejects.toThrow();
    }
    hass.responses.check_stability = { ...stability, target: "voltage", target_id: "meter_main1" };
    await expect(api.checkStability("session-1", "voltage", "meter_main1")).rejects.toThrow("check_stability");
    hass.responses.get_diagnostics_summary = { values: Array(101).fill(1) };
    await expect(api.getDiagnosticsSummary()).rejects.toThrow("collection");
  });

  it("rejects cross-inconsistent calibration arrays and restart groups", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    for (const invalid of [
      { ...calibration, changed_channels: [1, 2, 3, 4], before_values: [1, 2, 3, 4], after_values: [1, 2, 3, 4], error_percent_values: [0, 0, 0, 0] },
      { ...calibration, before_values: [5500, 5501] },
      { ...calibration, state: "indeterminate", after_values: [5520], error_percent_values: [] },
      { ...calibration, iteration: 4 },
    ]) {
      hass.responses.calibrate_current = invalid;
      await expect(api.calibrateCurrent("session-1", [{ channel: 1, reference: 5, reporting_multiplier: 1 }], true)).rejects.toThrow("calibrate_current");
    }
    hass.responses.restart_and_verify = {
      ...restart,
      topology_addon_count: 6,
      groups: Array.from({ length: 15 }, (_, index) => ({
        instance_id: `group-${index}`,
        phase_gains: [[7305, 5500], [7305, 5500], [7305, 5500]],
      })),
    };
    await expect(api.restartAndVerify("session-1", { ...topology, addon_count: 6, board_count: 7,
      ct_count: 42, group_count: 14 })).rejects.toThrow("restart_and_verify");
  });

  it("accepts only coherent restart source handoff identity pairs", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.restart_and_verify = {
      ...restart,
      config_filename: null,
      config_sha256: null,
      source_handoff_available: false,
    };
    await expect(api.restartAndVerify("session-1", topology)).resolves.toMatchObject({
      config_filename: null,
      config_sha256: null,
      source_handoff_available: false,
    });
    for (const invalid of [
      { config_filename: "meter.yaml", config_sha256: null, source_handoff_available: false },
      { config_filename: null, config_sha256: "a".repeat(64), source_handoff_available: false },
      { config_filename: "meter.yaml", config_sha256: "a".repeat(64), source_handoff_available: false },
      { config_filename: null, config_sha256: null, source_handoff_available: true },
    ]) {
      hass.responses.restart_and_verify = { ...restart, ...invalid };
      await expect(api.restartAndVerify("session-1", topology)).rejects.toThrow("restart_and_verify");
    }
  });

  it("accepts only supported current reporting multipliers", async () => {
    const api = new HelperApi(new FakeHass(), "entry-1");
    for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, 0, 0.5, 3, 16]) {
      await expect(api.calibrateCurrent("session-1", [{ channel: 1, reference: 5, reporting_multiplier: invalid }], true)).rejects.toThrow(
        "references",
      );
    }
    await expect(api.calibrateCurrent(
      "session-1",
      [{ channel: 1, reference: 5, reporting_multiplier: 1 }],
      true,
      [{ channel: 1, reporting_multiplier: 3 }],
    )).rejects.toThrow("references");
  });

  it("accepts the exact canonical change DTO without allowing legacy or generic keys", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.preview_ct_config = sanitizerContract.sanitized;
    await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).resolves.toMatchObject({
      changes: [{ key: "channel.42.current_gain" }],
    });
    expect(() => HelperApi.assertPublicPayload({ key: "generic-provider-key" })).toThrow("private field");
    expect(() => HelperApi.assertPublicPayload({ changes: [{ key: "current_cal_ct42", new_value: "x" }] })).toThrow("private field");
    for (const invalid of [
      { ...transaction, changes: [[{ key: "current_cal_ct42", old_value: null, new_value: "x" }]] },
      { ...transaction, changes: [{ nested: { key: "current_cal_ct42" } }] },
      { ...transaction, changes: { key: "current_cal_ct42" } },
    ]) {
      hass.responses.preview_ct_config = invalid;
      await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).rejects.toThrow();
    }
    hass.responses.get_diagnostics_summary = { changes: { key: "current_cal_ct42" } };
    await expect(api.getDiagnosticsSummary()).rejects.toThrow("private field");
    hass.responses.preview_ct_config = { ...transaction, changes: [{ key: "logger", old_value: null, new_value: "x" }] };
    await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).rejects.toThrow("preview_ct_config");
  });

  it("accepts canonical optional-package change keys and rejects legacy shapes", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.preview_ct_config = {
      ...transaction,
      changes: [
        { key: "package.main.power_quality", old_value: "disabled", new_value: "enabled" },
        { key: "package.addon6.status_fields", old_value: "enabled", new_value: "disabled" },
        { key: "calibration.offset_calibration", old_value: "false", new_value: "true" },
      ],
    };

    await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).resolves.toMatchObject({
      changes: [
        { key: "package.main.power_quality" },
        { key: "package.addon6.status_fields" },
        { key: "calibration.offset_calibration" },
      ],
    });
    hass.responses.preview_ct_config = {
      ...transaction,
      changes: [{ key: "power_quality_addon7", old_value: "disabled", new_value: "enabled" }],
    };
    await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).rejects.toThrow("preview_ct_config");
  });

  it("binds stability and calibration results to the exact request identity and outcome", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    for (const invalid of [
      { ...stability, target: "voltage" },
      { ...stability, target_id: "2" },
    ]) {
      hass.responses.check_stability = invalid;
      await expect(api.checkStability("session-1", "current", "1")).rejects.toThrow("check_stability");
    }
    const calibrateCurrent = api.calibrateCurrent as unknown as (
      sessionId: string, references: Array<{ channel: number; reference: number; reporting_multiplier: number }>, confirm: boolean,
    ) => Promise<unknown>;
    for (const invalid of [
      { ...calibration, group_key: "main_2" },
      { ...calibration, phase: "B" },
      { ...calibration, changed_channels: [2] },
      { ...calibration, retry_allowed: true },
      { ...calibration, error_percent_values: [2] },
      { ...calibration, state: "result_outside_tolerance", error_percent_values: [0] },
      { ...calibration, gain_evidence: {} },
      { ...calibration, gain_evidence: { ...calibration.gain_evidence, instance_id: "meter_main2" } },
      { ...calibration, gain_evidence: { ...calibration.gain_evidence, phases: calibration.gain_evidence.phases.slice(0, 2) } },
      { ...calibration, gain_evidence: { ...calibration.gain_evidence, phases: calibration.gain_evidence.phases.map((phase, index) => index === 1 ? { ...phase, new_current_gain: 28000 } : phase) } },
      { ...calibration, gain_evidence: { ...calibration.gain_evidence, phases: calibration.gain_evidence.phases.map((phase, index) => index === 0 ? { ...phase, old_voltage_gain: 0 } : phase) } },
      { ...calibration, gain_evidence: { ...calibration.gain_evidence, phases: calibration.gain_evidence.phases.map((phase, index) => index === 0 ? { ...phase, new_voltage_gain: 65536 } : phase) } },
      { ...calibration, gain_evidence: { ...calibration.gain_evidence, phases: calibration.gain_evidence.phases.map((phase, index) => index === 0 ? { ...phase, new_current_gain: 70000 } : phase) } },
      { ...calibration, gain_evidence: { ...calibration.gain_evidence, flash_saved: false } },
      { ...calibration, gain_evidence: { ...calibration.gain_evidence, register_mismatch_phases: ["A"] } },
      { ...calibration, gain_evidence: { ...calibration.gain_evidence, calibration_disabled: true } },
      { ...calibration, gain_evidence: { ...calibration.gain_evidence, matching_lines: Array(101).fill("line") } },
      { ...calibration, gain_evidence: { ...calibration.gain_evidence, matching_lines: [] } },
      { ...calibration, state: "indeterminate", after_values: [], error_percent_values: [], gain_evidence: calibration.gain_evidence },
    ]) {
      hass.responses.calibrate_current = invalid;
      await expect(calibrateCurrent("session-1", [{ channel: 1, reference: 5, reporting_multiplier: 1 }], true)).rejects.toThrow();
    }
    hass.responses.calibrate_current = { ...calibration, state: "result_outside_tolerance",
      after_values: [5.1], error_percent_values: [2], retry_allowed: true };
    await expect(calibrateCurrent("session-1", [{ channel: 1, reference: 5, reporting_multiplier: 1 }], true)).resolves.toMatchObject({ retry_allowed: true });
    hass.responses.calibrate_current = { ...calibration, gain_evidence: gainEvidence("meter_main1", "current", 2.5) };
    await expect(api.calibrateCurrent("session-1", [{ channel: 1, reference: 5, reporting_multiplier: 2 }], true)).resolves.toMatchObject({ state: "applied_pending_restart_verification" });
  });

  it("requires authoritative topology evidence and restart identity matching that topology", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    for (const evidence of [[], [{ source: "dashboard_import", addon_count: 0, detail: "Import hint" }]]) {
      hass.responses.get_topology = { ...topology, evidence };
      await expect(api.getTopology("meter-1")).rejects.toThrow("get_topology");
    }
    const restartAndVerify = api.restartAndVerify as unknown as (
      sessionId: string, expected: typeof topology,
    ) => Promise<unknown>;
    for (const invalid of [
      { ...restart, mac: "AA:BB:CC:DD:EE:FF" },
      { ...restart, config_sha256: "z".repeat(64) },
      { ...restart, verification_id: "verify-1" },
      { ...restart, topology_project_name: "circuitsetup.6c-energy-meter-1-addon" },
      { ...restart, topology_connection_type: "ethernet_lilygo" },
      { ...restart, groups: [{ ...restart.groups[0], instance_id: "addon1_1" }] },
    ]) {
      hass.responses.restart_and_verify = invalid;
      await expect(restartAndVerify("session-1", topology)).rejects.toThrow("restart_and_verify");
    }
  });

  it("rejects impossible topology counts and bounded collections before rendering", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    for (const invalid of [
      { ...topology, addon_count: 7, board_count: 8, ct_count: 48, group_count: 16 },
      { ...topology, board_count: 8 },
      { ...topology, ct_count: 48 },
      { ...topology, group_count: 16 },
    ]) {
      hass.responses.get_topology = invalid;
      await expect(api.getTopology("meter-1")).rejects.toThrow("get_topology");
    }
    hass.responses.get_topology = {
      ...topology,
      evidence: Array.from({ length: 6 }, () => topology.evidence[0]),
    };
    await expect(api.getTopology("meter-1")).rejects.toThrow("get_topology");

    const channel = inventory.channels[0]!;
    hass.responses.get_ct_inventory = {
      ...inventory,
      channels: Array.from({ length: 43 }, (_, index) => ({
        ...channel,
        channel: index + 1,
        address: { ...channel.address, channel: index + 1 },
      })),
    };
    await expect(api.getCtInventory("meter-1")).rejects.toThrow("get_ct_inventory");
  });

  it("fails closed on command-specific shapes and enums before returning data", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.setup_status = { state: "invented", devices: [] };
    await expect(api.setupStatus()).rejects.toThrow("setup_status");
    hass.responses.get_ct_inventory = { ...inventory, channels: [{ ...inventory.channels[0], raw_gain_ct: "5500" }] };
    await expect(api.getCtInventory("meter-1")).rejects.toThrow("get_ct_inventory");
    hass.responses.check_stability = { ...stability, windows: [{ ...stability.windows[0], samples: [1, "bad"] }] };
    await expect(api.checkStability("session-1", "current", "1")).rejects.toThrow("check_stability");
    hass.responses.preview_ct_config = { ...transaction, changes: [{ old_value: "old", new_value: "new" }] };
    await expect(api.previewCtConfig("meter-1", "plan-1", "a".repeat(64), [])).rejects.toThrow("preview_ct_config");
    hass.responses.restart_and_verify = { ...restart, source_authority: "browser_claim" };
    await expect(api.restartAndVerify("session-1", topology)).rejects.toThrow("restart_and_verify");
  });

  it("accepts nullable bound devices and rejects non-string bindings", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.setup_status = { state: "device_discovered", devices: [device], bound_device_id: null };
    await expect(api.setupStatus()).resolves.toMatchObject({ bound_device_id: null });
    hass.responses.setup_status = { state: "device_discovered", devices: [device], bound_device_id: "meter-1" };
    await expect(api.setupStatus()).resolves.toMatchObject({ bound_device_id: "meter-1" });
    hass.responses.setup_status = { state: "device_discovered", devices: [device], bound_device_id: 1 };
    await expect(api.setupStatus()).rejects.toThrow("setup_status");
  });

  it("accepts every backend preflight issue code", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    hass.responses.start_session = {
      ...session,
      state: "preflight_failed",
      preflight: {
        issues: ["count_mismatch", "invalid_kind"].map((code) => ({ code, role: "meter", detail: "blocked" })),
        zeroed_roles: [],
      },
    };

    await expect(api.startSession("meter-1")).resolves.toMatchObject({ state: "preflight_failed" });
  });

  it("validates subscription events before invoking browser state callbacks", async () => {
    const hass = new FakeHass();
    const api = new HelperApi(hass, "entry-1");
    const received: unknown[] = [];
    await api.subscribeSetup((value) => received.push(value));
    expect(() => hass.callbacks[0]?.({ state: "failed", devices: [{ ...device, title: "bad\nline" }] })).toThrow("unsafe string");
    expect(() => hass.callbacks[0]?.({ state: "failed", devices: [], changes: [{ key: "current_cal_ct42" }] })).toThrow("private field");
    expect(received).toEqual([]);
    hass.callbacks[0]?.({ state: "device_discovered", devices: [device] });
    expect(received).toHaveLength(1);

    await api.subscribeConfigTransaction("meter-1", "tx-1", "a".repeat(64), (value) => received.push(value));
    expect(() => hass.callbacks[1]?.({ ...transaction, state: "invented" })).toThrow("subscribe_config_transaction");
    expect(() => hass.callbacks[1]?.({ ...transaction, changes: [[{ key: "current_cal_ct42" }]] })).toThrow("private field");
    hass.callbacks[1]?.(sanitizerContract.sanitized as never);
    await api.subscribeSession("session-1", (value) => received.push(value));
    expect(() => hass.callbacks[2]?.({ ...session, preflight: { issues: [{ code: "invented", role: "meter", detail: "bad" }], zeroed_roles: [] } })).toThrow("subscribe_session");
    expect(received).toHaveLength(2);
  });
});

it("validates optional server import provenance", async () => {
  const hass = new FakeHass();
  const api = new HelperApi(hass, "helper");
  for (const imported of [true, false]) {
    hass.responses.adopt_device = { device_id: "meter-1", configuration: "meter.yaml", imported };
    expect((await api.adoptDevice("meter-1")).imported).toBe(imported);
  }
  hass.responses.adopt_device = { device_id: "meter-1", configuration: "meter.yaml", imported: "true" };
  await expect(api.adoptDevice("meter-1")).rejects.toThrow("response is invalid");
  hass.responses.adopt_device = { device_id: "meter-1", configuration: "meter.yaml" };
  expect((await api.adoptDevice("meter-1")).imported).toBeUndefined();
});

it("requires adoption to match the requested device and source mode", async () => {
  const hass = new FakeHass();
  const api = new HelperApi(hass, "helper");
  hass.responses.adopt_device = { device_id: "meter-2", configuration: "meter.yaml", imported: false };
  await expect(api.adoptDevice("meter-1")).rejects.toThrow("response is invalid");
  hass.responses.adopt_device = { device_id: "meter-1", configuration: null, imported: false };
  await expect(api.adoptDevice("meter-1")).rejects.toThrow("response is invalid");
  await expect(api.adoptDevice("meter-1", true)).resolves.toEqual(hass.responses.adopt_device);
  hass.responses.adopt_device = { device_id: "meter-1", configuration: "meter.yaml", imported: true };
  await expect(api.adoptDevice("meter-1", true)).rejects.toThrow("response is invalid");
});
