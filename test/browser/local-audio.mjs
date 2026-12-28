import path from "node:path";
import assert from "node:assert/strict";
import { chromium } from "playwright";
// Billable check. The existing fixture is transcribed twice in one meeting.
if (process.env.MEET_BOT_TEST_AUDIO !== "1")
  throw Error("Set MEET_BOT_TEST_AUDIO=1 to authorize Deepgram and OpenAI on the local server.");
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
  const mock = "https://meet.google.com/tst-live-mvp";
  await p.route(mock, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<title>Local audio verification</title><main style="padding-top:70vh"><audio src="/sample.wav"></audio><button id="play" onclick="document.querySelector('audio').play()">Play</button></main>`,
    }),
  );
  await p.route("https://meet.google.com/sample.wav", (route) =>
    route.fulfill({ path: path.resolve("fixtures/mock-call.wav"), contentType: "audio/wav" }),
  );
  await p.goto(mock);
  await p.bringToFront();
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
    for (let i = 0; i < 150; i++) {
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

  await click("Include my microphone, even when muted in Meet");
  await click("Start transcription");
  await find("Listening");
  const start = Date.now();
  const probe = async () => {
    const w = b.serviceWorkers()[0];
    return w.evaluate(async () => {
      const tab = (await chrome.tabs.query({})).find((t) => t.url?.endsWith("/tst-live-mvp"));
      const s = await status(tab.id);
      if (!s.meetingId) return { phase: s.phase, message: s.message };
      const a = await savedAccount();
      const r = await requestWorkspace(a, "/api/sales/meetings/" + s.meetingId);
      return {
        id: r.id,
        phase: s.phase,
        health: s.health,
        turns: r.turns.length,
        suggestions: r.suggestions.length,
        cue: r.suggestions.at(-1)?.text,
        warning: s.gptStatus,
        microphone: s.includeMic,
        ended: r.endedAt,
      };
    });
  };
  const before = await probe();
  console.log("before", before);
  assert.equal(before.phase, "live");
  assert.equal(before.microphone, false);
  await p.locator("#play").click();
  let first;
  for (let sample = 0; sample < 28; sample++) {
    await p.waitForTimeout(10000);
    const seconds = Math.round((Date.now() - start) / 1000);
    if (sample === 24) await p.locator("#play").click();
    const state = await probe();
    console.log(seconds, state.phase, state.turns, state.suggestions);
    assert.equal(state.id, before.id);
    assert.equal(state.phase, "live");
    if (sample === 2) first = state.turns;
    if (sample === 23) {
      await click("More controls");
      await click("Plan MVP with GPT");
      console.log("requested plan");
      const plan = await find("Full brief · " + state.turns + " turns");
      assert(plan);
      console.log("PASS plan received");
    }

    if (sample === 27) {
      assert(first > 0 && state.turns > first && state.suggestions > 0);
    }
  }
  await click("Stop transcription");
  await p.waitForTimeout(3000);
  await find("Call finished");
  console.log("PASS audio survived the hosted rotation window while planning");
} finally {
  await b.close();
}
