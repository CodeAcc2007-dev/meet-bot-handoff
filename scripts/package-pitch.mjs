// Build a private test kit from an allowlist. No user configuration, credentials,
// database, generated previews, browser profiles or native launcher state.
import JSZip from "jszip";
import {readFile,mkdir,realpath,readdir,writeFile,chmod} from "node:fs/promises";
import {join,resolve,sep} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
if(!process.argv[2])throw Error("Supply a private output directory outside this checkout.");
const destination=resolve(process.argv[2]);
function checkOutput(path){
  if(path===process.cwd() || path.startsWith(process.cwd()+sep))
    throw Error("Keep the kit outside the checkout.");
}
checkOutput(destination);
await mkdir(destination,{recursive:true,mode:0o700});
checkOutput(await realpath(destination));
execFileSync(process.execPath,["scripts/build-extensions.mjs"],{env:{...process.env,MEET_BOT_LOCAL_TEST:"1"}});
const kit=new JSZip();
kit.file(".env.example","OPENAI_API_KEY=\nDEEPGRAM_API_KEY=\n");
const add=async(file,name=file)=>kit.file(name,await readFile(file),{compression:/\.(pptx|png|zip)$/.test(file)?"STORE":"DEFLATE"});
for(const file of ["LICENSE","extension/manifest.json",".gitignore","package.json","package-lock.json","tsconfig.json",
  "scripts/start-pitch.mjs","scripts/build-extensions.mjs","scripts/prepare-pitch.mjs","scripts/pitch-easing.hs","scripts/package-pitch.mjs",
  "docs/14-pitch-test.md","docs/19-project-sources.md","docs/20-design-matrix.md","test/browser/package.json","test/browser/package-lock.json","test/browser/README.md",
  "dist/pitch/master.pptx"])await add(file);
for(const [dir,pattern] of Object.entries({
  src:/\.(ts|py|cjs|d\.cts)$/,web:/\.(css|html|js|jpg|webp|d\.ts)$/,"web/fonts":/\.(woff2|ttf)$/,"web/licenses":/\.txt$/,
  connector:/\.(mjs|d\.mts)$/,extension:/\.(js|html|css|png|txt)$/,fixtures:/\.(wav|txt|html|js|json)$/,
  test:/^(?:.*\.test|planner-scenarios)\.(ts|mjs)$/,"test/browser":/\.mjs$/,"dist/pitch":/^slide(10|[1-9])\.png$/
})){
  for(const entry of await readdir(dir,{withFileTypes:true}))
    if(entry.isFile()&&pattern.test(entry.name))await add(join(dir,entry.name));
}
const version=JSON.parse(await readFile("dist/pitch-extensions/chromium/manifest.json")).version;
const files=[];
async function save(name,data){
  const file=join(destination,name);
  await writeFile(file,data,{mode:0o600});await chmod(file,0o600);
  files.push(createHash("sha256").update(data).digest("hex")+"  "+name);
}
for(const platform of ["chromium","firefox"]){
  const file="meet-bot-"+platform+".zip";
  const data=await readFile("dist/pitch-extensions/"+file);
  kit.file("dist/pitch-extensions/"+file,data);
  await save(file,data);
}
const guide=await readFile("docs/14-pitch-test.md");
kit.file("START-HERE.md",guide);await save("START-HERE.md",guide);
await save("Meet-Bot-Pitch-"+version+".zip",await kit.generateAsync({type:"nodebuffer",compression:"DEFLATE",compressionOptions:{level:4}}));
await writeFile(join(destination,"SHA256SUMS"),files.join("\n")+"\n");
console.log(destination);
