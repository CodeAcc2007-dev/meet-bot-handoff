import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { changeState, readState, cloud } from "./cloud.ts";
import { directory } from "./connection.ts";

export const model = "gpt-5.4-mini";
export const maxOutputTokens = 640;
// The hosted ledger is unavailable while Blob is suspended. Limit the
// separate SQLite test workspace to one dollar in total, across restarts.
const limit = !cloud && process.env.MEET_BOT_LOCAL_TEST==="1" ? 1_000_000 : 10_000_000; // USD in millionths, shared by coaching and demo builds.
// Standard text pricing in USD per million tokens. Count all input at the uncached rate.
const inputRate = 0.75;
const outputRate = 4.50;

type Usage = {input_tokens:number; output_tokens:number};

// Round up once per request so both ledgers keep integer millionths of a dollar.
function charge(input:number, output:number, animation=false) {
  if(animation)return Math.ceil(input*2.5+output*15);
  return Math.ceil(input * inputRate + output * outputRate);
}
function reportedCharge(usage?:Usage,animation=false) {
  if (!usage || !Number.isSafeInteger(usage.input_tokens) || usage.input_tokens <= 0 ||
      !Number.isSafeInteger(usage.output_tokens) || usage.output_tokens < 0) return;
  return charge(usage.input_tokens, usage.output_tokens,animation);
}

function withLedger<T>(run: (db: DatabaseSync) => T): T {
  const dir = directory();
  mkdirSync(dir, {recursive:true, mode:0o700});
  const db = new DatabaseSync(join(dir,"openai-budget.sqlite"));
  try {
    db.exec("PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS charges(id INTEGER PRIMARY KEY, amount INTEGER NOT NULL CHECK(amount >= 0))");
    return run(db);
  } finally { db.close(); }
}

export function budgetStatus() {
  return withLedger(db => {
    const row = db.prepare("SELECT COALESCE(SUM(amount),0) AS used FROM charges").get()!;
    return { model, limitUsd:limit / 1e6, accountedUsd:Number(row.used) / 1e6 };
  });
}

const maxBody = 32_000;
function reservation(bytes: number, outputLimit=maxOutputTokens,animation=false) {
  if (bytes > maxBody) throw Error("Shorten the reviewed text before sending it to OpenAI.");
  if(!Number.isSafeInteger(outputLimit) || outputLimit<1)throw Error("Invalid output allowance.");
  // Reserve the actual per-operation output cap plus request framing.
  return charge(bytes + 4096, outputLimit,animation);
}

// One web tool call plus a conservative allowance for its search context.
const webFee=10_000;
const searchHold=webFee+charge(128_000,0);
export function reserveRequest(body: string, outputLimit=maxOutputTokens,web=false) {
  const amount = reservation(Buffer.byteLength(body),outputLimit)+(web?searchHold:0);
  if (process.env.MEET_BOT_HOSTED_BILLING === "1") throw Error("Use the hosted workspace for OpenAI requests.");
  // One atomic insert also covers simultaneous requests in different server processes.
  const id = withLedger(db => {
    const row = db.prepare(`INSERT INTO charges(amount)
      SELECT ? WHERE (SELECT COALESCE(SUM(amount),0) FROM charges) + ? <= ?
      RETURNING id`).get(amount, amount, limit);
    if (!row) throw Error(`The remaining $${limit/1e6} test budget cannot cover this request. No request was sent.`);
    return row.id;
  });
  return (usage?: Usage) => {
    const actual = reportedCharge(usage);
    if (actual === undefined) return;
    withLedger(db => db.prepare("UPDATE charges SET amount=? WHERE id=?").run(actual+(web?webFee:0),id));
  };
}

type Ledger = { used:number; pending:Record<string,number> };
function initialLedger(): Ledger {
  const used = Number(process.env.MEET_BOT_SPENT_MICROS);
  if (!Number.isSafeInteger(used) || used < 0) throw Error("Missing opening balance.");
  return {used,pending:{}};
}
export async function cloudBudgetStatus() {
  const ledger = (await readState<Ledger>("budget.json"))?.data ?? initialLedger();
  return { model, limitUsd:limit/1e6, accountedUsd:ledger.used/1e6 };
}
export async function reserveCloud(body:string, outputLimit=maxOutputTokens,animation=false,web=false) {
  const settle=await hold(reservation(Buffer.byteLength(body),outputLimit,animation)+(web?searchHold:0),animation,web);
  return (usage?:Usage)=>settle(usage??undefined);
}

async function hold(amount:number,animation=false,web=false) {
  const id = crypto.randomUUID();
  await changeState("budget.json",initialLedger,ledger=>{
    if (!Number.isSafeInteger(ledger.used) || ledger.used < 0 || ledger.used + amount > limit)
      throw Error("The remaining $10 test budget cannot cover this request. No request was sent.");
    ledger.pending[id] = amount;
    ledger.used += amount;
  });
  return async (usage?: Usage | null) => {
    const actual = usage === null ? 0 : reportedCharge(usage,animation);
    if (actual === undefined) return;
    await changeState("budget.json",initialLedger,ledger=>{
      if (ledger.pending[id] !== amount) return;
      ledger.used += actual - amount + (web?webFee:0);
      delete ledger.pending[id];
    });
  };
}

// Reserve while the speaker is talking. No interim text enters the ledger or GPT.
// Only a validated provider usage report can reduce a spent reservation.
export type LiveHold = ReturnType<typeof singleUseHold>;
export function singleUseHold(settle:(usage?:Usage|null)=>Promise<void>) {
  let state:"unused"|"sent"|"closed"="unused";
  let usage:Usage|undefined;
  return {
    take(body:string) {
      if (state!=="unused") throw Error("Live reservation already used.");
      reservation(Buffer.byteLength(body));
      state="sent";
      return (reported?:Usage)=>{ usage=reported??undefined; };
    },
    async close() {
      if (state==="closed") return;
      const charge=state==="unused" ? null : usage;
      state="closed";
      await settle(charge);
    }
  };
}
export async function reserveLive() {
  return singleUseHold(await hold(reservation(maxBody)));
}
