import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { test } from "node:test";
import { WebSocket } from "ws";
import { workspaceOrigin } from "../src/account.ts";
import { createMeetBotServer } from "../src/server.ts";
import { Sales } from "../src/sales.ts";
process.env.MEET_BOT_PASSWORD = "fixture-only-pass-937";

test("only HTTPS or loopback workspace origins are accepted", () => {
  for (const address of ["http://demo.example", "https://a:b@demo.example", "https://demo.example/page"]) {
    assert.throws(() => workspaceOrigin(address));
  }
  assert.equal(workspaceOrigin("https://demo.example")?.origin, "https://demo.example");
});

test("website and both extension origins share the account with separate revocable credentials", async t => {
  const host = "workspace.example";
  const origin = "https://" + host;
  const chrome = "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const firefox = "moz-extension://39c4dd5b-42a2-4918-a24a-de68c17fc812";
  const store = new Sales(":memory:", undefined, () => false);
  let providerCalls = 0;
  const server = createMeetBotServer(() => { providerCalls++; return undefined; }, store, origin);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const addr = server.address();
  assert(addr && typeof addr === "object");
  const internal = "http://127.0.0.1:" + addr.port;

  function api(path: string, method = "GET", payload?: object, headers: Record<string, string> = {}) {
    return new Promise<{ status: number; cookie?: string; body: Record<string, any> }>((resolve, reject) => {
      const req = request(internal + path, { method, headers: { Host: host, "Content-Type": "application/json", ...headers } }, res => {
        let text = "";
        res.setEncoding("utf8");
        res.on("error", reject);
        res.on("data", chunk => { text += chunk; });
        res.on("end", () => resolve({ status: res.statusCode!, body: JSON.parse(text), cookie: res.headers["set-cookie"]?.[0] }));
      });
      req.on("error", reject);
      req.end(payload && JSON.stringify(payload));
    });
  }

  for (const path of ["/api/auth/session", "/api/status", "/api/calendar", "/api/sales", "/api/sales/meetings/f/report.pdf", "/api/connection/openai"]) {
    assert.equal((await api(path)).status, 401, path);
  }
  assert.equal((await api("/api/auth/ws-ticket", "POST")).status, 401);
  assert.equal((await api("/api/sales", "GET", undefined, { Host: "127.0.0.1:" + addr.port })).status, 403);
  assert.equal((await api("/api/auth/login", "POST", { username: "alphacode", password: "incorrect" })).status, 401);
  const credentials = { username: "alphacode", password: "fixture-only-pass-937" };
  const login = await api("/api/auth/login", "POST", credentials, { Origin: origin });
  assert.deepEqual(login.body, { username: credentials.username });
  assert.match(login.cookie!, /HttpOnly.*SameSite=Lax.*Secure/);
  const cookie = { Cookie: login.cookie!.split(";")[0] };
  assert.equal((await api("/api/auth/session", "GET", undefined, cookie)).body.hosted, true);
  assert.equal((await api("/api/status", "GET", undefined, cookie)).body.extensionFolder, undefined);
  const restore=(token:string,source=origin)=>api("/api/auth/restore","POST",{token},{Origin:source});
  const webToken=cookie.Cookie.split("=")[1];
  assert.equal((await restore(webToken)).cookie,login.cookie);
  assert.equal((await restore(webToken,chrome)).status,403);
  assert.equal((await restore("invalid")).status,401);
  const connection = (await api("/api/connection/openai", "GET", undefined, cookie)).body;
  assert.equal(connection.limitUsd,10);
  assert.equal(connection.model,"gpt-5.4-mini");
  assert.equal("key" in connection,false);
  assert.equal((await api("/api/connection/openai", "POST", {key:"irrelevant"}, cookie)).status, 403);
  assert.equal((await api("/api/sales/meetings", "POST", { title: "unwanted" }, { ...cookie, Origin: "https://other.example" })).status, 403);
  assert.equal((await api("/api/auth/ws-ticket", "POST", {}, { ...cookie, Origin: firefox })).status, 401);

  async function socketResult(path: string, source: string) {
    const socket = new WebSocket(internal.replace("http:", "ws:") + path, { origin: source, headers: { Host: host } });
    return new Promise<number>((resolve, reject) => {
      socket.once("error", reject);
      socket.once("unexpected-response", (req, res) => { res.resume(); req.destroy(); resolve(res.statusCode!); });
      socket.once("message", data => { assert.equal(JSON.parse(data.toString()).type, "error"); });
      // The fake provider fails immediately. Finish the close handshake before testing
      // the next browser, since this server accepts only one active audio stream.
      socket.once("open", () => socket.once("close", code => {
        assert.equal(code,1011);
        resolve(101);
      }));
    });
  }
  assert.equal(await socketResult("/api/transcription", origin), 403);
  for (const [index, source] of [chrome, firefox].entries()) {
    const ext = await api("/api/auth/login", "POST", { ...credentials, client: "extension" }, { Origin: source });
    assert.equal(ext.cookie, undefined);
    assert.equal((await restore(ext.body.token)).status,401);
    assert.match(ext.body.token, /^[\w-]{43}$/);
    const auth = { Authorization: "Bearer " + ext.body.token, Origin: source };
    const route = "/api/sales/meetings";
    const id = "check-" + index;
    assert.equal((await api(route, "POST", { id, title: "Agency call " + index }, auth)).status, 200);
    const turn = { id: "turn-1", text: "We need to review resumes.", speaker: "Client" };
    assert.equal((await api(route + "/" + id + "/turns", "POST", turn, auth)).status, 200);
    assert.equal((await api(route + "/" + id + "/turns", "POST", turn, auth)).status, 200);
    assert.equal((await api(route + "/" + id, "GET", undefined, cookie)).body.turns.length, 1);
    assert.equal((await api("/api/sales/knowledge", "POST", {}, auth)).status, 403);
    const ticket = (await api("/api/auth/ws-ticket", "POST", {}, auth)).body.ticket;
    const ws = "/api/transcription?ticket=" + ticket;
    assert.equal(await socketResult(ws, source), 101);
    assert.equal(await socketResult(ws, source), 403);
    const beforeLogout = (await api("/api/auth/ws-ticket", "POST", {}, auth)).body.ticket;
    assert.equal((await api("/api/auth/logout", "POST", {}, auth)).status, 200);
    assert.equal((await api("/api/auth/session", "GET", undefined, auth)).status, 401);
    assert.equal(await socketResult("/api/transcription?ticket=" + beforeLogout, source), 403);
  }
  assert.equal(providerCalls, 2);
  assert.equal((await api("/api/sales", "GET", undefined, cookie)).body.meetings.length, 2);
  assert.equal((await api("/api/auth/logout", "POST", {}, cookie)).status, 200);
  assert.equal((await api("/api/sales", "GET", undefined, cookie)).status, 401);
  assert.equal((await restore(webToken)).status,401);
});

test("only the local pitch origin supports direct browser and limited extension access",async t=>{
  const previous=process.env.MEET_BOT_LOCAL_TEST;
  process.env.MEET_BOT_LOCAL_TEST="1";
  t.after(()=>{
    if(previous===undefined)delete process.env.MEET_BOT_LOCAL_TEST;
    else process.env.MEET_BOT_LOCAL_TEST=previous;
  });
  for(const origin of ["http://127.0.0.1:4174","https://workspace.example"]){
    const store=Sales.fromSnapshot();
    const server=createMeetBotServer(undefined,store,origin).listen(0,"127.0.0.1");
    await once(server,"listening");
    t.after(()=>{server.close();store.close();});
    const address=server.address();
    assert.ok(address && typeof address==="object");
    const get=(path:string,headers:Record<string,string>)=>new Promise<number>((resolve,reject)=>{
      request({host:"127.0.0.1",port:address.port,path,headers:{Host:new URL(origin).host,...headers}},res=>{
        res.resume();
        resolve(res.statusCode!);
      }).on("error",reject).end();
    });
    const web={"Sec-Fetch-Site":"same-origin"};
    const extension={"X-Meet-Bot-Local":"extension",Origin:"chrome-extension://jfclonjplcedophcoggmliplolcnbaml"};
    const local=origin.startsWith("http:");
    assert.equal(await get("/api/auth/session",web),local?200:401);
    assert.equal(await get("/api/status",extension),local?200:401);
    assert.equal(await get("/api/sales",extension),local?403:401);
    assert.equal(await get("/api/sales",{"Sec-Fetch-Site":"cross-site",Origin:"https://unrelated.example"}),403);
    assert.equal(await get("/api/sales",{}),local?403:401);
    assert.equal(await get("/api/status",{...extension,Origin:"chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}),local?403:401);
  }
});
