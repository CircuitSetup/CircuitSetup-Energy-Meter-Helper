import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "../src/index";
import type { HomeAssistant } from "../src/api";
import type { CircuitSetupPanel } from "../src/panel";
import { meterResponse } from "./workflow-scenarios";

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
    connection:{subscribeMessage:async () => () => undefined},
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
