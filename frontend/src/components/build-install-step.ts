import { html, type TemplateResult } from "lit";
import type { ConfigurationImpact, MeterConfiguration, MeterConfigurationRequest, TotalGraphPreview, TransactionStatus } from "../types";
import type { TransactionPurpose } from "../workflow-model";
import { configReview } from "./config-review-step";
import { reviewChanges } from "./review-changes";
import { totalsMigrationReview } from "./totals-migration-review";

export function canLeaveTransaction(status: TransactionStatus | null, edit = false): boolean {
  if (!status || status.state === "previewed" || status.state === "rolled_back") return true;
  if (status.state === "verified") return !edit;
  if (status.purpose.startsWith("offset_")) return status.state === "failed";
  if (status.purpose !== "install_configuration") return false;
  return status.state === "install_confirmation_required"
    ? status.evidence.some((code) => ["upload_outcome_unknown", "reconnect_unavailable", "entity_mismatch", "sensor_count_mismatch", "meter_communication_failed", "persistence_failed", "source_changed"].includes(code))
    : status.state === "failed" && !status.rollback_available
      && status.evidence.some((code) => ["persistence_failed", "upload_failed", "identity_mismatch", "topology_mismatch"].includes(code));
}

export interface BuildInstallData {
  purpose: Exclude<TransactionPurpose, null>;
  status: TransactionStatus | null;
  configuration?: MeterConfigurationRequest | null;
  sourceMeter?: MeterConfiguration | null;
  impact?: ConfigurationImpact | null;
  reviewBackBusy?: boolean;
  correctionPending?: boolean;
  pendingAction?: string;
  legacyMigration?: boolean;
  meterInventory?: MeterConfiguration | null;
  totalPreview?: TotalGraphPreview | null;
  backBlockedReason?: string;
}
export interface BuildInstallActions {
  apply: () => void;
  compile: () => void;
  install: () => void;
  rollback: () => void;
  back: () => void;
  continueFlow: () => void;
}
export function buildInstallStep(data: BuildInstallData, actions: BuildInstallActions): TemplateResult {
  const { purpose, status, configuration = null, impact = null, reviewBackBusy = false, correctionPending = false, pendingAction = "", legacyMigration = false, meterInventory = null, totalPreview = null, backBlockedReason = "Complete this transaction or use its recovery action before editing the configuration." } = data;
  const { apply, compile, install, rollback, back, continueFlow } = actions;

  if (!status) return html`
    <section class="step-content" aria-labelledby="step-heading">
      <div class="recovery-panel" role="status"><strong>No active review</strong><p>Return to the previous step to review the current configuration.</p></div>
      <footer class="action-footer"><button class="secondary" @click=${back}>Back</button></footer>
    </section>
  `;
  const labels = purpose === "save_calibration"
    ? { heading: "Save verified calibration", apply: "Write verified gains to ESPHome", compile: "Build firmware", install: "Install calibrated firmware" }
    : { heading: purpose === "offset_preparation" ? "Install offset preparation" : purpose === "offset_finalization" ? "Install captured offsets" : legacyMigration ? "Install reviewed helper configuration" : "Install meter configuration", apply: "Save and validate configuration", compile: "Build firmware", install: "Install on meter" };
  const state = status.state;
  const semantic = status.purpose === "install_configuration" && data.sourceMeter && meterInventory
    && data.sourceMeter.source_sha256 === status.source_sha256 && meterInventory.source_sha256 === status.source_sha256
    && data.sourceMeter.plan_id === meterInventory.plan_id && configuration === meterInventory.configuration
    && !correctionPending ? reviewChanges(data.sourceMeter, meterInventory) : null;
  const unchanged = purpose === "install_configuration" && status.redacted_diff === ""
    && ["previewed", "verified", "failed"].includes(state)
    && !status.progress.includes("ota_attempted") && !status.progress.includes("firmware_compiled");
  const retryClear = purpose === "save_calibration" && state === "verified";
  const busy = Boolean(pendingAction);
  const retryableInstall = state === "install_confirmation_required" && status?.evidence.some((code) =>
    ["upload_outcome_unknown", "reconnect_unavailable", "entity_mismatch", "sensor_count_mismatch", "meter_communication_failed", "persistence_failed", "source_changed"].includes(code)) === true;
  const uploadRejected = status.evidence.includes("upload_failed");
  const retryUpload = status.progress.includes("ota_attempted") && !status.progress.includes("ota_uploaded");
  const uploadUnknown = retryUpload && !uploadRejected;
  const deviceVerified = status.progress.includes("device_verified");
  const sourceChanged = status.evidence.includes("source_changed");
  const communicationFailure = status?.evidence.includes("meter_communication_failed") === true;
  const persistenceFailure = status?.evidence.includes("persistence_failed") === true;
  const failedPins = status?.communication_failed_cs_pins ?? [];
  const waitingForStartup = state === "reconnecting";
  const latestProgress = status?.upload_progress.slice().reverse().find((item) => item.percentage !== null)
    ?? status?.upload_progress.at(-1) ?? null;
  const jobProgress = pendingAction === "install" && state === "install_confirmation_required"
    ? null
    : latestProgress;
  const progressAction = waitingForStartup ? null : pendingAction === "compile" ? "Compile" : pendingAction === "install" ? "Install"
    : status?.upload_progress.length ? status.progress.includes("firmware_compiled") ? "Install" : "Compile" : null;
  const percentage = jobProgress?.percentage ?? null;
  const validationFailed = state === "rolled_back" && status?.evidence.includes("validation_failed");
  const failureMessage = status?.failure?.reason_code === "missing_package" ? "A required supported package is missing. Review the package selection and create a fresh review." : status?.failure?.reason_code === "unsupported_component_option" ? "The selected option is not supported by this ESPHome version. Choose a supported firmware version and review again." : status?.failure?.reason_code === "required_secret" ? "A required secret name is unresolved. Add it in ESPHome and create a fresh review." : status?.failure?.reason_code === "conflicting_managed_override" ? "A managed configuration override conflicts with the reviewed source. Restore the source or create a fresh review." : status?.failure?.reason_code === "verification_incomplete" ? "Uploaded; verification incomplete. Reconnect the meter and retry verification." : null;
  return html`
    <section class="step-content" aria-labelledby="step-heading">
      <h2>${labels.heading}</h2>
      ${purpose === "offset_preparation" ? html`<p>Installs a reviewed zero baseline for unfinished chips only. It does not calibrate. Return to the same board and stage, repeat physical preparation, then check readiness before Run.</p>` : ""}
      ${purpose === "offset_finalization" ? html`<p>Installs captured signed offsets, including zeros, with native restore disabled. Confirm configuration selection after install. This is not register readback and does not clear gain calibration.</p>` : ""}
      ${unchanged ? html`<p class="info-band" role="status">Configuration file is unchanged. Confirm to save Helper settings and continue. No firmware build or upload is needed.</p>` : ""}
      ${!unchanged ? html`<ol class="install-stages" aria-label="Installation stages">
        ${["Review", "Save and validate", "Build firmware", "Install on meter", "Verify"].map((stage, index) =>
          html`<li aria-current=${index === (waitingForStartup || state === "verified" ? 4 : state === "install_confirmation_required" ? 3 :
            state === "validated" ? 2 : pendingAction === "apply" ? 1 : 0) ? "step" : "false"}>${stage}</li>`)}
      </ol>` : ""}
      <p class="info-band" role="status">${unchanged ? "Save Helper settings" : state === "previewed" ? "Review the changes before saving." : state === "validated" ? "Saved to ESPHome; not installed on the meter. Build firmware next." : state === "install_confirmation_required" ? "Firmware is ready to install." : state === "verified" ? "Changes are active on the meter." : state.replaceAll("_", " ")}</p>
      ${configReview(status, configuration, impact, meterInventory?.totals, unchanged, semantic)}
      ${meterInventory ? totalsMigrationReview(meterInventory, () => undefined, totalPreview, impact !== null, true) : ""}
      ${state === "failed" || retryableInstall ? html`
        <div class="recovery-panel" role="status">
          <strong>${sourceChanged ? "Reviewed configuration source changed" : communicationFailure ? "Meter chip communication failed" : uploadRejected ? "Firmware upload was rejected" : uploadUnknown ? "Installation outcome is unknown" : persistenceFailure ? unchanged ? "Helper settings could not be saved" : deviceVerified ? "Firmware installed; Helper data was not saved" : "Firmware uploaded; verification did not complete" : failureMessage ?? "Build or install needs attention"}</strong>
          ${sourceChanged ? html`<p>${purpose === "install_configuration" && retryableInstall
            ? "Restore the exact reviewed YAML in ESPHome Device Builder to retry. Back discards this install review and keeps the current YAML."
            : "Restore the exact reviewed YAML in ESPHome Device Builder before retrying or going Back. This review cannot verify a different source."}</p>` : communicationFailure ? html`<p>The ESP32 reconnected but could not establish SPI communication with
            ${failedPins.length ? "the meter chip(s) on CS pin(s) " + failedPins.map((pin) => "GPIO" + pin).join(", ") : "one or more meter chips (CS pin unavailable)"}.
            This is an ESP32–meter-chip link, not a Wi-Fi or Home Assistant problem.</p>
            <ol>
              <li>Power down the meter and ESP32 before touching boards or jumpers. Do not touch exposed mains wiring.</li>
              <li>Confirm the ESP32 model and firmware. Check orientation, seated and aligned header rows, bent pins, and contact.</li>
              <li>For an affected add-on, check CS jumpers for position and contact. Match board/connection defaults or configuration overrides. Check main-board CS pins too.</li>
              <li>If the model, seating, and CS assignments are correct, try a known-good ESP32 with the correct firmware.</li>
              <li>If an add-on still fails, move its CS jumper to an unused supported pin and update the configuration before rebuilding and installing. A fault that follows the GPIO points to the ESP32 or link; one that stays with the add-on points to that board or meter chip.</li>
            </ol>
            <p>Fix the hardware or configuration, power up, and Retry verification. It rechecks installed firmware without another upload.</p>
            <p>Back keeps this saved configuration for editing.</p>
          ` : uploadRejected ? html`<p>Device Builder rejected the upload. Check its details${persistenceFailure ? "; the recovery record could not be cleared" : ""}. ${state === "failed" ? "Go Back and review before trying again." : "Retry installation sends the reviewed firmware again."}</p>` : uploadUnknown ? html`<p>The upload may have reached the meter. Retry installation sends the reviewed firmware again so completion can be confirmed. The saved YAML cannot be rolled back after an OTA attempt.</p>` : persistenceFailure ? unchanged ? html`<p>No firmware was installed. Go Back, reload the configuration, and confirm again.</p>` : deviceVerified ? html`<p>The meter accepted and verified the firmware. Retry completion to save the Helper data without uploading again, or use Back to reload the installed configuration.</p>` : html`<p>The firmware upload completed, but meter verification failed and the recovery record could not be cleared. Retry verification checks the meter without uploading again.</p>`
            : html`<p>${status?.evidence.join(", ") || "The operation did not complete."}</p>`}
          ${status?.rollback_available ? html`<button class="danger" @click=${rollback} ?disabled=${busy}>${pendingAction === "rollback" ? "Rolling back…" : "Rollback"}</button>` : ""}
        </div>
      ` : ""}
      ${validationFailed ? html`<div class="recovery-panel" role="status"><strong>ESPHome rejected the config (code ${status?.validation_detail?.code ?? "unavailable"})</strong><p>Original config restored. Review the changes and open ESPHome Device Builder logs for the validation error.</p></div>` : ""}
      ${status?.failure ? html`<div class="recovery-panel" role="status">
        ${failureMessage && !uploadUnknown ? html`<p>${failureMessage}</p>` : html`<p>Open ESPHome Device Builder details for the failed operation.</p>`}
        ${status.failure.context.map(([key, value]) => html`<p>${key === "secret_name" ? "Required secret" : key === "component" ? "Component" : key === "field" ? "Option" : "Package"}: <code>${value}</code></p>`)}
      </div>` : ""}
      ${waitingForStartup ? html`<div class="job-progress" role="status" aria-live="polite">
        <span>Meter rebooting; waiting for startup verification.</span>
        <progress max="100" aria-label="Waiting for meter startup"></progress>
      </div>` : ""}

      ${status?.validation_detail ? html`<dl class="status-list evidence-list">
        <div><dt>Validation code</dt><dd>${status.validation_detail.code ?? "unavailable"}</dd></div>
        <div><dt>Errors</dt><dd>${status.validation_detail.error_record_count} records (${status.validation_detail.reported_error_count === null ? "unreported" : `${status.validation_detail.reported_error_count} reported`})</dd></div>
        <div><dt>Warnings</dt><dd>${status.validation_detail.warning_record_count} records (${status.validation_detail.reported_warning_count === null ? "unreported" : `${status.validation_detail.reported_warning_count} reported`})</dd></div>
      </dl>` : ""}
      ${progressAction ? html`<div class="job-progress" role="status" aria-live="polite">
        <span>${progressAction} progress: ${percentage === null ? "in progress" : `${percentage}%`}</span>
        ${percentage === null
          ? html`<progress max="100" aria-label="${progressAction} progress: in progress"></progress>`
          : html`<progress max="100" value=${percentage} aria-label="${progressAction} progress: ${percentage}%"></progress>`}
      </div>` : ""}
      <footer class="action-footer">
        <button class="secondary" @click=${back} ?disabled=${busy || reviewBackBusy || !canLeaveTransaction(status, true)} aria-describedby=${!canLeaveTransaction(status, true) ? "transaction-back-reason" : ""}>${reviewBackBusy ? "Loading…" : "Back"}</button>
      ${unchanged ? html`<div class="confirmation-actions">
        ${state === "previewed" ? html`<button class="primary" @click=${apply} ?disabled=${busy || reviewBackBusy || correctionPending}>${pendingAction === "apply" ? "Confirming…" : "Confirm unchanged configuration"}</button>` : ""}
      </div>` : html`<div class="confirmation-actions">
        ${state === "previewed" ? html`<button class="primary" @click=${apply} ?disabled=${busy || reviewBackBusy || correctionPending}>${pendingAction === "apply" ? "Applying…" : labels.apply}</button>` : ""}
        ${state === "validated" ? html`<button class="primary" @click=${compile} ?disabled=${busy || reviewBackBusy || correctionPending}>${pendingAction === "compile" ? "Compiling…" : labels.compile}</button>` : ""}
        ${state === "install_confirmation_required" || retryClear ? html`<button class="primary" @click=${install} ?disabled=${busy || reviewBackBusy || correctionPending}>${pendingAction === "install" ? retryableInstall && !retryUpload ? "Checking…" : "Installing…" : retryClear ? "Retry clearing saved flash values" : retryUpload && state === "install_confirmation_required" ? "Retry installation" : persistenceFailure && deviceVerified ? "Finish saving Helper data" : retryableInstall ? "Retry verification" : labels.install}</button>` : ""}
      </div>`}
        ${state === "verified" && !retryClear ? html`<button class="primary" data-action="continue" @click=${continueFlow} ?disabled=${busy || reviewBackBusy || correctionPending}>Continue</button>` : ""}
      </footer>
      ${!canLeaveTransaction(status, true) ? html`<p id="transaction-back-reason" class="field-help">${backBlockedReason}</p>` : ""}
    </section>
  `;
}
