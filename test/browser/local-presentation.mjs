// Read-only checks against npm run pitch. No cloud generation or client data.
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:4174";
const browser = await chromium.launch({ channel: "chromium" });
try {
  const context = await browser.newContext();
  const issues = [];
  context.on("weberror", (e) => issues.push(e.error().message));
  context.on("request", (r) => {
    if (!r.url().startsWith(origin + "/") && !r.url().startsWith("blob:" + origin + "/"))
      issues.push(r.url());
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(origin + "/#presentation");
  const order = page.locator(".deck-side li button");
  await order.nth(11).waitFor();
  assert.equal(await order.count(), 12);
  assert.equal(await page.locator("input[type=password]").count(), 0);
  const timings = [];
  for (const [i, n] of [1,2,3,4,5,6,7,"film7",8,"film8",9,10].entries()) {
    const start = Date.now();
    await order.nth(i).click();
    if (typeof n === "string") {
      await page.waitForFunction(name => {
        const v = document.querySelector(".slide-canvas video");
        return v && new URL(v.src).pathname.endsWith(name+".mp4") && !v.paused && v.currentTime > 0;
      }, n);
      continue;
    }
    assert.equal(await page.locator(".slide-canvas video").count(), 0);
    await page.locator('.master-page[src$="/slide' + n + '.png"]').evaluate((img) => img.decode());
    timings.push(Date.now() - start);
  }
  console.log("PASS twelve slides, ten images, click to decoded image (ms)", timings);
  assert.equal(
    await page.locator(".deck-layout .slide-canvas").evaluate((el) => getComputedStyle(el).animationName),
    "pitch-enter",
  );
  await order.nth(6).click();
  const [audience] = await Promise.all([context.waitForEvent("page"), button("Present ↗").click()]);
  audience.setDefaultTimeout(15000);
  async function playback(selector, duration) {
    await audience.bringToFront();
    await audience.waitForFunction((s) => {
      const v = document.querySelector(s);
      return v && !v.paused && v.currentTime > 1.5 && v.videoWidth > 0;
    }, selector);
    if(duration) {
      assert.equal(await audience.locator(selector).evaluate(v=>v.duration), duration);
      if (process.env.PITCH_FULL_PLAYBACK) {
        await audience.waitForFunction(() => document.querySelector("video")?.ended, null, {timeout:(duration+8)*1000});
        assert.equal(await audience.locator(selector).isVisible(),true);
      }
    }
    const stats = await audience
      .locator(selector)
      .evaluate((v) => [
        v.videoWidth,
        v.videoHeight,
        v.getVideoPlaybackQuality().totalVideoFrames,
        v.getVideoPlaybackQuality().droppedVideoFrames,
      ]);
    assert.deepEqual(stats.slice(0, 2), [1920, 1080]);
    console.log("PASS audience video", selector, "width, height, frames, dropped", stats);
    await page.bringToFront();
  }
  async function overview(n) {
    await audience.locator('.master-page[src$="slide' + n + '.png"]').evaluate(img=>img.decode());
    assert.equal(await audience.locator("video").count(), 0);
    await page.bringToFront();
  }
  await overview(7);
  await button("Show next →").click();
  await playback('video[src*="film7.mp4"]', 36);
  await button("Show next →").click();
  await overview(8);
  await button("Show next →").click();
  await playback('video[src*="film8.mp4"]', 19);
  await button("Show next →").click();
  await overview(9);
  await button("← Previous").click();
  await playback('video[src*="film8.mp4"]');
  await button("Pause").click();
  await audience.waitForFunction(() => document.querySelector("video").paused);
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), button("Add video").click()]);
  await picker.setFiles(resolve("dist/pitch/film7.mp4"));
  await order.nth(12).waitFor();
  assert.equal(await audience.locator('video[src*="film8.mp4"]').count(), 1);
  await button("Show selected").click();
  await playback('video[src^="blob:"]');
  await button("End presentation").click();
  await button("Remove video").click();
  assert.equal(await order.count(), 12);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download PowerPoint" }).click(),
  ]);
  assert.equal(statSync(await download.path()).size, statSync("dist/pitch/master.pptx").size);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await order.first().click();
  assert.equal(
    await page.locator(".deck-layout .slide-canvas").evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  assert.deepEqual(issues, []);
  console.log("PASS local-only insertion, private selection, removal, PPTX download and reduced motion");
} finally {
  await browser.close();
}
