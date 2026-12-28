// Explicit, billable synthetic replay only. No meeting database or customer audio.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";
import { WebSocket } from "ws";
import { attachTranscription, speechEndpoint } from "../../src/transcription.ts";
import { directory } from "../../src/connection.ts";

const [dir, first, count, ...pick] = process.argv.slice(2);
if (
  process.env.MEET_BOT_TEST_AUDIO !== "1" ||
  process.env.MEET_BOT_LOCAL_TEST !== "1" ||
  !process.env.MEET_BOT_DATA_DIR ||
  !dir ||
  !Number.isSafeInteger(+first) ||
  +first < 1 ||
  !Number.isInteger(+count) ||
  +count < 1 ||
  +count > 5
)
  throw Error("See README. This sends synthetic audio to paid services.");
const decode = (buf, rate) =>
  execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      ...(rate === 24000 ? ["-f", "s16le", "-ar", "16000"] : []),
      "-i",
      "pipe:0",
      "-ac",
      "1",
      "-ar",
      String(rate),
      "-f",
      "s16le",
      "pipe:1",
    ],
    { input: buf, maxBuffer: 2e6 },
  );
const channels = [
  decode(readFileSync(new URL("../../fixtures/mock-call.wav", import.meta.url)), 16000),
  decode(readFileSync(new URL("./rfq-hi.flac", import.meta.url)), 16000),
];
const hashes = channels.map((b) => createHash("sha256").update(b).digest("hex"));
if (
  hashes.join() !==
  "8c90da7684c880ebf0db202a70ddd6b13902274ec607c1d0b1bead8808b2c2d4,2a7003ea5cdae69bc118232fa5ee2980afbb67920b11151d4f36d080f8ef1f1a"
)
  throw Error("Unexpected audio.");
// Optional break test, deliberately excluded from the unmodified replay scores.
const pauseTest = process.env.MEET_BOT_PAUSE_TEST === "1";
if (pauseTest) {
  for (const [c, atMs] of [
    [0, 11670],
    [1, 1200],
  ]) {
    const b = channels[c],
      offset = 32 * atMs;
    channels[c] = Buffer.concat([b.subarray(0, offset), Buffer.alloc(320 * 32), b.subarray(offset)]);
  }
}
const frames = 190,
  mono = channels.map((b) => {
    const padded = Buffer.alloc(frames * 3200);
    b.copy(padded);
    return padded;
  });
const pcm24 = mono.map((b) => decode(b, 24000));
const stereo = Buffer.alloc(frames * 6400);
mono.forEach((b, c) => {
  for (let i = 0; i < b.length; i += 2) stereo.writeInt16LE(b.readInt16LE(i), 2 * i + 2 * c);
});
const terms = speechEndpoint(2, "hi").searchParams.getAll("keyterm");
const variants = [
  "nova3-current",
  "nova3-200",
  "nova3-350",
  "nova3-multi",
  "nova2",
  "flux",
  "gpt-live-transcribe",
  "gpt-4o-transcribe",
  "gpt-4o-mini-transcribe",
];
if (pick.some((v) => ![...variants, "nova3-250", "nova3-300"].includes(v))) throw Error("Unknown model");
const use = pick.length ? [...new Set(pick)] : variants;
if (
  use.some((n) => n.startsWith("gpt-")) &&
  (!process.env.OPENAI_API_KEY?.trim() || !existsSync(join(directory(), "openai-budget.sqlite")))
)
  throw Error("Initialize the local budget and configure OpenAI before running this selection.");
if (use.some((n) => !n.startsWith("gpt-")) && !process.env.DEEPGRAM_API_KEY?.trim())
  throw Error("Configure Deepgram before running this selection.");
mkdirSync(dir, { recursive: true });
for (let i = +first; i < +first + Number(count); i++)
  for (const name of use)
    if (existsSync(join(dir, i + "-" + name + ".json"))) throw Error("Choose a fresh output folder.");
// Conservative local ledger reservation, including silence and prompt overhead.
// Do not reuse the text-token rate for audio. Never decrease a previous charge.
function reserve() {
  const db = new DatabaseSync(join(directory(), "openai-budget.sqlite"));
  try {
    db.exec("PRAGMA busy_timeout=5000");
    const amount = 20000; // $0.02 for two 19s channels on one model
    if (
      !db
        .prepare(
          "INSERT INTO charges(amount) SELECT ? WHERE (SELECT COALESCE(SUM(amount),0) FROM charges)+? <= 1000000",
        )
        .run(amount, amount).changes
    )
      throw Error("Local test budget exhausted");
  } finally {
    db.close();
  }
}
const now = () => performance.now();
const json = (value) => JSON.stringify(value);
const send = (ws, value) => ws.send(json(value));
function socket(url, oai = false) {
  const ws = new WebSocket(url, {
    headers: {
      Authorization: oai ? "Bearer " + process.env.OPENAI_API_KEY : "Token " + process.env.DEEPGRAM_API_KEY,
    },
    handshakeTimeout: 8000,
    perMessageDeflate: false,
  });
  ws.on("error", () => {});
  return ws;
}
async function replay(name, rep) {
  const output = join(dir, rep + "-" + name + ".json");
  writeFileSync(output, "{}", { flag: "wx" });
  const log = { name, rep, hashes, pauseTest, events: [], errors: [], skew: 0 };
  const started = now(),
    cleanups = [];
  let zero,
    active = false;
  const elapsed = () => Math.round(now() - zero);
  function record(c, kind, text, other = {}) {
    if (active && typeof text === "string" && text.trim())
      log.events.push({ c, kind, text, ms: elapsed(), ...other });
  }
  function watch(ws) {
    cleanups.push(() => ws.terminate());
    ws.on("close", (code) => {
      if (active) log.errors.push("early close " + code);
    });
    ws.on("error", (e) => log.errors.push(e.code || "socket error"));
  }
  async function nova() {
    const url = speechEndpoint(2, "hi"),
      p = url.searchParams;
    // Preserve the historical baseline after the default changes.
    if (name === "nova3-current") p.set("endpointing", "750");
    else p.set("endpointing", /^nova3-\d+$/.test(name) ? name.split("-")[1] : "350");
    if (name === "nova3-multi") {
      p.set("language", "multi");
      for (const l of ["hi", "en"]) p.append("language_hint", l);
    }
    if (name === "nova2") {
      p.set("model", "nova-2");
      p.delete("keyterm");
    }
    log.url = url.href;
    const server = createServer();
    attachTranscription(
      server,
      () => {
        const ws = socket(url);
        ws.on("message", (buf) => {
          const m = JSON.parse(buf);
          if (m.metadata?.model_info) log.provider = m.metadata.model_info;
        });
        return ws;
      },
      async () => ({ channels: 2, language: "hi" }),
    );
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    cleanups.push(() => server.close());
    const ws = new WebSocket("ws://127.0.0.1:" + server.address().port);
    watch(ws);
    await new Promise((resolve, reject) => {
      ws.on("message", (buf) => {
        const m = JSON.parse(buf);
        if (m.type === "ready") resolve();
        else if (m.type === "error") {
          log.errors.push(m.text);
          reject(Error(m.text));
        } else if (["interim", "turn"].includes(m.type))
          record(m.speaker === "You" ? 1 : 0, m.type, m.text, { start: m.start });
      });
    });
    return (i) => ws.send(stereo.subarray(6400 * i, 6400 * (i + 1)));
  }
  async function split(c) {
    const isGPT = name.startsWith("gpt-");
    const url = new URL(
      isGPT
        ? "wss://api.openai.com/v1/realtime?intent=transcription"
        : "wss://api.deepgram.com/v2/listen?model=flux-general-multi-v1.5&encoding=linear16&sample_rate=16000&language_hint=hi&language_hint=en&eot_timeout_ms=500",
    );
    if (!isGPT) for (const t of terms) url.searchParams.append("keyterm", t);
    log.url = url.href;
    const ws = socket(url, isGPT);
    watch(ws);
    const order = new Map();
    await new Promise((resolve, reject) => {
      ws.once("error", reject);
      ws.on("open", () => {
        if (isGPT)
          send(ws, {
            type: "session.update",
            session: {
              type: "transcription",
              audio: {
                input: {
                  format: { type: "audio/pcm", rate: 24000 },
                  transcription: {
                    model: name,
                    prompt:
                      "Hinglish sales call. Preserve spoken English in Latin script and Hindi in Devanagari. Do not translate. Vocabulary: " +
                      terms.join(", "),
                  },
                  turn_detection: null,
                },
              },
            },
          });
      });
      ws.on("message", (buf) => {
        const m = JSON.parse(buf);
        if (["error", "Error", "conversation.item.input_audio_transcription.failed"].includes(m.type)) {
          const text = m.error?.code || m.code || m.type;
          log.errors.push(text);
          reject(Error(text));
          return;
        }
        if (m.type === "Connected" || m.type === "session.updated") resolve();
        if (m.type === "TurnInfo")
          record(c, m.event === "EndOfTurn" ? "turn" : "interim", m.transcript, {
            start: m.audio_window_start,
          });
        if (m.type === "input_audio_buffer.committed") order.set(m.item_id, order.size);
        if (m.type?.endsWith("transcription.delta")) record(c, "interim", m.delta);
        if (m.type?.endsWith("transcription.completed"))
          record(c, "turn", m.transcript, { order: order.get(m.item_id), usage: m.usage });
      });
    });
    // Causal silence detector, independent of the reference labels. No future audio.
    let last = -Infinity,
      voiced = false;
    return (i) => {
      const b = mono[c].subarray(i * 3200, (i + 1) * 3200);
      if (!isGPT) return ws.send(b);
      send(ws, {
        type: "input_audio_buffer.append",
        audio: pcm24[c].subarray(i * 4800, (i + 1) * 4800).toString("base64"),
      });
      for (let pos = 0; pos < b.length; pos += 2) {
        if (Math.abs(b.readInt16LE(pos)) > 367) {
          last = i * 100 + pos / 32;
          voiced = true;
        }
      }
      if (voiced && (i + 1) * 100 - last >= 350) {
        send(ws, { type: "input_audio_buffer.commit" });
        voiced = false;
        log.events.push({ kind: "commit", ms: elapsed(), c });
      }
    };
  }
  try {
    if (name.startsWith("gpt-")) reserve();
    const ready = name.startsWith("nova") ? nova().then((fn) => [fn]) : Promise.all([split(0), split(1)]);
    const writers = await Promise.race([
      ready,
      wait(11000, null, { ref: false }).then(() => {
        throw Error("handshake timeout");
      }),
    ]);
    zero = now();
    log.connect = Math.round(zero - started);
    active = true;
    for (let i = 0; i < frames; i++) {
      const deadline = (i + 1) * 100;
      await wait(Math.max(0, deadline - elapsed()));
      log.skew = Math.max(log.skew, elapsed() - deadline);
      for (const write of writers) write(i);
    }
    await wait(1200);
  } catch (e) {
    log.errors.push(e.message.slice(0, 120));
  } finally {
    active = false;
    for (const fn of cleanups) fn();
    writeFileSync(output, json(log));
    console.log(
      rep,
      name,
      log.connect,
      log.skew,
      log.errors,
      log.events
        .filter((e) => e.kind === "turn")
        .map((e) => [e.c, e.ms, e.text.slice(0, rep === 1 ? 140 : 0)]),
    );
  }
}
for (let i = +first; i < +first + Number(count); i++) {
  const order = [...use.slice(i % use.length), ...use.slice(0, i % use.length)];
  await Promise.all(order.map((n) => replay(n, i)));
}
