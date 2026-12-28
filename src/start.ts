import {existsSync} from "node:fs";

// The private kit has a single loopback-only entry point for both start commands.
if (!process.env.MEET_BOT_PUBLIC_ORIGIN && process.env.NODE_ENV!=="production" &&
    existsSync("dist/pitch/master.pptx") && existsSync("dist/pitch-extensions/meet-bot-chromium.zip")) {
  await import("../scripts/start-pitch.mjs" as string);
} else {
  if (!process.env.MEET_BOT_PASSWORD?.trim()) throw Error("Set a private MEET_BOT_PASSWORD in .env before starting the workspace.");
  if (!process.env.MEET_BOT_PUBLIC_ORIGIN) {
    if (process.env.NODE_ENV === "production") throw Error("Set MEET_BOT_PUBLIC_ORIGIN to the workspace HTTPS address.");
    process.env.HOST = "127.0.0.1";
    process.env.MEET_BOT_PUBLIC_ORIGIN = "http://127.0.0.1:" + (process.env.PORT || "4173");
  }
  const { startMeetBotServer } = await import("./server.ts");
  startMeetBotServer();
}
