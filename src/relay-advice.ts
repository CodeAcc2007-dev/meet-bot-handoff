import {prepareResponse} from "./response-socket.ts";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { WorkspaceConflictError } from "./cloud.ts";
import { cloudRead, write } from "./cloud-sales.ts";
import { reserveLive } from "./openai-budget.ts";
import { generateLiveSuggestion } from "./sales-openai.ts";
import { suggestionError, liveOutcome, type LiveOutcome as Result } from "./live-suggestions.ts";
import { SalesError } from "./sales.ts";
import type { Turn } from "./sales-analysis.ts";

type Event = {type:"cue"; turnId:string} & (Result | {saveError:string});
export type LiveSession = {meetingId:string; offset:number; speaker:string; authorized:()=>Promise<boolean>};

// A quick first utterance can beat meeting creation. A fast reply can also
// beat the outbox. Retry missing records and conditional write conflicts only.
async function afterSync<T>(operation:()=>Promise<T>, retries=5) {
  for (let i=0;;i++) {
    try {return await operation();}
    catch(error) {
      const missing=error instanceof SalesError && error.status===404;
      const conflict=error instanceof WorkspaceConflictError && i<3;
      if ((!missing && !conflict) || i>=retries) throw error;
      await delay(Math.min(150*(i+1),1500));
    }
  }
}

const services = {
  connect:prepareResponse,
  reserve:reserveLive,
  generate:generateLiveSuggestion,
  context:(id:string,recent:Turn[])=>afterSync(()=>cloudRead(store=>store.relayContext(id,recent))),
  save:(id:string,turn:Turn,result:Result)=>write(store=>store.finishLive(id,turn.id,result,turn.text))
};

// During interruptions several replies can finish together. Serialize writes to
// each shared file within this call. Other instances still use conditional writes.
function writer() {
  let tail=Promise.resolve();
  return <T>(operation:()=>Promise<T>)=>{
    const result=tail.then(operation);
    tail=result.then(()=>{},()=>{});
    return result;
  };
}

export function relayAdvice(session:LiveSession, send:(event:Event)=>void, deps=services) {
  const recent:Turn[]=[];
  const pending=new Set<Promise<unknown>>();
  const budget=writer(), archive=writer();
  function prepare() {
    const channel=deps.connect();
    return {channel,ticket:budget(()=>deps.reserve()).then(hold=>({hold}),error=>({error}))};
  }
  let next:ReturnType<typeof prepare>|undefined;
  let closed=false;

  async function deliver(turns:Turn[], reservation:ReturnType<typeof prepare>) {
    const turn=turns.at(-1)!;
    const {meetingId}=session;
    const notify=(fields:Result|{saveError:string})=>send({type:"cue",turnId:turn.id,...fields});
    let result:Result;
    try {
      const [context, authorized]=await Promise.all([deps.context(meetingId,turns), session.authorized()]);
      if (!authorized) throw Error("Session expired");
      if ("check" in context) {
        notify({suggestion:context.check});
        return;
      }
      result=await liveOutcome(turn.id,context.input,context.sources,async()=>{
        const ticket=await reservation.ticket;
        if ("error" in ticket) throw ticket.error;
        return deps.generate(context.input,ticket.hold,reservation.channel);
      });
    } catch(error) {
      result={warning:suggestionError(error)};
    }
    notify(result);
    // Six quick captions can get well ahead of the ordered HTTP outbox.
    // Release the writer between attempts so other ready turns can still save.
    track(afterSync(()=>archive(()=>deps.save(meetingId,turn,result)),18).catch(()=>{
      notify({saveError:"GPT reply could not be saved. Check the meeting record."});
    }));
  }

  function track(task:Promise<unknown>) {
    pending.add(task);
    void task.catch(()=>console.error("Live suggestion cleanup failed. Check the budget reservation."))
      .finally(()=>pending.delete(task));
  }
  async function release(reservation:ReturnType<typeof prepare>) {
    reservation.channel?.close();
    const ticket=await reservation.ticket;
    if ("hold" in ticket) await budget(()=>ticket.hold.close());
  }

  return {
    // No text is accepted here. A hold represents capacity, not a paid call.
    speaking() { if(!closed) next??=prepare(); },
    final(text:string,start:number,caption?:Pick<Turn,"id"|"speaker"|"side"|"overlap">) {
      if(closed) return;
      const turn:Turn={id:caption?.id??"relay:"+randomUUID(),speaker:caption?.speaker??session.speaker,
        side:caption?.side,overlap:caption?.overlap,text,start:session.offset+start};
      recent.push(turn);
      if(recent.length>6) recent.shift();
      const reservation=next??prepare();
      next=undefined;
      track(deliver([...recent],reservation).finally(()=>release(reservation)));
      return turn.id;
    },
    async finish() {
      closed=true;
      if(next) { track(release(next)); next=undefined; }
      while (pending.size) await Promise.allSettled(pending);
    }
  };
}
