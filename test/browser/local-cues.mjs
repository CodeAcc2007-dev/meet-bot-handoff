import path from "node:path";
import assert from "node:assert/strict";
import { chromium } from "playwright";
// Exercise the packaged extension on a mock Meet. Only the transcript events
// are synthetic. No microphone, GPT calls, or writes to the meeting archive.
const ext = path.resolve("dist/pitch-extensions/chromium");
const b = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  ignoreDefaultArgs: ["--mute-audio"],
  args: [
    "--disable-extensions-except=" + ext,
    "--load-extension=" + ext,
    "--enable-unsafe-extension-debugging",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
try {
  const p = b.pages()[0];
  p.setDefaultTimeout(14000);
  const worker = b.serviceWorkers()[0] || (await b.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).hostname;
  await p.goto("chrome-extension://"+id+"/options.html");
  await p.getByText("Keep the local workspace running.").waitFor();
  assert.equal(await p.locator("#website").getAttribute("href"),"http://127.0.0.1:4174/#meetings");
  for (const width of [320,390,1120]) {
    await p.setViewportSize({width,height:670});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.setViewportSize({width:1280,height:720});
  console.log("PASS packaged local settings, meeting link and responsive widths");
  const mock = "https://meet.google.com/tst-live-mvp";
  await p.route(mock, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<title>Mock Meet</title><main>Example call</main>",
    }),
  );
  await p.goto(mock);
  await p.bringToFront();
  // Let Chromium attach the toolbar action to the newly loaded Meet tab.
  await p.locator("#meet-bot-root").waitFor({state:"attached"});
  await worker.evaluate(()=>chrome.action.onClicked.hasListeners()).then(ready=>assert.ok(ready));
  const cdp = await b.browser().newBrowserCDPSession();
  const target = (
    await cdp.send("Target.getTargets", { filter: [{ type: "tab" }, { exclude: true }] })
  ).targetInfos.find((t) => t.url === p.url());
  await cdp.send("Extensions.triggerAction", { id, targetId: target.targetId });
  const panel = p.locator("#meet-bot-root");
  await panel.waitFor();

  const s = await b.newCDPSession(p);
  await p.waitForTimeout(1100);
  const labels = (await s.send("Accessibility.getFullAXTree")).nodes.map((n) => n.name?.value);
  assert(labels.includes("Start transcription") && !labels.includes("Sign in"));
  console.log("PASS mock Meet Start transcription, no Sign in");

  async function find(name) {
    let nodes;
    for (let i = 0; i < 35; i++) {
      nodes = (await s.send("Accessibility.getFullAXTree")).nodes;
      const item = nodes.find((n) => n.name?.value?.trim() === name);
      if (item) return item;
      await p.waitForTimeout(150);
    }
    throw Error(name + " missing. " + JSON.stringify(nodes.map((n) => n.name?.value).filter(Boolean)));
  }
  async function click(name) {
    const node = await find(name);
    await s.send("DOM.scrollIntoViewIfNeeded", { backendNodeId: node.backendDOMNodeId });
    await p.waitForTimeout(160);
    const { model } = await s.send("DOM.getBoxModel", { backendNodeId: node.backendDOMNodeId });
    await p.mouse.click((model.border[0] + model.border[4]) / 2, (model.border[1] + model.border[5]) / 2);
  }

  const push = (suggestion,fields={}) => worker.evaluate(async ({mock,suggestion,fields})=>{
    const tab=(await chrome.tabs.query({})).find(t=>t.url===mock);
    await chrome.tabs.sendMessage(tab.id,{type:"meet-bot:transcription-state",
      state:{phase:"live",meetingId:"synthetic",turn:"Contact",suggestion,...fields}});
  },{mock,suggestion,fields});
  const visible=async name=>(await s.send("Accessibility.getFullAXTree")).nodes.some(n=>n.name?.value===name);
  const micName="Include my microphone, even when muted in Meet";
  const mic = await find(micName);
  assert.equal(mic.properties.find(p=>p.name==="checked").value.value,"true");
  assert.match((await find("Start transcription")).description.value,/permission/);
  await find("Use Meet captions");
  assert(!labels.includes("Hindi / Hinglish call"));
  assert(labels.some(name=>name?.includes("English + Hinglish")));
  await click("Use Meet captions");
  assert.equal(await visible(micName),false);
  await click("Use Meet captions");
  await find(micName);
  console.log("PASS combined English and Hinglish default and optional captions");
  const cue={kind:"gpt",id:"gpt:1",text:"Mention the Forza model viewer",details:[
    "Buyers can explore homes in context.","Ask which design fits the buyer’s site."
  ],source:{title:"OKNO Modhomes",url:"https://www.alphacodeai.com/"}};
  await push(null);
  assert.equal(await visible("View more"),false);
  await push({id:"check",kind:"check",text:"Ready"});
  await find("Ready");
  assert.equal(await visible("View more"),false);
  await push(cue,{turnId:"first"});
  await find("View more");
  assert.equal(await visible("Previous suggestion"),false);
  assert.equal(await visible(cue.details[0]),false);
  await click("View more");
  await find(cue.details[0]);
  await find(cue.details[1]);
  const newer={...cue,id:"gpt:2",text:"Clarify which team approves each order",details:["Identify the final approver.","Check the rejection process."]};
  await push(null,{turnId:"delayed"});
  await push({...newer,turnId:"second"},{turnId:"second"});
  await find(cue.details[0]);
  assert.equal(await visible(newer.text),false);
  await click("View less");
  await find(cue.text);
  assert.equal(await visible(cue.details[0]),false);
  const third={...cue,id:"gpt:3",createdAt:Date.now()-30000,text:"Ask what happens after a rejection"};
  await push(third);
  await push(third);
  await push(null);
  await find(cue.text);
  await find("1 / 3");
  await click("Next suggestion");
  await find(newer.text);
  await p.keyboard.press("ArrowRight");
  await find(third.text);
  await p.keyboard.press("ArrowLeft");
  await find(newer.text);
  await click("Previous suggestion");
  await find(cue.text);
  await click("Latest suggestion");
  await find(third.text);
  await push(null,{historyCue:{...newer,id:"gpt:4",text:"Flag the new limit"}});
  await find("3 / 4");
  await find(third.text);
  await click("Next suggestion");
  await find("Flag the new limit");
  await click("Previous suggestion");
  await find(third.text);
  await p.emulateMedia({reducedMotion:"reduce"});
  await p.setViewportSize({width:320,height:360});
  const small = await panel.boundingBox();
  assert(small.x >= 0 && small.x + small.width <= 320 && small.y + small.height <= 360);
  await click("Collapse");
  await find("Expand");
  assert.equal(await visible(third.text),false);
  assert((await panel.boundingBox()).height <= 50);
  await click("Expand");
  await find("3 / 4");
  await find(third.text);
  await p.setViewportSize({width:1280,height:720});
  await p.emulateMedia({reducedMotion:"no-preference"});
  console.log("PASS selected cue stays, no duplicates, late results, click and keyboard history, latest and collapse");
  await push(null,{historyCue:{...newer,id:"gpt:5",turnId:"delayed",text:"Ask about exclusions"}});
  await find("4 / 5");
  await find(third.text);
  await click("Previous suggestion");await find(newer.text);
  await click("Previous suggestion");await find("Ask about exclusions");
  await push(null,{speaker:"You",turn:"Tell me about the RFQ app",turnId:"mic"});
  await push(null,{speaker:"Meet participants",turn:"Compare supplier quotes",turnId:"tab",verify:"quotes"});
  await click("More controls");
  await click("Latest transcript");
  const transcript=(await s.send("Accessibility.getFullAXTree")).nodes.map(n=>n.name?.value).join(" ");
  assert.match(transcript,/You — Tell me about the RFQ app/);
  assert.match(transcript,/Meet participants — Compare supplier quotes · Confirm “quotes”/);
  console.log("PASS recent transcript with both sources");
  console.log("PASS quiet state, private bullets, pinning, next cue, history and mic check");
  // This isolated profile has no native host. Return only synthetic status
  // events, so this regression cannot submit a paid build or touch a call.
  await click("Back");
  await worker.evaluate(async mock=>{
    const tab=(await chrome.tabs.query({})).find(t=>t.url===mock);
    const state={phase:"live",meetingId:"synthetic",captions:true};
    await chrome.storage.session.set({captions:{id:"synthetic",tabId:tab.id,state}});
    let polls=0;
    const original=requestWorkspace;
    requestWorkspace=async (account,path,...args)=>{
      if(path!=="/api/sales/meetings/synthetic")return original(account,path,...args);
      return {deliveries:[{actionId:"shipment",phase:polls++?"failed":"running",updated:Date.now()}]};
    };
  },mock);
  await push(null,{action:{id:"shipment",status:"proposed",brief:"Confirm a split shipment."}});
  await find("Codex is building in the cloud.");
  await click("Collapse");
  await find("Expand");
  await find("Preview unavailable. Check the meeting record.");
  await find("Collapse");
  assert.equal(await visible("Open preview ↗"),false);
  console.log("PASS a failed build expands the overlay with no preview link");
  await push(null,{phase:"idle"});
  await push(null,{meetingId:"another",phase:"live"});
  assert.equal(await visible("Previous suggestion"),false);
  assert.equal(await visible("Ask about exclusions"),false);
  console.log("PASS no cross-call history");
  await worker.evaluate(async mock=>{
    const tab=(await chrome.tabs.query({})).find(t=>t.url===mock);
    const state={phase:"live",meetingId:"restored",captions:true,groupCall:true};
    await chrome.storage.session.set({captions:{id:"restored",tabId:tab.id,state}});
    requestWorkspace=async (_account,path)=>{
      if(path!=="/api/sales/meetings/restored")throw Error("Unexpected test read");
      return {turns:[{id:"prior",speaker:"Nina"}],suggestions:[
        {kind:"gpt",id:"gpt:prior",turnId:"prior",text:"Ask about stock levels"},
        {kind:"lookup",id:"lookup:prior",turnId:"prior",text:"Show the allocation example"}
      ]};
    };
    await chrome.tabs.sendMessage(tab.id,{type:"meet-bot:transcription-state",state});
  },mock);
  await find("Show the allocation example");
  await click("Previous suggestion");
  await find("Ask about stock levels");
  await find("GPT suggestion · Nina");
  await find("1 / 2");
  await p.keyboard.press("ArrowRight");
  await find("Show the allocation example");
  console.log("PASS archived hints and lookups restored when joining an active call");
} finally {
  await b.close();
}
