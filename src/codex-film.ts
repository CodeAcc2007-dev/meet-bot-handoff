import {spawn} from "node:child_process";
import {directory} from "./connection.ts";
import {mkdir,writeFile,readFile} from "node:fs/promises";
import {homedir} from "node:os";
import {join} from "node:path";
import {createInterface} from "node:readline";
import {fingerprint} from "../connector/account.mjs";
import {InputError} from "./http.ts";

import {saveFilm} from "./film-store.ts";
import {filmModel,readFilm,renderFilm} from "../connector/film.mjs";
export {filmPrompt} from "../connector/film.mjs";
// Only the loopback workspace may use the desktop subscription. Never forward
// the web server's credentials, or run anything returned by the model.
let busy=false;
export async function codexFilm(prompt:string,rendering:()=>void=()=>{}){
  if(busy)throw new InputError(409,"An explainer is already rendering. Wait for it to finish.");
  busy=true;
  try{
    const home=homedir(),cwd=join(home,".local/share/meet-bot-codex"),cli="/usr/lib/chatgpt/resources/codex";
    const env={HOME:home,USER:process.env.USER||"",LANG:"C.UTF-8",PATH:"/usr/bin:/bin"};
    const pair=JSON.parse(await readFile(join(cwd,"pairing.json"),"utf8"));
    if(!pair.salt || !pair.digest || await fingerprint(cli,env,cwd,pair.salt)!==pair.digest)
      throw new InputError(403,"Open the ChatGPT account paired with Meet Bot.");
    const proc=spawn(cli,["exec","--cloud","--model",filmModel,"--json","--skip-git-repo-check","--ignore-user-config","-"],
      {env,cwd,stdio:["pipe","pipe","ignore"],timeout:660000});
    const end=new Promise<void>(resolve=>{proc.once("error",()=>resolve());proc.once("close",()=>resolve());});
    proc.stdin.on("error",()=>{});proc.stdin.end(prompt);
    let answer="",thread="",finished=false;
    for await(const line of createInterface({input:proc.stdout})){
      let event;
      try{event=JSON.parse(line);}catch{continue;}
      if(event.type==="thread.started")thread=event.thread_id;
      if(event.type==="item.completed" && event.item?.type==="agent_message")answer=event.item.text;
      if(event.type==="turn.completed")finished=true;
    }
    await end;
    if(!finished || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(thread) || !answer || answer.length>30000)
      throw new InputError(502,"Codex Cloud did not confirm the film. Check your Codex chats before retrying.");
    const draft=readFilm(answer);
    const dir=join(directory(),"film-sources");
    await mkdir(dir,{recursive:true,mode:0o700});
    await writeFile(join(dir,thread+".js"),draft.code,{mode:0o600,flag:"wx"});
    rendering();
    const {chromium}=await import(new URL("../test/browser/node_modules/playwright/index.mjs",import.meta.url).href);
    const video=await renderFilm(chromium,new URL("../node_modules/mp4-muxer/build/mp4-muxer.js",import.meta.url),draft);
    const {title,body,note,seconds}=draft;
    return {title,body,note,film:{seconds,video:await saveFilm(video)}};
  }finally{busy=false;}
}
