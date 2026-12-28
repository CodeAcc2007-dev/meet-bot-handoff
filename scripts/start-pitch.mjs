import {existsSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {spawnSync} from "node:child_process";
const origin="http://127.0.0.1:4174";
const env=process.env;
if(env.MEET_BOT_CLOUD==="1" || (env.MEET_BOT_PUBLIC_ORIGIN && env.MEET_BOT_PUBLIC_ORIGIN!==origin))
  throw Error("Run this private test in a separate local checkout.");
Object.assign(env,{MEET_BOT_LOCAL_TEST:"1",HOST:"127.0.0.1",PORT:"4174",MEET_BOT_PUBLIC_ORIGIN:origin});
// Never reuse an older hosted preview database or its billing mode by accident.
env.MEET_BOT_DATA_DIR = env.MEET_BOT_LOCAL_DIR || resolve(".pitch-data");
env.MEET_BOT_HOSTED_BILLING = "0";
if(!existsSync(".env")){
  writeFileSync(".env","OPENAI_API_KEY=\nDEEPGRAM_API_KEY=\n",{flag:"wx",mode:0o600});
}
for(const name of ["chromium","firefox"])if(!existsSync("dist/pitch-extensions/meet-bot-"+name+".zip"))
  throw Error("Missing local extension ZIP. Run MEET_BOT_LOCAL_TEST=1 npm run build:extensions.");
if(existsSync("dist/pitch/master.pptx")){
  const install=spawnSync(process.execPath,["scripts/prepare-pitch.mjs","dist/pitch/master.pptx","dist/pitch"],{stdio:"inherit"});
  if(install.status!==0)throw Error("Check your private pitch package.");
}else if(process.argv.includes("--workspace")){
  console.log("Starting without the private master presentation.");
}else throw Error("Install the private pitch assets first or run npm run dev for a workspace without the master.");
const {startMeetBotServer}=await import("../src/server.ts");
startMeetBotServer();
