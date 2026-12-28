import { readState, changeState } from "./cloud.ts";
import { requestLiveSuggestion, Sales, SalesError, type Snapshot, type Project } from "./sales.ts";
import { generateCoach, buildPreview } from "./sales-openai.ts";

type Archive = { rows?:Snapshot };
const name = "agency.json";
export async function cloudRead<T>(read:(store:Sales)=>T) {
  const store = Sales.fromSnapshot((await readState<Archive>(name))?.data.rows);
  try { return await read(store); }
  finally { store.close(); }
}

// Mutations may be retried on a version conflict. Never call a provider inside one.
export function write<T>(edit:(store:Sales)=>T) {
  return changeState(name,():Archive=>({}),state=>{
    const store = Sales.fromSnapshot(state.rows);
    try {
      const result = edit(store);
      state.rows = store.snapshot();
      return result;
    } finally { store.close(); }
  });
}
export async function cloudDispatch(method:string,path:string,body:Record<string,unknown>,user:string,coachId?:string) {
  if (method === "GET" || path==="/api/sales/knowledge/match") return cloudRead(store=>store.dispatch(method,path,body,user));
  const live=method==="POST" && /^\/api\/sales\/meetings\/([\w.:-]+)\/live-suggestion$/.exec(path);
  if(live)return requestLiveSuggestion(write,live[1],body.turnId);
  if (coachId) {
    const claim = await write(store=>store.claimCoach(coachId,body));
    if ("advice" in claim) return claim.advice!;
    let text:string;
    try { text = await generateCoach(claim.brief,claim.sourceText); }
    catch (error) {
      await write(store=>store.failCoach(claim));
      throw new SalesError(502,error instanceof Error ? error.message : "Coaching failed.");
    }
    return write(store=>store.finishCoach(claim,text));
  }
  const {result,build} = await write(store=>{
    const result = store.dispatch(method,path,body,user);
    if ("status" in result && result.status === "queued" && "actionId" in result) {
      const build = store.saveProject({...result as Project,status:"building"});
      return {result,build};
    }
    return {result};
  });
  if (!build) return result;
  try {
    build.preview = await buildPreview(build.brief);
    build.status = "ready";
  } catch (error) {
    build.status = "failed";
    build.error = error instanceof Error ? error.message : "Build failed. Review and retry.";
  }
  return write(store=>store.saveProject(build));
}
