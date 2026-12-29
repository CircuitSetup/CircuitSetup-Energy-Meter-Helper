import { expect, test, type Page } from "@playwright/test";

const fixtureTeardowns = new WeakMap<Page, () => Promise<void>>();
test.afterEach(async ({ page }) => { await fixtureTeardowns.get(page)?.(); });

async function idleMeter(page: Page, addons = 0, previewDelay = 0) {
  const endpoint = `http://127.0.0.1:${process.env.CSEMH_FIXTURE_PORT ?? 4174}/rpc?fixture=main-only&session=home-${crypto.randomUUID()}&addons=${addons}`;
  const operations: string[] = [];
  const finished: string[] = [];
  const errors: string[] = [];
  const pending = new Set<Promise<void>>();
  let stopping = false;
  const drain = async () => {
    while (pending.size) await Promise.all(pending);
  };
  fixtureTeardowns.set(page, async () => {
    stopping = true;
    await drain();
    expect(errors).toEqual([]);
  });
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/firmware_index.json", route => route.fulfill({json:[]}));
  let sample: ((watts: number | null) => void) | null = null;
  await page.routeWebSocket("**/api/websocket", socket => {
    let closed = false;
    socket.onClose(() => { closed = true; });
    socket.send(JSON.stringify({type:"auth_required"}));
    const respond = (value: object) => {
      if (!closed && !stopping) socket.send(JSON.stringify(value));
    };
    const receive = async (raw: string | Buffer) => {
      const frame = JSON.parse(String(raw));
      const op = frame.type.split("/").pop();
      if (op === "auth") return respond({type:"auth_ok"});
      operations.push(op);
      let result: unknown;
      if (op === "get_meter_overview") {
        result = {device_id:"meter-1",connected:true,connection_generation:1,firmware_version:"2026.8.0",
          configuration_filename:"meter.yaml",last_verified_calibration_at:null,ha_labels:[{channel:1,name:"Oven"}]};
      } else if (op === "subscribe_meter_readings") {
        result = null;
        let sampleId = 0;
        sample = watts => respond({type:"event",id:frame.id,event:{
          device_id:"meter-1",connected:watts !== null,connection_generation:1,voltage_references:[],
          channels:[{channel:1,amps:null,watts:watts === null ? null : {value:watts,unit:"W",stale:false,age_seconds:0.2,
            connection_generation:1,sample_id:String(++sampleId)}}]}});
      } else {
        if (op === "preview_total_graph" && previewDelay) {
          await new Promise(resolve => setTimeout(resolve, previewDelay));
        }
        const response = await page.request.post(endpoint,{data:frame});
        if (!response.ok()) {
          respond({type:"result",success:false,id:frame.id,error:{code:"fixture_error",message:"Rejected"}});
          return;
        }
        result = await response.json();
      }
      finished.push(op);
      respond({type:"result",id:frame.id,success:true,result});
    };
    socket.onMessage(raw => {
      if (closed || stopping) return;
      const request = receive(raw)
        .catch((error: Error) => { errors.push(error.message); })
        .finally(() => { pending.delete(request); });
      pending.add(request);
    });
  });
  await page.goto("/test/harness.html");
  await expect(page.getByRole("heading",{name:"CircuitSetup meter"})).toBeVisible();
  return {operations, finished, errors, drain, send:(watts:number | null)=>sample!(watts)};
}

test("live readings reconnect automatically and allow immediate retry without reopening", async ({page}) => {
  const {send,operations,errors} = await idleMeter(page);
  const count = () => operations.filter(op => op === "subscribe_meter_readings").length;
  await page.locator("[data-action=live]").click();
  await expect.poll(count).toBe(1);
  send(125);
  await expect(page.getByText("125.00 W", {exact:true})).toBeVisible();
  send(null);
  const retry = page.getByRole("button", {name:"Retry connection"});
  await expect(retry).toBeVisible();
  await expect.poll(count, {timeout:10000}).toBe(2);
  send(250);
  await expect(page.getByText("250.00 W", {exact:true})).toBeVisible();
  send(null);
  await retry.click();
  await expect.poll(count).toBe(3);
  send(375);
  await expect(page.getByText("375.00 W", {exact:true})).toBeVisible();
  await expect(retry).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const [width,addons] of [[390,6],[320,1],[1280,0]] as const) {
  test(`${width}px circuit editor, independent drafts, direct correction and review`,async({page},info)=>{
    await page.setViewportSize({width,height:844});
    const {operations,finished,errors,drain}=await idleMeter(page,addons,150);
    const edit=page.locator("[data-action=edit-circuits]");
    await edit.click();
    const first=page.getByLabel("CT1 name",{exact:true});
    const last=page.getByLabel("CT6 name",{exact:true});
    await expect(last).toBeVisible();
    await page.screenshot({path:info.outputPath("editor.png")});
    const editor=page.locator(".compact-editor");
    await expect(page.locator(".compact-editor .action-footer .primary")).toBeInViewport();
    const overflow=await editor.evaluate(el=>el.scrollWidth-el.clientWidth);
    expect.soft(overflow).toBeLessThanOrEqual(1);
    if(width===390) {
      const visibleEnd = await last.evaluate(el=>el.getBoundingClientRect().bottom);
      const footerStart=await page.locator(".compact-editor .action-footer").evaluate(el=>el.getBoundingClientRect().top);
      expect.soft(visibleEnd).toBeLessThanOrEqual(Math.min(footerStart,844));
    }
    await first.fill("");
    if (addons) await page.locator(`[data-board-tab="${addons}"]`).click();
    await page.getByRole("button",{name:/Fix CT1$/}).click();
    await expect(first).toBeFocused();
    await first.fill("Panel feed");
    await page.getByLabel("Home Assistant names only").check();
    await expect(first).toHaveValue("Oven");
    await first.fill("Kitchen");
    await page.getByLabel("Meter configuration",{exact:true}).check();
    await expect(first).toHaveValue("Panel feed");
    await expect.poll(() => operations.filter(op => op === "preview_total_graph").length).toBeGreaterThan(0);
    await drain();
    expect(finished).toContain("preview_total_graph");
    await page.reload();
    await edit.click();
    await expect(first).toHaveValue("Panel feed");
    await page.getByLabel("Home Assistant names only").check();
    await expect(first).toHaveValue("Kitchen");
    await page.getByLabel("Meter configuration",{exact:true}).check();
    await page.getByRole("button",{name:"Review configuration changes"}).click();
    await expect(page.locator(".review-changes")).toContainText("Panel feed");
    await expect(page.locator(".review-changes")).not.toContainText("Kitchen");
    await expect(page.getByRole("button",{name:"Save and validate configuration"})).toBeInViewport();
    await page.screenshot({path:info.outputPath("review.png")});
    expect(operations).not.toContain("set_ha_labels");
    expect(operations).not.toContain("apply_config_transaction");
    expect(errors).toEqual([]);
  });
}

test("validates five named circuit pairs returned by the backend before review", async ({page}) => {
  await idleMeter(page, 1);
  await page.locator("[data-action=edit-circuits]").click();
  for (let channel = 1; channel <= 10; channel++) {
    if (channel === 7) await page.locator('[data-board-tab="1"]').click();
    const pair = Math.ceil(channel / 2);
    await page.getByLabel(`CT${channel} name`, { exact: true }).fill(`Appliance ${pair} L${(channel + 1) % 2 + 1}`);
  }
  await page.getByRole("button", {name:"Configure totals"}).click();
  await expect(page.locator(".automatic-total-card")).toHaveCount(5);
  await page.getByRole("button", {name:"Back to circuits"}).click();
  await page.getByRole("button", {name:"Review configuration changes"}).click();
  await expect(page.getByRole("button", {name:"Save and validate configuration"})).toBeVisible();
});

test("guided identification waits for a post-switch sample and explicit naming",async({page},info)=>{
  await page.setViewportSize({width:320,height:844});
  const {send,operations,errors}=await idleMeter(page,6);
  await page.locator("[data-action=live]").click();
  await expect.poll(()=>operations.includes("subscribe_meter_readings")).toBe(true);
  for(const watts of [10,11,12]) {
    send(watts);
    await expect(page.getByText(`${watts}.00 W`,{exact:false}).first()).toBeVisible();
  }
  await page.getByRole("button",{name:"Capture stable baseline"}).click();
  await expect(page.getByText(/Baseline captured/)).toBeVisible();
  send(850);
  await page.getByRole("checkbox",{name:/CT1:/}).check();
  await page.getByLabel("Circuit name").fill("Kettle");
  await page.screenshot({path:info.outputPath("guided.png")});
  await page.getByRole("button",{name:/Confirm selected/}).click();
  await expect(page.getByLabel("CT1 name",{exact:true})).toHaveValue("Kettle");
  await expect(page.getByRole("button",{name:"Review configuration changes"})).toBeEnabled();
  expect(operations).toContain("unsubscribe_events");
  expect(operations).not.toContain("set_ha_labels");
  expect(errors).toEqual([]);
});
