import {filmGrant} from "./film-store.ts";
import {studioRequest} from "./studio.ts";
import {pitchAsset} from "./pitch.ts";
import {masterView} from "./slides.ts";
import {demoHandler} from "./demo-workspace.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isExtensionOrigin, WorkspaceAccount } from "./account.ts";
import { cloud } from "./cloud.ts";
import { InputError, json, readJson } from "./http.ts";

function extensionRoute(path: string) {
  return path.startsWith("/api/auth/") || path === "/api/status" || path === "/api/suggestions" ||
    /^\/api\/sales\/meetings(?:\/[\w.:-]+(?:\/(?:turns|end|live-suggestion|mvp-plan|debrief|studio|deliveries))?)?$/.test(path);
}

export function createWorkspaceAccess(publicUrl: URL | undefined) {
  const account = new WorkspaceAccount();
  const demo=demoHandler();
  const localTest = !cloud && process.env.MEET_BOT_LOCAL_TEST==="1" && publicUrl?.origin==="http://127.0.0.1:4174";
  // Keep the existing route restrictions and one-use transcription tickets.
  // Local test access never creates a reusable credential or a hosted session.
  function localSession(request:IncomingMessage){
    if(request.socket.remoteAddress!=="127.0.0.1" || request.socket.localAddress!=="127.0.0.1")return;
    const origin=request.headers.origin;
    const fromExtension=request.headers["x-meet-bot-local"]==="extension";
    if(fromExtension){
      if(origin && origin!=="chrome-extension://jfclonjplcedophcoggmliplolcnbaml" &&
          !(origin.startsWith("moz-extension://") && isExtensionOrigin(origin)))return;
    }else if(request.headers["sec-fetch-site"]!=="same-origin" || (origin && origin!==publicUrl?.origin))return;
    const client=fromExtension?"extension" as const:"web" as const;
    return {key:"local-"+client,session:{client,username:account.username,
      expires:Date.now()+86400000,controller:new AbortController()}};
  }
  const users = new WeakMap<IncomingMessage,string>();
  const originFor = (request: IncomingMessage) => publicUrl?.origin ?? `http://127.0.0.1:${request.socket.localPort}`;
  const matchesHost = (request: IncomingMessage) => publicUrl
    ? request.headers.host === publicUrl.host
    : request.headers.host === `127.0.0.1:${request.socket.localPort}` && request.socket.remoteAddress === "127.0.0.1";

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const origin = originFor(request);
    if (!matchesHost(request)) {
      json(response, 403, { error: "Use the configured workspace address." });
      return true;
    }

    const path = request.url?.split("?", 1)[0] || "/";
    const source = request.headers.origin;
    const extension = Boolean(source && isExtensionOrigin(source));
    if (publicUrl && path.startsWith("/api/")) {
      // Host-permitted extension fetches may carry an extension Origin or omit it.
      const calendarCallback = path === "/api/calendar/callback" && request.method === "GET";
      const login = path === "/api/auth/login" && request.method === "POST";
      const crossSite = request.headers["sec-fetch-site"] === "cross-site";
      if (!calendarCallback && ((source && source !== origin && !extension) ||
          (!source && crossSite && !login && !request.headers.authorization && !request.headers["x-meet-bot-demo"]))) {
        json(response, 403, { error: "Open the workspace or its extension." });
        return true;
      }
      if (extension) {
        response.setHeader("Access-Control-Allow-Origin", source!);
        response.setHeader("Vary", "Origin");
        if (request.method === "OPTIONS") {
          response.writeHead(204, { "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": localTest?"Authorization, Content-Type, X-Meet-Bot-Local":"Authorization, Content-Type, X-Meet-Bot-Demo" });
          response.end();
          return true;
        }
      }
    }
    // The presentation is shared. Serve only the fixed master projection and
    // allowlisted files. Never grant access to sales records or agency sessions.
    if(request.method==="GET" && path==="/api/sales/presentation"){
      try{json(response,200,masterView());}
      catch(error){
        if(!(error instanceof InputError))throw error;
        json(response,error.status,{error:error.message});
      }
      return true;
    }
    if(path==="/api/studio/film-upload" && request.method==="POST"){
      const session=cloud && await account.session(request);
      if(!session)json(response,401,{error:"Reconnect the agency extension."});
      else if(session.session.client!=="extension")json(response,403,{error:"Use the agency extension on the paired device."});
      else json(response,200,await filmGrant());
      return true;
    }
    const asset=pitchAsset(path);
    if((request.method==="GET" || request.method==="HEAD") && asset && asset!=="master.pptx")return false;
    const visitor=request.headers["x-meet-bot-demo"];
    if(path==="/api/studio/generate" && request.method==="POST"){
      try{
        const demo=!localTest && typeof visitor==="string" && /^[a-f0-9]{64}$/.test(visitor);
        if(localTest ? !localSession(request) : !demo && !await account.session(request))throw new InputError(403,"Reload the presentation and try again.");
        const data=await readJson(request,8500);
        if(!data || typeof data!=="object" || Array.isArray(data))throw new InputError(400,"Invalid brief.");
        json(response,200,await studioRequest(data as Record<string,unknown>,demo,localTest));
      }catch(e){
        if(e instanceof InputError)json(response,e.status,{error:e.message});
        else json(response,503,{error:"Generation did not finish. Your prompt is saved in the editor."});
      }
      return true;
    }
    if(publicUrl && !localTest && path.startsWith("/api/") && typeof visitor==="string"){
      await demo(request,response,visitor);
      return true;
    }
    if(localTest && ["/api/auth/login","/api/auth/logout","/api/auth/restore"].includes(path)){
      json(response,404,{error:"Account actions are disabled in the local test."});
      return true;
    }
    // Restore only a pre-issued, unexpired website session on the exact agency origin.
    if (path === "/api/auth/restore" && request.method==="POST") {
      if(!publicUrl || source!==origin){json(response,403,{error:"Open the workspace directly."});return true;}
      const body=await readJson(request).catch(()=>null) as {token?:unknown}|null;
      if(typeof body?.token!=="string" || !await account.lookup(body.token,"web")){
        json(response,401,{error:"Test access expired."});return true;
      }
      response.setHeader("Set-Cookie",account.cookie(body.token,publicUrl.protocol==="https:"));
      json(response,200,{restored:true});
      return true;
    }
    if (path === "/api/auth/login" && request.method === "POST") {
      try {
        const payload = await readJson(request) as { username?: unknown; password?: unknown; client?: unknown } | null;
        const client = payload?.client === "extension" ? "extension" : "web";
        if ((source && source !== origin && !(extension && client === "extension")) ||
            (payload?.client !== undefined && payload?.client !== "extension")) throw new InputError(403, "Unknown sign-in client.");
        const login = await account.login(payload?.username, payload?.password, client, request.socket.remoteAddress || "");
        if (login.status !== 200) {
          if (login.status === 429) response.setHeader("Retry-After", "300");
          throw new InputError(login.status, login.status === 429 ? "Too many attempts. Try again in five minutes." : "Incorrect username or password.");
        }
        if (client === "web") response.setHeader("Set-Cookie", account.cookie(login.token, publicUrl?.protocol === "https:"));
        json(response, 200, { username: login.username, ...(client === "extension" ? { token: login.token } : {}) });
      } catch (error) {
        json(response, error instanceof InputError ? error.status : 500, { error: error instanceof InputError ? error.message : "Could not sign in." });
      }
      return true;
    }
    if (!path.startsWith("/api/")) return false;
    const signedIn = localTest ? localSession(request) : await account.session(request);
    if (signedIn) users.set(request,signedIn.session.username ?? account.username);
    if (publicUrl && path.startsWith("/api/") && (!signedIn || (extension && signedIn.session.client !== "extension"))) {
      if(localTest)json(response,403,{error:"Use the local workspace or its test extension."});
      else json(response, 401, { hosted: true, error: "Sign in to the workspace." });
      return true;
    }
    if (publicUrl && path.startsWith("/api/") && signedIn?.session.client === "extension" && !extensionRoute(path)) {
      json(response, 403, { error: "Open this action in the workspace." });
      return true;
    }
    if (path.startsWith("/api/auth/")) {
      if (path === "/api/auth/session" && request.method === "GET") {
        json(response, 200, localTest ? {localTest:true,local:true} : { username: users.get(request) ?? null, hosted: Boolean(publicUrl), ...(!publicUrl ? { local: true } : {}) });
      } else if (path === "/api/auth/logout" && request.method === "POST") {
        await account.logout(request);
        if (signedIn?.session.client === "web") response.setHeader("Set-Cookie", account.cookie("", publicUrl?.protocol === "https:"));
        json(response, 200, { signedOut: true });
      } else if (path === "/api/auth/ws-ticket" && request.method === "POST" && signedIn) {
        json(response, 200, { ticket: await account.ticket(signedIn.session,signedIn.key), captionRelay:cloud });
      } else json(response, 404, { error: "Unknown account operation." });
      return true;
    }

    if (!publicUrl && (path === "/api/sales" || path.startsWith("/api/sales/"))) {
      if ((source && source !== origin && !extension) || (!source && request.headers["sec-fetch-site"] === "cross-site")) {
        json(response, 403, { error: "Use the local sales workspace." });
        return true;
      }
    }
    return false;
  }

  async function authorizeStream(request: IncomingMessage) {
    if (!matchesHost(request)) return;
    const source = request.headers.origin || "";
    if (source !== originFor(request) && !isExtensionOrigin(source)) return;
    const [path, query] = (request.url || "").split("?", 2);
    if (path !== "/api/transcription") return;
    if (!publicUrl && !query) return {};
    const session = await account.consume(new URLSearchParams(query).get("ticket") || "");
    if (!session || (session.client === "web" && source !== originFor(request))) return;
    const params=new URLSearchParams(query);
    const meetingId=params.get("live");
    const offset=Number(params.get("offset"));
    const live=session.client==="extension" && session.authorized &&
      meetingId && /^[a-f0-9-]{36}$/.test(meetingId) && Number.isFinite(offset) && offset>=0
      ? {meetingId, offset, authorized:session.authorized,
        speaker:params.get("mic")==="1" ? "Call audio" : "Meet participants"} : undefined;
    const captions=params.get("mode")==="captions";
    if(captions && (!cloud || !live))return;
    const channels:1|2=session.client==="extension" && params.get("mic")==="1" && params.get("channels")==="2"?2:1;
    const language:"hi"|"en"=params.get("language")==="en"?"en":"hi";
    return { channels, language, captions, signal: session.controller.signal, expires: session.expires, live };
  }
  return { originFor, handle, authorizeStream, userFor:(request:IncomingMessage)=>users.get(request) ?? account.username };
}
