import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { changeState, cloud, readState } from "./cloud.ts";
import type { IncomingMessage } from "node:http";

export function workspaceOrigin(value: string | undefined) {
  if (!value) return;
  const url = new URL(value);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw Error("MEET_BOT_PUBLIC_ORIGIN must be an HTTPS origin or a loopback HTTP origin.");
  }
  return url;
}

export function isExtensionOrigin(origin: string) {
  return /^chrome-extension:\/\/[a-p]{32}$/.test(origin) ||
    /^moz-extension:\/\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(origin);
}

const digest = (value: string) => createHash("sha256").update(value).digest();
const hashToken = (value: string) => digest(value).toString("hex");
const opaqueToken = () => randomBytes(32).toString("base64url");
const validToken = /^[A-Za-z0-9_-]{43}$/;
const week = 7 * 86400;
type Client = "web" | "extension";
type Session = { authorized?:()=>Promise<boolean>; username?: string; client: Client; expires: number; controller: AbortController };

interface AuthRecords {
  sessions: Record<string,{username?:string; client:Client; expires:number}>;
  tickets: Record<string,{owner:string; expires:number}>;
}
function updateAuth<T>(edit:(state:AuthRecords)=>T) {
  return changeState<AuthRecords,T>("auth.json",()=>({sessions:{},tickets:{}}),state=>{
    for (const [id,row] of Object.entries(state.sessions)) if (row.expires <= Date.now()) delete state.sessions[id];
    for (const [id,row] of Object.entries(state.tickets)) if (row.expires <= Date.now()) delete state.tickets[id];
    return edit(state);
  });
}
export class WorkspaceAccount {
  readonly username: string;
  private logins = new Map<string,Buffer>();
  private sessions = new Map<string, Session>();
  private tickets = new Map<string, { session: Session; expires: number }>();
  private attempts = new Map<string, { failures: number; until: number }>();

  constructor(username = process.env.MEET_BOT_USERNAME || "alphacode", password = process.env.MEET_BOT_PASSWORD || opaqueToken()) {
    this.username = username;
    this.logins.set(username,digest(JSON.stringify([username,password])));
    const members=JSON.parse(process.env.MEET_BOT_MEMBERS || "{}");
    if(!members || Array.isArray(members) || typeof members!=="object") throw Error("Invalid agency member settings.");
    for(const [name,secret] of Object.entries(members)){
      if(!name.trim() || name===username || typeof secret!=="string" || secret.length<12) throw Error("Invalid agency member settings.");
      this.logins.set(name,digest(JSON.stringify([name,secret])));
    }
  }

  async login(username: unknown, password: unknown, client: Client, peer: string) {
    this.clean();
    const attempt = this.attempts.get(peer);
    if (attempt && attempt.failures >= 12) return { status: 429 } as const;
    if (typeof username !== "string" || typeof password !== "string" ||
      !timingSafeEqual(this.logins.get(username) ?? this.logins.get(this.username)!, digest(JSON.stringify([username, password])))) {
      if (attempt) attempt.failures++;
      else if (this.attempts.size < 8192) this.attempts.set(peer, { failures: 1, until: Date.now() + 300_000 });
      return { status: 401 } as const;
    }
    if (this.sessions.size >= 2048) return { status: 429 } as const;
    this.attempts.delete(peer);
    const token = opaqueToken();
    const record = { username, client, expires:Date.now()+week*1000 };
    if (cloud) await updateAuth(state => {
      if (Object.keys(state.sessions).length >= 2048) throw Error("Too many sessions.");
      state.sessions[hashToken(token)] = record;
    });
    else this.sessions.set(hashToken(token), { ...record, controller: new AbortController() });
    return { status: 200, token, username } as const;
  }

  cookie(token: string, secure: boolean) {
    return `meet_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? week : 0}${secure ? "; Secure" : ""}`;
  }

  async session(request: IncomingMessage) {
    const bearer = request.headers.authorization;
    const client = bearer ? "extension" : "web";
    const raw = bearer ? /^Bearer ([A-Za-z0-9_-]{43})$/.exec(bearer)?.[1]
      : /(?:^|;\s*)meet_session=([^;]+)/.exec(request.headers.cookie || "")?.[1];
    if (!raw || !validToken.test(raw)) return;
    return this.lookup(raw,client);
  }

  async lookup(raw:string,client:Client) {
    if(!validToken.test(raw))return;
    const key = hashToken(raw);
    const saved = cloud ? (await readState<AuthRecords>("auth.json"))?.data.sessions[key] : undefined;
    const session = saved ? {...saved, controller:new AbortController()} : this.sessions.get(key);
    if (!session || !this.logins.has(session.username ?? this.username) || session.client !== client) return;
    if (Date.now() >= session.expires) { this.remove(key, session); return; }
    return { key, session };
  }

  async logout(request: IncomingMessage) {
    const result = await this.session(request);
    if (!result) return;
    if (cloud) await updateAuth(state => { delete state.sessions[result.key]; });
    this.remove(result.key, result.session);
  }

  async ticket(session: Session, owner:string) {
    this.clean();
    const token = opaqueToken();
    if (cloud) {
      await updateAuth(state=>{
        if (!state.sessions[owner] || Object.keys(state.tickets).length >= 4096) throw Error("Session unavailable.");
        state.tickets[hashToken(token)] = {owner,expires:Date.now()+30000};
      });
      return token;
    }
    if (this.tickets.size >= 4096) this.tickets.delete(this.tickets.keys().next().value!);
    this.tickets.set(hashToken(token), { session, expires: Date.now() + 30_000 });
    return token;
  }

  async consume(token: string) {
    if (!validToken.test(token)) return;
    const key = hashToken(token);
    if (cloud) return updateAuth(state=>{
      const ticket = state.tickets[key];
      if (!ticket) return;
      delete state.tickets[key];
      const saved = state.sessions[ticket.owner];
      if (saved && this.logins.has(saved.username ?? this.username)) return {...saved,controller:new AbortController(),authorized:async()=>{
        const owner=(await readState<AuthRecords>("auth.json"))?.data.sessions[ticket.owner];
        return owner?.client==="extension" && owner.expires>Date.now();
      }};
    });
    const entry = this.tickets.get(key);
    this.tickets.delete(key);
    if (!entry || Date.now() >= Math.min(entry.expires, entry.session.expires) || entry.session.controller.signal.aborted) return;
    return entry.session;
  }

  private remove(key: string, session: Session) {
    session.controller.abort();
    this.sessions.delete(key);
  }

  private clean() {
    const now = Date.now();
    for (const [key, session] of this.sessions) if (session.expires <= now) this.remove(key, session);
    for (const [key, ticket] of this.tickets) if (ticket.expires <= now || ticket.session.controller.signal.aborted) this.tickets.delete(key);
    for (const [key, attempt] of this.attempts) if (attempt.until <= now) this.attempts.delete(key);
  }
}
