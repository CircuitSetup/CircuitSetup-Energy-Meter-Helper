import { render } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../src/index";
import { espWebInstaller } from "../src/components/esp-web-installer";
import { configReview } from "../src/components/config-review-step";
import { buildInstallStep } from "../src/components/build-install-step";
import { summaryOutcome, summaryStep } from "../src/components/summary-step";
import type { HomeAssistant } from "../src/api";
import type { CircuitSetupPanel } from "../src/panel";
import { changesFromDrafts, circuitConfigurationIsValid, ctInventoryStep, draftsAreValid, recommendedReportingMultiplier, type CtDraft } from "../src/components/ct-inventory-step";
import { meterSettingsStep } from "../src/components/meter-settings-step";
import type { FirmwareOption } from "../src/firmware-installer";
import { panelStyles } from "../src/styles";
import type { CircuitAggregate, CtInventory, MeterConfigurationRequest, MeterSettingsDraft, MeterTopology } from "../src/types";
import { activeCalibrationHandoffScenario, activeConfigurationTransactionScenario, device, legacyEditableScenario, meterResponse, newInstallScenario, runtimeOnlyScenario } from "./workflow-scenarios";

const tick = async () => {
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

it("shows affected SPI pins and hardware troubleshooting without allowing Continue", () => {
  const host = document.createElement("div");
  const retry = vi.fn();
  const noop = () => undefined;
  const status = {
    purpose: "install_configuration", transaction_id: "tx", state: "install_confirmation_required", source_sha256: "a".repeat(64),
    changes: [], redacted_diff: "", rollback_available: false,
    evidence: ["meter_communication_failed"], communication_failed_cs_pins: [0, 16],
    progress: ["firmware_compiled", "ota_uploaded"], validation_detail: null, upload_progress: [],
    aggregate_entity_mismatch: false, full_meter_configuration_verified: false,
  } as import("../src/types").TransactionStatus;
  render(buildInstallStep({ purpose: "install_configuration", status: status }, { apply: noop, compile: noop, install: retry, rollback: noop, back: noop, continueFlow: noop }), host);
  const warning = host.querySelector(".recovery-panel");
  expect(warning?.textContent).toContain("Meter chip communication failed");
  expect(warning?.textContent).toContain("GPIO0, GPIO16");
  expect(warning?.textContent).toContain("SPI");
  expect(warning?.textContent).toContain("Power down");
  expect(warning?.textContent).toContain("Confirm the ESP32 model");
  expect(warning?.textContent).toContain("board/connection defaults");
  expect(warning?.textContent).toContain("known-good ESP32");
  expect(warning?.textContent).toContain("update the configuration before rebuilding");
  expect(warning?.textContent).toContain("stays with the add-on");
  expect(host.querySelector('[data-action="continue"]')).toBeNull();
  expect(warning?.textContent).toContain("without another upload");
  [...host.querySelectorAll("button")].find((button) => button.textContent === "Retry verification")?.click();
  expect(retry).toHaveBeenCalledOnce();

  render(buildInstallStep({ purpose: "install_configuration", status: { ...status, state: "verified", evidence: [], communication_failed_cs_pins: [] } }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.querySelector(".recovery-panel")).toBeNull();
  expect(host.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(false);
});


it("renders purpose-specific configuration installation controls", () => {
  const host = document.createElement("div");
  const status = { transaction_id: "1".repeat(32), state: "previewed", source_sha256: "a".repeat(64), changes: [], redacted_diff: "- old\n+ new", rollback_available: true, evidence: ["source_checked"], progress: [], validation_detail: { code: null, error_record_count: 0, reported_error_count: 0, warning_record_count: 1, reported_warning_count: 1 }, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  const noop = () => undefined;

  render(buildInstallStep({ purpose: "install_configuration", status: status }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.textContent).toContain("Install meter configuration");
  expect(host.textContent).toContain("Save and validate configuration");
  expect(host.querySelector(".install-stages")?.textContent).toContain("Build firmware");
  expect(host.querySelector(".install-stages")?.textContent).toContain("Install on meter");
  expect([...host.querySelectorAll("button.primary")].map(button => button.textContent)).toEqual(["Save and validate configuration"]);
  expect(host.querySelector("details pre")?.getAttribute("aria-label")).toBe("Configuration file diff");
  expect(host.querySelector("details")?.textContent).not.toContain("source_checked");

  render(buildInstallStep({ purpose: "save_calibration", status: status }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.textContent).toContain("Save verified calibration");
  expect(host.textContent).toContain("Write verified gains to ESPHome");
  expect(host.textContent).not.toContain("Install calibrated firmware");

  render(buildInstallStep({ purpose: "install_configuration", status: status, configuration: null, impact: null, reviewBackBusy: false, correctionPending: false, pendingAction: "", legacyMigration: true }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.textContent).toContain("Install reviewed helper configuration");
});

it("confirms an unchanged meter configuration without build or install controls", () => {
  const host = document.createElement("div");
  const confirm = vi.fn();
  const status = { transaction_id: "1".repeat(32), state: "previewed", source_sha256: "a".repeat(64),
    changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null,
    upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false,
    full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  const noop = () => undefined;

  render(buildInstallStep({ purpose: "install_configuration", status: status }, { apply: confirm, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.textContent).toContain("Configuration file is unchanged");
  expect(host.textContent).toContain("Confirm unchanged configuration");
  expect(host.textContent).not.toContain("Build firmware");
  expect(host.textContent).not.toContain("Install on meter");
  expect(host.querySelector('[data-action="continue"]')).toBeNull();
  [...host.querySelectorAll("button")].find((button) => button.textContent === "Confirm unchanged configuration")?.click();
  expect(confirm).toHaveBeenCalledOnce();

  render(buildInstallStep({ purpose: "install_configuration", status: { ...status, state: "verified", progress: ["metadata_persisted"] } }, { apply: confirm, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(false);

  render(buildInstallStep({ purpose: "install_configuration", status: { ...status, state: "failed", evidence: ["persistence_failed"] } }, { apply: confirm, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.textContent).toContain("Helper settings could not be saved");
  expect(host.textContent).toContain("No firmware was installed");
  expect(host.textContent).not.toContain("Firmware installed; Helper data was not saved");
});

it("uses normal explicit install controls for stock preparation without flash clearing", () => {
  const host = document.createElement("div");
  const noop = () => undefined;
  const status = { transaction_id: "1".repeat(32), purpose: "offset_preparation", state: "verified", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  render(buildInstallStep({ purpose: "offset_preparation", status: status }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.textContent).toContain("Install offset preparation");
  expect(host.textContent).toContain("It does not calibrate.");
  expect(host.textContent).not.toContain("Retry clearing");
  render(buildInstallStep({ purpose: "offset_finalization", status: { ...status, purpose: "offset_finalization" } }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.textContent).toContain("Install captured offsets");
  expect(host.textContent).toContain("not register readback");
});

it("blocks an install route without an active review", () => {
  const host = document.createElement("div");
  const back = vi.fn();
  const noop = () => undefined;
  render(buildInstallStep({ purpose: "install_configuration", status: null }, { apply: noop, compile: noop, install: noop, rollback: noop, back: back, continueFlow: noop }), host);

  expect(host.textContent).toContain("No active review");
  expect([...host.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["Back"]);
  host.querySelector<HTMLButtonElement>("button")?.click();
  expect(back).toHaveBeenCalledOnce();
});

it("renders the live Install percentage", () => {
  const host = document.createElement("div");
  const status = { transaction_id: "1".repeat(32), state: "installing", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: true, evidence: [], progress: ["firmware_compiled"], validation_detail: null, upload_progress: [{ stage: "uploading", percentage: 48 }], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  const noop = () => undefined;
  render(buildInstallStep({ purpose: "install_configuration", status: status, configuration: null, impact: null, reviewBackBusy: false, correctionPending: false, pendingAction: "install" }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);

  const progress = host.querySelector<HTMLProgressElement>("progress");
  expect(progress?.value).toBe(48);
  expect(progress?.getAttribute("aria-label")).toBe("Install progress: 48%");
});

it("reports that the meter is rebooting while startup is verified", () => {
  const host = document.createElement("div");
  const status = { transaction_id: "1".repeat(32), state: "reconnecting", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: true, evidence: [], progress: ["firmware_compiled", "ota_uploaded"], validation_detail: null, upload_progress: [{ stage: "uploading", percentage: 100 }], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  const noop = () => undefined;
  render(buildInstallStep({ purpose: "install_configuration", status: status, configuration: null, impact: null, reviewBackBusy: false, correctionPending: false, pendingAction: "install" }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);

  expect(host.textContent).toContain("Meter rebooting; waiting for startup verification.");
  expect(host.querySelector('[data-action="continue"]')).toBeNull();
});

it("does not relabel retained Compile progress while Install starts", () => {
  const host = document.createElement("div");
  const status = { transaction_id: "1".repeat(32), state: "install_confirmation_required", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: true, evidence: [], progress: ["firmware_compiled"], validation_detail: null, upload_progress: [{ stage: "transfer", percentage: 65 }], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  const noop = () => undefined;
  render(buildInstallStep({ purpose: "install_configuration", status: status, configuration: null, impact: null, reviewBackBusy: false, correctionPending: false, pendingAction: "install" }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);

  const progress = host.querySelector<HTMLProgressElement>("progress");
  expect(progress?.hasAttribute("value")).toBe(false);
  expect(progress?.getAttribute("aria-label")).toBe("Install progress: in progress");
});

it.each(["entity_mismatch", "reconnect_unavailable"] as const)("shows only the latest determinate Install progress and allows %s retry", (evidence) => {
  const host = document.createElement("div");
  const status = { transaction_id: "1".repeat(32), state: "install_confirmation_required", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false, evidence: [evidence], progress: ["firmware_compiled", "ota_uploaded"], validation_detail: null, upload_progress: [{ stage: "uploading", percentage: 99 }, { stage: "uploading", percentage: 100 }, { stage: "uploading", percentage: null }], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  const noop = () => undefined;
  render(buildInstallStep({ purpose: "install_configuration", status: status }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);

  expect(host.textContent).toContain("Build or install needs attention");
  expect(host.querySelectorAll(".upload-progress li")).toHaveLength(0);
  expect(host.querySelector<HTMLProgressElement>("progress")?.value).toBe(100);
  expect([...host.querySelectorAll("button")].find((button) => button.textContent === "Retry verification")?.disabled).toBe(false);
  expect([...host.querySelectorAll("button")].some((button) => button.textContent === "Rollback")).toBe(false);
});

it("offers an explicit install retry for uncertain uploads without claiming installation", () => {
  const host = document.createElement("div");
  const status = { transaction_id: "1".repeat(32), state: "install_confirmation_required", source_sha256: "a".repeat(64),
    changes: [], redacted_diff: "", rollback_available: false, evidence: ["upload_outcome_unknown"],
    progress: ["ota_attempted"], validation_detail: null, upload_progress: [], purpose: "install_configuration",
    aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  const noop = () => undefined;
  render(buildInstallStep({ purpose: "install_configuration", status: status }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.textContent).toContain("Installation outcome is unknown");
  expect(host.textContent).toContain("firmware again");
  expect(host.textContent).not.toContain("Firmware installed");
  expect([...host.querySelectorAll("button")].find((button) => button.textContent === "Retry installation")?.disabled).toBe(false);
  expect([...host.querySelectorAll("button")].some((button) => button.textContent === "Rollback")).toBe(false);

  render(buildInstallStep({ purpose: "install_configuration", status: { ...status, evidence: ["upload_outcome_unknown", "source_changed"] } }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.textContent).toContain("Reviewed configuration source changed");
  expect(host.textContent).toContain("Restore the exact reviewed YAML");
  expect(host.textContent).toContain("Back discards this install review and keeps the current YAML.");
});

it("describes a rejected upload with failed checkpoint cleanup accurately", () => {
  const host = document.createElement("div");
  const status = { transaction_id: "1".repeat(32), state: "install_confirmation_required", source_sha256: "a".repeat(64),
    changes: [], redacted_diff: "", rollback_available: false, evidence: ["upload_failed", "persistence_failed"],
    progress: ["ota_attempted"], validation_detail: null, upload_progress: [], purpose: "install_configuration",
    aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  const noop = () => undefined;
  render(buildInstallStep({ purpose: "install_configuration", status: status }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);

  expect(host.textContent).toContain("Firmware upload was rejected");
  expect(host.textContent).not.toContain("Installation outcome is unknown");
  expect(host.textContent).not.toContain("Firmware installed");
  expect([...host.querySelectorAll("button")].find((button) => button.textContent === "Retry installation")?.disabled).toBe(false);

  render(buildInstallStep({ purpose: "install_configuration", status: { ...status, state: "failed", evidence: ["upload_failed"] } }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
  expect(host.textContent).toContain("Go Back and review");
  expect(host.textContent).not.toContain("Retry installation sends");
});

it("retries verification when a failed verification leaves a checkpoint", () => {
  const host = document.createElement("div");
  const status = { transaction_id: "1".repeat(32), state: "install_confirmation_required", source_sha256: "a".repeat(64),
    changes: [], redacted_diff: "", rollback_available: false, evidence: ["entity_mismatch", "persistence_failed"],
    progress: ["ota_attempted", "ota_uploaded"], validation_detail: null, upload_progress: [], purpose: "install_configuration",
    aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  const noop = () => undefined;
  render(buildInstallStep({ purpose: "install_configuration", status: status }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);

  expect(host.textContent).toContain("Firmware uploaded; verification did not complete");
  expect(host.textContent).not.toContain("Firmware installed; Helper data was not saved");
  expect([...host.querySelectorAll("button")].find((button) => button.textContent === "Retry verification")?.disabled).toBe(false);
});

it("offers metadata completion without another upload or rollback", () => {
  const host = document.createElement("div");
  const status = { transaction_id: "1".repeat(32), state: "install_confirmation_required", source_sha256: "a".repeat(64),
    changes: [], redacted_diff: "", rollback_available: false, evidence: ["persistence_failed"],
    progress: ["firmware_compiled", "ota_uploaded", "device_verified"], validation_detail: null,
    upload_progress: [{ stage: "uploading", percentage: 100 }], purpose: "install_configuration" as const,
    aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  const noop = () => undefined;
  render(buildInstallStep({ purpose: "install_configuration", status: status }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);

  expect(host.textContent).toContain("Firmware installed; Helper data was not saved");
  expect(host.textContent).toContain("without uploading again");
  expect([...host.querySelectorAll("button")].find((button) => button.textContent === "Finish saving Helper data")?.disabled).toBe(false);
  expect([...host.querySelectorAll("button")].some((button) => button.textContent === "Rollback")).toBe(false);
});

const firmwareIndex = [
  { productId: "6chan_energy_meter_main_board", name: "Main board", versions: [{ version: "2026.8.0" }, { version: "2026.7.0" }] },
  { productId: "6chan_energy_meter_1-addon", name: "One add-on", versions: [{ version: "2026.8.0" }, { version: "2026.6.0" }] },
  { productId: "6chan_energy_meter_1-addon_ethernet", name: "One add-on Ethernet", versions: [{ version: "2026.6.0" }] },
  { productId: "6chan_energy_meter_1-addon_ethernet_waveshare", name: "One add-on Waveshare", versions: [{ version: "2026.9.0" }] },
];

const firmwareResponse = (index = firmwareIndex) => new Response(JSON.stringify(index), { status: 200 });
const offsetReadinessEntities = (voltage = 0) => [0, 1].flatMap((groupOffset) => [
  ...["a", "b", "c"].map((phase) => ({ role: `main_${groupOffset + 1}.voltage_${phase}`, quantity: "voltage", ready: true, reasons: [],
    window: { values: [voltage, voltage, voltage], received_at: [1, 2, 3], connection_generation: 4,
      mean: voltage, minimum: voltage, maximum: voltage, absolute_peak: Math.abs(voltage), absolute_spread: 0 } })),
  ...[1, 2, 3].map((offset) => ({ role: `ct${groupOffset * 3 + offset}.current_sensor`, quantity: "current", ready: true, reasons: [],
    window: { values: [0, 0, 0], received_at: [1, 2, 3], connection_generation: 4,
      mean: 0, minimum: 0, maximum: 0, absolute_peak: 0, absolute_spread: 0 } })),
]);

const inventoryOnly = (value: ReturnType<typeof meterResponse>) => {
  const { total_details: _details, ...inventory } = value;
  return inventory;
};
const boundDetails = (message: Record<string, unknown>) => ({
  plan_id: message.plan_id, source_sha256: message.source_sha256, total_details: [],
});
const makeHass = (responses: Record<string, unknown>): HomeAssistant => ({
  callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
    const operation = String(message.type).split("/").at(-1) ?? "";
    const response = await (responses[operation] ?? {});
    if (response instanceof Error) throw response;
    if (operation === "get_meter_configuration") {
      const { total_details: _details, ...inventory } = response as ReturnType<typeof meterResponse>;
      return inventory as T;
    }
    if (operation === "get_total_details" && !responses[operation]) {
      const inventory = await responses.get_meter_configuration as ReturnType<typeof meterResponse>;
      return { plan_id: inventory.plan_id, source_sha256: inventory.source_sha256, total_details: inventory.total_details } as T;
    }
    return response as T;
  },
  connection: {
    subscribeMessage: async () => () => undefined,
  },
});

const mount = async (hass: HomeAssistant) => {
  const panel = document.createElement(
    "circuitsetup-energy-meter-helper-panel",
  ) as CircuitSetupPanel;
  panel.panel = { config: { entry_id: "entry-1" } };
  panel.hass = hass;
  document.body.append(panel);
  await tick();
  await panel.updateComplete;
  return panel;
};

async function openTotalsForTest(panel: CircuitSetupPanel): Promise<void> {
  const button = [...panel.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === "Configure totals");
  button?.click();
  await panel.updateComplete;
}

async function openCircuitsForTest(panel: CircuitSetupPanel): Promise<void> {
  const button = [...panel.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === "Back to circuits");
  button?.click();
  await panel.updateComplete;
}

const text = (panel: CircuitSetupPanel) => panel.shadowRoot?.textContent ?? "";

describe("explicit totals adoption and migration transactions", () => {
  const session = { session_id: "session", device_id: "meter-1", state: "ready", has_pending_calibration: false,
    safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, offset_capability: { status: "unavailable", repair_reason: null },
    offset_disposition: "skipped", offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "skipped" }, { stage: 2, state: "skipped" }] }] };
  const reviewed = () => ({ transaction_id: "1".repeat(32), state: "previewed" as const, source_sha256: "a".repeat(64),
    changes: [], redacted_diff: "Explicit totals review", rollback_available: true, evidence: [], progress: [], validation_detail: null,
    upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: true });
  const prepare = async (overrides: Record<string, unknown> = {}, adoption = true) => {
    const meter = meterResponse();
    if (adoption) Object.assign(meter.capabilities, { native_totals_writable: false, managed_automatic_totals: false,
      managed_advanced_totals: false, reason_codes: ["totals_adoption_required"] });
    const calls: Record<string, unknown>[] = [];
    const responses: Record<string, unknown> = { setup_status: { state: "device_discovered", devices: [device] },
      preview_meter_configuration: reviewed(), cancel_session: { ...session, state: "cancelled" }, close_session: { session_id: "session", closed: true }, get_meter_configuration: meter,
      preview_total_graph: { plan_id: meter.plan_id, source_sha256: meter.source_sha256, configuration_impact: meter.configuration_impact,
        automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [], graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] } }, ...overrides };
    const hass = makeHass(responses); const call = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => { calls.push(message); return call<T>(message); };
    const panel = await mount(hass);
    const state = panel as unknown as { selectedDeviceId: string; session: unknown; transaction: import("../src/types").TransactionStatus | null;
      meterConfiguration: typeof meter; verifiedMeterConfiguration: typeof meter | null; configurationInstalled: boolean; canonicalConfigurationChanged: boolean;
      setMeterConfiguration: (value: typeof meter) => void; finishCurrent: () => Promise<void>; finishWithoutCalibration: () => Promise<void>;
      transactionAction: (action: "apply" | "compile" | "install" | "rollback") => Promise<void>; updateCircuitConfiguration: (value: typeof meter.configuration) => void };
    state.selectedDeviceId = "meter-1"; state.setMeterConfiguration(meter); panel.showState("ct"); await panel.updateComplete;
    return { meter, panel, state, calls };
  };

  it("explains interrupted gains and keeps the current step available to rerun calibration", async () => {
    const { panel, state } = await prepare({
      complete_calibration_without_changes: Object.assign(new Error("internal"), { code: "interrupted_gain_recovery" }),
    }, false);
    state.session = { ...session, calibration_plan: "standard" };
    panel.showState("current");
    await state.finishCurrent();
    await panel.updateComplete;
    expect(text(panel)).toContain("Repeat gain calibration on the affected meter groups before finishing.");
    expect(panel.shadowRoot!.querySelector('[data-current-reference="1"]')).toBeTruthy();
  });

  it("keeps detected total controls read-only until explicit adoption without load-time mutation", async () => {
    const { panel, state, calls } = await prepare();
    await openTotalsForTest(panel);
    expect(panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="Overall meter total Watts"]')?.disabled).toBe(true);
    expect(calls.some((message) => /preview|apply/.test(String(message.type)))).toBe(false);
    await openTotalsForTest(panel);
    [...panel.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === "Adopt managed totals")?.click();
    await tick(); await panel.updateComplete;
    expect(state.meterConfiguration.configuration.totals_change_intent?.adopt_managed_totals).toBe(true);
    expect(state.meterConfiguration.capabilities.native_totals_writable).toBe(false);
    await openTotalsForTest(panel);
    expect(panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="Overall meter total Watts"]')?.disabled).toBe(false);
  });

  it("places the remaining circuit review before Continue and permits adoption preview after confirmation", async () => {
    const { meter, panel, state, calls } = await prepare();
    meter.capabilities.semantic_source = legacyEditableScenario.meterConfiguration!.capabilities.semantic_source;
    meter.channels = meter.channels.map((channel) => ({ ...channel, selection_verified_against_config: false }));
    Object.assign(state, { journeyOrigin: "existing_meter", existingConfigurationChoice: "manage_with_helper" });
    state.setMeterConfiguration(meter);
    panel.requestUpdate(); await panel.updateComplete;
    await openTotalsForTest(panel);
    [...panel.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === "Adopt managed totals")!.click();
    await tick(); await panel.updateComplete;
    await openCircuitsForTest(panel);
    const proceed = panel.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="continue"]')!;
    const confirmation = panel.shadowRoot!.querySelector<HTMLInputElement>('[aria-label="I reviewed used/unused channels and circuit roles"]')!;
    expect(proceed.disabled).toBe(true);
    expect(confirmation.compareDocumentPosition(proceed) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(confirmation.closest("label")?.textContent?.trim()).toBe("I reviewed used/unused channels and circuit roles");
    expect(text(panel)).not.toContain("Review and confirm used/unused channels and circuit roles to enable Continue.");
    confirmation.click(); await tick(); await panel.updateComplete;
    expect(proceed.disabled).toBe(false);
    expect(text(panel)).not.toContain("Review and confirm used/unused channels and circuit roles to enable Continue.");
    proceed.click(); await tick(); await panel.updateComplete;
    expect(calls.some((message) => String(message.type).endsWith("/preview_meter_configuration"))).toBe(true);
  });

  it("shows authoritative legacy source totals after the calibration-only journey without claiming installation", async () => {
    const legacy = structuredClone(legacyEditableScenario.meterConfiguration!);
    legacy.capabilities.reason_codes.push("totals_adoption_required", "legacy_custom_totals_unmanaged");
    legacy.configuration_impact.public_total_entity_count = 7;
    legacy.configuration_impact.internal_total_sensor_count = 2;
    const calls: string[] = [];
    const hass = makeHass({ setup_status: legacyEditableScenario.setup, get_meter_configuration: legacy });
    const call = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => { calls.push(String(message.type)); return call<T>(message); };
    const panel = await mount(hass);
    panel.showTopology(legacy.topology); await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=continue]")?.click();
    await tick(); await panel.updateComplete;
    [...panel.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === "Keep ESPHome configuration and calibrate only")?.click();
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLInputElement>('[name="calibration-plan"]')?.click();
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="start-calibration"]')?.click();
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("#summary-totals-heading")?.textContent).toBe("Legacy read-only totals");
    expect(panel.shadowRoot?.querySelector(".step-content")?.textContent).toContain("7 public total entities; 2 internal total sensors");
    expect(panel.shadowRoot?.querySelector(".step-content")?.textContent).toContain("Source snapshot:");
    expect(panel.shadowRoot?.querySelector(".step-content")?.textContent).toContain("Unsupported external custom energy");
    expect(panel.shadowRoot?.querySelector(".summary-list")?.textContent).toContain("ESPHome configuration was left untouched.");
    expect(panel.shadowRoot?.querySelector(".summary-list")?.textContent).not.toContain("Installed electrical profile");
    expect((panel as unknown as { verifiedMeterConfiguration: unknown }).verifiedMeterConfiguration).toBeNull();
    expect(calls.some((operation) => /preview_|apply_|install_/.test(operation))).toBe(false);
  });

  it.each(["adoption", "meter setting"])("requires explicit resolution of pending %s before Finish after a no-handoff restart", async (change) => {
    const restart = { ...activeCalibrationHandoffScenario.restartVerification!, source_handoff_available: false,
      source_handoff_transaction_id: null, offset_groups: [{ instance_id: "meter_main1", phase_offsets: [[0, 0], [0, 0], [0, 0]] }] };
    const { panel, state, meter, calls } = await prepare({ restart_and_verify: restart });
    meter.totals.migration.legacy_parent_links = [{ child_id: "child", proposed_parent_id: "parent" }];
    state.setMeterConfiguration(meter);
    const extra = state as unknown as { topology: typeof meter.topology; restart: () => Promise<void>; restartResult: unknown; drafts: Map<number, CtDraft> };
    extra.topology = meter.topology;
    state.session = { ...session, has_pending_calibration: true };
    extra.drafts.set(1, { name: "Calibrated CT", modelId: "model", multiplier: 2, burdenAcknowledged: false, expanded: false });
    state.meterConfiguration.configuration = { ...state.meterConfiguration.configuration,
      ...(change === "adoption" ? { totals_change_intent: { adopt_managed_totals: true, legacy_parent_decisions: [] } }
        : { meter: { ...state.meterConfiguration.configuration.meter, friendly_name: "Pending rename" } }) };
    const draft = state.meterConfiguration.configuration;
    await state.finishCurrent(); await extra.restart(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector('[data-action="finish"]')).not.toBeNull();
    panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="finish"]')?.click();
    await panel.updateComplete;
    expect(state.selectedDeviceId).toBe("meter-1");
    expect(state.meterConfiguration.configuration).toBe(draft);
    expect(extra.restartResult).toEqual(restart);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const discard = () => [...panel.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Discard local configuration choices and continue calibration")?.click();
    discard(); await panel.updateComplete;
    expect(confirm).toHaveBeenCalledOnce();
    expect(state.meterConfiguration.configuration).toBe(draft);
    expect(extra.restartResult).toEqual(restart);
    expect(extra.drafts.get(1)?.multiplier).toBe(2);
    confirm.mockReturnValue(true); discard(); await tick(); await panel.updateComplete;
    expect(state.meterConfiguration.configuration.totals_change_intent?.adopt_managed_totals).toBe(false);
    expect(state.meterConfiguration.configuration.meter.friendly_name).toBe("Energy meter");
    expect(state.meterConfiguration.totals.migration.legacy_parent_links).toHaveLength(1);
    expect(extra.restartResult).toEqual(restart);
    expect(calls.some((message) => /preview_meter_configuration|apply_ct_config|cancel_session/.test(String(message.type)))).toBe(false);
    panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="finish"]')?.click();
    await vi.waitFor(() => expect(state.selectedDeviceId).toBeNull());
    confirm.mockRestore();
  });

  it.each(["finishCurrent", "finishWithoutCalibration"] as const)("routes metadata-only adoption through the normal transaction from %s", async (finish) => {
    const { state, calls } = await prepare();
    state.meterConfiguration.configuration.totals_change_intent = { adopt_managed_totals: true, legacy_parent_decisions: [] };
    state.session = session;
    await state[finish]();
    expect(calls.find((message) => String(message.type).endsWith("preview_meter_configuration"))).toMatchObject({
      plan_id: "b".repeat(32), source_sha256: "a".repeat(64), configuration: expect.objectContaining({ totals_change_intent: { adopt_managed_totals: true, legacy_parent_decisions: [] } }) });
    expect(calls.some((message) => String(message.type).endsWith("complete_calibration_without_changes"))).toBe(false);
  });

  it.each(["finishCurrent", "finishWithoutCalibration"] as const)("routes metadata-only rejection through %s even with unchanged CT drafts", async (finish) => {
    const { state, calls } = await prepare({}, false);
    state.meterConfiguration.configuration.totals_change_intent = { adopt_managed_totals: false,
      legacy_parent_decisions: [{ child_id: "child", proposed_parent_id: "parent", accepted: false }] };
    state.session = session;
    await state[finish]();
    expect(calls.some((message) => String(message.type).endsWith("preview_meter_configuration"))).toBe(true);
    expect(state.meterConfiguration.configuration.totals_change_intent.legacy_parent_decisions).toHaveLength(1);
    expect(calls.some((message) => String(message.type).endsWith("complete_calibration_without_changes"))).toBe(false);
  });

  it("cancels and clears a no-change finish without closing the session twice", async () => {
    const { panel, state, calls } = await prepare({}, false);
    state.session = session;
    await state.finishWithoutCalibration();
    expect(calls.filter((message) => String(message.type).endsWith("cancel_session"))).toHaveLength(1);
    expect(calls.some((message) => String(message.type).endsWith("close_session"))).toBe(false);
    expect(state.selectedDeviceId).toBeNull();
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
  });

  it("continues after an unchanged confirmation without claiming firmware installation", async () => {
    const unchanged = { ...reviewed(), redacted_diff: "", full_meter_configuration_verified: false };
    const { state, panel, calls } = await prepare({ apply_ct_config: {
      ...unchanged, state: "verified", progress: ["metadata_persisted"],
    } });
    state.canonicalConfigurationChanged = true;
    state.transaction = unchanged;
    await state.transactionAction("apply");

    expect(calls.some((call) => String(call.type).endsWith("apply_ct_config"))).toBe(true);
    expect(calls.some((call) => /compile_ct_config|install_ct_config/.test(String(call.type)))).toBe(false);
    expect(state.configurationInstalled).toBe(false);
    expect(state.canonicalConfigurationChanged).toBe(false);
    expect(state.verifiedMeterConfiguration).toBeNull();
    panel.showState("calibration-plan"); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Calibration — optional");
  });

  it.each(["adoption", "keep independent"])("retains metadata-only %s after a failed install and clears it only on verified retry", async (choice) => {
    const installResult = { ...reviewed(), state: "install_confirmation_required",
      full_meter_configuration_verified: false, evidence: ["entity_mismatch"] };
    const { state } = await prepare({ install_ct_config: installResult }, choice === "adoption");
    const intent = { adopt_managed_totals: choice === "adoption", legacy_parent_decisions: choice === "adoption" ? []
      : [{ child_id: "child", proposed_parent_id: "parent", accepted: false }] };
    state.meterConfiguration.configuration.totals_change_intent = intent;
    state.transaction = reviewed(); await state.transactionAction("install");
    expect(state.meterConfiguration.configuration.totals_change_intent).toEqual(intent);
    expect(state.configurationInstalled).toBe(false);
    Object.assign(installResult, { state: "verified", full_meter_configuration_verified: true, evidence: [] });
    await state.transactionAction("install");
    expect(state.configurationInstalled).toBe(true);
    expect(state.meterConfiguration.configuration.totals_change_intent).toEqual({ adopt_managed_totals: false, legacy_parent_decisions: [] });
  });

  it.each(["labels", "calibrate_only"])("does not lose explicit totals intent after switching to %s", async (mode) => {
    const { state, panel, calls } = await prepare();
    Object.assign(state, mode === "labels" ? { labelOnly: true } : { existingConfigurationChoice: "calibrate_only" });
    state.meterConfiguration.configuration.totals_change_intent = { adopt_managed_totals: true, legacy_parent_decisions: [] };
    state.session = session; await state.finishCurrent();
    expect(calls.some((call) => String(call.type).endsWith("preview_meter_configuration"))).toBe(false);
    expect(calls.some((call) => String(call.type).endsWith("complete_calibration_without_changes"))).toBe(false);
    expect(calls.some((call) => String(call.type).endsWith("cancel_session"))).toBe(false);
    expect(state.meterConfiguration.configuration.totals_change_intent.adopt_managed_totals).toBe(true);
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("[role=alert]")?.textContent).toContain("outside the selected calibration-only or labels-only mode");
    expect([...panel.shadowRoot!.querySelectorAll("button")].some((button) => button.textContent === "Discard local configuration choices and continue calibration")).toBe(true);
  });

  it.each(["apply", "compile", "rollback"] as const)("retains pending migration choices after %s failure/rollback", async (action) => {
    const operation = action === "apply" ? "apply_ct_config" : action === "compile" ? "compile_ct_config" : "rollback_ct_config";
    const { state } = await prepare({ [operation]: { ...reviewed(), state: action === "compile" ? "failed" : "rolled_back" } });
    state.meterConfiguration.configuration.totals_change_intent!.adopt_managed_totals = true;
    state.transaction = reviewed(); await state.transactionAction(action);
    expect(state.meterConfiguration.configuration.totals_change_intent!.adopt_managed_totals).toBe(true);
  });

  it("uses fresh server inventory after verified installation without promoting draft ownership", async () => {
    const fresh = meterResponse(); fresh.configuration_impact.public_total_entity_count = 17;
    const { state, panel } = await prepare({ install_ct_config: { ...reviewed(), state: "verified" }, get_meter_configuration: fresh });
    state.meterConfiguration.configuration.totals_change_intent!.adopt_managed_totals = true;
    state.transaction = reviewed(); await state.transactionAction("install");
    expect(state.verifiedMeterConfiguration?.configuration_impact.public_total_entity_count).toBe(17);
    expect(state.meterConfiguration.configuration.totals_change_intent?.adopt_managed_totals).toBe(false);
    (panel as unknown as { configurationMode: string }).configurationMode = "helper_managed";
    panel.showState("ct"); await panel.updateComplete;
    expect(text(panel)).not.toContain("Legacy read-only totals");
  });

  it.each(["get_meter_configuration", "get_total_details"])("keeps verified installation truth but withholds stale summary counts if %s fails", async (operation) => {
    const { state, panel } = await prepare({ install_ct_config: { ...reviewed(), state: "verified" }, [operation]: new Error("offline") });
    state.meterConfiguration.configuration.totals_change_intent = { adopt_managed_totals: true, legacy_parent_decisions: [] };
    state.transaction = reviewed(); await state.transactionAction("install");
    expect(state.configurationInstalled).toBe(true);
    expect(state.transaction?.state).toBe("verified");
    expect(state.verifiedMeterConfiguration).toBeNull();
    expect(text(panel)).toContain("Installed configuration is verified, but fresh totals inventory could not be loaded");
    expect([...panel.shadowRoot!.querySelectorAll("button")].some((button) => button.textContent === "Retry totals inventory refresh")).toBe(true);
    expect(state.meterConfiguration.configuration.totals_change_intent.adopt_managed_totals).toBe(false);
  });

  it("offers inventory retry after unchanged Helper settings are saved", async () => {
    const confirmed = { ...reviewed(), state: "verified" as const, redacted_diff: "", progress: ["metadata_persisted"] };
    const { state, panel, calls } = await prepare({ apply_ct_config: confirmed, get_meter_configuration: new Error("offline") });
    state.transaction = { ...reviewed(), redacted_diff: "" };
    await state.transactionAction("apply");
    await panel.updateComplete;
    expect(state.configurationInstalled).toBe(false);
    expect(state.transaction?.state).toBe("verified");
    expect(text(panel)).toContain("Helper settings were saved, but fresh totals inventory could not be loaded");
    const retry = [...panel.shadowRoot!.querySelectorAll("button")].find((button) => button.textContent === "Retry totals inventory refresh");
    expect(retry).toBeDefined();
    const inventoryCalls = calls.filter((call) => String(call.type).endsWith("get_meter_configuration")).length;
    retry?.click();
    await vi.waitFor(() => expect(calls.filter((call) => String(call.type).endsWith("get_meter_configuration")).length).toBe(inventoryCalls + 1));
  });

  it("ignores a late installed inventory response after device selection changes", async () => {
    let resolve!: (value: ReturnType<typeof meterResponse>) => void;
    const pending = new Promise<ReturnType<typeof meterResponse>>((done) => { resolve = done; });
    const { state, calls } = await prepare({ install_ct_config: { ...reviewed(), state: "verified" }, get_meter_configuration: pending });
    state.transaction = reviewed(); const install = state.transactionAction("install");
    await vi.waitFor(() => expect(calls.some((call) => String(call.type).endsWith("get_meter_configuration"))).toBe(true));
    const next = meterResponse(); next.configuration.meter.friendly_name = "Next meter";
    state.selectedDeviceId = "next"; state.setMeterConfiguration(next);
    resolve(meterResponse()); await install;
    expect(state.meterConfiguration.configuration.meter.friendly_name).toBe("Next meter");
    expect(state.verifiedMeterConfiguration?.configuration.meter.friendly_name).toBe("Next meter");
  });

  it("ignores late bound details after device selection changes", async () => {
    const fresh = meterResponse();
    let resolve!: (value: unknown) => void;
    const pending = new Promise((done) => { resolve = done; });
    const { state, calls } = await prepare({ install_ct_config: { ...reviewed(), state: "verified" }, get_total_details: pending });
    state.transaction = reviewed(); const install = state.transactionAction("install");
    await vi.waitFor(() => expect(calls.some((call) => String(call.type).endsWith("get_total_details"))).toBe(true));
    const next = meterResponse(); next.configuration.meter.friendly_name = "Next meter";
    state.selectedDeviceId = "next"; state.setMeterConfiguration(next);
    resolve({ plan_id: fresh.plan_id, source_sha256: fresh.source_sha256, total_details: fresh.total_details });
    await install;
    expect(state.meterConfiguration.configuration.meter.friendly_name).toBe("Next meter");
    expect(state.verifiedMeterConfiguration?.configuration.meter.friendly_name).toBe("Next meter");
  });

  it("accepts fresh inventory across equivalent verified transaction subscription updates", async () => {
    let resolve!: (value: ReturnType<typeof meterResponse>) => void;
    const pending = new Promise<ReturnType<typeof meterResponse>>((done) => { resolve = done; });
    const { state, calls } = await prepare({ install_ct_config: { ...reviewed(), state: "verified" }, get_meter_configuration: pending });
    state.transaction = reviewed(); const install = state.transactionAction("install");
    await vi.waitFor(() => expect(calls.some((call) => String(call.type).endsWith("get_meter_configuration"))).toBe(true));
    state.transaction = { ...reviewed(), state: "verified" };
    const fresh = meterResponse(); fresh.configuration_impact.public_total_entity_count = 19;
    resolve(fresh); await install;
    expect(state.verifiedMeterConfiguration?.configuration_impact.public_total_entity_count).toBe(19);
  });

  it("preserves pending gains and totals choices at Current and refuses an incomplete calibration handoff", async () => {
    const { state, panel, calls } = await prepare();
    state.session = { ...session, has_pending_calibration: true };
    state.meterConfiguration.configuration.totals_change_intent = { adopt_managed_totals: true, legacy_parent_decisions: [] };
    await state.finishCurrent(); await panel.updateComplete;
    expect(text(panel)).toContain("Local configuration choices cannot be included in calibration-only saving");
    const extra = state as unknown as { restartResult: unknown; reviewCalibrationHandoff: () => Promise<void> };
    extra.restartResult = { ...activeCalibrationHandoffScenario.restartVerification, source_handoff_available: true };
    await extra.reviewCalibrationHandoff();
    expect(calls.some((call) => String(call.type).endsWith("preview_calibrated_gains"))).toBe(false);
    expect(state.meterConfiguration.configuration.totals_change_intent.adopt_managed_totals).toBe(true);
    expect(state.session).toMatchObject({ has_pending_calibration: true });
  });

  it("requires confirmation to discard only unsupported local choices while preserving calibration payload and stored proposals", async () => {
    const { state, panel, calls, meter } = await prepare({ preview_calibrated_gains: reviewed() });
    meter.totals.migration.legacy_parent_links = [{ child_id: "child", proposed_parent_id: "parent" }];
    state.setMeterConfiguration(meter);
    meter.configuration.meter.friendly_name = "Changed outside the immutable baseline";
    const extra = state as unknown as { restartResult: unknown; drafts: Map<number, CtDraft>; packageOptions: { power_quality: boolean[]; status_fields: boolean[] };
      reviewCalibrationHandoff: () => Promise<void> };
    state.session = { ...session, has_pending_calibration: true };
    extra.restartResult = { ...activeCalibrationHandoffScenario.restartVerification, source_handoff_available: true };
    extra.drafts.set(1, { name: "Preserved calibration CT", modelId: "model", multiplier: 2, burdenAcknowledged: false, expanded: false });
    extra.packageOptions = { power_quality: [false], status_fields: [true] };
    state.meterConfiguration.configuration = { ...state.meterConfiguration.configuration,
      meter: { ...state.meterConfiguration.configuration.meter, friendly_name: "Unsupported local rename" },
      totals_change_intent: { adopt_managed_totals: true, legacy_parent_decisions: [{ child_id: "child", proposed_parent_id: "parent", accepted: false }] } };
    await state.finishCurrent(); await panel.updateComplete;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const discard = () => [...panel.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Discard local configuration choices and continue calibration")?.click();
    discard();
    expect(confirm).toHaveBeenCalledOnce();
    expect(state.meterConfiguration.configuration.totals_change_intent?.adopt_managed_totals).toBe(true);
    confirm.mockReturnValue(true); discard(); await tick(); await panel.updateComplete;
    expect(state.meterConfiguration.configuration.meter.friendly_name).toBe("Energy meter");
    expect(state.meterConfiguration.configuration.totals_change_intent?.adopt_managed_totals).toBe(false);
    expect(state.meterConfiguration.totals.migration.legacy_parent_links).toEqual([{ child_id: "child", proposed_parent_id: "parent" }]);
    expect(state.session).toMatchObject({ has_pending_calibration: true });
    await extra.reviewCalibrationHandoff();
    expect(calls.find((call) => String(call.type).endsWith("preview_calibrated_gains"))).toMatchObject({
      changes: [expect.objectContaining({ channel: 1, name: "Preserved calibration CT", reporting_multiplier: 2 })],
      package_options: { power_quality: [false], status_fields: [true] } });
    confirm.mockRestore();
  });

  it.each(["device", "source"])("does not discard local choices against a mismatched %s baseline", async (mismatch) => {
    const { state, panel } = await prepare();
    state.session = { ...session, has_pending_calibration: true };
    state.meterConfiguration.configuration.totals_change_intent = { adopt_managed_totals: true, legacy_parent_decisions: [] };
    if (mismatch === "device") state.selectedDeviceId = "another-meter";
    else state.meterConfiguration.source_sha256 = "c".repeat(64);
    await state.finishCurrent(); await panel.updateComplete;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    [...panel.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Discard local configuration choices and continue calibration")?.click();
    expect(confirm).not.toHaveBeenCalled();
    expect(state.meterConfiguration.configuration.totals_change_intent.adopt_managed_totals).toBe(true);
    expect(state.session).toMatchObject({ has_pending_calibration: true });
    confirm.mockRestore();
  });
});

const contrastRatio = (first: string, second: string): number => {
  const luminance = (color: string) => {
    const channels = color.slice(1).match(/../g)!.map((value) => Number.parseInt(value, 16) / 255)
      .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
  };
  const values = [luminance(first), luminance(second)];
  return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
};

it("offers verification retry after reconnect verification is exhausted", () => {
  const root = document.createElement("div");
  const status = { purpose: "install_configuration", transaction_id: "1".repeat(32), state: "install_confirmation_required", source_sha256: "a".repeat(64),
    changes: [], redacted_diff: "", rollback_available: false, evidence: ["reconnect_unavailable"], progress: ["firmware_compiled", "ota_uploaded"],
    validation_detail: null, upload_progress: [], aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
  const noop = () => undefined;

  render(buildInstallStep({ purpose: "install_configuration", status: status }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), root);

  expect(root.textContent).toContain("Build or install needs attention");
  expect([...root.querySelectorAll("button")].find((button) => button.textContent === "Retry verification")?.disabled).toBe(false);
  expect([...root.querySelectorAll("button")].some((button) => button.textContent === "Rollback")).toBe(false);
});

beforeEach(() => vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(firmwareResponse()))));

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("server-authoritative total graph", () => {
  const graphResponse = (meter: ReturnType<typeof meterResponse>) => ({
    plan_id: meter.plan_id, source_sha256: meter.source_sha256,
    automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [],
    configuration_impact: meter.configuration_impact,
    graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] },
  });

  it("freezes the CT editor while opening the reviewed transaction", async () => {
    const meter = meterResponse();
    let finishReview!: (value: unknown) => void;
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] }, preview_total_graph: graphResponse(meter) });
    const call = hass.callWS.bind(hass);
    hass.callWS = <T>(message: Record<string, unknown>): Promise<T> => String(message.type).endsWith("/preview_meter_configuration")
      ? new Promise<T>(resolve => { finishReview = response => resolve(response as T); }) : call<T>(message);
    const panel = await mount(hass);
    const state = panel as unknown as { selectedDeviceId: string; step: string;
      setMeterConfiguration(value: typeof meter): void; updateCircuitConfiguration(value: MeterConfigurationRequest): void;
      continueFromCt(): Promise<void> };
    state.selectedDeviceId = "meter-1";
    state.setMeterConfiguration(meter);
    panel.showInventory(meter);
    state.updateCircuitConfiguration({ ...meter.configuration, channels: meter.configuration.channels.map(channel =>
      channel.channel === 1 ? { ...channel, name: "First review name" } : channel) });
    await tick();
    const reviewing = state.continueFromCt();
    await panel.updateComplete;
    expect(panel.shadowRoot!.querySelector('[aria-label="CT1 name"]')?.closest("[inert]")).toBeTruthy();
    finishReview({ transaction_id: "1".repeat(32), state: "previewed", source_sha256: meter.source_sha256,
      changes: [], redacted_diff: "First review name", rollback_available: true, evidence: [], progress: [],
      validation_detail: null, upload_progress: [], purpose: "install_configuration",
      aggregate_entity_mismatch: false, full_meter_configuration_verified: true });
    await reviewing;
    expect(state.step).toBe("install-configuration");
    expect(text(panel)).toContain("First review name");
  });

  it.each([false, true])("reloads expired validation without applying draft to a different source (%s)", async sourceChanged => {
    const original = meterResponse();
    const fresh = meterResponse();
    fresh.plan_id = "d".repeat(32);
    if (sourceChanged) fresh.source_sha256 = "f".repeat(64);
    const graphPlans: unknown[] = [];
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] }, get_meter_configuration: fresh });
    const call = hass.callWS.bind(hass);
    hass.callWS = async <T>(message: Record<string, unknown>): Promise<T> => {
      if (!String(message.type).endsWith("/preview_total_graph")) return call<T>(message);
      graphPlans.push(message.plan_id);
      if (message.plan_id === original.plan_id) throw Object.assign(new Error("plan expired"), { code: "stale_handle" });
      return graphResponse(fresh) as T;
    };
    const panel = await mount(hass);
    const state = panel as unknown as { selectedDeviceId: string; totalGraphState: string; meterConfiguration: typeof fresh;
      setMeterConfiguration(value: typeof fresh): void; updateCircuitConfiguration(value: MeterConfigurationRequest): void };
    state.selectedDeviceId = "meter-1";
    state.setMeterConfiguration(original);
    panel.showInventory(original);
    state.updateCircuitConfiguration({ ...original.configuration, channels: original.configuration.channels.map(channel =>
      channel.channel === 1 ? { ...channel, name: "Unsaved draft name" } : channel) });
    await tick();
    await panel.updateComplete;
    expect(graphPlans).toEqual(sourceChanged ? [original.plan_id] : [original.plan_id, fresh.plan_id]);
    expect(state.meterConfiguration.plan_id).toBe(fresh.plan_id);
    expect(state.meterConfiguration.configuration.channels[0]!.name).toBe(sourceChanged ? "CT1" : "Unsaved draft name");
    if (sourceChanged) expect(text(panel)).toContain("Previous edits have not been applied");
    else expect(state.totalGraphState).toBe("ready");
  });

  it("validates a burst of CT name edits in one request with the latest name", async () => {
    const meter = meterResponse();
    const configurations: MeterConfigurationRequest[] = [];
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] } });
    const call = hass.callWS.bind(hass);
    hass.callWS = async <T>(message: Record<string, unknown>): Promise<T> => {
      if (!String(message.type).endsWith("/preview_total_graph")) return call<T>(message);
      configurations.push(message.configuration as MeterConfigurationRequest);
      return graphResponse(meter) as T;
    };
    const panel = await mount(hass);
    const state = panel as unknown as { selectedDeviceId: string; totalGraphState: string;
      setMeterConfiguration(value: typeof meter): void };
    state.selectedDeviceId = "meter-1";
    state.setMeterConfiguration(meter);
    panel.showInventory(meter);
    await panel.updateComplete;
    const name = panel.shadowRoot!.querySelector<HTMLInputElement>('[aria-label="CT1 name"]')!;
    for (const value of ["S", "Sa", "Saw"]) {
      name.value = value;
      name.dispatchEvent(new Event("input"));
      await panel.updateComplete;
    }
    expect(state.totalGraphState).toBe("pending");
    expect(configurations).toHaveLength(0);
    await vi.waitFor(() => expect(state.totalGraphState).toBe("ready"));
    expect(configurations.map(configuration => configuration.channels[0]!.name)).toEqual(["Saw"]);
  });

  it.each(["role", "name", "enabled", "collision", "device", "plan", "hash", "connection"] as const)(
    "withholds previously issued repair candidates after %s changes", async (change) => {
      const response = meterResponse();
      const candidate: import("../src/types").AutomaticTotalCandidate = { candidate_id: "issued-pair", aggregate_id: "issued-child",
        name: "Issued child", role: "grid", sources: [{ kind: "channel", channel: 1 }, { kind: "channel", channel: 2 }],
        measurement_method: "two_ct_sum", energy_mode: "bidirectional", recommended_outputs: { watts: true, amps: false, kwh: true } };
      response.configuration.channels = response.configuration.channels.map((channel) => ({ ...channel, enabled: true, role: "grid" }));
      response.totals.automatic_candidates = [candidate];
      response.totals.automatic_totals = [{ candidate, enabled: true, outputs: candidate.recommended_outputs }];
      const hass = makeHass({ setup_status: { state: "no_device", devices: [] } }); const call = hass.callWS.bind(hass);
      hass.callWS = <T>(message: Record<string, unknown>): Promise<T> => String(message.type).endsWith("/preview_total_graph")
        ? new Promise<T>(() => undefined) : call<T>(message);
      const panel = await mount(hass);
      const state = panel as unknown as { selectedDeviceId: string; connectionGeneration: number;
        setMeterConfiguration(value: typeof response): void; updateCircuitConfiguration(value: MeterConfigurationRequest): void;
        meterConfiguration: typeof response; totalGraphState: string };
      state.selectedDeviceId = "meter-1"; state.setMeterConfiguration(response); panel.showInventory(response);
      const parent: CircuitAggregate = { aggregate_id: "parent", name: "New parent", role: "custom", sources: [],
        measurement_method: "direct", energy_mode: "consumption", outputs: { watts: true, amps: false, kwh: true }, origin: "advanced" };
      state.updateCircuitConfiguration({ ...state.meterConfiguration.configuration, aggregates: [parent] });
      await panel.updateComplete;
    await openTotalsForTest(panel);
      expect(panel.shadowRoot!.querySelector<HTMLInputElement>('[aria-label="New parent: Issued child"]')?.disabled).toBe(false);
    await openCircuitsForTest(panel);
      expect(panel.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(true);
      const configuration = state.meterConfiguration.configuration;
      if (change === "role" || change === "enabled") state.updateCircuitConfiguration({ ...configuration,
        channels: configuration.channels.map((item, index) => index === 0 ? { ...item, ...(change === "role" ? { role: "branch" as const } : { enabled: false }) } : item) });
      if (change === "name") state.updateCircuitConfiguration({ ...configuration,
        channels: configuration.channels.map((item, index) => index === 0 ? { ...item, name: "Different circuit L1" } : item) });
      if (change === "collision") state.updateCircuitConfiguration({ ...configuration, aggregates: [parent, { ...parent, aggregate_id: candidate.aggregate_id }] });
      if (change === "device") state.selectedDeviceId = "meter-2";
      if (change === "plan") state.meterConfiguration = { ...state.meterConfiguration, plan_id: "different-plan" };
      if (change === "hash") state.meterConfiguration = { ...state.meterConfiguration, source_sha256: "different-hash" };
      if (change === "connection") state.connectionGeneration++;
      panel.requestUpdate(); await panel.updateComplete;
    await openTotalsForTest(panel);
      expect(panel.shadowRoot!.querySelector('[aria-label="New parent: Issued child"]')).toBeNull();
    await openCircuitsForTest(panel);
      expect(panel.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(true);
      expect(state.totalGraphState).toBe("pending");
    });

  it("gates Continue until the current graph removes inactive settings and resolves counts", async () => {
    const response = meterResponse();
    response.catalog.presets = [{ model_id: "model", label: "Model", rated_current_a: 50, secondary: "50 mA",
      default_gain_ct: 5500, requires_burden_jumper_cut: false, notes: "Approved" }];
    const off = { candidate_id: "issued-mains", enabled: false, outputs: { watts: true, amps: false, kwh: true } };
    response.configuration.automatic_totals = [off];
    let resolveGraph: (value: unknown) => void = () => undefined;
    const writes: MeterConfigurationRequest[] = [];
    const transaction = { transaction_id: "1".repeat(32), state: "previewed", source_sha256: response.source_sha256,
      changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null,
      upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] } }); const call = hass.callWS.bind(hass);
    hass.callWS = <T>(message: Record<string, unknown>): Promise<T> => {
      if (String(message.type).endsWith("/preview_total_graph")) return new Promise<T>((resolve) => { resolveGraph = (value) => resolve(value as T); });
      if (String(message.type).endsWith("/preview_meter_configuration")) { writes.push(message.configuration as MeterConfigurationRequest); return Promise.resolve(transaction as T); }
      return call<T>(message);
    };
    const panel = await mount(hass);
    const state = panel as unknown as { selectedDeviceId: string; setMeterConfiguration(value: typeof response): void;
      updateCircuitConfiguration(value: MeterConfigurationRequest): void; continueFromCt(): Promise<void>;
      meterConfiguration: typeof response; totalGraphState: string; step: string };
    state.selectedDeviceId = "meter-1"; state.setMeterConfiguration(response); panel.showInventory(response);
    await panel.updateComplete;
    await openCircuitsForTest(panel);
    expect(panel.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="continue"]')!.disabled).toBe(false);
    state.updateCircuitConfiguration({ ...response.configuration, channels: response.configuration.channels.map((channel) => ({ ...channel, role: "branch" })),
      meter: { ...response.configuration.meter, friendly_name: "Edited meter" } });
    await state.continueFromCt(); await panel.updateComplete;
    expect(writes).toEqual([]);
    expect(state.step).toBe("ct");
    await openCircuitsForTest(panel);
    expect(panel.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="continue"]')!.disabled).toBe(true);
    resolveGraph({ plan_id: response.plan_id, source_sha256: response.source_sha256,
      automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [off],
      configuration_impact: { ...response.configuration_impact, numeric_entity_count: 43, approximate_publications_per_second: 8.6 },
      graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] } });
    await tick(); await panel.updateComplete;
    expect(state.totalGraphState).toBe("ready");
    expect(text(panel).includes("43 Helper-managed measurements")).toBe(true);
    await openCircuitsForTest(panel);
    expect(panel.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="continue"]')!.disabled).toBe(false);
    await state.continueFromCt();
    expect(writes).toHaveLength(1);
    expect(writes[0]!.automatic_totals).toEqual([]);
  });

  it("preserves a pending graph across local meter-to-CT navigation", async () => {
    const response = meterResponse();
    let resolveGraph: (value: unknown) => void = () => undefined;
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] } }); const call = hass.callWS.bind(hass);
    hass.callWS = <T>(message: Record<string, unknown>): Promise<T> => String(message.type).endsWith("/preview_total_graph")
      ? new Promise<T>((resolve) => { resolveGraph = (value) => resolve(value as T); }) : call<T>(message);
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { setMeterConfiguration(value: typeof response): void;
      updateMeterSettings(value: MeterSettingsDraft): void; continueFromMeterSettings(): Promise<void> };
    state.selectedDeviceId = "meter-1"; state.setMeterConfiguration(response);
    state.updateMeterSettings({ ...response.configuration.meter, friendly_name: "Pending meter", authoritative: true, warnings: [] });
    state.meterProfileConfirmed = true;
    await state.continueFromMeterSettings();
    resolveGraph({ plan_id: response.plan_id, source_sha256: response.source_sha256,
      automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [], configuration_impact: response.configuration_impact,
      graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] } });
    await tick();
    expect(state.step).toBe("ct");
    expect(state.totalGraphState).toBe("ready");
  });

  it.each([false, true])("refreshes restored Back totals on the current plan (hydration pending: %s)", async (packageTouched) => {
    const fresh = meterResponse(); fresh.plan_id = "c".repeat(32);
    const candidate: import("../src/types").AutomaticTotalCandidate = { candidate_id: "issued-solar", aggregate_id: "auto-solar",
      name: "Restored solar", role: "solar", sources: [{ kind: "channel", channel: 1 }, { kind: "channel", channel: 2 }],
      measurement_method: "two_ct_sum", energy_mode: "generation", recommended_outputs: { watts: true, amps: false, kwh: true } };
    const pending: Array<{ request: MeterConfigurationRequest; resolve(value: unknown): void }> = [];
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] }, get_meter_configuration: fresh });
    const call = hass.callWS.bind(hass);
    hass.callWS = <T>(message: Record<string, unknown>): Promise<T> => String(message.type).endsWith("/preview_total_graph")
      ? new Promise<T>((resolve) => pending.push({ request: message.configuration as MeterConfigurationRequest, resolve: (value) => resolve(value as T) }))
      : call<T>(message);
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { backFromBuild(): Promise<void>; meterConfiguration: typeof fresh; totalGraphState: string };
    state.selectedDeviceId = "meter-1"; state.journeyOrigin = "new_install";
    state.meterConfiguration = { ...fresh, plan_id: "b".repeat(32), configuration: { ...fresh.configuration,
      channels: fresh.configuration.channels.map((channel) => channel.channel <= 2 ? { ...channel, role: "solar" } : channel),
      power_quality: [!packageTouched] } };
    state.packageOptionsTouched = packageTouched; state.packageOptions = { power_quality: [!packageTouched], status_fields: [false] };
    await state.backFromBuild(); await panel.updateComplete;
    expect(pending).toHaveLength(packageTouched ? 2 : 1);
    expect(state.totalGraphState).toBe("pending");
    expect(text(panel).includes("41 Helper-managed measurements")).toBe(false);
    expect(pending.at(-1)!.request.channels[0]!.role).toBe("solar");
    const preview = { plan_id: fresh.plan_id, source_sha256: fresh.source_sha256,
      automatic_candidates: [candidate], automatic_totals: [{ candidate, enabled: true, outputs: candidate.recommended_outputs }],
      stale_automatic_total_settings: [],
      configuration_impact: { ...fresh.configuration_impact, numeric_entity_count: 43, approximate_publications_per_second: 8.6 },
      graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] } };
    pending.at(-1)!.resolve(preview); await tick(); await panel.updateComplete;
    expect(state.totalGraphState).toBe("ready");
    expect(state.meterConfiguration.configuration.channels[0]!.role).toBe("solar");
    expect(text(panel).includes("43 Helper-managed measurements")).toBe(true);
    await openTotalsForTest(panel);
    expect(text(panel).includes("Restored solar")).toBe(true);
    if (packageTouched) {
      pending[0]!.resolve({ ...preview, automatic_candidates: [], automatic_totals: [], configuration_impact: fresh.configuration_impact });
      await tick(); await panel.updateComplete;
      await openCircuitsForTest(panel);
      expect(text(panel).includes("43 Helper-managed measurements")).toBe(true);
      await openTotalsForTest(panel);
    expect(text(panel).includes("Restored solar")).toBe(true);
    }
  });

  it("honors managed advanced capability in the real panel despite authoritative source", async () => {
    const response = meterResponse(); response.capabilities.managed_advanced_totals = false;
    response.configuration.aggregates = [{ aggregate_id: "preserved", name: "Preserved total", role: "branch",
      sources: [{ kind: "channel", channel: 1 }], measurement_method: "direct", energy_mode: "consumption",
      outputs: { watts: true, amps: false, kwh: true }, origin: "advanced" }];
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const state = panel as unknown as { setMeterConfiguration(value: typeof response): void };
    state.setMeterConfiguration(response); panel.showInventory(response); await panel.updateComplete;
    await openTotalsForTest(panel);
    expect(panel.shadowRoot!.querySelector('[data-action="add-aggregate"]')).toBeNull();
    await openTotalsForTest(panel);
    expect(panel.shadowRoot!.querySelector<HTMLFieldSetElement>('[aria-label="Preserved total aggregate"]')!.disabled).toBe(true);
    expect(text(panel).includes("Preserved total")).toBe(true);
  });

  it("keeps default meter totals ahead of suggested totals and updates only the draft", async () => {
    const response = meterResponse();
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const state = panel as unknown as { setMeterConfiguration(value: typeof response): void; meterConfiguration: typeof response };
    state.setMeterConfiguration(response); panel.showInventory(response); await panel.updateComplete;

    await openTotalsForTest(panel);
    const overall = panel.shadowRoot!.querySelector<HTMLInputElement>('[aria-label="Overall meter total Watts"]')!;
    expect(text(panel)).not.toContain("Updating total graph");
    await openTotalsForTest(panel);
    expect(panel.shadowRoot!.querySelectorAll(".default-total-card")).toHaveLength(1);
    await openTotalsForTest(panel);
    expect(panel.shadowRoot!.textContent!.indexOf("Default meter totals")).toBeLessThan(panel.shadowRoot!.textContent!.indexOf("Suggested circuit totals"));
    expect(text(panel)).toContain("Suggested circuit totals");
    overall.click(); await panel.updateComplete;
    expect(state.meterConfiguration.configuration.default_totals.overall.watts).toBe(false);
    await openTotalsForTest(panel);
    expect(panel.shadowRoot!.querySelectorAll(".default-total-card")).toHaveLength(1);
  });

  it("skips configuration review after a Main Board total edit is undone on Back", async () => {
    const meter = meterResponse();
    meter.topology = { ...meter.topology, addon_count: 1, board_count: 2, ct_count: 12, group_count: 4 };
    meter.configuration.channels.push(...meter.configuration.channels.map((channel) => ({ ...channel, channel: channel.channel + 6 })));
    meter.channels.push(...meter.channels.map((channel) => ({ ...channel, channel: channel.channel + 6,
      address: { ...channel.address, channel: channel.channel + 6, board_index: 1 } })));
    meter.configuration.meter.voltage_references[0]!.group_keys.push("addon1_1", "addon1_2");
    meter.voltage_topology.references[0]![1].push("addon1_1", "addon1_2");
    meter.configuration.power_quality.push(true); meter.configuration.status_fields.push(false);
    meter.configuration.default_totals.boards = [0, 1].map((board_index) => ({ board_index,
      outputs: { watts: true, amps: board_index !== 0, kwh: true } }));
    meter.configuration_impact = { ...meter.configuration_impact, enabled_channel_count: 12,
      numeric_entity_count: 79, approximate_publications_per_second: 79 / 5 };
    const overall = meter.totals.native_sources[0]!;
    meter.totals.native_sources = [
      { ...overall, leaf_channels: Array.from({ length: 12 }, (_, index) => index + 1) },
      { ...overall, source_id: "board-main", label: "Main Board total" },
      { ...overall, source_id: "board-addon-1", label: "Add-on 1 total", leaf_channels: [7, 8, 9, 10, 11, 12] },
    ];
    const preview = { transaction_id: "1".repeat(32), state: "previewed", source_sha256: meter.source_sha256,
      changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null,
      upload_progress: [], purpose: "install_configuration", aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    let reviews = 0;
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] }, get_meter_configuration: meter,
      preview_meter_configuration: preview, abandon_ct_config: preview,
      preview_total_graph: { plan_id: meter.plan_id, source_sha256: meter.source_sha256,
        automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [],
        configuration_impact: meter.configuration_impact,
        graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] } } });
    const call = hass.callWS.bind(hass);
    hass.callWS = async <T>(message: Record<string, unknown>): Promise<T> => {
      if (String(message.type).endsWith("/preview_meter_configuration")) reviews += 1;
      return call<T>(message);
    };
    const panel = await mount(hass);
    const state = panel as unknown as { selectedDeviceId: string; setMeterConfiguration(value: typeof meter): void;
      continueFromCt(): Promise<void>; backFromBuild(): Promise<void>; step: string };
    state.selectedDeviceId = "meter-1"; state.setMeterConfiguration(meter); panel.showInventory(meter);
    await panel.updateComplete;

    await openTotalsForTest(panel);
    panel.shadowRoot!.querySelector<HTMLInputElement>('[aria-label="Main Board total Amps"]')!.click();
    await tick();
    await state.continueFromCt();
    expect(state.step).toBe("install-configuration");
    expect(reviews).toBe(1);

    await state.backFromBuild(); await panel.updateComplete;
    expect(state.step).toBe("ct");
    await openTotalsForTest(panel);
    expect(panel.shadowRoot!.querySelector<HTMLInputElement>('[aria-label="Main Board total Amps"]')!.checked).toBe(true);
    await openTotalsForTest(panel);
    panel.shadowRoot!.querySelector<HTMLInputElement>('[aria-label="Main Board total Amps"]')!.click();
    await tick();
    await state.continueFromCt();

    expect(reviews).toBe(1);
    expect(state.step).toBe("calibration-plan");
  });

  it.each([
    ["native", 41, 3, 0, 1],
    ["automatic bidirectional", 46, 8, 1, 3],
    ["advanced and internal", 51, 13, 4, 4],
  ])("displays %s impact exactly as returned, without inventing role candidates", async (_label, numeric, totals, internal, energy) => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const response = meterResponse();
    response.configuration.channels[0]!.role = "grid";
    response.configuration.channels[1]!.role = "grid";
    response.configuration_impact = { ...response.configuration_impact, numeric_entity_count: Number(numeric),
      public_total_entity_count: Number(totals), internal_total_sensor_count: Number(internal),
      energy_entity_count: Number(energy), approximate_publications_per_second: Number(numeric) / 5 };
    const state = panel as unknown as { setMeterConfiguration(value: typeof response): void; meterConfiguration: typeof response; journeyOrigin: string };
    state.journeyOrigin = "new_install";
    state.setMeterConfiguration(response);
    panel.showInventory(response); await panel.updateComplete;
    expect(text(panel)).toContain(`${numeric} Helper-managed measurements`);
    expect(text(panel)).toContain(`${totals} public total entities`);
    expect(text(panel)).toContain(`${internal} internal total sensors`);
    expect(state.meterConfiguration.configuration.aggregates).toEqual([]);
    expect(state.meterConfiguration.totals.automatic_candidates).toEqual([]);
  });

  it("invalidates initial counts when installer package choices differ from loaded inventory", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const response = meterResponse();
    const state = panel as unknown as { setMeterConfiguration(value: typeof response): void; packageOptionsTouched: boolean;
      packageOptions: { power_quality: boolean[]; status_fields: boolean[] }; journeyOrigin: string };
    state.journeyOrigin = "new_install"; state.packageOptionsTouched = true;
    state.packageOptions = { power_quality: [false], status_fields: [false] };
    state.setMeterConfiguration(response); panel.showInventory(response); await panel.updateComplete;
    expect(text(panel).includes("41 Helper-managed measurements")).toBe(false);
  });

  it("labels unresolved native visibility as confirmed incomplete counts", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const response = meterResponse(); response.totals.migration.native_visibility_resolved = false;
    const state = panel as unknown as { setMeterConfiguration(value: typeof response): void };
    state.setMeterConfiguration(response); panel.showInventory(response); await panel.updateComplete;
    expect(text(panel)).toContain("confirmed Helper-managed measurements");
    expect(text(panel)).toContain("incomplete");
  });

  it("keeps graph and counts bound to the newest draft and carries issued off choices through absence", async () => {
    const response = meterResponse();
    const candidate: import("../src/types").AutomaticTotalCandidate = { candidate_id: "issued-mains", aggregate_id: "auto-mains",
      name: "Server mains", role: "grid", sources: [{ kind: "channel", channel: 1 }, { kind: "channel", channel: 2 }],
      measurement_method: "two_ct_sum", energy_mode: "bidirectional", recommended_outputs: { watts: true, amps: false, kwh: true } };
    const off = { candidate_id: candidate.candidate_id, enabled: false, outputs: candidate.recommended_outputs };
    response.configuration.channels = response.configuration.channels.map((channel) => channel.channel <= 2 ? { ...channel, role: "grid" } : channel);
    response.configuration.automatic_totals = [off];
    response.totals.automatic_candidates = [candidate];
    response.totals.automatic_totals = [{ candidate, enabled: false, outputs: off.outputs }];
    const pending: Array<{ request: MeterConfigurationRequest; resolve(value: unknown): void; reject(error: Error): void }> = [];
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] } });
    const call = hass.callWS.bind(hass);
    hass.callWS = <T>(message: Record<string, unknown>): Promise<T> => String(message.type).endsWith("/preview_total_graph")
      ? new Promise<T>((resolve, reject) => pending.push({ request: message.configuration as MeterConfigurationRequest, resolve: (value) => resolve(value as T), reject }))
      : call<T>(message);
    const panel = await mount(hass);
    const state = panel as unknown as { selectedDeviceId: string; setMeterConfiguration(value: typeof response): void;
      updateCircuitConfiguration(value: MeterConfigurationRequest): void; meterConfiguration: typeof response;
      totalGraphPreview: import("../src/types").TotalGraphPreview | null };
    state.selectedDeviceId = "meter-1"; state.setMeterConfiguration(response); panel.showInventory(response);
    const edit = (name: string) => state.updateCircuitConfiguration({ ...state.meterConfiguration.configuration,
      channels: state.meterConfiguration.configuration.channels.map((channel) => ({ ...channel, name, role: channel.channel <= 2 ? name === "reappear" ? "grid" : "branch" : channel.role })) });
    edit("older"); edit("newer"); await panel.updateComplete;
    expect(text(panel)).toContain("Updating total graph");
    await openCircuitsForTest(panel);
    expect(text(panel)).not.toContain("43 Helper-managed measurements");
    expect(text(panel).includes("Server mains")).toBe(false);
    await openTotalsForTest(panel);
    expect(panel.shadowRoot!.querySelectorAll(".default-total-card")).toHaveLength(1);
    expect(pending).toHaveLength(2);
    const preview = { plan_id: response.plan_id, source_sha256: response.source_sha256,
      automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [off],
      configuration_impact: { ...response.configuration_impact, numeric_entity_count: 43, approximate_publications_per_second: 8.6 },
      graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] } };
    state.updateCircuitConfiguration({ ...state.meterConfiguration.configuration });
    pending[1]!.resolve(preview); await tick(); await panel.updateComplete;
    await openCircuitsForTest(panel);
    expect(text(panel)).toContain("43 Helper-managed measurements");
    expect(state.meterConfiguration.configuration.automatic_totals).toEqual([]);
    pending[0]!.resolve({ ...preview, automatic_candidates: [candidate], automatic_totals: [{ candidate, enabled: true, outputs: off.outputs }],
      configuration_impact: response.configuration_impact }); await tick();
    expect(state.meterConfiguration.totals.automatic_candidates).toEqual([]);
    expect(state.totalGraphPreview?.configuration_impact.numeric_entity_count).toBe(43);
    edit("reappear"); expect(pending[2]!.request.automatic_totals).toEqual([off]);
    pending[2]!.resolve({ ...preview, automatic_candidates: [candidate], automatic_totals: [{ candidate, enabled: false, outputs: off.outputs }],
      stale_automatic_total_settings: [] }); await tick();
    expect(state.meterConfiguration.configuration.automatic_totals).toEqual([off]);
    edit("invalid"); pending[3]!.reject(new Error("invalid graph")); await tick(); await panel.updateComplete;
    await openCircuitsForTest(panel);
    expect(text(panel)).toContain("Total graph unavailable");
    await openCircuitsForTest(panel);
    expect(text(panel)).not.toContain("43 Helper-managed measurements");
    await openTotalsForTest(panel);
    expect(panel.shadowRoot!.querySelectorAll(".default-total-card")).toHaveLength(1);
    expect(state.totalGraphPreview).toBeNull();
    edit("old device"); state.selectedDeviceId = "other-meter";
    pending[4]!.resolve(preview); await tick();
    expect(state.totalGraphPreview).toBeNull();
  });

  it("rejects parent overlap using server native coverage, including disabled physical CTs", () => {
    const response = meterResponse();
    response.configuration.channels[0] = { ...response.configuration.channels[0]!, enabled: false, role: "unused" };
    const base: CircuitAggregate = { aggregate_id: "native-child", name: "Native child", role: "custom",
      sources: [{ kind: "native_total", source_id: "opaque-board" }], measurement_method: "direct",
      energy_mode: "consumption", outputs: { watts: true, amps: false, kwh: true }, origin: "advanced" };
    response.totals.native_sources.push({ ...response.totals.native_sources[0]!, source_id: "opaque-board", label: "Other native", leaf_channels: [1] });
    response.configuration.aggregates = [base, { ...base, aggregate_id: "parent", name: "Parent",
      sources: [{ kind: "native_total", source_id: "overall" }] }];
    const root = document.createElement("div");
    render(ctInventoryStep({ inventory: response, board: 0, drafts: new Map(), labelOnly: false, busy: false, configuration: response.configuration, managedTotals: true, managedTotalsReason: "", allowPreserveExistingGain: false, continueAllowed: true, totals: response.totals }, { setBoard: () => undefined, update: () => undefined, back: () => undefined, review: () => undefined, updateConfiguration: () => undefined, disableChannel: () => undefined }), root);
    const parent = root.querySelector<HTMLSelectElement>('[aria-label="Native child Feeds into"]');
    expect(parent?.querySelector<HTMLOptionElement>('[value="parent"]')?.disabled).toBe(true);
  });

  it("retains stable native repair controls when the total graph is invalid", () => {
    const response = meterResponse();
    response.configuration.aggregates = [{ aggregate_id: "home", name: "Home", role: "custom", sources: [],
      measurement_method: "direct", energy_mode: "consumption", outputs: { watts: true, amps: false, kwh: true }, origin: "advanced" }];
    const root = document.createElement("div");
    document.body.append(root);
    const update = vi.fn();
    render(ctInventoryStep({ inventory: response, board: 0, drafts: new Map(), labelOnly: false, busy: false, configuration: response.configuration, managedTotals: true, managedTotalsReason: "", allowPreserveExistingGain: false, continueAllowed: false, totals: response.totals, nativeTotalsReadable: true, nativeTotalsWritable: true, nativePreview: null, freshTotals: false, nativeGraphState: "invalid", automaticTotalsWritable: true }, { setBoard: () => undefined, update: () => undefined, back: () => undefined, review: () => undefined, updateConfiguration: update, disableChannel: () => undefined }), root);
    const source = root.querySelector<HTMLInputElement>('[aria-label="Home: Overall meter total"]')!;
    expect(source.disabled).toBe(false);
    source.click();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ aggregates: [expect.objectContaining({ sources: [{ kind: "native_total", source_id: "overall" }] })] }));
    expect(root.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(true);
    expect(root.textContent).not.toContain("Coverage: CT1–CT6");
  });

  it("removes direct CT dependencies with confirmation but preserves native physical coverage", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const response = meterResponse();
    const base: CircuitAggregate = { aggregate_id: "child", name: "Child", role: "branch", sources: [{ kind: "channel", channel: 1 }],
      measurement_method: "direct", energy_mode: "consumption", outputs: { watts: true, amps: false, kwh: true }, origin: "advanced" };
    response.configuration.aggregates = [base,
      { ...base, aggregate_id: "parent", name: "Parent", sources: [{ kind: "aggregate", aggregate_id: "child" }] },
      { ...base, aggregate_id: "native", name: "Native", sources: [{ kind: "native_total", source_id: "overall" }] },
      { ...base, aggregate_id: "unfinished", name: "Unfinished", sources: [] }];
    const state = panel as unknown as { setMeterConfiguration(value: typeof response): void; disableCircuit(channel: number): void; meterConfiguration: typeof response };
    state.setMeterConfiguration(response);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    state.disableCircuit(1);
    expect(state.meterConfiguration.configuration.channels[0]!.enabled).toBe(true);
    confirm.mockReturnValue(true); state.disableCircuit(1);
    expect(state.meterConfiguration.configuration.aggregates).toEqual([response.configuration.aggregates[2], response.configuration.aggregates[3]]);
    expect(state.meterConfiguration.totals.native_sources[0]!.leaf_channels).toEqual([1, 2, 3, 4, 5, 6]);
    confirm.mockRestore();
  });
});

describe("meter configuration review and summary", () => {
  it.each(["preview_meter_configuration", "preview_total_graph"])("explains %s source-owned total failures without exposing server details", async (operation) => {
    const response = meterResponse();
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] } });
    const call = hass.callWS.bind(hass);
    hass.callWS = <T>(message: Record<string, unknown>): Promise<T> => String(message.type).endsWith(`/${operation}`)
      ? Promise.reject({ code: "source_owned_totals", message: "private-source-canary" }) : call<T>(message);
    const panel = await mount(hass);
    const state = panel as unknown as { selectedDeviceId: string; setMeterConfiguration(value: typeof response): void;
      previewCanonicalConfiguration(): Promise<void>; refreshTotalGraph(configuration: MeterConfigurationRequest): Promise<void>;
      meterConfiguration: typeof response; step: string };
    state.selectedDeviceId = "meter-1";
    state.setMeterConfiguration(response);
    panel.showInventory(response);
    if (operation === "preview_meter_configuration") await state.previewCanonicalConfiguration();
    else await state.refreshTotalGraph(state.meterConfiguration.configuration);
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector('[role="alert"]')?.textContent).toContain("Edit these existing totals in ESPHome Device Builder");
    expect(text(panel)).not.toContain("private-source-canary");
    expect(text(panel)).not.toContain("Circuit configuration could not be reviewed.");
    expect(state.step).toBe("ct");
  });

  it.each(["preview_meter_configuration", "preview_total_graph"])("explains %s generated total ID conflicts without exposing server details", async (operation) => {
    const response = meterResponse();
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] } });
    const call = hass.callWS.bind(hass);
    hass.callWS = <T>(message: Record<string, unknown>): Promise<T> => String(message.type).endsWith(`/${operation}`)
      ? Promise.reject({ code: "generated_total_id_conflict", message: "private-generated-id-canary" }) : call<T>(message);
    const panel = await mount(hass);
    const state = panel as unknown as { selectedDeviceId: string; setMeterConfiguration(value: typeof response): void;
      previewCanonicalConfiguration(): Promise<void>; refreshTotalGraph(configuration: MeterConfigurationRequest): Promise<void>;
      meterConfiguration: typeof response; step: string };
    state.selectedDeviceId = "meter-1";
    state.setMeterConfiguration(response);
    panel.showInventory(response);
    if (operation === "preview_meter_configuration") await state.previewCanonicalConfiguration();
    else await state.refreshTotalGraph(state.meterConfiguration.configuration);
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector('[role="alert"]')?.textContent).toContain("Rename one of the totals");
    expect(text(panel)).not.toContain("Device Builder");
    expect(text(panel)).not.toContain("private-generated-id-canary");
    expect(state.step).toBe("ct");
  });

  it.each([
    ["helper YAML", { configurationMode: "helper_managed", legacyChoice: null, completedWithoutChanges: false, restart: { source_authority: "configuration" }, verifiedConfiguration: true }, "Configuration and calibration installed in ESPHome.", []],
    ["helper unchanged", { configurationMode: "helper_managed", legacyChoice: null, completedWithoutChanges: true, configurationInstalled: false, restart: null, verifiedConfiguration: true }, "Existing calibration was kept unchanged.", []],
    ["new install with calibration kept", { configurationMode: "helper_managed", legacyChoice: null, completedWithoutChanges: true, configurationInstalled: true, restart: null, verifiedConfiguration: true }, "Existing calibration was kept unchanged.", []],
    ["runtime unchanged", { configurationMode: "runtime_only", legacyChoice: null, completedWithoutChanges: true, restart: null, verifiedConfiguration: false }, "Existing calibration was kept unchanged.", []],
    ["legacy unchanged", { configurationMode: "legacy_editable", legacyChoice: "calibrate_only", completedWithoutChanges: true, restart: null, verifiedConfiguration: false }, "Existing calibration was kept unchanged.", []],
    ["legacy migration", { configurationMode: "helper_managed", legacyChoice: "manage_with_helper", completedWithoutChanges: false, restart: { source_authority: "configuration" }, verifiedConfiguration: true, unmanagedLegacyItems: ["legacy_generic_totals_unmanaged"] }, "Configuration and calibration installed in ESPHome.", ["Unmanaged legacy items: legacy_generic_totals_unmanaged."]],
    ["legacy handoff", { configurationMode: "legacy_editable", legacyChoice: "calibrate_only", completedWithoutChanges: false, restart: { source_authority: "configuration" }, verifiedConfiguration: false }, "Calibration gains saved; legacy configuration was not migrated.", []],
    ["legacy flash", { configurationMode: "legacy_editable", legacyChoice: "calibrate_only", completedWithoutChanges: false, restart: { source_authority: "saved_flash" }, verifiedConfiguration: false }, "Calibration saved on the meter and checked after restart.", ["Calibration is in meter flash; later firmware installs may replace it."]],
    ["runtime only", { configurationMode: "runtime_only", legacyChoice: null, completedWithoutChanges: false, restart: { source_authority: "saved_flash" }, verifiedConfiguration: false }, "Calibration is in meter flash; later firmware installs may replace it.", ["Calibration is in meter flash; later firmware installs may replace it."]],
    ["offset", { configurationMode: "helper_managed", legacyChoice: null, completedWithoutChanges: false, restart: { source_authority: "saved_flash", offset_groups: [{}] }, verifiedConfiguration: true }, "Offsets remain in meter flash.", ["Offsets remain in meter flash."]],
  ] as const)("derives the %s completion outcome", (_name, input, calibration, warnings) => {
    const outcome = summaryOutcome(input);

    expect(outcome.calibrationStatus).toBe(calibration);
    expect(outcome.warnings).toEqual(warnings);
    if (_name === "legacy flash") {
      expect(outcome.configurationStatus).toBe("ESPHome configuration was left untouched.");
      expect(outcome.authorityMessage).toBe("Calibration is in meter flash.");
    }
    if (_name === "new install with calibration kept") expect(outcome.configurationStatus).toBe("Configuration installed in ESPHome.");
  });

  it.each([
    [50, 1], [65.535, 1], [100, 2], [131.07, 2], [200, 4], [262.14, 4], [400, 8], [524.28, 8], [524.281, null],
  ] as const)("recommends the minimum safe reporting multiplier for %s A", (ratedCurrentA, expected) => {
    expect(recommendedReportingMultiplier(ratedCurrentA)).toBe(expected);
  });

  it("uses the safe multiplier for automatic presets but keeps a manual override", () => {
    const response = meterResponse() as unknown as CtInventory;
    const preset = { model_id: "ct-100", label: "100 A CT", rated_current_a: 100, secondary: "40 mA", default_gain_ct: 41788, requires_burden_jumper_cut: false, notes: "" };
    response.channels = [response.channels[0]!];
    response.catalog.presets = [preset];
    const update = vi.fn();
    const root = document.createElement("div");
    render(ctInventoryStep({ inventory: response, board: 0, drafts: new Map() }, { setBoard: () => undefined, update: update, back: () => undefined, review: () => undefined }), root);
    const model = root.querySelector<HTMLSelectElement>('[aria-label="CT1 model"]')!;
    model.value = "ct-100";
    model.dispatchEvent(new Event("change"));
    expect(update).toHaveBeenCalledWith(1, expect.objectContaining({ modelId: "ct-100", multiplier: 2, multiplierMode: "automatic" }));

    const drafts = new Map<number, CtDraft>([[1, { name: "CT1", modelId: "", multiplier: 1, multiplierMode: "manual", preserveExistingGain: false, burdenAcknowledged: false, expanded: false }]]);
    render(ctInventoryStep({ inventory: response, board: 0, drafts: drafts }, { setBoard: () => undefined, update: update, back: () => undefined, review: () => undefined }), root);
    root.querySelector<HTMLSelectElement>('[aria-label="CT1 model"]')!.value = "ct-100";
    root.querySelector<HTMLSelectElement>('[aria-label="CT1 model"]')!.dispatchEvent(new Event("change"));
    expect(update).toHaveBeenLastCalledWith(1, expect.objectContaining({ multiplier: 1, multiplierMode: "manual" }));
  });

  it("blocks undersized CT ranges and preserves an unknown legacy gain without a change", () => {
    const response = meterResponse() as unknown as CtInventory;
    const preset = { model_id: "ct-200", label: "200 A CT", rated_current_a: 200, secondary: "40 mA", default_gain_ct: 41788, requires_burden_jumper_cut: false, notes: "" };
    response.channels = [{ ...response.channels[0]!, selected_model_id: null, selection_verified_against_config: false }];
    response.catalog.presets = [preset];
    const tooSmall = new Map<number, CtDraft>([[1, { name: "CT1", modelId: "ct-200", multiplier: 2, multiplierMode: "automatic", preserveExistingGain: false, burdenAcknowledged: false, expanded: false }]]);
    expect(draftsAreValid(response, tooSmall)).toBe(false);
    const preserved = new Map<number, CtDraft>([[1, { name: "CT1", modelId: "", multiplier: 1, multiplierMode: "automatic", preserveExistingGain: true, burdenAcknowledged: false, expanded: false }]]);
    expect(draftsAreValid(response, preserved)).toBe(true);
    expect(changesFromDrafts(response, preserved)).toEqual([]);
  });

  it("reviews physical, semantic, package, and entity details without threshold controls", () => {
    const meter = meterResponse() as unknown as import("../src/types").MeterConfiguration;
    meter.configuration.aggregates = [{ aggregate_id: "main-service", name: "Main service", role: "grid", sources: [{ kind: "channel" as const, channel: 1 }, { kind: "channel" as const, channel: 2 }], measurement_method: "two_ct_sum", energy_mode: "bidirectional", outputs: { watts: true, amps: true, kwh: true }, origin: "advanced" as const }];
    const transaction = { transaction_id: "1".repeat(32), state: "previewed", source_sha256: "a".repeat(64), changes: [], redacted_diff: "@@ -1,3 +1,3 @@\n Meter:\n- - old\n+ - new", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: true } as import("../src/types").TransactionStatus;
    const root = document.createElement("div");
    render(configReview(transaction, meter.configuration, meter.configuration_impact), root);
    const review = root.textContent ?? "";
    expect(review).toContain("Electrical profile");
    expect(review).toContain("Voltage references");
    expect(review).toContain("CT1 CT1: branch on main");
    expect(review).not.toContain("burden");
    expect(review).toContain("Main service = CT1 + CT2");
    expect(review).toContain("Power quality");
    expect(review).not.toContain("threshold");
    const diff = [...root.querySelectorAll(".diff-line")];
    expect(diff.map((line) => line.textContent)).toEqual(["@@ -1,3 +1,3 @@", "Meter:", " - old", " - new"]);
    expect(diff.map((line) => line.className)).toEqual(["diff-line context", "diff-line context", "diff-line removed", "diff-line added"]);
    const differences = root.querySelector("details");
    expect(differences?.querySelector("summary")?.textContent).toBe("Full configuration");
    expect(differences?.querySelector("dl")).not.toBeNull();
    expect(differences?.textContent).not.toContain("Transaction ID");

    const finish = vi.fn();
    render(summaryStep({ topology: meter.topology, session: null, transaction: { ...transaction, state: "verified" }, stability: new Map(), calibration: new Map(), restart: null, completedWithoutChanges: false, projectVersion: "2026.8.0", meterConfiguration: meter, impact: meter.configuration_impact }, { saveCalibration: () => undefined, back: () => undefined, finish: finish }), root);
    const summary = root.textContent ?? "";
    expect(summary).toContain("Configuration status");
    expect(summary).toContain("Installed electrical profile");
    expect(summary).toContain("public energy entities");
    expect(summary).toContain("Installed package scope");
    expect(summary).toContain("Main Board");
    expect(summary).toContain("Reporting and measurements");
    root.querySelector<HTMLButtonElement>('[data-action="finish"]')?.click();
    expect(finish).toHaveBeenCalledOnce();

    render(summaryStep({ topology: meter.topology, session: null, transaction: null, stability: new Map(), calibration: new Map(), restart: null, completedWithoutChanges: true, projectVersion: "2026.8.0", meterConfiguration: meter, impact: meter.configuration_impact }, { saveCalibration: () => undefined, back: () => undefined }), root);
    expect(root.textContent).toContain("Installed electrical profile");
    render(summaryStep({ topology: meter.topology, session: null, transaction: { ...transaction, state: "failed" }, stability: new Map(), calibration: new Map(), restart: null, completedWithoutChanges: false, projectVersion: "2026.8.0", meterConfiguration: null }, { saveCalibration: () => undefined, back: () => undefined }), root);
    expect(root.textContent).not.toContain("Installed electrical profile");
  });

  it("uses the verified configuration for a no-change summary, never a pending edit", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const verified = meterResponse() as unknown as import("../src/types").MeterConfiguration;
    const pending = { ...verified, configuration: { ...verified.configuration, meter: { ...verified.configuration.meter, line_frequency_hz: 50 as import("../src/types").LineFrequencyHz } } };
    const state = panel as unknown as { verifiedMeterConfiguration: typeof verified | null; meterConfiguration: typeof verified | null; transaction: import("../src/types").TransactionStatus | null; completedWithoutChanges: boolean };
    state.verifiedMeterConfiguration = verified;
    state.meterConfiguration = pending;
    state.transaction = null;
    state.completedWithoutChanges = true;
    panel.showState("summary"); await panel.updateComplete;
    expect(text(panel)).toContain("60 Hz");
    expect(text(panel)).not.toContain("50 Hz");

    state.verifiedMeterConfiguration = null;
    state.transaction = { transaction_id: "1".repeat(32), state: "failed", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    panel.requestUpdate(); await panel.updateComplete;
    expect(text(panel)).not.toContain("Installed electrical profile");
  });

  it("does not treat a non-authoritative configuration response as installed", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const configuration = meterResponse() as unknown as import("../src/types").MeterConfiguration;
    configuration.capabilities = { ...configuration.capabilities, configuration_authoritative: false };
    const state = panel as unknown as {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
      completedWithoutChanges: boolean;
      transaction: import("../src/types").TransactionStatus | null;
    };
    state.setMeterConfiguration(configuration);
    state.completedWithoutChanges = true;
    state.transaction = null;
    panel.showState("summary"); await panel.updateComplete;

    expect(text(panel)).not.toContain("Installed electrical profile");
  });

  it("never opens an empty configuration transaction from Summary Back", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const state = panel as unknown as Record<string, unknown> & { step: string };
    state.completedWithoutChanges = true;
    state.configurationMode = "runtime_only";
    state.topology = meterResponse().topology;
    state.transaction = null;
    panel.showState("summary"); await panel.updateComplete;

    [...panel.shadowRoot?.querySelectorAll<HTMLButtonElement>(".action-footer button") ?? []]
      .find((button) => button.textContent?.trim() === "Back")?.click();
    await panel.updateComplete;

    expect(state.step).not.toBe("install-configuration");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).not.toBe("Install Configuration");
  });
});

describe("ESP Web Tools installer", () => {
  const option: FirmwareOption = {
    productId: "6chan_energy_meter_main_board",
    version: "2026.8.0",
  };
  const manifest = "https://circuitsetup.github.io/ESPWebInstaller/manifests/manifest_6chan_energy_meter_main_board-2026.8.0.json";

  it("loads ESP Web Tools when the installer is rendered", async () => {
    const alreadyLoaded = customElements.get("esp-web-install-button") !== undefined;

    const root = document.createElement("div");
    render(espWebInstaller(option), root);

    if (!alreadyLoaded) {
      expect(root.querySelector('[role="status"]')?.textContent).toContain("Loading installer");
      expect(root.querySelector("esp-web-install-button")).toBeNull();
    }
    await vi.waitFor(() => expect(root.querySelector("esp-web-install-button")).not.toBeNull());
  });

  it("renders one install button for a resolved firmware option", async () => {
    const root = document.createElement("div");
    render(espWebInstaller(option), root);

    await vi.waitFor(() => expect(root.querySelector("esp-web-install-button")).not.toBeNull());
    const installer = root.querySelector<HTMLElement & { manifest: string }>("esp-web-install-button");
    expect(root.querySelectorAll("esp-web-install-button")).toHaveLength(1);
    expect(installer?.manifest).toBe(manifest);
    expect(root.textContent).toContain("6chan_energy_meter_main_board · ESPHome 2026.8.0");
    expect(root.textContent).not.toContain("https://");
    expect(installer?.querySelector<HTMLButtonElement>('[slot="activate"]')?.getAttribute("aria-label")).toBe("Install firmware");
    expect(installer?.querySelector('[slot="unsupported"]')?.textContent).toContain("Chromium with Web Serial");
    expect(installer?.querySelector('[slot="not-allowed"]')?.textContent).toContain("HTTPS or localhost");
  });

  it("renders no active install button without a resolved option", () => {
    const root = document.createElement("div");
    render(espWebInstaller(null), root);

    expect(root.querySelector("esp-web-install-button")).toBeNull();
  });

  it("renders no active install button for an invalid resolved option", () => {
    const root = document.createElement("div");
    render(espWebInstaller({ productId: "not/a-product", version: "2026.8.0" }), root);

    expect(root.querySelector("esp-web-install-button")).toBeNull();
  });

  it("updates the existing install button manifest when the selected version changes", async () => {
    const root = document.createElement("div");
    render(espWebInstaller(option), root);
    await vi.waitFor(() => expect(root.querySelector("esp-web-install-button")).not.toBeNull());
    const installer = root.querySelector<HTMLElement & { manifest: string }>("esp-web-install-button");

    render(espWebInstaller({ ...option, version: "2026.8.1" }), root);

    expect(root.querySelector("esp-web-install-button")).toBe(installer);
    expect(installer?.manifest).toBe(
      "https://circuitsetup.github.io/ESPWebInstaller/manifests/manifest_6chan_energy_meter_main_board-2026.8.1.json",
    );
  });

  it("does not provide an external navigation control", async () => {
    const root = document.createElement("div");
    render(espWebInstaller(option), root);

    await vi.waitFor(() => expect(root.querySelector("esp-web-install-button")).not.toBeNull());
    expect(root.querySelector("a")).toBeNull();
  });
});

describe("CircuitSetup panel", () => {
  it("skips CT drafts with centered navigation and saved calibration metadata", async () => {
    const panel = await mount(makeHass({}));
    const saved = meterResponse();
    const state = panel as unknown as Record<string, any>;
    state.selectedDeviceId = "meter-1";
    state.setMeterConfiguration(saved);
    state.topology = saved.topology;
    state.meterSettingsDraft = { ...saved.configuration.meter,
      voltage_references: [{ ...saved.configuration.meter.voltage_references[0], reference_id: "unsaved" }] };
    const draft = state.meterSettingsDraft;
    const session = { session_id: "session", device_id: "meter-1", state: "safety_required", safety_acknowledged: false,
      preflight: { issues: [], zeroed_roles: [] } };
    let resolveMetadata!: (value: unknown) => void;
    state.api = {
      getActiveWork: vi.fn().mockResolvedValue({ session: null, transaction: null }),
      getMeterConfiguration: vi.fn().mockImplementation(() => new Promise((resolve) => { resolveMetadata = resolve; })),
      startSession: vi.fn().mockResolvedValue(session),
      calibrateCurrent: vi.fn().mockResolvedValue({ state: "applied_pending_restart_verification", changed_channels: [1],
        iteration: 1, before_values: [9], after_values: [10], error_percent_values: [0], retry_allowed: false,
        gain_evidence: null, restore_evidence: null }),
      getSession: vi.fn().mockResolvedValue(session),
    };
    state.subscribeSession = vi.fn();
    panel.showInventory(saved as unknown as CtInventory);
    state.drafts.get(1).multiplier = 0;
    state.meterConfiguration.configuration.channels[0].reporting_multiplier = 0;
    state.canonicalConfigurationChanged = true;
    await panel.updateComplete;
    const buttons = [...panel.shadowRoot!.querySelectorAll<HTMLButtonElement>(".action-footer button")];
    expect(buttons.map((button) => button.textContent?.replace(/\s+/g, " ").trim())).toEqual(["Fix CT1", "Back", "Continue to calibration with saved settings", "Review configuration changes"]);
    expect(buttons[2]!.parentElement?.classList.contains("offset-footer")).toBe(true);
    expect(buttons[3]!.disabled).toBe(true);
    buttons[2]!.click();
    await panel.updateComplete;
    expect(state.step).toBe("calibration-plan");
    const start = state.startSession("full", state.skipCircuitChanges);
    await tick(); await panel.updateComplete;
    expect(state.pendingAction).toBe("session");
    expect(state.api.startSession).not.toHaveBeenCalled();
    const installed = meterResponse();
    resolveMetadata(installed);
    await start;
    await tick(); await panel.updateComplete;
    expect(state.api.getMeterConfiguration).toHaveBeenCalledWith("meter-1");
    expect(state.api.startSession).toHaveBeenCalledExactlyOnceWith("meter-1", "full");
    expect(state.step).toBe("safety");
    expect(state.topology).toEqual(saved.topology);
    expect(state.voltageReferenceIds()).toEqual(["main"]);
    expect(state.voltageReferenceLabel("main")).toBe("Main");
    expect(state.meterSettingsDraft).toBe(draft);
    expect(state.drafts.get(1).multiplier).toBe(0);
    state.drafts.get(1).multiplier = 2;
    state.currentReferences.set(1, 10);
    await state.calibrate("current");
    expect(state.api.calibrateCurrent).toHaveBeenCalledExactlyOnceWith("session",
      [{ channel: 1, reference: 10, reporting_multiplier: installed.channels[0]!.reporting_multiplier }], true, []);
    expect(state.drafts.get(1).multiplier).toBe(2);
    state.resetCalibrationRun();
    expect(state.voltageReferenceIds()).toEqual(["unsaved"]);
  });

  it("keeps CT drafts available when skip metadata cannot be loaded", async () => {
    const panel = await mount(makeHass({}));
    const state = panel as unknown as Record<string, any>;
    state.selectedDeviceId = "meter-1";
    state.topology = meterResponse().topology;
    state.api = {
      getActiveWork: vi.fn().mockResolvedValue({ session: null, transaction: null }),
      getMeterConfiguration: vi.fn().mockRejectedValue(new Error("offline")),
      startSession: vi.fn(),
    };
    state.setMeterConfiguration(meterResponse());
    panel.showInventory(meterResponse() as unknown as CtInventory);
    state.drafts.get(1).name = "Unsaved circuit name";
    state.meterConfiguration.configuration.channels[0].name = "Unsaved circuit name";
    state.canonicalConfigurationChanged = true;
    panel.requestUpdate(); await panel.updateComplete;
    panel.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="skip-circuit-changes"]')!.click();
    await state.startSession("full", state.skipCircuitChanges);
    await tick(); await panel.updateComplete;
    expect(state.step).toBe("calibration-plan");
    expect(state.api.startSession).not.toHaveBeenCalled();
    expect(state.error).toBeTruthy();
    expect(state.pendingAction).toBe("");
  });

  it("explains that voltage-reference configuration must match physical wiring", () => {
    const response = meterResponse();
    const root = document.createElement("div");
    render(meterSettingsStep(response.configuration.meter as MeterSettingsDraft, response.voltage_transformer_catalog, false,
      () => undefined, () => undefined, () => undefined, () => undefined, () => undefined, () => undefined, () => undefined), root);

    expect(root.textContent).toContain("Match this voltage-reference setup to the meter's physical wiring");
    expect(root.textContent).toContain("main-board reference applies to every board");
  });

  it("keeps circuit controls in each board row and voltage references read only", async () => {
    const configuration = meterResponse();
    const panel = document.createElement("circuitsetup-energy-meter-helper-panel") as CircuitSetupPanel;
    document.body.append(panel);
    (panel as unknown as { meterConfiguration: typeof configuration }).meterConfiguration = configuration;
    (panel as unknown as { showInventory: (value: CtInventory) => void }).showInventory(configuration as unknown as CtInventory);
    await panel.updateComplete;
    const row = panel.shadowRoot?.querySelector('[data-ct-row][aria-label="CT1"]');
    expect(row?.querySelector('[aria-label="CT1 active"]')).not.toBeNull();
    expect(row?.querySelector('[aria-label="CT1 role"]')).not.toBeNull();
    expect(row?.querySelector('[data-voltage-reference]')?.textContent).toContain("Main");
    expect(panel.shadowRoot?.querySelector('select[aria-label="CT1 voltage reference"]')).toBeNull();
    expect(panel.shadowRoot?.querySelector('[aria-label="CT1 circuit"]')).toBeNull();
    expect(text(panel)).toContain("top-left connector on each board");
    expect(text(panel)).toContain("continues counterclockwise");
    expect(text(panel)).toContain("cannot be changed in software");

    const role = row?.querySelector<HTMLSelectElement>('[aria-label="CT1 role"]');
    if (!role) throw new Error("CT1 role control missing");
    role.value = "solar";
    role.dispatchEvent(new Event("change"));
    await panel.updateComplete;
    expect((panel as unknown as { meterConfiguration: typeof configuration }).meterConfiguration.configuration.channels[0]?.role).toBe("solar");

    panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="CT1 active"]')?.click();
    await panel.updateComplete;
    expect((panel as unknown as { meterConfiguration: typeof configuration }).meterConfiguration.configuration.channels[0]).toMatchObject({ enabled: false, role: "unused" });
  });

  it("collapses CT technical details on initial inventory render", async () => {
    const response = meterResponse();
    response.channels[0] = { ...response.channels[0]!, selected_model_id: null, raw_gain_ct: 27518,
      selection_verified_against_config: false };
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    (panel as unknown as { configurationMode: string; legacyChoice: string }).configurationMode = "helper_managed";
    panel.showInventory(response as unknown as CtInventory);
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector<HTMLDetailsElement>("details.technical-details")?.open).toBe(false);
  });

  it("reloads role, model, and multiplier from the authoritative meter configuration", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const state = panel as unknown as {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
    };
    const response = meterResponse() as unknown as import("../src/types").MeterConfiguration;
    const preset = { model_id: "saved-model", label: "Saved model", rated_current_a: 120,
      secondary: "40 mA", default_gain_ct: 41788, requires_burden_jumper_cut: false, notes: "" };
    response.catalog.presets = [preset];
    response.ct_catalog.presets = [preset];
    response.configuration.channels = response.configuration.channels.map((channel) => channel.channel === 1
      ? { ...channel, role: "grid", model_id: "saved-model", reporting_multiplier: 2 } : channel);
    response.channels = response.channels.map((channel) => channel.channel === 1
      ? { ...channel, selected_model_id: null, reporting_multiplier: 1, selection_verified_against_config: false } : channel);

    state.setMeterConfiguration(response);
    panel.showInventory(response as unknown as CtInventory);
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector<HTMLSelectElement>('[aria-label="CT1 role"]')?.value).toBe("grid");
    expect(panel.shadowRoot?.querySelector<HTMLSelectElement>('[aria-label="CT1 model"]')?.value).toBe("saved-model");
    expect(panel.shadowRoot?.querySelector<HTMLSelectElement>('[aria-label="CT1 multiplier"]')?.value).toBe("2");
    expect(panel.shadowRoot?.querySelector('[aria-label="CT1"] .row-toggle')).toBeNull();
  });

  it("allows aggregate channels to overlap but rejects disabled circuits", () => {
    const configuration = meterResponse().configuration as MeterConfigurationRequest;
    const aggregate = { aggregate_id: "main-service", name: "Main service", role: "grid" as const, sources: [{ kind: "channel" as const, channel: 1 }, { kind: "channel" as const, channel: 2 }], measurement_method: "two_ct_sum" as const, energy_mode: "bidirectional" as const, outputs: { watts: true, amps: true, kwh: true }, origin: "advanced" as const };
    expect(circuitConfigurationIsValid({ ...configuration, aggregates: [aggregate] }, 6)).toBe(true);
    expect(circuitConfigurationIsValid({ ...configuration, aggregates: [aggregate, { ...aggregate, aggregate_id: "overlap", sources: [{ kind: "channel" as const, channel: 2 }, { kind: "channel" as const, channel: 3 }] }] }, 6)).toBe(true);
    expect(circuitConfigurationIsValid({ ...configuration, channels: [{ ...configuration.channels[0]!, enabled: false, role: "unused" }, ...configuration.channels.slice(1)], aggregates: [aggregate] }, 6)).toBe(false);
  });

  it("rejects a channel reference that does not own its physical ATM group", () => {
    const configuration = meterResponse().configuration as MeterConfigurationRequest;
    const references = [
      { ...configuration.meter.voltage_references[0]!, group_keys: ["main_1"] },
      { ...configuration.meter.voltage_references[0]!, reference_id: "secondary", label: "Secondary", group_keys: ["main_2"] },
    ];
    const channels = configuration.channels.map((channel) => ({ ...channel,
      voltage_reference_id: channel.channel >= 4 ? "secondary" : "main" }));
    expect(circuitConfigurationIsValid({ ...configuration, meter: { ...configuration.meter, voltage_references: references }, channels }, 6)).toBe(true);
    expect(circuitConfigurationIsValid({ ...configuration, meter: { ...configuration.meter, voltage_references: references }, channels: [{ ...channels[0]!, voltage_reference_id: "secondary" }, ...channels.slice(1)] }, 6)).toBe(false);
  });

  it("keeps existing aggregates reviewable but disables edits without managed totals", () => {
    const response = meterResponse();
    const configuration = response.configuration as MeterConfigurationRequest;
    configuration.aggregates = [{ aggregate_id: "main-service", name: "Main service", role: "grid", sources: [{ kind: "channel" as const, channel: 1 }, { kind: "channel" as const, channel: 2 }], measurement_method: "two_ct_sum", energy_mode: "bidirectional", outputs: { watts: true, amps: true, kwh: true }, origin: "advanced" as const }];
    const root = document.createElement("div");
    render(ctInventoryStep({ inventory: response as unknown as CtInventory, board: 0, drafts: new Map(), labelOnly: false, busy: false, configuration: configuration, managedTotals: false, managedTotalsReason: "unmanaged_total_present" }, { setBoard: () => undefined, update: () => undefined, back: () => undefined, review: () => undefined, updateConfiguration: () => undefined, disableChannel: () => undefined }), root);
    expect(root.textContent).toContain("Aggregate editing unavailable");
    expect(root.textContent).toContain("Upgrade the meter configuration before editing.");
    expect(root.textContent).not.toContain("unmanaged_total_present");
    expect(root.textContent).toContain("Main service");
    expect(root.querySelector<HTMLFieldSetElement>('[aria-label="Main service aggregate"]')?.disabled).toBe(true);
    expect(root.querySelector('[data-action="add-aggregate"]')).toBeNull();
  });

  it("shows server-issued suggested totals once with explicit off settings and stale diagnostics", () => {
    const response = meterResponse();
    const candidate: import("../src/types").AutomaticTotalCandidate = { candidate_id: "issued-solar", aggregate_id: "auto-solar",
      name: "Server solar", role: "solar", sources: [{ kind: "channel", channel: 3 }, { kind: "channel", channel: 4 }],
      measurement_method: "two_ct_sum", energy_mode: "generation", recommended_outputs: { watts: true, amps: false, kwh: true } };
    response.totals.automatic_candidates = [candidate];
    response.totals.automatic_totals = [{ candidate, enabled: false, outputs: candidate.recommended_outputs }];
    response.totals.stale_automatic_total_settings = [{ candidate_id: "retired", enabled: false, outputs: candidate.recommended_outputs }];
    const root = document.createElement("div");
    render(ctInventoryStep({ inventory: response, board: 0, drafts: new Map(), labelOnly: false, busy: false, configuration: response.configuration, managedTotals: true, managedTotalsReason: "", allowPreserveExistingGain: false, continueAllowed: true, totals: response.totals }, { setBoard: () => undefined, update: () => undefined, back: () => undefined, review: () => undefined, updateConfiguration: () => undefined, disableChannel: () => undefined }), root);
    expect(root.querySelector('table[aria-label="Automatic totals"]')).toBeNull();
    expect(root.querySelectorAll(".automatic-total-card")).toHaveLength(1);
    expect(root.querySelector<HTMLInputElement>('[aria-label="Create Server solar total"]')?.checked).toBe(false);
    expect(root.textContent).toContain("1 inactive automatic settings");
  });

  it("creates a custom aggregate with safe consumption defaults", () => {
    const response = meterResponse();
    let updated = response.configuration as MeterConfigurationRequest;
    const root = document.createElement("div");
    render(ctInventoryStep({ inventory: response as unknown as CtInventory, board: 0, drafts: new Map(), labelOnly: false, busy: false, configuration: updated }, { setBoard: () => undefined, update: () => undefined, back: () => undefined, review: () => undefined, updateConfiguration: (configuration) => { updated = configuration; } }), root);

    root.querySelector<HTMLButtonElement>('[data-action="add-aggregate"]')?.click();

    expect(updated.aggregates).toEqual([{
      aggregate_id: "aggregate-1",
      name: "Aggregate total 1",
      role: "branch",
      sources: [],
      measurement_method: "two_ct_sum",
      energy_mode: "consumption",
      outputs: { watts: true, amps: false, kwh: true }, origin: "advanced" as const,
    }]);
  });

  it("groups compact aggregate channels by board and follows live channel names", async () => {
    const response = meterResponse();
    const configuration = response.configuration as MeterConfigurationRequest;
    response.topology = { ...response.topology, addon_count: 1, board_count: 2, ct_count: 12, group_count: 4 };
    configuration.meter.voltage_references[0]!.group_keys.push("addon1_1", "addon1_2");
    configuration.channels = Array.from({ length: 12 }, (_, index) => ({
      ...configuration.channels[index % 6]!,
      channel: index + 1,
      name: index === 0 ? "Kitchen" : index === 6 ? "Garage" : `CT${index + 1}`,
    }));
    response.channels = Array.from({ length: 12 }, (_, index) => ({
      ...response.channels[index % 6]!,
      channel: index + 1,
      name: index === 0 ? "Kitchen" : index === 6 ? "Garage" : `CT${index + 1}`,
      address: { ...response.channels[index % 6]!.address, channel: index + 1, board_index: Math.floor(index / 6) },
    }));
    configuration.aggregates = [{ aggregate_id: "house-load", name: "House load", role: "branch", sources: [{ kind: "channel" as const, channel: 1 }, { kind: "channel" as const, channel: 7 }], measurement_method: "two_ct_sum", energy_mode: "consumption", outputs: { watts: true, amps: false, kwh: true }, origin: "advanced" as const }];
    const panel = document.createElement("circuitsetup-energy-meter-helper-panel") as CircuitSetupPanel;
    document.body.append(panel);
    (panel as unknown as { meterConfiguration: typeof response }).meterConfiguration = response;
    (panel as unknown as { showInventory: (value: CtInventory) => void }).showInventory(response as unknown as CtInventory);
    await panel.updateComplete;

    await openTotalsForTest(panel);
    const aggregate = panel.shadowRoot?.querySelector('[aria-label="House load aggregate"]');
    expect([...aggregate?.querySelectorAll(".aggregate-channel-group") ?? []].map((group) => group.querySelector("summary")?.textContent)).toEqual(["Main Board", "Add-on 1"]);
    expect(aggregate?.textContent).toContain("CT1 · Kitchen");
    expect(aggregate?.textContent).toContain("CT7 · Garage");
    expect(aggregate?.querySelector('[aria-label="house-load aggregate channels"]')).toBeNull();
    expect(aggregate?.textContent).toContain("ESPHome's total_daily_energy");
    expect(aggregate?.textContent).toContain("Two CT Sum uses exactly two CTs");

    await openCircuitsForTest(panel);
    const channelName = panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="CT1 name"]');
    if (!channelName) throw new Error("CT1 name control missing");
    channelName.value = "Updated Kitchen";
    channelName.dispatchEvent(new Event("input"));
    await panel.updateComplete;
    await openTotalsForTest(panel);
    expect(panel.shadowRoot?.querySelector('[aria-label="House load aggregate"]')?.textContent).toContain("CT1 · Updated Kitchen");
  });

  it("uses friendly labels for serialized circuit roles", () => {
    const response = meterResponse();
    const root = document.createElement("div");
    render(ctInventoryStep({ inventory: response as unknown as CtInventory, board: 0, drafts: new Map(), labelOnly: false, busy: false, configuration: response.configuration as MeterConfigurationRequest }, { setBoard: () => undefined, update: () => undefined, back: () => undefined, review: () => undefined }), root);

    const roleOptions = [...root.querySelectorAll<HTMLSelectElement>('select[aria-label="CT1 role"] option')].map((option) => option.textContent);
    expect(roleOptions).toContain("Mains");
    expect(roleOptions).toContain("Branch circuit");
    expect(root.querySelector('[aria-label="Preset channels"]')).toBeNull();
  });

  it("derives nominal voltage without overwriting settings or inventing role totals", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
    };
    const response = meterResponse("split_phase_120_240", 60, 10) as unknown as import("../src/types").MeterConfiguration;
    response.configuration.meter = { ...response.configuration.meter, friendly_name: "Garage meter",
      voltage_references: [{ ...response.configuration.meter.voltage_references[0]!, nominal_voltage_v: 240 }] };
    const manual = { aggregate_id: "manual-load", name: "Manual load", role: "branch" as const, sources: [{ kind: "channel" as const, channel: 3 }], measurement_method: "direct" as const, energy_mode: "consumption" as const, outputs: { watts: true, amps: false, kwh: true }, origin: "advanced" as const };
    response.configuration.channels = response.configuration.channels.map((channel) => channel.channel <= 2
      ? { ...channel, role: "grid" }
      : [4, 5].includes(channel.channel) ? { ...channel, role: "solar" } : channel);
    response.configuration.aggregates = [manual];

    state.journeyOrigin = "new_install";
    state.setMeterConfiguration(response);

    const configuration = (state.meterConfiguration as import("../src/types").MeterConfiguration).configuration;
    expect(configuration.meter).toMatchObject({ friendly_name: "Garage meter", line_frequency_hz: 60, update_interval_s: 10,
      voltage_references: [{ nominal_voltage_v: 120 }] });
    expect(configuration.aggregates).toContainEqual(manual);
    expect(configuration.aggregates).toEqual([manual]);
  });

  it("keeps an existing helper-managed meter read-only through ordinary navigation", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
      updateCircuitConfiguration(configuration: MeterConfigurationRequest, changed?: boolean): void;
    };
    const response = meterResponse("split_phase_120_240") as unknown as import("../src/types").MeterConfiguration;
    response.configuration.meter = { ...response.configuration.meter,
      voltage_references: [{ ...response.configuration.meter.voltage_references[0]!, nominal_voltage_v: 240 }] };
    response.configuration.channels = response.configuration.channels.map((channel) => channel.channel <= 2
      ? { ...channel, role: "grid" } : channel);
    const loaded = structuredClone(response.configuration);
    const normalized = { ...loaded, meter: { ...loaded.meter,
      voltage_references: loaded.meter.voltage_references.map((reference) => ({ ...reference, nominal_voltage_v: 120 })) } };

    state.journeyOrigin = "existing_meter";
    state.setMeterConfiguration(response);

    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).configuration).toEqual(normalized);
    expect(state.canonicalConfigurationChanged).toBe(true);

    state.updateCircuitConfiguration(normalized, false);
    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).configuration).toEqual(normalized);
    expect(state.canonicalConfigurationChanged).toBe(true);
  });

  it("reuses the canonical meter plan when advancing to CTs and preview", async () => {
    const operations: Array<{ operation: string; planId: unknown }> = [];
    let activePlan = "b".repeat(32);
    const preview = { transaction_id: "1".repeat(32), state: "previewed", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        operations.push({ operation, planId: message.plan_id });
        if (operation === "setup_status") return { state: "no_device", devices: [] } as T;
        if (operation === "get_ct_inventory") { activePlan = "c".repeat(32); return { ...meterResponse(), plan_id: activePlan } as T; }
        if (operation === "preview_total_graph") return { plan_id: message.plan_id, source_sha256: message.source_sha256,
          automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [],
          configuration_impact: meterResponse().configuration_impact,
          graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] } } as T;
        if (operation === "preview_meter_configuration") {
          if (message.plan_id !== activePlan) throw Object.assign(new Error("stale"), { code: "stale_confirmation" });
          return preview as T;
        }
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
      updateMeterSettings(draft: import("../src/types").MeterSettingsDraft): void;
      continueFromMeterSettings(): Promise<void>;
      continueFromCt(): Promise<void>;
    };
    state.selectedDeviceId = "meter-1";
    const configuration = meterResponse() as unknown as import("../src/types").MeterConfiguration;
    state.topology = configuration.topology;
    state.setMeterConfiguration(configuration);
    state.updateMeterSettings({ ...(state.meterSettingsDraft as import("../src/types").MeterSettingsDraft), friendly_name: "Kitchen meter" });
    await state.continueFromMeterSettings();
    await tick();
    await state.continueFromCt();
    expect(operations.some(({ operation }) => operation === "get_ct_inventory")).toBe(false);
    expect(operations.find(({ operation }) => operation === "preview_meter_configuration")?.planId).toBe("b".repeat(32));
    expect((state.transaction as { state: string }).state).toBe("previewed");
  });

  it("initializes confirmation by journey and blocks unconfirmed meter transitions", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
      continueFromMeterSettings(): Promise<void>;
      setMeterProfile(value: import("../src/types").ElectricalSystem): void;
      setMeterFrequency(value: import("../src/types").LineFrequencyHz): void;
      setMeterNominalVoltage(referenceId: string, value: number): void;
    };
    const configuration = meterResponse() as import("../src/types").MeterConfiguration;
    state.selectedDeviceId = "meter-1";
    state.step = "meter";

    state.journeyOrigin = "new_install";
    state.setMeterConfiguration(configuration);
    expect(state.meterProfileConfirmed).toBe(false);
    await state.continueFromMeterSettings();
    expect(state.step).toBe("meter");

    state.journeyOrigin = "existing_meter";
    state.existingConfigurationChoice = "manage_with_helper";
    state.setMeterConfiguration({ ...configuration, capabilities: { ...configuration.capabilities,
      semantic_source: "legacy_inferred", managed_automatic_totals: false, managed_advanced_totals: false } });
    expect(state.meterProfileConfirmed).toBe(false);
    await state.continueFromMeterSettings();
    expect(state.step).toBe("meter");

    state.setMeterConfiguration(configuration);
    expect(state.meterProfileConfirmed).toBe(true);
    for (const change of [
      () => state.setMeterProfile("single_phase_230"),
      () => { state.meterProfileConfirmed = true; state.setMeterFrequency(50); },
      () => { state.meterProfileConfirmed = true; state.setMeterNominalVoltage("main", 230); },
    ]) {
      state.meterProfileConfirmed = true;
      change();
      expect(state.meterProfileConfirmed).toBe(false);
    }
  });

  it("abandons a consumed review and preserves edits on a fresh plan", async () => {
    const operations: Array<{ operation: string; planId: unknown }> = [];
    let activePlan: string | null = "b".repeat(32);
    let pendingTransaction = false;
    let planGeneration = 0;
    let releaseAbandon: () => void = () => undefined;
    const abandonGate = new Promise<void>((resolve) => { releaseAbandon = resolve; });
    const preview = { transaction_id: "1".repeat(32), state: "previewed", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        operations.push({ operation, planId: message.plan_id });
        if (operation === "setup_status") return { state: "no_device", devices: [] } as T;
        if (operation === "preview_total_graph") return { plan_id: message.plan_id, source_sha256: message.source_sha256,
          automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [],
          configuration_impact: meterResponse().configuration_impact,
          graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] } } as T;
        if (operation === "preview_meter_configuration") {
          if (message.plan_id !== activePlan || pendingTransaction) throw Object.assign(new Error("stale"), { code: "stale_confirmation" });
          activePlan = null; pendingTransaction = true;
          return preview as T;
        }
        if (operation === "abandon_ct_config") {
          if (!pendingTransaction) throw Object.assign(new Error("stale"), { code: "stale_confirmation" });
          await abandonGate;
          pendingTransaction = false;
          return { ...preview, state: "failed", evidence: ["cancelled"] } as T;
        }
        if (operation === "get_meter_configuration") {
          planGeneration += 1;
          activePlan = (planGeneration === 1 ? "c" : "d").repeat(32);
          return { ...inventoryOnly(meterResponse()), plan_id: activePlan } as T;
        }
        if (operation === "get_total_details") return boundDetails(message) as T;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
      updateMeterSettings(draft: import("../src/types").MeterSettingsDraft): void;
      continueFromMeterSettings(): Promise<void>;
      continueFromCt(): Promise<void>;
      backFromBuild(): Promise<void>;
    };
    state.selectedDeviceId = "meter-1";
    state.configurationMode = "helper_managed";
    const configuration = meterResponse() as unknown as import("../src/types").MeterConfiguration;
    state.topology = configuration.topology;
    state.setMeterConfiguration(configuration);
    state.updateMeterSettings({ ...(state.meterSettingsDraft as import("../src/types").MeterSettingsDraft), friendly_name: "Preserved edit" });
    await state.continueFromMeterSettings();
    await tick();
    await state.continueFromCt();

    const returning = state.backFromBuild();
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .secondary")?.disabled).toBe(true);
    expect(panel.shadowRoot?.querySelector(".action-footer .secondary")?.textContent).toBe("Loading…");
    releaseAbandon();
    await returning;

    expect(pendingTransaction).toBe(false);
    expect(state.step).toBe("ct");
    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).plan_id).toBe("c".repeat(32));
    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).configuration.meter.friendly_name).toBe("Preserved edit");
    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).configuration.multi_reference_preparation_acknowledged).toBe(false);
    await tick();
    await state.continueFromCt();
    expect(operations.filter(({ operation }) => operation === "preview_meter_configuration").map(({ planId }) => planId)).toEqual(["b".repeat(32), "c".repeat(32)]);
  });

  it("abandons a chip-failure retry and keeps the fresh applied baseline", async () => {
    const calls: string[] = [];
    const saved = meterResponse(); saved.source_sha256 = "c".repeat(64); saved.configuration.meter.friendly_name = "Fresh external edit";
    const retry = { transaction_id: "1".repeat(32), state: "install_confirmation_required" as const,
      source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: true,
      evidence: ["meter_communication_failed"], progress: ["firmware_compiled", "ota_uploaded"],
      validation_detail: null, upload_progress: [], purpose: "install_configuration" as const,
      aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] }, get_meter_configuration: saved,
      abandon_ct_config: { ...retry, state: "failed", rollback_available: false, evidence: ["meter_communication_failed", "cancelled"] } });
    const call = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      calls.push(String(message.type).split("/").at(-1) ?? "");
      return call<T>(message);
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { backFromBuild(): Promise<void>; canonicalConfigurationChanged: boolean };
    const edited = meterResponse(); edited.configuration.meter.friendly_name = "Stale edit";
    state.selectedDeviceId = "meter-1";
    state.meterConfiguration = edited;
    state.transaction = retry;
    state.transactionPurpose = "install_configuration";
    state.step = "install-configuration";

    await state.backFromBuild();

    expect(calls).toContain("abandon_ct_config");
    expect(calls).not.toContain("rollback_ct_config");
    expect(calls).not.toContain("preview_meter_configuration");
    expect(state.transaction).toBeNull();
    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).source_sha256).toBe("c".repeat(64));
    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).configuration.meter.friendly_name).toBe("Fresh external edit");
    expect(state.canonicalConfigurationChanged).toBe(false);
    expect(state.step).toBe("ct");
  });

  it("recovers an old terminal persistence failure from the installed configuration", async () => {
    const calls: string[] = [];
    const installed = meterResponse(); installed.source_sha256 = "c".repeat(64);
    installed.configuration.meter.friendly_name = "Installed configuration";
    const failed = { transaction_id: "1".repeat(32), state: "failed" as const,
      source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false,
      evidence: ["persistence_failed"], progress: ["firmware_compiled", "ota_uploaded", "device_verified"],
      validation_detail: null, upload_progress: [{ stage: "uploading", percentage: 100 }],
      purpose: "install_configuration" as const, aggregate_entity_mismatch: false,
      full_meter_configuration_verified: false };
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] }, get_meter_configuration: installed });
    const call = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      calls.push(String(message.type).split("/").at(-1) ?? "");
      return call<T>(message);
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { backFromBuild(): Promise<void> };
    state.selectedDeviceId = "meter-1";
    state.meterConfiguration = meterResponse();
    state.transaction = failed;
    state.transactionPurpose = "install_configuration";
    state.step = "install-configuration";

    await state.backFromBuild();

    expect(calls).not.toContain("abandon_ct_config");
    expect(calls).not.toContain("rollback_ct_config");
    expect(state.transaction).toBeNull();
    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).source_sha256).toBe("c".repeat(64));
    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).configuration.meter.friendly_name).toBe("Installed configuration");
    expect(state.announcement).toContain("Installed configuration was reloaded");
    expect(state.step).toBe("ct");
  });

  it.each(["upload_failed", "topology_mismatch", "identity_mismatch"])("reloads the live configuration after terminal %s", async (code) => {
    const calls: string[] = [];
    const fresh = meterResponse(); fresh.source_sha256 = "c".repeat(64);
    const failed = { transaction_id: "1".repeat(32), state: "failed" as const,
      source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false,
      evidence: [code], progress: ["firmware_compiled", "ota_attempted", ...(code === "topology_mismatch" ? ["ota_uploaded"] : [])],
      validation_detail: null, upload_progress: [], purpose: "install_configuration" as const,
      aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const hass = makeHass({ setup_status: { state: "no_device", devices: [] }, get_meter_configuration: fresh });
    const call = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      calls.push(String(message.type).split("/").at(-1) ?? "");
      return call<T>(message);
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { backFromBuild(): Promise<void> };
    state.selectedDeviceId = "meter-1";
    state.configurationMode = "helper_managed";
    state.meterConfiguration = meterResponse();
    state.transaction = failed;
    state.transactionPurpose = "install_configuration";
    state.step = "install-configuration";

    await state.backFromBuild();

    expect(calls).not.toContain("abandon_ct_config");
    expect(calls).toContain("get_meter_configuration");
    expect(state.transaction).toBeNull();
    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).source_sha256).toBe("c".repeat(64));
    expect(state.step).toBe("ct");
  });

  it("keeps an unresolved write recovery on the install screen", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const state = panel as unknown as Record<string, unknown> & { backFromBuild(): Promise<void> };
    const unresolved = { transaction_id: "1".repeat(32), state: "failed" as const,
      source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false,
      evidence: ["write_recovery_required"], progress: ["ota_attempted"], validation_detail: null,
      upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false,
      full_meter_configuration_verified: false };
    state.selectedDeviceId = "meter-1";
    state.configurationMode = "helper_managed";
    state.meterConfiguration = meterResponse();
    state.transaction = unresolved;
    state.transactionPurpose = "install_configuration";
    state.step = "install-configuration";

    await state.backFromBuild();

    expect(state.transaction).toBe(unresolved);
    expect(state.step).toBe("install-configuration");
  });

  it("returns to review after an unchanged Helper save fails", async () => {
    const fresh = meterResponse();
    const failed = { transaction_id: "1".repeat(32), state: "failed" as const,
      source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false,
      evidence: ["persistence_failed"], progress: [], validation_detail: null, upload_progress: [],
      purpose: "install_configuration" as const, aggregate_entity_mismatch: false,
      full_meter_configuration_verified: false };
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] }, get_meter_configuration: fresh }));
    const state = panel as unknown as Record<string, unknown> & { backFromBuild(): Promise<void> };
    state.selectedDeviceId = "meter-1";
    state.meterConfiguration = fresh;
    state.transaction = failed;
    state.transactionPurpose = "install_configuration";
    state.step = "install-configuration";

    await state.backFromBuild();

    expect(state.transaction).toBeNull();
    expect(state.step).toBe("ct");
    expect(state.announcement).toContain("Configuration was reloaded");
  });

  it("keeps a failed review cancellation visible and does not discard edits", async () => {
    const preview = { transaction_id: "1".repeat(32), state: "previewed", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "no_device", devices: [] } as T;
        if (operation === "abandon_ct_config") throw Object.assign(new Error("busy"), { code: "stale_confirmation" });
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { backFromBuild(): Promise<void> };
    state.selectedDeviceId = "meter-1";
    state.configurationMode = "helper_managed";
    state.meterConfiguration = meterResponse();
    state.transaction = preview;
    state.transactionPurpose = "install_configuration";
    state.step = "install-configuration";

    await state.backFromBuild();
    await panel.updateComplete;

    expect(state.step).toBe("install-configuration");
    expect(state.transaction).toBe(preview);
    expect(state.error).toBe("The review could not be cancelled. Retry Back before editing the configuration.");
    expect(panel.shadowRoot?.querySelector("[role=alert]")?.textContent).toContain("The review could not be cancelled");
  });

  it("preserves active meter state when existing inspection fails", async () => {
    const panel = await mount(makeHass({
      setup_status: { state: "no_device", devices: [] },
      inspect_existing_meter: Object.assign(new Error("busy"), { code: "device_busy" }),
    }));
    const state = panel as unknown as Record<string, unknown> & {
      inspectExistingMeter(deviceId: string): Promise<void>;
    };
    const activeSession = { session_id: "session", device_id: "meter-1", state: "ready", calibration_plan: "full",
      preflight: { zeroed_roles: [] } };
    state.selectedDeviceId = "meter-1";
    state.session = activeSession;
    state.configurationMode = "runtime_only";
    state.calibrationPlan = "full";
    state.step = "offset";

    await state.inspectExistingMeter("meter-2");

    expect(state.selectedDeviceId).toBe("meter-1");
    expect(state.session).toBe(activeSession);
    expect(state.step).toBe("offset");
    expect(state.error).toBe("This ESPHome meter could not be safely inspected.");
  });

  it("preserves active meter state when adopting another meter fails", async () => {
    const panel = await mount(makeHass({
      setup_status: { state: "no_device", devices: [] },
      adopt_device: Object.assign(new Error("busy"), { code: "device_busy" }),
    }));
    const state = panel as unknown as Record<string, unknown> & {
      adopt(deviceId: string): Promise<void>;
    };
    const activeSession = { session_id: "session", device_id: "meter-1", state: "ready", calibration_plan: "full",
      preflight: { zeroed_roles: [] } };
    state.selectedDeviceId = "meter-1";
    state.session = activeSession;
    state.configurationMode = "runtime_only";
    state.calibrationPlan = "full";
    state.step = "offset";

    await state.adopt("meter-2");

    expect(state.selectedDeviceId).toBe("meter-1");
    expect(state.session).toBe(activeSession);
    expect(state.step).toBe("offset");
    expect(state.error).toBe("Finish or cancel current work before importing another meter.");
  });

  it("cancels a reviewed calibration-preparation transaction without losing the setup route", async () => {
    const preview = { purpose: "install_configuration", transaction_id: "1".repeat(32), state: "previewed", source_sha256: "a".repeat(64),
      changes: [{ key: "package.main.calibration", old_value: "disabled", new_value: "enabled" }],
      redacted_diff: "+ calibration controls", rollback_available: false, evidence: [], progress: [], validation_detail: null,
      upload_progress: [], aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as import("../src/types").TransactionStatus;
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] },
      abandon_ct_config: { ...preview, state: "failed" } }));
    const state = panel as unknown as Record<string, unknown> & { backFromBuild(): Promise<void> };
    state.selectedDeviceId = "meter-1";
    state.configurationMode = "helper_managed";
    state.transaction = preview;
    state.transactionPurpose = "install_configuration";
    state.step = "install-configuration";

    await state.backFromBuild();

    expect(state.step).toBe("setup");
    expect(state.transaction).toBeNull();
    expect(state.session).toBeNull();
    expect(state.announcement).toContain("Calibration preparation review cancelled");
  });

  it("rejects preserved review drafts when the source changes before reload", async () => {
    const previews: Array<{ planId: unknown; sourceSha256: unknown; configuration: unknown }> = [];
    let activePlan: string | null = "b".repeat(32);
    let pendingTransaction = false;
    const preview = { transaction_id: "1".repeat(32), state: "previewed", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "no_device", devices: [] } as T;
        if (operation === "preview_total_graph") return { plan_id: message.plan_id, source_sha256: message.source_sha256,
          automatic_candidates: [], automatic_totals: [], stale_automatic_total_settings: [],
          configuration_impact: meterResponse().configuration_impact,
          graph: { native_visibility: [], ordered_nodes: [], leaf_channels: {}, independent_overlap_warnings: [] } } as T;
        if (operation === "preview_meter_configuration") {
          previews.push({ planId: message.plan_id, sourceSha256: message.source_sha256, configuration: message.configuration });
          if (message.plan_id !== activePlan || pendingTransaction) throw Object.assign(new Error("stale"), { code: "stale_confirmation" });
          activePlan = null;
          pendingTransaction = true;
          return preview as T;
        }
        if (operation === "abandon_ct_config") {
          pendingTransaction = false;
          return { ...preview, state: "failed", evidence: ["cancelled"] } as T;
        }
        if (operation === "get_meter_configuration") {
          activePlan = "c".repeat(32);
          const fresh = meterResponse() as unknown as import("../src/types").MeterConfiguration;
          return { ...inventoryOnly(fresh as ReturnType<typeof meterResponse>), plan_id: activePlan, source_sha256: "f".repeat(64),
            configuration: { ...fresh.configuration,
              meter: { ...fresh.configuration.meter, friendly_name: "External meter" },
              channels: fresh.configuration.channels.map((channel) => channel.channel <= 2 ? { ...channel, role: "grid" } : channel) } } as T;
        }
        if (operation === "get_total_details") return boundDetails(message) as T;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
      updateMeterSettings(draft: import("../src/types").MeterSettingsDraft): void;
      updateDraft(channel: number, patch: Partial<CtDraft>): void;
      updateCircuitConfiguration(configuration: import("../src/types").MeterConfigurationRequest): void;
      setPackageOptions(options: import("../src/types").BoardPackageOptions): void;
      continueFromMeterSettings(): Promise<void>;
      continueFromCt(): Promise<void>;
      backFromBuild(): Promise<void>;
    };
    state.selectedDeviceId = "meter-1";
    state.configurationMode = "helper_managed";
    const configuration = meterResponse() as unknown as import("../src/types").MeterConfiguration;
    state.topology = configuration.topology;
    state.setMeterConfiguration(configuration);
    state.updateMeterSettings({ ...(state.meterSettingsDraft as import("../src/types").MeterSettingsDraft), friendly_name: "Stale draft" });
    await state.continueFromMeterSettings();
    state.updateDraft(1, { name: "Stale channel" });
    const stale = (state.meterConfiguration as import("../src/types").MeterConfiguration).configuration;
    state.updateCircuitConfiguration({ ...stale, aggregates: [{ aggregate_id: "stale-total", name: "Stale total", role: "grid",
      sources: [{ kind: "channel" as const, channel: 1 }], measurement_method: "direct", energy_mode: "bidirectional", outputs: { watts: true, amps: true, kwh: true }, origin: "advanced" as const }] });
    state.setPackageOptions({ power_quality: [false], status_fields: [true] });
    await tick();
    await state.continueFromCt();

    await state.backFromBuild();

    const fresh = state.meterConfiguration as import("../src/types").MeterConfiguration;
    expect(fresh.source_sha256).toBe("f".repeat(64));
    expect(fresh.configuration.meter.friendly_name).toBe("External meter");
    expect(fresh.configuration.channels[0]?.name).toBe("CT1");
    expect(fresh.configuration.aggregates).toEqual([]);
    expect(fresh.configuration.power_quality).toEqual([true]);
    expect(fresh.configuration.status_fields).toEqual([false]);
    expect((state.drafts as Map<number, CtDraft>).get(1)?.name).toBe("CT1");
    expect(state.error).toContain("source changed");
    expect(panel.shadowRoot?.querySelector("[role=alert]")?.textContent).toContain("drafts were not restored");
    state.updateMeterSettings({ ...(state.meterSettingsDraft as import("../src/types").MeterSettingsDraft), friendly_name: "Reviewed external meter" });
    await state.continueFromMeterSettings();
    await tick();
    await state.continueFromCt();

    expect(previews).toHaveLength(2);
    expect(previews[1]).toMatchObject({ planId: "c".repeat(32), sourceSha256: "f".repeat(64),
      configuration: { meter: { friendly_name: "Reviewed external meter" }, aggregates: [],
        power_quality: [true], status_fields: [false] } });
    expect(JSON.stringify(previews[1]?.configuration)).not.toContain("Stale draft");
    expect(JSON.stringify(previews[1]?.configuration)).not.toContain("Stale channel");
    expect(JSON.stringify(previews[1]?.configuration)).not.toContain("Stale total");
  });

  it("moves channel references with physical groups and resets operation acknowledgement", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const response = meterResponse() as unknown as import("../src/types").MeterConfiguration;
    response.configuration.multi_reference_preparation_acknowledged = true;
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
      updateMeterSettings(draft: import("../src/types").MeterSettingsDraft): void;
    };
    state.setMeterConfiguration(response);
    expect(state.multiReferencePreparationAcknowledged).toBe(false);
    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).configuration.multi_reference_preparation_acknowledged).toBe(false);
    state.multiReferencePreparationAcknowledged = true;
    const draft = state.meterSettingsDraft as import("../src/types").MeterSettingsDraft;
    state.updateMeterSettings({ ...draft, voltage_layout: "multi_reference", voltage_references: [
      { ...draft.voltage_references[0]!, group_keys: ["main_1"] },
      { ...draft.voltage_references[0]!, reference_id: "secondary", label: "Secondary", group_keys: ["main_2"] },
    ] });
    const configuration = (state.meterConfiguration as import("../src/types").MeterConfiguration).configuration;
    expect(configuration.channels.map((channel) => channel.voltage_reference_id)).toEqual(["main", "main", "main", "secondary", "secondary", "secondary"]);
    expect(configuration.multi_reference_preparation_acknowledged).toBe(false);
    expect(state.multiReferencePreparationAcknowledged).toBe(false);
  });

  it("loads existing meter settings instead of installer intent", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
    };
    state.setMeterConfiguration(meterResponse("split_phase_120_240", 60, 30) as unknown as import("../src/types").MeterConfiguration);
    expect(state.meterSettingsDraft).toMatchObject({ electrical_system: "split_phase_120_240", line_frequency_hz: 60,
      update_interval_s: 30, voltage_references: [{ nominal_voltage_v: 120 }] });
    expect((state.meterConfiguration as import("../src/types").MeterConfiguration).configuration.meter).toMatchObject({
      electrical_system: "split_phase_120_240", line_frequency_hz: 60, update_interval_s: 30,
    });
    expect(state.canonicalConfigurationChanged).toBe(false);
  });

  it("does not seed a newly installed meter from installer intent", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
    };
    state.selectedDeviceId = "meter-1";
    state.newInstallDeviceId = "meter-1";
    state.setMeterConfiguration(meterResponse() as unknown as import("../src/types").MeterConfiguration);
    expect(state.meterSettingsDraft).toMatchObject({ electrical_system: "split_phase_120_240", line_frequency_hz: 60,
      voltage_references: [{ nominal_voltage_v: 120 }] });
    expect(state.canonicalConfigurationChanged).toBe(false);
  });

  it("keeps a verified install on the selected meter until Continue opens calibration plan", async () => {
    const preview = { transaction_id: "1".repeat(32), state: "install_confirmation_required", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const operations: string[] = [];
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        operations.push(operation);
        if (operation === "setup_status") return { state: "no_device", devices: [] } as T;
        if (operation === "install_ct_config") return { ...preview, state: "verified", full_meter_configuration_verified: true } as T;
        if (operation === "get_meter_configuration") return inventoryOnly(meterResponse()) as T;
        if (operation === "get_total_details") return boundDetails(message) as T;
        if (operation === "get_active_work") return { session: null, transaction: null, verified_calibration: null } as T;
        if (operation === "start_session") return { session_id: "session", device_id: "meter-1", state: "safety_required", safety_acknowledged: false, preflight: { issues: [], zeroed_roles: [] } } as T;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(configuration: import("../src/types").MeterConfiguration): void;
      transactionAction(action: "install"): Promise<void>;
    };
    state.selectedDeviceId = "meter-1";
    const configuration = meterResponse() as unknown as import("../src/types").MeterConfiguration;
    state.topology = configuration.topology;
    state.setMeterConfiguration(configuration);
    state.transaction = preview;
    (panel as unknown as { configurationMode: string }).configurationMode = "helper_managed";
    panel.showState("install-configuration");
    await state.transactionAction("install");
    await panel.updateComplete;
    expect(state.selectedDeviceId).toBe("meter-1");
    expect(state.verifiedMeterConfiguration).not.toBeNull();
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Install Configuration");
    await openCircuitsForTest(panel);
    const continueButton = panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="continue"]');
    expect(continueButton?.disabled).toBe(false);
    expect(state.pendingAction).toBe("");
    expect(state.sessionStarting).toBe(false);
    continueButton?.click();
    await tick(); await tick(); await panel.updateComplete;
    expect(operations).not.toContain("start_session");
    expect(state.selectedDeviceId).toBe("meter-1");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Calibration — optional");
  });

  it("shows Compile as busy while the firmware build is pending", async () => {
    let finishCompile!: (value: unknown) => void;
    const pendingCompile = new Promise((resolve) => { finishCompile = resolve; });
    const validated = { transaction_id: "1".repeat(32), state: "validated", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: true, evidence: ["write_verified"], progress: ["config_validated"], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "no_device", devices: [] } as T;
        if (operation === "compile_ct_config") return pendingCompile as Promise<T>;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown>;
    state.selectedDeviceId = "meter-1";
    state.transaction = validated;
    (panel as unknown as { configurationMode: string }).configurationMode = "helper_managed";
    panel.showState("install-configuration");
    await panel.updateComplete;

    const compile = [...panel.shadowRoot!.querySelectorAll("button")].find((button) => button.textContent === "Build firmware");
    compile?.click();
    await tick(); await panel.updateComplete;

    const compiling = [...panel.shadowRoot!.querySelectorAll("button")].find((button) => button.textContent === "Compiling…");
    expect(compiling?.disabled).toBe(true);
    state.transaction = { ...validated, upload_progress: [{ stage: "transfer", percentage: 65 }] };
    panel.requestUpdate(); await panel.updateComplete;
    const progress = panel.shadowRoot!.querySelector<HTMLProgressElement>("progress");
    expect(progress?.value).toBe(65);
    expect(progress?.getAttribute("aria-label")).toBe("Compile progress: 65%");
    finishCompile({ ...validated, state: "install_confirmation_required", progress: ["config_validated", "firmware_compiled"] });
    await tick(); await panel.updateComplete;
  });

  it("loads the firmware catalog once when the panel connects", async () => {
    const fetcher = vi.fn(() => Promise.resolve(firmwareResponse()));
    vi.stubGlobal("fetch", fetcher);

    await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));

    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("aborts an in-flight firmware catalog request when disconnected", async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal("fetch", vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      signal = init?.signal ?? undefined;
      signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    })));
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));

    panel.remove();
    await tick();

    expect(signal?.aborted).toBe(true);
  });

  it("disables firmware selection while the catalog is loading", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));

    expect(panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-action=firmware-version]")?.disabled).toBe(true);
    expect(panel.shadowRoot?.querySelector("esp-web-install-button")).toBeNull();
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=rescan]")?.disabled).toBe(false);
  });

  it("keeps the firmware selector labelled and disabled when no firmware is available", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(firmwareResponse([]))));
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    await tick();
    await panel.updateComplete;

    const selector = panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-action=firmware-version]");
    expect(selector?.labels?.[0]?.textContent).toContain("ESPHome firmware version");
    expect(selector?.disabled).toBe(true);
    expect(text(panel)).toContain("No firmware version is available for this hardware.");
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=rescan]")?.disabled).toBe(false);
  });

  it("shows a catalog retry without disabling discovery rescan", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    await tick();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=firmware-retry]")?.disabled).toBe(false);
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=rescan]")?.disabled).toBe(false);
    expect(panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-action=firmware-version]")?.disabled).toBe(true);
  });

  it("retries a failed catalog request and renders its versions", async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(firmwareResponse());
    vi.stubGlobal("fetch", fetcher);
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    await tick();

    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=firmware-retry]")?.click();
    await tick();
    await panel.updateComplete;

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-action=firmware-version]")?.value).toBe("2026.8.0");
    expect(panel.shadowRoot?.querySelector("[data-action=firmware-retry]")).toBeNull();
  });

  it("selects the newest firmware version initially", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    await tick();

    const selector = panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-action=firmware-version]");
    expect(selector?.value).toBe("2026.8.0");
    expect(selector?.labels?.[0]?.textContent).toContain("ESPHome firmware version");
    expect(selector?.options[0]?.textContent).toBe("2026.8.0 (newest)");
  });

  it("recomputes firmware versions when add-on hardware changes", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    await tick();
    panel.shadowRoot?.querySelector<HTMLInputElement>('[name="addon-count"][value="1"]')?.click();
    await panel.updateComplete;

    expect([...panel.shadowRoot?.querySelectorAll<HTMLOptionElement>("[data-action=firmware-version] option") ?? []]
      .map((option) => option.value)).toEqual(["2026.8.0", "2026.6.0"]);
  });

  it("keeps a selected firmware version when the new hardware still supports it", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    await tick();
    panel.shadowRoot?.querySelector<HTMLInputElement>('[name="addon-count"][value="1"]')?.click();
    await panel.updateComplete;
    const version = panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-action=firmware-version]");
    if (version) { version.value = "2026.6.0"; version.dispatchEvent(new Event("change")); }
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLInputElement>('[name="connection-type"][value="ethernet_lilygo"]')?.click();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-action=firmware-version]")?.value).toBe("2026.6.0");
  });

  it("falls back to the newest available version and announces an unavailable selection", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    await tick();
    panel.shadowRoot?.querySelector<HTMLInputElement>('[name="addon-count"][value="1"]')?.click();
    await panel.updateComplete;
    const version = panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-action=firmware-version]");
    if (version) { version.value = "2026.6.0"; version.dispatchEvent(new Event("change")); }
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLInputElement>('[name="connection-type"][value="ethernet_waveshare"]')?.click();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-action=firmware-version]")?.value).toBe("2026.9.0");
    expect(panel.shadowRoot?.querySelector(".sr-status")?.textContent).toContain("2026.9.0");
  });

  it("ignores a stale catalog completion from an earlier panel connection", async () => {
    let resolveFirst: ((response: Response) => void) | undefined;
    let resolveSecond: ((response: Response) => void) | undefined;
    const fetcher = vi.fn(() => new Promise<Response>((resolve) => {
      if (fetcher.mock.calls.length === 1) resolveFirst = resolve;
      else resolveSecond = resolve;
    }));
    vi.stubGlobal("fetch", fetcher);
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    panel.remove();
    document.body.append(panel);
    await tick();
    resolveSecond?.(firmwareResponse([{ productId: "6chan_energy_meter_main_board", name: "Current", versions: [{ version: "2026.9.0" }] }]));
    await tick();
    resolveFirst?.(firmwareResponse([{ productId: "6chan_energy_meter_main_board", name: "Stale", versions: [{ version: "2026.1.0" }] }]));
    await tick();
    await panel.updateComplete;

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-action=firmware-version]")?.value).toBe("2026.9.0");
  });

  it("shows existing meters with conditional navigation and setup controls", async () => {
    const panel = await mount(
      makeHass({ setup_status: { state: "device_discovered", devices: [device] } }),
    );

    expect(text(panel)).toContain("CircuitSetup Energy Meter Helper");
    const steps = Array.from(panel.shadowRoot?.querySelectorAll("nav ol li") ?? []).map((item) => item.textContent?.trim());
    expect(steps).not.toHaveLength(10);
    expect(steps).toEqual(["1Choose meter", "2Configure meter"]);
    expect(steps.join(" ")).not.toContain("Discover");
    expect(steps.join(" ")).not.toContain("Topology");
    expect(panel.shadowRoot?.querySelector(".mobile-progress")?.textContent).not.toContain("of 10");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
    expect(text(panel)).toContain("Existing meters");
    expect(text(panel)).toContain("Basement meter");
    expect(text(panel)).toContain("Import available");
    expect(text(panel)).toContain("Import configuration");
    expect(text(panel)).toContain("Set up a new meter");
    expect(panel.shadowRoot?.querySelectorAll('[name="addon-count"]')).toHaveLength(7);
    expect(panel.shadowRoot?.querySelectorAll('[name="connection-type"]')).toHaveLength(3);
    expect(panel.shadowRoot?.querySelector('[name="electrical-system"]')).toBeNull();
    expect(panel.shadowRoot?.querySelector('[name="line-frequency"]')).toBeNull();
    expect(text(panel)).toContain("Add-on address jumper settings");
    expect(text(panel)).toContain("Install firmware");
    expect(text(panel)).toContain("Install and run ESPHome Device Builder in Home Assistant");
    expect(panel.shadowRoot?.querySelector<HTMLAnchorElement>('a[href="https://esphome.io/install/"]')?.textContent).toContain("See how to install it in Home Assistant");
    expect(Array.from(panel.shadowRoot?.querySelectorAll(".firmware-steps li") ?? [], (item) => item.textContent?.trim())).toEqual([
      "Connect the ESP32 to your computer with a USB cable.",
      "Click Install firmware, select the ESP32's CP2102 USB to UART, then click Connect.",
      "Select Install CircuitSetup 6 Channel Energy Meter in ESP Web Tools.",
      "Before clicking Install, hold the ESP32's right IO0 (or BOOT) button.",
    ]);
    expect(Array.from(panel.shadowRoot?.querySelectorAll(".next-steps li") ?? [], (item) => item.textContent?.trim())).toEqual([
      "After firmware installs, click Next in ESP Web Tools.",
      "In ESP Web Tools, enter your Wi-Fi credentials.",
      "Select Add to Home Assistant in ESP Web Tools, then finish adding the ESPHome integration in Home Assistant.",
      "Return to the Helper to discover the meter and import its configuration into ESPHome Device Builder. Use Rescan if it has not appeared.",
    ]);
    expect(text(panel)).toContain("Rescan for device");
    expect(text(panel)).toContain("USB data cable");
    expect(panel.shadowRoot?.querySelector("esp-web-install-button")).not.toBeNull();
    expect(panel.shadowRoot?.querySelector("button.installer")).toBeNull();
    expect([...panel.shadowRoot?.querySelectorAll("dt") ?? []].some((term) => term.textContent === "IO0")).toBe(false);
    expect([...panel.shadowRoot?.querySelectorAll("input") ?? []].some((input) =>
      [input.getAttribute("name"), input.getAttribute("aria-label"), input.getAttribute("autocomplete"), input.getAttribute("data-testid")]
        .some((value) => /ssid|network password|wifi password|passphrase/i.test(value ?? "")))).toBe(false);
    expect(panel.shadowRoot?.querySelector("details.new-meter")?.hasAttribute("open")).toBe(false);
    const setupOrder = [
      panel.shadowRoot?.querySelector('[name="addon-count"]')?.closest("fieldset"),
      panel.shadowRoot?.querySelector('[name="connection-type"]')?.closest("fieldset"),
      panel.shadowRoot?.querySelector('[aria-labelledby="jumper-heading"]'),
      panel.shadowRoot?.querySelector('[data-action="firmware-version"]'),
      panel.shadowRoot?.querySelector("esp-web-install-button"),
      panel.shadowRoot?.querySelector(".next-steps"),
      panel.shadowRoot?.querySelector('[data-action="rescan"]'),
    ];
    const completeOrder = setupOrder.filter((element): element is Element => Boolean(element));
    expect(completeOrder).toHaveLength(setupOrder.length);
    expect(completeOrder.slice(1).every((element, index) => Boolean(
      completeOrder[index]!.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ))).toBe(true);
    panel.shadowRoot?.querySelector<HTMLInputElement>('[name="addon-count"][value="6"]')?.click();
    await panel.updateComplete;
    expect(text(panel)).toContain("Add-on 6");
    expect(text(panel)).toContain("(15, 26)");
  });

  it.each([false, true])("uses the requested unsuccessful-search message (request fails: %s)", async (failed) => {
    const hass = makeHass({
      setup_status: { state: "no_device", devices: [] },
      list_existing_meters: [],
    });
    const call = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      if (failed && String(message.type).endsWith("/list_existing_meters")) throw new Error("Search failed");
      return call<T>(message);
    };
    const panel = await mount(hass);

    panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="find-existing"]')?.click();
    await tick(); await panel.updateComplete;

    expect(text(panel)).toContain("Could not find any more CircuitSetup energy meters");
  });

  it("does not persist installer intent when rescanning a bound meter", async () => {
    const configured = { ...device, importable: false, configuration: "meter.yaml" };
    const calls: string[] = [];
    const hass = makeHass({
      setup_status: { state: "device_discovered", devices: [configured], bound_device_id: device.entry_id },
      rescan: { state: "device_discovered", devices: [configured], bound_device_id: device.entry_id },
    });
    const call = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      calls.push(String(message.type));
      return call<T>(message);
    };
    const panel = await mount(hass);
    const state = panel as unknown as { topology: MeterTopology; rescan: () => Promise<void>; error: string };
    state.topology = meterResponse().topology;
    await state.rescan();

    expect(calls.some((type) => type.endsWith("/set_installer_intent"))).toBe(false);
    expect(calls.some((type) => type.endsWith("/rescan"))).toBe(true);
    expect(state.error).toBe("");
  });

  it("keeps electrical profile values out of new-meter setup and installer intent", async () => {
    const messages: Record<string, unknown>[] = [];
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        messages.push(message);
        const operation = String(message.type).split("/").at(-1);
        return (operation === "rescan"
          ? { state: "no_device", devices: [] }
          : { state: "installer_guide", devices: [] }) as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);

    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=rescan]")?.click();
    await tick();
    const initial = messages.find((message) => String(message.type).endsWith("set_installer_intent"));
    expect(initial).not.toHaveProperty("electrical_system");
    expect(initial).not.toHaveProperty("line_frequency_hz");

    expect(panel.shadowRoot?.querySelector('[name="electrical-system"]')).toBeNull();
    expect(panel.shadowRoot?.querySelector('[name="line-frequency"]')).toBeNull();
    expect(text(panel)).toContain("Add-on address jumper settings");
  });

  it("shows new-meter setup without a passive no-device error", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));

    expect(panel.shadowRoot?.querySelector(".setup-step")?.textContent).toContain("Set up a new meter");
    expect(text(panel)).not.toContain("No compatible device found");
  });

  it("classifies existing meter cards from source availability", async () => {
    const managed = { ...device, entry_id: "managed", title: "Managed", configuration: "managed.yaml", importable: false };
    const importable = { ...device, entry_id: "importable", title: "Importable", configuration: null, importable: true };
    const calibrationOnly = { ...device, entry_id: "runtime", title: "Runtime", configuration: null, importable: false };
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [managed, importable, calibrationOnly] } }));
    const rows = [...panel.shadowRoot?.querySelectorAll(".meter-row") ?? []];

    expect(rows[0]?.textContent).toContain("Managed in ESPHome Device Builder");
    expect(rows[0]?.querySelector("button")?.textContent).toContain("Open setup");
    expect(rows[1]?.textContent).toContain("Import available");
    expect(rows[1]?.querySelector("button")?.textContent).toContain("Import configuration");
    expect(rows[2]?.textContent).toContain("Calibration only — no editable source.");
    expect(rows[2]?.textContent).toContain("ESPHome source editing is unavailable");
    expect(rows[2]?.textContent).toContain("meter flash");
    expect(rows[2]?.querySelector("button")?.textContent).toContain("Open calibration");
    expect(text(panel).indexOf("Existing meters")).toBeLessThan(text(panel).indexOf("Set up a new meter"));
  });

  it("reviews legacy configuration without mutation before either explicit branch", async () => {
    const legacy = structuredClone(legacyEditableScenario.meterConfiguration!);
    legacy.configuration.channels[0]!.role = "grid";
    legacy.configuration.channels[1]!.role = "grid";
    const operations: string[] = [];
    const hass = makeHass({
      setup_status: { ...legacyEditableScenario.setup, configuration_authoritative: false },
      get_meter_configuration: legacy,
    });
    const callWS = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      operations.push(String(message.type).split("/").at(-1) ?? "");
      return callWS<T>(message);
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & {
      calibrationDraftChanges(): unknown[];
    };
    panel.showTopology(legacy.topology); await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=continue]")?.click();
    await tick(); await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Review Existing Setup");
    expect(state.inventory).not.toBeNull();
    expect((state.meterConfiguration as typeof legacy).configuration).toEqual(legacy.configuration);
    expect(state.verifiedMeterConfiguration).toBeNull();
    expect(state.canonicalConfigurationChanged).toBe(false);
    expect(state.transaction).toBeNull();
    const beforeChoice = [...operations];

    [...panel.shadowRoot?.querySelectorAll<HTMLButtonElement>("button") ?? []]
      .find((button) => button.textContent?.trim() === "Back")?.click();
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
    expect((state.meterConfiguration as typeof legacy).configuration).toEqual(legacy.configuration);
    expect(state.transaction).toBeNull();
    expect(operations).toEqual(beforeChoice);

    panel.showState("legacy-review"); await panel.updateComplete;

    [...panel.shadowRoot?.querySelectorAll<HTMLButtonElement>("button") ?? []]
      .find((button) => button.textContent?.trim() === "Review and manage with helper")?.click();
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Meter Settings");
    expect(operations).toEqual(beforeChoice);

    state.existingConfigurationChoice = null;
    panel.showState("legacy-review"); await panel.updateComplete;
    [...panel.shadowRoot?.querySelectorAll<HTMLButtonElement>("button") ?? []]
      .find((button) => button.textContent?.trim() === "Keep ESPHome configuration and calibrate only")?.click();
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Calibration — optional");
    expect(state.calibrationDraftChanges()).toEqual([]);
    expect(operations).toEqual(beforeChoice);
    expect(operations.some((operation) => operation.startsWith("preview_") || operation === "set_ha_labels" || operation === "start_session")).toBe(false);
  });

  it("preserves inferred CT settings when enabling model editing after a source change", async () => {
    const meter = structuredClone(legacyEditableScenario.meterConfiguration!);
    meter.warnings = ["stored_semantics_stale"];
    for (const index of [0, 1]) {
      Object.assign(meter.channels[index]!, { selected_model_id: null, selection_verified_against_config: false,
        raw_gain_ct: 20894, reporting_multiplier: 2, display_label: null });
      Object.assign(meter.configuration.channels[index]!, { model_id: "custom", custom_gain_ct: 20894,
        custom_label: `CT${index + 1}`, reporting_multiplier: 2, role: "grid" });
    }
    const original = structuredClone(meter.configuration);
    const panel = await mount(makeHass({ setup_status: legacyEditableScenario.setup }));
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(value: typeof meter): void;
      updateDraft(channel: number, patch: Partial<CtDraft>): void;
      meterConfiguration: typeof meter;
      drafts: Map<number, CtDraft>;
    };
    state.selectedDeviceId = "meter-1";
    state.setMeterConfiguration(meter);
    state.existingConfigurationChoice = "manage_with_helper";
    panel.showInventory(meter);
    state.updateDraft(1, { preserveExistingGain: false });
    expect(state.drafts.get(1)).toMatchObject({ modelId: "custom", customGainCt: 20894, multiplier: 2 });
    expect(state.meterConfiguration.configuration).toEqual(original);
    state.updateDraft(1, { modelId: "model", customGainCt: undefined });
    state.updateDraft(2, { preserveExistingGain: false });
    expect(state.meterConfiguration.configuration.channels[0]?.model_id).toBe("model");
    expect(state.meterConfiguration.configuration.channels.slice(1)).toEqual(original.channels.slice(1));
    expect(state.meterConfiguration.configuration.default_totals).toEqual(original.default_totals);
    state.updateDraft(1, { name: "Main A", multiplier: 1, burdenAcknowledged: true });
    state.updateDraft(1, { preserveExistingGain: true, expanded: true });
    expect(state.meterConfiguration.configuration.channels[0]).toEqual({ ...original.channels[0], name: "Main A" });
    expect(state.drafts.get(1)).toMatchObject({ name: "Main A", modelId: "custom", customGainCt: 20894, multiplier: 2, expanded: true });
  });

  it("identifies blank CT models before submitting a configuration review", async () => {
    const meter = meterResponse();
    meter.configuration.channels[1]!.model_id = "";
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(value: typeof meter): void;
      previewCanonicalConfiguration(): Promise<void>;
    };
    state.selectedDeviceId = "meter-1";
    state.setMeterConfiguration(meter);
    panel.showInventory(meter);
    await state.previewCanonicalConfiguration();
    expect(state.error).toBe("Choose a CT model for CT2 before review, or keep its existing gain.");
    expect(circuitConfigurationIsValid(meter.configuration, 6)).toBe(false);
  });

  it("routes legacy inventory through review before exposing editable settings", async () => {
    const legacy = structuredClone(legacyEditableScenario.meterConfiguration!);
    const panel = await mount(makeHass({
      setup_status: legacyEditableScenario.setup,
      get_meter_configuration: legacy,
    }));
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(value: typeof legacy): void;
    };

    state.setMeterConfiguration(legacy);
    panel.showInventory(legacy as unknown as CtInventory);
    await panel.updateComplete;

    expect(state.step).toBe("legacy-review");
    expect(state.error).toBe("");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Review Existing Setup");
    expect(text(panel)).not.toContain("That workflow step is not available for the selected meter.");
  });

  it("keeps advanced editing unavailable until server capability allows legacy migration", async () => {
    const legacy = structuredClone(legacyEditableScenario.meterConfiguration!);
    const panel = await mount(makeHass({
      setup_status: legacyEditableScenario.setup,
      get_meter_configuration: legacy,
    }));
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(value: typeof legacy): void;
      drafts: Map<number, CtDraft>;
    };

    state.setMeterConfiguration(legacy);
    state.existingConfigurationChoice = "manage_with_helper";
    panel.showState("meter");
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector('[aria-label="main_1 voltage reference"]')).not.toBeNull();

    panel.showInventory(legacy as unknown as CtInventory);
    state.drafts = new Map(legacy.channels.map((channel) => [channel.channel, {
      name: channel.name,
      modelId: "",
      multiplier: channel.reporting_multiplier,
      multiplierMode: "automatic" as const,
      preserveExistingGain: true,
      burdenAcknowledged: false,
      expanded: false,
    }]));
    panel.requestUpdate();
    await panel.updateComplete;
    await openTotalsForTest(panel);
    expect(panel.shadowRoot?.querySelector('[data-action="add-aggregate"]')).toBeNull();
    await openTotalsForTest(panel);
    expect(text(panel)).toContain("Aggregate editing unavailable");
    await openCircuitsForTest(panel);
    const continueButton = panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="continue"]');
    expect(continueButton?.disabled).toBe(true);
    panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="I reviewed used/unused channels and circuit roles"]')?.click();
    await panel.updateComplete;
    expect(continueButton?.disabled).toBe(false);
  });

  it("routes helper-managed configuration directly to Meter Settings", async () => {
    const configured = { ...device, configuration: "meter.yaml", importable: false };
    const helper = meterResponse();
    const panel = await mount(makeHass({
      setup_status: { state: "device_discovered", devices: [configured], bound_device_id: configured.entry_id, configuration_authoritative: true },
      get_meter_configuration: helper,
    }));
    panel.showTopology(helper.topology); await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=continue]")?.click();
    await tick(); await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Meter Settings");
    expect(panel.shadowRoot?.querySelector(".existing-configuration")).toBeNull();
  });

  it.each([true, false])("identifies settings failures accurately when opening a meter (rebind=%s)", async (rebind) => {
    const meter = meterResponse();
    const configured = { ...device, configuration: "meter.yaml" };
    const responses: Record<string, unknown> = {
      setup_status: { state: "device_discovered", devices: [configured], bound_device_id: configured.entry_id },
      adopt_device: { device_id: device.entry_id, configuration: "meter.yaml" },
      get_topology: meter.topology,
      get_meter_configuration: new Error("private server detail"),
      get_active_work: { session: null, transaction: null, verified_calibration: null },
    };
    const panel = await mount(makeHass(responses));
    const state = panel as unknown as { error: string; adopt: (id: string) => Promise<void>; configureDevice: (id: string) => Promise<void> };
    if (rebind) await state.adopt(device.entry_id);
    else await state.configureDevice(device.entry_id);
    await panel.updateComplete;
    expect(state.error).toBe("Meter settings could not be loaded.");
    expect(text(panel)).not.toContain("private server detail");
    expect(text(panel)).not.toContain("Adoption is unavailable");
    expect(text(panel)).not.toContain("Topology evidence could not be loaded");

    responses.get_meter_configuration = meter;
    await state.configureDevice(device.entry_id);
    expect(state.error).toBe("");
  });

  it("loads imported meter configuration before topology after adoption", async () => {
    const operations: string[] = [];
    let adopted = false;
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1)!;
        operations.push(operation);
        if (operation === "setup_status") return (adopted
          ? { state: "device_discovered", devices: [{ ...device, configuration: "meter.yaml" }], bound_device_id: device.entry_id }
          : { state: "no_device", devices: [] }) as T;
        if (operation === "adopt_device") { adopted = true; return { device_id: device.entry_id, configuration: "meter.yaml", imported: true } as T; }
        if (operation === "get_meter_configuration") return inventoryOnly(meterResponse("split_phase_120_240", 60)) as T;
        if (operation === "get_total_details") return boundDetails(message) as T;
        if (operation === "get_topology") return { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
          connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name,
          evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] } as T;
        if (operation === "get_active_work") return { session: null, transaction: null, verified_calibration: null } as T;
        return { state: "installer_guide", devices: [] } as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { adopt: (id: string) => Promise<void> };
    await state.adopt(device.entry_id);
    await panel.updateComplete;

    expect(state.error).toBe("");
    expect(operations.indexOf("get_meter_configuration")).toBeGreaterThan(operations.indexOf("adopt_device"));
    expect(operations.indexOf("get_topology")).toBeGreaterThan(operations.indexOf("get_meter_configuration"));
    expect(state.meterSettingsDraft).toMatchObject({ electrical_system: "split_phase_120_240", line_frequency_hz: 60,
      update_interval_s: 5, voltage_references: [{ nominal_voltage_v: 120 }], authoritative: true });
  });

  it("opens calibration on an unbound official meter without an editable source", async () => {
    const meter = { ...device, configuration: null, importable: null };
    const messages: Record<string, unknown>[] = [];
    let bound = false;
    const panel = await mount({
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        messages.push(message);
        const operation = String(message.type).split("/").at(-1);
        if (operation === "setup_status") return { state: "device_discovered", devices: [meter],
          bound_device_id: bound ? meter.entry_id : null, configuration_authoritative: false } as T;
        if (operation === "adopt_device" && message.runtime_only === true) {
          bound = true;
          return { device_id: meter.entry_id, configuration: null, imported: false } as T;
        }
        if (operation === "get_topology" && bound) return meterResponse().topology as T;
        if (operation === "get_active_work" && bound) return { session: null, transaction: null, verified_calibration: null } as T;
        throw new Error("Unexpected command " + operation);
      },
      connection: { subscribeMessage: async () => () => undefined },
    });

    const open = panel.shadowRoot!.querySelector<HTMLButtonElement>("[data-action=configure-device]")!;
    expect(open.textContent).toBe("Open calibration");
    open.click();
    await tick(); await panel.updateComplete;

    expect(messages.find(message => String(message.type).endsWith("/adopt_device"))).toMatchObject({
      device_id: meter.entry_id, runtime_only: true,
    });
    expect(messages.map(message => String(message.type).split("/").at(-1))).toEqual([
      "setup_status", "adopt_device", "setup_status", "get_topology", "get_meter_overview", "get_active_work",
    ]);
    expect(panel.shadowRoot!.querySelector("[data-action=start-calibration]")).not.toBeNull();
    expect(panel.shadowRoot!.querySelector<HTMLInputElement>('[name=calibration-plan][value=standard]')!.disabled).toBe(false);
    expect((panel as unknown as { pendingAction: string }).pendingAction).toBe("");
  });

  it("takes control before configuring an unbound importable meter", async () => {
    const operations: string[] = [];
    let adopted = false;
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1)!;
        operations.push(operation);
        if (operation === "setup_status") return {
          state: "device_discovered",
          devices: [{ ...device, configuration: adopted ? "meter.yaml" : null }],
          bound_device_id: adopted ? device.entry_id : null,
        } as T;
        if (operation === "adopt_device") {
          adopted = true;
          return { device_id: device.entry_id, configuration: "meter.yaml", imported: true } as T;
        }
        if (operation === "get_meter_configuration") return inventoryOnly(meterResponse()) as T;
        if (operation === "get_total_details") return boundDetails(message) as T;
        if (operation === "get_topology") {
          if (!adopted) throw Object.assign(new Error("stale"), { code: "stale_handle" });
          return { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
            connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name,
            evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] } as T;
        }
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=import-device]")?.click();
    await tick(); await panel.updateComplete;

    expect(operations.indexOf("adopt_device")).toBeGreaterThan(operations.indexOf("setup_status"));
    expect(operations.indexOf("get_topology")).toBeGreaterThan(operations.indexOf("adopt_device"));
    expect(text(panel)).toContain("Hardware evidence agrees.");
    expect(text(panel)).not.toContain("The selected device changed or is no longer available");
  });

  it("always derives nominal voltage for fixed electrical profiles", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as { meterSettingsDraft: Record<string, unknown>; meterFrequencyTouched: boolean;
      meterNominalVoltageTouched: Set<string>; setMeterProfile(system: string): void; setMeterFrequency(value: 50 | 60): void;
      setMeterNominalVoltage(referenceId: string, value: number): void };
    state.meterSettingsDraft = { ...meterResponse().configuration.meter, authoritative: true, warnings: [] };
    state.setMeterProfile("single_phase_230");
    expect(state.meterSettingsDraft).toMatchObject({ line_frequency_hz: 50, voltage_references: [{ nominal_voltage_v: 230 }] });
    state.setMeterFrequency(60);
    state.setMeterProfile("custom");
    state.setMeterNominalVoltage("main", 208);
    state.setMeterProfile("split_phase_120_240");
    expect(state.meterSettingsDraft).toMatchObject({ line_frequency_hz: 60, voltage_references: [{ nominal_voltage_v: 120 }] });
  });

  it("shows ordered setup guidance with Ethernet-only details", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    panel.shadowRoot?.querySelector<HTMLInputElement>('[name="connection-type"][value="ethernet_lilygo"]')?.click();
    await panel.updateComplete;

    expect(Array.from(panel.shadowRoot?.querySelectorAll(".next-steps li") ?? [], (item) => item.textContent?.trim())).toHaveLength(3);
    expect(text(panel)).toContain("connect Ethernet and power, then wait for a DHCP address");
    expect(text(panel)).not.toContain("ESP Web Tools asks for your Wi-Fi network and password");
    const handoff = panel.shadowRoot?.querySelector(".setup-step > p.info-band:last-of-type")?.textContent ?? "";
    expect(handoff).not.toMatch(/wi-fi|password|credential/i);
  });

  it("requires a choice when multiple new compatible devices are discovered", async () => {
    let setupCallback: ((message: unknown) => void) | undefined;
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "no_device", devices: [] } as T;
        return {} as T;
      },
      connection: { subscribeMessage: async (callback) => {
        setupCallback = callback as (message: unknown) => void;
        return () => undefined;
      } },
    };
    const panel = await mount(hass);
    const meter2 = { ...device, entry_id: "meter-2", title: "Garage meter" };
    setupCallback?.({ state: "device_discovered", devices: [meter2, device] });
    await panel.updateComplete;

    const state = panel as unknown as { selectedDeviceId: string | null };
    expect(state.selectedDeviceId).toBeNull();
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
    expect(panel.shadowRoot?.querySelector(".sr-status")?.textContent).toContain("Multiple CircuitSetup meters were discovered.");
    expect(panel.shadowRoot?.querySelector('[name="addon-count"]')).not.toBeNull();
  });

  it("waits for an explicit choice when another meter joins an ambiguous setup", async () => {
    let setupCallback: ((message: unknown) => void) | undefined;
    const adopted: unknown[] = [];
    const first = { ...device, importable: true };
    const second = { ...first, entry_id: "meter-2", title: "Garage meter" };
    const third = { ...first, entry_id: "meter-3", title: "Workshop meter" };
    const panel = await mount({
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1);
        if (operation === "setup_status") return { state: "device_discovered", devices: [first, second], bound_device_id: null } as T;
        if (operation === "adopt_device") adopted.push(message.device_id);
        return {} as T;
      },
      connection: { subscribeMessage: async (callback) => {
        setupCallback = callback as (message: unknown) => void;
        return () => undefined;
      } },
    });

    setupCallback?.({ state: "device_discovered", devices: [first, second, third], bound_device_id: null });
    await panel.updateComplete;

    expect(adopted).toEqual([]);
    expect(panel.shadowRoot?.querySelectorAll("[data-action=import-device]")).toHaveLength(3);
  });

  it("keeps existing-meter search results when an importable meter appears", async () => {
    let setupCallback: ((message: unknown) => void) | undefined;
    const calls: string[] = [];
    const panel = await mount({
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1)!;
        calls.push(operation);
        if (operation === "setup_status") return { state: "no_device", devices: [], bound_device_id: null } as T;
        if (operation === "list_existing_meters") return [{ entry_id: "custom-meter", title: "Workshop",
          project_name: null, project_version: null, compatibility: [] }] as T;
        throw new Error("Unexpected command " + operation);
      },
      connection: { subscribeMessage: async (callback) => {
        setupCallback = callback as (message: unknown) => void;
        return () => undefined;
      } },
    });
    panel.shadowRoot!.querySelector<HTMLButtonElement>("[data-action=find-existing]")!.click();
    await tick(); await panel.updateComplete;
    setupCallback?.({ state: "device_discovered", devices: [device], bound_device_id: null });
    await panel.updateComplete;

    expect(calls).not.toContain("adopt_device");
    expect(panel.shadowRoot!.querySelector("[data-action=inspect-existing]")).not.toBeNull();
    expect(panel.shadowRoot!.querySelector("[data-action=import-device]")).not.toBeNull();
  });

  it("times out an unresolved rebind status call", async () => {
    let setupCallback: ((message: unknown) => void) | undefined;
    let setupStatusCalls = 0;
    const panel = await mount({
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") {
          if (++setupStatusCalls === 1) return { state: "no_device", devices: [] } as T;
          return await new Promise<T>(() => undefined);
        }
        if (operation === "adopt_device") return { device_id: device.entry_id, configuration: "meter.yaml" } as T;
        return {} as T;
      },
      connection: { subscribeMessage: async (callback) => {
        setupCallback = callback as (message: unknown) => void;
        return () => undefined;
      } },
    });

    vi.useFakeTimers();
    try {
      setupCallback?.({ state: "device_discovered", devices: [device] });
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(10_000);
      await panel.updateComplete;

      expect(text(panel)).toContain(
        "Import completed, but Home Assistant is still reconnecting. Retry import or reload the helper.",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not reset selection for a repeated setup snapshot", async () => {
    let setupCallback: ((message: unknown) => void) | undefined;
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        if (String(message.type).endsWith("/setup_status")) return { state: "no_device", devices: [] } as T;
        return {} as T;
      },
      connection: { subscribeMessage: async (callback) => {
        setupCallback = callback as (message: unknown) => void;
        return () => undefined;
      } },
    };
    const panel = await mount(hass);
    const meter2 = { ...device, entry_id: "meter-2", title: "Garage meter" };
    const snapshot = { state: "device_discovered", devices: [device, meter2] };
    setupCallback?.(snapshot);
    await panel.updateComplete;
    const state = panel as unknown as { selectedDeviceId: string | null; showState(step: "setup"): void };
    state.selectedDeviceId = "meter-2";
    state.showState("setup");
    setupCallback?.(snapshot);
    await panel.updateComplete;

    expect(state.selectedDeviceId).toBe("meter-2");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
  });

  it("records discovery updates later in the flow without returning to Setup Device", async () => {
    let setupCallback: ((message: unknown) => void) | undefined;
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        if (String(message.type).endsWith("/setup_status")) return { state: "no_device", devices: [] } as T;
        return {} as T;
      },
      connection: { subscribeMessage: async (callback) => {
        setupCallback = callback as (message: unknown) => void;
        return () => undefined;
      } },
    };
    const panel = await mount(hass);
    const state = panel as unknown as { showState(step: "ct" | "setup"): void };
    (panel as unknown as { configurationMode: string }).configurationMode = "helper_managed";
    state.showState("ct");
    setupCallback?.({ state: "device_discovered", devices: [device] });
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Circuits & CTs");
    state.showState("setup");
    setupCallback?.({ state: "device_discovered", devices: [device] });
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
  });

  it("renders source-aware package impact and a textual high-count warning", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const response = meterResponse();
    const state = panel as unknown as { setMeterConfiguration(value: typeof response): void };
    response.configuration_impact = { ...response.configuration_impact, numeric_entity_count: 14, approximate_publications_per_second: 2.8 };
    state.setMeterConfiguration(response); panel.showInventory(response); await panel.updateComplete;
    expect(text(panel)).toContain("14 Helper-managed measurements");
    response.configuration_impact = { ...response.configuration_impact, numeric_entity_count: 210, text_entity_count: 6,
      public_total_entity_count: 24, internal_total_sensor_count: 2, approximate_publications_per_second: 43.2 };
    state.setMeterConfiguration(response); await panel.updateComplete;
    expect(text(panel)).toContain("Warning: high entity count.");
    expect(text(panel)).toContain("216 Helper-managed measurements");
  });

  it("routes accepted safety acknowledgement to the Offset step", async () => {
    const ready = { session_id: "session", device_id: "meter-1", state: "ready", calibration_plan: "full",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "unavailable", repair_reason: null }, offset_disposition: "not_started",
      offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "not_started" }, { stage: 2, state: "not_started" }] }],
      has_pending_calibration: false };
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] },
      acknowledge_safety: ready }));
    const state = panel as unknown as Record<string, unknown> & { acknowledgeSafety(): Promise<void> };
    state.session = { ...ready, state: "safety_required", safety_acknowledged: false };

    await state.acknowledgeSafety();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Offset");
  });

  it.each([
    ["standard", "Voltage"],
    ["full", "Offset"],
  ] as const)("routes explicit %s safety plans to %s", async (plan, heading) => {
    const ready = { session_id: "session", device_id: "meter-1", state: "ready", calibration_plan: plan,
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "unavailable", repair_reason: null }, offset_disposition: "not_started",
      offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "not_started" }, { stage: 2, state: "not_started" }] }],
      has_pending_calibration: false };
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] },
      acknowledge_safety: ready }));
    const state = panel as unknown as Record<string, unknown> & { acknowledgeSafety(): Promise<void> };
    state.session = { ...ready, state: "safety_required", safety_acknowledged: false };

    await state.acknowledgeSafety(); await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe(heading);
  });

  it("uses saved CT enablement for calibration and keeps physical group numbering", async () => {
    const meter = meterResponse();
    Object.assign(meter.configuration.channels[5]!, { enabled: false, role: "unused" });
    const panel = await mount(makeHass({ setup_status: { state: "no_device", devices: [] } }));
    const state = panel as unknown as Record<string, unknown> & {
      setMeterConfiguration(value: typeof meter): void;
      currentReferenceEntries(): Array<{ channel: number }>;
    };
    state.selectedDeviceId = "meter-1";
    state.setMeterConfiguration(meter);
    state.topology = meter.topology;
    state.calibrationPlan = "standard";
    state.channel = 4;
    state.currentReferences = new Map([[4, 5], [6, 5]]);
    panel.showState("current");
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector('[data-current-reference="4"]')).toBeTruthy();
    expect(panel.shadowRoot?.querySelector('[data-current-reference="6"]')).toBeNull();
    expect(state.currentReferenceEntries().map(({ channel }) => channel)).toEqual([4]);
  });

  it("serializes current stability and calibration requests and releases the guard", async () => {
    let resolveCheck!: (value: unknown) => void;
    let resolveCalibration!: (value: unknown) => void;
    const pendingCheck = new Promise<unknown>((resolve) => { resolveCheck = resolve; });
    const pendingCalibration = new Promise<unknown>((resolve) => { resolveCalibration = resolve; });
    const operations: string[] = [];
    const panel = await mount({
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        operations.push(operation);
        if (operation === "setup_status") return { state: "device_discovered", devices: [device] } as T;
        if (operation === "check_stability") return await pendingCheck as T;
        if (operation === "calibrate_current") return await pendingCalibration as T;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    });
    const state = panel as unknown as Record<string, unknown> & {
      checkStability(target: "current"): Promise<void>;
      calibrate(target: "current"): Promise<void>;
    };
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] }, calibration_sources: {} };
    state.currentReferences = new Map([[1, 5]]);
    state.inventory = { channels: [{ channel: 1, reporting_multiplier: 1 }] };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name, evidence: [] };
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("current"); await panel.updateComplete;

    const checking = state.checkStability("current");
    await tick();
    const blocked = state.calibrate("current");
    expect(operations.filter((operation) => operation === "calibrate_current")).toHaveLength(0);
    resolveCheck({ target: "current", target_id: "1", stable: true,
      windows: [{ samples: [5], mean: 5, standard_deviation: 0, range_percent: 0 }] });
    await Promise.all([checking, blocked]);

    const first = state.calibrate("current");
    const duplicate = state.calibrate("current");
    await tick();
    expect(operations.filter((operation) => operation === "calibrate_current")).toHaveLength(1);
    resolveCalibration({ state: "applied_pending_restart_verification", group_key: "main_1", phase: null,
      changed_channels: [1], iteration: 1, before_values: [5], after_values: [5], error_percent_values: [0],
      gain_evidence: null, restore_evidence: null, retry_allowed: false });
    await Promise.all([first, duplicate]); await panel.updateComplete;

    expect(state.pendingAction).toBe("");
    expect(panel.shadowRoot?.querySelector(".sr-status")?.textContent).not.toContain("applied_pending_restart_verification");
  });

  it.each(["offset_tables_unavailable", "offset_communication_failed", "offset_diagnostics_incomplete", "offset_chip_identity_unavailable", "operation_failed"])("explains offset preparation failure %s without claiming a backup", async (code) => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const preview = vi.fn().mockRejectedValue({ code, message: "private backend details" });
    const state = panel as unknown as { api: unknown; session: unknown; offsetBackupAcknowledged: boolean;
      reviewOffsetPreparation(): Promise<void>; transaction: unknown };
    state.api = { previewOffsetPreparation: preview };
    state.session = { session_id: "session" };
    state.offsetBackupAcknowledged = true;
    await state.reviewOffsetPreparation();
    await panel.updateComplete;
    expect(preview).toHaveBeenCalledOnce();
    expect(text(panel)).not.toContain("private backend details");
    expect(text(panel)).not.toContain("Recovery is retained.");
    expect(text(panel)).toContain(code === "offset_tables_unavailable"
      ? "even when the firmware supports offset calibration"
      : code === "offset_communication_failed"
        ? "could not verify meter-chip communication"
        : code === "offset_diagnostics_incomplete"
          ? "diagnostics for the selected Main Board were incomplete"
          : code === "offset_chip_identity_unavailable"
            ? "mapping for the selected Main Board could not be verified"
            : "preparation could not be reviewed");
    if (code === "operation_failed") expect(text(panel)).not.toContain("Stock ESPHome");
    expect(state.transaction).toBeNull();
  });

  it("identifies the selected add-on in offset communication errors", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const preview = vi.fn().mockRejectedValue({ code: "offset_communication_failed", message: "private backend details" });
    const state = panel as unknown as { api: unknown; session: unknown; board: number; offsetBackupAcknowledged: boolean;
      reviewOffsetPreparation(): Promise<void> };
    state.api = { previewOffsetPreparation: preview };
    state.session = { session_id: "session" };
    state.board = 2;
    state.offsetBackupAcknowledged = true;
    await state.reviewOffsetPreparation();
    await panel.updateComplete;
    expect(text(panel)).toContain("selected Add-on 2");
    expect(text(panel)).not.toContain("Board 3");
  });

  it("renders ordered offset preparation, gates Stage 2, and bounds seven-board tabs", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.topology = { addon_count: 6, board_count: 7, ct_count: 42, group_count: 14,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 6, detail: "Runtime identity" }] };
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "available", repair_reason: null }, offset_disposition: "not_started",
      offset_boards: Array.from({ length: 7 }, (_, board_index) => ({ board_index, stages: [
        { stage: 1, state: "not_started" }, { stage: 2, state: "not_started" },
      ] })), has_pending_calibration: false };
    state.offsetPreparation = { backup_available: true, operation_id: "4".repeat(32), stage: 1,
      targets: ["meter_main1", "meter_main2"], mode: "native", installed: false, cancelled: false,
      action_ready: true, attempted: [], completed: [] };

    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "full";
    panel.showState("offset" as never);
    await panel.updateComplete;

    const copy = text(panel);
    expect(copy.indexOf("open-circuit CT")).toBeLessThan(copy.indexOf("Unplug the voltage transformer"));
    expect(copy).toContain("De-energize all conductors");
    expect(copy).toContain("Power the meter from USB only");
    expect(copy).toContain("Check every voltage/current phase is near zero");
    expect(copy).toContain("Measurements cannot prove");
    expect(copy).not.toContain("never had offset calibration applied");
    expect(panel.shadowRoot?.querySelectorAll("[data-offset-board]")).toHaveLength(7);
    expect(panel.shadowRoot?.querySelector("[data-offset-stage='1']")?.getAttribute("aria-current")).toBe("step");
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-offset-stage='2']")?.disabled).toBe(true);
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='calibrate-offset']")?.disabled).toBe(true);
  });

  it("advances offset Continue to the next board and scrolls to the heading", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.configurationMode = "runtime_only";
    state.topology = { addon_count: 1, board_count: 2, ct_count: 12, group_count: 4,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name, evidence: [] };
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "available", repair_reason: null }, offset_disposition: "in_progress",
      offset_boards: [
        { board_index: 0, stages: [{ stage: 1, state: "completed" }, { stage: 2, state: "not_started" }] },
        { board_index: 1, stages: [{ stage: 1, state: "not_started" }, { stage: 2, state: "not_started" }] },
      ], has_pending_calibration: false };
    state.offsetStage = 1;
    state.board = 0;
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "full";
    panel.showState("offset" as never);
    await panel.updateComplete;

    const scrollIntoView = vi.fn();
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scrollIntoView });
    try {
    await openCircuitsForTest(panel);
      const continueButton = panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary");
      expect(continueButton?.disabled).toBe(false);
      expect(continueButton?.textContent?.trim()).toBe("Continue to Add-on 1");
      continueButton?.click();
      await panel.updateComplete;
      expect(state.board).toBe(1);
      expect(text(panel)).toContain("Optional offset calibration · Stage 1 · Add-on 1");
      expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary")?.textContent?.trim()).toBe("Continue to Stage 2");
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });

      state.session = { ...(state.session as Record<string, unknown>), offset_boards: [
        { board_index: 0, stages: [{ stage: 1, state: "completed" }, { stage: 2, state: "not_started" }] },
        { board_index: 1, stages: [{ stage: 1, state: "completed" }, { stage: 2, state: "not_started" }] },
      ] };
      panel.requestUpdate(); await panel.updateComplete;
      panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary")?.click();
      await panel.updateComplete;
      expect(state.board).toBe(0);
      expect(state.offsetStage).toBe(2);
      expect(text(panel)).toContain("Optional offset calibration · Stage 2 · Main Board");
      expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary")?.textContent?.trim()).toBe("Continue to Add-on 1");
      expect(scrollIntoView).toHaveBeenCalledTimes(2);

      state.session = { ...(state.session as Record<string, unknown>), offset_boards: [
        { board_index: 0, stages: [{ stage: 1, state: "completed" }, { stage: 2, state: "completed" }] },
        { board_index: 1, stages: [{ stage: 1, state: "completed" }, { stage: 2, state: "not_started" }] },
      ] };
      panel.requestUpdate(); await panel.updateComplete;
      panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary")?.click();
      await panel.updateComplete;
      expect(state.board).toBe(1);
      expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary")?.textContent?.trim()).toBe("Continue to Voltage");
    } finally {
      Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: originalScrollIntoView });
    }
  });

  it("shows invalid offset capability as repair-aware skip-only", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name, evidence: [] };
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "invalid", repair_reason: "duplicate run control" }, offset_disposition: "not_started",
      offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "not_started" }, { stage: 2, state: "not_started" }] }],
      has_pending_calibration: false, configured_offset_targets: [[0, 1]] };

    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "full";
    panel.showState("offset" as never);
    await panel.updateComplete;

    expect(text(panel)).toContain("duplicate run control");
    expect(panel.shadowRoot?.querySelector("[data-offset-config-warning] strong")).not.toBeNull();
    expect(panel.shadowRoot?.querySelector("[data-action='check-offset']")).toBeNull();
    expect(panel.shadowRoot?.querySelector("[data-action='calibrate-offset']")).toBeNull();
    expect(panel.shadowRoot?.querySelector("[data-action='skip-offset']")).not.toBeNull();
  });

  it("warns in bold and blocks a rerun when config offsets exist", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] },
      calibrate_offset: { state: "applied_pending_restart_verification", board_index: 0, stage: 2,
        expected_tables: [["main_1", [[1, -1], [2, -2], [3, -3]]], ["main_2", [[4, -4], [5, -5], [6, -6]]]],
        unfinished_group_keys: [], retry_allowed: false, error: null } }));
    const state = panel as unknown as Record<string, unknown>;
    state.selectedDeviceId = device.entry_id;
    state.configurationMode = "runtime_only";
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name, evidence: [] };
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "available", repair_reason: null }, offset_disposition: "not_started",
      offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "not_started" }, { stage: 2, state: "not_started" }] }],
      has_pending_calibration: false, configured_offset_targets: [[0, 1]] };

    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "full";
    panel.showState("offset" as never);
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("[data-offset-config-warning] strong")?.textContent)
      .toContain("offset values in the config file must be removed before re-running this calibration");
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='calibrate-offset']")?.disabled).toBe(true);
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-offset-stage='2']")?.disabled).toBe(true);
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary")?.disabled).toBe(true);

    state.session = { ...(state.session as Record<string, unknown>), offset_boards: [
      { board_index: 0, stages: [{ stage: 1, state: "completed" }, { stage: 2, state: "not_started" }] },
    ] };
    panel.requestUpdate(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary")?.disabled).toBe(false);
    panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary")?.click();
    await panel.updateComplete;
    expect(text(panel)).toContain("Stage 2 · Main Board");
    state.offsetAcknowledged = [false, true];
    (state.api as { getSession: () => Promise<unknown> }).getSession = async () => ({ ...(state.session as object), has_pending_calibration: true, offset_disposition: "completed", offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "completed" }, { stage: 2, state: "completed" }] }] });
    const readiness = { stage: 2, ready: true, connection_generation: 4,
      entities: offsetReadinessEntities(), reasons: [], thresholds: { sample_count: 3, zero_voltage_peak_volts: 1,
        zero_voltage_spread_volts: 0.5, zero_current_peak_amps: 0.25, zero_current_spread_amps: 0.1,
        voltage_present_minimum_volts: 90, voltage_present_spread_volts: 2 } };
    state.offsetReadinessByTarget = new Map([["0:2", readiness]]);
    panel.requestUpdate();
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("[data-offset-config-warning]")).toBeNull();
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-offset-stage='2']")?.disabled).toBe(false);
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='calibrate-offset']")?.disabled).toBe(false);
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='calibrate-offset']")?.click();
    await tick(); await panel.updateComplete;
    expect((state.session as { offset_disposition: string }).offset_disposition).toBe("completed");
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary")?.disabled).toBe(false);

    state.topology = { ...(state.topology as Record<string, unknown>), addon_count: 1, board_count: 2,
      ct_count: 12, group_count: 4 };
    state.session = { ...(state.session as Record<string, unknown>), offset_boards: [
      { board_index: 0, stages: [{ stage: 1, state: "completed" }, { stage: 2, state: "not_started" }] },
      { board_index: 1, stages: [{ stage: 1, state: "not_started" }, { stage: 2, state: "not_started" }] },
    ] };
    state.board = 1;
    state.offsetStage = 1;
    state.offsetAcknowledged = [true, false];
    state.offsetReadinessByTarget = new Map([["1:1", readiness]]);
    panel.requestUpdate();
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("[data-offset-config-warning]")).toBeNull();
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='calibrate-offset']")?.disabled).toBe(false);
  });

  it("labels previously configured offset stages without claiming a new calibration", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.configurationMode = "runtime_only";
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name, evidence: [] };
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "available", repair_reason: null }, offset_disposition: "in_progress",
      offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "completed" }, { stage: 2, state: "not_started" }] }],
      has_pending_calibration: false, configured_offset_targets: [[0, 1]] };
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "full";
    panel.showState("offset" as never);
    await panel.updateComplete;

    expect(text(panel)).toContain("Already configured in YAML");
    expect(text(panel)).not.toContain("Saved; restart verification required");
    state.offsetReadinessByTarget = new Map([["0:1", { stage: 1, ready: true, connection_generation: 4,
      entities: offsetReadinessEntities(), reasons: [], thresholds: { sample_count: 3, zero_voltage_peak_volts: 1,
        zero_voltage_spread_volts: 0.5, zero_current_peak_amps: 0.25, zero_current_spread_amps: 0.1,
        voltage_present_minimum_volts: 90, voltage_present_spread_volts: 2 } }]]);
    panel.requestUpdate(); await panel.updateComplete;
    expect(text(panel)).not.toContain("Fresh calibration saved during this session");
  });

  it("runs measured readiness and requires confirmation before retrying an unfinished chip", async () => {
    const messages: Record<string, unknown>[] = [];
    let runs = 0;
    const readiness = { stage: 1, ready: true, connection_generation: 4,
      saved_offset_sources: [["main_1", "flash"], ["main_2", "unknown"]],
      entities: offsetReadinessEntities(), reasons: [], thresholds: { sample_count: 3, zero_voltage_peak_volts: 1,
        zero_voltage_spread_volts: 0.5, zero_current_peak_amps: 0.25, zero_current_spread_amps: 0.1,
        voltage_present_minimum_volts: 90, voltage_present_spread_volts: 2 } };
    const panel = await mount({
      callWS: async <T>(message: Record<string, unknown>) => {
        messages.push(message);
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "device_discovered", devices: [device] } as T;
        if (operation === "check_offset_readiness") return readiness as T;
        if (operation === "calibrate_offset") {
          runs += 1;
          return (runs === 1 ? { state: "partial", board_index: 0, stage: 1,
            expected_tables: [["main_1", [[1, -1], [2, -2], [3, -3]]]],
            unfinished_group_keys: ["main_2"], retry_allowed: true, error: "second chip failed" }
            : { state: "applied_pending_restart_verification", board_index: 0, stage: 1,
              expected_tables: [["main_1", [[1, -1], [2, -2], [3, -3]]], ["main_2", [[4, -4], [5, -5], [6, -6]]]],
              unfinished_group_keys: [], retry_allowed: false, error: null }) as T;
        }
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    });
    const state = panel as unknown as Record<string, unknown>;
    state.selectedDeviceId = device.entry_id;
    state.configurationMode = "runtime_only";
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name, evidence: [] };
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "available", repair_reason: null }, offset_disposition: "not_started",
      offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "not_started" }, { stage: 2, state: "not_started" }] }],
      has_pending_calibration: false };
    (state.api as { getSession: () => Promise<unknown> }).getSession = async () => ({ ...(state.session as object), has_pending_calibration: true, offset_disposition: "in_progress", offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: runs === 1 ? "partial" : "completed" }, { stage: 2, state: "not_started" }] }] });
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "full";
    panel.showState("offset" as never);
    await panel.updateComplete;

    panel.shadowRoot?.querySelector<HTMLInputElement>("#offset-board-panel > label.check-row input")?.click();
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='check-offset']")?.click();
    await tick(); await panel.updateComplete;
    expect(text(panel)).toContain("Measured readiness passed");
    expect(text(panel)).toContain("Zero current peak0.25 A");
    expect(text(panel)).toContain("Saved offsets detected; this run will recalibrate this chip.");
    expect(text(panel)).toContain("Saved-offset status unknown; this run still requires fresh calibration.");
    expect(text(panel)).not.toContain("Saved; restart verification required.");
    expect(runs).toBe(0);

    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='calibrate-offset']")?.click();
    await tick(); await panel.updateComplete;
    expect(text(panel)).toContain("One chip finished; recovery is required");
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='calibrate-offset']")?.disabled).toBe(true);
    expect(panel.shadowRoot?.querySelector<HTMLInputElement>("#offset-board-panel > label.check-row input")?.checked).toBe(false);
    panel.shadowRoot?.querySelector<HTMLInputElement>("#offset-board-panel > label.check-row input")?.click();
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='check-offset']")?.click();
    await tick(); await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLInputElement>(".recovery-panel input")?.click();
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='calibrate-offset']")?.click();
    await tick(); await panel.updateComplete;

    expect(messages.filter((message) => String(message.type).endsWith("/calibrate_offset"))
      .map((message) => ({ board_index: message.board_index, stage: message.stage,
        preparation_acknowledged: message.preparation_acknowledged, confirm_retry: message.confirm_retry })))
      .toEqual([
        { board_index: 0, stage: 1, preparation_acknowledged: true, confirm_retry: false },
        { board_index: 0, stage: 1, preparation_acknowledged: true, confirm_retry: true },
      ]);
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-offset-stage='2']")?.disabled).toBe(false);
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-offset-stage='2']")?.click();
    await panel.updateComplete;
    expect(text(panel)).toContain("Power down before rewiring. Keep CT inputs unplugged and CTs off conductors.");
    expect(text(panel)).toContain("Connect, enclose, and energize only the voltage reference.");
    expect(text(panel)).toContain("Check voltage on both chips and near-zero current on every phase.");
  });

  it("restores a server-skipped Offset step with only Back and Continue enabled", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "unavailable", repair_reason: null }, offset_disposition: "skipped",
      offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "skipped" }, { stage: 2, state: "skipped" }] }],
      has_pending_calibration: false };
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "full";
    panel.showState("offset" as never);
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='skip-offset']")?.disabled).toBe(true);
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary")?.disabled).toBe(false);
  });

  it("restores partial recovery and enables Continue after the server finalizes a partial skip", async () => {
    const partial = { session_id: "session", device_id: "meter-1", state: "partial", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "available", repair_reason: null }, offset_disposition: "partial",
      offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "partial" }, { stage: 2, state: "not_started" }] }],
      has_pending_calibration: true };
    const skipped = { ...partial, state: "applied_pending_restart_verification",
      offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "partial" }, { stage: 2, state: "skipped" }] }] };
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] },
      skip_offset_calibration: skipped }));
    const state = panel as unknown as Record<string, unknown>;
    state.session = partial;
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "full";
    panel.showState("offset" as never);
    await panel.updateComplete;

    expect(text(panel)).toContain("Recovery is required");
    expect(text(panel)).toContain("Reconnect and inspect");
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action='skip-offset']")?.click();
    await tick(); await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".offset-footer .primary")?.disabled).toBe(false);
  });

  it("finishes unchanged calibration without restart and routes to Summary", async () => {
    const calls: string[] = [];
    let releaseCompletion!: (value: unknown) => void;
    const completion = new Promise<unknown>((resolve) => { releaseCompletion = resolve; });
    const completed = { session_id: "session", device_id: "meter-1", state: "verified", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "unavailable", repair_reason: null }, offset_disposition: "skipped",
      offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "skipped" }, { stage: 2, state: "skipped" }] }],
      has_pending_calibration: false };
    const panel = await mount({
      callWS: async <T>(message: Record<string, unknown>) => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        calls.push(operation);
        if (operation === "setup_status") return { state: "device_discovered", devices: [device] } as T;
        if (operation === "complete_calibration_without_changes") return await completion as T;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    });
    const state = panel as unknown as Record<string, unknown>;
    state.session = { ...completed, state: "ready" };
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("current");
    await panel.updateComplete;

    panel.shadowRoot?.querySelectorAll<HTMLButtonElement>(".action-footer button")[1]?.click();
    await panel.updateComplete;
    const finish = panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary");
    finish?.click();
    finish?.click();
    await panel.updateComplete;

    expect(calls.filter((operation) => operation === "complete_calibration_without_changes")).toHaveLength(1);
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary")?.disabled).toBe(true);
    releaseCompletion(completed);
    await tick();
    await panel.updateComplete;

    expect(calls).toContain("complete_calibration_without_changes");
    expect(calls).not.toContain("restart_and_verify");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Setup complete");
    expect(text(panel)).toContain("Completed without calibration changes");
  });

  it("refuses a malformed no-change response without leaving Current", async () => {
    const completed = { session_id: "session", device_id: "meter-1", state: "ready", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {},
      offset_capability: { status: "unavailable", repair_reason: null }, offset_disposition: "skipped",
      offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "skipped" }, { stage: 2, state: "skipped" }] }],
      has_pending_calibration: false };
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] },
      complete_calibration_without_changes: completed }));
    const state = panel as unknown as Record<string, unknown>;
    state.session = completed;
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("current");
    await panel.updateComplete;

    panel.shadowRoot?.querySelectorAll<HTMLButtonElement>(".action-footer button")[1]?.click();
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary")?.click();
    await tick(); await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Current");
    expect(panel.shadowRoot?.querySelector("[role=alert]")?.textContent).toContain("could not be confirmed");
  });

  it("routes pending calibration to Restart without calling no-change completion", async () => {
    const calls: string[] = [];
    const panel = await mount({
      callWS: async <T>(message: Record<string, unknown>) => {
        calls.push(String(message.type).split("/").at(-1) ?? "");
        return { state: "device_discovered", devices: [device] } as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    });
    const state = panel as unknown as Record<string, unknown>;
    state.session = { session_id: "session", device_id: "meter-1", state: "applied_pending_restart_verification",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, has_pending_calibration: true };
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("current");
    await panel.updateComplete;

    panel.shadowRoot?.querySelectorAll<HTMLButtonElement>(".action-footer button")[1]?.click();
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary")?.click();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Restart");
    expect(calls).not.toContain("complete_calibration_without_changes");
  });

  it("does not infer no-change completion from an unowned verified subscription", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.session = { session_id: "session", device_id: "meter-1", state: "verified", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] } };
    panel.showState("summary");
    await panel.updateComplete;

    expect(text(panel)).not.toContain("Completed without calibration changes");
    expect(text(panel)).toContain("Restart verification is not complete");
  });

  it("rescans to the discovered device without a separate page or USB completion claim", async () => {
    const hass = makeHass({
      setup_status: { state: "no_device", devices: [] },
      set_installer_intent: { state: "installer_guide", devices: [] },
      rescan: { state: "device_discovered", devices: [device] },
    });
    const panel = await mount(hass);
    const button = panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=rescan]");
    button?.click();
    await tick();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
    expect((panel as unknown as { selectedDeviceId: string | null }).selectedDeviceId).toBe("meter-1");
    expect(text(panel)).toContain("Basement meter");
    expect(text(panel)).toContain("2026.8.0");
    expect(text(panel)).not.toMatch(/(?:USB flash|installation|provisioning) complete/i);
  });

  it("persists new-install package defaults with installer intent", async () => {
    const messages: Record<string, unknown>[] = [];
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        messages.push(message);
        const operation = String(message.type).split("/").at(-1);
        return (operation === "rescan"
          ? { state: "no_device", devices: [] }
          : { state: "installer_guide", devices: [] }) as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    panel.shadowRoot?.querySelector<HTMLInputElement>('[name="addon-count"][value="1"]')?.click();
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector('[data-feature="power_quality"]')).toBeNull();
    panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="rescan"]')?.click();
    await tick();

    expect(messages.find((message) => String(message.type).endsWith("set_installer_intent"))).toMatchObject({
      power_quality: [false, false],
      status_fields: [true, false],
    });
  });

  it("loads existing package state without exposing it before Meter Settings", async () => {
    const configured = {
      ...device,
      project_name: "circuitsetup.6c-energy-meter-1-addon",
      importable: false,
      configuration: "meter.yaml",
    };
    const existingTopology: MeterTopology = {
      addon_count: 1,
      board_count: 2,
      ct_count: 12,
      group_count: 4,
      connection_type: "wifi",
      voltage_layout: "two_groups",
      project_name: configured.project_name,
      evidence: [{ source: "config_project", addon_count: 1, detail: configured.project_name }],
    };
    const panel = await mount(makeHass({
      setup_status: { state: "device_discovered", devices: [configured] },
      get_topology: {
        topology: existingTopology,
        package_options: { power_quality: [true, false], status_fields: [false, true] },
      },
    }));

    panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="configure-device"]')?.click();
    await tick();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector('[data-feature="power_quality"]')).toBeNull();
    expect((panel as unknown as { packageOptions: import("../src/types").BoardPackageOptions }).packageOptions).toEqual({
      power_quality: [true, false], status_fields: [false, true],
    });
  });

  it("keeps new-install package defaults until the meter config is imported", async () => {
    let setupCallback: ((snapshot: unknown) => void) | undefined;
    let adopted = false;
    const newDevice = {
      ...device,
      project_name: "circuitsetup.6c-energy-meter-1-addon",
    };
    const newTopology: MeterTopology = {
      addon_count: 1,
      board_count: 2,
      ct_count: 12,
      group_count: 4,
      connection_type: "wifi",
      voltage_layout: "two_groups",
      project_name: newDevice.project_name,
      evidence: [{ source: "config_project", addon_count: 1, detail: newDevice.project_name }],
    };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1);
        if (operation === "setup_status") return (adopted
          ? { state: "device_discovered", devices: [{ ...newDevice, configuration: "meter.yaml" }], bound_device_id: newDevice.entry_id }
          : { state: "no_device", devices: [] }) as T;
        if (operation === "adopt_device") { adopted = true; return { device_id: newDevice.entry_id, configuration: "meter.yaml", imported: true } as T; }
        if (operation === "get_topology") return {
          topology: newTopology,
          package_options: { power_quality: [false, false], status_fields: [true, false] },
        } as T;
        return { state: "installer_guide", devices: [] } as T;
      },
      connection: { subscribeMessage: async (callback) => {
        setupCallback = callback as (snapshot: unknown) => void;
        return () => undefined;
      } },
    };
    const panel = await mount(hass);
    panel.shadowRoot?.querySelector<HTMLInputElement>('[name="addon-count"][value="1"]')?.click();
    await panel.updateComplete;
    setupCallback?.({ state: "device_discovered", devices: [newDevice] });
    await tick();
    await tick();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector('[data-feature="power_quality"]')).toBeNull();
    expect((panel as unknown as { packageOptions: import("../src/types").BoardPackageOptions }).packageOptions).toEqual({
      power_quality: [false, false], status_fields: [true, false],
    });
  });

  it("keeps package review state synchronized across apply and rollback", async () => {
    const messages: Record<string, unknown>[] = [];
    const inventory: CtInventory = {
      plan_id: "plan-1",
      source_sha256: "a".repeat(64),
      channels: Array.from({ length: 6 }, (_, index) => ({
        channel: index + 1,
        name: `CT${index + 1}`,
        raw_gain_ct: 5500,
        reporting_multiplier: 1,
        selected_model_id: "model",
        selection_verified_against_config: true,
        display_label: null,
        stored_selection_present: false,
        address: { channel: index + 1, board_index: 0, group_index: Math.floor(index / 3),
          phase: (["A", "B", "C"] as const)[index % 3]! },
      })),
      catalog: { presets: [{ model_id: "model", label: "Model", rated_current_a: 100,
        secondary: "50 mA", default_gain_ct: 5500, requires_burden_jumper_cut: false, notes: "Approved" }],
        source_repository: "CircuitSetup/repo", source_ref: "approved", schema_version: 1 },
    };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        messages.push(message);
        const operation = String(message.type).split("/").at(-1);
        if (operation === "setup_status") return { state: "device_discovered", devices: [{ ...device, configuration: "meter.yaml" }] } as T;
        if (operation === "get_ct_inventory") return inventory as T;
        if (["preview_ct_config", "apply_ct_config", "rollback_ct_config"].includes(operation ?? "")) return { transaction_id: "tx",
          state: operation === "preview_ct_config" ? "previewed" : operation === "apply_ct_config" ? "validated" : "rolled_back",
          source_sha256: inventory.source_sha256,
          changes: [
            { key: "package.main.power_quality", old_value: "disabled", new_value: "enabled" },
            { key: "package.addon7.power_quality", old_value: "enabled", new_value: "disabled" },
          ],
          redacted_diff: "+ power quality", rollback_available: true, evidence: [],
          progress: operation === "apply_ct_config" ? ["config_validated"] : [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false } as T;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    (panel as unknown as { selectedDeviceId: string; configurationMode: string }).selectedDeviceId = device.entry_id;
    (panel as unknown as { configurationMode: string }).configurationMode = "helper_managed";
    panel.showInventory(inventory);
    const state = panel as unknown as {
      packageOptions: { power_quality: boolean[]; status_fields: boolean[] };
      sourcePackageOptions: { power_quality: boolean[]; status_fields: boolean[] };
      labelOnly: boolean;
      reviewChanges(): Promise<void>;
      transactionAction(action: "apply" | "rollback"): Promise<void>;
    };
    state.sourcePackageOptions = { power_quality: [false], status_fields: [true] };
    state.packageOptions = { power_quality: [true], status_fields: [true] };
    state.labelOnly = false;

    await state.reviewChanges();
    await state.transactionAction("apply");
    await state.reviewChanges();

    expect(messages.filter((message) => String(message.type).endsWith("preview_ct_config"))).toHaveLength(1);
    expect(messages.find((message) => String(message.type).endsWith("preview_ct_config"))).toMatchObject({
      changes: [],
      package_options: { power_quality: [true], status_fields: [true] },
    });
    await state.transactionAction("rollback");
    expect(state.sourcePackageOptions).toEqual({ power_quality: [false], status_fields: [true] });
    await state.reviewChanges();
    expect(messages.filter((message) => String(message.type).endsWith("preview_ct_config"))).toHaveLength(2);
  });

  it("keeps Rescan on Setup Device and reports no compatible meter without claiming completion", async () => {
    const panel = await mount(makeHass({
      setup_status: { state: "no_device", devices: [] },
      set_installer_intent: { state: "installer_guide", devices: [] },
      rescan: { state: "no_device", devices: [] },
    }));
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=rescan]")?.click();
    await tick();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
    expect(panel.shadowRoot?.querySelector(".sr-status")?.textContent).toContain("No compatible meter found");
    expect(text(panel)).not.toMatch(/(?:USB flash|installation|provisioning) complete/i);
  });

  it("keeps an active topology review when a Rescan result arrives later", async () => {
    let setupCallback: ((message: unknown) => void) | undefined;
    let resolveRescan: ((value: unknown) => void) | undefined;
    const snapshot = { state: "device_discovered", devices: [device] };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "no_device", devices: [] } as T;
        if (operation === "set_installer_intent") return { state: "installer_guide", devices: [] } as T;
        if (operation === "rescan") return await new Promise<T>((resolve) => { resolveRescan = resolve as (value: unknown) => void; });
        return {} as T;
      },
      connection: { subscribeMessage: async (callback) => {
        setupCallback = callback as (message: unknown) => void;
        return () => undefined;
      } },
    };
    const panel = await mount(hass);
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=rescan]")?.click();
    await tick();
    setupCallback?.(snapshot);
    await panel.updateComplete;
    const state = panel as unknown as { selectedDeviceId: string | null; topology: unknown; announcement: string };
    const preservedTopology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] };
    state.topology = preservedTopology;

    resolveRescan?.(snapshot);
    await tick();
    await panel.updateComplete;

    expect(state.selectedDeviceId).toBeNull();
    expect(state.topology).toBe(preservedTopology);
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
  });

  it("does not replace an active inline topology review when another meter is discovered", async () => {
    let setupCallback: ((message: unknown) => void) | undefined;
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        if (String(message.type).endsWith("/setup_status")) return { state: "device_discovered", devices: [device] } as T;
        return {} as T;
      },
      connection: { subscribeMessage: async (callback) => {
        setupCallback = callback as (message: unknown) => void;
        return () => undefined;
      } },
    };
    const panel = await mount(hass);
    const topology: MeterTopology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] };
    (panel as unknown as { selectedDeviceId: string }).selectedDeviceId = device.entry_id;
    panel.showTopology(topology);
    const meter2 = { ...device, entry_id: "meter-2", title: "Garage meter" };

    setupCallback?.({ state: "device_discovered", devices: [device, meter2] });
    await panel.updateComplete;

    const state = panel as unknown as { selectedDeviceId: string | null; topology: unknown };
    expect(state.selectedDeviceId).toBe("meter-1");
    expect(state.topology).toBe(topology);
    expect(text(panel)).toContain("Hardware evidence agrees.");
  });

  it("keeps the current Setup Device selection when Rescan returns the same compatible device", async () => {
    const snapshot = { state: "device_discovered", devices: [device] };
    const panel = await mount(makeHass({
      setup_status: snapshot,
      set_installer_intent: { state: "installer_guide", devices: [] },
      rescan: snapshot,
    }));
    const state = panel as unknown as { topology: unknown; announcement: string };
    const preservedTopology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] };
    state.topology = preservedTopology;
    state.announcement = "CircuitSetup energy meter discovered.";
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=rescan]")?.click();
    await tick();
    await panel.updateComplete;

    expect(state.topology).toBe(preservedTopology);
    expect(state.announcement).toBe("CircuitSetup energy meter discovered.");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
  });

  it("records the firmware selected at Rescan click time", async () => {
    const messages: Record<string, unknown>[] = [];
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        messages.push(message);
        const operation = String(message.type).split("/").at(-1);
        if (operation === "setup_status") return { state: "no_device", devices: [] } as T;
        if (operation === "set_installer_intent") return { state: "installer_guide", devices: [] } as T;
        if (operation === "rescan") return { state: "device_discovered", devices: [device] } as T;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    await tick();
    const select = panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-action=firmware-version]");
    select!.value = "2026.7.0";
    select!.dispatchEvent(new Event("change"));
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=rescan]")?.click();
    await tick();

    expect(messages.find((message) => String(message.type).endsWith("/set_installer_intent"))).toMatchObject({
      firmware_product_id: "6chan_energy_meter_main_board",
      esphome_version: "2026.7.0",
    });
  });

  it("blocks topology mismatch and announces a focused live error", async () => {
    const panel = await mount(
      makeHass({ setup_status: { state: "device_discovered", devices: [device] } }),
    );
    panel.showTopology({
      addon_count: 1,
      board_count: 2,
      ct_count: 11,
      group_count: 4,
      connection_type: "wifi",
      voltage_layout: "single",
      project_name: device.project_name,
      evidence: [
        { source: "config_project", addon_count: 1, detail: "project" },
        { source: "native_entity_counts", addon_count: 0, detail: "entities" },
      ],
    });
    await panel.updateComplete;

    const alert = panel.shadowRoot?.querySelector<HTMLElement>("[role=alert]");
    expect(alert?.textContent).toContain("Topology mismatch");
    expect(panel.shadowRoot?.querySelector("[data-action=continue]")).toBeNull();
    expect(panel.shadowRoot?.activeElement).toBe(alert);

    const control = panel.shadowRoot?.querySelector<HTMLButtonElement>("button");
    control?.focus();
    panel.requestUpdate();
    await panel.updateComplete;
    expect(panel.shadowRoot?.activeElement).toBe(control);
  });

  it("blocks Continue when topology evidence is empty or non-authoritative", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    for (const evidence of [[], [{ source: "dashboard_import", addon_count: 0, detail: "Import hint" }]]) {
      panel.showTopology({ addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
        connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
        evidence: evidence as never });
      await panel.updateComplete;
      expect(panel.shadowRoot?.querySelector("[data-action=continue]")).toBeNull();
      expect(panel.shadowRoot?.querySelector("[role=alert]")).not.toBeNull();
    }
  });

  it("routes runtime-only meters to Calibration Plan without reading or writing configuration", async () => {
    const operations: string[] = [];
    const setup = { state: "device_discovered", devices: [device], configuration_authoritative: false };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        operations.push(operation);
        if (operation === "setup_status") return setup as T;
        if (operation === "get_active_work") return { session: null, transaction: null, verified_calibration: null } as T;
        if (operation === "start_session") return { session_id: "native-session", device_id: "meter-1",
          state: "safety_required", safety_acknowledged: false, preflight: { issues: [], zeroed_roles: [] } } as T;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    panel.showTopology({ addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime project metadata" }] });
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=continue]")?.click();
    await tick(); await panel.updateComplete;
    expect(operations).not.toContain("start_session");
    expect(operations).not.toContain("get_meter_configuration");
    expect(operations).not.toContain("get_ct_inventory");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Calibration — optional");
  });

  it("opens editable settings when the selected meter has a Device Builder configuration", async () => {
    const operations: string[] = [];
    const configured = { ...device, importable: false, configuration: "meter.yaml" };
    const inventory: CtInventory = {
      plan_id: "plan-1", source_sha256: "a".repeat(64),
      channels: Array.from({ length: 6 }, (_, index) => ({ channel: index + 1,
        name: index === 0 ? "Main A" : `CT${index + 1}`, raw_gain_ct: 5500, reporting_multiplier: 1,
        selected_model_id: "model", selection_verified_against_config: true, display_label: null, stored_selection_present: false,
        address: { channel: index + 1, board_index: 0, group_index: Math.floor(index / 3),
          phase: (["A", "B", "C"] as const)[index % 3]! } })),
      catalog: { presets: [{ model_id: "model", label: "Model", rated_current_a: 100,
        secondary: "50 mA", default_gain_ct: 5500, requires_burden_jumper_cut: false, notes: "Approved" }],
        source_repository: "CircuitSetup/repo", source_ref: "approved", schema_version: 1 },
    };
    const hass = makeHass({
      setup_status: { state: "device_discovered", devices: [configured], bound_device_id: configured.entry_id, configuration_authoritative: false },
      get_meter_configuration: meterResponse(),
      get_ct_inventory: inventory,
    });
    const callWS = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      operations.push(String(message.type).split("/").at(-1) ?? "");
      return callWS<T>(message);
    };
    const panel = await mount(hass);
    panel.showTopology({ addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: configured.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime project metadata" }] });
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=continue]")?.click();
    await tick(); await tick(); await panel.updateComplete;

    expect(operations).toContain("get_meter_configuration");
    expect(operations).not.toContain("get_ct_inventory");
    expect(operations).not.toContain("start_session");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Meter Settings");
    expect(text(panel)).not.toContain("That workflow step is not available for the selected meter.");
  });

  it("never substitutes restart verification for missing CT inventory", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    (panel as unknown as { configurationMode: string }).configurationMode = "helper_managed";
    panel.showState("ct"); await panel.updateComplete;

    expect(text(panel)).toContain("Circuits & CTs are not loaded");
    expect(text(panel)).not.toContain("Restart verification is not complete");
  });

  it("does not call the redundant CT inventory route after a full meter response", async () => {
    const configured = { ...device, importable: false, configuration: "meter.yaml" };
    const panel = await mount(makeHass({
      setup_status: { state: "device_discovered", devices: [configured], bound_device_id: configured.entry_id },
      get_meter_configuration: meterResponse(), get_ct_inventory: new Error("blocking catalog load"),
    }));
    panel.showTopology({ addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: configured.project_name,
      evidence: [{ source: "config_project", addon_count: 0, detail: "Configured meter" }] });
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=continue]")?.click();
    await tick(); await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="continue-meter-settings"]')?.click();
    await tick(); await panel.updateComplete;

    expect(text(panel)).not.toContain("CT inventory could not be loaded");
    expect(text(panel)).not.toContain("Configuration and runtime evidence disagree");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Circuits & CTs");
  });

  it("locks calibration-plan navigation while starting one session", async () => {
    let starts = 0;
    let resolveStart!: (value: unknown) => void;
    const start = new Promise<unknown>((resolve) => { resolveStart = resolve; });
    const setup = { state: "device_discovered", devices: [device], configuration_authoritative: false };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return setup as T;
        if (operation === "get_active_work") return { session: null, transaction: null, verified_calibration: null } as T;
        if (operation === "start_session") { starts += 1; return await start as T; }
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as { startSession(plan: "standard"): Promise<void> };
    (panel as unknown as { selectedDeviceId: string }).selectedDeviceId = device.entry_id;
    panel.showTopology({ addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime project metadata" }] });
    panel.showState("calibration-plan");
    await panel.updateComplete;
    const first = state.startSession("standard");
    const second = state.startSession("standard");
    await tick();

    expect(starts).toBe(1);
    await panel.updateComplete;
    expect(text(panel)).toContain("Loading calibration…");
    const setupButton = panel.shadowRoot?.querySelector<HTMLButtonElement>(".workflow .completed button");
    expect(setupButton?.disabled).toBe(true);
    setupButton?.click();
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Calibration — optional");

    resolveStart({ session_id: "native-session", device_id: "meter-1", state: "safety_required",
      safety_acknowledged: false, preflight: { issues: [], zeroed_roles: [] } });
    await Promise.all([first, second]); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Safety");
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".workflow .completed button")?.disabled).toBe(false);
  });

  it("requires an explicit bounded multiplier for runtime-only current calibration", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] };
    state.inventory = null;
    state.currentReferences = new Map([[1, 5]]);
    state.stabilityByTarget = new Map([["current:1", { target: "current", target_id: "1", stable: true,
      windows: [{ samples: [5, 5, 5], mean: 5, standard_deviation: 0, range_percent: 0 }] }]]);
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    (panel as unknown as { configurationMode: string }).configurationMode = "runtime_only";
    panel.showState("current"); await panel.updateComplete;
    const input = panel.shadowRoot?.querySelector<HTMLSelectElement>("[data-role=reporting-multiplier]");
    const calibrate = Array.from(panel.shadowRoot?.querySelectorAll<HTMLButtonElement>("button.primary") ?? [])
      .find((button) => button.textContent?.includes("Calibrate current"));
    expect(input).not.toBeNull();
    expect(calibrate?.disabled).toBe(true);
    input!.value = "2";
    input!.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    await panel.updateComplete;
    const enabled = Array.from(panel.shadowRoot?.querySelectorAll<HTMLButtonElement>("button.primary") ?? [])
      .find((button) => button.textContent?.includes("Calibrate current"));
    expect(enabled?.disabled).toBe(false);
  });

  it("shows six visibly numbered CT rows and the exact board range", async () => {
    const panel = await mount(
      makeHass({ setup_status: { state: "device_discovered", devices: [device] } }),
    );
    (panel as unknown as { configurationMode: string; legacyChoice: string }).configurationMode = "helper_managed";
    panel.showInventory({
      plan_id: "plan-1",
      source_sha256: "a".repeat(64),
      channels: Array.from({ length: 42 }, (_, index) => ({
        channel: index + 1,
        name: `CT${index + 1}`,
        raw_gain_ct: index === 3 ? 27518 : 5500,
        reporting_multiplier: 1,
        selected_model_id: index === 3 ? null : "cs-ct-200a",
        selection_verified_against_config: false,
        display_label: null,
        stored_selection_present: false,
        address: {
          channel: index + 1,
          board_index: Math.floor(index / 6),
          group_index: Math.floor((index % 6) / 3),
          phase: (["A", "B", "C"] as const)[index % 3]!,
        },
      })),
      catalog: {
        presets: [
          {
            model_id: "cs-ct-200a",
            label: "CS-CT-200A-333mV",
            rated_current_a: 200,
            secondary: "333 mV @ 200 A",
            default_gain_ct: 5500,
            requires_burden_jumper_cut: false,
            notes: "Use burden at least 1 VA.",
          },
        ],
        source_repository: "CircuitSetup/Expandable-6-Channel-ESP32-Energy-Meter",
        source_ref: "approved",
        schema_version: 1,
      },
    });
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelectorAll("[data-board-tab]")).toHaveLength(7);
    const tabs = panel.shadowRoot?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    expect(tabs?.[0]?.getAttribute("aria-controls")).toBe("board-panel");
    expect(tabs?.[0]?.getAttribute("tabindex")).toBe("0");
    expect(tabs?.[1]?.getAttribute("tabindex")).toBe("-1");
    expect(panel.shadowRoot?.querySelector('[role="tabpanel"]')?.getAttribute("aria-labelledby")).toBe("board-tab-0");
    expect(panel.shadowRoot?.querySelectorAll("[data-ct-row]")).toHaveLength(6);
    expect(panel.shadowRoot?.querySelectorAll("[data-group-nav]")).toHaveLength(0);
    expect(Array.from(panel.shadowRoot?.querySelectorAll(".ct-index") ?? [], (item) => item.textContent))
      .toEqual(["CT1", "CT2", "CT3", "CT4", "CT5", "CT6"]);
    expect(panel.shadowRoot?.querySelector(".row-count")?.textContent?.replace(/\s+/g, " ").trim()).toBe("Showing 1–6 of 42 CTs");
    expect(text(panel)).toContain("Choose model");
    expect(panel.shadowRoot?.querySelector<HTMLSelectElement>('select[aria-label="CT2 model"]')?.value).toBe("cs-ct-200a");

    tabs?.[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    await panel.updateComplete;
    expect(tabs?.[1]?.getAttribute("aria-selected")).toBe("true");
    expect(panel.shadowRoot?.activeElement).toBe(tabs?.[1]);

    panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-board-tab="6"]')?.click();
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelectorAll("[data-ct-row]")).toHaveLength(6);
    expect(Array.from(panel.shadowRoot?.querySelectorAll(".ct-index") ?? [], (item) => item.textContent))
      .toEqual(["CT37", "CT38", "CT39", "CT40", "CT41", "CT42"]);
    expect(panel.shadowRoot?.querySelector(".row-count")?.textContent?.replace(/\s+/g, " ").trim()).toBe("Showing 37–42 of 42 CTs");
  });

  it("reloads a stale CT preview while preserving the reviewed draft", async () => {
    const stale = Object.assign(new Error("expired"), { code: "stale_confirmation" });
    const fresh = {
      plan_id: "fresh-plan",
      source_sha256: "b".repeat(64),
      channels: Array.from({ length: 6 }, (_, index) => ({
        channel: index + 1,
        name: `CT${index + 1}`,
        raw_gain_ct: 27518,
        reporting_multiplier: 1,
        selected_model_id: null,
        selection_verified_against_config: false,
        display_label: null,
        stored_selection_present: false,
        address: { channel: index + 1, board_index: 0, group_index: index < 3 ? 0 : 1,
          phase: (["A", "B", "C"] as const)[index % 3] },
      })),
      catalog: {
        presets: [{
          model_id: "cs-ct-200a", label: "CS-CT-200A-333mV", rated_current_a: 200,
          secondary: "333 mV @ 200 A", default_gain_ct: 5500,
          requires_burden_jumper_cut: false, notes: "Use burden at least 1 VA.",
        }],
        source_repository: "CircuitSetup/Expandable-6-Channel-ESP32-Energy-Meter",
        source_ref: "approved", schema_version: 1,
      },
    };
    const hass = makeHass({
      setup_status: { state: "device_discovered", devices: [device] },
      preview_ct_config: stale,
      get_ct_inventory: fresh,
    });
    const panel = await mount(hass);
    (panel as unknown as { selectedDeviceId: string }).selectedDeviceId = device.entry_id;
    (panel as unknown as { configurationMode: string }).configurationMode = "helper_managed";
    panel.showInventory({
      plan_id: "expired-plan",
      source_sha256: "a".repeat(64),
      channels: [{
        channel: 1,
        name: "CT1",
        raw_gain_ct: 27518,
        reporting_multiplier: 1,
        selected_model_id: null,
        selection_verified_against_config: false,
        display_label: null,
        stored_selection_present: false,
        address: { channel: 1, board_index: 0, group_index: 0, phase: "A" },
      }],
      catalog: {
        presets: [{
          model_id: "cs-ct-200a",
          label: "CS-CT-200A-333mV",
          rated_current_a: 200,
          secondary: "333 mV @ 200 A",
          default_gain_ct: 5500,
          requires_burden_jumper_cut: false,
          notes: "Use burden at least 1 VA.",
        }],
        source_repository: "CircuitSetup/Expandable-6-Channel-ESP32-Energy-Meter",
        source_ref: "approved",
        schema_version: 1,
      },
    });
    await panel.updateComplete;
    const model = panel.shadowRoot?.querySelector<HTMLSelectElement>('select[aria-label="CT1 model"]');
    if (model) {
      model.value = "cs-ct-200a";
      model.dispatchEvent(new Event("change"));
    }
    await panel.updateComplete;
    const state = panel as unknown as { reviewChanges(): Promise<void> };
    await state.reviewChanges();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("[role=alert]")).toBeNull();
    expect(text(panel)).toContain("Circuits & CTs");
    expect(text(panel)).toContain("Live CT data reloaded");
    expect(panel.shadowRoot?.querySelector<HTMLSelectElement>('select[aria-label="CT1 model"]')?.value)
      .toBe("cs-ct-200a");
  });

  it.each(["standard", "two_voltages"])("uses meter-wide native voltage references for %s without editable source", async (layout) => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown> & {
      voltageReferenceIds(): string[];
      voltageReferenceComplete(id: string): boolean;
      checkStability(target: "voltage"): Promise<void>;
      calibrate(target: "voltage"): Promise<void>;
    };
    const groups = Array.from({ length: 14 }, (_, index) => index < 2 ? `main_${index + 1}` : `addon${Math.floor(index / 2)}_${index % 2 + 1}`);
    const ids = layout === "two_voltages" ? ["main", "secondary"] : ["main"];
    const ownedGroups = (id: string) => groups.filter((_, index) => layout !== "two_voltages" || index % 2 === (id === "secondary" ? 1 : 0));
    const check = vi.fn(async (_session: string, _target: string, id: string) => ({ target: "voltage", target_id: id, stable: true, windows: [] }));
    const calibrate = vi.fn(async (_session: string, id: string) => ownedGroups(id).map((group_key) => ({ state: "applied_pending_restart_verification", group_key })));
    state.api = { checkStability: check, calibrateVoltage: calibrate };
    state.topology = { addon_count: 6, board_count: 7, ct_count: 42, group_count: 14,
      connection_type: "wifi", voltage_layout: layout, project_name: device.project_name, evidence: [] };
    state.configurationMode = "runtime_only";
    state.meterSettingsDraft = null;
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", calibration_plan: "standard",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
    state.voltageReferences = new Map(ids.map((id) => [id, 120]));
    state.board = 6;
    expect(state.voltageReferenceIds()).toEqual(ids);
    await state.checkStability("voltage");
    await state.calibrate("voltage");
    expect(check.mock.calls.map((call) => call[2])).toEqual(ids);
    expect(calibrate.mock.calls.map((call) => call[1])).toEqual(ids);
    ids.forEach((id) => expect(state.voltageReferenceComplete(id)).toBe(true));
    state.board = 0;
    expect(state.voltageReferenceIds()).toEqual(ids);
    await state.calibrate("voltage");
    expect(calibrate).toHaveBeenCalledTimes(ids.length);
  });

  it("calibrates selected voltage references with schema-valid one-reference requests", async () => {
    const targets: string[] = [];
    const calibrated: string[] = [];
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "device_discovered", devices: [{ ...device, configuration: "meter.yaml", importable: false }] } as T;
        if (operation === "check_stability") {
          const targetId = message.target_id as string;
          targets.push(targetId);
          return { target: "voltage", target_id: targetId, stable: true,
            windows: Array.from({ length: 3 }, () => ({ samples: [120], mean: 120,
              standard_deviation: 0, range_percent: 0 })) } as T;
        }
        if (operation === "calibrate_voltage") {
          const referenceId = message.reference_id as string;
          calibrated.push(referenceId);
          const groups = referenceId === "main" ? ["main_1", "main_2"] : ["addon1_1", "addon1_2"];
          return groups.map((group_key, index) => ({ state: "indeterminate", group_key, phase: null,
            changed_channels: [index * 3 + 1, index * 3 + 2, index * 3 + 3], iteration: 1,
            before_values: [120, 120, 120], after_values: [], error_percent_values: [], gain_evidence: null,
            restore_evidence: null, retry_allowed: false })) as T;
        }
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & {
      voltageGroupKeys(): string[];
    };
    state.session = { session_id: "session", device_id: "meter-1", state: "ready",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] },
      calibration_sources: { meter_main1: "flash", meter_main2: "configuration",
        addon1_1: "flash", addon1_2: "configuration" } };
    state.voltageReferences = new Map([["main", 120], ["secondary", 121]]);
    state.topology = { addon_count: 1, board_count: 2, ct_count: 12, group_count: 4,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 1, detail: "Runtime identity" }] };
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("voltage");
    await panel.updateComplete;

    expect(text(panel)).toContain("Calibrate Voltage");
    expect(text(panel)).not.toContain("Calibrate shared voltage");
    state.meterSettingsDraft = { electrical_system: "split_phase_120_240", line_frequency_hz: 60, authoritative: true,
      voltage_references: [{ reference_id: "main", group_keys: ["main_1", "main_2"] }], warnings: [] };
    expect(state.voltageGroupKeys()).toEqual(["main_1", "main_2"]);
    expect(panel.shadowRoot?.querySelectorAll('[data-voltage-board]')).toHaveLength(2);
    const progress = panel.shadowRoot?.querySelector(".progress-steps");
    const progressItems = [...panel.shadowRoot?.querySelectorAll(".progress-steps li") ?? []];
    expect(progressItems.map((item) => item.textContent?.trim())).toEqual([
      "1Set reference", "2Check stability", "3Run calibration", "4Verify gain",
    ]);
    expect(progressItems.filter((item) => item.classList.contains("active"))
      .map((item) => item.textContent?.trim())).toEqual(["2Check stability"]);
    expect(progressItems[2]?.classList.contains("pending")).toBe(true);
    const reference = panel.shadowRoot?.querySelector(".reference-block input");
    expect(Boolean(progress && reference
      && (progress.compareDocumentPosition(reference) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    expect(reference?.closest(".reference-block")?.querySelector("button.primary")).toBeNull();
    const actions = panel.shadowRoot?.querySelector(".calibration-actions");
    const check = actions?.querySelector<HTMLButtonElement>("button.secondary");
    expect([...actions?.querySelectorAll("button") ?? []].map((button) => button.textContent?.trim()))
      .toEqual(["Check stability", "Calibrate voltage"]);
    check?.click();
    check?.click();
    await tick(); await panel.updateComplete;
    expect(targets).toEqual(["main"]);
    expect(text(panel)).toContain("Loaded voltage data for the selected reference.");
    panel.shadowRoot?.querySelector<HTMLButtonElement>(".calibration-step button.primary")?.click();
    await expect.poll(() => calibrated).toEqual(["main"]);
    await panel.updateComplete;

    state.board = 1;
    state.topology = { ...(state.topology as object), voltage_layout: "two_voltages" };
    panel.requestUpdate();
    await panel.updateComplete;
    expect(state.voltageGroupKeys()).toEqual(["addon1_1", "addon1_2"]);
    expect(panel.shadowRoot?.querySelectorAll(".reference-block input")).toHaveLength(2);
    expect(text(panel)).toContain("Saved flash");
    expect(text(panel)).toContain("Configuration");
  });

  it("shows both voltage-chip results once and confirms board completion", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const result = (groupKey: string, instanceId: string, firstChannel: number) => ({
      state: "applied_pending_restart_verification", group_key: groupKey, phase: null,
      changed_channels: [firstChannel, firstChannel + 1, firstChannel + 2], iteration: 1,
      before_values: [120, 120, 120], after_values: [122.4, 122.4, 122.4], error_percent_values: [0, 0, 0],
      gain_evidence: { outcome: "success", instance_id: instanceId, operation_sequence: 1,
        phases: ["A", "B", "C"].map((phase, index) => ({ phase, measured_voltage: 122.3 + index / 100,
          measured_current: 0, reference_voltage: 122.4, reference_current: 0,
          old_voltage_gain: 7585 + index, new_voltage_gain: 7591 + index,
          old_current_gain: 11143, new_current_gain: 11143 })), flash_saved: true },
      restore_evidence: { reference: "zeroed" }, retry_allowed: false,
    });
    const state = panel as unknown as Record<string, unknown>;
    state.session = { session_id: "session", device_id: "meter-1", state: "applied_pending_restart_verification",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] },
      calibration_sources: { meter_main1: "flash", meter_main2: "flash" }, has_pending_calibration: true };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name, evidence: [] };
    state.voltageReferences = new Map([["main", 122.4]]);
    state.calibrationByTarget = new Map([
      ["voltage:main_1", result("main_1", "meter_main1", 1)],
      ["voltage:main_2", result("main_2", "meter_main2", 4)],
    ]);

    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("voltage");
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelectorAll('[aria-label="Calibration evidence"]')).toHaveLength(2);
    expect(text(panel)).toContain("Gain evidence · meter_main1");
    expect(text(panel)).toContain("Gain evidence · meter_main2");
    expect(text(panel)).toContain("Voltage calibration complete for Main Board");
    expect(text(panel)).toContain("Voltage calibrated this session");
    expect(panel.shadowRoot?.querySelector('[aria-label="Calibration evidence"] details')?.textContent).toContain("Backend state");
  });

  it("keeps the installed slow-interval calibration warning visible after CT inventory loads", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.meterSettingsDraft = { electrical_system: "split_phase_120_240", line_frequency_hz: 60, authoritative: true,
      update_interval_s: 30, voltage_references: [{ reference_id: "main", group_keys: ["main_1", "main_2"] }],
      warnings: ["slow_interval_extends_calibration"] };
    state.inventory = { plan_id: "plan-1", source_sha256: "a".repeat(64), channels: [], catalog: { presets: [], source_repository: "repo", source_ref: "ref", schema_version: 1 } };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2, connection_type: "wifi",
      voltage_layout: "two_groups", project_name: device.project_name, evidence: [] };
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    (panel as unknown as { configurationMode: string }).configurationMode = "runtime_only";
    panel.showState("voltage");
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector('.warning-band[role="status"]')?.textContent).toContain("30-second update interval");
  });

  it("separates active flash source from current calibration completion", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.session = { session_id: "session", device_id: "meter-1", state: "applied_pending_restart_verification",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] },
      calibration_sources: { meter_main1: "flash", meter_main2: "flash" }, has_pending_calibration: true };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name, evidence: [] };
    state.inventory = { channels: Array.from({ length: 6 }, (_, index) => ({ channel: index + 1,
      reporting_multiplier: 1 })) };
    state.calibrationByTarget = new Map([["voltage:main_1", { state: "applied_pending_restart_verification",
      group_key: "main_1", phase: null, changed_channels: [1, 2, 3], iteration: 1,
      before_values: [], after_values: [], error_percent_values: [],
      gain_evidence: { instance_id: "meter_main1", flash_saved: true }, restore_evidence: null, retry_allowed: false }]]);

    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("current");
    await panel.updateComplete;

    const sourceRows = [...panel.shadowRoot?.querySelectorAll(".calibration-source tbody tr") ?? []]
      .map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent?.trim()).join(" "));
    expect(sourceRows).toEqual([
      "meter_main1 Saved flash No",
      "meter_main2 Saved flash No",
    ]);
    expect(text(panel)).toContain("Current calibrated this session");
    expect(text(panel)).not.toContain("Current calibration complete");
    expect(panel.shadowRoot?.querySelector("details[open]")).toBeNull();
  });

  it("requires both voltage chips or explicit skip without discarding completed gains", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    const completed = new Map([
      ["voltage:main_1", { state: "applied_pending_restart_verification",
        group_key: "main_1", phase: null, changed_channels: [1, 2, 3], iteration: 1,
        before_values: [], after_values: [], error_percent_values: [], gain_evidence: null,
        restore_evidence: null, retry_allowed: false }],
    ]);
    state.session = { session_id: "session", device_id: "meter-1", state: "applied_pending_restart_verification",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, calibration_sources: {},
      has_pending_calibration: true };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name, evidence: [] };
    state.inventory = { channels: Array.from({ length: 6 }, (_, index) => ({ channel: index + 1,
      reporting_multiplier: 1 })) };
    state.calibrationByTarget = completed;

    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("voltage"); await panel.updateComplete;
    let footer = [...panel.shadowRoot?.querySelectorAll<HTMLButtonElement>(".action-footer button") ?? []];
    expect(footer.map((button) => button.textContent?.trim())).toEqual(["Back", "Keep remaining gains and continue"]);
    expect(footer[1]?.disabled).toBe(false);
    footer[1]?.click(); await panel.updateComplete;
    expect(state.voltageSkipped).toBe(true);
    expect(state.calibrationByTarget).toBe(completed);

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Current");
    footer = [...panel.shadowRoot?.querySelectorAll<HTMLButtonElement>(".action-footer button") ?? []];
    expect(footer.map((button) => button.textContent?.trim())).toEqual(["Back", "Keep existing current calibration"]);
    footer[1]?.click(); await panel.updateComplete;
    expect(state.currentSkipped).toBe(true);
    expect(state.calibrationByTarget).toBe(completed);
    await tick(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Restart");
  });

  it("renders only the applicable phases for a new install", async () => {
    const panel = await mount(makeHass({ setup_status: newInstallScenario.setup }));
    const steps = [...panel.shadowRoot?.querySelectorAll("nav ol li") ?? []].map((item) => item.textContent?.trim());

    expect(steps).not.toHaveLength(10);
    expect(panel.shadowRoot?.querySelector(".mobile-progress")?.textContent).not.toContain("of 10");
  });

  it("blocks keeping a failed voltage run while preserving successful gains", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.configurationMode = "runtime_only";
    state.calibrationPlan = "standard";
    state.session = { session_id: "session", device_id: device.entry_id, state: "applied_pending_restart_verification", safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, has_pending_calibration: true };
    state.topology = meterResponse().topology;
    const completed = { state: "applied_pending_restart_verification", group_key: "main_1", phase: null, changed_channels: [1, 2, 3], iteration: 1, before_values: [], after_values: [], error_percent_values: [], gain_evidence: null, restore_evidence: null, retry_allowed: false };
    const results = new Map([["voltage:main_1", completed], ["voltage:main_2", { ...completed, state: "result_outside_tolerance", group_key: "main_2", changed_channels: [], retry_allowed: true }]]);
    state.calibrationByTarget = results;
    panel.showState("voltage"); await panel.updateComplete;
    await openCircuitsForTest(panel);
    const continueButton = panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary");
    expect(continueButton?.disabled).toBe(true);
    continueButton?.click(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Voltage");
    expect(state.calibrationByTarget).toBe(results);
    expect(text(panel)).toContain("Retry voltage calibration");
  });

  it("keeps Install Configuration active until verified, then advances without a phase regression", async () => {
    const panel = await mount(makeHass({ setup_status: activeConfigurationTransactionScenario.setup }));
    const state = panel as unknown as Record<string, unknown> & { step: string; transaction: unknown };
    state.transaction = activeConfigurationTransactionScenario.transaction;
    (panel as unknown as { configurationMode: string }).configurationMode = "helper_managed";
    panel.showState("install-configuration"); await panel.updateComplete;
    const activeInstall = panel.shadowRoot?.querySelector("nav li.current")?.textContent;
    expect(activeInstall).toContain("Review and install");
    state.transaction = { ...(activeConfigurationTransactionScenario.transaction as object), state: "verified", full_meter_configuration_verified: true };
    state.calibrationPlan = "standard";
    panel.showState("safety"); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("nav li.current")?.textContent).toContain("Calibrate");
    expect(Number(panel.shadowRoot?.querySelector("nav li.current .number")?.textContent)).toBeGreaterThanOrEqual(Number((activeInstall ?? "0").match(/\d+/)?.[0] ?? 0));
  });

  it("uses Save Calibration as the active handoff phase", async () => {
    const panel = await mount(makeHass({ setup_status: activeCalibrationHandoffScenario.setup }));
    const state = panel as unknown as Record<string, unknown>;
    state.session = activeCalibrationHandoffScenario.session;
    state.transaction = activeCalibrationHandoffScenario.transaction;
    state.restartResult = activeCalibrationHandoffScenario.restartVerification;
    state.transactionPurpose = "save_calibration";
    panel.showState("save-calibration"); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("nav li.current")?.textContent).toContain("Calibrate");
    expect(panel.shadowRoot?.querySelector("nav li.current")?.textContent).not.toContain("Flash & Verify");
  });

  it("uses the compact Device, Calibration, Complete phases for runtime-only work", async () => {
    const panel = await mount(makeHass({ setup_status: runtimeOnlyScenario.setup }));
    (panel as unknown as { configurationMode: string }).configurationMode = "runtime_only";
    panel.showState("calibration-plan");
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.requestUpdate(); await panel.updateComplete;
    const steps = [...panel.shadowRoot?.querySelectorAll('nav[aria-label="Setup progress"] ol li') ?? []].map((item) => item.textContent?.trim());
    expect(steps).toEqual(expect.arrayContaining([expect.stringContaining("Choose another meter"), expect.stringContaining("Calibrate"), expect.stringContaining("Done")]));
    expect(steps).toHaveLength(3);
  });

  it("does not complete current calibration while enabled channels remain unresolved", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    const configuration = meterResponse();
    state.session = { session_id: "session", device_id: device.entry_id, state: "applied_pending_restart_verification",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, has_pending_calibration: true };
    state.topology = configuration.topology;
    state.inventory = configuration;
    state.calibrationByTarget = new Map([["current:1", { state: "applied_pending_restart_verification",
      group_key: "main_1", phase: null, changed_channels: [1], iteration: 1,
      before_values: [5500], after_values: [5600], error_percent_values: [0.4],
      gain_evidence: null, restore_evidence: null, retry_allowed: false }]]);

    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("current"); await panel.updateComplete;

    await openCircuitsForTest(panel);
    const continueButton = [...panel.shadowRoot?.querySelectorAll<HTMLButtonElement>(".action-footer button") ?? []]
      .find((button) => button.classList.contains("primary"));
    expect(continueButton?.disabled).toBe(false);
    expect(continueButton?.textContent).toContain("Keep remaining gains and continue");
    expect(state.currentSkipped).toBe(false);
  });

  it("allows calibration-only current completion after every runtime channel succeeds", async () => {
    const panel = await mount(makeHass({ setup_status: runtimeOnlyScenario.setup }));
    const state = panel as unknown as Record<string, unknown>;
    state.configurationMode = "runtime_only";
    state.topology = meterResponse().topology;
    state.inventory = null;
    state.meterConfiguration = null;
    state.reportingMultiplier = 1;
    state.session = { session_id: "session", device_id: device.entry_id, state: "applied_pending_restart_verification",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, has_pending_calibration: true };
    const results = new Map(Array.from({ length: 5 }, (_, index) => [`current:${index + 1}`, {
      state: "applied_pending_restart_verification", group_key: "main_1", phase: null,
      changed_channels: [index + 1], iteration: 1, before_values: [5], after_values: [5],
      error_percent_values: [0], gain_evidence: null, restore_evidence: null, retry_allowed: false,
    }]));
    state.calibrationByTarget = results;
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("current"); await panel.updateComplete;
    await openCircuitsForTest(panel);
    const continueButton = () => [...panel.shadowRoot!.querySelectorAll<HTMLButtonElement>(".action-footer button")]
      .find((button) => button.classList.contains("primary"))!;
    expect(continueButton().disabled).toBe(false);
    expect(continueButton().textContent).toContain("Keep remaining gains and continue");
    results.set("current:6", { ...results.get("current:5")!, changed_channels: [6] });
    panel.requestUpdate(); await panel.updateComplete;
    expect(continueButton().disabled).toBe(false);
    expect(continueButton().textContent?.trim()).toBe("Continue");
    expect(state.currentSkipped).toBe(false);
  });

  it("allows current completion only after every enabled target is calibrated", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    const complete = (channel: number) => ({ state: "applied_pending_restart_verification", group_key: "main_1", phase: null,
      changed_channels: [channel], iteration: 1, before_values: [5], after_values: [5], error_percent_values: [0],
      gain_evidence: null, restore_evidence: null, retry_allowed: false });
    state.session = { session_id: "session", device_id: device.entry_id, state: "applied_pending_restart_verification",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, has_pending_calibration: true };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 2, group_count: 1,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name, evidence: [] };
    state.meterConfiguration = { configuration: { channels: [{ channel: 1, enabled: true }, { channel: 2, enabled: true }] } };
    state.calibrationByTarget = new Map([["current:1", complete(1)], ["current:2", complete(2)]]);

    expect((state as unknown as { hasCompletedCalibration(target: "current"): boolean })
      .hasCompletedCalibration("current")).toBe(true);
  });

  it("keeps topology review inline on Setup Device", async () => {
    let resolveTopology!: (value: unknown) => void;
    const pending = new Promise<unknown>((resolve) => { resolveTopology = resolve; });
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "device_discovered", devices: [{ ...device, configuration: "meter.yaml", importable: false }] } as T;
        if (operation === "get_topology") return await pending as T;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const configure = panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=configure-device]");
    configure?.click();
    await tick(); await panel.updateComplete;

    expect(configure?.disabled).toBe(true);
    expect(configure?.textContent).toContain("Loading meter");

    resolveTopology({ addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] });
    await tick(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
    const summary = panel.shadowRoot?.querySelector<HTMLElement>(".step-content > .info-band");
    expect(summary?.textContent).toContain("Detected 1 boards and 6 CTs on wifi.");
    expect(summary?.textContent).toContain("Hardware evidence agrees.");
    expect(summary?.textContent).not.toContain(device.project_name);
    const details = panel.shadowRoot?.querySelector(".evidence-table")?.closest("details");
    expect(details?.open).toBe(false);
    expect(details?.firstElementChild?.localName).toBe("summary");
    expect(details?.firstElementChild?.textContent).toBe("Technical details");
    expect(details?.querySelector(".evidence-table")).not.toBeNull();
    expect(panel.shadowRoot?.querySelector("[data-action=continue]")).not.toBeNull();
  });

  it("clears inline topology and mismatch errors when Back is clicked", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    panel.showTopology({ addon_count: 0, board_count: 1, ct_count: 5, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] });
    await panel.updateComplete;

    [...panel.shadowRoot?.querySelectorAll<HTMLButtonElement>("button") ?? []]
      .find((button) => button.textContent?.trim() === "Back")?.click();
    await panel.updateComplete;

    expect(text(panel)).not.toContain("Topology evidence");
    expect(panel.shadowRoot?.querySelector("[role=alert]")).toBeNull();
  });

  it("shows stale handle guidance when configuring a changed device", async () => {
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "device_discovered", devices: [{ ...device, configuration: "meter.yaml", importable: false }] } as T;
        if (operation === "get_topology") throw Object.assign(new Error("stale"), { code: "stale_handle" });
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=configure-device]")?.click();
    await tick(); await panel.updateComplete;

    expect(text(panel)).toContain("The selected device changed or is no longer available. Rescan and try again.");
    expect(text(panel)).not.toContain("This confirmation expired");
  });

  it("skips gain calibration and completes the unchanged session without a restart", async () => {
    const sent: Array<Record<string, unknown>> = [];
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        sent.push(message);
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "device_discovered", devices: [device] } as T;
        if (operation === "complete_calibration_without_changes") return { session_id: "session", device_id: "meter-1", state: "verified",
          safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, entity_role_counts: {}, calibration_sources: {},
          offset_capability: { status: "unavailable", repair_reason: null }, offset_disposition: "skipped",
          offset_boards: [{ board_index: 0, stages: [{ stage: 1, state: "skipped" }, { stage: 2, state: "skipped" }] }],
          has_pending_calibration: false } as T;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown>;
    state.session = { session_id: "session", device_id: "meter-1", state: "ready",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, calibration_sources: {},
      has_pending_calibration: false };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name, evidence: [] };
    state.inventory = { plan_id: "plan", source_sha256: "a".repeat(64), channels: [],
      catalog: { presets: [], source_repository: "CircuitSetup/repo", source_ref: "approved", schema_version: 1 } };

    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("voltage");
    await panel.updateComplete;
    const voltageSkip = [...panel.shadowRoot?.querySelectorAll<HTMLButtonElement>(".action-footer button") ?? []]
      .find((button) => button.textContent?.includes("Keep existing voltage calibration"));
    expect(voltageSkip).toBeDefined();
    voltageSkip?.click();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Current");
    const currentSkip = [...panel.shadowRoot?.querySelectorAll<HTMLButtonElement>(".action-footer button") ?? []]
      .find((button) => button.textContent?.includes("Keep existing current calibration"));
    expect(currentSkip).toBeDefined();
    currentSkip?.click();
    await panel.updateComplete;
    await tick();
    await panel.updateComplete;

    expect(sent.filter((message) => String(message.type).endsWith("complete_calibration_without_changes"))).toHaveLength(1);
    expect(sent.filter((message) => String(message.type).endsWith("cancel_session"))).toHaveLength(0);
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Setup complete");
    expect(text(panel)).toContain("Completed without calibration changes");
  });

  it("shows one three-CT group and skips blank current references", async () => {
    const sent: Array<Record<string, unknown>> = [];
    const panel = await mount({
      callWS: async <T>(message: Record<string, unknown>) => {
        sent.push(message);
        return (String(message.type).endsWith("/setup_status")
          ? { state: "device_discovered", devices: [device] } : {}) as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    });
    const state = panel as unknown as Record<string, unknown>;
    state.session = { session_id: "session", device_id: "meter-1", state: "ready",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, calibration_sources: {} };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name, evidence: [] };
    state.inventory = { channels: Array.from({ length: 6 }, (_, index) => ({ channel: index + 1,
      reporting_multiplier: 1 })) };
    state.currentReferences = new Map([[1, 5], [3, 7]]);
    const live = (targetId: string) => ({ target: "current", target_id: targetId, stable: true,
      windows: [{ samples: [5], mean: 5, standard_deviation: 0, range_percent: 0 }] });
    state.stabilityByTarget = new Map([["current:1", live("1")], ["current:3", live("3")]]);
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "standard";
    panel.showState("current");
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelectorAll('[data-current-reference]')).toHaveLength(3);
    expect(text(panel)).toContain("CT1");
    expect(text(panel)).toContain("CT3");
    expect(text(panel)).not.toContain("CT4 reference");
    panel.shadowRoot?.querySelector<HTMLButtonElement>("button.primary")?.click();
    await tick();
    expect(sent.find((message) => String(message.type).endsWith("calibrate_current"))?.references)
      .toEqual([{ channel: 1, reference: 5, reporting_multiplier: 1 },
        { channel: 3, reference: 7, reporting_multiplier: 1 }]);
  });

  it("renders review, safety, voltage, current, restart, summary, recovery, and technical states", async () => {
    const panel = await mount(
      makeHass({ setup_status: { state: "device_discovered", devices: [device] } }),
    );
    const host = document.createElement("div");
    const noop = () => undefined;
    render(buildInstallStep({ purpose: "install_configuration", status: null }, { apply: noop, compile: noop, install: noop, rollback: noop, back: noop, continueFlow: noop }), host);
    expect(host.textContent).toContain("No active review");
    const state = panel as unknown as Record<string, unknown>;
    state.configurationMode = "helper_managed";
    state.calibrationPlan = "full";
    state.session = { session_id: "session", device_id: device.entry_id, state: "ready", has_pending_calibration: true, safety_acknowledged: false, preflight: { issues: [], zeroed_roles: [] } };
    for (const [step, required] of [
      ["safety", ["Safety", "acknowledge", "Cancel session"]],
      ["voltage", ["Voltage", "reference", "check stability"]],
      ["current", ["Current", "calibration"]],
      ["restart", ["Restart", "restart verification"]],
      ["summary", ["Setup complete", "Calibration authority", "Technical details"]],
    ] as const) {
      panel.showState(step);
      await panel.updateComplete;
      for (const copy of required) expect(text(panel).toLowerCase()).toContain(copy.toLowerCase());
    }
    panel.showRecovery("calibration_outcome_indeterminate");
    await panel.updateComplete;
    expect(text(panel)).toContain("Reconnect and inspect");
    panel.showRecovery("restart_failed");
    await panel.updateComplete;
    expect(text(panel).toLowerCase()).toContain("rollback");
    expect(panel.shadowRoot?.querySelector("details")).not.toBeNull();
  });

  it("exposes mobile and reduced-motion contracts without horizontal page scrolling", async () => {
    const panel = await mount(
      makeHass({ setup_status: { state: "no_device", devices: [] } }),
    );
    const style = panel.shadowRoot?.querySelector("style")?.textContent ?? "";
    expect(style).toContain("prefers-reduced-motion: reduce");
    expect(style).toContain("min-height: 44px");
    expect(style).toContain("overflow-x: hidden");
    expect(style).toContain("@media (max-width: 720px)");
  });

  it("inherits Home Assistant typography and theme colors", () => {
    const cssText = panelStyles.cssText;
    expect(cssText).toContain("font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif)");
    expect(cssText).toContain("font-size: var(--ha-font-size-m, 14px)");
    expect(cssText).toContain("font-size: var(--ha-font-size-s, 13px)");
    expect(cssText).toContain("line-height: var(--ha-line-height-condensed, 1.3)");
    expect(cssText).toContain("--accent: var(--primary-color, #00639b)");
    expect(cssText).toContain("--surface: var(--ha-card-background, var(--card-background-color, #fff))");
    expect(cssText).toContain("--border: var(--divider-color, #e0e0e0)");
    expect(cssText).toContain("background: var(--primary-background-color, #fafafa)");
    expect(cssText).not.toContain("--navy:");
    expect(cssText).not.toContain("--orange:");
    expect(contrastRatio("#ffffff", "#00639b")).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps required Custom Gain visible and requires burden acknowledgement", async () => {
    const inventory: CtInventory = {
      plan_id: "plan-1", source_sha256: "a".repeat(64),
      channels: [{ channel: 1, name: "CT1", raw_gain_ct: 5500, reporting_multiplier: 1,
        selected_model_id: "preset-burden", selection_verified_against_config: true,
        display_label: null, stored_selection_present: false,
        address: { channel: 1, board_index: 0, group_index: 0, phase: "A" } }],
      catalog: { presets: [{ model_id: "preset-burden", label: "Burden model", rated_current_a: 100,
        secondary: "50 mA", default_gain_ct: 5500, requires_burden_jumper_cut: true, notes: "Cut jumper" }],
        source_repository: "CircuitSetup/repo", source_ref: "approved", schema_version: 1 },
    };
    const custom = new Map<number, CtDraft>([[1, { name: "Workshop", modelId: "custom", multiplier: 2,
      customGainCt: 32000, burdenAcknowledged: true, expanded: true }]]);
    expect(changesFromDrafts(inventory, custom)).toEqual([{ channel: 1, name: "Workshop", model_id: "custom",
      reporting_multiplier: 2, custom_gain_ct: 32000, custom_label: "Workshop", burden_output_acknowledged: true }]);
    custom.set(1, { ...custom.get(1)!, modelId: "preset-burden", burdenAcknowledged: false });
    expect(changesFromDrafts(inventory, custom)).toEqual([{ channel: 1, name: "Workshop", model_id: "preset-burden",
      reporting_multiplier: 2, burden_output_acknowledged: false }]);
    custom.set(1, { ...custom.get(1)!, burdenAcknowledged: true });
    expect(changesFromDrafts(inventory, custom)[0]?.burden_output_acknowledged).toBe(true);

    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    (panel as unknown as { configurationMode: string; legacyChoice: string }).configurationMode = "helper_managed";
    panel.showInventory(inventory);
    await panel.updateComplete;
    const model = panel.shadowRoot?.querySelector<HTMLSelectElement>('[aria-label="CT1 model"]');
    if (model) { model.value = "custom"; model.dispatchEvent(new Event("change")); }
    await panel.updateComplete;
    expect([...model?.options ?? []].map((option) => option.textContent?.trim())).toContain("Custom Gain");
    expect(panel.shadowRoot?.querySelector('[aria-label="CT1 custom gain"]')).not.toBeNull();
    expect(panel.shadowRoot?.querySelector('[aria-label="CT1 custom label"]')).toBeNull();
    expect(panel.shadowRoot?.querySelector('[aria-label="CT1 technical details"]')).toBeNull();
    expect(panel.shadowRoot?.querySelector('[aria-label="CT1 burden output acknowledgement"]')).not.toBeNull();
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary")?.disabled).toBe(true);
    const gain = panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="CT1 custom gain"]');
    const burden = panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="CT1 burden output acknowledgement"]');
    if (gain) { gain.value = "32000"; gain.dispatchEvent(new Event("input")); }
    burden?.click(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary")?.disabled).toBe(false);
  });

  it("rejects an unchanged enabled channel whose CT model is unresolved", () => {
    const configuration = meterResponse();
    const inventory: CtInventory = {
      plan_id: configuration.plan_id,
      source_sha256: configuration.source_sha256,
      channels: [{ ...configuration.channels[0]!, selected_model_id: null, selection_verified_against_config: false }],
      catalog: configuration.catalog,
    };
    const drafts = new Map<number, CtDraft>([[1, {
      name: "CT1", modelId: "", multiplier: 1, burdenAcknowledged: false, expanded: false,
    }]]);

    expect(draftsAreValid(inventory, drafts)).toBe(false);
  });

  it("offers only the supported CT reporting multipliers", async () => {
    const inventory: CtInventory = {
      plan_id: "plan-1", source_sha256: "a".repeat(64),
      channels: [{ channel: 1, name: "CT1", raw_gain_ct: 5500, reporting_multiplier: 1,
        selected_model_id: "model", selection_verified_against_config: true,
        display_label: null, stored_selection_present: false,
        address: { channel: 1, board_index: 0, group_index: 0, phase: "A" } }],
      catalog: { presets: [{ model_id: "model", label: "Model", rated_current_a: 100,
        secondary: "50 mA", default_gain_ct: 5500, requires_burden_jumper_cut: false, notes: "" }],
        source_repository: "CircuitSetup/repo", source_ref: "approved", schema_version: 1 },
    };
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    (panel as unknown as { configurationMode: string; legacyChoice: string }).configurationMode = "helper_managed";
    panel.showInventory(inventory); await panel.updateComplete;

    const multiplier = panel.shadowRoot?.querySelector('[aria-label="CT1 multiplier"]');
    expect(multiplier).toBeInstanceOf(HTMLSelectElement);
    expect([...((multiplier as HTMLSelectElement).options)].map((option) => Number(option.value))).toEqual([1, 2, 4, 8]);
  });

  it("formats config changes as preserved diff lines", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.transaction = { transaction_id: "tx", state: "previewed", source_sha256: "a".repeat(64),
      changes: [], redacted_diff: "- current_cal_ct1: 27518\n+ current_cal_ct1: 13759\n+     phase_a:",
      rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };

    (panel as unknown as { configurationMode: string }).configurationMode = "helper_managed";
    panel.showState("install-configuration"); await panel.updateComplete;

    const lines = [...(panel.shadowRoot?.querySelectorAll(".config-diff .diff-line") ?? [])];
    expect(lines.map((line) => line.textContent)).toEqual([
      " current_cal_ct1: 27518", " current_cal_ct1: 13759", "     phase_a:",
    ]);
    expect(lines.map((line) => line.className)).toEqual(expect.arrayContaining([expect.stringContaining("removed"), expect.stringContaining("added")]));
    expect(panel.shadowRoot?.querySelector("style")?.textContent).toContain("white-space: pre");
  });

  it("keeps a persisted verified Custom selection clean during an unrelated edit", async () => {
    const inventory: CtInventory = {
      plan_id: "plan-1", source_sha256: "a".repeat(64),
      channels: Array.from({ length: 6 }, (_, index) => ({
        channel: index + 1, name: `CT${index + 1}`, raw_gain_ct: index === 0 ? 16000 : 5500,
        reporting_multiplier: 2, selected_model_id: index === 0 ? "custom" : "model",
        selection_verified_against_config: true, display_label: index === 0 ? "Existing clamp" : null, stored_selection_present: true,
        address: { channel: index + 1, board_index: 0, group_index: Math.floor(index / 3),
          phase: (["A", "B", "C"] as const)[index % 3]! },
      })),
      catalog: { presets: [{ model_id: "model", label: "Model", rated_current_a: 100,
        secondary: "50 mA", default_gain_ct: 5500, requires_burden_jumper_cut: false, notes: "Approved" }],
        source_repository: "CircuitSetup/repo", source_ref: "approved", schema_version: 1 },
    };
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    (panel as unknown as { configurationMode: string; legacyChoice: string }).configurationMode = "helper_managed";
    panel.showInventory(inventory);
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector('[aria-label="CT1 custom gain"]')).not.toBeNull();
    expect(panel.shadowRoot?.querySelector('[aria-label="CT1 custom label"]')).toBeNull();
    const details = panel.shadowRoot?.querySelector<HTMLDetailsElement>("details.technical-details");
    if (details) { details.open = true; details.dispatchEvent(new Event("toggle")); }
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="CT1 custom gain"]')?.value).toBe("32000");
    expect(panel.shadowRoot?.querySelector('[aria-label="CT1 custom label"]')).toBeNull();
    expect(panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="CT1 burden output acknowledgement"]')?.checked).toBe(true);
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary")?.disabled).toBe(false);

    const name = panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="CT2 name"]');
    if (name) { name.value = "Unrelated rename"; name.dispatchEvent(new Event("input")); }
    await panel.updateComplete;
    const state = panel as unknown as { drafts: Map<number, CtDraft> };
    expect(changesFromDrafts(inventory, state.drafts)).toEqual([{
      channel: 2, name: "Unrelated rename", model_id: "model", reporting_multiplier: 2,
    }]);
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary")?.disabled).toBe(false);
  });

  it("continues with unchanged existing custom CTs without inventing burden acknowledgements", async () => {
    const meter = meterResponse();
    meter.configuration.channels = meter.configuration.channels.map((channel) => ({ ...channel,
      model_id: "custom", custom_gain_ct: 27518, custom_label: channel.name, burden_output_acknowledged: false }));
    meter.channels = meter.channels.map((channel) => ({ ...channel, raw_gain_ct: 27518,
      selected_model_id: null, selection_verified_against_config: false }));
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as { journeyOrigin: string; selectedDeviceId: string;
      totalGraphState: string; meterConfiguration: typeof meter; drafts: Map<number, CtDraft>;
      setMeterConfiguration(value: typeof meter): void; continueFromCt(): Promise<void>;
      updateDraft(channel: number, patch: Partial<CtDraft>): void };
    state.journeyOrigin = "existing_meter"; state.selectedDeviceId = device.entry_id;
    state.setMeterConfiguration(meter); panel.showInventory(meter); state.totalGraphState = "ready";
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(false);
    expect([...state.drafts.values()].every((draft) => !draft.burdenAcknowledged)).toBe(true);
    expect(panel.shadowRoot?.querySelector<HTMLOptionElement>('[aria-label="CT3 model"] option:checked')?.textContent?.trim()).toBe("Custom Gain");
    for (const patch of [{ customGainCt: 28000 }, { multiplier: 2 }]) {
      const drafts = new Map(state.drafts).set(3, { ...state.drafts.get(3)!, ...patch });
      expect(draftsAreValid(meter, drafts, false, meter.configuration)).toBe(false);
    }
    state.journeyOrigin = "new_install"; panel.requestUpdate(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(true);
    state.journeyOrigin = "existing_meter"; state.selectedDeviceId = "different-meter";
    panel.requestUpdate(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(true);
    state.selectedDeviceId = device.entry_id;
    state.meterConfiguration = { ...state.meterConfiguration, source_sha256: "c".repeat(64) };
    panel.requestUpdate(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(true);
    state.meterConfiguration = { ...state.meterConfiguration, source_sha256: meter.source_sha256 };
    state.updateDraft(3, { expanded: true });
    await state.continueFromCt(); await panel.updateComplete;
    expect(text(panel)).toContain("Choose calibration");

    panel.showInventory(meter);
    state.updateDraft(3, { name: "Existing circuit", expanded: true });
    state.totalGraphState = "ready"; await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(false);
    expect(text(panel)).toContain("Existing CT settings retained");
    state.updateDraft(3, { customGainCt: 28000 });
    state.totalGraphState = "ready"; await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(true);
    expect(panel.shadowRoot?.querySelectorAll<HTMLDetailsElement>("details.technical-details")[2]?.closest(".circuit-expanded")?.hasAttribute("hidden")).toBe(false);
    panel.shadowRoot?.querySelector<HTMLSelectElement>('[aria-label="CT3 model"]')?.dispatchEvent(new Event("change"));
    state.totalGraphState = "ready"; await panel.updateComplete;
    expect(state.drafts.get(3)?.burdenAcknowledged).toBe(false);
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(true);
    state.updateDraft(3, { burdenAcknowledged: true });
    state.totalGraphState = "ready"; await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled).toBe(false);
  });

  it("emits renamed preserved CTs without changing their CT settings", () => {
    const inventory = meterResponse() as CtInventory;
    inventory.channels = [{ ...inventory.channels[0]!, selected_model_id: null,
      selection_verified_against_config: false, reporting_multiplier: 2 }];
    const drafts = new Map<number, CtDraft>([[1, { name: " Kitchen ", modelId: "custom", multiplier: 8,
      customGainCt: 12345, preserveExistingGain: true,
      burdenAcknowledged: true, expanded: false }]]);

    expect(changesFromDrafts(inventory, drafts)).toEqual([
      { channel: 1, name: "Kitchen", model_id: "", reporting_multiplier: 2 },
    ]);
    drafts.get(1)!.name = "CT1";
    expect(changesFromDrafts(inventory, drafts)).toEqual([]);
  });

  it("copies a preserved CT name into firmware configuration without replacing its gain settings", () => {
    const meter = meterResponse();
    meter.configuration.channels[0] = { ...meter.configuration.channels[0]!, model_id: "custom",
      reporting_multiplier: 2, custom_gain_ct: 32123, custom_label: "Installed clamp", burden_output_acknowledged: true };
    const original = structuredClone(meter.configuration.channels[0]!);
    const panel = document.createElement("circuitsetup-energy-meter-helper-panel") as CircuitSetupPanel;
    const state = panel as unknown as { meterConfiguration: typeof meter; drafts: Map<number, CtDraft>;
      canonicalConfigurationChanged: boolean; updateDraft(channel: number, patch: Partial<CtDraft>): void };
    state.meterConfiguration = meter;
    state.drafts = new Map([[1, { name: "CT1", modelId: "", multiplier: 1,
      preserveExistingGain: true, burdenAcknowledged: false, expanded: false }]]);

    state.updateDraft(1, { expanded: true });
    expect(state.canonicalConfigurationChanged).toBe(false);
    state.updateDraft(1, { name: "Kitchen" });

    expect(state.meterConfiguration.configuration.channels[0]).toEqual({ ...original, name: "Kitchen" });
    expect(state.canonicalConfigurationChanged).toBe(true);
  });

  it.each(["CT1", "Kitchen"])("accepts the installed preserved CT name %s without recording a model", (name) => {
    const inventory = meterResponse() as unknown as CtInventory;
    inventory.channels = [{ ...inventory.channels[0]!, selected_model_id: null,
      selection_verified_against_config: false, stored_selection_present: false }];
    const panel = document.createElement("circuitsetup-energy-meter-helper-panel") as CircuitSetupPanel;
    const state = panel as unknown as { inventory: CtInventory; drafts: Map<number, CtDraft>; acceptInstalledDrafts(): void };
    state.inventory = inventory;
    state.drafts = new Map([[1, { name, modelId: "", multiplier: 1,
      preserveExistingGain: true, multiplierMode: "automatic", burdenAcknowledged: false, expanded: false }]]);

    state.acceptInstalledDrafts();

    expect(state.inventory.channels[0]).toMatchObject({ name, selected_model_id: null,
      selection_verified_against_config: false, stored_selection_present: false });
  });

  it.each(["updated", "failed"] as const)("keeps %s legacy label edits out of every firmware control and preview route", async (labelState) => {
    const messages: Record<string, unknown>[] = [];
    const hass = makeHass({ setup_status: { state: "device_discovered", devices: [device] },
      set_ha_labels: { mode: "home_assistant_labels", results: [{ channel: 1, state: labelState }] },
      get_active_work: { session: null, transaction: null, verified_calibration: null },
      start_session: { session_id: "session", device_id: "meter-1", state: "safety_required",
        safety_acknowledged: false, preflight: { issues: [], zeroed_roles: [] } } });
    const callWS = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      messages.push(message);
      return callWS<T>(message);
    };
    const inventory: CtInventory = {
      plan_id: "plan-1", source_sha256: "a".repeat(64),
      channels: [{ channel: 1, name: "CT1", raw_gain_ct: 32000, reporting_multiplier: 2,
        selected_model_id: "custom", selection_verified_against_config: true, display_label: "Existing clamp", stored_selection_present: true,
        address: { channel: 1, board_index: 0, group_index: 0, phase: "A" } }],
      catalog: { presets: [], source_repository: "CircuitSetup/repo", source_ref: "approved", schema_version: 1 },
    };
    const panel = await mount(hass);
    (panel as unknown as { selectedDeviceId: string }).selectedDeviceId = device.entry_id;
    (panel as unknown as Record<string, unknown>).topology = { addon_count: 0, board_count: 1, ct_count: 6,
      group_count: 2, connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] };
    (panel as unknown as { configurationMode: string; legacyChoice: string }).configurationMode = "helper_managed";
    panel.showInventory(inventory);
    await panel.updateComplete;
    panel.shadowRoot?.querySelectorAll<HTMLInputElement>('[name="name-mode"]')[1]?.click();
    await panel.updateComplete;
    const details = panel.shadowRoot?.querySelector<HTMLDetailsElement>("details.technical-details");
    if (details) { details.open = true; details.dispatchEvent(new Event("toggle")); }
    await panel.updateComplete;

    for (const selector of ['[aria-label="CT1 model"]', '[aria-label="CT1 multiplier"]',
      '[aria-label="CT1 custom gain"]',
      '[aria-label="CT1 burden output acknowledgement"]']) {
      expect(panel.shadowRoot?.querySelector(selector)).toBeNull();
    }
    const name = panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="CT1 name"]');
    if (name) { name.value = "Kitchen mains"; name.dispatchEvent(new Event("input")); }
    await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary")?.click();
    await tick();

    expect(messages.map((message) => String(message.type).split("/").at(-1))).toContain("set_ha_labels");
    expect(messages.map((message) => String(message.type).split("/").at(-1))).not.toContain("preview_ct_config");
    expect(messages.map((message) => String(message.type).split("/").at(-1))).not.toContain("start_session");
    if (labelState === "updated") {
      expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Calibration — optional");
    } else {
      expect(panel.shadowRoot?.querySelector("[role=alert]")?.textContent)
        .toContain("Some Home Assistant names could not be saved. Review the remaining names before retrying.");
      expect(panel.shadowRoot?.querySelector<HTMLInputElement>('[aria-label="CT1 name"]')?.value).toBe("Kitchen mains");
    }
  });

  it.each([
    ["setup_status", "hass"], ["subscribe_setup", "hass"],
    ["setup_status", "rescan"], ["subscribe_setup", "rescan"],
  ])("retries discovery after an initial %s failure through %s", async (failure, retry) => {
    let failed = false;
    let callback: ((snapshot: unknown) => void) | undefined;
    const snapshot = { state: "no_device", devices: [] };
    const hass = makeHass({ setup_status: snapshot, set_installer_intent: snapshot, rescan: snapshot });
    const call = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>): Promise<T> => {
      if (String(message.type).endsWith(`/${failure}`) && !failed) {
        failed = true;
        throw new Error("Disconnected");
      }
      return call<T>(message);
    };
    hass.connection.subscribeMessage = async (listener) => {
      if (failure === "subscribe_setup" && !failed) {
        failed = true;
        throw new Error("Disconnected");
      }
      callback = listener as (snapshot: unknown) => void;
      return () => undefined;
    };
    const panel = await mount(hass);
    expect(panel.shadowRoot?.querySelector("[role=alert]")?.textContent).toContain("Setup status could not be loaded");
    if (retry === "rescan") await (panel as unknown as { rescan(): Promise<void> }).rescan();
    else panel.hass = { ...hass };
    await tick(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("[role=alert]")).toBeNull();
    const devices = [device, { ...device, entry_id: "meter-2", title: "Second meter" }];
    callback?.({ state: "device_discovered", devices });
    await panel.updateComplete;
    expect((panel as unknown as { setup: { devices: typeof devices } }).setup.devices).toEqual(devices);
  });

  it("owns late subscriptions by connection generation and resubscribes live handles", async () => {
    let resolveFirst: ((unsubscribe: () => void) => void) | undefined;
    let unsubscribed = 0;
    let subscriptions = 0;
    const hass: HomeAssistant = {
      callWS: async <T>() => ({ state: "no_device", devices: [] } as T),
      connection: { subscribeMessage: async () => {
        subscriptions += 1;
        if (subscriptions === 1) return await new Promise<() => void>((resolve) => { resolveFirst = resolve; });
        return () => { unsubscribed += 1; };
      } },
    };
    const panel = document.createElement("circuitsetup-energy-meter-helper-panel") as CircuitSetupPanel;
    panel.panel = { config: { entry_id: "entry-1" } }; panel.hass = hass; document.body.append(panel);
    await tick(); panel.remove(); resolveFirst?.(() => { unsubscribed += 1; }); await tick();
    document.body.append(panel); await tick(); await panel.updateComplete;
    expect(subscriptions).toBe(2);
    expect(unsubscribed).toBe(1);
    panel.remove();
    expect(unsubscribed).toBe(2);
  });

  it("ignores a stale setup event after reconnect while the current subscription can advance discovery", async () => {
    const callbacks: Array<(message: unknown) => void> = [];
    const hass: HomeAssistant = {
      callWS: async <T>() => ({ state: "no_device", devices: [] } as T),
      connection: { subscribeMessage: async (callback) => {
        callbacks.push(callback as (message: unknown) => void);
        return () => undefined;
      } },
    };
    const panel = await mount(hass);
    panel.remove();
    document.body.append(panel);
    await tick();
    await panel.updateComplete;

    callbacks[0]?.({ state: "device_discovered", devices: [device] });
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");

    callbacks[1]?.({ state: "device_discovered", devices: [device] });
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
  });

  it("reattaches setup, transaction, and session subscriptions for retained live handles", async () => {
    const operations: string[] = [];
    const hass = makeHass({ setup_status: { state: "device_discovered", devices: [device] } });
    hass.connection.subscribeMessage = async (_callback, message) => {
      operations.push(String(message.type).split("/").at(-1) ?? "");
      return () => undefined;
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown>;
    state.selectedDeviceId = "meter-1";
    state.transaction = { transaction_id: "tx", state: "previewed", source_sha256: "a".repeat(64), changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
    panel.remove(); document.body.append(panel); await tick(); await panel.updateComplete;
    expect(operations).toEqual(["subscribe_setup", "subscribe_setup", "subscribe_config_transaction", "subscribe_session"]);
  });

  it("restores authoritative active work instead of creating a second session after reload", async () => {
    const operations: string[] = [];
    const topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] };
    const session = { session_id: "session-active", device_id: "meter-1", state: "ready",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
    const transaction = { transaction_id: "1".repeat(32), state: "previewed", source_sha256: "a".repeat(64),
      changes: [], redacted_diff: "- old\n+ new", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>) => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        operations.push(operation);
        if (operation === "setup_status") return { state: "device_discovered", devices: [device], bound_device_id: device.entry_id } as T;
        if (operation === "get_active_work") return { session, transaction, verified_calibration: null } as T;
        return {} as T;
      },
      connection: { subscribeMessage: async (_callback, message) => {
        operations.push(String(message.type).split("/").at(-1) ?? "");
        return () => undefined;
      } },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { startSession(plan: "standard"): Promise<void> };
    state.selectedDeviceId = device.entry_id;
    state.configurationMode = "helper_managed";
    state.topology = topology;

    await state.startSession("standard");
    await panel.updateComplete;

    expect(operations).toContain("get_active_work");
    expect(operations).not.toContain("start_session");
    expect(operations).toContain("subscribe_config_transaction");
    expect(operations).toContain("subscribe_session");
    expect(state.session).toEqual(session);
    expect(state.transaction).toEqual(transaction);
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Install Configuration");
  });

  it("restores a failed current operation and keeps its recovery actions available after reconnect", async () => {
    const panel = await mount(makeHass({}));
    const state = panel as unknown as Record<string, any>;
    const result = { state: "indeterminate", group_key: "main_2", phase: "B", changed_channels: [5], iteration: 1,
      before_values: [], after_values: [], error_percent_values: [], retry_allowed: false, gain_evidence: null, restore_evidence: null };
    const session = { session_id: "session", device_id: "meter-1", state: "indeterminate", calibration_plan: "standard",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] },
      gain_recovery: { target: "current", target_id: "5", results: [result] } };
    state.selectedDeviceId = "meter-1";
    state.topology = meterResponse().topology;
    state.configurationMode = "runtime_only";
    state.api = {
      getActiveWork: vi.fn().mockResolvedValue({ session, transaction: null, verified_calibration: null }),
      reconnectSession: vi.fn().mockResolvedValue(session),
    };
    state.subscribeSession = vi.fn();

    await state.restoreActiveWork(state.api, "meter-1", state.operationGeneration);
    await panel.updateComplete;
    expect(state.step).toBe("current");
    expect(panel.shadowRoot?.querySelector("h2")?.textContent).toBe("Calibrate CT4–CT6");
    expect(panel.shadowRoot?.textContent).toContain("Reconnect and inspect");
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("footer .primary")?.disabled).toBe(true);

    await state.reconnectSession();
    await panel.updateComplete;
    expect(state.api.reconnectSession).toHaveBeenCalledWith("session");
    expect(panel.shadowRoot?.textContent).toContain("Reconnect and inspect");
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>("footer .primary")?.disabled).toBe(true);
  });

  it("reconnect keeps the failed gain board when a different offset board is retained", async () => {
    const panel = await mount(makeHass({}));
    const state = panel as unknown as Record<string, any>;
    const result = { state: "indeterminate", group_key: "addon1_1", phase: null, changed_channels: [7, 8, 9], iteration: 1,
      before_values: [], after_values: [], error_percent_values: [], retry_allowed: false, gain_evidence: null, restore_evidence: null };
    const session = { session_id: "session", device_id: "meter-1", state: "indeterminate", calibration_plan: "full",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] },
      gain_recovery: { target: "voltage", target_id: "main", results: [result] } };
    state.selectedDeviceId = "meter-1";
    state.topology = { ...meterResponse().topology, addon_count: 1, board_count: 2, ct_count: 12, group_count: 4 };
    state.session = session;
    state.step = "voltage";
    state.stockOffsetMode = () => true;
    state.api = {
      reconnectSession: vi.fn().mockResolvedValue(session),
      getOffsetPreparation: vi.fn().mockResolvedValue(null),
      getOffsetFinalization: vi.fn().mockResolvedValue({ board_index: 0, stage: 1, results: [] }),
      getSession: vi.fn().mockResolvedValue(session),
    };

    await state.reconnectSession();

    expect(state.board).toBe(1);
    expect(state.step).toBe("voltage");
  });

  it("ignores a canonical preview response after another device owns panel state", async () => {
    const panel = await mount(makeHass({}));
    const state = panel as unknown as Record<string, any>;
    state.selectedDeviceId = "meter-1";
    state.setMeterConfiguration(meterResponse());
    let resolvePreview!: (value: unknown) => void;
    const preview = new Promise((resolve) => { resolvePreview = resolve; });
    state.api = { previewMeterConfiguration: vi.fn().mockReturnValue(preview) };
    const previous = state.previewCanonicalConfiguration();
    expect(state.api.previewMeterConfiguration).toHaveBeenCalledOnce();
    state.selectDevice("meter-2");
    const newer = { transaction_id: "newer", purpose: "install_configuration", state: "previewed" };
    state.transaction = newer;
    state.pendingAction = "topology:meter-2";
    resolvePreview({ transaction_id: "older" });
    await previous;

    expect(state.transaction).toBe(newer);
    expect(state.pendingAction).toBe("topology:meter-2");
  });

  it("clears stable samples when calibration detects that readings changed", async () => {
    const panel = await mount(makeHass({}));
    const state = panel as unknown as Record<string, any>;
    state.selectedDeviceId = "meter-1";
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", calibration_plan: "standard",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
    state.reportingMultiplier = 1;
    state.currentReferences.set(1, 10);
    state.stabilityByTarget.set("current:1", { stable: true, windows: [] });
    state.api = { calibrateCurrent: vi.fn().mockRejectedValue({ code: "calibration_unstable" }) };
    panel.showState("current");

    await state.calibrate("current");
    await panel.updateComplete;
    expect(state.stabilityByTarget.size).toBe(0);
    expect(panel.shadowRoot?.querySelector("[role=alert]")?.textContent).toContain("Readings changed. Keep the load steady and check stability again.");
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".calibration-actions .primary")?.disabled).toBe(true);
  });

  it("explains an unreachable meter when calibration cannot start", async () => {
    const failure = Object.assign(new Error("private connection detail"), { code: "meter_unavailable" });
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] },
      get_active_work: { session: null, transaction: null, verified_calibration: null }, start_session: failure }));
    const state = panel as unknown as { selectedDeviceId: string; topology: MeterTopology; startSession(plan: "full"): Promise<void> };
    state.selectedDeviceId = "meter-1";
    state.topology = meterResponse().topology;

    await state.startSession("full"); await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector('[role="alert"]')?.textContent).toContain("meter is offline or its ESPHome API is unreachable");
    expect(text(panel)).not.toContain("private connection detail");
  });

  it("revokes replaced transaction and session subscriptions and ignores captured old callbacks", async () => {
    const callbacks: Array<(message: unknown) => void> = [];
    const unsubscriptions: number[] = [];
    const hass = makeHass({ setup_status: { state: "device_discovered", devices: [device] } });
    hass.connection.subscribeMessage = async (callback, message) => {
      callbacks.push(callback as (message: unknown) => void);
      const index = callbacks.length - 1;
      return () => { unsubscriptions.push(index); };
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & {
      subscribeTransaction(generation: number): Promise<void>;
      subscribeSession(generation: number): Promise<void>;
    };
    const generation = state.connectionGeneration as number;
    state.selectedDeviceId = "meter-1";
    state.transaction = { transaction_id: "tx-old", state: "previewed", source_sha256: "a".repeat(64),
      changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    await state.subscribeTransaction(generation);
    state.transaction = { transaction_id: "tx-new", state: "previewed", source_sha256: "b".repeat(64),
      changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    await state.subscribeTransaction(generation);
    callbacks[1]?.({ transaction_id: "tx-old", state: "failed", source_sha256: "a".repeat(64),
      changes: [], redacted_diff: "- old\n+ new", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false });
    expect((state.transaction as { transaction_id: string }).transaction_id).toBe("tx-new");
    expect(unsubscriptions).toContain(1);

    state.session = { session_id: "session-old", device_id: "meter-1", state: "ready", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] } };
    await state.subscribeSession(generation);
    state.session = { session_id: "session-new", device_id: "meter-1", state: "ready", safety_acknowledged: false,
      preflight: { issues: [], zeroed_roles: [] } };
    await state.subscribeSession(generation);
    callbacks[3]?.({ session_id: "session-old", device_id: "meter-1", state: "cancelled", safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] } });
    expect((state.session as { session_id: string }).session_id).toBe("session-new");
    expect(unsubscriptions).toContain(3);
  });

  it("requires fresh calibration safety and restart evidence for a replacement session or device", async () => {
    const freshSession = { session_id: "session-new", device_id: "meter-1", state: "safety_required",
      safety_acknowledged: false, preflight: { issues: [], zeroed_roles: [] } };
    const panel = await mount(makeHass({
      setup_status: { state: "device_discovered", devices: [device] },
      get_active_work: { session: null, transaction: null, verified_calibration: null },
      start_session: freshSession,
    }));
    const state = panel as unknown as Record<string, unknown> & {
      startSession(plan: "standard"): Promise<void>;
      selectDevice(deviceId: string): void;
    };
    (panel as unknown as { selectedDeviceId: string }).selectedDeviceId = device.entry_id;
    state.topology = meterResponse().topology;
    state.safetyAcknowledged = true;
    state.voltageReferences = [25, 0];
    state.currentReferences = new Map([[1, 5]]);
    state.stabilityByTarget = new Map([["current:1", { target: "current", target_id: "1", stable: true,
      windows: [{ samples: [1, 1, 1], mean: 1, standard_deviation: 0, range_percent: 0 }] }]]);
    state.calibrationByTarget = new Map([["current:1", { state: "applied_pending_restart_verification",
      group_key: "meter_main1", phase: null, changed_channels: [1], iteration: 1, before_values: [5500],
      after_values: [5501], error_percent_values: [0.1], retry_allowed: false }]]);
    state.restartResult = { verification_id: "stale" };
    await state.startSession("standard");
    expect(state.safetyAcknowledged).toBe(false);
    expect(state.voltageReferences).toEqual(new Map());
    expect((state.currentReferences as Map<number, number>).size).toBe(0);
    expect((state.stabilityByTarget as Map<string, unknown>).size).toBe(0);
    expect((state.calibrationByTarget as Map<string, unknown>).size).toBe(0);
    expect(state.restartResult).toBeNull();

    state.safetyAcknowledged = true;
    state.voltageReferences = [120, 0];
    state.currentReferences = new Map([[1, 5]]);
    state.restartResult = { verification_id: "also-stale" };
    state.selectDevice("meter-2");
    expect(state.selectedDeviceId).toBe("meter-2");
    expect(state.session).toBeNull();
    expect(state.transaction).toBeNull();
    expect(state.safetyAcknowledged).toBe(false);
    expect(state.voltageReferences).toEqual(new Map());
    expect((state.currentReferences as Map<number, number>).size).toBe(0);
    expect(state.restartResult).toBeNull();
  });

  it("drops every pending device response when another meter is selected", async () => {
    const pending = new Map<string, (value: unknown) => void>();
    const subscribed: string[] = [];
    const meter2 = { ...device, entry_id: "meter-2", title: "Garage meter" };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>) => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "device_discovered", devices: [device, meter2] } as T;
        if (operation === "get_meter_configuration") return meterResponse() as T;
        return await new Promise<T>((resolve) => pending.set(operation, resolve as (value: unknown) => void));
      },
      connection: { subscribeMessage: async (_callback, message) => {
        subscribed.push(String(message.type).split("/").at(-1) ?? "");
        return () => undefined;
      } },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & {
      loadTopology(): Promise<void>;
      loadInventory(): Promise<void>;
      reviewChanges(): Promise<void>;
      startSession(plan: "standard"): Promise<void>;
      selectDevice(deviceId: string): void;
    };
    const topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] };
    const inventory: CtInventory = {
      plan_id: "plan-1", source_sha256: "a".repeat(64),
      channels: Array.from({ length: 6 }, (_, index) => ({ channel: index + 1, name: `CT${index + 1}`,
        raw_gain_ct: 5500, reporting_multiplier: 1, selected_model_id: "model", selection_verified_against_config: true, display_label: null, stored_selection_present: false,
        address: { channel: index + 1, board_index: 0, group_index: Math.floor(index / 3),
          phase: (["A", "B", "C"] as const)[index % 3]! } })),
      catalog: { presets: [{ model_id: "model", label: "Model", rated_current_a: 100, secondary: "50 mA",
        default_gain_ct: 5500, requires_burden_jumper_cut: false, notes: "Approved" }],
        source_repository: "CircuitSetup/repo", source_ref: "approved", schema_version: 1 },
    };

    const topologyCall = state.loadTopology();
    state.selectDevice("meter-2");
    pending.get("get_topology")?.(topology);
    await topologyCall;
    expect(state.topology).toBeNull();

    state.selectDevice("meter-1");
    const inventoryCall = state.loadInventory();
    state.selectDevice("meter-2");
    pending.get("get_ct_inventory")?.(inventory);
    await inventoryCall;
    expect(state.inventory).toBeNull();

    state.selectDevice("meter-1");
    state.inventory = inventory;
    state.drafts = new Map([[1, { name: "Changed", modelId: "model", multiplier: 1,
      burdenAcknowledged: false, expanded: false }]]);
    const previewCall = state.reviewChanges();
    state.selectDevice("meter-2");
    pending.get("get_ct_inventory")?.(inventory);
    await previewCall;
    expect(state.transaction).toBeNull();
    expect(subscribed).not.toContain("subscribe_config_transaction");

    state.selectDevice("meter-1");
    const sessionCall = state.startSession("standard");
    state.selectDevice("meter-2");
    pending.get("get_active_work")?.({ session: null, transaction: null, verified_calibration: null });
    pending.get("start_session")?.({ session_id: "session-a", device_id: "meter-1", state: "safety_required",
      safety_acknowledged: false, preflight: { issues: [], zeroed_roles: [] } });
    await sessionCall;
    expect(state.session).toBeNull();
    expect(subscribed).not.toContain("subscribe_session");
  });

  it("never renders verified success for an impossible restart group collection", async () => {
    const invalidRestart = { mac: "aabbccddeeff", config_filename: "meter.yaml", config_sha256: "a".repeat(64),
      topology_addon_count: 6, topology_project_name: device.project_name, topology_connection_type: "wifi",
      topology_voltage_layout: "two_groups", connection_generation: 4,
      groups: Array.from({ length: 15 }, (_, index) => ({ instance_id: `group-${index}`,
        phase_gains: [[7305, 5500], [7305, 5500], [7305, 5500]] })), verification_id: "invalid",
      source_authority: "saved_flash", source_handoff_available: true, source_handoff_transaction_id: null };
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] },
      restart_and_verify: invalidRestart }));
    const state = panel as unknown as Record<string, unknown> & { restart(): Promise<void> };
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", has_pending_calibration: true, safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] } };
    state.topology = { addon_count: 6, board_count: 7, ct_count: 42, group_count: 14,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 6, detail: "Runtime identity" }] };
    panel.showState("restart");
    await state.restart();
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Restart");
    expect(state.restartResult).toBeNull();
    expect(text(panel)).not.toContain("invalid");
  });

  it("enters recovery after a rejected restart and only offers an available rollback", async () => {
    let rollbackCalls = 0;
    const failedTransaction = { transaction_id: "tx", state: "failed", source_sha256: "a".repeat(64),
      changes: [], redacted_diff: "", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const rolledBack = { ...failedTransaction, state: "rolled_back", rollback_available: false };
    const hass = makeHass({ setup_status: { state: "device_discovered", devices: [device] },
      restart_and_verify: new Error("private backend detail"), rollback_ct_config: rolledBack });
    const callWS = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      if (String(message.type).endsWith("/rollback_ct_config")) rollbackCalls += 1;
      return callWS<T>(message);
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { restart(): Promise<void> };
    state.selectedDeviceId = device.entry_id;
    state.configurationMode = "helper_managed";
    state.session = { session_id: "session", device_id: "meter-1", state: "ready", has_pending_calibration: true, safety_acknowledged: true,
      preflight: { issues: [], zeroed_roles: [] } };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] };
    panel.showState("restart");
    await state.restart(); await panel.updateComplete;

    expect((state.session as { state: string }).state).toBe("restart_failed");
    expect(text(panel)).toContain("Reconnect and inspect live session evidence");
    expect(text(panel)).not.toContain("private backend detail");
    expect(panel.shadowRoot?.querySelector("[data-action=rollback]")).toBeNull();

    state.transaction = failedTransaction; panel.requestUpdate(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("[data-action=rollback]")).toBeNull();

    state.transaction = { ...failedTransaction, rollback_available: true }; panel.requestUpdate(); await panel.updateComplete;
    const rollback = panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=rollback]");
    expect(rollback?.disabled).toBe(false);
    rollback?.click(); await tick(); await panel.updateComplete;
    expect(rollbackCalls).toBe(1);
  });

  it("shows restart progress and suppresses duplicate verification requests", async () => {
    let resolveRestart!: (value: unknown) => void;
    const pendingRestart = new Promise<unknown>((resolve) => { resolveRestart = resolve; });
    let restartCalls = 0;
    const restartResult = { mac: "aabbccddeeff", config_filename: null, config_sha256: null,
      topology_addon_count: 0, topology_project_name: device.project_name, topology_connection_type: "wifi",
      topology_voltage_layout: "standard", connection_generation: 4,
      groups: [{ instance_id: "meter_main1", phase_gains: [[7305, 5500], [7305, 5500], [7305, 5500]] }],
      verification_id: "4".repeat(32),
      source_authority: "saved_flash", source_handoff_available: false, source_handoff_transaction_id: null,
      source_handoff_firmware_installed: false, offset_groups: [], power_offset_groups: [] };
    const panel = await mount({
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "device_discovered", devices: [device] } as T;
        if (operation === "restart_and_verify") { restartCalls += 1; return await pendingRestart as T; }
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    });
    const state = panel as unknown as Record<string, unknown>;
    state.session = { session_id: "session", device_id: "meter-1", state: "applied_pending_restart_verification",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] }, has_pending_calibration: true };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "standard", project_name: device.project_name, evidence: [] };
    panel.showState("restart"); await panel.updateComplete;

    panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary")?.click();
    await panel.updateComplete;
    const busy = panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .primary");
    expect(busy?.disabled).toBe(true);
    expect(busy?.textContent).toContain("Restarting and verifying");
    expect(panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .secondary")?.disabled).toBe(true);
    busy?.click(); await tick();
    expect(restartCalls).toBe(1);

    resolveRestart(restartResult);
    await vi.waitFor(() => expect((state.restartResult as { verification_id?: string } | null)?.verification_id)
      .toBe("4".repeat(32)));
  });

  it("returns from Safety to CT Settings and cleans up the active session", async () => {
    const cancelled = { session_id: "session", device_id: "meter-1", state: "cancelled",
      safety_acknowledged: false, preflight: { issues: [], zeroed_roles: [] } };
    const fresh = { ...cancelled, session_id: "fresh-session", state: "safety_required" };
    const operations: string[] = [];
    const hass = makeHass({ setup_status: { state: "device_discovered", devices: [device] }, cancel_session: cancelled,
      get_active_work: { session: null, transaction: null, verified_calibration: null }, start_session: fresh });
    const callWS = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      operations.push(String(message.type).split("/").at(-1) ?? "");
      return callWS<T>(message);
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { startSession(plan: "standard"): Promise<void> };
    (panel as unknown as { selectedDeviceId: string }).selectedDeviceId = device.entry_id;
    state.configurationMode = "helper_managed";
    state.session = { ...cancelled, state: "safety_required" };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] };
    state.inventory = { plan_id: "plan", source_sha256: "a".repeat(64), channels: [],
      catalog: { presets: [], source_repository: "CircuitSetup/repo", source_ref: "approved", schema_version: 1 } };
    panel.showState("safety"); await panel.updateComplete;
    panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .secondary")?.click();
    await tick(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Calibration — optional");
    expect(panel.shadowRoot?.activeElement).toBe(panel.shadowRoot?.querySelector("h1"));
    panel.shadowRoot?.querySelector<HTMLButtonElement>(".mobile-progress button")?.click();
    await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("aside.workflow")?.classList.contains("mobile-open")).toBe(true);
    expect(panel.shadowRoot?.querySelector("style")?.textContent).toContain("focus-within");
    await state.startSession("standard"); await panel.updateComplete;
    expect(operations).toEqual(expect.arrayContaining(["cancel_session", "get_active_work", "start_session"]));
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Safety");
    expect(text(panel)).not.toContain("Calibration session could not be started");
  });

  it("allows retrying the same calibration plan after cancelling at Safety", async () => {
    const cancelled = { session_id: "session", device_id: "meter-1", state: "cancelled",
      safety_acknowledged: false, preflight: { issues: [], zeroed_roles: [] } };
    let cancelCalls = 0;
    const hass = makeHass({ setup_status: { state: "device_discovered", devices: [device] }, cancel_session: cancelled });
    const callWS = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      if (String(message.type).endsWith("/cancel_session") && ++cancelCalls > 1)
        throw Object.assign(new Error("removed"), { code: "stale_handle" });
      return callWS<T>(message);
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown>;
    state.configurationMode = "helper_managed";
    state.session = { ...cancelled, state: "safety_required" };
    state.calibrationPlan = "full";
    state.skipCircuitChanges = true;
    panel.showState("safety"); await panel.updateComplete;

    panel.shadowRoot?.querySelector<HTMLButtonElement>("button.danger")?.click();
    await vi.waitFor(() => expect((state.session as typeof cancelled).state).toBe("cancelled"));
    panel.shadowRoot?.querySelector<HTMLButtonElement>(".action-footer .secondary")?.click();
    await tick(); await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Calibration — optional");
    expect([...panel.shadowRoot!.querySelectorAll<HTMLInputElement>('input[name="calibration-plan"]')].at(-1)?.checked).toBe(false);
    expect(cancelCalls).toBe(1);
    expect(text(panel)).not.toContain("The selected device changed or is no longer available");
  });

  it("renders unavailable validation counts without contradictory wording", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.transaction = { transaction_id: "tx", state: "rolled_back", source_sha256: "a".repeat(64),
      changes: [], redacted_diff: "", rollback_available: false, evidence: ["validation_failed"], progress: [],
      validation_detail: { code: 2, reported_error_count: null, reported_warning_count: null,
        error_record_count: 0, warning_record_count: 0 }, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };

    (panel as unknown as { configurationMode: string }).configurationMode = "helper_managed";
    panel.showState("install-configuration"); await panel.updateComplete;

    expect(text(panel)).toContain("Errors0 records (unreported)");
    expect(text(panel)).toContain("Warnings0 records (unreported)");
    expect(text(panel)).toContain("ESPHome rejected the config (code 2)");
    expect(text(panel)).toContain("Original config restored");
  });

  it("renders scoped samples, calibration, build, and restart authority without fabricating Summary", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    (panel as unknown as { calibrationPlan: string }).calibrationPlan = "keep_existing";
    (panel as unknown as { configurationMode: string }).configurationMode = "runtime_only";
    panel.showState("summary"); await panel.updateComplete;
    expect(text(panel)).not.toContain("exact restart verification are complete");
    expect(text(panel)).not.toContain("Build evidence");
    expect(text(panel)).not.toContain("Transaction ID: Unavailable");
    expect(text(panel)).not.toContain("Sample windows by target");
    expect(text(panel)).not.toContain("Calibration results by target");
    expect(text(panel)).not.toContain("Calibration completion record");

    const state = panel as unknown as Record<string, unknown>;
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] };
    state.transaction = { transaction_id: "tx", state: "installing", source_sha256: "a".repeat(64), changes: [],
      redacted_diff: "", rollback_available: true, evidence: ["write_verified"], progress: ["firmware_compiled"],
      validation_detail: { code: 0, reported_error_count: 0, reported_warning_count: 1, error_record_count: 0, warning_record_count: 1 },
      upload_progress: [{ stage: "uploading", percentage: 65 }], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    state.stabilityByTarget = new Map([["current:1", { target: "current", target_id: "1", stable: true,
      windows: [{ samples: [9.9, 10, 10.1], mean: 10, standard_deviation: 0.08, range_percent: 2 }] }]]);
    state.calibrationByTarget = new Map([["current:1", { state: "applied_pending_restart_verification", group_key: "meter_main1", phase: null,
      changed_channels: [1], iteration: 2, before_values: [5500], after_values: [5600], error_percent_values: [0.4],
      gain_evidence: { outcome: "success" }, restore_evidence: { reference: "zeroed" }, retry_allowed: true }]]);
    state.restartResult = { mac: "aabbccddeeff", config_filename: "meter.yaml", config_sha256: "a".repeat(64),
      topology_addon_count: 0, topology_project_name: device.project_name, topology_connection_type: "wifi",
      topology_voltage_layout: "two_groups", connection_generation: 3, groups: [], verification_id: "verify-1",
      source_authority: "saved_flash", source_handoff_available: true, source_handoff_transaction_id: null };
    panel.showState("summary"); await panel.updateComplete;
    for (const expected of ["saved flash", "9.9", "5500", "5600", "0.4", "65%", "warning"])
      expect(text(panel).toLowerCase()).toContain(expected.toLowerCase());
    expect(text(panel)).toContain("Sample windows by target");
    expect(text(panel)).toContain("Calibration results by target");
    expect(text(panel)).toContain("Calibration completion record");
    expect(text(panel)).not.toMatch(/Mean|Standard deviation|Range/);
  });

  it("keeps cancellation distinct and preserves the authoritative restart result", async () => {
    const restartResult = { mac: "aabbccddeeff", config_filename: "meter.yaml", config_sha256: "a".repeat(64),
      topology_addon_count: 0, topology_project_name: device.project_name, topology_connection_type: "wifi",
      topology_voltage_layout: "two_groups", connection_generation: 4,
      groups: ["meter_main1", "meter_main2"].map((instance_id) => ({ instance_id,
        phase_gains: [[7305, 5500], [7305, 5500], [7305, 5500]] })), verification_id: "4".repeat(32),
      source_authority: "saved_flash", source_handoff_available: true, source_handoff_transaction_id: null,
      source_handoff_firmware_installed: false };
    const cancelled = { session_id: "session", device_id: "meter-1", state: "cancelled", safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] }, cancel_session: cancelled,
      restart_and_verify: restartResult, preview_calibrated_gains: { transaction_id: "5".repeat(32), state: "previewed",
      source_sha256: "a".repeat(64), changes: [], redacted_diff: "- old\n+ new", rollback_available: false,
        evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "save_calibration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false } }));
    const state = panel as unknown as Record<string, unknown> & { cancelSession(): Promise<void>; restart(): Promise<void> };
    (panel as unknown as { selectedDeviceId: string }).selectedDeviceId = device.entry_id;
    state.session = { ...cancelled, state: "ready" };
    state.configurationMode = "helper_managed";
    state.calibrationPlan = "standard";
    panel.showState("safety"); await panel.updateComplete;
    await state.cancelSession(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Safety");
    expect(text(panel)).toContain("session cancelled");
    expect(text(panel)).not.toContain("exact restart verification are complete");

    state.session = { ...cancelled, state: "ready", has_pending_calibration: true };
    state.topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] };
    panel.showState("restart");
    await state.restart(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("[role=alert]")?.textContent).toBeUndefined();
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Save Calibration");
    expect(text(panel)).toContain("4".repeat(32));
    expect(text(panel)).toContain("saved flash");
  });

  it("renders runtime-only restart verification without a source identity", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.restartResult = {
      mac: "aabbccddeeff", config_filename: null, config_sha256: null,
      topology_addon_count: 0, topology_project_name: device.project_name,
      topology_connection_type: "wifi", topology_voltage_layout: "two_groups",
      connection_generation: 2, groups: [], verification_id: "2".repeat(32),
      source_authority: "saved_flash", source_handoff_available: false,
      source_handoff_transaction_id: null,
    };
    state.session = { session_id: "session", device_id: "meter-1", state: "verified",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
    panel.showState("restart"); await panel.updateComplete;
    expect(text(panel)).toContain("Source handoff");
    expect(text(panel)).toContain("Unavailable in runtime-only mode");
  });

  it("routes verified restart without source handoff directly to Summary", async () => {
    const restart = {
      ...activeCalibrationHandoffScenario.restartVerification!,
      config_filename: null,
      config_sha256: null,
      source_handoff_available: false,
      source_handoff_transaction_id: null,
    };
    const panel = await mount(makeHass({
      setup_status: activeCalibrationHandoffScenario.setup,
      restart_and_verify: restart,
    }));
    const state = panel as unknown as Record<string, unknown> & { restart(): Promise<void> };
    state.session = { ...activeCalibrationHandoffScenario.session!, state: "ready", has_pending_calibration: true };
    state.topology = activeCalibrationHandoffScenario.topology;
    panel.showState("restart");

    await state.restart(); await panel.updateComplete;

    expect(state.restartResult).toEqual(restart);
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Setup complete");
  });

  it("keeps mixed gain and offset calibration flash-backed in Summary", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown>;
    state.restartResult = {
      mac: "aabbccddeeff", config_filename: "meter.yaml", config_sha256: "a".repeat(64),
      topology_addon_count: 0, topology_project_name: device.project_name,
      topology_connection_type: "wifi", topology_voltage_layout: "two_groups",
      connection_generation: 2,
      groups: [{ instance_id: "meter_main1", phase_gains: [[7305, 5500], [7305, 5500], [7305, 5500]] }],
      offset_groups: [{ instance_id: "meter_main1", phase_offsets: [[-12, 31], [-13, 32], [-14, 33]] }],
      power_offset_groups: [], verification_id: "2".repeat(32),
      source_authority: "saved_flash", source_handoff_available: false,
      source_handoff_transaction_id: null, source_handoff_firmware_installed: false,
    };
    state.session = { session_id: "session", device_id: "meter-1", state: "verified",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };

    panel.showState("summary"); await panel.updateComplete;

    expect(text(panel)).toContain("Offsets remain in meter flash.");
    expect(text(panel)).not.toContain("flash values cleared");
    expect(panel.shadowRoot?.querySelector("[data-action=save-calibration]")).toBeNull();
  });

  it("saves verified calibration through review and clears flash only after install", async () => {
    const operations: string[] = [];
    const topology = { addon_count: 0, board_count: 1, ct_count: 6, group_count: 2,
      connection_type: "wifi", voltage_layout: "two_groups", project_name: device.project_name,
      evidence: [{ source: "native_project", addon_count: 0, detail: "Runtime identity" }] } as const;
    const transactionId = "2".repeat(32);
    const preview = { transaction_id: transactionId, state: "previewed", source_sha256: "a".repeat(64),
      changes: [], redacted_diff: "- old\n+ new", rollback_available: false, evidence: [], progress: [], validation_detail: null, upload_progress: [], purpose: "save_calibration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const restartResult = { mac: "aabbccddeeff", config_filename: "meter.yaml", config_sha256: "a".repeat(64),
      topology_addon_count: 0, topology_project_name: device.project_name, topology_connection_type: "wifi",
      topology_voltage_layout: "two_groups", connection_generation: 4,
      groups: [{ instance_id: "meter_main1", phase_gains: [[7305, 5500], [7305, 5500], [7305, 5500]] }],
      verification_id: "1".repeat(32), source_authority: "saved_flash", source_handoff_available: true,
      source_handoff_transaction_id: null, source_handoff_firmware_installed: false };
    const completed = { ...restartResult, source_authority: "configuration", source_handoff_available: false,
      source_handoff_transaction_id: transactionId, source_handoff_firmware_installed: true };
    let rejectClear!: (reason: Error) => void;
    let clearResponse: unknown = new Promise<never>((_resolve, reject) => { rejectClear = reject; });
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        operations.push(operation);
        if (operation === "setup_status") return { state: "device_discovered", devices: [device] } as T;
        if (operation === "preview_calibrated_gains") return preview as T;
        if (operation === "install_ct_config") return { ...preview, state: "verified" } as T;
        if (operation === "clear_calibration_flash") {
          if (clearResponse instanceof Error) throw clearResponse;
          return clearResponse as T;
        }
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & {
      transactionAction(action: "install"): Promise<void>;
    };
    state.selectedDeviceId = device.entry_id;
    state.topology = topology;
    state.session = { session_id: "3".repeat(32), device_id: "meter-1", state: "verified",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
    state.restartResult = restartResult;
    panel.showState("summary"); await panel.updateComplete;

    const save = panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=save-calibration]");
    expect(save?.textContent).toContain("Save to ESPHome and install");
    save?.click(); await tick(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Save Calibration");

    state.transaction = { ...preview, state: "install_confirmation_required" };
    const install = state.transactionAction("install");
    await tick(); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Save Calibration");
    rejectClear(new Error("disconnect"));
    await install; await panel.updateComplete;
    expect(operations.slice(-2)).toEqual(["install_ct_config", "clear_calibration_flash"]);
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Save Calibration");
    const retry = [...panel.shadowRoot?.querySelectorAll<HTMLButtonElement>("button") ?? []]
      .find((button) => button.textContent?.includes("Retry clearing saved flash values"));
    expect(retry?.disabled).toBe(false);
    clearResponse = completed;
    retry?.click(); await tick(); await panel.updateComplete;
    expect(operations.filter((operation) => operation === "install_ct_config")).toHaveLength(1);
    expect(operations.filter((operation) => operation === "clear_calibration_flash")).toHaveLength(2);
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Setup complete");
    expect(text(panel)).toContain("Calibration was saved to YAML");
  });

  it("keeps verified calibration in flash without opening a YAML transaction", async () => {
    const operations: string[] = [];
    const build = { transaction_id: "2".repeat(32), state: "verified", source_sha256: "b".repeat(64), changes: [],
      redacted_diff: "", rollback_available: false, evidence: [],
      progress: ["config_written", "config_validated", "firmware_compiled", "ota_uploaded", "device_verified", "metadata_persisted"],
      validation_detail: { code: 0, reported_error_count: 0, reported_warning_count: 0, error_record_count: 0, warning_record_count: 0 },
      upload_progress: [{ stage: "finished", percentage: 100 }], purpose: "install_configuration" as const,
      aggregate_entity_mismatch: false, full_meter_configuration_verified: true };
    const restart = { mac: "aabbccddeeff", config_filename: "meter.yaml", config_sha256: "a".repeat(64),
      topology_addon_count: 0, topology_project_name: device.project_name, topology_connection_type: "wifi",
      topology_voltage_layout: "two_groups", connection_generation: 4, groups: [], verification_id: "1".repeat(32),
      source_authority: "saved_flash", source_handoff_available: true, source_handoff_transaction_id: null,
      source_handoff_firmware_installed: false };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        operations.push(String(message.type).split("/").at(-1) ?? "");
        if (String(message.type).endsWith("/setup_status")) return { state: "device_discovered", devices: [device] } as T;
        return {} as T;
      }, connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown>;
    state.transaction = build;
    state.restartResult = restart;
    panel.showState("summary"); await panel.updateComplete;

    panel.shadowRoot?.querySelector<HTMLButtonElement>("[data-action=keep-calibration-flash]")?.click();
    await panel.updateComplete;
    expect(operations).not.toContain("preview_calibrated_gains");
    expect(operations).not.toContain("clear_calibration_flash");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Setup complete");
    expect(text(panel)).toContain("Installing firmware may replace it");
    expect(state.transaction).toEqual(build);
    expect(text(panel)).toContain("No build issues recorded.");
    expect(text(panel)).toContain(build.transaction_id);
    expect(text(panel)).toContain(build.source_sha256);
    expect(text(panel)).toContain("firmware_compiled");
  });

  it("uses concise CT setup guidance", () => {
    const root = document.createElement("div");
    const noop = () => undefined;
    render(ctInventoryStep({ inventory: { plan_id: "plan", source_sha256: "a".repeat(64), channels: [],
      catalog: { presets: [], source_repository: "repo", source_ref: "ref", schema_version: 1 } }, board: 0, drafts: new Map() }, { setBoard: noop, update: noop, back: noop, review: noop }), root);

    expect(root.textContent).toContain("Choose a CT model for each used circuit. Reporting range is set automatically.");
  });

  it("guards handoff preview reentry and ignores a late preview after keeping flash", async () => {
    let resolvePreview!: (value: unknown) => void;
    const pendingPreview = new Promise((resolve) => { resolvePreview = resolve; });
    let previewCalls = 0;
    const preview = { transaction_id: "5".repeat(32), state: "previewed", source_sha256: "a".repeat(64),
      changes: [], redacted_diff: "- old\n+ new", rollback_available: false, evidence: [], progress: [],
      validation_detail: null, upload_progress: [], purpose: "install_configuration" as const, aggregate_entity_mismatch: false, full_meter_configuration_verified: false };
    const restart = { mac: "aabbccddeeff", config_filename: "meter.yaml", config_sha256: "a".repeat(64),
      topology_addon_count: 0, topology_project_name: device.project_name, topology_connection_type: "wifi",
      topology_voltage_layout: "two_groups", connection_generation: 4, groups: [], verification_id: "1".repeat(32),
      source_authority: "saved_flash", source_handoff_available: true, source_handoff_transaction_id: null,
      source_handoff_firmware_installed: false };
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "device_discovered", devices: [device] } as T;
        if (operation === "preview_calibrated_gains") { previewCalls += 1; return pendingPreview as Promise<T>; }
        return {} as T;
      }, connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & {
      reviewCalibrationHandoff(): Promise<void>;
      keepCalibrationInFlash(): void;
    };
    state.selectedDeviceId = "meter-1";
    state.topology = meterResponse().topology;
    state.session = { session_id: "session", device_id: "meter-1", state: "verified",
      safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
    state.restartResult = restart;
    panel.showState("save-calibration"); await panel.updateComplete;

    const first = state.reviewCalibrationHandoff();
    const second = state.reviewCalibrationHandoff();
    await tick(); await panel.updateComplete;
    expect(previewCalls).toBe(1);
    const buttons = [...panel.shadowRoot!.querySelectorAll<HTMLButtonElement>('[aria-label="Keep calibration"] button')];
    expect(buttons).toHaveLength(2);
    expect(buttons.every((button) => button.disabled)).toBe(true);
    expect(state.pendingAction).toBe("calibration-handoff");

    state.keepCalibrationInFlash();
    resolvePreview(preview);
    await Promise.all([first, second]); await panel.updateComplete;
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Setup complete");
    expect(state.transaction).toBeNull();
    expect(state.pendingAction).toBe("");
  });

  it("reconnect inspects the live meter and assigns the returned session", async () => {
    const calls: string[] = [];
    const live = { session_id: "session", device_id: "meter-1", state: "unstable", safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
    const hass = makeHass({ setup_status: { state: "device_discovered", devices: [device] }, reconnect_session: live });
    const callWS = hass.callWS;
    hass.callWS = async <T>(message: Record<string, unknown>) => {
      calls.push(String(message.type).split("/").at(-1) ?? "");
      return callWS<T>(message);
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { reconnectSession(): Promise<void> };
    state.session = { ...live, state: "indeterminate" };
    await state.reconnectSession();
    expect((state.session as { state: string }).state).toBe("unstable");
    expect(calls).toContain("reconnect_session");
  });

  it("waits for server close before clearing the selected Summary device", async () => {
    let resolveClose!: (value: unknown) => void;
    const close = new Promise((resolve) => { resolveClose = resolve; });
    const hass: HomeAssistant = {
      callWS: async <T>(message: Record<string, unknown>): Promise<T> => {
        const operation = String(message.type).split("/").at(-1) ?? "";
        if (operation === "setup_status") return { state: "device_discovered", devices: [device] } as T;
        if (operation === "close_session") return close as Promise<T>;
        return {} as T;
      },
      connection: { subscribeMessage: async () => () => undefined },
    };
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { finishFlow(message: string): Promise<void> };
    state.selectedDeviceId = "meter-1";
    state.session = { session_id: "session", device_id: "meter-1", state: "verified", safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
    panel.showState("summary");

    const finishing = state.finishFlow("Finished");
    await tick();
    expect(state.selectedDeviceId).toBe("meter-1");
    resolveClose({ session_id: "session", closed: true });
    await finishing;
    expect(state.selectedDeviceId).toBeNull();
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
  });

  it("clears Summary locally when no calibration session exists", async () => {
    const panel = await mount(makeHass({ setup_status: { state: "device_discovered", devices: [device] } }));
    const state = panel as unknown as Record<string, unknown> & { finishFlow(message: string): Promise<void> };
    state.selectedDeviceId = "meter-1";
    panel.showState("summary");

    await state.finishFlow("Finished");
    expect(state.selectedDeviceId).toBeNull();
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Choose meter");
  });

  it("keeps Summary selected when server close fails", async () => {
    const hass = makeHass({ setup_status: { state: "device_discovered", devices: [device] }, close_session: new Error("busy") });
    const panel = await mount(hass);
    const state = panel as unknown as Record<string, unknown> & { finishFlow(message: string): Promise<void> };
    state.selectedDeviceId = "meter-1";
    state.session = { session_id: "session", device_id: "meter-1", state: "verified", safety_acknowledged: true, preflight: { issues: [], zeroed_roles: [] } };
    panel.showState("summary");

    await state.finishFlow("Finished");
    expect(state.selectedDeviceId).toBe("meter-1");
    expect(panel.shadowRoot?.querySelector("h1")?.textContent).toBe("Setup complete");
    expect(text(panel)).toContain("Summary remains available");
  });
});
