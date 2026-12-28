// Explicitly opt-in. Uses only fictional conversations and the existing shared ledger.
import {calls,turns} from "../test/planner-scenarios.ts";
import {planMvp} from "../src/mvp-planner.ts";
import {caseKnowledge} from "../src/case-studies.ts";
import {cloudBudgetStatus} from "../src/openai-budget.ts";
import {cloud} from "../src/cloud.ts";
import {analyze} from "../src/sales-analysis.ts";
if(!cloud || !process.argv.includes("--live"))throw Error("Use --live with the hosted budget and server settings.");
const initial=await cloudBudgetStatus();
console.log(JSON.stringify(initial));
for(const c of calls){
  if(process.env.MEET_BOT_EVAL_CASE && !c.name.includes(process.env.MEET_BOT_EVAL_CASE))continue;
  const m={id:"fiction",groupCall:true,liveGPT:true,turns:[],actions:[],suggestions:[],agreements:[]};
  for(const turn of turns(c.lines)){m.turns.push(turn);analyze(m,turn,[]);}
  const start=Date.now();
  try{
    const plan=await planMvp(m,{approved:true,actionId:m.actions.findLast(a=>a.status==="proposed")?.id||""},()=>caseKnowledge);
    console.log(JSON.stringify({name:c.name,ms:Date.now()-start,plan}));
  }catch(error){console.log(JSON.stringify({name:c.name,error:error.message}));process.exitCode=1;break;}
}
console.log(JSON.stringify(await cloudBudgetStatus()));
