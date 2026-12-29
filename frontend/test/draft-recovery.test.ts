import { afterEach, expect, it } from "vitest";
import "../src/index";
import { draftKey, readDraft, writeDraft } from "../src/draft-session";
import { circuitConfigurationIsValid } from "../src/components/ct-inventory-step";
import { meterResponse } from "./workflow-scenarios";

afterEach(() => sessionStorage.clear());
const key = draftKey("alice", "helper", "meter-1")!;
it.each([0, 1])("restores independent drafts with %i sources in an unfinished total", count => {
  const source = meterResponse();
  const meter = structuredClone(source.configuration);
  meter.channels[0]!.name = "Panel feed";
  meter.aggregates = [{
    aggregate_id: "two-pole", name: count ? "" : "Two pole", role: "two_pole",
    sources: count ? [{kind:"channel", channel:1}] : [],
    measurement_method:"two_ct_sum", energy_mode:"none",
    outputs:{ watts:true, amps:true, kwh:false }, origin:"advanced",
  }];
  writeDraft(key, {source:source.source_sha256, meter, labels:[{channel:1,name:"Kitchen"}]});
  const restored = readDraft(key, source);
  expect(restored && "meter" in restored && restored.meter?.channels[0]?.name).toBe("Panel feed");
  expect(restored).toMatchObject({meter:{aggregates:[{sources:meter.aggregates[0]!.sources}]}, labels:[{channel:1,name:"Kitchen"}]});
  expect(circuitConfigurationIsValid(meter, 6)).toBe(false);
});
it("retains valid HA labels when the meter draft is malformed", () => {
  const source = meterResponse();
  sessionStorage.setItem(key, JSON.stringify({source:source.source_sha256, meter:{channels:[]}, labels:[{channel:1,name:"Kitchen"}]}));
  expect(readDraft(key, source)).toEqual({source:source.source_sha256,meter:null,labels:[{channel:1,name:"Kitchen"}]});
});
it("restores circuit edits while the meter friendly name is empty", () => {
  const source = meterResponse();
  const meter = structuredClone(source.configuration);
  meter.meter.friendly_name = "";
  meter.channels[0]!.name = "Workshop";
  writeDraft(key, { source: source.source_sha256, meter, labels: [] });
  expect(readDraft(key, source)).toMatchObject({ meter });
});

it("restores one distinct voltage reference per group on a 42-CT meter", () => {
  const source = meterResponse();
  Object.assign(source.topology, { addon_count: 6, board_count: 7, ct_count: 42, group_count: 14 });
  const meter = structuredClone(source.configuration);
  const reference = meter.meter.voltage_references[0]!;
  meter.meter.voltage_layout = "multi_reference";
  meter.meter.voltage_references = Array.from({ length: 14 }, (_, index) => ({
    ...reference, reference_id: `reference-${index + 1}`,
    group_keys: [`${index < 2 ? "main" : `addon${Math.floor(index / 2)}`}_${index % 2 + 1}`],
  }));
  meter.channels = Array.from({ length: 42 }, (_, index) => ({
    ...meter.channels[0]!, channel: index + 1, voltage_reference_id: `reference-${Math.floor(index / 3) + 1}`,
  }));
  meter.power_quality = Array(7).fill(false);
  meter.status_fields = Array(7).fill(false);
  meter.default_totals.boards = Array.from({ length: 7 }, (_, board_index) => ({
    board_index, outputs: meter.default_totals.overall,
  }));
  writeDraft(key, { source: source.source_sha256, meter, labels: [] });
  expect(readDraft(key, source)).toMatchObject({ meter });
});
it("keeps restored legacy edits when inventory is initialized again without verifying installed gains", () => {
  const source = meterResponse();
  const view = document.createElement("circuitsetup-energy-meter-helper-panel") as any;
  view.setup = {devices:[{entry_id:"meter-1", configuration:"panel.yaml"}]};
  view.selectedDeviceId = "meter-1"; view.configurationMode = "legacy_editable";
  view.sourceMeterConfiguration = {deviceId:"meter-1",meter:structuredClone(source)};
  view.meterConfiguration = structuredClone(source);
  Object.assign(view.meterConfiguration.configuration.channels[0], {name:"Kitchen",model_id:"custom",custom_gain_ct:12345,reporting_multiplier:2});
  view.meterConfiguration.channels[0].selection_verified_against_config = false;
  view.initializeInventory(view.meterConfiguration);
  view.initializeInventory(view.meterConfiguration);
  expect(view.drafts.get(1)).toMatchObject({name:"Kitchen",modelId:"custom",customGainCt:12345,multiplier:2,preserveExistingGain:false});
  expect(view.inventory.channels[0].selection_verified_against_config).toBe(false);
});
