import {build} from "esbuild";
import {cp, mkdir, readFile, rename, rm, writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {join} from "node:path";

const source = fileURLToPath(new URL("../extension/", import.meta.url));
const local=process.env.MEET_BOT_LOCAL_TEST==="1";
const output = fileURLToPath(new URL(local?"../dist/pitch-extensions/":"../dist/extensions/", import.meta.url));
const placeholder="https://workspace.example.invalid";
const origin=local?"http://127.0.0.1:4174":process.env.MEET_BOT_EXTENSION_ORIGIN || placeholder;
if(new URL(origin).origin!==origin || !local && !/^https:\/\/[a-zA-Z0-9.-]+$/.test(origin))throw Error("Use an HTTPS extension origin without a path or port.");
const template=async file=>(await readFile(join(source,file),"utf8")).replaceAll(placeholder,origin);
const base=JSON.parse((await template("manifest.json")).replaceAll(origin+"/*",new URL(origin).protocol+"//"+new URL(origin).hostname+"/*"));
if(local){
  base.name+=" · Local pitch";
  base.optional_host_permissions=base.optional_host_permissions.filter(p=>p!=="http://127.0.0.1/*");
}
const common = [...Object.values(base.icons), "lucide-license.txt", "background.js", "captions.js", "test-access.js", "workspace.js", "outbox.js", "island-style.js", "build-brief.js", "content.js",
  "rehearsal.js", "rehearsal.html", "cloud.html", "cloud.js", "cloud.css", "options.html", "options.js", "options.css", "companion.html", "companion.css"];
// Bundle the same private editor and animation renderer used on the website.
// No remote code, host-page events or web-accessible resources are required.
const studio=await build({
  stdin:{contents:'import {createStudio} from "./studio.js"; globalThis.meetBotStudio=createStudio;',
    resolveDir:join(source,"../web")},
  bundle:true,write:false,format:"iife",platform:"browser",target:["chrome116","firefox140"]
});
const font=(await readFile(join(source,"../web/fonts/dm-sans.woff2"))).toString("base64");
const panel=studio.outputFiles[0].text+`
if(!globalThis.meetBotFont){
  const face=new FontFace("DM Sans",'url("data:font/woff2;base64,${font}")',{weight:"100 1000"});
  globalThis.meetBotFont=face;document.fonts.add(face);
}
`+"\n"+await readFile(join(source,"content.js"),"utf8");
for (const platform of ["chromium", "firefox"]) {
  const manifest = structuredClone(base);
  const files = [...common];
  if (platform === "firefox") {
    delete manifest.minimum_chrome_version;
    delete manifest.key;
    manifest.permissions = manifest.permissions.filter(p => !["offscreen", "tabCapture"].includes(p));
    manifest.background = {scripts: ["workspace.js", "outbox.js", "build-brief.js", "background.js"]};
    manifest.browser_specific_settings = {gecko: {id: "meet-bot@alphacodeai.com", strict_min_version: "140.0",
      data_collection_permissions: {required: [...(local?[]:["authenticationInfo"]), "personalCommunications", "websiteContent"]}}};
  } else {
    files.push("microphone.html", "microphone.js", "offscreen.html", "offscreen.js", "pcm-worklet.js");
  }
  const directory = join(output, platform);
  // Each unpacked directory is generated from the same allowlist as its ZIP.
  await rm(directory, {recursive: true, force: true});
  await mkdir(directory, {recursive: true});
  await Promise.all(files.map(async file=>{
    const target=join(directory,file);
    if(["background.js","options.html","test-access.js","workspace.js"].includes(file))
      return writeFile(target,await template(file));
    return cp(join(source,file),target);
  }));
  await writeFile(join(directory,"content.js"),panel);
  const showcase=["showcase.css","showcase.js","courtyard.webp","sunroom.webp","fonts/dm-sans.woff2"];
  files.push(...showcase);
  for(const file of showcase)
    await cp(join(source,"../web",file),join(directory,file));
  await cp(join(source,"../web/licenses/reanimate.txt"),join(directory,"reanimate.txt"));
  await cp(join(source,"../node_modules/mp4-muxer/LICENSE"),join(directory,"mp4-license.txt"));
  await cp(join(source,"../web/licenses/dm-sans.txt"),join(directory,"dm-sans.txt"));
  files.push("dm-sans.txt","reanimate.txt","mp4-license.txt");
  await writeFile(join(directory, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  const zip = join(output, "meet-bot-" + platform + ".zip");
  const temp = zip + ".tmp.zip";
  await rm(temp, {force: true});
  execFileSync("zip", ["-q", "-X", temp, "manifest.json", ...files], {cwd: directory});
  await rename(temp, zip);
  console.log(zip);
}
