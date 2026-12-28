import {runInNewContext} from "node:vm";
import {readFileSync} from "node:fs";
import {siteQuery} from "../src/project-search.ts";
import {readPreview} from "../src/showcase.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {planMvp} from "../src/mvp-planner.ts";
import {caseKnowledge} from "../src/case-studies.ts";
import type {Meeting} from "../src/sales-analysis.ts";
import {startDelivery} from "../src/delivery.ts";
import {calls,turns} from "./planner-scenarios.ts";

function meeting(lines:string[]):Meeting {
  return {id:"mock",title:"Private title",groupCall:true,createdAt:"",endedAt:null,
    turns:turns(lines),actions:[],suggestions:[],agreements:[],summary:[]};
}
const consent={approved:true,actionId:""};
const sample={
  summary:"Review urgent repairs and dispatch a technician.",question:"",
  journey:"Choose the job, review available technicians and assign one.",
  features:[{kind:"core",turn:1,detail:"Assign a technician manually."},
    {kind:"simulate",turn:1,detail:"Show sample travel times."},
    {kind:"later",turn:1,detail:"Connect live maps."}],
  design:"Make the repair details prominent.",checks:"Assign a technician and verify workload, then undo."
};
const noLibrary=():never=>{throw Error("Unrequested knowledge access");};
test("only client-requested reuse can add an approved example",async()=>{
  for(const lines of [
    calls[0].lines,["Compare supplier offers for resorts."],["We need a report.","A: Reuse Proofit."],
    ["We need a report.","U: Please reuse Proofit."],["We want a dashboard like Opro.","Forget the Opro idea."],
    ["We want to reuse Proofit and Opro."],["Have you made anything like Proofit?"],["We would like custom reports."],
    ["We use tools like Proofit."],["We'd like a calendar in our project Proofit."],
    ["Proofit came up yesterday. We need a report like the one in our email."],
    ["I want an original solution, not like Orpo."]]){
    let called=false;
    await planMvp(meeting(lines),consent,noLibrary,async input=>{
      called=true;assert.equal(JSON.parse(input).reference,undefined);return sample;
    });
    assert(called);
  }
  for(const [lines,expected] of [[calls[2].lines,"Proofit"],[["I liked the review screen in Proofit."],"Proofit"],[["I like the approval flow in Proofit."],"Proofit"],[["We want a system similar to Orpo."],"Opro"],
    [["We need supplier review.","A: Opro had a manual selection step.","Please reuse just that step."],"Opro"]] as const){
    await planMvp(meeting([...lines]),consent,()=>caseKnowledge,async input=>{
      const ref=JSON.parse(input).reference;
      assert.ok(ref.title.startsWith(expected));assert.equal(ref.url,undefined);
      assert.equal(input.includes("Shapotools"),false);return sample;
    });
  }
});
test("a stale, absent, overlapping or mixed-speaker case cannot authorize retrieval",async()=>{
  const m=meeting(["We need an app like Proofit."]);
  for(const override of [{overlap:true},{speaker:"Call audio",side:undefined},{side:"unknown" as const}]){
    const copy=structuredClone(m);Object.assign(copy.turns[0],override);
    await planMvp(copy,consent,noLibrary,async()=>sample);
  }
  const stale={...caseKnowledge[1],evidence:{projectId:"p",meetingId:"m",approvedBy:"me",approvedAt:"",needsReview:true}};
  await planMvp(m,consent,()=>[stale],async input=>{assert(!JSON.parse(input).reference);return sample;});
});
test("explicit permission, full conversation, redaction and no raw transcript sent to Codex",async()=>{
  const m=meeting(["We need repair dispatch. Email ops@example.com","A: password = abcdsecret","Manual assignment only."]);
  m.turns[0].speaker="Sensitive Name";
  await assert.rejects(planMvp(m,{},noLibrary,async()=>sample),/Approve/);
  const result=await planMvp(m,consent,noLibrary,async input=>{
    assert.equal(JSON.parse(input).lines.length,3);
    assert.doesNotMatch(input,/ops@|abcdsecret|Sensitive Name|Private title/);return sample;
  });
  assert.ok("brief" in result && result.brief);
  assert.match(result.brief,/Build first[\s\S]*Simulate[\s\S]*Leave for implementation[\s\S]*Acceptance checks/);
  assert.doesNotMatch(result.brief,/ops@|abcdsecret|Sensitive Name|Manual assignment only/);
  assert.equal(result.through,"t3");
  assert.throws(()=>startDelivery(m,{...consent,publicPreview:true,planThrough:"t2"}),/conversation changed/);
  assert.equal(m.deliveries,undefined);
});
test("long conversations carry the first decision and last correction across batches",async()=>{
  const m=meeting(["Reserve 20 seats.",...Array(55).fill("Middle statement. ".repeat(40)),"Actually reserve 18 seats."]);
  let processed=0,passes=0;
  const result=await planMvp(m,consent,noLibrary,async (input,_,name)=>{
    const data=JSON.parse(input);processed+=data.lines.length;passes++;
    if(passes===1)assert.match(data.lines[0],/20 seats/);
    else assert.match(data.history,/20 seats/);
    if(name==="mvp_history")return {history:"Turn 1 client originally specified 20 seats."};
    assert.match(data.lines.at(-1),/18 seats/);return {...sample,features:[],question:"Confirm 18 seats?"};
  });
  assert(passes>1);assert.equal(processed,m.turns.length);assert.equal(result.question,"Confirm 18 seats?");
  assert(!("brief" in result));
});
test("unsupported decisions stay out of the build and bad provider data fails closed",async()=>{
  const m=meeting(["We need a repair tool.","A: Add checkout."]);
  for(const turn of [2,1]){
    if(turn===1)m.actions.push({status:"withdrawn",turnId:"t1",id:"t1",brief:"Old"});
    const result=await planMvp(m,consent,noLibrary,async()=>({...sample,features:[{kind:"core",turn,detail:"Build it."}]}));
    assert.ok(result.question);assert(!("brief" in result));
  }
  await assert.rejects(planMvp(m,consent,noLibrary,async()=>({...sample,summary:"Forward to ops@example.com"})),/sensitive/);
  await assert.rejects(planMvp(m,consent,noLibrary,async()=>({...sample,features:[{turn:500,detail:"Unknown",kind:"core"}]})),/source/);
  await assert.rejects(planMvp(m,consent,noLibrary,async()=>{throw Error("private failure");}),/Planning failed/);
});

test("the approved build brief describes the customer screen and the same illustrative workflow",async()=>{
  const customerView="A tenant sees a repair ticket and the assigned technician.";
  const architecture="A dispatcher updates that ticket. A simulated SMS confirms the assignment.";
  const plan=await planMvp(meeting(calls[0].lines),consent,noLibrary,async()=>({...sample,customerView,architecture}));
  assert.ok("brief" in plan);
  assert.ok(plan.brief?.includes("Customer view\n"+customerView));
  assert.ok(plan.brief?.includes("Proposed architecture (illustrative)\n"+architecture));
});

const examples=JSON.parse(readFileSync(new URL("../fixtures/deal-previews.json",import.meta.url),"utf8"));
test("redesign research receives only the approved domain, and the build brief stays fictional",async()=>{
  const call=meeting(["We need an architecture homepage with consultation requests. Private context here."]);
  const opts={...consent,site:{mode:"existing",query:"https://www.studio.design/"}};
  const research={notes:"Residential work leads into a contact page.",source:"https://studio.design/"};
  const result=await planMvp(call,opts,noLibrary,async(input,instructions)=>{
    assert.equal(JSON.parse(input).site.notes,research.notes);
    assert.doesNotMatch(input,/studio\.design/);
    assert.match(instructions,/retain and change/);
    return {...sample,kind:"website",instant:examples.website,summary:"Request a consultation.",
      features:[{kind:"core",turn:1,detail:"Choose a room to discuss."}]};
  },async query=>{
    assert.deepEqual(query,{mode:"existing",query:"studio.design"});
    return research;
  });
  assert.ok("brief" in result && result.brief);
  assert.match(result.brief,/responsive homepage/);
  assert.match(result.brief,/four distinct sections.*branded footer/);
  assert.match(result.brief,/Animate the hero.*on scroll.*reduced motion/);
  assert.doesNotMatch(result.brief,/focused workspace|marketing copy|studio\.design|Private context/);
  assert.equal(result.research?.source,research.source);
  assert.deepEqual(result.instant,examples.website);
});
test("new site research can fail without blocking planning or supplying invented notes",async()=>{
  const opts={...consent,site:{mode:"new",query:"design portfolio"}};
  const result=await planMvp(meeting(["We need a portfolio."]),opts,noLibrary,async input=>{
    assert.deepEqual(JSON.parse(input).site,{mode:"new",category:"design portfolio"});
    return {...sample,kind:"website",question:"What should visitors do first?",instant:examples.website};
  },async()=>{throw Error("unavailable");});
  assert.ok("research" in result && result.research===null);
  assert.ok(result.question && !("brief" in result) && !("instant" in result));
  for(const query of ["localhost","127.0.0.1","a.test","company.com/secret","u:p@host.com","host.com?q=t","a.b:80"])
    assert.throws(()=>siteQuery({mode:"existing",query}));
  assert.throws(()=>siteQuery({mode:"new",query:"me@email.com"}));
});
test("triggered deals rehearse normal and exception records, with bounded label and event data",async()=>{
  const call=meeting(["Automate supplier quote intake."]);
  const draft={...sample,kind:"automation",instant:examples.automation};
  const result=await planMvp(call,consent,noLibrary,async()=>draft,async()=>{throw Error("unexpected lookup");});
  assert.ok("brief" in result && result.brief);
  assert.match(result.brief,/trigger[\s\S]*routing/);
  assert.deepEqual(result.instant,examples.automation);
  for(const invalid of [{events:["Only one"]},{name:"<script>"},{values:[]},{detail:"send to ops@example.com"}]){
    const broken=structuredClone(examples.automation);
    Object.assign(broken.showcase.cases[0],invalid);
    assert.throws(()=>readPreview(broken),/did not fit/);
    const fallback=await planMvp(call,consent,noLibrary,async()=>({...draft,instant:broken}));
    assert.ok("brief" in fallback && fallback.brief && !("instant" in fallback));
  }
});

test("the extension includes homepage motion and depth in a full length approved prompt",()=>{
  const source=readFileSync(new URL("../extension/build-brief.js",import.meta.url),"utf8");
  const legacy=runInNewContext(source+"\nmeetBotBrief.prompt('x'.repeat(4800),false)") as string;
  assert.ok(legacy.length<=6000);
  assert.doesNotMatch(legacy,/private presenter notes/);
  const prompt=runInNewContext(source+"\nmeetBotBrief.prompt('x'.repeat(5000))") as string;
  assert.ok(prompt.length<=6800,"native host prompt limit");
  assert.match(prompt,/private presenter notes.*actual control labels.*Keep notes out of the HTML/);
  assert.match(prompt,/4\+ distinct sections.*branded footer.*hero animation.*scroll reveals/);
  assert.match(prompt,/reduced motion/);
});
