import type {PlannerModel} from "./mvp-planner.ts";
import {makeDebrief} from "./debrief.ts";
import {servePitch} from "./pitch.ts";
import {projected,type slideView} from "./slides.ts";
import { timeRequest } from "./timing.ts";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cloud } from "./cloud.ts";
import {serveFilm} from "./film-store.ts";
import {localChats} from "./local-chats.ts";
import { serveDemo } from "./delivery.ts";
import { cloudDispatch, cloudRead, write } from "./cloud-sales.ts";
import { cloudBudgetStatus, budgetStatus } from "./openai-budget.ts";
import { workspaceOrigin } from "./account.ts";
import { createWorkspaceAccess } from "./workspace-access.ts";
import { InputError, json, readJson } from "./http.ts";
import { fileURLToPath } from "node:url";
import { maxQuestionLength } from "./suggestions.ts";
import { attachTranscription } from "./transcription.ts";
import type { ConnectSpeech } from "./transcription.ts";

import { requestLiveSuggestion, Sales, SalesError } from "./sales.ts";
import { exportReport } from "./report.ts";
import { openAIKey, setOpenAIKey } from "./connection.ts";
import { createCalendarHandler,cronPath } from "./calendar.ts";

const address = "127.0.0.1";
const asset = (path: string) => readFileSync(new URL(path, import.meta.url));
const assets = new Map([
  ["/", { type: "text/html; charset=utf-8", body: asset("../web/index.html") }],
  ["/showcase.css",{type:"text/css; charset=utf-8",body:asset("../web/showcase.css")}],
  ...["courtyard","sunroom"].map(name=>["/"+name+".webp",{type:"image/webp",body:asset("../web/"+name+".webp")}] as const),
  ...["showcase","dialogue","brand","studio","motion","easing","art","workflow"].map(name=>["/"+name+".js",{type:"text/javascript; charset=utf-8",body:asset("../web/"+name+".js")}] as const),
  ["/mp4.js",{type:"text/javascript; charset=utf-8",body:Buffer.concat([
    Buffer.from("/*\n"),asset("../node_modules/mp4-muxer/LICENSE"),Buffer.from("\n*/\n"),asset("../node_modules/mp4-muxer/build/mp4-muxer.mjs")])}],
  ["/slides.js", { type: "text/javascript; charset=utf-8", body: asset("../web/slides.js") }],
  ["/slides.css", { type: "text/css; charset=utf-8", body: asset("../web/slides.css") }],
  ["/present", { type: "text/html; charset=utf-8", body: asset("../web/present.html") }],
  ["/present.js", { type: "text/javascript; charset=utf-8", body: asset("../web/present.js") }],
  ["/island.jpg", { type: "image/jpeg", body: asset("../web/island.jpg") }],
  ["/app.css", { type: "text/css; charset=utf-8", body: asset("../web/app.css") }],
  ["/sales-workspace.js", { type: "text/javascript; charset=utf-8", body: asset("../web/sales-workspace.js") }],
  ["/connection.js", { type: "text/javascript; charset=utf-8", body: asset("../web/connection.js") }],
  ["/account.js", { type: "text/javascript; charset=utf-8", body: asset("../web/account.js") }],
  ["/portfolio.js", { type: "text/javascript; charset=utf-8", body: asset("../web/portfolio.js") }],
  ["/app.js", { type: "text/javascript; charset=utf-8", body: asset("../web/app.js") }],
  ["/waveform.js", { type: "text/javascript; charset=utf-8", body: asset("../web/waveform.js") }],
  ["/approval.js", { type: "text/javascript; charset=utf-8", body: asset("../web/approval.js") }],
  ["/fonts/dm-sans.woff2", {type:"font/woff2",body:asset("../web/fonts/dm-sans.woff2")}],
  ["/fonts/ibm-plex-sans.woff2", { type: "font/woff2", body: asset("../web/fonts/ibm-plex-sans-latin.woff2") }],
  ["/mock-call.wav", { type: "audio/wav", body: asset("../fixtures/mock-call.wav") }],
  ["/mock-call.txt", { type: "text/plain; charset=utf-8", body: asset("../fixtures/mock-call.txt") }],
  ["/fixture-call.js", { type: "text/javascript; charset=utf-8", body: asset("../fixtures/call.js") }],
  ["/fixture", { type: "text/html; charset=utf-8", body: asset("../fixtures/local-call.html") }],
]);
const { version: extensionVersion } = JSON.parse(asset("../extension/manifest.json").toString("utf8"));
const extensionFolder = fileURLToPath(new URL("../extension/", import.meta.url));

function sendSampleAudio(request: IncomingMessage, response: ServerResponse, body: Buffer) {
  const total = body.length;
  const headers = { "Content-Type": "audio/wav", "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  const range = request.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  if (!range || (!range[1] && !range[2])) {
    response.writeHead(200, { ...headers, "Content-Length": total });
    response.end(body);
    return;
  }
  const start = range[1] ? Number(range[1]) : Math.max(0, total - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), total - 1) : total - 1;
  if (!Number.isSafeInteger(start) || start > end) {
    response.writeHead(416, { ...headers, "Content-Range": `bytes */${total}` });
    response.end();
    return;
  }
  const slice = body.subarray(start, end + 1);
  response.writeHead(206, { ...headers, "Content-Length": slice.length, "Content-Range": `bytes ${start}-${end}/${total}` });
  response.end(slice);
}

async function readQuestion(request: IncomingMessage) {
  const payload = await readJson(request);
  const question = typeof payload === "object" && payload !== null && "question" in payload
    ? payload.question
    : undefined;
  if (typeof question !== "string" || !question.trim() || question.length > maxQuestionLength) {
    throw new InputError(400, `Enter a question between 1 and ${maxQuestionLength} characters.`);
  }
  if (!payload || typeof payload!=="object" || !("approved" in payload) || payload.approved!==true) throw new InputError(403,"Use Ask GPT to approve this question.");
  const mode="mode" in payload?payload.mode:"agency";
  if(mode!=="agency" && mode!=="github" && mode!=="web")throw new InputError(400,"Choose a search source.");
  const meetingId="meetingId" in payload ? payload.meetingId : undefined;
  if(meetingId!==undefined && (typeof meetingId!=="string" || !/^[\w.:-]{1,128}$/.test(meetingId)))
    throw new InputError(400,"Invalid meeting identifier.");
  return {question:question.trim(),mode,meetingId} as const;
}

export function createMeetBotServer(connectSpeech?: ConnectSpeech, salesStore?: Sales, originSetting = process.env.MEET_BOT_PUBLIC_ORIGIN, planner?:PlannerModel) {
  const publicUrl = workspaceOrigin(originSetting);
  const access = createWorkspaceAccess(publicUrl);
  const handleCalendar = createCalendarHandler({ publicOrigin: publicUrl?.origin });
  const defaultStore = () => new Sales(undefined, undefined, publicUrl ? () => Boolean(process.env.OPENAI_API_KEY?.trim()) : undefined);
  let sales = salesStore;
  const server = createServer((request, response) => timeRequest(response,async () => {
    // The scheduled endpoint authenticates only the cron bearer inside the handler.
    if(request.url===cronPath && request.method==="GET")return handleCalendar(request,response);
    try { if (await access.handle(request, response)) return; }
    catch { json(response,503,{error:"Unable to verify your session. Try again."}); return; }
    const origin = access.originFor(request);
    const path = request.url?.split("?", 1)[0] || "/";
    if(path.startsWith("/films/"))return serveFilm(request,response,path);
    if(path.startsWith("/api/pitch/"))return servePitch(request,response,path);
    const demo=/^\/p\/([a-f0-9]{48})$/.exec(path);
    const event=/^\/delivery-events\/([a-f0-9]{48})$/.exec(path);
    if(demo || event){
      try {
        if(!cloud) sales??=defaultStore();
        if(demo && request.method==="GET"){
          const html=cloud?await cloudRead(store=>store.demoHtml(demo[1])):sales!.demoHtml(demo[1]);
          if(!html) return json(response,404,{error:"Preview unavailable."});
          return serveDemo(response,html);
        }
        if(event && request.method==="POST"){
          const key=/^Bearer ([a-f0-9]{48})$/.exec(request.headers.authorization??"")?.[1];
          if(!key) return json(response,403,{error:"Missing delivery authorization."});
          const body=await readJson(request,140000);
          if(!body || typeof body!=="object" || Array.isArray(body))throw new InputError(400,"Invalid delivery.");
          const apply=(store:Sales)=>store.deliveryEvent(event[1],key,body as Record<string,unknown>);
          return json(response,200,cloud?await write(apply):apply(sales!));
        }
        return json(response,405,{error:"Method unavailable."});
      }catch(error){
        const status=error instanceof InputError||error instanceof SalesError?error.status:503;
        return json(response,status,{error:"Preview unavailable."});
      }
    }
    if (request.url === "/api/connection/openai") {
      if (publicUrl) {
        if (request.method !== "GET") json(response, 403, { error: "Configure the key on the server." });
        else {
          try { json(response, 200, { configured: Boolean(process.env.OPENAI_API_KEY?.trim()), ...(cloud ? await cloudBudgetStatus() : budgetStatus()) }); }
          catch { json(response, 503, {error:"Cannot read the OpenAI spending limit."}); }
        }
        return;
      }
      if ((request.method !== "GET" && request.headers.origin !== origin) ||
          request.headers["sec-fetch-site"] === "cross-site") {
        json(response, 403, { error: "Open connection settings in the local workspace." });
        return;
      }
      try {
        if (request.method === "POST") {
          const payload = await readJson(request) as {key?: unknown} | null;
          const key = payload?.key;
          if (typeof key !== "string" || !/^sk-[!-~]{12,508}$/.test(key.trim())) throw new InputError(400, "Enter an OpenAI API key starting with sk-.");
          setOpenAIKey(key.trim());
        } else if (request.method === "DELETE") setOpenAIKey(null);
        else if (request.method !== "GET") throw new InputError(405, "Unsupported connection operation.");
        json(response, 200, { configured: Boolean(openAIKey()) });
      } catch (error) {
        json(response, error instanceof InputError ? error.status : 500, { error: error instanceof InputError ? error.message : "Could not save this local connection." });
      }
      return;
    }
    if (request.url?.startsWith("/api/calendar")) {
      await handleCalendar(request, response);
      return;
    }
    if (request.url === "/api/sales" || request.url?.startsWith("/api/sales/")) {
      try {
        const payload = request.method === "POST" ? await readJson(request, 40_000) : {};
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new InputError(400, "Send a JSON object.");
        if (!cloud) sales ??= defaultStore();
        const report = request.url.match(/^(\/api\/sales\/meetings\/[\w.:-]+)\/report\.pdf$/);
        if (request.method === "GET" && report) {
          const pdf = cloud ? await cloudRead(store => exportReport(store,report[1],origin)) : await exportReport(sales!, report[1], origin);
          response.writeHead(200, { "Content-Type": "application/pdf", "Content-Length": pdf.length, "Content-Disposition": `attachment; filename="meeting-${report[1].split("/").pop()}.pdf"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
          response.end(pdf);
          return;
        }
        const body = payload as Record<string, unknown>;
        const debrief=request.method==="POST" && /^\/api\/sales\/meetings\/([\w.:-]+)\/debrief$/.exec(request.url);
        if(debrief){
          const id=debrief[1];
          const mutate=<T>(fn:(store:Sales)=>T)=>cloud?write(fn):Promise.resolve(fn(sales!));
          const run=await mutate(store=>store.claimDebrief(id,body.approved,body.bySpeaker));
          if(!run)return json(response,200,{accepted:true});
          // A storage retry must never repeat a paid provider request.
          let points;
          try{points=await makeDebrief(run.meeting);}
          catch{
            await mutate(store=>store.finishDebrief(id,run.claim,{state:"failed"}));
            return json(response,503,{error:"Could not prepare detailed notes. The transcript is saved."});
          }
          await mutate(store=>store.finishDebrief(id,run.claim,{state:"ready",points}));
          return json(response,200,{accepted:true});
        }
        const plan=request.method==="POST" && /^\/api\/sales\/meetings\/([\w.:-]+)\/mvp-plan$/.exec(request.url);
        if(plan){
          // Read a consistent snapshot. Never run a paid request inside a retried archive write.
          const read=(store:Sales)=>store.planDemo(plan[1],body,planner);
          const result=cloud ? await cloudRead(read) : await read(sales!);
          return json(response,200,result);
        }
        const slides=request.url.match(/^(\/api\/sales\/(?:meetings\/[\w.:-]+\/)?slides)\.pptx$/);
        if(request.method==="POST" && slides){
          const read=(store:Sales)=>projected(store.dispatch("GET",slides[1]) as ReturnType<typeof slideView>,body.version,slides[1]==="/api/sales/slides");
          const frames=cloud?await cloudRead(read):read(sales!);
          const {powerpoint}=await import("./powerpoint.ts");
          const file=await powerpoint(frames);
          response.writeHead(200,{"Content-Type":"application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "Content-Length":file.length,"Content-Disposition":'attachment; filename="AlphaCode.pptx"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
          response.end(file);return;
        }
        const compose=request.method==="POST" && /^\/api\/sales\/portfolio\/([\w.:-]+)\/compose$/.exec(request.url);
        if(compose){
          // Never call a paid provider inside a retried storage mutation.
          const result=cloud?await cloudRead(store=>store.compose(compose[1],body)):await sales!.compose(compose[1],body);
          return json(response,200,result);
        }
        const coach = request.method === "POST" && /^\/api\/sales\/meetings\/([\w.:-]+)\/coach$/.exec(request.url);
        const live = request.method === "POST" && /^\/api\/sales\/meetings\/([\w.:-]+)\/live-suggestion$/.exec(request.url);
        const result = cloud ? await cloudDispatch(request.method || "",request.url,body,access.userFor(request),coach ? coach[1] : undefined)
          : live ? await requestLiveSuggestion(async fn=>fn(sales!),live[1],body.turnId,sales!.generateLive)
          : coach ? await sales!.coach(coach[1], body) : sales!.dispatch(request.method || "", request.url, body,access.userFor(request));
        if(!cloud && process.env.MEET_BOT_LOCAL_TEST==="1" && publicUrl?.origin==="http://127.0.0.1:4174" &&
           request.method==="GET"){
          if(request.url==="/api/sales"){
            for(const m of (result as {meetings:import("./sales-analysis.ts").Meeting[]}).meetings)localChats(m);
          }else if(/^\/api\/sales\/meetings\/[\w.:-]+$/.test(request.url))
            localChats(result as import("./sales-analysis.ts").Meeting);
        }
        json(response, 200, result);
      } catch (error) {
        if (request.aborted || response.destroyed) return;
        if (error instanceof SalesError || error instanceof InputError) json(response, error.status, { error: error.message });
        else {
          if (error instanceof Error) console.error("Sales storage", error.name, error.stack?.split("\n").slice(1,4).join(" "));
          json(response, 500, { error: "The sales workspace could not save or read this request." });
        }
      }
      return;
    }
    if (request.url === "/api/status" && request.method === "GET") {
      json(response, 200, {
        transcriptionConfigured: Boolean(process.env.DEEPGRAM_API_KEY?.trim()),
        ...(!publicUrl ? { extensionFolder } : {}),
        extensionVersion,
      });
      return;
    }
    if (request.method === "GET" && /^\/downloads\/meet-bot-(chromium|firefox)\.zip$/.test(path)) {
      const filename = path.split("/").pop()!;
      try {
        const directory=process.env.MEET_BOT_LOCAL_TEST==="1"?"pitch-extensions":"extensions";
        const archive = asset("../dist/"+directory+"/" + filename);
        response.writeHead(200, { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${filename}"`, "Content-Length": archive.length, "X-Content-Type-Options": "nosniff" });
        response.end(archive);
      } catch {
        json(response, 404, { error: "The extension package has not been built." });
      }
      return;
    }
    const resource = request.url && assets.get(request.url);
    if (resource && request.method === "GET") {
      if (request.url === "/mock-call.wav") {
        sendSampleAudio(request, response, resource.body);
        return;
      }
      response.writeHead(200, {
        "Content-Type": resource.type,
        "Content-Length": resource.body.length,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": request.url === "/fixture"
          ? "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"
          : `default-src 'self'; media-src 'self' blob:; connect-src 'self' ${origin.replace(/^http/, "ws")}; frame-ancestors 'none'; base-uri 'none'`,
      });
      response.end(resource.body);
      return;
    }

    if (request.url !== "/api/suggestions") {
      json(response, 404, { error: "Route not found." });
      return;
    }

    if (request.method !== "POST") {
      response.setHeader("Allow", "POST");
      json(response, 405, { error: "Use POST to request a suggestion." });
      return;
    }

    try {
      const {question,mode,meetingId} = await readQuestion(request);
      const result=cloud ? await cloudRead(store => store.askGPT(question,mode)) : await (sales ??= defaultStore()).askGPT(question,mode);
      if(!meetingId)return json(response,200,result);
      // A storage failure must not cause a second paid lookup.
      let id;
      try{
        id=cloud ? await write(store=>store.saveLookup(meetingId,result)) : sales!.saveLookup(meetingId,result);
      }catch{ /* Still display the answer and flag that it is only in this tab. */ }
      json(response,200,{...result,id,temporary:!id});
    } catch (error) {
      if (request.aborted || response.destroyed) return;
      if (error instanceof InputError || error instanceof SalesError) {
        json(response, error.status, { error: error.message });
        return;
      }
      console.error("Meet Bot suggestion failed", error instanceof Error ? error.name : "UnknownError");
      json(response, 500, { error: "Meet Bot couldn’t complete the request. Try again." });
    }
  }));
  attachTranscription(server, connectSpeech, access.authorizeStream);
  return server;
}

export function startMeetBotServer() {
  const publicUrl = workspaceOrigin(process.env.MEET_BOT_PUBLIC_ORIGIN);
  const host = publicUrl ? (process.env.HOST || "0.0.0.0") : address;
  const port = Number(process.env.PORT || 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("PORT must be between 1 and 65535.");
  return createMeetBotServer().listen(port, host, () => {
    console.log(`Meet Bot is available at ${publicUrl?.origin ?? `http://${address}:${port}`}`);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) startMeetBotServer();
