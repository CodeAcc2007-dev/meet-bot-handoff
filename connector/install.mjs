// Install only for this Linux user. The host is inactive until the extension calls it.
import {readFileSync,writeFileSync,copyFileSync,chmodSync,existsSync,mkdirSync} from "node:fs";
import {fingerprint} from "./account.mjs";
import {createHash,randomBytes} from "node:crypto";
import {homedir} from "node:os";
import {join} from "node:path";
if(process.platform!=="linux"||!existsSync("/usr/bin/node")||!existsSync("/usr/lib/chatgpt/resources/codex"))
  throw Error("This installer needs Linux, /usr/bin/node and the ChatGPT desktop app.");
const origin=new URL(process.argv[2] || "https://alphacode-meetbot.vercel.app");
if(origin.protocol!=="https:" || origin.href!==origin.origin+"/")throw Error("Use your HTTPS workspace origin.");
const playwright=new URL("../test/browser/node_modules/playwright/index.mjs",import.meta.url);
if(!existsSync(playwright))throw Error("Run npm ci --prefix test/browser and install Playwright Chromium first.");
const {chromium}=await import(playwright.href);
const browser=await chromium.launch({channel:"chromium",chromiumSandbox:true});
await browser.close();
const key=JSON.parse(readFileSync(new URL("../extension/manifest.json",import.meta.url))).key;
const id=createHash("sha256").update(Buffer.from(key,"base64")).digest("hex").slice(0,32)
  .replace(/./g,s=>String.fromCharCode(97+parseInt(s,16)));
const home=homedir(),folder=join(home,".local/share/meet-bot-codex"),path=join(folder,"host.mjs");
const name="com.alphacode.meetbot_cloud";
const config={name,description:"Send an approved Meet Bot brief to the signed-in Codex Cloud account",path,type:"stdio"};
const browsers=["chromium","google-chrome","google-chrome-for-testing","google-chrome-beta","google-chrome-unstable",
  "BraveSoftware/Brave-Browser","microsoft-edge","vivaldi","net.imput.helium"];
const targets=browsers.filter(b=>existsSync(join(home,".config",b))).map(b=>[join(home,".config",b,"NativeMessagingHosts"),
  {...config,allowed_origins:["chrome-extension://"+id+"/"]}]);
targets.push([join(home,".mozilla/native-messaging-hosts"),{...config,allowed_extensions:["meet-bot@alphacodeai.com"]}]);
for(const [dir] of targets){
  const file=join(dir,name+".json");
  if(existsSync(file)&&JSON.parse(readFileSync(file)).path!==path)throw Error("Another host is registered with this name.");
}
mkdirSync(folder,{recursive:true,mode:0o700});
const pairing=join(folder,"pairing.json");
const prior=existsSync(pairing)?JSON.parse(readFileSync(pairing,"utf8")):null;
const salt=prior?.salt||randomBytes(32).toString("hex");
const digest=await fingerprint("/usr/lib/chatgpt/resources/codex",{HOME:home,USER:process.env.USER||"",LANG:"C.UTF-8",PATH:"/usr/bin:/bin"},folder,salt);
if(prior && digest!==prior.digest)throw Error("Sign in to the original ChatGPT account before updating this launcher.");
if(!prior)writeFileSync(pairing,JSON.stringify({salt,digest}),{flag:"wx",mode:0o600});
copyFileSync(new URL("./film.mjs",import.meta.url),join(folder,"film.mjs"));
writeFileSync(join(folder,"film-settings.json"),JSON.stringify({
  mux:new URL("../node_modules/mp4-muxer/build/mp4-muxer.js",import.meta.url).href,
  client:import.meta.resolve("@vercel/blob/client")
}),{mode:0o600});
copyFileSync(new URL("./workspace.mjs",import.meta.url),join(folder,"workspace.mjs"));
copyFileSync(new URL("./account.mjs",import.meta.url),join(folder,"account.mjs"));
copyFileSync(new URL("./delivery.mjs",import.meta.url),join(folder,"delivery.mjs"));
writeFileSync(join(folder,"delivery.json"),JSON.stringify({origin:origin.origin,playwright:playwright.href}),{mode:0o600});
copyFileSync(new URL("./host.mjs",import.meta.url),path);chmodSync(path,0o700);
for(const [dir,data] of targets){
  mkdirSync(dir,{recursive:true,mode:0o700});
  writeFileSync(join(dir,name+".json"),JSON.stringify(data,null,2)+"\n",{mode:0o600});
}
console.log("Registered the Meet Bot launcher for this user.",id);
