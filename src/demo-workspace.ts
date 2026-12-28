import {createHash} from "node:crypto";
import type {IncomingMessage,ServerResponse} from "node:http";
import {cloud,changeState,readState} from "./cloud.ts";
import {InputError,json,readJson} from "./http.ts";
import {makeDebrief} from "./debrief.ts";
import {demoQuota} from "./studio.ts";
import {requestLiveSuggestion,Sales,SalesError,type Snapshot} from "./sales.ts";
import {projected,type slideView} from "./slides.ts";

// Explicitly separate visitor archives from agency reads, writes and privileged provider routes.
// The random browser capability is never a URL, an agency session or a storage path.
type Archive={rows?:Snapshot};
const demoCall="workshop-demo";
function starter(store:Sales){
  const call="/api/sales/meetings";
  store.dispatch("POST",call,{id:demoCall,title:"Workshop booking · Demo"});
  store.dispatch("POST",call+"/"+demoCall+"/end");
  const project=store.dispatch("POST","/api/sales/portfolio",{name:"Workshop booking",company:"Folio Museum",
    summary:"A sample booking flow for members of a print studio. Each workshop has eight seats.",
    stage:"auto",cover:"ridge",repos:[],deployments:[]}) as {id:string};
  store.dispatch("POST",call+"/"+demoCall+"/project",{projectId:project.id,previous:null});
}
export function demoHandler(){
  const local=new Map<string,Archive>();
  return async (req:IncomingMessage,res:ServerResponse,key:string)=>{
    const path=req.url?.split("?")[0]??"",method=req.method||"";
    if(!/^[a-f0-9]{64}$/.test(key))return json(res,400,{error:"Invalid demo workspace."});
    if(path==="/api/calendar" && method==="GET")return json(res,200,{connected:false,events:[]});
    if(path==="/api/status" && method==="GET")return json(res,200,{transcriptionConfigured:false});
    if(!/^\/api\/sales(?:\/|$)/.test(path)||!["GET","POST","DELETE"].includes(method) ||
       /\/(deliveries|coach|compose|approve|vault)(\/|$)/.test(path))
      return json(res,403,{error:"This feature needs the agency workspace."});
    const name="demo/"+createHash("sha256").update(key).digest("hex")+".json";
    const ppt=method==="POST" && /^\/api\/sales\/meetings\/[\w.:-]+\/slides\.pptx$/.test(path);
    try{
      const body=method==="POST"?await readJson(req,40000):{};
      if(!body || typeof body!=="object" || Array.isArray(body))throw new InputError(400,"Invalid demo request.");
      const data=body as Record<string,unknown>;
      const gpt=method==="POST" && /^\/api\/sales\/meetings\/([\w.:-]+)\/(live-suggestion|debrief|mvp-plan)$/.exec(path);
      if(gpt){
        const [,id,task]=gpt;
        await demoQuota(task==="live-suggestion"?1:3);
        const mutate=<T>(fn:(store:Sales)=>T)=>changeState(name,():Archive=>({}),archive=>{
          const store=Sales.fromSnapshot(archive.rows,true);
          try{
            const result=fn(store);
            const rows=store.snapshot();
            if(Buffer.byteLength(JSON.stringify(rows))>512000)throw new InputError(413,"Remove an old meeting and try again.");
            archive.rows=rows;
            return result;
          }finally{store.close();}
        });
        if(task==="live-suggestion")return json(res,200,await requestLiveSuggestion(mutate,id,data.turnId));
        if(task==="mvp-plan"){
          const store=Sales.fromSnapshot((await readState<Archive>(name))?.data.rows,true);
          try{return json(res,200,await store.planDemo(id,data));}
          finally{store.close();}
        }
        const run=await mutate(store=>store.claimDebrief(id,data.approved,data.bySpeaker));
        if(run){
          try{
            const points=await makeDebrief(run.meeting);
            await mutate(store=>store.finishDebrief(id,run.claim,{state:"ready",points}));
          }catch{
            await mutate(store=>store.finishDebrief(id,run.claim,{state:"failed"}));
            throw new InputError(503,"Notes unavailable. The transcript is saved.");
          }
        }
        return json(res,200,{accepted:true});
      }
      const edit=(archive:Archive)=>{
        const store=Sales.fromSnapshot(archive.rows,true);
        try{
          if(!archive.rows)starter(store);
          if(ppt){
            const view=store.dispatch("GET",path.slice(0,-5)) as ReturnType<typeof slideView>;
            if(view.slides.some(s=>s.master))throw new InputError(403,"The original PowerPoint is available in the agency workspace.");
            return projected(view,data.version);
          }
          const result=store.dispatch(method,path,data,"demo");
          if(method!=="GET"){
            const rows=store.snapshot();
            if(Buffer.byteLength(JSON.stringify(rows))>512000)throw new InputError(413,"This demo is full. Remove an old meeting.");
            archive.rows=rows;
          }
          return result;
        }finally{store.close();}
      };
      let result:object;
      if(cloud){
        result=method==="GET" || ppt ? edit((await readState<Archive>(name))?.data??{}) : await changeState(name,():Archive=>({}),edit);
      }else{
        const archive=local.get(name)??{};
        result=edit(archive);
        if(archive.rows)local.set(name,archive);
      }
      if(ppt){
        const {powerpoint}=await import("./powerpoint.ts");
        const file=await powerpoint(result as ReturnType<typeof projected>);
        res.writeHead(200,{"Content-Type":"application/vnd.openxmlformats-officedocument.presentationml.presentation","Cache-Control":"private, no-store"});
        res.end(file);return;
      }
      return json(res,200,result);
    }catch(e){
      if(e instanceof InputError || e instanceof SalesError)return json(res,e.status,{error:e.message});
      return json(res,503,{error:"Could not open this demo workspace. Try again."});
    }
  };
}
