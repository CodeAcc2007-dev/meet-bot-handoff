// Opt-in on the paired Linux computer only. The browser supplies neither the
// address to authenticate against nor the file to read.
import {readFileSync,statSync} from "node:fs";
import {parseEnv} from "node:util";

export async function workspaceSession(config, client, fetcher=fetch) {
  const {origin,envFile}=config;
  if (!["web","extension"].includes(client) || new URL(origin).protocol!=="https:" ||
      new URL(origin).origin!==origin) throw Error("Invalid workspace");
  const stat=statSync(envFile);
  if(!stat.isFile() || stat.uid!==process.getuid() || (stat.mode&0o077))throw Error("Private settings required");
  const {MEET_BOT_USERNAME:username="alphacode",MEET_BOT_PASSWORD:password}=parseEnv(readFileSync(envFile,"utf8"));
  if(!username || !password)throw Error("Missing workspace settings");
  const response=await fetcher(origin+"/api/auth/login",{
    method:"POST",headers:{origin,"Content-Type":"application/json"},redirect:"error",
    signal:AbortSignal.timeout(8500),
    body:JSON.stringify({username,password,...(client==="extension"?{client}:{})})
  });
  if(!response.ok)throw Error("Workspace unavailable");
  const data=await response.json();
  const token=client==="web"?/^meet_session=([\w-]{43});/.exec(response.headers.get("set-cookie")||"")?.[1]:data.token;
  if(data.username!==username || typeof token!=="string" || !/^[\w-]{43}$/.test(token))throw Error("Invalid workspace session");
  return {username,token,paired:true};
}
