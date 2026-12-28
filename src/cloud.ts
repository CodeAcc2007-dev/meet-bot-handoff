import { timed } from "./timing.ts";
import { get, put, BlobPreconditionFailedError } from "@vercel/blob";

export const cloud = process.env.MEET_BOT_CLOUD === "1";

// A single agency has a small archive. Read the origin on each request so different
// function instances never treat a cached record as the last committed version.
export async function readState<T>(name: string) {
  // Compressed JSON may have a weak ETag, which cannot authorize an ifMatch write.
  return timed(metric(name)+"-read", async () => {
    const result = await get(name, {access:"private", useCache:false, headers:{"Accept-Encoding":"identity"}});
    if (!result) return;
    if (!result.stream) throw Error("Missing workspace data.");
    return {data: await new Response(result.stream).json() as T, etag:result.blob.etag};
  });
}

function metric(name:string) {
  return name==="agency.json" ? "meeting" : name==="budget.json" ? "budget" : "session";
}

export class WorkspaceConflictError extends Error {}

export async function changeState<T, R>(name: string, initial: () => T, change: (value:T) => R | Promise<R>) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await readState<T>(name);
    const value = current?.data ?? initial();
    const result = await change(value);
    try {
      await timed(metric(name)+"-write",()=>put(name, JSON.stringify(value), {
        access:"private", addRandomSuffix:false, contentType:"application/json",
        ...(current ? {ifMatch:current.etag} : {allowOverwrite:false})
      }));
      return result;
    } catch (error) {
      if (!(error instanceof BlobPreconditionFailedError) &&
          !(current === undefined && error instanceof Error && /already exists/i.test(error.message))) throw error;
    }
  }
  throw new WorkspaceConflictError("The workspace changed during this update. Try again.");
}
