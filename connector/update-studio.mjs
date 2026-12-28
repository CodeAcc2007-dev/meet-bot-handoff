// Upgrade only the known previous Linux host, keeping existing pairing and delivery settings.
import {readFileSync,writeFileSync,renameSync,existsSync,copyFileSync,constants,unlinkSync} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import {createHash,randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";

const root=join(homedir(),".local","share","meet-bot-codex");
const target=join(root,"host.mjs");
if(!existsSync(target)||!existsSync(join(root,"pairing.json")))throw Error("Install and pair the launcher first.");
const prior=readFileSync(target),next=readFileSync(new URL("./host.mjs",import.meta.url));
const sha=buffer=>createHash("sha256").update(buffer).digest("hex");
const previousHost="bdcc34c7308163c435955dc13d0b364edf639722307c8865aedf41a6e048660c";
const previousPreview="93e788b56f171955dc6da7cd105be46eab71fc051ed158974f93e42f22d5130f";
const previousLocal="86ada8091b79c343ec51e637721178d3ce10dc7ea584dfc938b0f319831176e3";
const previousAuto="f374730078732d769d86f10b84ce14f521b928a88604f4af8a6dd6f12a3d69f8";
const previousWorkspace="3e4910ef96e99dcb60b0f896ea0568715b4edc9d9444c0a9c2c47b9d12ab952c";
const previousDelivery="bee93cc2c52c8d835205ef5b39db8307759273ff005fdb4806943a93736c7172";
const old="a0b2e91c327a03190d5a873ce1cc8c72419688f97433dc8e0cd49b7d0086f3ea";
const previousStudio="712fb87efd604d7a89b97f671f13c4c2d5fabdf89393aee1fd24fb4549ffdcc6";
if(!prior.equals(next)&&![old,previousStudio,previousWorkspace,previousAuto,previousLocal,previousHost].includes(sha(prior)))throw Error("Your installed host differs. Review it before changing it.");
const delivery=join(root,"delivery.mjs");
const installedDelivery=readFileSync(delivery),newDelivery=readFileSync(new URL("./delivery.mjs",import.meta.url));
const oldDelivery="480f3b2497f6a6ed61a413de014f1b526a8339a5b05cc51a2522e5a548d3f15b";
if(!installedDelivery.equals(newDelivery)&&![oldDelivery,previousDelivery,previousPreview].includes(sha(installedDelivery)))
  throw Error("Your installed delivery module differs. Review it before changing it.");
function check(path){
  const message=Buffer.from(JSON.stringify({type:"status",id:randomBytes(32).toString("hex")}));
  const size=Buffer.alloc(4);size.writeUInt32LE(message.length);
  const reply=execFileSync(process.execPath,[path],{input:Buffer.concat([size,message]),timeout:25000});
  const status=JSON.parse(reply.subarray(4).toString());
  if(!status.paired||status.studioVersion!==2||status.phase!=="idle")throw Error(status.error||"Unexpected launcher status.");
}
copyFileSync(new URL("./film.mjs",import.meta.url),join(root,"film.mjs"));
writeFileSync(join(root,"film-settings.json"),JSON.stringify({
  mux:new URL("../node_modules/mp4-muxer/build/mp4-muxer.js",import.meta.url).href,
  client:import.meta.resolve("@vercel/blob/client")
}),{mode:0o600});
copyFileSync(new URL("./workspace.mjs",import.meta.url),join(root,"workspace.mjs"));
if(!prior.equals(next)){
  const stage=join(root,"host-"+randomBytes(8).toString("hex")+".mjs");
  const backup=target+(sha(prior)===previousHost?".pre-presenter":sha(prior)===previousLocal?".pre-original-films":sha(prior)===previousAuto?".pre-local":sha(prior)===previousWorkspace?".pre-auto":sha(prior)===previousStudio?".pre-workspace":".pre-studio");
  writeFileSync(stage,next,{mode:0o700,flag:"wx"});
  try{
    check(stage);
    if(!existsSync(backup))copyFileSync(target,backup,constants.COPYFILE_EXCL);
    if(sha(readFileSync(backup))!==sha(prior)||sha(readFileSync(target))!==sha(prior))throw Error("Host changed. Check the backup before retrying.");
    renameSync(stage,target);
  }finally{if(existsSync(stage))unlinkSync(stage);}
}
check(target);
if(!installedDelivery.equals(newDelivery)){
  const stage=join(root,"delivery-"+randomBytes(8).toString("hex")+".mjs");
  const backup=delivery+(sha(installedDelivery)===previousPreview?".pre-presenter":sha(installedDelivery)===previousDelivery?".pre-auto":".pre-svg");
  writeFileSync(stage,newDelivery,{mode:0o600,flag:"wx"});
  try{
    execFileSync(process.execPath,["--check",stage]);
    if(!existsSync(backup))copyFileSync(delivery,backup,constants.COPYFILE_EXCL);
    if(sha(readFileSync(backup))!==sha(installedDelivery)||sha(readFileSync(delivery))!==sha(installedDelivery))
      throw Error("Delivery module changed. Check the backup before retrying.");
    renameSync(stage,delivery);
  }finally{if(existsSync(stage))unlinkSync(stage);}
}
console.log("Paired Studio launcher ready. No task started.");
