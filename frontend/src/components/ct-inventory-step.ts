import { html, nothing, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import type {
  ChannelSettings,
  CircuitAggregate,
  CircuitRole,
  CtChange,
  CtInventory,
  CtPreset,
  MeterConfiguration,
  MeterConfigurationRequest,
  TotalsInventory,
} from "../types";
import { derivedParentId, reparentAggregate } from "../total-graph";
import { moveTab } from "./tab-keyboard";
import { defaultTotalsSection } from "./default-totals-section";
import { automaticTotalsSection } from "./automatic-totals-section";
import { advancedTotalsEditor } from "./advanced-totals-editor";
import { totalsMigrationReview } from "./totals-migration-review";

export interface CtDraft {
  name: string;
  modelId: string;
  multiplier: number;
  customGainCt?: number | undefined;
  burdenAcknowledged: boolean;
  expanded: boolean;
  technicalExpanded?: boolean;
  preserveExistingGain?: boolean;
  multiplierMode?: "automatic" | "manual";
}

export function recommendedReportingMultiplier(
  ratedCurrentA: number,
): 1 | 2 | 4 | 8 | null {
  if (!Number.isFinite(ratedCurrentA) || ratedCurrentA < 0) return null;
  return ratedCurrentA <= 65.535
    ? 1
    : ratedCurrentA <= 131.07
      ? 2
      : ratedCurrentA <= 262.14
        ? 4
        : ratedCurrentA <= 524.28
          ? 8
          : null;
}

const resultingGain = (
  preset: CtPreset | undefined,
  multiplier: number,
  customGain?: number,
) =>
  (preset?.default_gain_ct ?? customGain) == null ||
  !Number.isFinite(multiplier) ||
  multiplier <= 0
    ? null
    : Math.round((preset?.default_gain_ct ?? customGain!) / multiplier);

export interface CircuitEditorState {
  search: string;
  selected: number[];
  dirtyChannels: number[];
  meterCount: number;
  labelCount: number;
  hasEdits: boolean;
  showLive?: boolean;
  validationState?: "pending" | "failed" | "ready";
  validationError?: string;
}
export interface BulkCircuitPatch {
  enabled?: boolean;
  role?: CircuitRole;
  modelId?: string;
}
export interface CtInventoryData {
  editor?: CircuitEditorState;
  totalsOnly?: boolean;
  totalsFromHome?: boolean;
  inventory: CtInventory;
  board: number;
  drafts: Map<number, CtDraft>;
  labelOnly?: boolean;
  busy?: boolean;
  configuration?: MeterConfigurationRequest | null;
  managedTotals?: boolean;
  managedTotalsReason?: string;
  allowPreserveExistingGain?: boolean;
  continueAllowed?: boolean;
  totals?: TotalsInventory | null;
  nativeTotalsReadable?: boolean;
  nativeTotalsWritable?: boolean;
  nativePreview?: import("../types").TotalGraphPreview | null;
  freshTotals?: boolean;
  nativeGraphState?: "ready" | "pending" | "invalid";
  automaticTotalsWritable?: boolean;
  meterInventory?: MeterConfiguration | null;
  automaticSourcesFresh?: boolean;
  existingConfiguration?: MeterConfigurationRequest | null;
  reviewRequirements?: TemplateResult | typeof nothing;
  actionLabel?: string;
  busyLabel?: string;
  blockedReason?: string;
  impact?: import("../types").ConfigurationImpact | null;
}
export interface CtInventoryActions {
  editorSearch?: (value: string) => void;
  toggleSelection?: (channel: number) => void;
  undoChannel?: (channel: number) => void;
  discardAll?: () => void;
  openTotals?: () => void;
  openLive?: () => void;
  fixChannel?: (channel: number, field?: string) => void;
  retryValidation?: () => void;
  applyBulk?: (channels: number[], patch: BulkCircuitPatch) => void;
  setBoard: (board: number) => void;
  update: (channel: number, patch: Partial<CtDraft>) => void;
  back: () => void;
  review: () => void;
  setLabelOnly?: (value: boolean) => void;
  skip?: () => void;
  updateConfiguration?: (configuration: MeterConfigurationRequest) => void;
  disableChannel?: (channel: number) => void;
}

export function ctInventoryStep(
  data: CtInventoryData,
  actions: CtInventoryActions,
): TemplateResult {
  const {
    inventory,
    board,
    drafts,
    labelOnly = false,
    busy = false,
    configuration = null,
    managedTotals = true,
    managedTotalsReason = "",
    allowPreserveExistingGain = false,
    continueAllowed = true,
    totals = null,
    nativeTotalsReadable = false,
    nativeTotalsWritable = false,
    nativePreview = null,
    freshTotals = true,
    nativeGraphState = "ready",
    automaticTotalsWritable = false,
    meterInventory = null,
    automaticSourcesFresh = freshTotals,
    existingConfiguration = null,
    reviewRequirements = nothing,
    actionLabel = "Review configuration changes",
    busyLabel = "Preparing configuration review...",
    impact = null,
    blockedReason = "",
  } = data;
  const {
    setBoard,
    update,
    back,
    review,
    updateConfiguration = () => undefined,
    disableChannel = () => undefined,
    setLabelOnly,
    skip,
  } = actions;
  const boardCount = Math.ceil(inventory.channels.length / 6);
  const search = data.editor?.search.trim().toLowerCase() ?? "";
  const rows = inventory.channels
    .filter(
      (channel) =>
        channel.address.board_index === board &&
        (!search ||
          `${channel.channel} ct${channel.channel} ${drafts.get(channel.channel)?.name ?? channel.name}`
            .toLowerCase()
            .includes(search)),
    )
    .slice(0, 8);
  const referenceByGroup = new Map(
    configuration?.meter.voltage_references.flatMap((reference) =>
      reference.group_keys.map((group) => [group, reference] as const),
    ) ?? [],
  );
  const preserveNamedAutomaticDraft =
    configuration?.automatic_totals.some((item) => item.name !== undefined) ===
    true;
  const patchChannel = (channel: number, patch: Partial<ChannelSettings>) =>
    configuration &&
    updateConfiguration({
      ...configuration,
      channels: configuration.channels.map((item) =>
        item.channel === channel ? { ...item, ...patch } : item,
      ),
    });
  if (data.totalsOnly)
    return html`<section class="step-content totals-screen">
      <h2>Optional totals</h2>
      <p>
        Combine CT readings for whole-home monitoring, a circuit, two-pole load,
        solar, subpanel, or a custom total. Review each formula and overlapping
        sources below.
      </p>
      <nav class="total-goals" aria-label="Choose total goal">
        ${(
          [
            ["Whole home", "grid"],
            ["Circuit", "branch"],
            ["Two pole", "two_pole"],
            ["Solar", "solar"],
            ["Subpanel", "subpanel"],
            ["Custom", "custom"],
          ] as const
        ).map(
          ([goal, role]) =>
            html`<button
              class="secondary"
              ?disabled=${!managedTotals || !configuration}
              @click=${async (event: Event) => {
                if (!configuration || !managedTotals) return;
                const root = (
                  event.currentTarget as HTMLElement
                ).getRootNode() as ParentNode;
                const ids = new Set(
                  configuration.aggregates.map((item) => item.aggregate_id),
                );
                let number = 1;
                while (ids.has(`aggregate-${number}`)) number++;
                updateConfiguration({
                  ...configuration,
                  aggregates: [
                    ...configuration.aggregates,
                    {
                      aggregate_id: `aggregate-${number}`,
                      name: `${goal} total ${number}`,
                      role,
                      sources: [],
                      measurement_method:
                        role === "two_pole" ? "two_ct_sum" : "direct",
                      energy_mode:
                        role === "solar"
                          ? "generation"
                          : role === "grid" &&
                              configuration.channels.some(
                                (channel) =>
                                  channel.enabled && channel.role === "solar",
                              )
                            ? "bidirectional"
                            : "consumption",
                      outputs: { watts: true, amps: false, kwh: true },
                      origin: "advanced",
                    },
                  ],
                });
                await Promise.resolve();
                const input = root.querySelector<HTMLInputElement>(
                  `[aria-label="aggregate-${number} aggregate name"]`,
                );
                const details = input?.closest("details");
                if (details) details.open = true;
                input?.focus();
                input?.scrollIntoView?.({ block: "center" });
              }}
            >
              Add ${goal.toLowerCase()} total
            </button>`,
        )}
      </nav>
      ${configuration && meterInventory ? totalsMigrationReview(meterInventory, updateConfiguration, nativePreview, freshTotals) : nothing}
      ${configuration && totals ? defaultTotalsSection(configuration, totals, nativeTotalsReadable, nativeTotalsWritable, updateConfiguration, nativeGraphState, meterInventory?.capabilities.reason_codes, existingConfiguration) : nothing}
      ${configuration && totals ? automaticTotalsSection(configuration, freshTotals || preserveNamedAutomaticDraft ? totals : null, automaticTotalsWritable, updateConfiguration, existingConfiguration) : nothing}
      ${configuration ? advancedTotalsEditor(configuration, drafts, updateConfiguration, managedTotals, managedTotalsReason, totals, nativePreview, freshTotals, automaticSourcesFresh, existingConfiguration) : nothing}
      <footer class="action-footer">
        <div class="totals-validation" role="status">
          ${ctDraftBlockedReason(inventory, drafts, false, existingConfiguration) || (data.editor?.validationState === "failed" ? data.editor.validationError || "Total graph validation failed." : data.editor?.validationState === "pending" || nativeGraphState === "pending" ? "Checking total formulas…" : !continueAllowed ? blockedReason || "Complete the total sources and measurement method below before reviewing." : data.editor?.hasEdits ? "Draft changes are ready to review." : "Totals are optional. Return when finished.")}
        </div>
        ${
          !draftsAreValid(inventory, drafts, false, existingConfiguration)
            ? html`<button
                class="secondary"
                @click=${() => {
                  const channel = Number(
                    ctDraftBlockedReason(
                      inventory,
                      drafts,
                      false,
                      existingConfiguration,
                    ).match(/^CT(\d+)/)?.[1],
                  );
                  if (channel) actions.fixChannel?.(channel);
                }}
              >
                Fix
                ${ctDraftBlockedReason(inventory, drafts, false, existingConfiguration).match(/^CT\d+/)?.[0] ?? "circuit"}
              </button>`
            : nothing
        }
        ${data.editor?.validationState === "failed" ? html`<button class="secondary" @click=${actions.retryValidation}>Retry validation</button>` : nothing}
        <button class="secondary" @click=${back}>
          ${data.totalsFromHome ? "Back to meter" : "Back to circuits"}
        </button>
        ${data.editor?.hasEdits ? html`<button class="primary" data-action="continue" ?disabled=${busy || !continueAllowed || !draftsAreValid(inventory, drafts, false, existingConfiguration)} @click=${review}>${busy ? busyLabel : "Review configuration changes"}</button>` : nothing}
      </footer>
    </section>`;
  return html`
    <section
      class=${`step-content ct-step${data.editor ? " compact-editor" : ""}`}
      aria-labelledby="step-heading"
    >

      ${
        setLabelOnly
          ? html`<fieldset class="name-mode" ?disabled=${busy}>
              <legend>Edit target</legend>
              <label
                ><input
                  type="radio"
                  name="name-mode"
                  .checked=${!labelOnly}
                  @change=${() => setLabelOnly(false)}
                />Meter configuration</label
              ><label
                ><input
                  type="radio"
                  name="name-mode"
                  .checked=${labelOnly}
                  @change=${() => setLabelOnly(true)}
                />Home Assistant names only</label
              >
            </fieldset>`
          : nothing
      }
      ${data.editor ? editorToolbar(data, actions) : nothing}
      <div class="editor-guides">
      ${
        labelOnly
          ? nothing
          : html`<details class="editor-safety" ?open=${!data.editor}>
              <summary>CT wiring safety</summary>
              <p class="info-band">
                CT numbering starts at the top-left connector on each board and
                continues counterclockwise, then continues upward through the
                board stack. A circuit's voltage reference is determined by the
                physical voltage setup and cannot be changed in software.
              </p>
              <p class="warning-band" role="note">
                <strong>Physical work required:</strong> CT wiring and panel
                changes must be performed safely; the helper cannot verify them.
              </p>
            </details>`
      }
      ${
        data.editor && !labelOnly
          ? html`<details class="ct-board-map">
              <summary>CT connector map</summary>
              <p>
                Component side facing you, ESP32 3.3 V corner at the top-left;
                AC input at the bottom. Left side top to bottom:
                CT${board * 6 + 1}, CT${board * 6 + 2}, CT${board * 6 + 3};
                right side top to bottom: CT${board * 6 + 6},
                CT${board * 6 + 5}, CT${board * 6 + 4}.
              </p>
              <div
                class="physical-ct-ports"
                aria-label="Physical CT connector map"
              >
                ${[1, 6, 2, 5, 3, 4].map((port) => html`<button class="secondary" @click=${() => actions.fixChannel?.(board * 6 + port, "name")}>CT${board * 6 + port}</button>`)}
              </div>
              <small
                ><a
                  href="https://github.com/CircuitSetup/Expandable-6-Channel-ESP32-Energy-Meter/blob/master/Images/6-channel_diagram.png"
                  target="_blank"
                  rel="noopener noreferrer"
                  >CircuitSetup connector diagram</a
                ></small
              >
            </details>`
          : nothing
      }
      </div>
      <div
        class="board-tabs"
        role="tablist"
        aria-label="Meter boards"
        aria-orientation="horizontal"
      >
        ${Array.from(
          { length: boardCount },
          (_, index) => html`
            <button
              ?disabled=${busy}
              role="tab"
              id=${`board-tab-${index}`}
              data-board-tab=${index}
              aria-selected=${index === board}
              aria-controls="board-panel"
              tabindex=${index === board ? "0" : "-1"}
              @keydown=${(event: KeyboardEvent) => moveTab(event, index)}
              @click=${() => setBoard(index)}
            >
              ${index === 0 ? "Main Board" : `Add-on ${index}`} ·
              CT${index * 6 + 1}–${Math.min(index * 6 + 6, inventory.channels.length)}${
                data.editor
                  ? ` · ${
                      inventory.channels.filter(
                        (channel) =>
                          channel.address.board_index === index &&
                          (!drafts.get(channel.channel) ||
                            Boolean(checkName(drafts.get(channel.channel)!.name)) ||
                            !labelOnly && !validDraft(
                              inventory,
                              drafts.get(channel.channel)!,
                              existingConfiguration?.channels.find(
                                (item) => item.channel === channel.channel,
                              ),
                            )),
                      ).length
                    } incomplete`
                  : ""
              }
            </button>
          `,
        )}
      </div>

      <div
        id="board-panel"
        role="tabpanel"
        aria-labelledby=${`board-tab-${board}`}
      >
        <div
          class=${`ct-table${labelOnly ? " ct-names-only" : ""}`}
          role="table"
          aria-rowcount=${inventory.channels.length + 1}
        >
          <div class="ct-header" role="row" aria-rowindex="1">
            <span role="columnheader">CT</span
            >${labelOnly ? html`<span role="columnheader">Home Assistant name</span>` : html`<span role="columnheader">Used</span><span role="columnheader">Circuit name</span><span role="columnheader">Circuit type</span><span role="columnheader">CT model / rating</span><span role="columnheader">Range status</span>`}
          </div>
          <div class="ct-window" aria-label="Current transformers">
            ${rows.map((channel) => {
              const draft = drafts.get(channel.channel) ?? {
                name: channel.name,
                modelId: channel.selected_model_id ?? "",
                multiplier: channel.reporting_multiplier,
                burdenAcknowledged: false,
                expanded: false,
              };
              const preset = inventory.catalog.presets.find(
                (item) => item.model_id === draft.modelId,
              );
              const gain = resultingGain(
                preset,
                draft.multiplier,
                draft.modelId === "custom" ? draft.customGainCt : undefined,
              );
              const existing = existingConfiguration?.channels.find(
                (item) => item.channel === channel.channel,
              );
              const retained = keepsExistingCtSettings(draft, existing);
              const recommendation = preset
                ? recommendedReportingMultiplier(preset.rated_current_a)
                : null;
              const effectiveRange = draft.multiplier * 65.535;
              const circuit = configuration?.channels.find(
                (item) => item.channel === channel.channel,
              );
              const fieldProblem = ctDraftBlockedReason(
                { ...inventory, channels: [channel] },
                new Map([[channel.channel, draft]]),
                labelOnly,
                existingConfiguration,
              );
              const reference = referenceByGroup.get(
                `${channel.address.board_index === 0 ? "main" : `addon${channel.address.board_index}`}_${channel.address.group_index + 1}`,
              );
              if (labelOnly && data.editor)
                return html`<div class="circuit-summary ct-name-summary">
                  <strong>CT${channel.channel}</strong
                  ><label
                    ><input
                      aria-label=${`CT${channel.channel} name`}
                      aria-invalid=${Boolean(fieldProblem)}
                      .value=${live(draft.name)}
                      @input=${(event: Event) => update(channel.channel, { name: (event.target as HTMLInputElement).value })}
                    /><small>Home Assistant name</small>
                    ${fieldProblem ? html`<small class="ct-field-error">${fieldProblem}</small>` : nothing}</label
                  ><button
                    class="secondary"
                    aria-label=${`Undo CT${channel.channel}`}
                    ?disabled=${!data.editor.dirtyChannels.includes(channel.channel)}
                    @click=${() => actions.undoChannel?.(channel.channel)}
                  >
                    Undo
                  </button>
                </div>`;
              if (labelOnly)
                return html`<div
                  class="ct-row ct-name-row"
                  data-ct-row
                  role="row"
                  aria-rowindex=${channel.channel + 1}
                  aria-label=${`CT${channel.channel}`}
                >
                  <strong role="cell">CT${channel.channel}</strong
                  ><label role="cell"
                    ><span class="mobile-label">Home Assistant name</span
                    ><input
                      aria-label=${`CT${channel.channel} name`}
                      .value=${live(draft.name)}
                      @input=${(event: Event) => update(channel.channel, { name: (event.target as HTMLInputElement).value })}
                  /></label>
                </div>`;
              if (!data.editor && circuit && !circuit.enabled)
                return html`<div
                  class="ct-row ct-unused-row"
                  data-ct-row
                  role="row"
                  aria-rowindex=${channel.channel + 1}
                  aria-label=${`CT${channel.channel}`}
                >
                  <strong role="cell">CT${channel.channel}</strong
                  ><label role="cell" class="check-row"
                    ><input
                      type="checkbox"
                      aria-label=${`CT${channel.channel} used`}
                      .checked=${false}
                      @change=${() => patchChannel(channel.channel, { enabled: true, role: circuit.role === "unused" ? "branch" : circuit.role })}
                    />Used</label
                  >
                  <span role="cell" aria-colspan="4"
                    >${draft.name} - unused; saved CT settings kept.</span
                  >
                </div>`;
              return html`
                ${
                  data.editor
                    ? html`<div
                        class="circuit-summary"
                        data-channel=${channel.channel}
                      >
                        <label class="ct-select"
                          ><input
                            type="checkbox"
                            aria-label=${`Select CT${channel.channel}`}
                            .checked=${data.editor.selected.includes(channel.channel)}
                            @change=${() => actions.toggleSelection?.(channel.channel)}
                          />CT${channel.channel}</label
                        >
                        <label
                          ><input
                            aria-label=${`CT${channel.channel} name`}
                            aria-invalid=${Boolean(checkName(draft.name))}
                            .value=${live(draft.name)}
                            @input=${(event: Event) => update(channel.channel, { name: (event.target as HTMLInputElement).value })}
                          /><small
                            >${circuit?.enabled === false ? "Unused" : "Used"} ·
                            ${preset ? `${preset.rated_current_a} A` : draft.modelId || "Choose model"}
                            ·
                            ${circuit ? roleLabel(circuit.role) : "Circuit"}</small
                          >
                          ${fieldProblem ? html`<small class="ct-field-error" id=${`ct-error-${channel.channel}`}>${fieldProblem}</small>` : nothing}
                        </label>
                        <button
                          class="secondary"
                          aria-label=${`Undo CT${channel.channel}`}
                          ?disabled=${!data.editor.dirtyChannels.includes(channel.channel)}
                          @click=${() => actions.undoChannel?.(channel.channel)}
                        >
                          Undo
                        </button>
                        <button
                          class="secondary"
                          aria-label=${`Edit CT${channel.channel}`}
                          aria-expanded=${draft.expanded}
                          @click=${() => update(channel.channel, { expanded: !draft.expanded })}
                        >
                          ${draft.expanded ? "Close" : "Edit"}
                        </button>
                      </div>`
                    : nothing
                }
                <div
                  class="circuit-expanded"
                  ?hidden=${Boolean(data.editor && !draft.expanded)}
                >
                  <div
                    class="ct-row"
                    data-ct-row
                    data-ct-group=${channel.address.group_index}
                    role="row"
                    aria-rowindex=${channel.channel + 1}
                    aria-label=${`CT${channel.channel}`}
                  >
                    <strong class="ct-index" role="cell"
                      >CT${channel.channel}</strong
                    >
                    ${
                      circuit
                        ? html`<label role="cell" class="check-row"
                            ><span class="mobile-label">Used</span
                            ><input
                              type="checkbox"
                              aria-label=${`CT${channel.channel} used`}
                              .checked=${circuit.enabled}
                              @change=${(event: Event) =>
                                (event.target as HTMLInputElement).checked
                                  ? patchChannel(channel.channel, {
                                      enabled: true,
                                      role:
                                        circuit.role === "unused"
                                          ? "branch"
                                          : circuit.role,
                                    })
                                  : disableChannel(channel.channel)}
                          /></label>`
                        : html`<span role="cell"
                            ><span class="mobile-label">Used</span>—</span
                          >`
                    }
                    <label role="cell"
                      ><span class="mobile-label">Circuit name</span
                      ><input
                        aria-label=${`CT${channel.channel}${data.editor ? " detail" : ""} name`}
                        .value=${live(draft.name)}
                        @input=${(event: Event) => update(channel.channel, { name: (event.target as HTMLInputElement).value })}
                    /></label>
                    ${
                      circuit
                        ? html`<label role="cell"
                            ><span class="mobile-label">Circuit type</span
                            ><select
                              aria-label=${`CT${channel.channel} role`}
                              .value=${circuit.role}
                              ?disabled=${!circuit.enabled}
                              @change=${(event: Event) => patchChannel(channel.channel, { role: (event.target as HTMLSelectElement).value as ChannelSettings["role"] })}
                            >
                              ${ROLES.filter((role) => role !== "unused").map((role) => html`<option value=${role} ?selected=${role === circuit.role}>${roleLabel(role)}</option>`)}
                            </select></label
                          >`
                        : html`<span role="cell"
                            ><span class="mobile-label">Role</span>—</span
                          >`
                    }
                    <div role="cell" class="ct-model-field">
                      <label
                        ><span class="mobile-label">CT model / rating</span
                        ><select
                          aria-label=${`CT${channel.channel} model`}
                          aria-invalid=${!draft.preserveExistingGain && !draft.modelId}
                          aria-describedby=${fieldProblem ? `ct-error-${channel.channel}` : nothing}
                          .value=${draft.modelId}
                          ?disabled=${labelOnly || draft.preserveExistingGain}
                          @change=${(event: Event) => {
                            const modelId = (event.target as HTMLSelectElement)
                              .value;
                            const selectedPreset =
                              inventory.catalog.presets.find(
                                (item) => item.model_id === modelId,
                              );
                            update(channel.channel, {
                              modelId,
                              preserveExistingGain: false,
                              multiplier:
                                draft.multiplierMode === "manual"
                                  ? draft.multiplier
                                  : selectedPreset
                                    ? (recommendedReportingMultiplier(
                                        selectedPreset.rated_current_a,
                                      ) ?? draft.multiplier)
                                    : draft.multiplier,
                              multiplierMode:
                                draft.multiplierMode ?? "automatic",
                              burdenAcknowledged:
                                (existing
                                  ? existing.burden_output_acknowledged
                                  : channel.selection_verified_against_config) &&
                                modelId === channel.selected_model_id &&
                                (modelId === "custom" ||
                                  selectedPreset?.requires_burden_jumper_cut ===
                                    true),
                              expanded: false,
                            });
                          }}
                        >
                          <option value="" ?selected=${draft.modelId === ""}>
                            Choose model
                          </option>
                          ${inventory.catalog.presets.map((item) => html`<option value=${item.model_id} ?selected=${draft.modelId === item.model_id}>${item.label}</option>`)}
                          <option
                            value="custom"
                            ?selected=${draft.modelId === "custom"}
                          >
                            Custom Gain
                          </option></select
                        >${preset ? html`<small>${preset.rated_current_a} A</small>` : nothing}<span
                          class="sr-status"
                          data-voltage-reference
                          >${reference?.label || reference?.reference_id || circuit?.voltage_reference_id || "—"}</span
                        ></label
                      >
                      ${
                        !draft.preserveExistingGain &&
                        draft.modelId === "custom"
                          ? html`<div class="ct-detail custom-fields">
                              <label
                                >Custom Gain
                                <input
                                  type="number"
                                  min="1"
                                  max="65535"
                                  step="1"
                                  aria-label=${`CT${channel.channel} custom gain`}
                                  aria-invalid=${!Number.isInteger(draft.customGainCt) || draft.customGainCt! < 1 || draft.customGainCt! > 65535}
                                  aria-describedby=${fieldProblem ? `ct-error-${channel.channel}` : nothing}
                                  ?disabled=${labelOnly}
                                  .value=${draft.customGainCt === undefined ? "" : String(draft.customGainCt)}
                                  @input=${(event: Event) => update(channel.channel, { customGainCt: Number((event.target as HTMLInputElement).value) })}
                              /></label>
                            </div>`
                          : nothing
                      }
                      ${retained && !draft.burdenAcknowledged && (draft.modelId === "custom" || preset?.requires_burden_jumper_cut) ? html`<p class="info-band">Existing CT settings retained. Changing CT settings requires any applicable burden-output confirmation.</p>` : nothing}
                      ${
                        !draft.preserveExistingGain &&
                        !retained &&
                        (draft.modelId === "custom" ||
                          preset?.requires_burden_jumper_cut)
                          ? html`<div class="warning-band">
                              <label class="check-row"
                                ><input
                                  type="checkbox"
                                  aria-label=${`CT${channel.channel} burden output acknowledgement`}
                                  ?disabled=${labelOnly}
                                  .checked=${draft.burdenAcknowledged}
                                  @change=${(event: Event) => update(channel.channel, { burdenAcknowledged: (event.target as HTMLInputElement).checked })}
                                />
                                I checked the burden-output requirement for
                                CT${channel.channel}</label
                              >
                            </div>`
                          : nothing
                      }
                    </div>
                    <span role="cell"
                      ><span class="mobile-label">Range status</span
                      >${draft.preserveExistingGain ? "Existing gain kept" : recommendation === null && preset ? "Rating exceeds ×8 range" : effectiveRange < (preset?.rated_current_a ?? 0) ? `Too small: ${effectiveRange} A` : `Up to ${effectiveRange} A`}</span
                    >
                  </div>
                  ${
                    allowPreserveExistingGain &&
                    !channel.selection_verified_against_config &&
                    channel.raw_gain_ct > 0
                      ? html`<label class="check-row preserve-gain"
                          ><input
                            type="checkbox"
                            aria-label=${`CT${channel.channel} keep existing gain`}
                            ?disabled=${labelOnly}
                            .checked=${draft.preserveExistingGain === true}
                            @change=${(event: Event) => update(channel.channel, { preserveExistingGain: (event.target as HTMLInputElement).checked, expanded: true })}
                          />Keep existing gain; CT model not recorded.</label
                        >`
                      : nothing
                  }
                  ${!draft.preserveExistingGain && preset && (recommendation === null || effectiveRange < preset.rated_current_a) ? html`<div class="warning-band" role="status">CT${channel.channel}: this selection needs a range of at least ${preset.rated_current_a} A. Continue is blocked.${recommendation ? html`<button class="secondary" @click=${() => update(channel.channel, { multiplier: recommendation, multiplierMode: "automatic" })}>Use valid ×${recommendation} range</button>` : nothing}</div>` : nothing}
                  <details
                    class="technical-details"
                    ?open=${data.editor ? draft.technicalExpanded === true : draft.expanded}
                    @toggle=${(event: Event) => update(channel.channel, data.editor ? { technicalExpanded: (event.currentTarget as HTMLDetailsElement).open } : { expanded: (event.currentTarget as HTMLDetailsElement).open })}
                  >
                    <summary>Technical details</summary>
                    <dl class="ct-detail">
                      <div>
                        <dt>Raw gain</dt>
                        <dd>${channel.raw_gain_ct}</dd>
                      </div>
                      <div>
                        <dt>Divided gain</dt>
                        <dd>${gain ?? "—"}</dd>
                      </div>
                      <div>
                        <dt>Voltage reference</dt>
                        <dd data-voltage-reference>
                          ${reference?.label || reference?.reference_id || circuit?.voltage_reference_id || "—"}
                        </dd>
                      </div>
                      <div class="ct-reporting-multiplier">
                        <dt>Reporting multiplier</dt>
                        <dd>
                          <label class="check-row"
                            ><input
                              type="checkbox"
                              aria-label=${`CT${channel.channel} manual multiplier`}
                              ?checked=${draft.multiplierMode === "manual"}
                              ?disabled=${labelOnly || draft.preserveExistingGain}
                              @change=${(event: Event) => update(channel.channel, { multiplierMode: (event.target as HTMLInputElement).checked ? "manual" : "automatic", multiplier: (event.target as HTMLInputElement).checked ? draft.multiplier : (recommendation ?? draft.multiplier) })}
                            />
                            Manual override</label
                          >
                          <select
                            aria-label=${`CT${channel.channel} multiplier`}
                            .value=${String(draft.multiplier)}
                            ?disabled=${labelOnly || draft.preserveExistingGain || draft.multiplierMode !== "manual"}
                            @change=${(event: Event) => update(channel.channel, { multiplier: Number((event.target as HTMLSelectElement).value), multiplierMode: "manual" })}
                          >
                            ${[1, 2, 4, 8].map((value) => html`<option value=${value} ?selected=${draft.multiplier === value}>×${value}</option>`)}
                          </select>
                        </dd>
                      </div>
                      <div>
                        <dt>Rated current</dt>
                        <dd>
                          ${preset?.rated_current_a ?? "Custom"}${preset ? " A" : ""}
                        </dd>
                      </div>
                      <div>
                        <dt>Output</dt>
                        <dd>${preset?.secondary ?? "Custom"}</dd>
                      </div>
                      <div>
                        <dt>Official default gain</dt>
                        <dd>${preset?.default_gain_ct ?? "Custom"}</dd>
                      </div>
                      <div>
                        <dt>Burden note</dt>
                        <dd>
                          ${preset?.notes || (preset?.requires_burden_jumper_cut ? "Review burden jumper." : "No special burden change.")}
                        </dd>
                      </div>
                    </dl>
                  </details>
                </div>
              `;
            })}
          </div>
        </div>
      </div>
      <p>
        ${labelOnly ? "Edit the names shown in Home Assistant." : "Choose a CT model for each used circuit. Reporting range is set automatically."}
      </p>
      ${
        meterInventory && !labelOnly
          ? html`<div class="graph-status">
              <details>
                <summary>Measurement details</summary>
                ${impact ? html`<p>${impact.enabled_channel_count} enabled channels; ${impact.numeric_entity_count + impact.text_entity_count} ${meterInventory.totals.migration.native_visibility_resolved ? "Helper-managed measurements" : "confirmed Helper-managed measurements (incomplete: native visibility unresolved)"} (${impact.numeric_entity_count} numeric, ${impact.text_entity_count} text), ${impact.energy_entity_count} energy; ${impact.public_total_entity_count} public total entities; ${impact.internal_total_sensor_count} internal total sensors; approximately ${impact.approximate_publications_per_second.toFixed(1)} publications/sec.</p>` : html`<p role="status">${nativeGraphState === "pending" ? "Updating total graph and counts…" : "Total graph unavailable: correct the draft before reviewing counts."}</p>`}
              </details>
            </div>`
          : nothing
      }
      ${impact && impact.numeric_entity_count + impact.text_entity_count >= 100 && !labelOnly ? html`<p class="warning-band" role="status">Warning: high entity count. Review enabled measurements if Home Assistant becomes slow.</p>` : nothing}
      <p class="row-count">
        Showing ${rows[0]?.channel ?? 0}–${rows.at(-1)?.channel ?? 0} of
        ${inventory.channels.length} CTs
      </p>
      ${data.editor && !data.totalsOnly && !labelOnly ? html`<div class="editor-totals-summary"><strong>Optional totals</strong><span>${configuration?.aggregates.length ?? 0} custom totals. Review formulas and overlapping sources before applying.</span><button class="secondary" @click=${actions.openTotals}>Configure totals</button></div>` : nothing}
      ${
        !data.editor || data.totalsOnly
          ? html`
              ${!labelOnly && configuration && meterInventory ? totalsMigrationReview(meterInventory, updateConfiguration, nativePreview, freshTotals) : nothing}
              ${!labelOnly && configuration && totals ? defaultTotalsSection(configuration, totals, nativeTotalsReadable, nativeTotalsWritable, updateConfiguration, nativeGraphState, meterInventory?.capabilities.reason_codes, existingConfiguration) : nothing}
              ${!labelOnly && configuration && totals ? automaticTotalsSection(configuration, freshTotals || preserveNamedAutomaticDraft ? totals : null, automaticTotalsWritable, updateConfiguration, existingConfiguration) : nothing}
              ${!labelOnly && configuration ? advancedTotalsEditor(configuration, drafts, updateConfiguration, managedTotals, managedTotalsReason, totals, nativePreview, freshTotals, automaticSourcesFresh, existingConfiguration) : nothing}
            `
          : nothing
      }
      ${reviewRequirements}
      ${!continueAllowed || !draftsAreValid(inventory, drafts, labelOnly, existingConfiguration) ? html`<p class="warning-band" role="status" data-ct-blocked-reason>${blockedReason || ctDraftBlockedReason(inventory, drafts, labelOnly, existingConfiguration) || "Resolve the configuration requirements above before continuing."}</p>` : nothing}
      ${skip && existingConfiguration && !labelOnly ? html`<p>Continue with saved meter settings to leave draft configuration changes unapplied.</p>` : nothing}
      <footer class="action-footer offset-footer">
        ${
          data.editor
            ? html`<div class="editor-validation" role="status">
                  ${ctDraftBlockedReason(inventory, drafts, labelOnly, existingConfiguration) || (data.editor.validationState === "pending" ? "Checking draft…" : data.editor.validationState === "failed" ? html`${data.editor.validationError || "Validation failed."}<button @click=${actions.retryValidation}>Retry validation</button>` : ctDraftBlockedReason(inventory, drafts, labelOnly, existingConfiguration) || `${data.editor.meterCount} meter changes · ${data.editor.labelCount} Home Assistant name changes`)}
                </div>
                ${
                  !draftsAreValid(
                    inventory,
                    drafts,
                    labelOnly,
                    existingConfiguration,
                  )
                    ? html`<button
                        class="secondary"
                        @click=${() => {
                          const issue = ctDraftBlockedReason(
                            inventory,
                            drafts,
                            labelOnly,
                            existingConfiguration,
                          );
                          const channel = Number(issue.match(/^CT(\d+)/)?.[1]);
                          if (channel)
                            actions.fixChannel?.(
                              channel,
                              issue.includes("name")
                                ? "name"
                                : issue.includes("custom gain")
                                  ? "custom gain"
                                  : issue.includes("burden")
                                    ? "burden output acknowledgement"
                                    : "model",
                            );
                        }}
                      >
                        Fix
                        ${ctDraftBlockedReason(inventory, drafts, labelOnly, existingConfiguration).match(/^CT\d+/)?.[0] ?? "first issue"}
                      </button>`
                    : nothing
                }`
            : nothing
        }
        <button class="secondary" ?disabled=${busy} @click=${back}>Back</button>
        ${skip && existingConfiguration && !labelOnly ? html`<button class="secondary" data-action="skip-circuit-changes" ?disabled=${busy} @click=${skip}>Continue to calibration with saved settings</button>` : nothing}

        <button
          class="primary"
          data-action="continue"
          ?disabled=${busy || !continueAllowed || !draftsAreValid(inventory, drafts, labelOnly, existingConfiguration)}
          @click=${review}
        >
          ${busy ? html`<span class="loading-spinner" aria-hidden="true"></span>${busyLabel}` : actionLabel}
        </button>
      </footer>
    </section>
  `;
}

function checkName(value: string): string {
  if (!value.trim()) return "enter a name.";
  if (Array.from(value.trim()).length > 64) return "shorten the name to 64 characters or fewer.";
  if (/\p{Cc}/u.test(value)) return "remove control characters from the name.";
  return "";
}

function ctDraftBlockedReason(
  inventory: CtInventory,
  drafts: Map<number, CtDraft>,
  labelOnly: boolean,
  existingConfiguration: MeterConfigurationRequest | null,
): string {
  for (const channel of inventory.channels) {
    const draft = drafts.get(channel.channel);
    const name = `CT${channel.channel}`;
    if (!draft) return `${name}: enter a name.`;
    const nameIssue = checkName(draft.name);
    if (nameIssue) return `${name}: ${nameIssue}`;
    if (
      labelOnly ||
      validDraft(
        inventory,
        draft,
        existingConfiguration?.channels.find(
          (item) => item.channel === channel.channel,
        ),
      )
    )
      continue;
    if (!draft.modelId) return `${name}: choose a CT model.`;
    if (
      draft.modelId === "custom" &&
      (!Number.isInteger(draft.customGainCt) ||
        draft.customGainCt! < 1 ||
        draft.customGainCt! > 65535)
    )
      return `${name}: enter a custom gain from 1 to 65535.`;
    const preset = inventory.catalog.presets.find(
      (item) => item.model_id === draft.modelId,
    );
    if (
      (draft.modelId === "custom" || preset?.requires_burden_jumper_cut) &&
      !draft.burdenAcknowledged &&
      !keepsExistingCtSettings(
        draft,
        existingConfiguration?.channels.find(
          (item) => item.channel === channel.channel,
        ),
      )
    )
      return `${name}: confirm the burden-output requirement beside the CT model.`;
    return `${name}: choose a valid model and reporting range.`;
  }
  return "";
}

const ROLES = [
  "grid",
  "solar",
  "generator",
  "subpanel",
  "branch",
  "two_pole",
  "custom",
  "unused",
] as const;
function roleLabel(role: CircuitRole): string {
  return role === "grid"
    ? "Mains"
    : role === "branch"
      ? "Branch circuit"
      : role.replaceAll("_", " ");
}

const channelSources = (aggregate: CircuitAggregate): number[] =>
  aggregate.sources.flatMap((source) =>
    source.kind === "channel" ? [source.channel] : [],
  );

export function circuitConfigurationIsValid(
  configuration: MeterConfigurationRequest,
  ctCount: number,
): boolean {
  const references = new Set(
    configuration.meter.voltage_references.map(
      (reference) => reference.reference_id,
    ),
  );
  const referenceByGroup = new Map(
    configuration.meter.voltage_references.flatMap((reference) =>
      reference.group_keys.map(
        (group) => [group, reference.reference_id] as const,
      ),
    ),
  );
  if (
    configuration.channels.length !== ctCount ||
    new Set(configuration.channels.map((channel) => channel.channel)).size !==
      ctCount ||
    configuration.channels.some(
      (channel) =>
        channel.channel < 1 ||
        channel.channel > ctCount ||
        !channel.name.trim() ||
        !channel.model_id.trim() ||
        !references.has(channel.voltage_reference_id) ||
        channel.enabled === (channel.role === "unused") ||
        referenceByGroup.get(
          `${channel.channel <= 6 ? "main" : `addon${Math.floor((channel.channel - 1) / 6)}`}_${Math.floor(((channel.channel - 1) % 6) / 3) + 1}`,
        ) !== channel.voltage_reference_id,
    )
  )
    return false;
  const ids = new Set<string>();
  try {
    for (const aggregate of configuration.aggregates) {
      if (
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(aggregate.aggregate_id) ||
        ids.has(aggregate.aggregate_id) ||
        !aggregate.name.trim() ||
        !aggregate.sources.length ||
        new Set(aggregate.sources.map((source) => JSON.stringify(source)))
          .size !== aggregate.sources.length
      )
        return false;
      ids.add(aggregate.aggregate_id);
      const needed =
        aggregate.measurement_method === "two_ct_sum"
          ? 2
          : aggregate.measurement_method === "direct"
            ? undefined
            : 1;
      const channels = channelSources(aggregate);
      if (
        (channels.length && channels.length !== aggregate.sources.length) ||
        (needed !== undefined &&
          (channels.length !== needed ||
            channels.length !== aggregate.sources.length)) ||
        (aggregate.energy_mode === "none" && aggregate.outputs.kwh) ||
        channels.some(
          (channel) =>
            channel < 1 ||
            channel > ctCount ||
            !configuration.channels[channel - 1]?.enabled,
        )
      )
        return false;
      const parent = derivedParentId(
        aggregate.aggregate_id,
        configuration.aggregates,
      );
      reparentAggregate(
        aggregate.aggregate_id,
        parent,
        configuration.aggregates,
      );
    }
  } catch {
    return false;
  }
  if (
    configuration.automatic_totals.some(
      (item) => item.name !== undefined && !item.name.trim(),
    )
  )
    return false;
  return true;
}

export function changesFromDrafts(
  inventory: CtInventory,
  drafts: Map<number, CtDraft>,
): CtChange[] {
  return inventory.channels.flatMap((channel) => {
    const draft = drafts.get(channel.channel);
    if (!draft || !isDirty(channel, draft)) return [];
    if (draft.preserveExistingGain)
      return [
        {
          channel: channel.channel,
          name: draft.name.trim(),
          model_id: channel.selected_model_id ?? "",
          reporting_multiplier: channel.reporting_multiplier,
        },
      ];
    const preset = inventory.catalog.presets.find(
      (item) => item.model_id === draft.modelId,
    );
    const change: CtChange = {
      channel: channel.channel,
      name: draft.name.trim(),
      model_id: draft.modelId,
      reporting_multiplier: draft.multiplier,
    };
    if (draft.modelId === "custom") {
      if (draft.customGainCt !== undefined)
        change.custom_gain_ct = draft.customGainCt;
      change.custom_label = change.name;
      change.burden_output_acknowledged = draft.burdenAcknowledged;
    } else if (preset?.requires_burden_jumper_cut) {
      change.burden_output_acknowledged = draft.burdenAcknowledged;
    }
    return [change];
  });
}

function isDirty(
  channel: CtInventory["channels"][number],
  draft: CtDraft,
): boolean {
  if (draft.preserveExistingGain) return draft.name !== channel.name;
  return (
    draft.name !== channel.name ||
    draft.modelId !== (channel.selected_model_id ?? "") ||
    draft.multiplier !== channel.reporting_multiplier ||
    (draft.modelId === "custom" &&
      resultingGain(undefined, draft.multiplier, draft.customGainCt) !==
        channel.raw_gain_ct)
  );
}

function keepsExistingCtSettings(
  draft: CtDraft,
  existing?: ChannelSettings,
): boolean {
  return Boolean(
    existing &&
    draft.modelId === existing.model_id &&
    draft.multiplier === existing.reporting_multiplier &&
    (draft.customGainCt ?? null) === existing.custom_gain_ct,
  );
}

function validDraft(
  inventory: CtInventory,
  draft: CtDraft,
  existing?: ChannelSettings,
): boolean {
  if (checkName(draft.name)) return false;
  if (draft.preserveExistingGain) return true;
  if (
    !draft.modelId ||
    ![1, 2, 4, 8].includes(draft.multiplier)
  )
    return false;
  if (draft.modelId === "custom")
    return (
      Number.isInteger(draft.customGainCt) &&
      draft.customGainCt! >= 1 &&
      draft.customGainCt! <= 65535 &&
      (draft.burdenAcknowledged || keepsExistingCtSettings(draft, existing))
    );
  const preset = inventory.catalog.presets.find(
    (item) => item.model_id === draft.modelId,
  );
  return (
    Boolean(preset) &&
    effectiveRangeIsSafe(preset!, draft.multiplier) &&
    (!preset?.requires_burden_jumper_cut ||
      draft.burdenAcknowledged ||
      keepsExistingCtSettings(draft, existing))
  );
}

function effectiveRangeIsSafe(preset: CtPreset, multiplier: number): boolean {
  return multiplier * 65.535 >= preset.rated_current_a;
}

export function draftsAreValid(
  inventory: CtInventory,
  drafts: Map<number, CtDraft>,
  labelOnly = false,
  existingConfiguration: MeterConfigurationRequest | null = null,
): boolean {
  if (labelOnly)
    return [...drafts].every(([channel, draft]) => {
      const current = inventory.channels.find(
        (item) => item.channel === channel,
      );
      return Boolean(current) && !checkName(draft.name);
    });
  for (const channel of inventory.channels) {
    const draft = drafts.get(channel.channel);
    if (!draft) return false;
    if (
      !validDraft(
        inventory,
        draft,
        existingConfiguration?.channels.find(
          (item) => item.channel === channel.channel,
        ),
      )
    )
      return false;
  }
  return true;
}

function editorToolbar(
  data: CtInventoryData,
  actions: CtInventoryActions,
): TemplateResult {
  const editor = data.editor!;
  return html`<div class="editor-toolbar">
    <label><span class="sr-status">Find circuit</span><input
        type="search" placeholder="Find name or CT"
        aria-label="Find circuit by name or CT number"
        .value=${live(editor.search)}
        @input=${(event: Event) => actions.editorSearch?.((event.target as HTMLInputElement).value)} /></label
    ><span class="editor-counts"
      >${editor.meterCount} meter edits · ${editor.labelCount} name edits</span
    ><button
      class="secondary discard-edits"
      ?disabled=${!editor.hasEdits}
      @click=${() => {
        if (
          window.confirm(
            "Discard all unsaved meter and Home Assistant name changes?",
          )
        )
          actions.discardAll?.();
      }}
    >
      Discard all edits</button
    >${editor.showLive ? html`<button @click=${actions.openLive}>Live readings</button>` : nothing}
    ${
      editor.selected.length && !data.labelOnly
        ? html`<details>
            <summary>
              Edit ${editor.selected.length} selected CTs across boards
            </summary>
            <p>
              ${editor.selected.map((channel) => `CT${channel}`).join(", ")}.
              Names and voltage references are kept.
            </p>
            <form
              @submit=${(event: SubmitEvent) => {
                event.preventDefault();
                const values = new FormData(
                  event.currentTarget as HTMLFormElement,
                );
                const patch: BulkCircuitPatch = {};
                const used = String(values.get("used"));
                const role = String(values.get("role"));
                const model = String(values.get("model"));
                if (used) patch.enabled = used === "yes";
                if (role) patch.role = role as CircuitRole;
                if (model) patch.modelId = model;
                if (
                  Object.keys(patch).length &&
                  window.confirm(
                    `Apply to CTs ${editor.selected.join(", ")}?\nUsed: ${used || "keep"}\nRole: ${role || "keep"}\nModel: ${model || "keep"}\nAll safety requirements still apply.`,
                  )
                )
                  actions.applyBulk?.([...editor.selected], patch);
              }}
            >
              <label
                >Usage<select name="used">
                  <option value="">Keep usage</option>
                  <option value="yes">Used</option>
                  <option value="no">Unused</option>
                </select></label
              ><label
                >Role<select name="role">
                  <option value="">Keep role</option>
                  ${ROLES.filter((role) => role !== "unused").map((role) => html`<option value=${role}>${roleLabel(role)}</option>`)}
                </select></label
              ><label
                >CT model<select name="model">
                  <option value="">Keep model</option>
                  ${data.inventory.catalog.presets.map((preset) => html`<option value=${preset.model_id}>${preset.label}</option>`)}
                </select></label
              ><button type="submit">Preview bulk change</button>
            </form>
          </details>`
        : nothing
    }
  </div>`;
}

export function applyBulkCircuitPatch(
  inventory: CtInventory,
  drafts: Map<number, CtDraft>,
  configuration: MeterConfigurationRequest,
  channels: number[],
  patch: BulkCircuitPatch,
): { drafts: Map<number, CtDraft>; configuration: MeterConfigurationRequest } {
  const selected = new Set(channels);
  const next = new Map(drafts);
  const preset = patch.modelId
    ? inventory.catalog.presets.find((item) => item.model_id === patch.modelId)
    : undefined;
  if (patch.modelId && !preset)
    throw new Error("Choose a supported CT model for bulk editing.");
  for (const channel of inventory.channels) {
    if (!selected.has(channel.channel)) continue;
    const draft = next.get(channel.channel);
    if (!draft) throw new Error(`CT${channel.channel}: draft unavailable.`);
    if (preset)
      next.set(channel.channel, {
        ...draft,
        modelId: preset.model_id,
        multiplier:
          recommendedReportingMultiplier(preset.rated_current_a) ??
          draft.multiplier,
        multiplierMode: "automatic",
        preserveExistingGain: false,
        burdenAcknowledged: false,
      });
  }
  return {
    drafts: next,
    configuration: {
      ...configuration,
      channels: configuration.channels.map((channel) => {
        if (!selected.has(channel.channel)) return channel;
        const draft = next.get(channel.channel)!;
        const enabled = patch.enabled ?? channel.enabled;
        return {
          ...channel,
          enabled,
          role: !enabled
            ? "unused"
            : (patch.role ??
              (channel.role === "unused" ? "branch" : channel.role)),
          ...(preset
            ? {
                model_id: draft.modelId,
                reporting_multiplier: draft.multiplier,
                burden_output_acknowledged: false,
                custom_gain_ct: null,
                custom_label: null,
              }
            : {}),
        };
      }),
    },
  };
}
