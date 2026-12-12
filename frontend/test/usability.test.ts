import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "../src/index";
import type { HomeAssistant } from "../src/api";
import { draftKey, writeDraft } from "../src/draft-session";
import type { CircuitSetupPanel } from "../src/panel";
import { activeCalibrationHandoffScenario, activeConfigurationTransactionScenario, meterResponse } from "./workflow-scenarios";
import { render } from "lit";
import { buildInstallStep } from "../src/components/build-install-step";
import type { MeterConfiguration } from "../src/types";

let liveCallback: ((v:unknown)=>void) | undefined;
const stopLive = vi.fn();

const tick = async () => { await new Promise(resolve => setTimeout(resolve, 0)); };
const messages: Record<string, unknown>[] = [];
const device = { entry_id:"meter-1", title:"Panel", project_name:"circuitsetup.6c-energy-meter",
  project_version:"2026.8.0", configuration:"panel.yaml", importable:false };
const setup = { state:"device_discovered", devices:[device], bound_device_id:"meter-1", configuration_authoritative:true };
async function mount(user="alice", hash="a", responses: Record<string, unknown> = {}) {
  const {total_details, ...meter} = meterResponse();
  meter.source_sha256 = hash.repeat(64);
  const defaults: Record<string,unknown> = {
    setup_status:setup, get_topology:meter.topology, get_meter_configuration:meter,
    get_total_details:{plan_id:meter.plan_id,source_sha256:meter.source_sha256,total_details},
    get_active_work:{session:null,transaction:null,verified_calibration:null},
    ...responses,
  };
  const panel = document.createElement("circuitsetup-energy-meter-helper-panel") as CircuitSetupPanel;
  panel.panel = {config:{entry_id:"helper"}};
  const hass = {
    user:{id:user},
    async callWS<T>(frame: Record<string,unknown>): Promise<T> {
      messages.push(frame);
      const op = String(frame.type).split("/").pop()!;
      if (!(op in defaults)) throw Object.assign(new Error("Unknown"),{code:"unknown_command"});
      return defaults[op] as T;
    },
    connection:{subscribeMessage:async <T>(callback:(v:T)=>void,frame:Record<string,unknown>) => {
      if (String(frame.type).endsWith("/subscribe_meter_readings")) {
        liveCallback = (value:unknown) => callback(value as T);
        return stopLive;
      }
      return () => undefined;
    }},
  } satisfies HomeAssistant & {user:{id:string}};
  panel.hass = hass;
  document.body.append(panel);
  await tick();
  return panel.shadowRoot!;
}
async function click(root:ShadowRoot, selector:string) {
  const button = root.querySelector<HTMLElement>(selector);
  expect(button, selector).toBeTruthy();
  button!.click();
  await tick();
}
const name = (root:ShadowRoot) => root.querySelector<HTMLInputElement>('[aria-label="CT1 name"]')!;
async function typeName(root:ShadowRoot,value:string) {
  name(root).value = value;
  name(root).dispatchEvent(new Event("input"));
  await tick();
}
const ctr = '[data-action=continue-meter-settings]';
const modes = (root:ShadowRoot) => root.querySelectorAll<HTMLInputElement>("input[name=name-mode]");
beforeEach(() => {
  sessionStorage.clear();
  messages.length=0;
  liveCallback=undefined;
  stopLive.mockClear();
  vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new Error("offline")));
});
afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals(); sessionStorage.clear(); });

it("keeps Kitchen in HA only and persists both drafts across reload without writing firmware",async()=>{
  const root=await mount();
  await click(root,ctr);
  modes(root)[1]!.click(); await tick();
  await typeName(root,"Kitchen");
  modes(root)[0]!.click(); await tick();
  expect(name(root).value).toBe("CT1");
  await typeName(root,"Panel feed");
  modes(root)[1]!.click(); await tick();
  expect(name(root).value).toBe("Kitchen");
  expect(JSON.stringify(sessionStorage)).not.toMatch(/plan_id|preview_id|password|acknowledged|transaction_id|raw_gain_ct|calibration_sources/);
  document.body.replaceChildren();
  const restored=await mount();
  await click(restored,ctr);
  expect(name(restored).value).toBe("Panel feed");
  modes(restored)[1]!.click(); await tick();
  expect(name(restored).value).toBe("Kitchen");
  expect(messages.some(m=>String(m.type).endsWith("/set_ha_labels"))).toBe(false);
});

it("displays the restored legacy name after confirming the profile again", async () => {
  const {total_details, ...meter} = meterResponse();
  meter.capabilities.semantic_source = "legacy_inferred";
  const open = async () => {
    const root = await mount("alice", "a", {get_meter_configuration:meter});
    await click(root, ".existing-configuration .primary");
    await click(root, '[aria-label="Confirm electrical profile"]');
    await click(root, ctr);
    return root;
  };
  const root = await open();
  await typeName(root, "Kitchen");
  document.body.replaceChildren();
  const restored = await open();
  expect(name(restored).value).toBe("Kitchen");
  await click(restored, '[aria-label="Undo CT1"]');
  expect(name(restored).value).toBe("CT1");
});

it("isolates tab drafts by user and quarantines edits against changed YAML",async()=>{
  const root=await mount();
  await click(root,ctr);
  await typeName(root,"Kitchen");
  document.body.replaceChildren();
  const other=await mount("bob");
  await click(other,ctr);
  expect(name(other).value).toBe("CT1");
  document.body.replaceChildren();
  const stale=await mount("alice","b");
  expect(stale.textContent).toContain("Review previous draft");
  expect(stale.textContent).toContain("Kitchen");
  await click(stale,"[data-action=discard-stale]");
  await click(stale,ctr);
  expect(name(stale).value).toBe("CT1");
});

const targets = ["Amps","Watts"].map(metric => ({
  channel:1, metric:metric.toLowerCase(), entity_id:"sensor.ct1_"+metric.toLowerCase(),
  old_name:"CT1 "+metric, new_name:"Kitchen "+metric, custom_name:false,
}));
const preview = { preview_id:"c".repeat(32), changes:targets, skipped:[], channel_names:[{channel:1,name:null}] };
it("reviews all sensor names before sending the exact approved rename and surfaces partial failure",async()=>{
  const root=await mount("alice","a",{preview_ha_labels:preview,
    set_ha_labels:{mode:"home_assistant_labels",partial_failure:true,results:[
      {...targets[0],state:"updated",reason:null},
      {...targets[1],state:"failed",reason:"registry_update_failed"},
    ]}});
  await click(root,ctr);
  modes(root)[1]!.click();await tick();
  await typeName(root,"Kitchen");
  await click(root,".action-footer .primary");
  expect(messages.at(-1)?.type).toMatch(/preview_ha_labels$/);
  expect(root.querySelector("main")?.textContent).toContain("Kitchen Watts");
  expect(messages.some(m=>String(m.type).endsWith("/set_ha_labels"))).toBe(false);
  await click(root,"[data-action=apply-labels]");
  expect(messages.at(-1)).toMatchObject({preview_id:preview.preview_id,changes:[{channel:1,name:"Kitchen"}]});
  expect(root.querySelector("[role=alert]")?.textContent).toContain("Kitchen Watts");
  expect(root.querySelector("[data-action=retry-labels]")).not.toBeNull();
});

it("offers a direct correction for an empty name instead of reporting a totals failure",async()=>{
  const root=await mount();
  await click(root,ctr);
  await typeName(root,"");
  expect(root.querySelector(".action-footer")?.textContent).toContain("CT1");
  const fix = [...root.querySelectorAll<HTMLButtonElement>(".action-footer button")].find(b=>b.textContent?.includes("Fix"));
  expect(fix).toBeTruthy();
  fix!.click();await tick();
  expect(root.activeElement).toBe(name(root));
});

const overview = {device_id:"meter-1",connected:true,connection_generation:1,firmware_version:"2026.8.0",
  configuration_filename:"panel.yaml",last_verified_calibration_at:null,ha_labels:[{channel:1,name:"Oven"}]};
it("opens a bound idle meter on its home and loads its actual labels independently",async()=>{
  const root=await mount("alice","a",{get_meter_overview:overview});
  expect(root.querySelector("h1")?.textContent).toBe("Panel");
  await click(root,"[data-action=edit-circuits]");
  expect(name(root).value).toBe("CT1");
  modes(root)[1]!.click();await tick();
  expect(name(root).value).toBe("Oven");
  expect(root.querySelector(".action-footer .primary")?.textContent).not.toMatch(/Save Home Assistant/);
  expect(messages.some(m=>String(m.type).includes("start_session"))).toBe(false);
});

it("prioritizes unfinished transactions and handoffs over the home, and sends completed sessions home",async()=>{
  const active = {session:null,transaction:activeConfigurationTransactionScenario.transaction,verified_calibration:null};
  const root=await mount("alice","a",{get_meter_overview:overview,get_active_work:active});
  expect(root.querySelector("[data-action=edit-circuits]")).toBeNull();
  expect(root.textContent).toContain("Build firmware");
  document.body.replaceChildren();
  const {restartVerification}=activeCalibrationHandoffScenario;
  const session={...activeCalibrationHandoffScenario.session};
  delete session.has_pending_calibration;
  const verified = {session,transaction:null,verified_calibration:{...restartVerification,source_handoff_transaction_id:null}};
  const handoff=await mount("alice","a",{get_meter_overview:overview,get_active_work:verified});
  expect(handoff.querySelector("[data-action=edit-circuits]")).toBeNull();
  expect(handoff.querySelector("[role=alert]")).toBeNull();
  document.body.replaceChildren();
  const home=await mount("alice","a",{get_meter_overview:overview,
    get_active_work:{...verified,verified_calibration:{...restartVerification,source_handoff_available:false,source_handoff_transaction_id:null,config_sha256:null,config_filename:null}}});
  expect(home.querySelector("[data-action=edit-circuits]")).toBeTruthy();
  expect(home.textContent).toContain("Saved in meter flash");
});

it("keeps offline details and retry available without exposing risky actions",async()=>{
  const root=await mount("alice","a",{get_meter_overview:{...overview,connected:false},get_topology:null});
  expect(root.textContent).toContain("Offline");
  expect(root.textContent).toContain("panel.yaml");
  expect(root.querySelector("[data-action=edit-circuits]")).toBeNull();
  expect(root.querySelector("[data-action=retry]")).toBeTruthy();
});

it("starts live readings only on demand, ignores other meters and unsubscribes when leaving",async()=>{
  const root=await mount("alice","a",{get_meter_overview:overview});
  expect(liveCallback).toBeUndefined();
  await click(root,"[data-action=live]");
  const live=root.querySelector("csem-live-readings")!;
  const message={device_id:"meter-1",connected:true,connection_generation:1,
    channels:[{channel:1,amps:null,watts:{value:100,unit:"W",stale:false,age_seconds:1,connection_generation:1,sample_id:"a"}}],voltage_references:[]};
  liveCallback!({...message,device_id:"other"}); await tick();
  expect(live.shadowRoot!.textContent).not.toContain("100.00 W");
  liveCallback!(message);await tick();
  expect(live.shadowRoot!.textContent).toContain("100.00 W");
  live.dispatchEvent(new CustomEvent("confirm-circuits",{detail:{name:"Dryer",channels:[1,2]}}));await tick();
  expect(stopLive).toHaveBeenCalledOnce();
  expect(name(root).value).toBe("Dryer L1");
  expect(root.querySelector<HTMLInputElement>('[aria-label="CT2 name"]')?.value).toBe("Dryer L2");
  expect(messages.some(frame=>String(frame.type).includes("set_ha_labels"))).toBe(false);
  liveCallback!(message);await tick();
  expect(root.querySelector("csem-live-readings")).toBeNull();
});

it("shows meaningful role, total and entity changes in the reviewed source with a sticky primary action",()=>{
  const source = meterResponse() as unknown as MeterConfiguration;
  const next = structuredClone(source);
  const ct = next.configuration.channels[0]!;
  ct.name = "Kitchen";
  ct.role = "grid";
  next.configuration.default_totals.overall.kwh = !source.configuration.default_totals.overall.kwh;
  const root = document.createElement("div");
  const fn=()=>undefined;
  render(buildInstallStep({purpose:"install_configuration",configuration:next.configuration, meterInventory:next,sourceMeter:source,
    status:{...activeConfigurationTransactionScenario.transaction!,state:"previewed",redacted_diff:"+safe",
      source_sha256:source.source_sha256,changes:[{key:"channel.1.name",old_value:"CT1",new_value:"Kitchen"}]}},
    {apply:fn,compile:fn,install:fn,rollback:fn,back:fn,continueFlow:fn}),root);
  const changes=root.querySelector(".review-changes")?.textContent;
  expect(changes).toContain("Kitchen");
  expect(changes).toContain("grid");
  expect(changes).toContain("Overall meter total");
  expect(changes).toContain("kWh");
  expect(changes).not.toContain("channel.1.name");
  expect(root.querySelector(".action-footer .primary")?.textContent).toContain("Save and validate");
});

it("keeps an unsaved circuit draft when a user returns home and keeps existing calibration",async()=>{
  const root=await mount("alice","a",{get_meter_overview:overview});
  await click(root,"[data-action=edit-circuits]");
  await typeName(root,"Pond");
  [...root.querySelectorAll<HTMLButtonElement>(".action-footer button")].find(btn=>btn.textContent?.trim()==="Back")!.click();
  await tick();
  await click(root,"[data-action=calibrate]");
  await click(root,"[name=calibration-plan][value=keep_existing]");
  await click(root,"[data-action=start-calibration]");
  await click(root,"[data-action=finish]");
  await click(root,"[data-action=edit-circuits]");
  expect(name(root).value).toBe("Pond");
  expect(messages.some(m=>String(m.type).endsWith("/preview_meter_configuration"))).toBe(false);
});

it("a closed flash-only session is history even when handoff was possible before Finish",async()=>{
  const root=await mount("alice","a",{get_meter_overview:overview,get_active_work:{
    session:null,transaction:null,verified_calibration:{...activeCalibrationHandoffScenario.restartVerification,source_handoff_transaction_id:null}
  }});
  expect(root.querySelector("[data-action=edit-circuits]")).toBeTruthy();
  expect(root.textContent).toContain("Saved in meter flash");
});

it("clears the previous user's in-memory drafts when the authenticated user changes",async()=>{
  const root=await mount("alice","a",{get_meter_overview:overview});
  await click(root,"[data-action=edit-circuits]");
  await typeName(root,"Private kitchen");
  const panel=root.host as CircuitSetupPanel;
  panel.hass={...panel.hass!,user:{id:"bob"}};
  await tick();
  await click(root,"[data-action=edit-circuits]");
  expect(name(root).value).toBe("CT1");
});

it("shows the actual preserved custom name and requires a fresh opt-in preview",async()=>{
  const root=await mount("alice","a",{preview_ha_labels:{...preview,changes:[],skipped:[
    {channel:1,metric:"amps",reason:"custom_name_preserved"}],channel_names:[{channel:1,name:"My kitchen"}]}});
  await click(root,ctr);
  modes(root)[1]!.click();await tick();
  await typeName(root,"Kitchen");
  await click(root,".action-footer .primary");
  expect(root.querySelector(".label-review")?.textContent).toContain("My kitchen");
  expect(root.querySelector("[data-action=apply-labels]")).toBeNull();
  await click(root,".label-review input[type=checkbox]");
  expect(messages.at(-1)).toMatchObject({replace_custom_names:true});
  expect(messages.some(m=>String(m.type).endsWith("/set_ha_labels"))).toBe(false);
});

it("summarizes per-board progress without burying plan selection under 42 channel cards",async()=>{
  const root=await mount("alice","a",{get_meter_overview:overview});
  await click(root,"[data-action=calibrate]");
  expect(root.querySelector(".measurement-evidence details")?.textContent).toContain("voltage group 1");
  expect(root.querySelector(".measurement-evidence details")?.textContent).toContain("CT6");
  await click(root,"[name=calibration-plan][value=keep_existing]");
  await click(root,"[data-action=start-calibration]");
  expect(root.querySelector(".measurement-evidence details")?.textContent).toContain("CT6: unchanged");
});

it("keeps missing Home Assistant names local and shows the channel-specific problem",async()=>{
  const root=await mount("alice","a",{get_meter_overview:overview});
  await click(root,"[data-action=edit-circuits]");
  modes(root)[1]!.click(); await tick();
  await typeName(root,"x".repeat(65));
  expect(root.querySelector(".editor-validation")?.textContent).toContain("64");
  expect(root.querySelector(".ct-field-error")?.textContent).toContain("CT1");
  expect(root.querySelector<HTMLButtonElement>(".action-footer .primary")?.disabled).toBe(true);
});

it("quarantines CT42 and HA edits before checking the new six-channel topology", async () => {
  const config = meterResponse().configuration;
  config.channels = Array.from({length:42},(_,index) => ({
    ...config.channels[index%6]!, channel:index+1, name:index===41 ? "Pond pump" : "CT"+(index+1),
  }));
  config.power_quality = config.status_fields = new Array(7).fill(false);
  config.default_totals.boards = Array.from({length:7},(_,board_index)=>({
    board_index,outputs:{...config.default_totals.overall},
  }));
  config.meter.voltage_references[0]!.group_keys = Array.from({length:14},(_,index) =>
    (index<2?"main":"addon"+Math.floor(index/2))+"_"+(index%2+1));
  const key = draftKey("alice","helper","meter-1")!;
  expect(writeDraft(key,{source:"a".repeat(64),meter:config,labels:[{channel:42,name:"Garden pump"}]})).toBe(true);
  const original=sessionStorage.getItem(key);
  const root=await mount("alice","b",{get_meter_overview:overview});
  expect(root.textContent).toContain("Review previous draft");
  expect(root.textContent).toContain("Pond pump");
  expect(root.textContent).toContain("Home Assistant · CT42 · Garden pump");
  expect(root.querySelector<HTMLButtonElement>("[data-action=edit-circuits]")?.disabled).toBe(true);
  expect(sessionStorage.getItem(key)).toBe(original);
  await click(root,"[data-action=discard-stale]");
  await click(root,"[data-action=edit-circuits]");
  expect(name(root).value).toBe("CT1");
  expect(sessionStorage.getItem(key)).toBeNull();
});
