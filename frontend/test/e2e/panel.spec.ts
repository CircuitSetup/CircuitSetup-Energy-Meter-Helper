import { expect, test, type Page } from "@playwright/test";
import sanitizerContract from "../../../tests/fixtures/task20_sanitized_change.json" with { type: "json" };
import type { MeterConfiguration, MeterConfigurationRequest, OffsetBoardStatus, RestartVerificationResult, SessionStatus, TotalGraphPreview } from "../../src/types";

type Frame = Record<string, unknown> & { id?: number; type: string; response?: unknown };
type Outcome = "success" | "collision" | "validation" | "compile";
type Calibration = "main-success" | "addon-indeterminate" | undefined;
type Scenario = "single-phase-pq" | "existing-inspection" | "calibration-unavailable" | "calibration-missing" | undefined;
type ExistingOutcome = "success" | "inspect-stale" | "adopt-busy";
type SourceMode = "helper" | "legacy" | "runtime";
const pageErrors = new WeakMap<Page, string[]>();
const consoleErrors = new WeakMap<Page, string[]>();
const fixtureRequests = new WeakMap<Page, Set<Promise<unknown>>>();
test.beforeEach(({ page }) => {
  fixtureRequests.set(page, new Set());
  const errors: string[] = []; pageErrors.set(page, errors);
  const consoleMessages: string[] = []; consoleErrors.set(page, consoleMessages);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleMessages.push(`${message.text()} ${JSON.stringify(message.location())}`);
  });
});
test.afterEach(async ({ page }, testInfo) => {
  while (fixtureRequests.get(page)?.size) await Promise.all([...fixtureRequests.get(page)!]);
  const errors = consoleErrors.get(page) ?? [];
  if (errors.length) await testInfo.attach("browser-console-errors", { body: errors.join("\n"), contentType: "text/plain" });
  expect(pageErrors.get(page)).toEqual([]);
});

const hash = "a".repeat(64);
const FIRMWARE_INDEX_URL = "https://circuitsetup.github.io/ESPWebInstaller/manifests/firmware_index.json";
const FIRMWARE_INDEX = [
  { productId: "6chan_energy_meter_main_board", name: "Main board", versions: [{ version: "2026.8.0" }, { version: "2026.7.0" }] },
  { productId: "6chan_energy_meter_1-addon", name: "One add-on", versions: [{ version: "2026.8.0" }, { version: "2026.7.0" }] },
  { productId: "6chan_energy_meter_6-addons_ethernet", name: "Six add-ons LilyGO", versions: [{ version: "2026.8.0" }, { version: "2026.7.0" }] },
  { productId: "6chan_energy_meter_6-addons_ethernet_waveshare", name: "Six add-ons Waveshare", versions: [{ version: "2026.8.0" }, { version: "2026.7.0" }] },
];

async function mockFirmwareIndex(page: Page, index: typeof FIRMWARE_INDEX | null = FIRMWARE_INDEX, requests?: string[]) {
  await page.route(FIRMWARE_INDEX_URL, async (route) => {
    requests?.push(route.request().url());
    await route.fulfill(index === null
      ? { status: 503, contentType: "application/json", body: "[]" }
      : { contentType: "application/json", body: JSON.stringify(index) });
  });
}

function project(addons: number): string {
  return addons ? `circuitsetup.6c-energy-meter-${addons}-addons` : "circuitsetup.6c-energy-meter";
}

function device(addons: number, importable = false, entryId = "meter-1") {
  return { entry_id: entryId, title: "CircuitSetup meter", project_name: project(addons),
    project_version: "2026.8.0", importable, configuration: importable ? null : "meter.yaml" };
}

const CUSTOM_PROJECT = "legacy.custom-meter";

function existingCandidate(entryId = "meter-1") {
  return { entry_id: entryId, title: "Legacy CircuitSetup meter", project_name: CUSTOM_PROJECT,
    project_version: null, compatibility: ["custom_or_older_project"] };
}

function existingDevice(entryId = "meter-1") {
  return { ...device(0, false, entryId), title: "Legacy CircuitSetup meter", project_name: CUSTOM_PROJECT };
}

function topology(addons: number, projectName = project(addons)) {
  const boards = addons + 1;
  return { addon_count: addons, board_count: boards, ct_count: 6 * boards, group_count: 2 * boards,
    connection_type: "wifi", voltage_layout: "two_groups_per_board", project_name: projectName,
    evidence: [{ source: "config_project", addon_count: addons, detail: "Project identity" },
      { source: "config_packages", addon_count: addons, detail: `${boards} board packages` },
      { source: "native_entity_counts", addon_count: addons, detail: `${6 * boards} current sensors` }] };
}

function existingInspection(addons: number, entryId = "meter-1") {
  const boards = addons + 1;
  return { device: existingCandidate(entryId), configuration: "meter.yaml", source_sha256: hash,
    topology: topology(addons, CUSTOM_PROJECT),
    package_options: { power_quality: Array(boards).fill(false), status_fields: Array(boards).fill(false) },
    package_capabilities: Array.from({ length: boards }, (_value, board) => [
      { feature: "power_quality", board_index: board, state: "cannot_safely_manage", reason_code: "unsupported_package_source" },
      { feature: "status_fields", board_index: board, state: "cannot_safely_manage", reason_code: "unsupported_package_source" },
    ]).flat(),
    calibration_preparation: { state: "cannot_safely_manage", reason_code: "calibration_flag_unavailable" } };
}

function inventory(addons: number, scenario: Scenario = undefined) {
  const count = 6 * (addons + 1);
  return { plan_id: `plan-${count}`, source_sha256: hash,
    channels: Array.from({ length: count }, (_, index) => ({
      channel: index + 1, name: `CT${index + 1}`, raw_gain_ct: index === 3 ? 27518 : 5500,
      reporting_multiplier: scenario === "single-phase-pq" && index === 6 ? 4 : 1, selected_model_id: index === 3 ? null : "cs-ct-200a",
      selection_verified_against_config: index !== 3,
      address: { channel: index + 1, board_index: Math.floor(index / 6),
        group_index: Math.floor((index % 6) / 3),
        phase: (["A", "B", "C"] as const)[index % 3] },
      display_label: null, stored_selection_present: false,
    })),
  catalog: { presets: [{ model_id: "cs-ct-200a", label: "CS-CT-200A-333mV", rated_current_a: 60,
      secondary: "333 mV @ 200 A", default_gain_ct: 5500, requires_burden_jumper_cut: false,
      notes: "Use burden at least 1 VA for best accuracy." },
    { model_id: "sct-016", label: "SCT-016", rated_current_a: 120, secondary: "50 mA @ 120 A",
      default_gain_ct: 41787, requires_burden_jumper_cut: true,
      notes: "Review the board burden jumper before use." }],
    source_repository: "CircuitSetup/Expandable-6-Channel-ESP32-Energy-Meter", source_ref: "4d1d14f",
    schema_version: 1 } };
}

function meterConfiguration(backend: MeterConfiguration, addons: number, scenario: Scenario = undefined, mode: SourceMode = "helper") {
  const live = inventory(addons, scenario); const references = Array.from({ length: addons + 1 }, (_, board) => ({
    reference_id: board ? `addon${board}` : "main", label: board ? `Add-on ${board}` : "Main", phase_label: "A/B",
    nominal_voltage_v: 120, transformer_model_id: "default", gain_voltage: 7305,
    group_keys: board ? [`addon${board}_1`, `addon${board}_2`] : ["main_1", "main_2"],
  }));
  const channels = live.channels.map((channel) => ({ channel: channel.channel, enabled: true, name: channel.name,
    model_id: channel.selected_model_id ?? "custom", reporting_multiplier: channel.reporting_multiplier, role: "branch",
    voltage_reference_id: channel.address.board_index ? `addon${channel.address.board_index}` : "main",
    custom_gain_ct: channel.selected_model_id === null ? channel.raw_gain_ct : null,
    custom_label: channel.selected_model_id === null ? channel.name : null,
    burden_output_acknowledged: channel.selected_model_id === null }));
  const singlePhase = scenario === "single-phase-pq";
  const projectName = scenario === "existing-inspection" ? CUSTOM_PROJECT : project(addons);
  const numericEntityCount = live.channels.length * 2 + 2 * (addons + 1) + (singlePhase ? 18 : 0);
  return { plan_id: "b".repeat(32), source_sha256: live.source_sha256, topology: { ...topology(addons, projectName), voltage_layout: "standard" },
    configuration: { meter: { friendly_name: "Energy meter", electrical_system: singlePhase ? "single_phase_230" : "split_phase_120_240", line_frequency_hz: singlePhase ? 50 : 60,
      update_interval_s: 5, voltage_layout: addons ? "multi_reference" : "standard", voltage_references: references.map((reference) => singlePhase ? { ...reference, nominal_voltage_v: 230 } : reference) }, channels,
      default_totals: backend.configuration.default_totals, automatic_totals: [], aggregates: [],
      totals_change_intent: { adopt_managed_totals: false, legacy_parent_decisions: [] },
      power_quality: Array.from({ length: addons + 1 }, (_value, board) => singlePhase && board === 1), status_fields: Array(addons + 1).fill(false), multi_reference_preparation_acknowledged: false },
    capabilities: { configuration_authoritative: mode !== "runtime", native_totals_readable: true,
      native_totals_writable: mode === "helper", managed_automatic_totals: mode === "helper", managed_advanced_totals: mode === "helper", multi_reference: true,
      semantic_source: mode === "legacy" ? "legacy_inferred" : "helper_managed", reason_codes: mode === "legacy" ? ["electrical_profile_requires_confirmation"] : [] },
    voltage_topology: { references: references.map((reference) => [reference.reference_id, reference.group_keys]), source: "legacy" },
    voltage_transformer_catalog: { presets: [{ model_id: "default", label: "Default", primary_nominal_v: 120, secondary_nominal_v: 9, default_gain_voltage: 7305, notes: "Approved" }], source_repository: "CircuitSetup/repo", source_ref: "a".repeat(40), schema_version: 1 },
    ct_catalog: live.catalog, totals: backend.totals, total_details: backend.total_details, warnings: [], configuration_impact: backend.configuration_impact, channels: live.channels, catalog: live.catalog };
}

function transaction(state: string, channel: number, options: { evidence?: string[]; progress?: string[];
  rollback?: boolean; validation?: boolean;
  uploadProgress?: Array<{ stage: string; percentage: number | null }>; verified?: boolean } = {}) {
  return { ...sanitizerContract.sanitized, transaction_id: "b".repeat(32), state, source_sha256: hash,
    changes: [{ key: `channel.${channel}.name`, old_value: `CT${channel}`, new_value: `Load ${channel}` }],
    redacted_diff: `- ct${channel}_name: <redacted>\n+ ct${channel}_name: <redacted>`,
    rollback_available: options.rollback ?? false, evidence: options.evidence ?? [], progress: options.progress ?? [],
    validation_detail: options.validation ? { code: 1, reported_error_count: 1,
      reported_warning_count: 0, error_record_count: 1, warning_record_count: 0 } : null,
    upload_progress: options.uploadProgress ?? [], aggregate_entity_mismatch: false,
    full_meter_configuration_verified: options.verified ?? true,
  };
}

function offsetBoards(addons: number, stageState: "not_started" | "skipped" = "not_started"): OffsetBoardStatus[] {
  return Array.from({ length: addons + 1 }, (_, board_index) => ({ board_index,
    stages: [{ stage: 1, state: stageState }, { stage: 2, state: stageState }] }));
}

function session(state: string, acknowledged: boolean, addons = 0, pending = false,
  offsetState: "not_started" | "skipped" = "not_started", calibrationPlan: "standard" | "full" = "full",
  offsetCapability: "available" | "unavailable" | "invalid" = "available"): SessionStatus {
  return { session_id: "session-1", device_id: "meter-1", state, safety_acknowledged: acknowledged,
    preflight: { issues: [], zeroed_roles: ["main_1.reference_voltage", "ct1.reference_current"] },
    entity_role_counts: {}, offset_capability: { status: offsetCapability, repair_reason: null },
    calibration_plan: calibrationPlan, offset_disposition: offsetState, offset_boards: offsetBoards(addons, offsetState),
    has_pending_calibration: pending, has_pending_gain_calibration: pending };
}

function offsetReadiness(frame: Frame) {
  const board = Number(frame.board_index); const stage = Number(frame.stage) as 1 | 2;
  const voltage = stage === 1 ? 0 : 120;
  const entities = [0, 1].flatMap((groupOffset) => {
    const group = board === 0 ? `main_${groupOffset + 1}` : `addon${board}_${groupOffset + 1}`;
    return [
      ...["a", "b", "c"].map((phase) => ({ role: `${group}.voltage_${phase}`, quantity: "voltage", ready: true, reasons: [],
        window: { values: [voltage, voltage, voltage], received_at: [1, 2, 3], connection_generation: 2,
          mean: voltage, minimum: voltage, maximum: voltage, absolute_peak: voltage, absolute_spread: 0 } })),
      ...[1, 2, 3].map((offset) => ({ role: `ct${board * 6 + groupOffset * 3 + offset}.current_sensor`, quantity: "current", ready: true, reasons: [],
        window: { values: [0, 0, 0], received_at: [1, 2, 3], connection_generation: 2,
          mean: 0, minimum: 0, maximum: 0, absolute_peak: 0, absolute_spread: 0 } })),
    ];
  });
  const saved_offset_sources = [0, 1].map((index) => [
    board === 0 ? `main_${index + 1}` : `addon${board}_${index + 1}`,
    index === 0 ? "flash" : "unknown",
  ]);
  return { stage, ready: true, connection_generation: 2, entities, saved_offset_sources, reasons: [], thresholds: {
    sample_count: 3, zero_voltage_peak_volts: 1, zero_voltage_spread_volts: 0.5,
    zero_current_peak_amps: 0.25, zero_current_spread_amps: 0.1,
    voltage_present_minimum_volts: 90, voltage_present_spread_volts: 2,
  } };
}

function stability(frame: Frame) {
  const target = String(frame.target);
  const targetId = String(frame.target_id);
  const sample = { samples: [5], mean: 5, standard_deviation: 0, range_percent: 0 };
  return { target, target_id: targetId, stable: true, windows: target === "voltage" ? [sample, sample, sample] : [sample] };
}

function gainEvidence(instanceId: string, reference: number, phase: string) {
  return { connection_generation: 2, operation_sequence: 7, instance_id: instanceId,
    phases: ["A", "B", "C"].map((item) => ({ phase: item, measured_voltage: 120, measured_current: 5,
      reference_voltage: 0, reference_current: item === phase ? reference : 0,
      old_voltage_gain: 7305, new_voltage_gain: 7305, old_current_gain: 27518,
      new_current_gain: item === phase ? 28000 : 27518 })), flash_saved: true,
    register_mismatch_phases: [], calibration_disabled: false,
    matching_lines: ["[CALIBRATION] parsed gain and flash acknowledgement"] };
}

function restart(addons: number): RestartVerificationResult {
  const groups = Array.from({ length: 2 * (addons + 1) }, (_, index) => {
    const board = Math.floor(index / 2); const group = index % 2 + 1;
    return { instance_id: board ? `addon${board}_${group}` : `meter_main${group}`,
      phase_gains: [[7305, 5500], [7305, 5500], [7305, 5500]] };
  });
  return { mac: "aabbccddeeff", config_filename: "meter.yaml", config_sha256: hash,
    topology_addon_count: addons, topology_project_name: project(addons), topology_connection_type: "wifi" as const,
    topology_voltage_layout: "two_groups_per_board", connection_generation: 3, groups,
    verification_id: "b".repeat(32), offset_groups: [], power_offset_groups: [], source_authority: "saved_flash",
    source_handoff_available: true, source_handoff_transaction_id: null,
    source_handoff_firmware_installed: false };
}

async function mockHomeAssistant(page: Page, options: { addons?: number; outcome?: Outcome;
  calibration?: Calibration; rescan?: Array<"none" | "device" | "devices">; importable?: boolean;
  setupEvent?: "none" | "device" | "devices"; firmwareIndex?: typeof FIRMWARE_INDEX | null;
  firmwareRequests?: string[]; consumePlans?: boolean; freshSourceChanged?: boolean; scenario?: Scenario;
  existingOutcome?: ExistingOutcome; slowClearCalibration?: boolean; delayedGraph?: boolean;
  delayedInventory?: boolean; sourceMode?: SourceMode; activeWork?: "normal" | "handoff" | "safety" | "ready"; oneDevice?: boolean;
  unchangedConfig?: boolean } = {}) {
  const addons = options.addons ?? 0;
  const outcome = options.outcome ?? "success";
  const offsetCapability = options.scenario === "calibration-unavailable" ? "unavailable" as const : "available" as const;
  const frames: Frame[] = [];
  const fixtureUrl = `http://127.0.0.1:${process.env.CSEMH_FIXTURE_PORT ?? 4174}/rpc?fixture=main-only&session=legacy-${crypto.randomUUID()}&addons=${addons}`;
  const backendCall = async <T>(message: Record<string, unknown>): Promise<T> => {
    const pending = fixtureRequests.get(page)!;
    const request = (async () => {
      const response = await page.request.post(fixtureUrl, { data: message });
      if (!response.ok()) throw Object.assign(new Error(`Backend fixture: ${await response.text()}`), { status: response.status() });
      return response.json() as Promise<T>;
    })();
    pending.add(request);
    try { return await request; } finally { pending.delete(request); }
  };
  const base = await backendCall<Omit<MeterConfiguration, "total_details">>({ type: "get_meter_configuration" });
  const details = await backendCall<Pick<MeterConfiguration, "total_details">>({ type: "get_total_details",
    plan_id: base.plan_id, source_sha256: base.source_sha256 });
  const backend: MeterConfiguration = { ...base, ...details };
  const graphFor = (configuration: unknown) => backendCall<TotalGraphPreview>({ type: "preview_total_graph",
    plan_id: backend.plan_id, source_sha256: backend.source_sha256, configuration });
  let reviewedConfiguration: MeterConfigurationRequest | null = null;
  let committedConfiguration: MeterConfigurationRequest | null = null;
  let rescans = 0;
  let boundDeviceId: string | null = null;
  let deviceSeen = false;
  let imported = false;
  let calibrationPrepared = false;
  let nextSetupStatusUnavailable = false;
  let setupSubscriptionGeneration = 0;
  let currentTransaction = transaction("previewed", addons ? 42 : 1);
  let currentSession = session(options.activeWork === "handoff" ? "verified" : options.activeWork === "ready" ? "ready" : "safety_required",
    options.activeWork === "handoff" || options.activeWork === "ready", addons, false,
    options.activeWork ? "skipped" : "not_started", options.activeWork ? "standard" : "full", offsetCapability);
  let currentRestart: RestartVerificationResult | null = null;
  let resumeRestart: RestartVerificationResult | null = null;
  let transactionActive = false;
  let sessionActive = false;
  let offsetCalibrated = false;
  let activePlan: string | null = "b".repeat(32);
  let activeSourceSha256 = hash;
  let pendingPreview = false;
  let freshPlanGeneration = 0;
  const discoveredDevice = (entryId = "meter-1") => ({
    ...device(addons, options.importable, entryId),
    configuration: options.sourceMode === "runtime" || options.importable ? null : "meter.yaml",
  });
  const setupDevices = options.scenario === "existing-inspection" ? [existingDevice()] : options.setupEvent === "devices"
    ? [discoveredDevice(), discoveredDevice("meter-2")]
    : options.setupEvent === "device" ? [discoveredDevice()] : [];
  const authoritative = () => options.sourceMode !== "runtime" && (!options.importable || imported);
  const setupSnapshot = () => boundDeviceId || deviceSeen
    ? { state: "topology_review", devices: (setupDevices.length ? setupDevices : [discoveredDevice()]).map((item) => item.entry_id === (boundDeviceId ?? "meter-1") && imported
      ? { ...item, importable: false, configuration: "meter.yaml" } : item), bound_device_id: boundDeviceId ?? "meter-1",
    configuration_authoritative: authoritative() }
    : { state: "no_device", devices: [] };
  let availableDevices = [...setupDevices];
  const transactionSubscriptions: Array<{ id: number; send: (message: string) => void }> = [];
  await mockFirmwareIndex(page, options.firmwareIndex, options.firmwareRequests);

  await page.routeWebSocket("**/api/websocket", (socket) => {
    socket.send(JSON.stringify({ type: "auth_required", ha_version: "2026.8.0" }));
    socket.onMessage(async (message) => {
      const frame = JSON.parse(String(message)) as Frame;
      frames.push(frame);
      if (frame.type === "auth") {
        socket.send(JSON.stringify(frame.access_token === "playwright-token"
          ? { type: "auth_ok", ha_version: "2026.8.0" }
          : { type: "auth_invalid", message: "invalid token" }));
        return;
      }
      const id = frame.id!;
      const operation = frame.type.split("/").at(-1)!;
      const ok = (result: unknown) => {
        frame.response = result;
        socket.send(JSON.stringify({ id, type: "result", success: true, result }));
      };
      const fail = (code: string, message: string) => socket.send(JSON.stringify({ id, type: "result", success: false,
        error: { code, message } }));
      if (operation === "unsubscribe_events") {
        const subscriptionId = Number(frame.subscription);
        for (let index = transactionSubscriptions.length - 1; index >= 0; --index) {
          if (transactionSubscriptions[index]?.id === subscriptionId) transactionSubscriptions.splice(index, 1);
        }
        return ok(null);
      }
      let result: unknown;
      if (operation === "setup_status") {
        if (nextSetupStatusUnavailable) {
          nextSetupStatusUnavailable = false;
          return fail("capability_unavailable", "helper reload in progress");
        }
        result = setupSnapshot();
      }
      else if (operation === "list_existing_meters") result = [existingCandidate("meter-2")];
      else if (operation === "inspect_existing_meter") {
        if (options.existingOutcome === "inspect-stale") return fail("stale_handle", "inspection is stale");
        result = existingInspection(addons, String(frame.device_id));
      }
      else if (operation === "set_installer_intent") result = { state: "installer_guide", devices: [],
        installer_intent: { addon_count: frame.addon_count, connection_type: frame.connection_type } };
      else if (operation === "rescan") {
        const state = options.rescan?.[rescans++] ?? "devices";
        if (state !== "none") deviceSeen = true;
        result = state === "none" ? { state: "no_device", devices: [] }
          : { state: "device_discovered", devices: state === "devices" && !options.oneDevice
            ? [discoveredDevice(), discoveredDevice("meter-2")]
            : [discoveredDevice()], configuration_authoritative: authoritative() };
      } else if (operation === "adopt_device") {
        if (options.existingOutcome === "adopt-busy") return fail("device_busy", "device busy");
        boundDeviceId = String(frame.device_id);
        imported = true;
        nextSetupStatusUnavailable = true;
        result = { device_id: String(frame.device_id), configuration: "meter.yaml", imported: options.importable === true };
      }
      else if (operation === "get_topology") result = {
        topology: topology(addons, options.scenario === "existing-inspection" ? CUSTOM_PROJECT : project(addons)),
        package_options: {
          power_quality: Array.from({ length: addons + 1 }, (_value, board) => options.scenario === "single-phase-pq" && board === 1),
          status_fields: Array.from({ length: addons + 1 }, () => false),
        },
        ...(options.scenario === "calibration-missing" ? {
          calibration_preparation: calibrationPrepared ? { state: "already_present", reason_code: "calibration_package_present" } : { state: "available_to_prepare", reason_code: "calibration_source_ready" },
        } : {}),
      };
      else if (operation === "get_meter_configuration") {
        if (options.delayedInventory) await new Promise((resolve) => setTimeout(resolve, 800));
        const refreshingConsumedPlan = options.consumePlans && activePlan === null;
        if (options.consumePlans && activePlan === null) {
          activePlan = String.fromCharCode("c".charCodeAt(0) + freshPlanGeneration).repeat(32);
          freshPlanGeneration += 1;
          if (options.freshSourceChanged) activeSourceSha256 = "f".repeat(64);
        }
        const { total_details: _details, ...live } = meterConfiguration(backend, addons, options.scenario, options.sourceMode);
        const configuration = committedConfiguration ?? live.configuration;
        const graph = await graphFor(configuration);
        result = { ...live, plan_id: activePlan ?? "b".repeat(32), source_sha256: activeSourceSha256,
          totals: { ...live.totals, automatic_candidates: graph.automatic_candidates, automatic_totals: graph.automatic_totals,
            stale_automatic_total_settings: graph.stale_automatic_total_settings }, configuration_impact: graph.configuration_impact,
          configuration: refreshingConsumedPlan && options.freshSourceChanged
            ? { ...configuration, meter: { ...configuration.meter, friendly_name: "External meter" } }
            : configuration };
      }
      else if (operation === "get_total_details") result = { plan_id: frame.plan_id,
        source_sha256: frame.source_sha256, total_details: backend.total_details };
      else if (operation === "preview_total_graph") {
        try {
          result = { ...await graphFor(frame.configuration), plan_id: frame.plan_id, source_sha256: frame.source_sha256 };
        } catch (error) {
          if ((error as { status?: number }).status === 400) return fail("invalid_format", "Invalid configuration draft");
          throw error;
        }
        if (options.delayedGraph && (result as TotalGraphPreview).automatic_candidates.some((candidate) => candidate.role === "grid")) {
          setTimeout(() => ok(result), 600); return;
        }
      }
      else if (operation === "get_ct_inventory") result = inventory(addons, options.scenario);
      else if (operation === "get_active_work") result = transactionActive || sessionActive
        ? { session: sessionActive ? currentSession : null, transaction: transactionActive ? currentTransaction : null,
          verified_calibration: resumeRestart ?? currentRestart }
        : options.activeWork === "normal"
        ? { session: null, transaction: { ...transaction("validated", 1), changes: [] }, verified_calibration: null }
        : options.activeWork === "handoff"
          ? { session: session("verified", true, addons, false, "skipped", "standard"),
            transaction: { ...transaction("previewed", 1), purpose: "save_calibration", transaction_id: "d".repeat(32), changes: [] },
            verified_calibration: { ...restart(addons), source_authority: "configuration",
              source_handoff_available: false, source_handoff_transaction_id: "d".repeat(32),
              source_handoff_firmware_installed: true } }
          : options.activeWork === "safety"
            ? { session: session("safety_required", false, addons, false, "skipped", "standard"), transaction: null, verified_calibration: null }
          : options.activeWork === "ready"
            ? { session: session("ready", true, addons, false, "skipped", "standard"), transaction: null, verified_calibration: null }
          : { session: null, transaction: null, verified_calibration: null };
      else if (operation === "preview_ha_labels" || operation === "set_ha_labels") {
        const changes = frame.changes as Array<{ channel: number; name: string }>;
        const targets = changes.flatMap(({channel, name}) => ["amps", "watts"].map(metric => ({
          channel, metric, entity_id: `sensor.ct${channel}_${metric}`, old_name: `CT${channel} ${metric}`,
          new_name: `${name} ${metric}`, custom_name: false,
        })));
        result = operation === "preview_ha_labels"
          ? { preview_id: "c".repeat(32), changes: targets, skipped: [], channel_names: changes.map(({channel}) => ({channel, name: null})) }
          : { mode: "home_assistant_labels", partial_failure: false, results: targets.map(target => ({...target, state: "updated", reason: null})) };
      }
      else if (operation === "preview_ct_config") {
        if (outcome === "collision") return fail("CT_NAME_COLLISION", "Names resolve to the same entity ID");
        transactionActive = true;
        result = currentTransaction = transaction("previewed", Number((frame.changes as Array<{ channel: number }>)[0]?.channel ?? 1));
      } else if (operation === "preview_meter_configuration") {
        if (options.consumePlans && (frame.plan_id !== activePlan || frame.source_sha256 !== activeSourceSha256 || pendingPreview)) {
          return fail("stale_confirmation", "preview plan was already consumed");
        }
        transactionActive = true;
        reviewedConfiguration = frame.configuration as MeterConfigurationRequest;
        result = currentTransaction = options.unchangedConfig
          ? { ...transaction("previewed", 1), changes: [], redacted_diff: "", full_meter_configuration_verified: false }
          : transaction("previewed", 1);
        if (options.consumePlans) {
          activePlan = null;
          pendingPreview = true;
        }
      } else if (operation === "prepare_calibration") {
        result = currentTransaction = { ...transaction("previewed", 1),
          changes: [{ key: "package.main.calibration", old_value: "disabled", new_value: "enabled" }],
          redacted_diff: "+ official calibration controls" };
      } else if (operation === "preview_calibrated_gains") {
        transactionActive = true;
        result = currentTransaction = { ...transaction("previewed", 1), purpose: "save_calibration", transaction_id: "d".repeat(32) };
        if (currentRestart) resumeRestart = { ...currentRestart, source_authority: "configuration",
          source_handoff_available: false, source_handoff_transaction_id: currentTransaction.transaction_id,
          source_handoff_firmware_installed: true };
      } else if (operation === "apply_ct_config") {
        if (options.unchangedConfig && currentTransaction.purpose === "install_configuration") {
          transactionActive = false;
          committedConfiguration = reviewedConfiguration;
          result = currentTransaction = { ...currentTransaction, state: "verified", progress: ["metadata_persisted"] };
        } else result = currentTransaction = { ...(outcome === "validation"
          ? transaction("failed", addons ? 42 : 1, { evidence: ["validation_failed"], rollback: true, validation: true })
          : transaction("validated", addons ? 42 : 1, { progress: ["config_written", "config_validated"], rollback: true })),
          purpose: currentTransaction.purpose, changes: currentTransaction.changes, transaction_id: String(frame.transaction_id) };
      } else if (operation === "compile_ct_config") {
        result = currentTransaction = { ...(outcome === "compile"
          ? transaction("failed", addons ? 42 : 1, { evidence: ["compile_failed"], progress: ["config_written", "config_validated"], rollback: true })
          : transaction("install_confirmation_required", addons ? 42 : 1,
            { progress: ["config_written", "config_validated", "firmware_compiled"], rollback: true })),
          purpose: currentTransaction.purpose, changes: currentTransaction.changes, transaction_id: String(frame.transaction_id) };
      } else if (operation === "install_ct_config") {
        transactionActive = false;
        if (options.scenario === "calibration-missing") calibrationPrepared = true;
        committedConfiguration = reviewedConfiguration;
        result = currentTransaction = { ...transaction("verified", addons ? 42 : 1,
          { progress: ["config_written", "config_validated", "firmware_compiled", "ota_uploaded", "device_verified", "metadata_persisted"] }),
          purpose: currentTransaction.purpose, changes: currentTransaction.changes, transaction_id: String(frame.transaction_id) };
      } else if (operation === "abandon_ct_config") {
        if (options.consumePlans && !pendingPreview) return fail("stale_confirmation", "no pending preview");
        pendingPreview = false;
        result = currentTransaction = { ...currentTransaction, state: "failed", evidence: ["cancelled"] };
      }
      else if (operation === "clear_calibration_flash") {
        result = { ...restart(addons), source_authority: "configuration", source_handoff_available: false,
          source_handoff_transaction_id: frame.transaction_id, source_handoff_firmware_installed: true };
        if (options.slowClearCalibration) {
          setTimeout(() => ok(result), 250);
          return;
        }
      }
      else if (operation === "rollback_ct_config") result = currentTransaction = transaction("rolled_back", addons ? 42 : 1, { progress: ["config_restored"] });
      else if (operation === "start_session") {
        sessionActive = true;
        result = currentSession = session("safety_required", false, addons, false,
          frame.calibration_plan === "standard" ? "skipped" : "not_started", frame.calibration_plan === "standard" ? "standard" : "full", offsetCapability);
      }
      else if (operation === "acknowledge_safety") result = currentSession = { ...currentSession, state: "ready", safety_acknowledged: true };
      else if (operation === "get_offset_preparation") result = { backup_available: false, operation_id: null, stage: null,
        targets: [], mode: null, installed: false, cancelled: false, action_ready: false, attempted: [], completed: [] };
      else if (operation === "get_offset_finalization") result = { purpose: "offset_preparation", operation_id: null, transaction_id: null,
        stage: null, board_index: null, targets: [], backup_available: false, installed: false, cancelled: false,
        configuration_selected: false, action_ready: false, register_verified: false, gain_verification_id: null, results: [] };
      else if (operation === "check_offset_readiness") result = offsetReadiness(frame);
      else if (operation === "calibrate_offset") {
        const board = Number(frame.board_index); const stage = Number(frame.stage) as 1 | 2;
        const keys = board === 0 ? ["main_1", "main_2"] : [`addon${board}_1`, `addon${board}_2`];
        const boards = currentSession.offset_boards as ReturnType<typeof offsetBoards>;
        currentSession = { ...currentSession,
          offset_disposition: stage === 2 ? "completed" : "in_progress",
          offset_boards: boards.map((item) => item.board_index === board
            ? { ...item, stages: item.stages.map((itemStage) => itemStage.stage === stage ? { ...itemStage, state: "completed" } : itemStage) }
            : item),
          state: "applied_pending_restart_verification", has_pending_calibration: true };
        if (stage === 2) offsetCalibrated = true;
        result = { state: "applied_pending_restart_verification", board_index: board, stage,
          expected_tables: keys.map((key) => [key, [[1, -1], [2, -2], [3, -3]]]),
          unfinished_group_keys: [], retry_allowed: false, error: null };
      } else if (operation === "skip_offset_calibration") {
        result = currentSession = session("ready", true, addons, currentSession.has_pending_calibration as boolean, "skipped", currentSession.calibration_plan);
      }
      else if (operation === "check_stability") result = stability(frame);
      else if (operation === "calibrate_voltage") { result = voltageCalibration(frame); currentSession = { ...currentSession, has_pending_calibration: true, has_pending_gain_calibration: true }; }
      else if (operation === "calibrate_current") {
        const references = frame.references as Array<{ channel: number; reference: number }>;
        const channel = Number(references[0]?.channel); const reference = Number(references[0]?.reference);
        const addon = channel === 42; const group = addon ? "addon6_2" : "main_1"; const phase = addon ? "C" : "A";
        result = options.calibration === "addon-indeterminate"
          ? { state: "indeterminate", group_key: group, phase, changed_channels: [channel], iteration: 1,
            before_values: [24.9], after_values: [], error_percent_values: [], gain_evidence: null,
            restore_evidence: { references_zeroed: true }, retry_allowed: false }
          : { state: "applied_pending_restart_verification", group_key: group, phase, changed_channels: [channel],
            iteration: 1, before_values: [reference - 0.1], after_values: [reference], error_percent_values: [0],
            gain_evidence: gainEvidence(addon ? "addon6_2" : "meter_main1", reference, phase),
            restore_evidence: null, retry_allowed: false };
        if (options.calibration !== "addon-indeterminate") currentSession = { ...currentSession,
          state: "applied_pending_restart_verification", has_pending_calibration: true, has_pending_gain_calibration: true };
      } else if (["get_session", "reconnect_session"].includes(operation)) result = currentSession;
      else if (operation === "restart_and_verify") {
        const base = restart(addons);
        currentSession = { ...currentSession, state: "verified" };
        result = currentRestart = { ...base,
          config_filename: options.sourceMode === "runtime" ? null : base.config_filename,
          config_sha256: options.sourceMode === "runtime" ? null : base.config_sha256,
          offset_groups: offsetCalibrated ? [{ instance_id: "meter_main1", phase_offsets: [[1, -1], [2, -2], [3, -3]] }] : [],
          source_handoff_available: options.sourceMode !== "runtime" && !offsetCalibrated };
      }
      else if (operation === "complete_calibration_without_changes") result = currentSession = {
        ...currentSession, state: "verified", has_pending_calibration: false,
      };
      else if (operation === "cancel_session") result = currentSession = session("cancelled", false);
      else if (operation === "close_session") {
        sessionActive = false;
        result = { session_id: frame.session_id, closed: true };
      }
      else if (operation === "subscribe_setup") {
        ++setupSubscriptionGeneration;
        result = setupSnapshot();
      }
      else if (operation === "subscribe_config_transaction") {
        transactionSubscriptions.push({ id, send: (message) => socket.send(message) });
        result = currentTransaction;
      }
      else if (operation === "subscribe_session") result = currentSession;
      else return fail("unknown_command", operation);
      ok(result);
      if (operation.startsWith("subscribe_")) {
        const event = operation === "subscribe_setup" && setupSubscriptionGeneration === 1 && setupDevices.length
          ? { state: "device_discovered", devices: setupDevices }
          : result;
        setTimeout(() => socket.send(JSON.stringify({ id, type: "event", event })), 0);
      }
    });
  });
  return frames;
}

const operations = (frames: Frame[]) => frames.map((frame) => frame.type.split("/").at(-1) ?? "");

async function openEntry(page: Page, url = "/test/harness.html"): Promise<void> {
  await page.goto(url);
  await expect(page.locator("#step-heading")).toBeVisible();
  if (url.includes("fixture=")) { await expect(page.locator("#step-heading")).not.toHaveText("Choose meter"); return; }
  if (await page.locator('[data-action="rescan"]').isVisible()) {
    await page.locator('[data-action="rescan"]').click();
    await page.locator('[data-action="configure-device"]').first().click();
  }
}

async function showCircuitEditor(page: Page): Promise<void> {
  const back = page.getByRole("button", { name: "Back to circuits", exact: true });
  if (await back.isVisible()) await back.click();
}

async function editCircuit(page: Page, channel: number): Promise<void> {
  await showCircuitEditor(page);
  const edit = page.getByRole("button", { name: `Edit CT${channel}`, exact: true });
  if (await edit.count() && await edit.getAttribute("aria-expanded") !== "true") await edit.click();
}

async function showTotals(page: Page): Promise<void> {
  const totals = page.getByRole("button", { name: "Configure totals", exact: true });
  if (await totals.isVisible()) await totals.click();
}

async function openInventory(page: Page, url = "/test/harness.html"): Promise<void> {
  await openEntry(page, url);
  await expect(page.getByRole("heading", { name: "Meter Settings", exact: true })).toBeVisible();
  const preparation = page.getByLabel("Multi-reference preparation acknowledgement");
  if (await preparation.count()) {
    await page.locator('[data-section="advanced-voltage-options"] summary').click();
    await preparation.check();
  }
  await page.locator('[data-action="continue-meter-settings"]').click();
  await expect(page.locator("#step-heading")).toHaveText("Circuits & CTs");
}

test("native board totals feed an advanced parent without raw CT selection", async ({ page }) => {
  const fixture = await totalsFixture(page, "one-addon");
  await openInventory(page, fixture.url);
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Main Board total Watts", exact: true })).toBeEnabled();
  await showTotals(page);
  if (!(await page.locator("details.advanced-totals").evaluate((element) => (element as HTMLDetailsElement).open))) await page.locator("#advanced-totals-heading").press("Enter");
  await page.getByRole("button", { name: "Create aggregate total" }).click();
  await showTotals(page);
  await page.getByLabel("aggregate-1 aggregate name").fill("Whole building");
  await showTotals(page);
  await page.getByLabel("aggregate-1 aggregate method").selectOption("direct");
  await showTotals(page);
  await page.getByLabel("Whole building: Main Board total", { exact: true }).check();
  await showTotals(page);
  await page.getByLabel("Whole building: Add-on 1 total", { exact: true }).check();
  await showTotals(page);
  await page.getByLabel("Whole building Amps", { exact: true }).check();
  await showTotals(page);
  await expect(page.getByLabel("Whole building aggregate", { exact: true })).toContainText("Main Board total + Add-on 1 total");
  await showTotals(page);
  await expect(page.getByLabel("Whole building aggregate", { exact: true })).toContainText("CT1–CT12");
  await showTotals(page);
  await expect(page.getByLabel("Whole building: CT1", { exact: true })).toBeDisabled();
  await showTotals(page);
  await expect(page.locator(".default-totals")).toContainText("Off Watts stays hidden in Home Assistant");
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  const state = await fixture.state();
  const request = state.frames.find((frame: Frame) => frame.type.endsWith("/preview_meter_configuration"));
  expect(request.configuration.aggregates).toEqual([{ aggregate_id: "aggregate-1", name: "Whole building", role: "branch",
    sources: [{ kind: "native_total", source_id: "board-main" }, { kind: "native_total", source_id: "board-addon-1" }],
    measurement_method: "direct", energy_mode: "consumption", outputs: { watts: true, amps: true, kwh: true }, origin: "advanced" }]);
  expect(state.builder_calls).not.toContain("write");
  expect(state.proposed_content).toContain("id(totalWattsMain).state + id(totalWattsAddOn1).state");
  for (const output of ["Watts", "Amps", "Energy"]) expect(state.proposed_content).toContain(`id: wholeBuilding${output}`);
  expect(state.proposed_content).toContain("power_id: wholeBuildingWatts");
});

async function totalsFixture(page: Page, name: string) {
  await mockFirmwareIndex(page);
  const port = process.env.CSEMH_FIXTURE_PORT ?? "4174";
  const session = `totals-${crypto.randomUUID()}`;
  const query = new URLSearchParams({ fixture: name, session });
  const rpc = async (data: Record<string, unknown>) => {
    const response = await page.request.post(`http://127.0.0.1:${port}/rpc?${query}`, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  return { url: `/test/harness.html?${query}&fixturePort=${port}`, rpc,
    state: () => rpc({ type: "fixture_state" }) };
}

for (const name of ["main-only", "one-addon"] as const) test(`totals defaults and independent native switches: ${name}`, async ({ page }) => {
  const fixture = await totalsFixture(page, name);
  await openInventory(page, fixture.url);
  await showTotals(page);
  await expect(page.locator(".default-total-card")).toHaveCount(name === "main-only" ? 1 : 3);
  await showTotals(page);
  for (const output of ["Watts", "Amps", "kWh"]) await expect(page.getByRole("switch", { name: `Overall meter total ${output}`, exact: true })).toBeChecked();
  if (name === "one-addon") for (const board of ["Main Board", "Add-on 1"]) for (const output of ["Watts", "Amps", "kWh"])
    await expect(page.getByRole("switch", { name: `${board} total ${output}`, exact: true })).not.toBeChecked();
  page.once("dialog", (dialog) => dialog.accept());
  await showTotals(page);
  await page.getByRole("switch", { name: "Overall meter total Watts", exact: true }).press("Space");
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Overall meter total Watts", exact: true })).not.toBeChecked();
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Overall meter total kWh", exact: true })).toBeChecked();
  await showTotals(page);
  await expect(page.locator(".default-totals")).toContainText("Off Watts stays hidden in Home Assistant");
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  expect((await fixture.state()).proposed_content).toContain("internal: true");
});

test("expanded circuits keep one name and distinguish activation from selection", async ({ page }, info) => {
  const fixture = await totalsFixture(page, "source-only");
  await openEntry(page, fixture.url);
  await page.getByRole("button", { name: "Review and manage with helper" }).click();
  await page.getByLabel("Confirm electrical profile").check();
  await page.locator('[data-action="continue-meter-settings"]').click();
  await editCircuit(page, 3);
  const row = page.locator('[data-ct-row][aria-label="CT3"]');
  await expect(page.getByRole("textbox", { name: /^CT3 .*name$/ })).toHaveCount(1);
  await expect(row.getByText("Active", { exact: true })).toBeVisible();
  await expect(page.getByLabel("CT3 model", { exact: true })).toHaveValue("sct_006_20a_25ma");
  await expect(page.locator(".circuit-expanded:visible").getByText(/Gain matches SCT-006/)).toBeVisible();
  const active = page.getByRole("checkbox", { name: "CT3 active", exact: true });
  await active.uncheck();
  await expect(page.getByLabel("CT3 role")).toBeDisabled();
  await expect(page.getByLabel("Select CT3", { exact: true })).not.toBeChecked();
  await active.check();
  await expect(page.getByLabel("CT3 role")).toBeEnabled();
  const details = page.locator(".circuit-expanded:visible summary");
  const arrow = () => details.evaluate(el => getComputedStyle(el, "::before").transform);
  const closed = await arrow();
  await details.click();
  await expect.poll(arrow).not.toBe(closed);
  await details.click();
  const totals = page.getByRole("button", { name: "Configure totals" });
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(active).toBeVisible();
    expect(await totals.evaluate(el => el.getBoundingClientRect().left - el.parentElement!.getBoundingClientRect().left)).toBeLessThan(2);
    await row.evaluate(el => el.scrollIntoView({ block: "center" }));
    await page.screenshot({ path: info.outputPath(`expanded-${width}.png`) });
  }
});

test("reviews a two-pole edit after fixing an unfinished total and confirming legacy roles", async ({ page }) => {
  const fixture = await totalsFixture(page, "source-only");
  await openEntry(page, fixture.url);
  await page.getByRole("button", { name: "Review and manage with helper" }).click();
  await page.getByLabel("Confirm electrical profile").check();
  await page.locator('[data-action="continue-meter-settings"]').click();
  await editCircuit(page, 3);
  const role = page.getByLabel("CT3 role", { exact: true });
  await role.selectOption("two_pole");
  const keepGain = page.getByLabel("CT3 keep existing gain", { exact: true });
  const model = page.getByLabel("CT3 model", { exact: true });
  await keepGain.uncheck();
  await model.selectOption("sct_016_120a_40ma");
  await editCircuit(page, 3);
  await keepGain.check();
  await expect(model).toHaveValue("sct_006_20a_25ma");
  await expect(page.getByLabel("CT3 multiplier", { exact: true })).toHaveValue("1");
  await expect(role).toHaveValue("two_pole");
  await showTotals(page);
  await page.getByRole("button", { name: "Adopt managed totals" }).click();
  await page.getByRole("button", { name: "Add whole home total" }).click();
  await showCircuitEditor(page);
  const review = page.getByRole("button", { name: "Review configuration changes" });
  const status = page.locator(".editor-validation");
  await expect(review).toBeDisabled();
  await expect(status).toContainText(/Whole home total 1.*source/i);
  await page.getByRole("button", { name: "Fix total" }).click();
  await expect(page.getByLabel("aggregate-1 aggregate name")).toBeFocused();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("group", { name: "Whole home total 1 aggregate" }).getByRole("button", { name: "Delete total" }).click();
  await showCircuitEditor(page);
  await expect(status.getByLabel("I reviewed used/unused channels and circuit roles")).toBeInViewport();
  await expect(status.getByLabel("I reviewed used/unused channels and circuit roles")).not.toBeChecked();
  await expect(review).toBeDisabled();
  await page.getByLabel("I reviewed used/unused channels and circuit roles").check();
  await showTotals(page);
  await showCircuitEditor(page);
  await expect(role).toHaveValue("two_pole");
  await expect(review).toBeEnabled();
  await review.click();
  await expect(page.locator(".review-changes")).toContainText(/CT3 role.*two pole/i);
});

test("CT names suggest a two-pole total only after both legs are identified", async ({ page }) => {
  const fixture = await totalsFixture(page, "main-only");
  await openInventory(page, fixture.url);
  await showTotals(page);
  await showCircuitEditor(page);
  await page.getByLabel("CT3 name", { exact: true }).fill("Dryer L1");
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Create Dryer total", exact: true })).toHaveCount(0);
  await showCircuitEditor(page);
  await page.getByLabel("CT4 name", { exact: true }).fill("Dryer L2");
  await showTotals(page);
  const suggestion = page.getByRole("switch", { name: "Create Dryer total", exact: true });
  await showTotals(page);
  await expect(suggestion).toBeVisible();
  await showTotals(page);
  await expect(suggestion).not.toBeChecked();
  const suggestedName = page.getByLabel("two-pole-ct3-ct4 suggested total name", { exact: true });
  await showTotals(page);
  await expect(suggestedName).toHaveValue("Dryer");
  const graphRequestsBeforeClear = (await fixture.state()).frames.filter((frame: Frame) => frame.type.endsWith("/preview_total_graph")).length;
  await showTotals(page);
  await suggestedName.fill("");
  await showTotals(page);
  await expect(suggestedName).toHaveValue("");
  await expect.poll(async () => (await fixture.state()).frames.filter((frame: Frame) => frame.type.endsWith("/preview_total_graph")).length).toBe(graphRequestsBeforeClear);
  await showTotals(page);
  await suggestedName.fill("Workshop");
  await showTotals(page);
  const renamedSuggestion = page.getByRole("switch", { name: "Create Workshop total", exact: true });
  await showTotals(page);
  await expect(renamedSuggestion).toBeVisible();
  await showTotals(page);
  await expect(page.locator(".automatic-total-card").filter({ hasText: "Workshop" })).toContainText("workshopWatts");
  await showTotals(page);
  await renamedSuggestion.check();
  await editCircuit(page, 3);
  await page.getByLabel("CT3 role", { exact: true }).selectOption("two_pole");
  await editCircuit(page, 4);
  await page.getByLabel("CT4 role", { exact: true }).selectOption("two_pole");
  await showTotals(page);
  await expect(renamedSuggestion).toBeChecked();
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  const content = (await fixture.state()).proposed_content;
  expect(content).toContain("id: workshopWatts");
  expect(content).not.toContain("_import_power");
  expect(content).not.toContain("_export_power");
});

test("suggested totals stay reviewable after an advanced total is removed", async ({ page }) => {
  const fixture = await totalsFixture(page, "main-only");
  await openInventory(page, fixture.url);
  await showTotals(page);
  await showCircuitEditor(page);
  await page.getByLabel("CT3 name", { exact: true }).fill("Dryer L1");
  await showCircuitEditor(page);
  await page.getByLabel("CT4 name", { exact: true }).fill("Dryer L2");
  await showTotals(page);
  const suggestion = page.getByRole("switch", { name: "Create Dryer total", exact: true });
  await showTotals(page);
  await expect(suggestion).toBeVisible();
  await showTotals(page);
  await suggestion.check();
  await editCircuit(page, 3);
  await page.getByLabel("CT3 role", { exact: true }).selectOption("two_pole");
  await editCircuit(page, 4);
  await page.getByLabel("CT4 role", { exact: true }).selectOption("two_pole");
  await showTotals(page);
  await expect(suggestion).toBeChecked();
  await showTotals(page);
  if (!(await page.locator("details.advanced-totals").evaluate((element) => (element as HTMLDetailsElement).open))) await page.locator("#advanced-totals-heading").press("Enter");
  await page.getByRole("button", { name: "Create aggregate total" }).click();
  await showTotals(page);
  await page.getByLabel("aggregate-1 aggregate name").fill("Service report");
  await page.getByLabel("Main Board channels").locator("summary").click();
  await showTotals(page);
  await page.getByLabel("Service report: CT1", { exact: true }).check();
  await showTotals(page);
  await page.getByLabel("Service report: CT2", { exact: true }).check();
  await showCircuitEditor(page);
  await expect(page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true })).toBeEnabled();
  page.once("dialog", (dialog) => dialog.accept());
  await showTotals(page);
  await page.getByRole("button", { name: "Delete total", exact: true }).click();
  await showTotals(page);
  await expect(page.getByLabel("Service report aggregate", { exact: true })).toHaveCount(0);
  await showCircuitEditor(page);
  await expect(page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true })).toBeEnabled();
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
});

test("verified Summary shows public outputs, hidden dependencies, formulas, coverage and pending migration", async ({ page }) => {
  const fixture = await totalsFixture(page, "summary");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openInventory(page, fixture.url);
  await showTotals(page);
  page.once("dialog", (dialog) => dialog.accept());
  await showTotals(page);
  await page.getByRole("switch", { name: "Overall meter total Amps", exact: true }).uncheck();
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await page.getByRole("button", { name: "Save and validate configuration" }).click();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await page.getByRole("button", { name: "Install on meter", exact: true }).click();
  await expect(page.getByText("Installed configuration and totals inventory are verified.")).toBeVisible();
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await chooseCalibration(page, /Keep existing calibration/);
  await expect(page.locator("#step-heading")).toHaveText("Setup complete");
  await page.getByText("Configuration and meter details", { exact: true }).click();
  await expect(page.getByRole("article", { name: "Parent report", exact: true })).toContainText("Public outputs: Watts, Amps, kWh");
  await expect(page.getByRole("article", { name: "Parent report", exact: true })).toContainText("Formula: Hidden branch");
  await expect(page.getByRole("article", { name: "Parent report", exact: true })).toContainText("Coverage: CT3");
  const child = page.getByRole("article", { name: "Hidden branch", exact: true });
  await expect(child).toContainText("Public outputs: none");
  await expect(child).toContainText("Internal outputs: Watts, Amps");
  await expect(child).toContainText("Feeds into: Parent report");
  await expect(child).toContainText("Helper-managed");
  await expect(page.getByRole("article", { name: "Mains", exact: true })).toContainText("Public outputs: Watts, kWh");
  await expect(page.getByRole("article", { name: "Watts only report", exact: true })).toContainText("Public outputs: Watts");
  await expect(page.getByRole("article", { name: "Watts only report", exact: true })).not.toContainText("kWh");
  await expect(page.locator(".step-content")).toContainText("3 public energy entities");
  await expect(page.locator(".step-content")).toContainText("Watts only report → Parent report: pending review");
  expect((await fixture.state()).stored.configuration.totals_migration.legacy_parent_links).toEqual([{ child_id: "watts-only", proposed_parent_id: "parent" }]);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(child).toContainText("Coverage: CT3");
  expect(errors).toEqual([]);
});

test("source-only legacy and runtime-only Summary do not claim verified managed outputs", async ({ page }) => {
  for (const name of ["source-only", "runtime-only"]) {
    const fixture = await totalsFixture(page, name);
    await openEntry(page, fixture.url);
    if (name === "source-only") await page.getByRole("button", { name: "Keep ESPHome configuration and calibrate only", exact: true }).click();
    await chooseCalibration(page, /Keep existing calibration/);
    if (name === "source-only") {
      await page.getByText("Configuration and meter details", { exact: true }).click();
      await expect(page.locator("#summary-totals-heading")).toHaveText("Legacy read-only totals");
      await expect(page.getByRole("article", { name: "Overall meter total", exact: true })).toContainText("Read-only source YAML");
      await expect(page.locator(".step-content")).toContainText("were not adopted or verified as installed");
    } else {
      await expect(page.locator(".total-summary")).toHaveCount(0);
      await expect(page.locator(".step-content")).toContainText("no authoritative configuration was available");
    }
    expect((await fixture.state()).builder_calls).not.toContain("write");
  }
});

test("automatic off survives role disappearance, verified install and browser reload", async ({ page }) => {
  const fixture = await totalsFixture(page, "automatic-on");
  await openInventory(page, fixture.url);
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Create Mains total", exact: true })).toBeChecked();
  await showTotals(page);
  await page.getByRole("switch", { name: "Create Mains total", exact: true }).uncheck();
  await editCircuit(page, 2);
  await page.getByLabel("CT2 role", { exact: true }).selectOption("branch");
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Create Mains total", exact: true })).toHaveCount(0);
  await editCircuit(page, 2);
  await page.getByLabel("CT2 role", { exact: true }).selectOption("grid");
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Create Mains total", exact: true })).not.toBeChecked();
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await page.getByRole("button", { name: "Save and validate configuration" }).click();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await page.getByRole("button", { name: "Install on meter", exact: true }).click();
  await expect(page.getByText("Installed configuration and totals inventory are verified.")).toBeVisible();
  expect((await fixture.state()).stored.configuration.automatic_totals).toEqual([
    { candidate_id: "grid-ct1-ct2", enabled: false, outputs: { watts: true, amps: false, kwh: true } }]);
  await openInventory(page, fixture.url);
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Create Mains total", exact: true })).not.toBeChecked();
});

test("rapid role changes ignore a late automatic preview and gate Continue on the latest graph", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { delayedGraph: true });
  await openInventory(page);
  await showTotals(page);
  await editCircuit(page, 1);
  await page.getByLabel("CT1 role", { exact: true }).selectOption("grid");
  await editCircuit(page, 2);
  await page.getByLabel("CT2 role", { exact: true }).selectOption("grid");
  await showCircuitEditor(page);
  await expect(page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true })).toBeDisabled();
  await editCircuit(page, 3);
  await page.getByLabel("CT3 role", { exact: true }).selectOption("grid");
  await showTotals(page);
  await expect(page.locator(".automatic-totals")).toContainText("cannot be paired automatically");
  await expect.poll(() => frames.some((frame) => frame.type.endsWith("/preview_total_graph")
    && (frame.response as TotalGraphPreview | undefined)?.automatic_candidates.some((candidate) => candidate.role === "grid"))).toBe(true);
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Create Mains total", exact: true })).toHaveCount(0);
  await showCircuitEditor(page);
  await expect(page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true })).toBeEnabled();
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  const latest = frames.find((frame) => frame.type.endsWith("/preview_meter_configuration"))!.configuration as MeterConfigurationRequest;
  expect(latest.channels.filter((channel) => channel.role === "grid").map((channel) => channel.channel)).toEqual([1, 2, 3]);
});

test("CT name editing survives repeated delayed previews without moving the viewport", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { delayedGraph: true });
  await openInventory(page);
  await showTotals(page);
  await editCircuit(page, 1);
  await page.getByLabel("CT1 role", { exact: true }).selectOption("grid");
  await editCircuit(page, 2);
  await page.getByLabel("CT2 role", { exact: true }).selectOption("grid");
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Create Mains total", exact: true })).toBeVisible();

  await showCircuitEditor(page);
  await page.setViewportSize({ width: 1280, height: 500 });
  const name = page.getByLabel("CT1 name", { exact: true });
  await name.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const measure = () => name.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { top: rect.top, left: rect.left, width: rect.width, height: rect.height, scrollY: window.scrollY };
  });
  const baseline = await measure();
  expect(baseline.scrollY).toBeGreaterThan(0);
  const completed = () => frames.filter((frame) => frame.type.endsWith("/preview_total_graph") && frame.response !== undefined).length;
  await expect.poll(completed).toBeGreaterThan(0);
  let previousCompleted = completed();
  for (const value of ["Kitchen mains", "Kitchen mains revised", "Kitchen mains final"]) {
    const previousRequests = frames.filter((frame) => frame.type.endsWith("/preview_total_graph")).length;
    await name.fill(value);
    await expect.poll(() => frames.filter((frame) => frame.type.endsWith("/preview_total_graph")).length)
      .toBeGreaterThan(previousRequests);
    const request = frames.filter((frame) => frame.type.endsWith("/preview_total_graph")).at(-1)!;
    const during = await measure();
    await expect.poll(() => request.response !== undefined).toBe(true);
    await expect.poll(completed).toBeGreaterThan(previousCompleted);
    previousCompleted = completed();
    const after = await measure();
    await expect(name).toBeFocused();
    await expect(name).toHaveValue(value);
    for (const position of [during, after]) {
      expect(Math.abs(position.top - baseline.top)).toBeLessThan(2);
      expect(Math.abs(position.left - baseline.left)).toBeLessThan(2);
      expect(Math.abs(position.width - baseline.width)).toBeLessThan(2);
      expect(Math.abs(position.height - baseline.height)).toBeLessThan(2);
      expect(Math.abs(position.scrollY - baseline.scrollY)).toBeLessThan(2);
    }
  }
  await showTotals(page);
  await expect(page.locator(".automatic-totals")).toContainText("CT1 · Kitchen mains final");
  const requests = frames.filter((frame) => frame.type.endsWith("/preview_total_graph"))
    .map((frame) => (frame.configuration as MeterConfigurationRequest).channels.find((channel) => channel.channel === 1)?.name);
  expect(requests).toEqual(expect.arrayContaining(["Kitchen mains", "Kitchen mains revised", "Kitchen mains final"]));
});

test("referenced automatic disable uses native confirmation and repairs an invalid parent with keyboard controls", async ({ page }) => {
  const fixture = await totalsFixture(page, "automatic-on");
  await openInventory(page, fixture.url);
  await showTotals(page);
  if (!(await page.locator("details.advanced-totals").evaluate((element) => (element as HTMLDetailsElement).open))) await page.locator("#advanced-totals-heading").press("Enter");
  await page.getByRole("button", { name: "Create aggregate total" }).click();
  await showTotals(page);
  await page.getByLabel("aggregate-1 aggregate name").fill("Service report");
  await showTotals(page);
  await page.getByLabel("aggregate-1 aggregate method").selectOption("direct");
  await showTotals(page);
  await expect(page.getByLabel("Service report: Mains", { exact: true })).toBeEnabled();
  await showTotals(page);
  await page.getByLabel("Service report: Mains", { exact: true }).press("Space");
  await showCircuitEditor(page);
  await expect(page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true })).toBeEnabled();
  await showTotals(page);
  await expect(page.getByLabel("Service report: Mains", { exact: true })).toBeChecked();
  page.once("dialog", (dialog) => dialog.dismiss());
  await showTotals(page);
  await page.getByRole("switch", { name: "Create Mains total", exact: true }).click();
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Create Mains total", exact: true })).toBeChecked();
  await showTotals(page);
  await expect(page.getByLabel("Service report: Mains", { exact: true })).toBeChecked();
  page.once("dialog", (dialog) => dialog.accept());
  await showTotals(page);
  await page.getByRole("switch", { name: "Create Mains total", exact: true }).click();
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Create Mains total", exact: true })).toHaveCount(0);
  await showCircuitEditor(page);
  await expect(page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true })).toBeDisabled();
  await showTotals(page);
  await expect(page.getByLabel("Service report: Mains", { exact: true })).toHaveCount(0);
  await showTotals(page);
  await page.getByLabel("Service report: Overall meter total", { exact: true }).press("Space");
  await showTotals(page);
  await expect(page.getByLabel("Service report: Overall meter total", { exact: true })).toBeChecked();
  await showCircuitEditor(page);
  await expect(page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true })).toBeEnabled();
});

test("nested child formulas block cycles and overlap but allow independent reports on mobile", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fixture = await totalsFixture(page, "child-parent");
  await openInventory(page, fixture.url);
  await showTotals(page);
  await page.locator(".default-totals").scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("totals-mobile-defaults.png") });
  if (process.env.CSEMH_QA_DIR) await page.screenshot({ path: `${process.env.CSEMH_QA_DIR}/totals-mobile-defaults.png` });
  await showTotals(page);
  if (!(await page.locator("details.advanced-totals").evaluate((element) => (element as HTMLDetailsElement).open))) await page.locator("#advanced-totals-heading").press("Enter");
  await showTotals(page);
  await expect(page.getByLabel("Whole building aggregate", { exact: true })).toContainText("East + West");
  await showTotals(page);
  await expect(page.getByLabel("Whole building aggregate", { exact: true })).toContainText("CT1–CT2");
  await showTotals(page);
  await expect(page.getByLabel("Whole building: Overall meter total", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("East: Whole building", { exact: true })).toHaveCount(0);
  await showTotals(page);
  await expect(page.getByLabel("Whole building Feeds into").locator('option[value="east"]')).toHaveAttribute("disabled", "");
  await page.getByRole("button", { name: "Create aggregate total" }).click();
  await showTotals(page);
  await page.getByLabel("aggregate-1 aggregate name").fill("Independent check");
  await showTotals(page);
  await page.getByLabel("aggregate-1 aggregate method").selectOption("direct");
  const ctGroup = page.getByLabel("Independent check aggregate", { exact: true }).locator(".aggregate-channel-group").first();
  await expect(ctGroup).not.toHaveAttribute("open");
  await ctGroup.locator("summary").click();
  await page.getByLabel("Independent check: CT1", { exact: true }).check();
  await expect(ctGroup).toHaveAttribute("open", "");
  await expect(page.getByLabel("Independent check aggregate", { exact: true })).toContainText("overlap");
  await showCircuitEditor(page);
  await expect(page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true })).toBeEnabled();
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("totals-mobile.png"), fullPage: true });
  await showTotals(page);
  await page.locator("#advanced-totals-heading").scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("totals-mobile-advanced.png") });
  if (process.env.CSEMH_QA_DIR) await page.screenshot({ path: `${process.env.CSEMH_QA_DIR}/totals-mobile-advanced.png` });
  await showTotals(page);
  await page.getByLabel("Whole building Feeds into").scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("totals-mobile-sources.png") });
  if (process.env.CSEMH_QA_DIR) await page.screenshot({ path: `${process.env.CSEMH_QA_DIR}/totals-mobile-sources.png` });
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
});

test("legacy parent decision saves without firmware when YAML is unchanged", async ({ page }) => {
  const fixture = await totalsFixture(page, "legacy-parent");
  await openInventory(page, fixture.url);
  await showTotals(page);
  const links = page.locator(".totals-migration fieldset");
  await expect(links).toHaveCount(2);
  await showTotals(page);
  if (!(await page.locator("details.advanced-totals").evaluate((element) => (element as HTMLDetailsElement).open))) await page.locator("#advanced-totals-heading").press("Enter");
  await showTotals(page);
  await expect(page.getByLabel("Whole building aggregate", { exact: true })).toContainText("CT3");
  await showTotals(page);
  await expect(page.getByLabel("Whole building: East", { exact: true })).toHaveCount(0);
  await links.first().getByRole("button", { name: "Keep totals independent" }).click();
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  expect((await fixture.state()).stored.configuration.totals_migration.legacy_parent_links).toHaveLength(2);
  await page.getByRole("button", { name: "Confirm unchanged configuration" }).click();
  await expect.poll(async () => (await fixture.state()).stored.configuration.totals_migration.legacy_parent_links).toEqual([
    { child_id: "west", proposed_parent_id: "building" }]);
  expect((await fixture.state()).builder_calls.filter((call: string) => ["write", "compile", "upload"].includes(call))).toEqual([]);
});

test("adopted board totals remain editable beside a custom overall with hidden kWh", async ({ page }) => {
  const fixture = await totalsFixture(page, "custom-overall");
  await openInventory(page, fixture.url);
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Overall meter total Watts", exact: true })).toHaveCount(0);
  await expect(page.getByText("Overall meter total uses a custom formula.", { exact: false })).toBeVisible();
  for (const output of ["Watts", "Amps", "kWh"]) {
  await showTotals(page);
    const control = page.getByRole("switch", { name: `Main Board total ${output}`, exact: true });
    await expect(control).toBeEnabled();
    await expect(control).not.toBeChecked();
    await control.check();
  }
  await showTotals(page);
  if (!(await page.locator("details.advanced-totals").evaluate((element) => (element as HTMLDetailsElement).open))) await page.locator("#advanced-totals-heading").press("Enter");
  const existingEnergy = page.getByRole("checkbox", { name: "House Total kWh", exact: true });
  await expect(existingEnergy).toBeChecked();
  await expect(existingEnergy).toBeEnabled();
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await page.getByRole("button", { name: "Save and validate configuration" }).click();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await page.getByRole("button", { name: "Install on meter", exact: true }).click();
  await expect.poll(async () => (await fixture.state()).stored.configuration.default_totals.boards[0].outputs).toEqual({ watts: true, amps: true, kwh: true });
  await openInventory(page, fixture.url);
  await showTotals(page);
  for (const output of ["Watts", "Amps", "kWh"]) {
  await showTotals(page);
    const control = page.getByRole("switch", { name: `Main Board total ${output}`, exact: true });
    await expect(control).toBeChecked();
    const dismissed = page.waitForEvent("dialog");
    const cancelClick = control.click();
    const warning = await dismissed;
    expect(warning.message()).toContain(`Main Board total ${output}`);
    expect(warning.message()).toContain("Home Assistant");
    await warning.dismiss(); await cancelClick;
    await expect(control).toBeChecked();
    const accepted = page.waitForEvent("dialog");
    const confirmClick = control.click();
    await (await accepted).accept(); await confirmClick;
    await expect(control).not.toBeChecked();
  }
});

test("non-helper opening performs no write and explicit adoption is a metadata-only transaction", async ({ page }) => {
  const fixture = await totalsFixture(page, "non-helper");
  await openInventory(page, fixture.url);
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Overall meter total Watts", exact: true })).toBeDisabled();
  expect((await fixture.state()).builder_calls).not.toContain("write");
  await page.getByRole("button", { name: "Adopt managed totals", exact: true }).click();
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Overall meter total Watts", exact: true })).toBeEnabled();
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  expect((await fixture.state()).stored.configuration.totals_managed).toBe(false);
  await page.getByRole("button", { name: "Confirm unchanged configuration" }).click();
  await expect.poll(async () => (await fixture.state()).stored.configuration.totals_managed).toBe(true);
  expect((await fixture.state()).builder_calls.filter((call: string) => ["write", "compile", "upload"].includes(call))).toEqual([]);
});

test("adoption review uses one authoritative source diff before any write", async ({ page }) => {
  const fixture = await totalsFixture(page, "non-helper");
  await openInventory(page, fixture.url);
  await showTotals(page);
  await page.getByRole("button", { name: "Adopt managed totals", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await showTotals(page);
  await page.getByRole("switch", { name: "Overall meter total Watts", exact: true }).uncheck();
  await showCircuitEditor(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await page.getByRole("region", { name: "Review changes" }).getByText("Configuration differences", { exact: true }).click();
  const diff = page.getByLabel("Configuration file diff", { exact: true });
  await expect(diff).toBeVisible();
  await expect(diff).toContainText("totalWattsMain");
  await expect(diff).toContainText("internal: true");
  await expect(page.getByLabel("Configuration file diff", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Exact source-aware additions and helper blocks (server transaction diff)", { exact: true })).toHaveCount(0);
  expect((await fixture.state()).builder_calls).not.toContain("write");
});

test("stale semantics and runtime-only fixtures never write merely by opening", async ({ page }) => {
  for (const name of ["stale-semantics", "runtime-only"]) {
    const fixture = await totalsFixture(page, name);
    await openEntry(page, fixture.url);
    await expect(page.locator("#step-heading")).toHaveText(name === "runtime-only" ? "Calibration — optional" : "Review Existing Setup");
    expect((await fixture.state()).builder_calls).not.toContain("write");
  }
});

test("disabled automatic and native-parent fixture inventories render saved intent", async ({ page }) => {
  const off = await totalsFixture(page, "automatic-off");
  await openInventory(page, off.url);
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Create Mains total", exact: true })).not.toBeChecked();
  const parent = await totalsFixture(page, "native-parent");
  await openInventory(page, parent.url);
  await showTotals(page);
  if (!(await page.locator("details.advanced-totals").evaluate((element) => (element as HTMLDetailsElement).open))) await page.locator("#advanced-totals-heading").press("Enter");
  await showTotals(page);
  await expect(page.getByLabel("Whole building: Main Board total", { exact: true })).toBeChecked();
  await showTotals(page);
  await expect(page.getByLabel("Whole building: Add-on 1 total", { exact: true })).toBeChecked();
});

function voltageCalibration(frame: Frame) {
  const referenceId = String(frame.reference_id); const reference = Number(frame.reference_voltage);
  const board = referenceId === "main" ? 0 : Number(referenceId.replace("addon", ""));
  return [1, 2].map((group) => {
    const groupKey = board ? `addon${board}_${group}` : `main_${group}`;
    const first = board * 6 + (group - 1) * 3 + 1;
    return { state: "applied_pending_restart_verification", group_key: groupKey, phase: null,
      changed_channels: [first, first + 1, first + 2], iteration: 1,
      before_values: [reference - 0.1, reference - 0.1, reference - 0.1], after_values: [reference, reference, reference], error_percent_values: [0, 0, 0], retry_allowed: false,
      gain_evidence: { connection_generation: 2, operation_sequence: 7, instance_id: board ? groupKey : `meter_main${group}`,
        phases: ["A", "B", "C"].map((phase) => ({ phase, measured_voltage: reference, measured_current: 0,
          reference_voltage: reference, reference_current: 0, old_voltage_gain: 7305, new_voltage_gain: 7305,
          old_current_gain: 5500, new_current_gain: 5500 })), flash_saved: true, register_mismatch_phases: [], calibration_disabled: false,
        matching_lines: ["[CALIBRATION] voltage gain saved"] }, restore_evidence: null };
  });
}

async function reviewChannel(page: Page, channel: number): Promise<void> {
  if (channel === 42) {
    await page.getByRole("tab", { name: "Add-on 6" }).click();
  }
  await page.getByLabel(`CT${channel} name`).fill(`Load ${channel}`);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
}

async function chooseCalibration(page: Page, pattern: RegExp): Promise<void> {
  if (pattern.source.includes("Full")) await page.getByText("Advanced calibration", { exact: true }).click();
  await page.getByRole("radio", { name: pattern.source.includes("Full") ? /Include offset calibration/ : pattern.source.includes("Standard") ? /Calibrate voltage and current/ : pattern }).check();
  await page.locator('[data-action="start-calibration"]').click();
}

async function reachCurrent(page: Page, channel: number): Promise<void> {
  if (channel === 42) {
    await page.getByRole("tab", { name: "Add-on 6" }).click();
  }
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Choose calibration" })).toBeVisible();
  await chooseCalibration(page, /Full calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Offset", exact: true })).toBeVisible();
  const offsetCopy = await page.locator(".offset-step").textContent() ?? "";
  expect(offsetCopy.indexOf("open-circuit CT")).toBeLessThan(offsetCopy.indexOf("Unplug the voltage transformer"));
  await expect(page.getByRole("button", { name: "Run Stage 1 calibration" })).toBeDisabled();
  await page.getByRole("button", { name: "Skip offset calibration" }).click();
  await page.getByRole("button", { name: "Continue to Voltage", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Voltage", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Keep existing voltage calibration", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Current", exact: true })).toBeVisible();
}

test("native mocked HA websocket covers automatic onboarding after rescan discovery", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { addons: 6, rescan: ["none", "device"], importable: true });
  await page.goto("/test/harness.html");
  await expect(page.locator("details.new-meter > summary")).toBeVisible();

  await page.locator('[data-action="rescan"]').click();
  await expect(page.locator("details.new-meter > summary")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Choose meter", exact: true })).toBeVisible();
  await expect(page.getByText(/(?:USB flash|installation|provisioning) complete/i)).toHaveCount(0);
  await page.locator('[name="addon-count"][value="6"]').locator("..").click();
  await page.locator('[name="connection-type"][value="ethernet_waveshare"]').locator("..").click();
  await expect(page.getByText("(15, 26)")).toBeVisible();
  await page.locator('[data-action="rescan"]').click();
  await expect(page.getByText("Device added to Home Assistant. Importing into ESPHome Builder…")).toBeVisible();
  await expect(page.getByText("Meter imported into ESPHome Builder.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meter Settings", exact: true })).toBeVisible();

  expect(frames[0]).toEqual({ type: "auth", access_token: "playwright-token" });
  const intents = frames.filter((frame) => frame.type.endsWith("/set_installer_intent"));
  expect(intents).toMatchObject([{ addon_count: 0, connection_type: "wifi" },
    { addon_count: 6, connection_type: "ethernet_waveshare" }]);
  expect(operations(frames).filter((operation) => operation === "adopt_device")).toHaveLength(1);
  expect(operations(frames).filter((operation) => operation === "subscribe_setup")).toHaveLength(2);
  expect(operations(frames)).toEqual(expect.arrayContaining(["setup_status", "get_topology"]));
});

test("multiple newly discovered meters wait for an Import click", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { setupEvent: "devices", importable: true });
  await page.goto("/test/harness.html");

  await expect(page.getByRole("button", { name: "Import" })).toHaveCount(2);
  expect(operations(frames)).not.toContain("adopt_device");
  await page.getByRole("button", { name: "Import" }).first().click();
  await expect.poll(() => operations(frames).filter((operation) => operation === "adopt_device").length).toBe(1);
});

test("Find, inspect, and adopt keeps custom meter work behind the explicit boundary", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { scenario: "existing-inspection" });
  await page.goto("/test/harness.html");

  await page.getByText("Meter not listed?", { exact: true }).click();
  await page.getByRole("button", { name: "Find another ESPHome meter" }).click();
  await expect(page.getByRole("button", { name: "Inspect", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(page.getByText("passed inspection.")).toBeVisible();
  await page.getByRole("button", { name: "Adopt inspected meter" }).click();
  await expect(page.getByText("Meter imported into ESPHome Builder.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meter Settings", exact: true })).toBeVisible();

  const ordered = operations(frames);
  expect(ordered.indexOf("list_existing_meters")).toBeLessThan(ordered.indexOf("inspect_existing_meter"));
  expect(ordered.indexOf("inspect_existing_meter")).toBeLessThan(ordered.indexOf("adopt_device"));
  expect(frames.find((frame) => frame.type.endsWith("/adopt_device"))?.device_id).toBe("meter-2");
  expect(ordered).toEqual(expect.arrayContaining(["get_meter_configuration", "get_topology"]));
});

test("stale existing-meter inspection remains actionable", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { scenario: "existing-inspection", existingOutcome: "inspect-stale" });
  await page.goto("/test/harness.html");

  await page.getByText("Meter not listed?", { exact: true }).click();
  await page.getByRole("button", { name: "Find another ESPHome meter" }).click();
  await page.getByRole("button", { name: "Inspect", exact: true }).click();

  await expect(page.getByRole("alert")).toContainText("selected device changed or is no longer available");
  expect(operations(frames)).not.toContain("adopt_device");
});

test("busy existing-meter adoption stays on setup without rebinding", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { scenario: "existing-inspection", existingOutcome: "adopt-busy" });
  await page.goto("/test/harness.html");

  await page.getByText("Meter not listed?", { exact: true }).click();
  await page.getByRole("button", { name: "Find another ESPHome meter" }).click();
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await page.getByRole("button", { name: "Adopt inspected meter" }).click();

  await expect(page.getByRole("alert")).toContainText("Finish or cancel current work before importing another meter");
  await expect(page.getByRole("heading", { name: "Choose meter", exact: true })).toBeVisible();
  expect(operations(frames)).toContain("adopt_device");
  expect(operations(frames)).not.toContain("get_topology");
});

test("runtime offset limitation keeps calibration-only skip without a prep promise", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { scenario: "calibration-unavailable" });
  await openInventory(page);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Choose calibration", exact: true })).toBeVisible();
  await chooseCalibration(page, /Full calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Offset", exact: true })).toBeVisible();
  await expect(page.getByText("Offset calibration is not available on this firmware.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare reviewed official calibration controls" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Skip offset calibration" })).toBeVisible();
  expect(operations(frames)).not.toContain("prepare_calibration");
});

test("missing calibration controls can be prepared before starting a session", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { scenario: "calibration-missing" });
  await openMeter(page);
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.locator('[data-action="continue"]').click();
  await chooseCalibration(page, /Standard calibration/);
  await expect(page.getByRole("heading", { name: "Install Configuration", exact: true })).toBeVisible();
  expect(operations(frames)).not.toContain("start_session");
  await page.getByRole("button", { name: "Save and validate configuration" }).click();
  await expect(page.getByRole("button", { name: "Build firmware" })).toBeEnabled();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await expect(page.getByRole("button", { name: "Install on meter" })).toBeEnabled();
  await page.getByRole("button", { name: "Install on meter" }).click();
  await showCircuitEditor(page);
  await expect(page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true })).toBeEnabled();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Choose calibration", exact: true })).toBeVisible();
  await chooseCalibration(page, /Full calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  expect(operations(frames)).toEqual(expect.arrayContaining(["prepare_calibration", "apply_ct_config", "compile_ct_config", "install_ct_config", "start_session"]));
});

test("inline provisioning resolves selected manifests without popup, navigation, credentials, or URL payloads", async ({ page }) => {
  const firmwareRequests: string[] = [];
  const frames = await mockHomeAssistant(page, { firmwareRequests });
  const popups: Page[] = [];
  const navigations: string[] = [];
  page.on("popup", (popup) => popups.push(popup));
  page.on("framenavigated", (frame) => { if (frame === page.mainFrame()) navigations.push(frame.url()); });
  await page.goto("/test/harness.html");

  const manifest = () => page.locator("esp-web-install-button").evaluate((element) =>
    (element as HTMLElement & { manifest: string }).manifest,
  );
  const manifestUrl = (productId: string, version: string) =>
    `https://circuitsetup.github.io/ESPWebInstaller/manifests/manifest_${productId}-${version}.json`;
  await expect.poll(manifest).toBe(manifestUrl("6chan_energy_meter_main_board", "2026.8.0"));
  expect(firmwareRequests).toEqual([FIRMWARE_INDEX_URL]);
  await expect(page.getByText("6chan_energy_meter_main_board · ESPHome 2026.8.0", { exact: true })).toBeVisible();
  expect(await page.locator(".setup-step").evaluate((step) => {
    const order = [
      step.querySelector('[name="addon-count"]')?.closest("fieldset"),
      step.querySelector('[name="connection-type"]')?.closest("fieldset"),
      step.querySelector('[aria-labelledby="jumper-heading"]'),
      step.querySelector('[data-action="firmware-version"]'),
      step.querySelector("esp-web-install-button"),
      step.querySelector(".next-steps"),
      step.querySelector('[data-action="rescan"]'),
    ];
    return order.slice(1).every((element, index) => Boolean(order[index] && element &&
      order[index].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING));
  })).toBe(true);
  await expect(page.locator('esp-web-install-button [slot="unsupported"]')).toContainText("Chromium with Web Serial");
  await expect(page.locator('esp-web-install-button [slot="not-allowed"]')).toContainText("HTTPS or localhost");

  await page.locator('[name="addon-count"][value="1"]').locator("..").click();
  await expect.poll(manifest).toBe(manifestUrl("6chan_energy_meter_1-addon", "2026.8.0"));
  await page.locator('[name="addon-count"][value="6"]').locator("..").click();
  await page.locator('[name="connection-type"][value="ethernet_lilygo"]').locator("..").click();
  await expect.poll(manifest).toBe(manifestUrl("6chan_energy_meter_6-addons_ethernet", "2026.8.0"));
  await page.locator('[name="connection-type"][value="ethernet_waveshare"]').locator("..").click();
  await expect.poll(manifest).toBe(manifestUrl("6chan_energy_meter_6-addons_ethernet_waveshare", "2026.8.0"));
  await page.locator('[data-action="firmware-version"]').selectOption("2026.7.0");
  await expect.poll(manifest).toBe(manifestUrl("6chan_energy_meter_6-addons_ethernet_waveshare", "2026.7.0"));

  const credentialInputs = await page.locator("input").evaluateAll((inputs) => inputs.filter((input) =>
    ["name", "aria-label", "autocomplete", "data-testid", "placeholder"].some((attribute) =>
      /ssid|password|passphrase|credentials/i.test(input.getAttribute(attribute) ?? "")),
  ).map((input) => input.outerHTML));
  const frameKeys = (value: unknown): string[] => Array.isArray(value) ? value.flatMap(frameKeys)
    : value && typeof value === "object" ? Object.entries(value).flatMap(([key, entry]) => [key, ...frameKeys(entry)]) : [];
  const payloadKeys = frames.flatMap(frameKeys);
  expect(credentialInputs).toEqual([]);
  expect(payloadKeys.filter((key) => /ssid|password|passphrase|credentials/i.test(key))).toEqual([]);
  expect(JSON.stringify(frames)).not.toMatch(/manifest|binary(?:_url)?|firmware_url/i);
  expect(popups).toEqual([]);
  expect(navigations).toEqual([page.url()]);
});

test("a firmware catalog failure leaves Retry and Rescan available", async ({ page }) => {
  await mockHomeAssistant(page, { firmwareIndex: null });
  await page.goto("/test/harness.html");

  await expect(page.getByText("Firmware catalog could not be loaded.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rescan for device", exact: true })).toBeVisible();
});

test("six-channel inventory routes canonical edits through Meter Settings and full preview", async ({ page }) => {
  const frames = await mockHomeAssistant(page);
  await openInventory(page);
  await expect(page.locator('[data-ct-row]')).toHaveCount(6);
  await expect(page.locator('[data-group-nav]')).toHaveCount(0);
  await expect(page.locator('.ct-index')).toHaveText(["CT1", "CT2", "CT3", "CT4", "CT5", "CT6"]);
  await expect(page.locator('.row-count')).toHaveText("Showing 1–6 of 6 CTs");
  await page.setViewportSize({ width: 900, height: 900 });
  expect(await page.locator('.ct-table').evaluate((table) => getComputedStyle(table).overflowX)).toBe("auto");
  await page.setViewportSize({ width: 1280, height: 720 });
  const alignment = await page.locator('.name-mode label').evaluateAll((labels) => labels.map((label) => {
    const input = label.querySelector('input')!.getBoundingClientRect();
    const row = label.getBoundingClientRect();
    return Math.abs(input.y + input.height / 2 - row.y - row.height / 2);
  }));
  expect(alignment.every((difference) => difference < 1)).toBe(true);
  await editCircuit(page, 4);
  await expect(page.getByLabel("CT4 model")).toHaveValue("custom");
  await editCircuit(page, 4);
  await expect(page.getByLabel("CT4 custom gain")).toBeVisible();
  await expect(page.getByLabel("CT4 custom label")).toHaveCount(0);
  await expect(page.locator(".row-toggle")).toHaveCount(0);
  await page.locator("details.technical-details").nth(3).locator("summary").click();
  await editCircuit(page, 4);
  await expect(page.getByLabel("CT4 custom gain")).toHaveValue("27518");
  await editCircuit(page, 1);
  const firstDetails = page.locator("details.technical-details").first();
  await firstDetails.locator("summary").click();
  await editCircuit(page, 1);
  await page.getByLabel("CT1 manual multiplier").check();
  await editCircuit(page, 1);
  const desktopMultiplierLayout = await page.getByLabel("CT1 manual multiplier").evaluate((input) => {
    const row = input.closest(".ct-reporting-multiplier")!;
    const dt = row.querySelector("dt")!.getBoundingClientRect();
    const dd = row.querySelector("dd")!.getBoundingClientRect();
    const override = input.closest("label")!.getBoundingClientRect();
    return { dtTop: dt.top, ddTop: dd.top, overrideTop: override.top };
  });
  expect(Math.abs(desktopMultiplierLayout.dtTop - desktopMultiplierLayout.ddTop)).toBeLessThan(2);
  expect(Math.abs(desktopMultiplierLayout.ddTop - desktopMultiplierLayout.overrideTop)).toBeLessThan(2);
  await page.setViewportSize({ width: 390, height: 844 });
  await editCircuit(page, 1);
  await page.getByLabel("CT1 manual multiplier").check();
  const multiplierLayout = await page.getByLabel("CT1 multiplier").evaluate((select) => {
    const row = select.closest(".ct-reporting-multiplier")!;
    const dd = select.parentElement!;
    return { display: getComputedStyle(dd).display, wrap: getComputedStyle(dd).flexWrap,
      selectWidth: select.getBoundingClientRect().width, rowWidth: row.getBoundingClientRect().width };
  });
  expect(multiplierLayout).toMatchObject({ display: "flex", wrap: "wrap" });
  expect(multiplierLayout.selectWidth).toBeLessThan(multiplierLayout.rowWidth);
  await page.getByLabel("Home Assistant names only").check();
  await expect(page.getByLabel("CT1 model")).toHaveCount(0);
  await expect(page.getByLabel("CT1 multiplier")).toHaveCount(0);
  await showCircuitEditor(page);
  await page.getByLabel("CT1 name").fill("Kitchen mains");
  await page.getByRole("button", { name: "Review Home Assistant names", exact: true }).click();
  await expect(page.locator(".label-review")).toContainText("Kitchen mains");
  expect(operations(frames)).not.toContain("set_ha_labels");
  await page.locator('[data-action="apply-labels"]').click();
  await expect(page.locator(".label-review")).toContainText("2 of 2 names saved.");
  expect(operations(frames).filter((value) => value === "set_ha_labels")).toHaveLength(1);
  expect(frames.find(frame => frame.type.endsWith("/set_ha_labels"))).toMatchObject({preview_id: "c".repeat(32), changes: [{channel: 1, name: "Kitchen mains"}]});
  expect(operations(frames)).not.toContain("preview_ct_config");

  await page.getByRole("button", { name: "Return to circuits", exact: true }).click();
  await expect(page.locator("#step-heading")).toHaveText("Circuits & CTs");
  await page.getByLabel("Meter configuration").check();
  await showCircuitEditor(page);
  await page.getByLabel("CT2 name").fill("Kitchen mains");
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  expect(operations(frames)).toContain("preview_meter_configuration");
  expect(operations(frames)).not.toContain("preview_ct_config");
  const preview = frames.find((frame) => frame.type.endsWith("/preview_meter_configuration"))!;
  expect(preview.configuration).toMatchObject({ meter: { friendly_name: "Energy meter" } });
  expect(JSON.stringify(preview.configuration)).not.toContain("authoritative");
  expect(JSON.stringify(preview.configuration)).not.toContain("warnings");
});

test("review Back abandons the consumed preview and reuses preserved edits with a fresh plan", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { consumePlans: true });
  await openInventory(page);
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByLabel("Friendly name").fill("Preserved meter");
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();

  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.locator("#step-heading")).toHaveText("Circuits & CTs");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByLabel("Friendly name")).toHaveValue("Preserved meter");
  await page.getByLabel("Friendly name").fill("Corrected meter");
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();

  const previews = frames.filter((frame) => frame.type.endsWith("/preview_meter_configuration"));
  expect(previews.map((frame) => frame.plan_id)).toEqual(["b".repeat(32), "c".repeat(32)]);
  expect(previews[1]?.configuration).toMatchObject({ meter: { friendly_name: "Corrected meter" },
    multi_reference_preparation_acknowledged: false });
  expect(operations(frames).filter((operation) => operation === "abandon_ct_config")).toHaveLength(1);
  expectLatestSourceBinding(frames, "abandon_ct_config");
});

test("review Back rejects stale drafts when the source changed externally", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { consumePlans: true, freshSourceChanged: true });
  await openInventory(page);
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByLabel("Friendly name").fill("Stale draft");
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await page.getByRole("button", { name: "Back" }).click();

  await expect(page.locator("#step-heading")).toHaveText("Circuits & CTs");
  await expect(page.getByRole("alert")).toContainText("source changed");
  await expect(page.getByRole("alert")).toContainText("drafts were not restored");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByLabel("Friendly name")).toHaveValue("External meter");
  await page.getByLabel("Friendly name").fill("Reviewed external meter");
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();

  const previews = frames.filter((frame) => frame.type.endsWith("/preview_meter_configuration"));
  expect(previews).toHaveLength(2);
  expect(previews[1]).toMatchObject({ plan_id: "c".repeat(32), source_sha256: "f".repeat(64),
    configuration: { meter: { friendly_name: "Reviewed external meter" } } });
  expect(JSON.stringify(previews[1]?.configuration)).not.toContain("Stale draft");
});

test("Meter Settings package choices stay in the canonical preview payload", async ({ page }) => {
  const frames = await mockHomeAssistant(page);
  await openInventory(page);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "Meter Settings", exact: true })).toBeVisible();
  await openAdvancedMeterSettings(page);
  await page.locator('[data-feature="status_fields"][data-board="0"]').check();
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  const preview = frames.find((frame) => frame.type.endsWith("/preview_meter_configuration"))!;
  expect(preview.configuration).toMatchObject({ power_quality: [false], status_fields: [true] });
});

test("package choices appear only after the first meter configuration load", async ({ page }) => {
  const frames = await mockHomeAssistant(page);
  await openMeter(page);
  await expect(page.getByRole("heading", { name: "Meter Settings", exact: true })).toBeVisible();
  await openAdvancedMeterSettings(page);
  await page.locator('[data-feature="status_fields"][data-board="0"]').check();
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  const preview = frames.find((frame) => frame.type.endsWith("/preview_meter_configuration"))!;
  expect(preview.configuration).toMatchObject({ status_fields: [true] });
});

test("an unchanged configuration continues without building or uploading firmware", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { unchangedConfig: true });
  await openInventory(page);
  await editCircuit(page, 1);
  await page.getByLabel("CT1 role").selectOption("grid");
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  await expect(page.getByText("Configuration file is unchanged.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Build firmware" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Install on meter" })).toHaveCount(0);
  await expect(page.locator('.action-footer').getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Confirm unchanged configuration" }).click();
  await expect(page.locator('.action-footer').getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ })).toBeEnabled();
  await page.locator('.action-footer').getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Calibration — optional" })).toBeVisible();
  expect(operations(frames)).toContain("apply_ct_config");
  expect(operations(frames)).not.toContain("compile_ct_config");
  expect(operations(frames)).not.toContain("install_ct_config");
});

test("validation failure exposes evidence and performs only a user-requested rollback", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { outcome: "validation" });
  await openInventory(page);
  await reviewChannel(page, 1);
  await page.getByText("Configuration differences", { exact: true }).click();
  await expect(page.getByLabel("Configuration file diff")).toContainText("<redacted>");
  await page.getByRole("button", { name: "Save and validate configuration" }).click();
  await expect(page.locator(".recovery-panel").filter({ hasText: "validation_failed" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Rollback" }).click();
  await expect(page.getByText("rolled_back", { exact: true })).toBeVisible();
  expect(operations(frames)).toEqual(expect.arrayContaining(["preview_meter_configuration", "apply_ct_config", "rollback_ct_config"]));
  expect(operations(frames)).not.toContain("compile_ct_config");
  const configurationReads = frames.filter((frame) => frame.type.endsWith("/get_meter_configuration") && frame.response).length;
  await page.locator(".action-footer").getByRole("button", { name: "Back", exact: true }).click();
  await expect.poll(() => frames.filter((frame) => frame.type.endsWith("/get_meter_configuration") && frame.response).length)
    .toBeGreaterThan(configurationReads);
  await expect(page.locator("#step-heading")).toHaveText("Circuits & CTs");
});

test("compile failure blocks upload after a distinct apply acknowledgement", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { outcome: "compile" });
  await openInventory(page);
  await reviewChannel(page, 1);
  await page.getByRole("button", { name: "Save and validate configuration" }).click();
  await expect(page.getByText("Validated", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await expect(page.locator(".recovery-panel").filter({ hasText: "compile_failed" }).first()).toBeVisible();
  expect(operations(frames).filter((value) => value === "apply_ct_config")).toHaveLength(1);
  expect(operations(frames).filter((value) => value === "compile_ct_config")).toHaveLength(1);
  expect(operations(frames)).not.toContain("install_ct_config");
});

test("unchanged CT configuration starts explicit calibration with saved targets", async ({ page }) => {
  const frames = await mockHomeAssistant(page);
  await openInventory(page);
  await expect(page.getByRole("button", { name: "Skip to Calibration", exact: true })).toHaveCount(0);
  const skip = page.getByRole("button", { name: "Continue to calibration", exact: true });
  await skip.click();
  await chooseCalibration(page, /Full calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.locator("#step-heading")).toHaveText("Circuits & CTs");
  await expect(page.getByLabel("CT1 name", { exact: true })).toHaveValue("CT1");
  await skip.click();
  await chooseCalibration(page, /Full calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Offset", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Skip offset calibration" }).click();
  await page.getByRole("button", { name: "Continue to Voltage", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Voltage", exact: true })).toBeVisible();
  await page.locator('.reference-block input').fill("120");
  await page.getByRole("button", { name: "Check stability", exact: true }).click();
  await expect.poll(() => frames.filter((frame) => frame.type.endsWith("/check_stability")).length).toBeGreaterThan(0);
  expect(frames.find((frame) => frame.type.endsWith("/check_stability"))).toMatchObject({ target: "voltage", target_id: "main" });
  await page.getByRole("button", { name: "Calibrate voltage", exact: true }).click();
  await expect(page.getByText("Voltage calibration complete for Main Board.")).toBeVisible();
  await page.getByRole("button", { name: /^(Continue to Current|Keep remaining gains and continue)$/, exact: true }).click();
  await page.getByLabel("CT1 reference", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Check stability", exact: true }).click();
  await page.getByRole("button", { name: "Calibrate current", exact: true }).click();
  await expect.poll(() => operations(frames).includes("calibrate_current")).toBe(true);
  expect(operations(frames)).not.toContain("preview_meter_configuration");
  expect(operations(frames)).not.toContain("set_ha_labels");
});

test("verified configuration continues through calibration and finishes only from Summary", async ({ page }) => {
  const frames = await mockHomeAssistant(page);
  await page.goto("/test/harness.html");
  await page.locator('[data-action="rescan"]').click();
  await page.locator('[data-action="configure-device"]').first().click();
  await expect(page.getByRole("heading", { name: "Meter Settings", exact: true })).toBeVisible();
  await page.getByLabel("Friendly name").fill("Installed Meter");
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  await page.getByRole("button", { name: "Save and validate configuration" }).click();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await page.getByRole("button", { name: "Install on meter", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Choose meter" })).toHaveCount(0);
  await page.locator('[data-action="continue"]').click();
  await expect(page.getByRole("heading", { name: "Calibration — optional", exact: true })).toBeVisible();
  await chooseCalibration(page, /Full calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await page.getByRole("button", { name: "Skip offset calibration" }).click();
  await page.getByRole("button", { name: "Continue to Voltage", exact: true }).click();
  await page.locator('.reference-block input').fill("120");
  await page.getByRole("button", { name: "Check stability" }).click();
  await page.getByRole("button", { name: "Calibrate voltage" }).click();
  await page.getByRole("button", { name: /^(Continue to Current|Keep remaining gains and continue)$/, exact: true }).click();
  await page.getByRole("button", { name: /^(Keep existing current calibration|Keep remaining gains and continue)$/, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Restart", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Restart and verify" }).click();
  await expect(page.getByRole("heading", { name: "Save Calibration", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save to ESPHome and install" }).click();
  await page.getByRole("button", { name: "Write verified gains to ESPHome" }).click();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await page.getByRole("button", { name: "Install calibrated firmware" }).click();

  await expect(page.getByRole("heading", { name: "Setup complete", exact: true })).toBeVisible();
  await page.getByText("Configuration and meter details", { exact: true }).click();
  await expect(page.getByText("Installed electrical profile")).toBeVisible();
  await expect(page.getByText("Configuration installed in ESPHome.", { exact: true }).first()).toBeVisible();
  await page.locator('[data-action="finish"]').click();
  await expect(page.getByRole("heading", { name: "Choose meter" })).toBeVisible();
  const ordered = operations(frames);
  expect(ordered.indexOf("install_ct_config")).toBeLessThan(ordered.indexOf("start_session"));
  expect(ordered.indexOf("start_session")).toBeLessThan(ordered.indexOf("restart_and_verify"));
});

test("split-phase Wi-Fi configuration previews, installs, and calibrates a bidirectional main service", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { slowClearCalibration: true });
  await page.goto("/test/harness.html");
  await page.locator('[data-action="rescan"]').click();
  await page.locator('[data-action="configure-device"]').first().click();
  await openAdvancedMeterSettings(page);
  await page.locator('[data-feature="status_fields"][data-board="0"]').check();
  await page.getByLabel("Reporting interval").selectOption("10");
  await page.locator('[data-action="continue-meter-settings"]').click();
  await editCircuit(page, 1);
  await expect(page.getByLabel("CT1 role")).toHaveValue("branch");
  await editCircuit(page, 1);
  await page.getByLabel("CT1 role").selectOption("grid");
  await editCircuit(page, 2);
  await page.getByLabel("CT2 role").selectOption("grid");
  await editCircuit(page, 3);
  await expect(page.getByLabel("CT3 role")).toHaveValue("branch");
  await showTotals(page);
  await expect(page.getByRole("switch", { name: "Create Mains total", exact: true })).toBeChecked();
  await expect(page.getByRole("group", { name: "Mains", exact: true })).toContainText("CT1 + CT2");
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  const preview = frames.find((frame) => frame.type.endsWith("/preview_meter_configuration"))!;
  expect(preview.configuration).toEqual({
    meter: { friendly_name: "Energy meter", electrical_system: "split_phase_120_240", line_frequency_hz: 60, update_interval_s: 10,
      voltage_layout: "standard", voltage_references: [{ reference_id: "main", label: "Main", phase_label: "A/B", nominal_voltage_v: 120,
        transformer_model_id: "default", gain_voltage: 7305, group_keys: ["main_1", "main_2"] }] },
    channels: [
      { channel: 1, enabled: true, name: "CT1", model_id: "cs-ct-200a", reporting_multiplier: 1, role: "grid", voltage_reference_id: "main", custom_gain_ct: null, custom_label: null, burden_output_acknowledged: false },
      { channel: 2, enabled: true, name: "CT2", model_id: "cs-ct-200a", reporting_multiplier: 1, role: "grid", voltage_reference_id: "main", custom_gain_ct: null, custom_label: null, burden_output_acknowledged: false },
      { channel: 3, enabled: true, name: "CT3", model_id: "cs-ct-200a", reporting_multiplier: 1, role: "branch", voltage_reference_id: "main", custom_gain_ct: null, custom_label: null, burden_output_acknowledged: false },
      { channel: 4, enabled: true, name: "CT4", model_id: "custom", reporting_multiplier: 1, role: "branch", voltage_reference_id: "main", custom_gain_ct: 27518, custom_label: "CT4", burden_output_acknowledged: true },
      { channel: 5, enabled: true, name: "CT5", model_id: "cs-ct-200a", reporting_multiplier: 1, role: "branch", voltage_reference_id: "main", custom_gain_ct: null, custom_label: null, burden_output_acknowledged: false },
      { channel: 6, enabled: true, name: "CT6", model_id: "cs-ct-200a", reporting_multiplier: 1, role: "branch", voltage_reference_id: "main", custom_gain_ct: null, custom_label: null, burden_output_acknowledged: false },
    ],
    default_totals: { overall: { watts: true, amps: true, kwh: true }, boards: [] },
    automatic_totals: [{ candidate_id: "grid-ct1-ct2", enabled: true, outputs: { watts: true, amps: false, kwh: true } }],
    aggregates: [], totals_change_intent: { adopt_managed_totals: false, legacy_parent_decisions: [] },
    power_quality: [false], status_fields: [true], multi_reference_preparation_acknowledged: false,
  });
  await page.getByRole("button", { name: "Save and validate configuration" }).click();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await page.getByRole("button", { name: "Install on meter", exact: true }).click();
  await page.locator('[data-action="continue"]').click();
  await chooseCalibration(page, /Full calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await page.getByRole("button", { name: "Skip offset calibration" }).click();
  await page.getByRole("button", { name: "Continue to Voltage", exact: true }).click();
  await page.locator('.reference-block input').fill("120");
  await page.getByRole("button", { name: "Check stability" }).click();
  await page.getByRole("button", { name: "Calibrate voltage" }).click();
  await expect(page.getByText("Voltage calibration complete for Main Board.")).toBeVisible();
  await page.getByRole("button", { name: /^(Continue to Current|Keep remaining gains and continue)$/, exact: true }).click();
  await page.getByRole("button", { name: /^(Keep existing current calibration|Keep remaining gains and continue)$/, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Restart", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Restart and verify" }).click();
  await expect(page.getByRole("heading", { name: "Save Calibration", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save to ESPHome and install" }).click();
  await page.getByRole("button", { name: "Write verified gains to ESPHome" }).click();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await page.getByRole("button", { name: "Install calibrated firmware" }).click();
  await expect(page.getByRole("heading", { name: "Setup complete", exact: true })).toBeVisible();
  await page.getByText("Configuration and meter details", { exact: true }).click();
  await expect(page.getByText("Installed electrical profile")).toBeVisible();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Choose meter" })).toBeVisible();
  expect(operations(frames)).toEqual(expect.arrayContaining(["restart_and_verify", "preview_calibrated_gains", "clear_calibration_flash"]));
});

test("one-add-on 230 V configuration preserves scaled PQ circuit semantics without harmonic or peak entities", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { addons: 1, scenario: "single-phase-pq" });
  await openInventory(page);
  await page.getByRole("tab", { name: "Add-on 1" }).click();
  await expect(page.getByLabel("CT7 multiplier")).toHaveValue("4");
  await expect(page.locator(".ct-step")).toContainText(/Divided gain\s*1375/);
  await expect(page.locator(".ct-step")).not.toContainText(/harmonic|peak/i);
  await showCircuitEditor(page);
  await page.getByLabel("CT7 name").fill("Scaled CT7");
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  const preview = frames.find((frame) => frame.type.endsWith("/preview_meter_configuration"))!;
  expect(preview.configuration).toEqual(expect.objectContaining({ meter: expect.objectContaining({ electrical_system: "single_phase_230", line_frequency_hz: 50 }),
    power_quality: [false, true], channels: expect.arrayContaining([expect.objectContaining({ channel: 7, reporting_multiplier: 4 })]),
    aggregates: [] }));
  expect((preview.configuration as { meter: { voltage_references: Array<{ reference_id: string; nominal_voltage_v: number }> } }).meter.voltage_references
    .map(({ reference_id, nominal_voltage_v }) => ({ reference_id, nominal_voltage_v })))
    .toEqual([{ reference_id: "main", nominal_voltage_v: 230 }, { reference_id: "addon1", nominal_voltage_v: 230 }]);
});

test("three voltage references cover each three-phase board exactly once and calibrate reference by reference", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { addons: 2 });
  await page.goto("/test/harness.html");
  await page.locator('[data-action="rescan"]').click();
  await page.locator('[data-action="configure-device"]').first().click();
  await expect(page.getByRole("heading", { name: "Meter Settings", exact: true })).toBeVisible();
  await expect(page.getByLabel("Multi-reference preparation acknowledgement")).not.toBeChecked();
  await page.getByLabel("Electrical system").selectOption("three_phase");
  await page.getByLabel("Line frequency").selectOption("50");
  await page.locator('[data-section="advanced-voltage-options"] summary').click();
  await expect(page.locator(".voltage-reference-card")).toHaveCount(3);
  await expect(page.locator('[data-section="advanced-voltage-options"]')).toContainText("Changes update the draft");
  await expect(page.locator('[data-section="advanced-meter-settings"]')).not.toContainText("Voltage group assignment");
  const cards = await page.locator(".voltage-reference-cards").boundingBox();
  const assignment = await page.getByRole("heading", { name: "Voltage group assignment" }).boundingBox();
  expect(assignment!.y - (cards!.y + cards!.height)).toBeGreaterThanOrEqual(20);
  await page.getByLabel("Multi-reference preparation acknowledgement").check();
  await page.getByLabel("Confirm electrical profile").check();
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  const preview = frames.find((frame) => frame.type.endsWith("/preview_meter_configuration"))!;
  const configuration = preview.configuration as { meter: { electrical_system: string; line_frequency_hz: number;
    voltage_references: Array<{ reference_id: string; group_keys: string[] }> };
    multi_reference_preparation_acknowledged: boolean };
  expect(configuration.meter.electrical_system).toBe("three_phase");
  expect(configuration.meter.line_frequency_hz).toBe(50);
  expect(configuration.meter.voltage_references.map(({ reference_id, group_keys }) => ({ reference_id, group_keys }))).toEqual([
    { reference_id: "main", group_keys: ["main_1", "main_2"] },
    { reference_id: "addon1", group_keys: ["addon1_1", "addon1_2"] },
    { reference_id: "addon2", group_keys: ["addon2_1", "addon2_2"] },
  ]);
  expect(configuration.multi_reference_preparation_acknowledged).toBe(true);
  await page.getByRole("button", { name: "Save and validate configuration" }).click();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await page.getByRole("button", { name: "Install on meter", exact: true }).click();
  await page.locator('[data-action="continue"]').click();
  await chooseCalibration(page, /Full calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await page.getByRole("button", { name: "Skip offset calibration" }).click();
  await page.getByRole("button", { name: "Continue to Voltage", exact: true }).click();
  for (const [board, label] of [[0, "Main Board"], [1, "Add-on 1"], [2, "Add-on 2"]] as const) {
    await page.getByRole("tab", { name: label }).click();
    await page.locator('.reference-block input').fill("230");
    await page.getByRole("button", { name: "Check stability" }).click();
    await page.getByRole("button", { name: "Calibrate voltage" }).click();
    await expect(page.getByText(`Voltage calibration complete for ${label}.`)).toBeVisible();
    expect(board).toBeGreaterThanOrEqual(0);
  }
  const calibrations = frames.filter((frame) => frame.type.endsWith("/calibrate_voltage"));
  expect(calibrations.map((frame) => frame.reference_id)).toEqual(["main", "addon1", "addon2"]);
  expect(calibrations.every((frame) => frame.confirm_iteration === true && frame.reference_voltage === 230)).toBe(true);
});

test("automatic role pairs remain distinct without preset aggregate controls", async ({ page }) => {
  const frames = await mockHomeAssistant(page);
  await openInventory(page);
  await expect(page.getByLabel("Preset channels")).toHaveCount(0);
  await editCircuit(page, 1);
  await page.getByLabel("CT1 role").selectOption("two_pole");
  await editCircuit(page, 2);
  await page.getByLabel("CT2 role").selectOption("two_pole");
  await editCircuit(page, 3);
  await page.getByLabel("CT3 role").selectOption("subpanel");
  await editCircuit(page, 4);
  await page.getByLabel("CT4 role").selectOption("subpanel");
  await editCircuit(page, 5);
  await page.getByLabel("CT5 role").selectOption("grid");
  await editCircuit(page, 6);
  await page.getByLabel("CT6 role").selectOption("grid");
  await showTotals(page);
  for (const [name, formula] of [["Mains", "CT5 + CT6"], ["Subpanel", "CT3 + CT4"], ["Two-pole circuit", "CT1 + CT2"]]) {
    await expect(page.getByRole("group", { name: name!, exact: true })).toContainText(formula!);
  await showTotals(page);
    await expect(page.getByRole("switch", { name: `Create ${name} total`, exact: true })).toBeChecked({ checked: name !== "Two-pole circuit" });
  }
  await showTotals(page);
  await page.getByRole("switch", { name: "Create Two-pole circuit total", exact: true }).check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  const preview = frames.find((frame) => frame.type.endsWith("/preview_meter_configuration"))!;
  expect(preview.configuration).toEqual(expect.objectContaining({
    channels: expect.arrayContaining([
      expect.objectContaining({ channel: 1, enabled: true, role: "two_pole" }),
      expect.objectContaining({ channel: 2, enabled: true, role: "two_pole" }),
      expect.objectContaining({ channel: 3, enabled: true, role: "subpanel" }),
      expect.objectContaining({ channel: 4, enabled: true, role: "subpanel" }),
      expect.objectContaining({ channel: 5, enabled: true, role: "grid" }),
      expect.objectContaining({ channel: 6, enabled: true, role: "grid" }),
    ]),
    aggregates: [], automatic_totals: [
      { candidate_id: "grid-ct5-ct6", enabled: true, outputs: { watts: true, amps: false, kwh: true } },
      { candidate_id: "subpanel-ct3-ct4", enabled: true, outputs: { watts: true, amps: false, kwh: true } },
      { candidate_id: "two-pole-ct1-ct2", enabled: true, outputs: { watts: true, amps: false, kwh: true } },
    ],
  }));
  const graph = frames.filter((frame) => frame.type.endsWith("/preview_total_graph")).at(-1)!.response as TotalGraphPreview;
  expect(graph.automatic_candidates.map((candidate) => [candidate.aggregate_id, candidate.sources])).toEqual([
    ["auto-mains", [{ kind: "channel", channel: 5 }, { kind: "channel", channel: 6 }]],
    ["auto-subpanel", [{ kind: "channel", channel: 3 }, { kind: "channel", channel: 4 }]],
    ["auto-two-pole-ct1-ct2", [{ kind: "channel", channel: 1 }, { kind: "channel", channel: 2 }]],
  ]);
});

test("42-channel separate install/rebind leads through main CT evidence and exact restart verification", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { addons: 6, calibration: "main-success" });
  await openInventory(page);
  await expect(page.locator('[data-board-tab]')).toHaveCount(7);
  await page.getByRole("tab", { name: "Add-on 1" }).click();
  await expect(page.locator('[data-ct-row][aria-label="CT7"] [data-voltage-reference]')).toContainText("Add-on 1");
  await reachCurrent(page, 42);
  await page.getByRole("tab", { name: "Main Board" }).click();
  await page.getByLabel("CT1 reference").fill("5");
  await page.getByRole("button", { name: "Check stability" }).click();
  await expect(page.getByLabel("current Current group 1 stability evidence")).toContainText("CT1");
  await expect(page.getByLabel("current Current group 1 stability evidence")).toContainText("5.00 A");
  await expect(page.getByText("Standard deviation")).toHaveCount(0);
  await page.getByRole("button", { name: "Calibrate current" }).click();
  await expect(page.getByLabel("Calibration evidence").first()).toContainText("Saved in flash: Yes");
  await expect(page.getByText("Current calibration complete for CT1.")).toBeVisible();
  await page.getByRole("button", { name: /^(Keep existing current calibration|Keep remaining gains and continue)$/, exact: true }).click();
  await page.getByRole("button", { name: "Restart and verify" }).click();
  await expect(page.getByRole("heading", { name: "Save Calibration", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save to ESPHome and install" }).click();
  await expect(page.getByRole("heading", { name: "Save verified calibration" })).toBeVisible();
  await page.getByRole("region", { name: "Review changes" }).getByText("Configuration differences", { exact: true }).click();
  await expect(page.getByLabel("Configuration file diff")).toBeVisible();
  await page.getByRole("button", { name: "Write verified gains to ESPHome" }).click();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await page.getByRole("button", { name: "Install calibrated firmware" }).click();
  await expect(page.getByRole("heading", { name: "Setup complete", exact: true })).toBeVisible();
  await expect(page.getByText(/Calibration was saved to YAML/)).toBeVisible();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Choose meter" })).toBeVisible();

  const ordered = operations(frames);
  expect(ordered.indexOf("apply_ct_config")).toBeLessThan(ordered.indexOf("compile_ct_config"));
  expect(ordered.indexOf("compile_ct_config")).toBeLessThan(ordered.indexOf("install_ct_config"));
  expect(frames.find((frame) => frame.type.endsWith("/preview_calibrated_gains"))).toMatchObject({ changes: [] });
  expect(frames.find((frame) => frame.type.endsWith("/acknowledge_safety"))).toMatchObject({ acknowledged: true });
  expect(frames.find((frame) => frame.type.endsWith("/calibrate_current"))).toMatchObject({ references: [{ channel: 1,
    reference: 5 }], pending_multipliers: [], confirm_iteration: true });
  expect(ordered).toContain("restart_and_verify");
  expect(ordered.indexOf("restart_and_verify")).toBeLessThan(ordered.indexOf("preview_calibrated_gains"));
  expect(ordered.indexOf("install_ct_config", ordered.indexOf("preview_calibrated_gains")))
    .toBeLessThan(ordered.indexOf("clear_calibration_flash"));
});

test("add-on CT42 indeterminate disconnect never auto-represses calibration", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { addons: 6, calibration: "addon-indeterminate" });
  await openInventory(page);
  await reachCurrent(page, 42);
  await page.getByRole("tab", { name: "Add-on 6" }).click();
  await page.getByRole("button", { name: "Group 14" }).click();
  await page.getByLabel("CT42 reference").fill("25");
  await page.getByRole("button", { name: "Check stability" }).click();
  await page.getByRole("button", { name: "Calibrate current" }).click();
  await expect(page.getByText("Calibration outcome indeterminate")).toBeVisible();
  await expect(page.getByText("No automatic retry will be made.")).toBeVisible();
  await page.waitForTimeout(150);
  expect(operations(frames).filter((value) => value === "calibrate_current")).toHaveLength(1);
  expect(frames.find((frame) => frame.type.endsWith("/calibrate_current"))).toMatchObject({ references: [{ channel: 42,
    reference: 25 }], confirm_iteration: true });
  expect(operations(frames)).not.toContain("restart_and_verify");
  const priorReconnects = operations(frames).filter((value) => value === "reconnect_session").length;
  await page.getByRole("button", { name: "Reconnect and inspect" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Session reconnected with state" })).toBeVisible();
  expect(operations(frames).filter((value) => value === "reconnect_session").length).toBeGreaterThan(priorReconnects);
  expect(operations(frames).filter((value) => value === "calibrate_current")).toHaveLength(1);
});


// These are deliberately browser-level tests: the assertions inspect the WebSocket
// frames that caused each route change, not panel implementation state.
const mutationOperations = new Set([
  "adopt_device", "preview_meter_configuration", "preview_ct_config", "apply_ct_config",
  "compile_ct_config", "install_ct_config", "abandon_ct_config", "set_ha_labels", "start_session",
  "acknowledge_safety", "reconnect_session", "skip_offset_calibration", "calibrate_voltage", "calibrate_current",
  "calibrate_offset", "restart_and_verify", "complete_calibration_without_changes",
  "preview_calibrated_gains", "clear_calibration_flash", "close_session",
]);

function mutations(frames: Frame[]) {
  return frames.filter((frame) => mutationOperations.has(frame.type.split("/").at(-1)!));
}

async function openAdvancedMeterSettings(page: Page): Promise<void> {
  await page.locator('[data-section="advanced-meter-settings"] summary').click();
}

function expectLatestSourceBinding(frames: Frame[], operation: string) {
  const frame = frames.filter((item) => item.type.endsWith(`/${operation}`)).at(-1);
  expect(frame, `${operation} request`).toBeDefined();
  const before = frames.slice(0, frames.lastIndexOf(frame!));
  const responses = before.map((item) => item.response).filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"));
  if (operation === "preview_meter_configuration" || operation === "preview_ct_config") {
    const source = responses.filter((item) => "plan_id" in item && "source_sha256" in item).at(-1);
    expect(source, `source response before ${operation}`).toBeDefined();
    expect(frame!).toMatchObject({ plan_id: source!.plan_id, source_sha256: source!.source_sha256 });
  } else if (operation === "preview_calibrated_gains") {
    const verification = responses.filter((item) => "verification_id" in item).at(-1);
    const activeSession = responses.filter((item) => "session_id" in item).at(-1);
    expect(verification, "restart response before gain handoff").toBeDefined();
    expect(activeSession, "session response before gain handoff").toBeDefined();
    expect(frame!).toMatchObject({ verification_id: verification!.verification_id, session_id: activeSession!.session_id });
  } else {
    const transactionResponse = responses.filter((item) => "transaction_id" in item && "source_sha256" in item).at(-1);
    expect(transactionResponse, `transaction response before ${operation}`).toBeDefined();
    expect(frame!).toMatchObject({ transaction_id: transactionResponse!.transaction_id });
    if ("source_sha256" in frame!) expect(frame!.source_sha256).toBe(transactionResponse!.source_sha256);
    if (operation === "clear_calibration_flash") {
      const verification = responses.filter((item) => "verification_id" in item).at(-1);
      const activeSession = responses.filter((item) => "session_id" in item).at(-1);
      expect(verification, "restart response before flash clear").toBeDefined();
      expect(activeSession, "session response before flash clear").toBeDefined();
      expect(frame!).toMatchObject({ verification_id: verification!.verification_id, session_id: activeSession!.session_id });
    }
  }
}

async function openMeter(page: Page) {
  await openEntry(page);
}

async function installConfiguration(page: Page) {
  await page.getByRole("button", { name: "Save and validate configuration" }).click();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await page.getByRole("button", { name: "Install on meter" }).click();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
}

async function calibrateVoltageToRestart(page: Page) {
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await page.locator(".reference-block input").fill("120");
  await page.getByRole("button", { name: "Check stability" }).click();
  await page.getByRole("button", { name: "Calibrate voltage" }).click();
  await page.getByRole("button", { name: /^(Continue to Current|Keep remaining gains and continue)$/, exact: true }).click();
  await page.getByRole("button", { name: /^(Keep existing current calibration|Keep remaining gains and continue)$/, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Restart", exact: true })).toBeVisible();
}

async function installVerifiedGains(page: Page) {
  await page.getByRole("button", { name: "Write verified gains to ESPHome" }).click();
  await page.getByRole("button", { name: "Build firmware" }).click();
  await page.getByRole("button", { name: "Install calibrated firmware" }).click();
}

async function reopenAtCalibrationPlan(page: Page) {
  await page.reload();
  await expect(page.locator("#step-heading")).toHaveText("Meter Settings");
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Choose calibration" })).toBeVisible();
}

test("journey 1: new meter imports, installs, then keeps calibration", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { importable: true, setupEvent: "device", oneDevice: true });
  await page.goto("/test/harness.html");
  await expect(page.getByText("Meter imported into ESPHome Builder.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meter Settings", exact: true }).first()).toBeVisible();
  await page.getByLabel("Friendly name").fill("Imported meter");
  await page.getByLabel("Confirm electrical profile").check();
  await page.locator('[data-action="continue-meter-settings"]').click();
  expect(mutations(frames).filter((frame) => !frame.type.endsWith("/adopt_device"))).toEqual([]);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  expectLatestSourceBinding(frames, "preview_meter_configuration");
  await installConfiguration(page);
  await chooseCalibration(page, /Keep existing calibration/);
  await expect(page.getByRole("heading", { name: "Setup complete", exact: true })).toBeVisible();
  await page.getByText("Configuration and meter details", { exact: true }).click();
  await expect(page.getByText("Configuration installed in ESPHome.", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Existing calibration was kept unchanged.").first()).toBeVisible();
  for (const operation of ["apply_ct_config", "compile_ct_config", "install_ct_config"]) expectLatestSourceBinding(frames, operation);
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Choose meter" })).toBeVisible();
});

test("journey 2: new standard calibration reaches restart before gain save", async ({ page }) => {
  const frames = await mockHomeAssistant(page);
  await openMeter(page);
  await page.locator('[data-action="continue-meter-settings"]').click();
  expect(mutations(frames)).toEqual([]);
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await chooseCalibration(page, /Standard calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  await calibrateVoltageToRestart(page);
  await page.getByRole("button", { name: "Restart and verify" }).click();
  await expect(page.getByRole("heading", { name: "Save Calibration", exact: true })).toBeVisible();
  expect(operations(frames)).not.toContain("preview_calibrated_gains");
  await page.getByRole("button", { name: "Save to ESPHome and install" }).click();
  await expect(page.getByRole("heading", { name: "Save verified calibration" })).toBeVisible();
  expectLatestSourceBinding(frames, "preview_calibrated_gains");
  await installVerifiedGains(page);
  await expect(page.getByRole("heading", { name: "Setup complete", exact: true })).toBeVisible();
  for (const operation of ["apply_ct_config", "compile_ct_config", "install_ct_config", "clear_calibration_flash"])
    expectLatestSourceBinding(frames, operation);
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Choose meter" })).toBeVisible();
});

test("restart handoff can be kept in flash before any YAML preview", async ({ page }) => {
  const frames = await mockHomeAssistant(page);
  await openMeter(page);
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await chooseCalibration(page, /Standard calibration/);
  await calibrateVoltageToRestart(page);
  await page.getByRole("button", { name: "Restart and verify" }).click();

  await expect(page.getByRole("heading", { name: "Save Calibration", exact: true })).toBeVisible();
  expect(operations(frames)).not.toContain("preview_calibrated_gains");
  await page.getByRole("button", { name: "Keep calibration on meter" }).click();
  await expect(page.getByRole("heading", { name: "Setup complete", exact: true })).toBeVisible();
  await expect(page.getByText("Calibration is in meter flash; later firmware installs may replace it.").first()).toBeVisible();
  expect(operations(frames)).not.toContain("preview_calibrated_gains");
  expect(operations(frames)).not.toContain("clear_calibration_flash");
});

test("journey 3: runtime-only full calibration keeps verified offsets in flash", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { sourceMode: "runtime" });
  await openMeter(page);
  expect(mutations(frames)).toEqual([]);
  await chooseCalibration(page, /Full calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Offset", exact: true }).first()).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Check measured readiness" }).click();
  await expect(page.getByText("Saved offsets detected; this run will recalibrate this chip.")).toBeVisible();
  await expect(page.getByText("Saved-offset status unknown; this run still requires fresh calibration.")).toBeVisible();
  expect(operations(frames)).not.toContain("calibrate_offset");
  await page.getByRole("button", { name: "Run Stage 1 calibration" }).click();
  await page.getByRole("button", { name: /2\. Active\/reactive power offset/ }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Check measured readiness" }).click();
  await page.getByRole("button", { name: "Run Stage 2 calibration" }).click();
  await page.getByRole("button", { name: "Continue to Voltage", exact: true }).click();
  await page.getByRole("button", { name: "Keep existing voltage calibration", exact: true }).click();
  await page.getByRole("button", { name: /^(Keep existing current calibration|Keep remaining gains and continue)$/, exact: true }).click();
  await page.getByRole("button", { name: "Restart and verify" }).click();
  await expect(page.getByRole("heading", { name: "Setup complete", exact: true })).toBeVisible();
  await expect(page.getByText("Offsets remain in meter flash.").first()).toBeVisible();
  expect(operations(frames).filter((operation) => operation === "calibrate_offset")).toHaveLength(2);
  expect(operations(frames)).not.toContain("preview_calibrated_gains");
});

test("24-channel source review preserves untouched CTs while editing two circuits", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { sourceMode: "legacy", addons: 3 });
  await openMeter(page);
  await expect(page.getByText("Ready for setup", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Review and manage with helper" }).click();
  await page.getByLabel("Confirm electrical profile").check();
  await page.locator('[data-section="advanced-voltage-options"] summary').click();
  await page.getByLabel("Multi-reference preparation acknowledgement").check();
  await page.locator('[data-action="continue-meter-settings"]').click();
  await editCircuit(page, 4);
  await page.getByLabel("CT4 keep existing gain", { exact: true }).uncheck();
  await editCircuit(page, 4);
  await expect(page.getByLabel("CT4 model", { exact: true })).toHaveValue("custom");
  await editCircuit(page, 4);
  await expect(page.getByLabel("CT4 custom gain", { exact: true })).toHaveValue("27518");
  await editCircuit(page, 4);
  await page.getByLabel("CT4 model", { exact: true }).selectOption("cs-ct-200a");
  await editCircuit(page, 4);
  await page.getByLabel("CT4 role", { exact: true }).selectOption("grid");
  await editCircuit(page, 3);
  await page.getByLabel("CT3 model", { exact: true }).selectOption("sct-016");
  await editCircuit(page, 3);
  await page.getByLabel("CT3 burden output acknowledgement", { exact: true }).check();
  await editCircuit(page, 3);
  await page.getByLabel("CT3 role", { exact: true }).selectOption("grid");
  await page.getByLabel("I reviewed used/unused channels and circuit roles").check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Install Configuration", exact: true })).toBeVisible();
  const submitted = frames.find((frame) => frame.type.endsWith("/preview_meter_configuration"))!.configuration as MeterConfigurationRequest;
  expect(submitted.channels).toHaveLength(24);
  expect(submitted.channels[2]).toMatchObject({ model_id: "sct-016", reporting_multiplier: 2, role: "grid" });
  expect(submitted.channels[3]).toMatchObject({ model_id: "cs-ct-200a", reporting_multiplier: 1, role: "grid" });
  for (const channel of submitted.channels.filter((item) => ![3, 4].includes(item.channel))) {
    expect(channel).toMatchObject({ name: `CT${channel.channel}`, model_id: "cs-ct-200a", reporting_multiplier: 1,
      role: "branch", custom_gain_ct: null, custom_label: null });
  }
});

test("journey 4: legacy manage requires review before migration preview", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { sourceMode: "legacy" });
  await openMeter(page);
  await expect(page.getByRole("heading", { name: "Review Existing Setup", exact: true }).first()).toBeVisible();
  expect(mutations(frames)).toEqual([]);
  await page.getByRole("button", { name: "Review and manage with helper" }).click();
  await expect(page.getByRole("heading", { name: "Meter Settings", exact: true }).first()).toBeVisible();
  await page.getByLabel("Confirm electrical profile").check();
  await page.locator('[data-action="continue-meter-settings"]').click();
  await page.getByLabel("I reviewed used/unused channels and circuit roles").check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  await expect(page.getByRole("heading", { name: "Install Configuration", exact: true })).toBeVisible();
  await page.getByRole("region", { name: "Review changes" }).getByText("Configuration differences", { exact: true }).click();
  await expect(page.getByLabel("Configuration file diff")).toBeVisible();
  await installConfiguration(page);
  await chooseCalibration(page, /Keep existing calibration/);
  await expect(page.getByRole("heading", { name: "Review complete", exact: true })).toBeVisible();
  await page.getByText("Configuration and meter details", { exact: true }).click();
  await expect(page.getByText("Migration installed.")).toBeVisible();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Choose meter" })).toBeVisible();
});

test("automatic route waits for authoritative configuration classification", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { sourceMode: "legacy", delayedInventory: true });
  await page.goto("/test/harness.html");
  await page.locator('[data-action="rescan"]').click();
  await page.locator('[data-action="configure-device"]').first().click();
  await expect(page.locator('[data-action="continue"]')).toBeDisabled();
  await expect(page.locator("#step-heading")).toHaveText("Review Existing Setup");
  await expect(page.getByRole("button", { name: "Keep ESPHome configuration and calibrate only" })).toBeVisible();
  expect(mutations(frames)).toEqual([]);
});

test("journey 5: legacy calibrate-only never previews configuration", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { sourceMode: "legacy" });
  await openMeter(page);
  expect(mutations(frames)).toEqual([]);
  await page.getByRole("button", { name: "Keep ESPHome configuration and calibrate only" }).click();
  await chooseCalibration(page, /Standard calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  await calibrateVoltageToRestart(page);
  await page.getByRole("button", { name: "Restart and verify" }).click();
  await expect(page.getByRole("heading", { name: "Save Calibration", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save to ESPHome and install" }).click();
  await expect(page.getByRole("heading", { name: "Save verified calibration" })).toBeVisible();
  await installVerifiedGains(page);
  await expect(page.getByRole("heading", { name: "Review complete", exact: true })).toBeVisible();
  await expect(page.getByText("Calibration gains saved; legacy configuration was not migrated.").first()).toBeVisible();
  expectLatestSourceBinding(frames, "preview_calibrated_gains");
  for (const operation of ["apply_ct_config", "compile_ct_config", "install_ct_config", "clear_calibration_flash"])
    expectLatestSourceBinding(frames, operation);
  expect(operations(frames)).not.toContain("preview_meter_configuration");
  expect(operations(frames)).not.toContain("preview_ct_config");
});

test("journey 6: runtime-only skips every source configuration command", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { sourceMode: "runtime" });
  await openMeter(page);
  await expect(page.getByRole("heading", { name: "Choose calibration" })).toBeVisible();
  await expect(page.getByText("ESPHome source editing is unavailable.")).toBeVisible();
  await expect(page.getByText(/This helper cannot change circuit names, CT models, roles, multipliers, entities, or totals/)).toBeVisible();
  expect(mutations(frames)).toEqual([]);
  const classifiedAt = frames.length;
  await chooseCalibration(page, /Standard calibration/);
  await expect(page.getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
  await calibrateVoltageToRestart(page);
  await page.getByRole("button", { name: "Restart and verify" }).click();
  await expect(page.getByRole("heading", { name: "Setup complete", exact: true })).toBeVisible();
  await expect(page.getByText("Calibration is in meter flash; later firmware installs may replace it.").first()).toBeVisible();
  const afterClassification = operations(frames.slice(classifiedAt));
  expect(afterClassification).not.toContain("get_meter_configuration");
  expect(afterClassification.filter((operation) => ["preview_meter_configuration", "preview_ct_config", "set_ha_labels",
    "apply_ct_config", "compile_ct_config", "install_ct_config", "abandon_ct_config"].includes(operation))).toEqual([]);
});

test("journey 7: freshly imported configuration enters meter review", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { importable: true, sourceMode: "legacy", setupEvent: "devices" });
  await page.goto("/test/harness.html");
  await page.locator('[data-action="rescan"]').click();
  expect(mutations(frames)).toEqual([]);
  await page.getByRole("button", { name: "Import" }).first().click();
  await expect(page.getByText("Meter imported into ESPHome Builder.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meter Settings", exact: true }).first()).toBeVisible();
  expect(mutations(frames).filter((frame) => !frame.type.endsWith("/adopt_device"))).toEqual([]);
});

test("journey 8: an active normal transaction resumes at Install Configuration", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { activeWork: "normal" });
  await page.goto("/test/harness.html");
  await page.locator('[data-action="rescan"]').click();
  await page.locator('[data-action="configure-device"]').first().click();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  expect(mutations(frames)).toEqual([]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Install meter configuration" })).toBeVisible();
  expect(mutations(frames)).toEqual([]);
  expect(operations(frames).filter((operation) => operation === "get_active_work").length).toBeGreaterThan(1);
});

test("a legacy migration transaction resumes without repeating the branch choice", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { activeWork: "normal", sourceMode: "legacy" });
  await page.goto("/test/harness.html");
  await page.locator('[data-action="rescan"]').click();
  await page.locator('[data-action="configure-device"]').first().click();

  await expect(page.getByRole("heading", { name: "Install reviewed helper configuration" })).toBeVisible();
  expect(mutations(frames)).toEqual([]);
});

for (const [activeWork, heading] of [["safety", "Safety"], ["ready", "Voltage"]] as const) {
  test(`a legacy calibration-only ${activeWork} session resumes at ${heading}`, async ({ page }) => {
    const frames = await mockHomeAssistant(page, { activeWork, sourceMode: "legacy" });
    await page.goto("/test/harness.html");
    await page.locator('[data-action="rescan"]').click();
    await page.locator('[data-action="configure-device"]').first().click();

    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    expect(mutations(frames)).toEqual([]);
  });
}

test("journey 9: an active calibration handoff resumes at Save Calibration", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { activeWork: "handoff" });
  await page.goto("/test/harness.html");
  await page.locator('[data-action="rescan"]').click();
  await page.locator('[data-action="configure-device"]').first().click();
  await expect(page.getByRole("heading", { name: "Save verified calibration" })).toBeVisible();
  expect(mutations(frames)).toEqual([]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Save verified calibration" })).toBeVisible();
  expect(mutations(frames)).toEqual([]);
  expect(operations(frames).filter((operation) => operation === "get_active_work").length).toBeGreaterThan(1);
});

test("a legacy calibration-only handoff resumes without repeating the branch choice", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { activeWork: "handoff", sourceMode: "legacy" });
  await page.goto("/test/harness.html");
  await page.locator('[data-action="rescan"]').click();
  await page.locator('[data-action="configure-device"]').first().click();

  await expect(page.getByRole("heading", { name: "Save verified calibration" })).toBeVisible();
  expect(mutations(frames)).toEqual([]);
});

test("journey 10: mobile phases only advance as the conditional flow advances", async ({ page }) => {
  const frames = await mockHomeAssistant(page, { sourceMode: "legacy" });
  await page.setViewportSize({ width: 390, height: 844 });
  await openMeter(page);
  const progress = page.locator(".mobile-progress");
  await expect(progress).toContainText(/Phase \d+ of \d+/);
  const phase = async () => Number((await progress.textContent())?.match(/Phase (\d+) of/)?.[1]);
  const first = await phase();
  expect(mutations(frames)).toEqual([]);
  await page.getByRole("button", { name: "Review and manage with helper" }).click();
  await page.getByLabel("Confirm electrical profile").check();
  await page.locator('[data-action="continue-meter-settings"]').click();
  const second = await phase();
  await page.getByLabel("I reviewed used/unused channels and circuit roles").check();
  await page.getByRole("button", { name: /^(Continue|Continue to calibration|Review configuration changes|Save Home Assistant names)$/ }).click();
  const third = await phase();
  expect(second).toBeGreaterThan(first);
  expect(third).toBeGreaterThan(second);
});

for (const addons of [0, 6]) test(`workflow visual evidence ${addons ? 42 : 6} CT desktop and mobile`, async ({ page }, testInfo) => {
  await mockHomeAssistant(page, { addons });
  await openInventory(page);
  await expect(page.locator('[data-ct-row]')).toHaveCount(6);
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await expect(page.locator('#step-heading')).toHaveText('Circuits & CTs');
    await expect(page.locator('vite-error-overlay')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`circuits-${addons ? 42 : 6}-${viewport.width}.png`), fullPage: false });
    if (addons) {
      await page.getByRole('tab', { name: /^Add-on 6(?: · CT37–42)?/ }).click();
      await expect(page.getByLabel('CT42 name', { exact: true })).toBeVisible();
    }
    const visibleRows = page.locator('.compact-editor .circuit-summary');
    await (await visibleRows.count() ? visibleRows.first() : page.locator('[data-ct-row]').first()).scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath(`circuits-${addons ? 42 : 6}-${viewport.width}-rows.png`), fullPage: false });
  }
  expect(page.url()).toContain('/test/harness.html');
  await expect(page).toHaveTitle('CircuitSetup Energy Meter Helper QA');
  expect(consoleErrors.get(page)).toEqual([]);
});
