import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import type {Meeting} from "./sales-analysis.ts";

// Match extension/workspace.js. Read only this meeting's jobs, including ones
// built before the recap existed. Never expose desktop metadata in shared links.
export function localChats(m:Meeting,root=join(homedir(),".local/share/meet-bot-codex/jobs")){
  const owner=JSON.stringify(["http://127.0.0.1:4174","alphacode"]);
  for(const job of m.deliveries??[]){
    if(job.phase!=="ready" || !job.path)continue;
    const key=job.revisionOf?"revision:"+job.revisionOf:job.actionId;
    const id=createHash("sha256").update(JSON.stringify([owner,m.id,key])).digest("hex");
    try{
      const status=JSON.parse(readFileSync(join(root,id,"status.json"),"utf8"));
      if(status.path===job.path && status.phase==="ready" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(status.thread))
        Object.assign(job,{thread:status.thread});
    }catch{/* Missing local metadata should never block a recap. */}
  }
}
