import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright";
const local = process.env.MEET_BOT_LOCAL_TEST === "1";
const split = process.env.MEET_BOT_SCENARIO === "split";
const base = local ? "http://127.0.0.1:4174" : "https://alphacode-meetbot.vercel.app";
// Explicit opt-in. This uses real cloud generation and publishes the approved fictional demo.
if (process.env.MEET_BOT_REAL_DELIVERY !== "1")
  throw Error("Authorize a real deployment with MEET_BOT_REAL_DELIVERY=1");
const w = process.env.MEET_BOT_RUN_DIR;
if (!w || !path.isAbsolute(w))
  throw Error(
    "Point MEET_BOT_RUN_DIR at the private directory with the hosted ZIP unpacked in deployed-extension.",
  );
process.umask(0o077);
const user = fs.mkdtempSync(w + "/profile-"),
  ext = w + "/deployed-extension";
fs.mkdirSync(user + "/NativeMessagingHosts");
const file = "/NativeMessagingHosts/com.alphacode.meetbot_cloud.json";
fs.copyFileSync(os.homedir() + "/.config/chromium" + file, user + file);
const browser = await chromium.launchPersistentContext(user, {
  channel: "chromium",
  headless: true,
  args: [
    "--disable-extensions-except=" + ext,
    "--load-extension=" + ext,
    "--enable-unsafe-extension-debugging",
  ],
});
try {
  const worker = browser.serviceWorkers()[0] || (await browser.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).hostname;
  const page = browser.pages()[0];
  page.setDefaultTimeout(45000);
  await browser.addInitScript(() => {
    window.seenLogin = false;
    new MutationObserver(() => {
      if (document.querySelector("#login,#signin-form")) window.seenLogin = true;
    }).observe(document, { subtree: true, attributes: true, childList: true });
  });
  await page.goto("chrome-extension://" + id + "/options.html");
  await page.locator(local ? "a[href='http://127.0.0.1:4174/#meetings']" : "#connected").waitFor();
  assert.equal(await page.evaluate(() => window.seenLogin), false);
  console.log("PASS clean extension connects with no visible form");
  assert.equal(await worker.evaluate(async () => !!(await savedAccount())?.demo), false);
  const mock = split ? "https://meet.google.com/tst-ship-mvp" : "https://meet.google.com/tst-kits-mvp";
  await page.route(mock, (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Mock Meet</title><main>Demo</main>" }),
  );
  await page.goto(mock);
  const cdp = await browser.browser().newBrowserCDPSession();
  const target = (
    await cdp.send("Target.getTargets", { filter: [{ type: "tab" }, { exclude: true }] })
  ).targetInfos.find((t) => t.url === mock);
  await cdp.send("Extensions.triggerAction", { id, targetId: target.targetId });
  const panel = page.locator("#meet-bot-root");
  await panel.waitFor();
  const s = await browser.newCDPSession(page);
  await page.waitForTimeout(1100);
  const labels = (await s.send("Accessibility.getFullAXTree")).nodes.map((n) => n.name?.value);
  assert(labels.includes("Start transcription") && !labels.includes("Sign in"));
  console.log("PASS mock Meet Start transcription, no Sign in");

  async function find(name) {
    let nodes;
    for (let i = 0; i < 150; i++) {
      nodes = (await s.send("Accessibility.getFullAXTree")).nodes;
      const item = nodes.find((n) => n.name?.value?.trim() === name);
      if (item) return item;
      await page.waitForTimeout(150);
    }
    throw Error(name + " missing. " + JSON.stringify(nodes.map((n) => n.name?.value).filter(Boolean)));
  }
  async function click(name) {
    const node = await find(name);
    await s.send("DOM.scrollIntoViewIfNeeded", { backendNodeId: node.backendDOMNodeId });
    await page.waitForTimeout(160);
    const { model } = await s.send("DOM.getBoxModel", { backendNodeId: node.backendDOMNodeId });
    await page.mouse.click((model.border[0] + model.border[4]) / 2, (model.border[1] + model.border[5]) / 2);
  }

  const sleep = (ms) => page.waitForTimeout(ms);
  const live = async () => {
    const w = browser.serviceWorkers()[0];
    return w.evaluate(async () => {
      const { captions } = await chrome.storage.session.get("captions");
      if (!captions) return;
      const a = await savedAccount();
      const m = await requestWorkspace(a, "/api/sales/meetings/" + captions.id);
      return {
        id: m.id,
        turns: m.turns.length,
        cue: m.suggestions.at(-1)?.text,
        action: m.actions.at(-1)?.brief,
        phase: m.deliveries?.at(-1)?.phase,
      };
    });
  };
  const ax = async () =>
    (await s.send("Accessibility.getFullAXTree")).nodes.map((n) => n.name?.value).filter(Boolean);
  const wait = async (re, n = 60) => {
    for (let i = 0; i < n; i++) {
      const labels = await ax();
      if (labels.some((a) => re.test(a))) return labels;
      await sleep(1000);
    }
    throw Error("No " + re + " visible: " + JSON.stringify(await ax()));
  };
  await click("Group call");
  await click("Our team");
  await page.keyboard.insertText("Maya");
  await click("Clients");
  await page.keyboard.insertText(split ? "Lea, Arun" : "Lea");
  await click("Start transcription");
  await find("Captions");
  await page.evaluate(() => {
    const c = document.createElement("div");
    c.setAttribute("role", "region");
    c.setAttribute("aria-label", "Captions");
    c.id = "cc";
    document.body.append(c);
  });
  async function say(name, text, count) {
    await page.evaluate(
      ([name, text]) => {
        const row = document.createElement("div"),
          who = document.createElement("strong"),
          what = document.createElement("div");
        who.textContent = name;
        what.textContent = text;
        row.append(who, what);
        document.querySelector("#cc").replaceChildren(row);
      },
      [name, text],
    );
    await sleep(2400);
    for (let i = 0; i < 14; i++) {
      const m = await live().catch(() => null);
      if (m?.turns >= count) {
        console.log(count, JSON.stringify(m));
        fs.writeFileSync(w + "/callid", m.id);
        break;
      }
      await sleep(1000);
    }
  }
  if(split){
    const lines=[
      ["You","If you are listening, say hi."],
      ["Lea","We sell commercial lighting to shops. Buyers call us because they cannot tell whether a delayed order will ship in parts."],
      ["Maya","Can we walk through a real stock shortage and who gets to decide?"],
      ["Arun","Use fictional order LUX-218 for 18 brass pendant lights. Only 12 are available today and the other 6 arrive Friday."],
      ["Lea","We need a buyer portal showing this order. Let the buyer choose Ship available now or Wait for Friday. Start with the split shipment selected."],
      ["You","What should happen to stock when the buyer confirms?"],
      ["Arun","Confirming a split must reserve 12 immediately, leave zero available and show 6 due Friday. Block a split below 10 available. Include a second sample order with 8 available to test this."],
      ["Lea","Waiting should hold no stock and schedule all 18 for Friday. Prevent duplicate confirmation. Undo must restore the stock and let me choose again."],
      ["Arun","Show the warehouse allocation for the same order and a simulated email receipt after confirmation. No real email, payments or login for this demo."],
      ["Lea","We agree on this scope. The buyer should see both delivery dates and quantities on one calm, polished order screen that also works on a phone."]
    ];
    for(const [i,[who,line]] of lines.entries())await say(who,line,i+1);
    assert.equal((await live()).turns,lines.length);
    await panel.screenshot({path:w+"/cue.png"});
  }else{
    await say("You", "If you are listening, say hi.", 1);
    await say(
      "Lea",
      "We lend camera kits to students. A paper list makes it difficult to know which kits are available today.",
      2,
    );
    await wait(/GPT suggestion/, 35);
    await panel.screenshot({ path: w + "/cue.png" });
    await say("Maya", "What should the equipment desk be able to do first?", 3);
    await say(
      "Lea",
      "We need a dashboard to filter available or reserved camera kits, and reserve an available kit with one click. Use fictional examples only.",
      4,
    );
    await say(
      "Lea",
      "We agreed the first version must prevent duplicate reservations and let staff undo a reservation. Leave payments and logins for later.",
      5,
    );
    await say(
      "Lea",
      "It is done when pressing Reserve changes the available and reserved counts immediately and pressing Undo restores both counts.",
      6,
    );
  }
  const count=split?10:6;
  await sleep(2200);
  console.log("before plan", JSON.stringify(await ax()).slice(0, 1700));
  await click("More controls");
  await click("Plan MVP with GPT");
  await wait(/Customer view, architecture and brief|Full brief · 6 turns|Clarify before building|Planning failed|incomplete scope/, 90);
  console.log("planned", JSON.stringify(await ax()).slice(0, 1800));
  await panel.screenshot({ path: w + "/plan.png" });
  const draft = await ax();
  const scope=draft.find(v=>v.startsWith("Customer view, architecture and brief · "+count+" turns") ||
    (!split && v.startsWith("Full brief · 6 turns")));
  if (!scope) throw Error("review required");
  await click(scope);
  const full = await ax();
  fs.writeFileSync(w + "/scope-plan", JSON.stringify(full));
  await click(scope);
  const text = full.join(" ");
  for(const term of split ? [/ship/i,/Friday/i,/18/,/12/,/undo/i,/proposed architecture/i,/customer view/i,/email/i] : [/reserv/i,/kit/i,/undo/i])
    assert.match(text,term);
  assert(!/sk-[a-zA-Z0-9_-]{12,}|https?:\/\//.test(text));
  const start = Date.now();
  console.log("APPROVE", new Date().toISOString());
  if(local) assert.match(text,/preview stays on this computer/i);
  await click("Approve");
  let prior = "",
    ready = false,
    collapsed = false;
  for (let i = 0; i < 960; i++) {
    const labels = await ax();
    const message = labels.find((t) =>
      /Starting Codex|Cloud chat created|Codex is building|Retrieving the result|Collecting the demo|Checking the demo|Publishing on|Testing the live|Preview ready|unconfirmed|Preview unavailable|Reconnecting to build/.test(
        t,
      ),
    );
    if (message && message !== prior) {
      console.log(Math.round((Date.now() - start) / 1000), message);
      prior = message;
      if (/unconfirmed|Preview unavailable/.test(message)) throw Error(message);
    }
    if (labels.some((v) => v.includes("Open preview"))) {
      ready = true;
      break;
    }
    if (!collapsed && message?.includes("Codex is building")) {
      await panel.screenshot({ path: w + "/building.png" });
      await click("Collapse");
      collapsed = true;
    }
    if (i % 30 === 15) console.log("After approval", JSON.stringify(labels.slice(-19)));
    await sleep(1700);
  }
  assert(ready, "Preview was not delivered");
  await panel.screenshot({ path: w + "/built.png" });
  const result = browser.waitForEvent("page");
  await click("Open preview ↗");
  const demo = await result;
  await demo.waitForURL(base + "/p/**");
  assert.equal(new URL(demo.url()).origin, base);
  assert.match(new URL(demo.url()).pathname, /^\/p\/[a-f0-9]{48}$/);
  fs.writeFileSync(w + "/demo-link", demo.url(), { mode: 0o600 });
  await demo.frameLocator("iframe").locator("button[data-demo-action]").first().waitFor();
  await demo.screenshot({ path: w + "/demo.png" });
  if(split){
    const frame=demo.frameLocator("iframe");
    await frame.locator("button[data-demo-architecture]").click();
    await frame.locator("[data-demo-flow]").waitFor();
    await demo.screenshot({path:w+"/architecture.png"});
    await frame.locator("button[data-demo-architecture]").click();
    await frame.locator("[data-demo-flow]").waitFor({state:"hidden"});
  }
  console.log("PASS overlay opened verified demo");
  const saved = await live();
  assert.equal(saved.phase, "ready");
  const jobs = await browser.serviceWorkers()[0].evaluate(async (mid) => {
    const a = await savedAccount();
    const record = await requestWorkspace(a, "/api/sales/meetings/" + mid);
    return record.deliveries.map((d) => ({ id: d.id, phase: d.phase, path: d.path }));
  }, saved.id);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].path, new URL(demo.url()).pathname);
  console.log("PASS one matching saved delivery");
  await page.bringToFront();
  await click("Stop transcription");
  await find("Call finished");
  console.log("call finished");
} finally {
  await browser.close();
  fs.rmSync(user, { recursive: true });
}
