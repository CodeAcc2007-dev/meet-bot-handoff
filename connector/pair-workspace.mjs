// Enable password-free browser access only for the official agency deployment.
import {readFileSync,writeFileSync,renameSync,unlinkSync,existsSync} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {workspaceSession} from "./workspace.mjs";
const dir=join(homedir(),".local/share/meet-bot-codex");
const file=join(dir,"workspace.json");
if(process.argv[2]==="--disable"){
  if(existsSync(file))unlinkSync(file);
  console.log("Automatic connection disabled. Sign out of any connected browsers separately.");
}else{
  const origin="https://alphacode-meetbot.vercel.app";
  const config={origin,envFile:fileURLToPath(new URL("../.env",import.meta.url))};
  if(JSON.parse(readFileSync(join(dir,"delivery.json"),"utf8")).origin!==origin ||
      !existsSync(join(dir,"pairing.json")) || !existsSync(join(dir,"workspace.mjs")))throw Error("Update the paired agency launcher first.");
  const {token}=await workspaceSession(config,"extension");
  const res=await fetch(origin+"/api/auth/logout",{method:"POST",headers:{authorization:"Bearer "+token},redirect:"error"});
  if(!res.ok)throw Error("Check the workspace connection.");
  const temp=file+"."+process.pid;
  writeFileSync(temp,JSON.stringify(config),{mode:0o600,flag:"wx"});
  renameSync(temp,file);
  console.log("Automatic connection enabled on the paired computer.");
}
