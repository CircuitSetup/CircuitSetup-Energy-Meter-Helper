import { render } from "lit";
import { expect, it, vi } from "vitest";
import {
  applyBulkCircuitPatch,
  ctInventoryStep,
  type CtDraft,
} from "../src/components/ct-inventory-step";
import { meterResponse } from "./workflow-scenarios";
import type { CtInventory } from "../src/types";
const inventory: CtInventory = {
  plan_id: "p",
  source_sha256: "a".repeat(64),
  catalog: {
    presets: [],
    source_repository: "r",
    source_ref: "r",
    schema_version: 1,
  },
  channels: Array.from({ length: 12 }, (_, index) => ({
    channel: index + 1,
    name: `Circuit ${index + 1}`,
    raw_gain_ct: 100,
    reporting_multiplier: 1,
    selected_model_id: "custom",
    selection_verified_against_config: true,
    display_label: null,
    stored_selection_present: false,
    address: {
      channel: index + 1,
      board_index: Math.floor(index / 6),
      group_index: Math.floor((index % 6) / 3),
      phase: "A",
    },
  })),
};
const drafts = new Map<number, CtDraft>(
  inventory.channels.map((channel) => [
    channel.channel,
    {
      name: channel.name,
      modelId: "custom",
      customGainCt: 100,
      multiplier: 1,
      burdenAcknowledged: true,
      expanded: false,
    },
  ]),
);
const editor = {
  search: "",
  selected: [],
  dirtyChannels: [1],
  meterCount: 1,
  labelCount: 0,
  hasEdits: true,
};
const actions = () => ({
  setBoard: vi.fn(),
  update: vi.fn(),
  back: vi.fn(),
  review: vi.fn(),
  fixChannel: vi.fn(),
  undoChannel: vi.fn(),
  editorSearch: vi.fn(),
});
it("renders six compact names with closed details and physical connector order", () => {
  const root = document.createElement("div");
  const callbacks = actions();
  render(
    ctInventoryStep({ inventory, drafts, board: 0, editor }, callbacks),
    root,
  );
  expect(root.querySelectorAll(".circuit-summary")).toHaveLength(6);
  expect(root.querySelectorAll(".circuit-expanded[hidden]")).toHaveLength(6);
  expect(
    [...root.querySelectorAll(".physical-ct-ports button")].map(
      (button) => button.textContent,
    ),
  ).toEqual(["CT1", "CT6", "CT2", "CT5", "CT3", "CT4"]);
  root.querySelector<HTMLButtonElement>('[aria-label="Undo CT1"]')!.click();
  expect(callbacks.undoChannel).toHaveBeenCalledWith(1);
});
it("searches current board names and CT numbers", () => {
  const root = document.createElement("div");
  render(
    ctInventoryStep(
      { inventory, drafts, board: 1, editor: { ...editor, search: "CT10" } },
      actions(),
    ),
    root,
  );
  expect(root.querySelectorAll(".circuit-summary")).toHaveLength(1);
  expect(root.querySelector('[aria-label="CT10 name"]')).not.toBeNull();
});
it("keeps bulk role/usage changes immutable without altering physical references", () => {
  const configuration = meterResponse().configuration;
  const before = structuredClone(configuration);
  const result = applyBulkCircuitPatch(inventory, drafts, configuration, [1], {
    enabled: false,
  });
  expect(configuration).toEqual(before);
  expect(result.configuration.channels[0]?.enabled).toBe(false);
  expect(result.configuration.channels[0]?.role).toBe("unused");
  expect(result.configuration.channels[0]?.voltage_reference_id).toBe(
    before.channels[0]?.voltage_reference_id,
  );
  expect(result.configuration.channels[1]).toEqual(before.channels[1]);
});
it("renders a separate totals screen without circuit fields", () => {
  const root = document.createElement("div");
  render(
    ctInventoryStep(
      { inventory, drafts, board: 0, editor, totalsOnly: true },
      actions(),
    ),
    root,
  );
  expect(root.textContent).toContain("Optional totals");
  expect(root.querySelector('[aria-label="CT1 name"]')).toBeNull();
  expect(root.textContent).toContain("Back to circuits");
});
it("bulk model changes never acknowledge burden output and choose safe automatic range", () => {
  const rated = {
    ...inventory,
    catalog: {
      ...inventory.catalog,
      presets: [
        {
          model_id: "200a",
          label: "200 A voltage output",
          rated_current_a: 200,
          secondary: "1V",
          default_gain_ct: 30000,
          requires_burden_jumper_cut: true,
          notes: "Check jumper",
        },
      ],
    },
  };
  const result = applyBulkCircuitPatch(
    rated,
    drafts,
    meterResponse().configuration,
    [1],
    { modelId: "200a" },
  );
  expect(result.drafts.get(1)).toMatchObject({
    modelId: "200a",
    multiplier: 4,
    multiplierMode: "automatic",
    burdenAcknowledged: false,
  });
  expect(drafts.get(1)?.modelId).toBe("custom");
  expect(result.configuration.channels[0]?.burden_output_acknowledged).toBe(
    false,
  );
});
it("names-only editor provides undo without hardware bulk controls", () => {
  const root = document.createElement("div");
  render(
    ctInventoryStep(
      { inventory, drafts, board: 0, editor, labelOnly: true },
      actions(),
    ),
    root,
  );
  expect(root.querySelector('[aria-label="Select CT1"]')).toBeNull();
  expect(root.querySelector('[aria-label="Undo CT1"]')).not.toBeNull();
});
it("totals review uses the same eligibility gate and returns to the entry scope", () => {
  const root = document.createElement("div");
  const callbacks = actions();
  render(
    ctInventoryStep(
      {
        inventory,
        drafts,
        board: 0,
        editor,
        totalsOnly: true,
        totalsFromHome: true,
        continueAllowed: false,
      },
      callbacks,
    ),
    root,
  );
  expect(
    root.querySelector<HTMLButtonElement>('[data-action="continue"]')?.disabled,
  ).toBe(true);
  expect(root.textContent).toContain("Back to meter");
  render(
    ctInventoryStep(
      {
        inventory,
        drafts,
        board: 0,
        editor,
        totalsOnly: true,
        continueAllowed: true,
      },
      callbacks,
    ),
    root,
  );
  root.querySelector<HTMLButtonElement>('[data-action="continue"]')!.click();
  expect(callbacks.review).toHaveBeenCalledOnce();
});
it("total goal presets select generation for solar and bidirectional mains with solar, focusing the new total", async () => {
  const root = document.createElement("div");
  document.body.append(root);
  let configuration = meterResponse().configuration;
  configuration = {
    ...configuration,
    channels: configuration.channels.map((channel, index) =>
      index === 0 ? { ...channel, enabled: true, role: "solar" } : channel,
    ),
  };
  const draw = () =>
    render(
      ctInventoryStep(
        {
          inventory,
          drafts,
          board: 0,
          editor,
          totalsOnly: true,
          configuration,
        },
        {
          ...actions(),
          updateConfiguration: (next) => {
            configuration = next;
            draw();
          },
        },
      ),
      root,
    );
  draw();
  const solar = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent?.trim() === "Add solar total",
  )!;
  solar.click();
  await Promise.resolve();
  expect(configuration.aggregates.at(-1)).toMatchObject({
    role: "solar",
    energy_mode: "generation",
    sources: [],
  });
  expect(document.activeElement?.getAttribute("aria-label")).toBe(
    "aggregate-1 aggregate name",
  );
  [...root.querySelectorAll<HTMLButtonElement>("button")]
    .find((button) => button.textContent?.trim() === "Add whole home total")!
    .click();
  await Promise.resolve();
  expect(configuration.aggregates.at(-1)).toMatchObject({
    role: "grid",
    energy_mode: "bidirectional",
    sources: [],
  });
  root.remove();
});
it("technical details use a separate UI flag from expanded circuit editing", () => {
  const root = document.createElement("div");
  const callbacks = actions();
  render(
    ctInventoryStep(
      {
        inventory,
        drafts: new Map(drafts).set(1, { ...drafts.get(1)!, expanded: true }),
        board: 0,
        editor,
      },
      callbacks,
    ),
    root,
  );
  const technical = root.querySelector<HTMLDetailsElement>(
    "details.technical-details",
  )!;
  expect(technical.open).toBe(false);
  technical.open = true;
  technical.dispatchEvent(new Event("toggle"));
  expect(callbacks.update).toHaveBeenCalledWith(1, { technicalExpanded: true });
});
