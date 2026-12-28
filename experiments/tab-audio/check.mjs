import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const { chromium } = await import(process.env.MEET_BOT_PLAYWRIGHT || "playwright");
const extensionPath = fileURLToPath(new URL("./extension", import.meta.url));
const toneFixture = await readFile(new URL("./tone.html", import.meta.url));
const profile = await mkdtemp(join(tmpdir(), "meet-bot-audio-"));
const server = createServer((request, response) => {
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(request.url === "/tone" ? toneFixture : "<h1>Other local tab</h1>");
});

async function until(read, matches, label) {
  const deadline = performance.now() + 7_000;
  let observation;
  while (performance.now() < deadline) {
    observation = await read();
    if (matches(observation)) return observation;
    await sleep(100);
  }
  throw new Error(`${label}. Last observation: ${JSON.stringify(observation)}`);
}

let context;
let worker;
const logWorkerError = (message) => {
  if (message.type() === "error") console.error(message.text());
};
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    executablePath: process.env.MEET_BOT_CHROMIUM,
    headless: true,
    // With Playwright's default headless mute, the live tab stream contained only zeros.
    ignoreDefaultArgs: ["--mute-audio"],
    args: [
      "--enable-unsafe-extension-debugging",
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
    ],
  });
  const browser = context.browser();
  const cdp = await browser.newBrowserCDPSession();
  worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  const extensionId = new URL(worker.url()).hostname;
  worker.on("console", logWorkerError);
  const page = context.pages()[0];
  const readSample = () => worker.evaluate(async () => {
    const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
    if (!contexts.length) return { active: false };
    return chrome.runtime.sendMessage({ target: "audio-probe", type: "sample" });
  });
  const readCapturedTabs = () => worker.evaluate(() => chrome.tabCapture.getCapturedTabs());
  const hasActiveCapture = (tabs) => tabs.some(({ status }) => status === "active" || status === "pending");
  async function clickAction(tab) {
    const { targetInfos } = await cdp.send("Target.getTargets", {
      filter: [{ type: "tab" }, { exclude: true }],
    });
    const target = targetInfos.find(({ url }) => url === tab.url());
    assert.ok(target, `Missing browser tab target for ${tab.url()}`);
    await cdp.send("Extensions.triggerAction", { id: extensionId, targetId: target.targetId });
  }
  const tonePresent = (reading) => reading.active && reading.rms > 0.01
    && Math.abs(reading.frequencyHz - 440) < 20;

  async function verifyStopped(label) {
    await until(readSample, (reading) => reading?.active === false, `${label} left the graph running`);
    await until(readCapturedTabs, (tabs) => !hasActiveCapture(tabs), `${label} left a capture active`);
    console.log(`PASS ${label} releases capture and the playback graph`);
  }

  console.log(`Chromium ${browser.version()}`);
  await page.goto(`${origin}/other`);
  await clickAction(page);
  // Allow the worker to receive the action before checking that no graph was created.
  await sleep(250);
  assert.deepEqual(await readCapturedTabs(), []);
  assert.deepEqual(await readSample(), { active: false });
  console.log("PASS action on another path does not start capture");

  await page.goto(`${origin}/tone`);
  await page.getByRole("button", { name: "Play 440 Hz tone" }).click();
  await clickAction(page);
  const tone = await until(readSample, tonePresent, "No 440 Hz signal in the capture graph");
  assert.equal(tone.trackState, "live");
  assert.equal(tone.playbackState, "running");
  await until(readCapturedTabs, (tabs) => tabs.some((tab) => tab.tabId === tone.tabId && tab.status === "active"),
    "Chromium did not report active tab capture");
  console.log(`PASS capture detects ${tone.frequencyHz.toFixed(1)} Hz at RMS ${tone.rms.toFixed(3)} with its playback graph running`);

  await page.getByRole("button", { name: "Silence the tone" }).click();
  const silence = await until(readSample, (reading) => reading.active && reading.rms < 0.001,
    "Graph did not register silence");
  assert.equal(silence.trackState, "live");
  console.log(`PASS silence is distinguishable from a stopped track (RMS ${silence.rms.toFixed(3)})`);

  await page.getByRole("button", { name: "Play 440 Hz tone" }).click();
  const other = await context.newPage();
  await other.goto(`${origin}/other`);
  await other.bringToFront();
  await until(readSample, tonePresent, "Tone did not recover in background tab");
  console.log("PASS tone resumes while another tab is active");

  await page.bringToFront();
  await clickAction(page);
  await verifyStopped("explicit stop");
  await clickAction(page);
  await until(readSample, tonePresent, "Could not restart capture");
  await page.goto(`${origin}/left-tone`);
  await verifyStopped("navigation away");

  await page.goto(`${origin}/tone`);
  await page.getByRole("button", { name: "Play 440 Hz tone" }).click();
  await clickAction(page);
  await until(readSample, tonePresent, "Could not start capture before closing the tab");
  await page.close();
  await verifyStopped("tab close");
} finally {
  worker?.off("console", logWorkerError);
  try {
    await context?.close();
  } finally {
    server.close();
    await rm(profile, { recursive: true, force: true });
  }
}
