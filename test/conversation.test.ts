import {englishDetail} from "../src/conversation.ts";
import assert from "node:assert/strict";
import {test} from "node:test";
import {liveContext} from "../src/live-suggestions.ts";
import {initialKnowledge,type Turn} from "../src/sales-analysis.ts";

function buyer(text:string,start=1):Turn {
  return {id:String(start),text,start,speaker:"Ravi",side:"client"};
}
const context=(...turns:Turn[])=>liveContext(turns,initialKnowledge);
const pain=buyer("Har vendor ka rate Excel mein haath se milana padta hai, poora din lag jaata hai.");
const follow=buyer("Aisa kuch pehle banaya hai?",10);
const rep={...buyer("Samajh gaya.",6),speaker:"Maya",side:"agency" as const};

test("Hinglish matches the actual task, leaves speech intact and respects corrections",()=>{
  for(const [text,expected] of [
    [pain.text,"case-opro"],
    ["Tender ka jawab dene mein bahut time lagta hai. Aisa kuch pehle banaya hai?","case-shapotools"],
    ["Supplier quotes chhodo, ab site visit ke baad report banana hai. Aisa pehle kiya hai?","case-proofit"],
    ["Orpo nahi, tender ka jawaab chahiye","case-shapotools"],
    ["Our inspectors spend every evening retyping site notes into reports.","case-proofit"],
    ["Vendor quotes compare nhi karne, hume bas payroll chahiye.",undefined],
    ["Ek minute rukiye, supplier quotes check karne hain.",undefined],
    ["Supplier comparison ka kitna kharcha aayega?",undefined],
    ["Opro jaisa banane mein kitne din lagenge?",undefined],
    ["Vendor quotes mat dikhao",undefined],
    ["Supplier offers ka example nahi chahiye.",undefined],
    ["Supplier quotes chhodo",undefined],
    ["Koi example?",undefined]
  ] as const){
    const {input,sources}=context(buyer(text));
    assert.equal(sources[0]?.id,expected,text);
    assert.equal(input.turns.at(-1)?.text,text);
  }
});

test("references survive a teammate acknowledgment but stop at a topic or speaker boundary",()=>{
  const who=buyer("Isme final decision kaun leta hai?",19);
  assert.equal(context(pain,rep,follow,who).sources[0]?.id,"case-opro");
  const reset=buyer("Vendor quotes chhodo, ab site visit ki report banani hai.",7);
  const {input,sources}=context(pain,reset,follow);
  assert.equal(sources[0]?.id,"case-proofit");
  assert.deepEqual(input.turns.map(t=>t.text),[reset.text,follow.text]);
  for(const turns of [
    [pain,rep,{...follow,speaker:"Other client"}],[pain,{...rep,overlap:true},follow],
    [pain,{...rep,side:"unknown" as const},follow],[pain,rep,{...follow,start:47}],
    [pain,rep,{...follow,start:4}],[pain,rep,{...follow,overlap:true}],
    [pain,buyer("Ek minute rukiye.",7),follow],[pain,buyer("Different topic. Payroll.",7),follow],
    [pain,buyer("Kitna kharcha aayega?",6),follow]
  ]){
    const {input,sources}=context(...turns);
    assert.deepEqual(sources,[]);
    assert.doesNotMatch(JSON.stringify(input),/vendor|Excel|Ravi|Maya/);
  }
});

test("a topic reset affects the GPT input without affecting stable speaker numbers",()=>{
  const {input}=context(pain,rep,{...buyer("Moving on to payroll.",12),speaker:"Juhi"});
  assert.deepEqual(input.turns,[{speaker:"client 3",text:"Moving on to payroll."}]);
  assert.deepEqual(input.facts,[]);
});

test("untranslated phrases are rejected while English project details are allowed",()=>{
  for(const text of [pain.text,follow.text,"Kitna kharcha aayega?","Vendor quotes chhodo","Ek minute rukiye","किससे पूछें"])
    assert.equal(englishDetail(text),false);
  assert.equal(englishDetail("whether Opro’s team approved the supplier shortlist"),true);
});

test("mixed-script speech uses the right case, keeps the original words and respects Hindi negation",()=>{
  const text="आरएफक्यू ऐप कैसे काम करता है?";
  const {input,sources}=context(buyer(text));
  assert.equal(sources[0]?.id,"case-opro-rfq");
  assert.equal(input.projectQuestion,true);
  assert.equal(input.turns[0].text,text);
  assert.equal(context(buyer("RFQ app नहीं चाहिए")).sources.length,0);
  assert.equal(context(buyer("एक मिनट रुकिए, RFQ app")).sources.length,0);
});

test("unfinished bilingual lead-ins stay available without a separate paid cue",async()=>{
  const {liveOutcome}=await import("../src/live-suggestions.ts");
  for(const text of ["एक ऐसा system","Humein ek aisa app","We need a"]){
    const first=buyer(text),{input,sources}=context(first);
    const outcome=await liveOutcome("1",input,sources,async()=>assert.fail("should stay quiet"));
    assert.deepEqual(outcome,{skipped:true});
    assert.equal(context(first,buyer("जो supplier quotes compare कर सके",4)).input.turns[0].text,text);
  }
});

test("Hindi acknowledgements cost no cue and keep the original subject",async()=>{
  const {liveOutcome}=await import("../src/live-suggestions.ts");
  for(const line of ["ठीक है।","अच्छा, समझ गया","हाँ","जी","हाँ जी","हमें एक ऐसा सिस्टम चाहिए"]){
    const {input,sources}=context(buyer(line));
    assert.deepEqual(await liveOutcome("1",input,sources,async()=>assert.fail(line)),{skipped:true});
  }
  assert.equal(context(buyer("RFQ app"),buyer("ठीक है।",2),buyer("Who decides?",4)).sources[0]?.id,"case-opro-rfq");
  assert.ok(!context(buyer("RFQ app में माल है"),buyer("RFQ app में मेल है",3)).input.duplicate);
});

test("spoken project names and RFQ freight questions are distinct from pricing and tender responses",()=>{
  for(const [line,id] of [
    ["आर एफ क्यू ऐप आपने कैसे बनाया?","case-opro-rfq"],
    ["ओकनो वेबसाइट कैसे बनाई?","case-okno"],
    ["एनएचबी में क्या बनाया?","case-nhb"],
    ["शापो टूल्स कैसे बनाया?","case-shapotools"],
    ["How does the RFQ app calculate delivery cost?","case-opro-rfq"],
    ["RFQ app में डिलीवरी का खर्चा कैसे निकलेगा?","case-opro-rfq"],
    ["How do you compare supplier quotations in an RFQ?","case-opro-rfq"],
    ["How do you compare supplier quotes in RFQ?","case-opro-rfq"],
    ["How do you draft RFQ responses for pumps?","case-shapotools"],
    ["RFQ app बनाने का खर्चा कितना होगा?",undefined],
    ["What is your price to implement the RFQ delivery cost calculation?",undefined]
  ] as const){
    const result=context(buyer(line));
    assert.equal(result.sources[0]?.id,id,line);
    assert.equal(result.input.turns[0].text,line);
  }
});

test("Hindi negation cancels the named proposal only and cannot trigger a voice check",async()=>{
  const {analyze,voiceCheck}=await import("../src/sales-analysis.ts");
  assert.equal(voiceCheck(buyer("mic check नहीं करना है।")),undefined);
  for(const command of ["supplier portal मत बनाओ।","supplier portal हटा दो।"]){
    const call:import("../src/sales-analysis.ts").Meeting={id:"test",title:"test",createdAt:"",endedAt:null,
      turns:[],actions:[],suggestions:[],summary:[]};
    for(const text of ["We need an RFQ app.","We need a supplier portal.","हमें supplier comparison ऐप चाहिए।","आरएफक्यू ऐप नहीं चाहिए।",command]){
      const turn=buyer(text,call.turns.length+1);
      call.turns.push(turn);
      analyze(call,turn,initialKnowledge);
    }
    assert.deepEqual(call.actions.map(a=>a.status),["withdrawn","withdrawn","proposed"]);
  }
});

test("a partial request and a different app's cancellation leave the RFQ request alone",async()=>{
  const {analyze}=await import("../src/sales-analysis.ts");
  const call:import("../src/sales-analysis.ts").Meeting={id:"test",title:"test",createdAt:"",endedAt:null,
    turns:[],actions:[],suggestions:[],summary:[]};
  for(const text of ["We need an RFQ app.","Remove HR app.","Remove CRM app.","Remove app login.","हमें एक ऐसा सिस्टम चाहिए।"]){
    const turn=buyer(text,call.turns.length+1);
    call.turns.push(turn);
    analyze(call,turn,initialKnowledge);
    assert.deepEqual(call.actions.map(a=>a.status),["proposed"]);
  }
  assert.equal(context(buyer("RFQ app"),buyer("ये कैसे काम करता है?",4)).sources[0]?.id,"case-opro-rfq");
});
