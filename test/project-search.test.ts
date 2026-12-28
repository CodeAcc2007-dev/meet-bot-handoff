import test from "node:test";
import assert from "node:assert/strict";
import {approvedRepository,citedAnswer,githubAnswer,githubProject,publicName} from "../src/project-search.ts";

test("public tools take only a short name, and company projects stay on reviewed sources",()=>{
  assert.equal(approvedRepository("https://github.com/CyberPaapi/rfq-app"),"OPRO RFQ");
  assert.equal(approvedRepository("other/rfq-app"),undefined);
  assert.equal(publicName("https://github.com/owner/tool/","github"),"owner/tool");
  assert.equal(publicName("Express JS","web"),"Express JS");
  for(const input of ["cyberpaapi/unapproved","contact@example.org","My email is test@example.org","ghp_xxxx","../secret","user/token?key=x","1234567890"])
    for(const mode of ["github","web"] as const)assert.throws(()=>publicName(input,mode));
});
test("ambiguous, private and unapproved repositories never reach the summarizer",async()=>{
  const repo={full_name:"example/widget",private:false};
  for(const items of [[],[repo,{...repo,full_name:"second/widget"}],[{...repo,private:true}],[{...repo,full_name:"cyberpaapi/widget"}]]){
    const found=await githubProject("widget",async()=>Response.json({items,total_count:items.length}));
    assert.equal(found,undefined);
    assert.equal((await githubAnswer("widget",async()=>found,async()=>{throw Error("unexpected model call");})).kind,"follow_up");
  }
});
test("GitHub answers cite the actual repository and check README support",async()=>{
  const phrase="A dispatcher assigns repair jobs to technicians";
  const paths:string[]=[];
  const repo=await githubProject("repairs",async url=>{
    paths.push(String(url));
    if(paths.length===1)return Response.json({items:[{full_name:"example/repairs",private:false}],total_count:1});
    return new Response(phrase+". A job immediately appears on the technician schedule. office@example.com <!-- hidden -->");
  });
  assert.equal(paths[1],"https://api.github.com/repos/example/repairs/readme");
  assert.ok(repo && !/hidden|example.com/.test(repo.excerpt));
  const summarize=async()=>({text:"A dispatcher assigns jobs.",details:["Check the technician schedule."],support:phrase});
  const answer=await githubAnswer("repairs",async()=>repo,summarize);
  assert.equal(answer.evidence?.[0]?.url,"https://github.com/example/repairs");
  for(const support of ["A dispatcher assigns cars.","immediately appears on"])
    assert.equal((await githubAnswer("repairs",async()=>repo,async()=>({...await summarize(),support}))).kind,"follow_up");
});
test("a completed web tool call and usable citation are required",()=>{
  const answer=(url:string,status="completed")=>citedAnswer({status:"completed",output:[
    {type:"web_search_call",status},{type:"message",content:[{type:"output_text",text:"Compare quotes.\nCheck terms.",
      annotations:[{type:"url_citation",url,title:"Guide"}]}]}]});
  assert.equal(answer("https://example.org/guide").evidence?.[0]?.url,"https://example.org/guide");
  assert.equal(answer("https://example.org","failed").kind,"follow_up");
  for(const url of ["","javascript:void(0)","https://username@example.org","https://github.com/cyberpaapi/other"])
    assert.equal(answer(url).kind,"follow_up");
});

test("the sales tool uses reviewed implementation notes for the allowed repositories",async()=>{
  const {Sales}=await import("../src/sales.ts");
  const store=new Sales(":memory:",undefined,undefined,undefined,true,async input=>{
    assert.ok(input.facts.length===1);
    return {sourceIndex:0,text:"Explain the workflow using the approved project."};
  });
  try{
    for(const [name,id,term] of [
      ["cyberpaapi/rfq-app","case-opro-rfq","PostgreSQL"],
      ["opro-db","case-opro","JSON"],
      ["proofit-app","case-proofit","blob storage"],
      ["proofitrevamp","case-proofit","Next.js"],
      ["boop-dog-shop","case-ohh-my-dog","Express"],
      ["vividdesigns-demo","case-vivid","Three.js"],
      ["OKNO","case-okno","SQLite"]
    ]){
      const answer=await store.askGPT(name,"github");
      assert.equal(answer.evidence[0]?.id,id);
      assert.ok(answer.details?.some(p=>p.includes(term)),name);
    }
  }finally{store.close();}
});
