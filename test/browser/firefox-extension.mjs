import {fixtureGPT} from "./live-fixture.mjs";
// Run npm run build:extensions first. Firefox 140+ and geckodriver must be installed.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { access, writeFile, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { Sales } from "../../src/sales.ts";
import { createMeetBotServer } from "../../src/server.ts";
process.env.MEET_BOT_PASSWORD = "fixture-only-pass-937";

async function vacantPort() {
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  return port;
}

async function waitFor(check, description, timeout = 15000) {
  const end = Date.now() + timeout;
  let lastError;
  do {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) { lastError = error; }
    await delay(100);
  } while (Date.now() < end);
  throw new Error("Timed out waiting for " + description, {cause:lastError});
}

const local=process.argv.includes("--local-pitch");
if(local)process.env.MEET_BOT_LOCAL_TEST="1";
const archive = fileURLToPath(new URL(local?"../../dist/pitch-extensions/meet-bot-firefox.zip":"../../dist/extensions/meet-bot-firefox.zip", import.meta.url));
await access(archive);
const host = "127.0.0.1";
const port = local?4174:await vacantPort();
const origin = "http://" + host + ":" + port;
const store = new Sales(":memory:",undefined,()=>false,undefined,false,fixtureGPT);
const server = createMeetBotServer(() => {throw new Error("Firefox should use captions.");}, store, origin,async input=>{
  const data=JSON.parse(input);
  assert.equal(data.reference?.title,"Opro Maldives · Supplier selection");
  return {summary:"A supplier comparison with a buyer shortlist.",question:"",
    journey:"Select and remove a supplier.",design:"Emphasize delivery time.",checks:"Compare, select, then undo.",
    features:[{kind:"core",turn:2,detail:"Let the buyer shortlist a supplier."}]};
}).listen(port,host);
await once(server, "listening");
const driverPort = await vacantPort();
// Keep the real native launcher and any paired test sessions out of the fixture.
const profileHome=await mkdtemp(join(tmpdir(),"meet-bot-firefox-"));
const driver = spawn(process.env.GECKODRIVER || "geckodriver", ["--host",host,"--port",String(driverPort),"--allow-system-access","--log","error"], {
  stdio:["ignore","ignore","inherit"], env:{...process.env, HOME:profileHome, MOZ_HEADLESS:"1", MOZ_REMOTE_ALLOW_SYSTEM_ACCESS:"1"}
});
let driverError;
driver.on("error", error => {driverError = error;});
const endpoint = "http://" + host + ":" + driverPort;

async function driverRequest(path, method = "GET", body) {
  const res = await fetch(endpoint + path, {
    method, headers:{"content-type":"application/json"}, body:body === undefined ? undefined : JSON.stringify(body),
    signal:AbortSignal.timeout(30000)
  });
  const {value} = await res.json();
  if (!res.ok) throw new Error(value?.error + " - " + value?.message);
  return value;
}

let session;
const command = (path, method, body) => driverRequest("/session/" + session + path,method,body);
const evaluate = (script, args = []) => command("/execute/sync","POST",{script,args});
const navigate = url => command("/url","POST",{url});
const elementId = "element-6066-11e4-a52e-4f735466cecf";
const rootExpression = 'document.getElementById("meet-bot-root")?.shadowRoot';

async function click(expression) {
  const element = await waitFor(() => evaluate("return " + expression),expression);
  await command("/element/" + element[elementId] + "/click","POST",{});
}
async function websiteSession() {
  await evaluate('fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:"alphacode",password:"fixture-only-pass-937"})}).then(()=>location.reload())');
  await waitFor(() => evaluate("return document.body.dataset.auth === 'signed-in'"),"website session");
}

try {
  await waitFor(async () => {
    if (driverError) throw driverError;
    return (await driverRequest("/status")).ready;
  }, "geckodriver");
  const opened = await driverRequest("/session","POST",{capabilities:{alwaysMatch:{browserName:"firefox",
    "moz:firefoxOptions":{args:["-headless"],prefs:{
      "signon.rememberSignons":false
    }}
  }}});
  session = opened.sessionId;
  const id = await command("/moz/addon/install","POST",{path:archive,temporary:true});
  assert.equal(id,"meet-bot@alphacodeai.com");
  await command("/moz/context","POST",{context:"chrome"});
  const extensionOrigin = await waitFor(() => evaluate("return WebExtensionPolicy.getByID(arguments[0])?.getURL('')", [id]), "installed extension origin");
  // Pin the same toolbar item a salesperson would use. Click it later through WebDriver.
  const widget = id.replace(/[^a-z0-9_-]/gi,"_").toLowerCase() + "-browser-action";
  await evaluate(`const CustomizableUI = window.CustomizableUI;
      CustomizableUI.addWidgetToArea(arguments[0], CustomizableUI.AREA_NAVBAR);`,[widget]);
  await command("/moz/context","POST",{context:"content"});
  await navigate(extensionOrigin + "options.html");
  assert.equal(await evaluate("return document.querySelectorAll('input,form').length"),0);
  if(!local){
    const res=await fetch(origin+"/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({client:"extension",username:"alphacode",password:"fixture-only-pass-937"})});
    const {token,username}=await res.json();
    assert.ok(token);
    await command("/moz/context","POST",{context:"chrome"});
    await evaluate('const extension=WebExtensionPolicy.getByID(arguments[0]).extension; extension.tabManager;', [id]);
    await command("/moz/context","POST",{context:"content"});
    await evaluate('browser.storage.local.set({account:arguments[0]})',[{origin,username,token}]);
    await waitFor(()=>evaluate('return browser.storage.local.get("account").then(s=>s.account?.origin===arguments[0])',[origin]),"fixture workspace");
  }
  await navigate(origin + "/fixture");
  await command("/moz/context","POST",{context:"chrome"});
  await click(`document.getElementById(${JSON.stringify(widget)})?.querySelector(".unified-extensions-item-action-button")`);
  await command("/moz/context","POST",{context:"content"});
  await waitFor(() => evaluate("return document.getElementById('meet-bot-root')?.hidden === false"), "toolbar overlay");
  const control = label => rootExpression + '?.querySelector(\'[aria-label="' + label + '"]\')';
  await click(control("Group call"));
  await evaluate("arguments[0].value='Maya'",[await evaluate("return "+control("Our team"))]);
  await evaluate("arguments[0].value='Prospect, Noah'",[await evaluate("return "+control("Clients"))]);
  await click(control("Start transcription"));
  await waitFor(() => evaluate("return !!" + rootExpression + "?.querySelector('[data-phase=live]')"), "live caption session");

  const transcript = "Have you built software for purchase approvals?";
  await click('document.querySelector("#play")');
  await waitFor(() => evaluate("return document.getElementById('captions').textContent.includes(arguments[0])",[transcript]),"playing fixture captions");
  await click('document.querySelector("#play")');
  const cue = await waitFor(() => evaluate("return " + rootExpression + "?.querySelector('#result:not([hidden]) .cue')?.textContent"),"automatic suggestion");
  assert.ok(cue.trim().length > 10);
  await click(control("Collapse"));
  assert.equal(await evaluate("return document.querySelector('#meet-bot-root').dataset.compact"),"true");
  await click(control("Expand"));
  if (process.env.FIREFOX_OVERLAY_SCREENSHOT) {
    await waitFor(() => evaluate("return !document.getAnimations().some(animation => animation.playState === 'running')"),"settled screenshot");
    await writeFile(process.env.FIREFOX_OVERLAY_SCREENSHOT,Buffer.from(await command("/screenshot"),"base64"));
  }
  await evaluate(`const row=document.createElement("div");
    row.innerHTML="<strong>Prospect</strong><div>We need an automation similar to Orpo.</div>";
    document.getElementById("captions").replaceChildren(row);`);
  await waitFor(()=>evaluate("return "+rootExpression+"?.querySelector('#proposed-brief')?.textContent.includes('similar to Orpo')"),"unmodified request");
  // This mock page is outside Meet. Keep its launch restriction and plan on the saved record.
  await click(control("Plan with GPT"));
  await waitFor(()=>evaluate("return "+rootExpression+"?.querySelector('.issue')?.textContent.includes('separate Meet Bot window')"),"fixture protection");
  await click(control("Change"));
  await click(control("Later"));
  await click(control("Resume build"));
  assert.match(await evaluate("return "+rootExpression+".querySelector('#draft').value"),/similar to Orpo/);
  await evaluate(`const cc=document.getElementById("captions");
    cc.innerHTML="<div><strong>You</strong><div>Shall we build a payroll app?</div></div><div><strong>Maya</strong><div>Yes.</div></div><div><strong>Noah</strong><div>We need a supplier portal.</div></div>";`);
  await waitFor(()=>store.dispatch("GET","/api/sales").meetings.some(m=>m.turns.length===5),"four speaker transcript");
  await click(control("Stop transcription"));
  await waitFor(() => evaluate("return " + rootExpression + "?.querySelector('[data-phase=idle]')"),"stopped call");
  const meeting = await waitFor(() => store.dispatch("GET","/api/sales").meetings.find(row => row.endedAt),"saved record");
  assert.deepEqual(meeting.turns.map(t=>t.side),["client","client","agency","agency","client"]);
  assert.equal(meeting.agreements.length,0);
  assert.equal(meeting.actions.length,2);
  assert.deepEqual(meeting.turns.slice(0,2).map(({speaker,text}) => ({speaker,text})),[{speaker:"Prospect",text:transcript},{speaker:"Prospect",text:"We need an automation similar to Orpo."}]);
  await navigate(origin + "/#record/" + meeting.id);
  if(local){
    await waitFor(()=>evaluate("return document.body.dataset.auth==='signed-in'"),"automatic website access");
    assert.equal(await evaluate("return !document.getElementById('signin-form')"),true);
  }else await websiteSession();
  await waitFor(() => evaluate("return document.querySelector('#record-body')?.textContent.includes(arguments[0])",[transcript]),"website transcript");
  assert.equal(await evaluate("return document.querySelector('#record-body').textContent.includes(arguments[0])",[cue]),true);
  const tab = await command("/window");
  await click('document.querySelector("#record-slides")');
  await click('[...document.querySelectorAll("#slides button")].find(b=>["Use this design","Prepare privately"].includes(b.textContent))');
  await click('[...document.querySelectorAll("#slides button")].find(b=>b.textContent.startsWith("Open client tab"))');
  const audience=await waitFor(async () => (await command("/window/handles")).find(handle=>handle!==tab),"presentation tab");
  await command("/window","POST",{handle:audience});
  await waitFor(()=>evaluate("return !!document.querySelector('#screen .slide-canvas')"),"client slide");
  assert.doesNotMatch(await evaluate("return document.body.innerText"),/Private talking point|Slide order/);
  await command("/window","DELETE");
  await command("/window","POST",{handle:tab});
  await navigate(origin + "/#record/" + meeting.id);
  await waitFor(()=>evaluate("return !document.querySelector('#record-slides').hidden"),"meeting after presentation");
  console.log("PASS Firefox meeting, deck approval and client tab");

  await command("/moz/context","POST",{context:"chrome"});
  await click(`document.getElementById(${JSON.stringify(widget)})?.querySelector(".unified-extensions-item-action-button")`);
  await command("/moz/context","POST",{context:"content"});
  const review = await waitFor(async () => (await command("/window/handles")).find(handle=>handle!==tab),"Codex review window");
  await command("/window","POST",{handle:review});
  await waitFor(() => evaluate("return document.getElementById('prompt')?.disabled === false && !document.getElementById('status').textContent.includes('Checking')"),"review loaded");
  assert.ok((await command("/url")).startsWith(extensionOrigin+"cloud.html?"));
  await click('document.querySelector("#plan")');
  await waitFor(()=>evaluate("return document.querySelector('#prompt').value.includes('buyer shortlist')"),"planned brief");
  assert.match(await evaluate("return document.querySelector('#scope').textContent"),/5 turns.*Opro Maldives/);
  assert.match(await evaluate("return document.querySelector('#prompt').value"),/Acceptance checks/);
  console.log("PASS saved meeting plans from all five turns with explicit Opro reuse");
  console.log("Firefox " + opened.capabilities.browserVersion + " passed. Packaged toolbar, extension access, live caption cue, collapse, stop, website record and Codex review.",await evaluate("return document.getElementById('status').textContent"));
} finally {
  if (session) await command("","DELETE").catch(() => {});
  driver.kill();
  await rm(profileHome,{recursive:true,force:true});
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
