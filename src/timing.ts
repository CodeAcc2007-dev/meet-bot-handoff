import {AsyncLocalStorage} from "node:async_hooks";
import type {ServerResponse} from "node:http";

// Request-local timings only. Never record IDs, conversation text, or provider payloads.
const current = new AsyncLocalStorage<ServerResponse>();
export function timeRequest<T>(response:ServerResponse, run:()=>T) {
  return current.run(response,run);
}
export async function timed<T>(name:string, work:()=>Promise<T>):Promise<T> {
  const response = current.getStore();
  if (!response) return work();
  const start = performance.now();
  try { return await work(); }
  finally {
    if (!response.headersSent && !response.destroyed)
      response.appendHeader("Server-Timing",name+";dur="+Math.round(performance.now()-start));
  }
}
