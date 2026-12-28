import type {Phrase} from "./sales-analysis.ts";
import {randomUUID} from "node:crypto";
import type { IncomingMessage, Server } from "node:http";
import {relayAdvice, type LiveSession} from "./relay-advice.ts";
import { WebSocket, WebSocketServer } from "ws";

// The Hindi profile transcribes both English and Hinglish. A single model
// per stream avoids conflicting transcripts. See docs/18-hinglish-transcription.md.
export function speechEndpoint(channels:1|2=1, language:"en"|"hi"="hi") {
  const speechUrl = new URL("wss://api.deepgram.com/v1/listen");
  speechUrl.search = new URLSearchParams({
    model: "nova-3",
    language,
    encoding: "linear16",
    channels: String(channels),
    sample_rate: "16000",
    interim_results: "true",
    smart_format: "true",
    endpointing: language==="hi" ? "200" : "750",
    utterance_end_ms: "1000",
  }).toString();
  if(channels===2)speechUrl.searchParams.set("multichannel","true");
  const terms=["Shapotools","OKNO","OPRO","RFQ","NHB","GitHub","Codex"];
  if(language==="hi")terms.push("quotation","quotations","supplier quotes","कोटेशन","delivery cost");
  for(const term of terms)
    speechUrl.searchParams.append("keyterm",term);
  return speechUrl;
}

// Allow a bounded 16-second burst of queued PCM after a hosted stream renews.
const maxPendingAudio = 512_000;
const maxPacketBytes = 3_200;
const maxTurnLength = 8_000;
const noKeyMessage = "Add DEEPGRAM_API_KEY to the server’s .env file and restart Meet Bot.";

export type ConnectSpeech = (channels?:1|2, language?:"en"|"hi") => WebSocket | undefined;

function openDeepgram(channels:1|2=1, language?:"en"|"hi") {
  const key = process.env.DEEPGRAM_API_KEY?.trim();
  if (!key) return undefined;
  return new WebSocket(speechEndpoint(channels,language), {
    headers: { Authorization: `Token ${key}` },
    handshakeTimeout: 8_000,
    maxPayload: 262_144,
  });
}

type ProviderEvent = {
  type?: string;
  channel_index?: number[];
  channel?: { 0?:number; alternatives?: { transcript?: string; words?: { start?: number; end?: number; word?:string; confidence?:number }[] }[] };
  is_final?: boolean;
  speech_final?: boolean;
  from_finalize?: boolean;
  start?: number;
  duration?: number;
  last_word_end?: number;
};

// Keep only sentence and pause boundaries. Smart formatting can change token
// counts, so fall back to the provider's segment instead of estimating offsets.
function boundaries(text:string,words:{start?:number;end?:number}[],start:number,end:number):Phrase[]{
  const tokens=[...text.matchAll(/\S+/g)];
  const fallback=[{offset:0,start,end}];
  if(!words.length || tokens.length!==words.length)return fallback;
  const phrases:Phrase[]=[];
  for(const [i,token] of tokens.entries()){
    const from=words[i]?.start,to=words[i]?.end;
    const prior=phrases.at(-1);
    if(typeof from!=="number" || typeof to!=="number" || !(from>=start && from<to && to<=end) ||
      (prior?from<prior.end:from!==start))return fallback;
    if(!prior || from-prior.end>=0.45 || /[.!?।]$/.test(tokens[i-1][0]))
      phrases.push({offset:token.index,start:from,end:to});
    else prior.end=to;
  }
  return phrases;
}

function bindSession(browser: WebSocket, connectSpeech: ConnectSpeech, {live,channels=1,language}:StreamAccess) {
  const advice=live && relayAdvice(live,event=>{
    if (browser.readyState===WebSocket.OPEN) browser.send(JSON.stringify(event));
  });
  function publish(type: string, text?: string, start?: number, speaker?:string, verify?:string, phrases?:Phrase[]) {
    if (browser.readyState !== WebSocket.OPEN) return;
    if(type==="interim") advice?.speaking();
    const turnId=type==="turn" && text ? advice?.final(text,start??0,speaker?{id:"relay:"+randomUUID(),speaker}:undefined) : undefined;
    browser.send(JSON.stringify({ type, text, start, turnId, speaker, verify, phrases }));
  }

  // Channel clocks overlap. A final on the tab cannot consume a microphone segment.
  const streams=Array.from({length:channels},(_,index)=>({
    speaker:channels===2 ? (index===1 ? "You" : "Meet participants") : undefined,
    segments:new Map<number,{start:number;end:number;text:string;verify?:string;phrases?:Phrase[]}>(),
    deliveredThrough:0, finalized:false
  }));
  let lastAudio = Date.now();
  let activeSamples = 0;
  let delayed = false;
  let finishTimer: ReturnType<typeof setTimeout> | undefined;
  const fail = (text: string) => {
    // Even if the provider disconnects between is_final and speech_final,
    // preserve the confirmed segments. Never promote interim guesses.
    for(const stream of streams)flush(stream);
    publish("error", text);
    browser.close(1011);
  };
  browser.on("error", () => browser.terminate());

  let provider: WebSocket | undefined;
  try {
    provider = connectSpeech(channels,language);
  } catch {
    fail("Could not connect to Deepgram. Check the server configuration.");
    return;
  }
  if (!provider) {
    fail(noKeyMessage);
    return;
  }
  const upstream = provider;

  function flush(stream:typeof streams[number], through = Infinity) {
    const {segments}=stream;
    const ready = [...segments.entries()]
      .filter(([, segment]) => segment.end <= through + 0.02)
      .sort(([startA], [startB]) => startA - startB);
    if (!ready.length) return;
    for (const [start, segment] of ready) {
      stream.deliveredThrough = Math.max(stream.deliveredThrough, segment.end);
      segments.delete(start);
    }
    let text = ready.map(([, segment]) => segment.text).join(" ");
    const terms = ready.map(([, segment])=>segment.verify).filter(Boolean);
    let cursor=0;
    const spans=ready.flatMap(([,segment])=>{
      const phrases=segment.phrases?.map(p=>({...p,offset:cursor+p.offset}));
      cursor+=segment.text.length+1;
      return phrases??[];
    });
    cursor=0;
    while(text) {
      let end=Math.min(text.length,maxTurnLength);
      if(end<text.length) {
        const space=text.lastIndexOf(" ",end);
        if(space>0)end=space;
        else if(/[\uD800-\uDBFF]/.test(text[end-1]))end--;
      }
      const part=text.slice(0,end);
      const ranges=spans.filter(p=>p.offset>=cursor && p.offset<cursor+end).map(p=>({...p,offset:p.offset-cursor}));
      const phrases=ranges[0]?.offset===0 && ranges.length<=128 ? ranges : undefined;
      publish("turn",part,phrases?.[0].start??ready[0][1].start,stream.speaker,
        terms.find(word=>word && part.toLowerCase().includes(word.toLowerCase())),phrases);
      const rest=text.slice(end).trimStart();
      cursor+=text.length-rest.length;
      text=rest;
    }
  }

  let finishing=false;
  async function finish() {
    if(finishing) return;
    finishing=true;
    clearTimeout(finishTimer);
    for(const stream of streams)flush(stream);
    await advice?.finish();
    publish("finished");
    browser.close(1000);
  }

  upstream.on("open", () => {
    lastAudio = Date.now();
    publish("ready");
  });
  upstream.on("message", (data, binary) => {
    if (finishing || binary || !Buffer.isBuffer(data)) return;
    let event: ProviderEvent | null;
    try {
      event = JSON.parse(data.toString());
    } catch {
      return;
    }
    const index=event?.type==="UtteranceEnd"?event.channel?.[0]:event?.channel_index?.[0];
    const stream=index===undefined && channels===1 ? streams[0] :
      index===0 || index===1 ? streams[index] : undefined;
    if(!stream)return;
    const {segments,deliveredThrough}=stream;
    if (event?.type === "UtteranceEnd" && Number.isFinite(event.last_word_end)) {
      flush(stream,event.last_word_end);
      return;
    }
    if (event?.type !== "Results") return;
    const alternative = event.channel?.alternatives?.[0];
    const transcript = alternative?.transcript;
    const text = typeof transcript === "string" ? transcript.trim() : "";
    if (text) {
      activeSamples = 0;
      if (delayed) publish("health", "");
      delayed = false;
    }
    if (event.is_final === true && text && typeof event.start === "number"
      && typeof event.duration === "number" && Number.isFinite(event.start + event.duration)
      && event.start + 0.02 >= deliveredThrough && event.duration > 0) {
      const words = Array.isArray(alternative?.words) ? alternative.words : [];
      const firstWordStart = words[0]?.start;
      const lastWordEnd = words.at(-1)?.end;
      const end = typeof lastWordEnd === "number" && Number.isFinite(lastWordEnd) && lastWordEnd > event.start
        ? lastWordEnd
        : event.start + event.duration;
      const start = typeof firstWordStart === "number" && firstWordStart >= event.start && firstWordStart < end
        ? firstWordStart
        : event.start;
      // Only flag a recognizer's own uncertain word. Keep the transcript,
      // evidence and brief free of suggested replacements and UI messages.
      const verify=words.find(w=>typeof w?.confidence==="number" && w.confidence>=0 && w.confidence<0.7 &&
        typeof w.word==="string" && /^(?:\p{N}{1,16}|[a-zA-Z]{4,32}|[\p{Script=Devanagari}]{6,32})$/u.test(w.word))?.word;
      const phrases=channels===2 && end>start ? boundaries(text,words,start,end) : undefined;
      segments.set(event.start, { start, end, text, verify, phrases });
      if (segments.size >= 15) flush(stream);
    } else if (event.is_final !== true && text) {
      publish("interim", text.slice(0,maxTurnLength),undefined,stream.speaker);
    }
    if (event.speech_final === true) flush(stream);
    if (finishTimer && event.from_finalize === true) {
      stream.finalized=true;
      if(streams.every(s=>s.finalized))void finish();
    }
  });
  upstream.on("unexpected-response", (_request, response) => {
    response.resume();
    fail(response.statusCode === 401 || response.statusCode === 403
      ? "Deepgram rejected the API key. Check the server configuration."
      : "Deepgram could not start transcription. Try again.");
  });
  upstream.on("error", () => fail("The Deepgram connection failed. Try starting transcription again."));
  upstream.on("close", () => {
    if (!finishing && browser.readyState === WebSocket.OPEN) fail("The transcription connection ended. Start it again to resume.");
  });

  browser.on("message", (data, binary) => {
    if (!binary && data.toString() === '{"type":"finish"}' && upstream.readyState === WebSocket.OPEN) {
      if (!finishTimer) {
        finishTimer = setTimeout(finish, 2500);
        upstream.send(JSON.stringify({ type: "Finalize" }));
      }
      return;
    }
    if (finishTimer) return;
    if (!binary || !Buffer.isBuffer(data) || !data.length || data.length % (2*channels) || data.length > maxPacketBytes*channels) {
      browser.close(1003);
      return;
    }
    if (upstream.readyState !== WebSocket.OPEN) return;
    if (upstream.bufferedAmount > maxPendingAudio*channels) {
      fail("The audio stream could not keep up. Start transcription again.");
      return;
    }
    lastAudio = Date.now();
    // Count audible PCM time, so a quiet room never produces a transcript-delay alert.
    let energy = 0;
    for (let i = 0; i < data.length; i += 2) energy += data.readInt16LE(i) ** 2;
    const samples = data.length / 2;
    if (energy / samples * channels > 400 ** 2) activeSamples += samples/channels;
    if (!delayed && activeSamples >= 8 * 16000) {
      delayed = true;
      publish("health", "Audio is coming in, but transcription is delayed.");
    }
    upstream.send(data, { binary: true }, (error) => {
      if (error) fail("Could not send audio to Deepgram. Try again.");
    });
  });

  const watchdog = setInterval(() => {
    if (!finishing && Date.now() - lastAudio > 12_000) fail("The capture stopped sending audio. Start transcription again.");
  }, 2_000);
  watchdog.unref();
  browser.once("close", () => {
    clearInterval(watchdog);
    clearTimeout(finishTimer);
    void advice?.finish();
    upstream.terminate();
  });
}

// A connection-specific prefix prevents a delayed or replayed packet from
// addressing a different turn. The outbox stores the same ID without rebilling.
export function bindCaptions(browser:WebSocket,live:LiveSession,connect=relayAdvice){
  const prefix="relay:"+randomUUID()+":";
  const seen=new Set<string>();
  const send=(packet:object)=>{
    if(browser.readyState===WebSocket.OPEN)browser.send(JSON.stringify(packet));
  };
  const advice=connect(live,send);
  let finishing=false;
  browser.on("error",()=>browser.terminate());
  browser.once("close",()=>{void advice.finish();});
  browser.on("message",(data,binary)=>{
    if(finishing)return;
    if(binary)return browser.close(1003);
    let event;
    try{event=JSON.parse(data.toString());}catch{return browser.close(1007);}
    if(event?.type==="ping")return send({type:"pong"});
    if(event?.type==="finish"){
      finishing=true;
      void advice.finish().then(()=>browser.close(1000));
      return;
    }
    if(event?.type==="speaking")return advice.speaking();
    const {id,side,text,speaker,start}=event??{};
    if(event?.type!=="caption" || typeof id!=="string" || !id.startsWith(prefix) ||
      !/^[0-9a-f-]{36}$/.test(id.slice(prefix.length)) || !["agency","client","unknown"].includes(side) ||
      typeof speaker!=="string" || !speaker.trim() || speaker.length>100 ||
      typeof text!=="string" || !text.trim() || text.length>8000 || !Number.isFinite(start) || start<0)
      return browser.close(1008);
    if(seen.has(id))return;
    seen.add(id);
    advice.final(text,start,{id,speaker,side,overlap:event.overlap===true});
  });
  send({type:"ready",prefix});
}

type StreamAccess = { channels?:1|2; language?:"en"|"hi"; captions?:boolean; live?:LiveSession; signal?: AbortSignal; expires?: number };

export function attachTranscription(server: Server, connectSpeech: ConnectSpeech = openDeepgram, authorize: (request: IncomingMessage) => Promise<StreamAccess | undefined>) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 40_000, perMessageDeflate: false });
  server.on("upgrade", async (request, socket, head) => {
    const access = await authorize(request).catch(() => undefined);
    if (!access) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    if (sockets.clients.size) {
      socket.end("HTTP/1.1 409 Conflict\r\nConnection: close\r\n\r\n");
      return;
    }
    sockets.handleUpgrade(request, socket, head, browser => {
      const revoke = () => browser.close(1008, "Session ended");
      const expiry = access.expires && setTimeout(revoke, Math.max(0, access.expires - Date.now()));
      access.signal?.addEventListener("abort", revoke, { once: true });
      browser.once("close", () => {
        if (expiry) clearTimeout(expiry);
        access.signal?.removeEventListener("abort", revoke);
      });
      if(access.captions && access.live)bindCaptions(browser,access.live);
      else bindSession(browser, connectSpeech, access);
    });
  });
}
