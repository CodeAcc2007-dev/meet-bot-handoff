// Compare the desktop account without reading tokens, signing in again, or sending identity to Meet Bot.
import {spawn} from "node:child_process";
import {createInterface} from "node:readline";
import {createHmac} from "node:crypto";
export async function fingerprint(cli,env,cwd,salt) {
  const proc=spawn(cli,["app-server","--listen","stdio://"],{cwd,env,stdio:["pipe","pipe","ignore"]});
  const timeout=setTimeout(()=>proc.kill(),8000);
  proc.on("error",()=>{});
  proc.stdin.on("error",()=>{});
  const send=value=>proc.stdin.write(JSON.stringify(value)+"\n");
  try {
    send({method:"initialize",id:1,params:{clientInfo:{name:"meetbot",title:"Meet Bot",version:"0.10.0"}}});
    for await(const line of createInterface({input:proc.stdout})){
      const reply=JSON.parse(line);
      if(reply.id===1){
        send({method:"initialized"});
        send({method:"account/read",id:2,params:{refreshToken:false}});
      }else if(reply.id===2){
        const account=reply.result?.account;
        if(account?.type!=="chatgpt" || !account.email)break;
        return createHmac("sha256",salt).update(JSON.stringify([account.email,account.workspaceName])).digest("hex");
      }
    }
  } finally {
    clearTimeout(timeout);
    proc.stdin.end();
    proc.kill();
  }
  throw Error("Sign in with ChatGPT to verify the paired account.");
}
