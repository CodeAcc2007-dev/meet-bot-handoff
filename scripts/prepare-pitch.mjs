// Private build step. Use only the approved compact file and its reviewed renders.
import {readFile,writeFile,mkdir,copyFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {join,resolve} from "node:path";
import {brandAssets} from "../web/brand.js";
import JSZip from "jszip";
const [file,images,mode]=process.argv.slice(2);
if(!file || !images)throw Error("Pass the approved compact PPTX and the directory containing slide1.png through slide10.png.");
const data=await readFile(file),target="dist/pitch";
if(createHash("sha256").update(data).digest("hex")!=="b66814eb90a77118df37b253f9a4f50862efbfe80c0da8e7c22f07c2706002ea")
  throw Error("Unexpected master. Check the design, media mapping and slide notes before updating the approved hash.");
const zip=await JSZip.loadAsync(data,{checkCRC32:true});
if(mode!=="--check")await mkdir(target,{recursive:true});
for(let n=1;n<=10;n++){
 const name="slide"+n+".png",png=await readFile(join(images,name));
 if(!zip.file("ppt/slides/slide"+n+".xml") || png.toString("ascii",1,4)!=="PNG" || png.readUInt32BE(16)!==1920 || png.readUInt32BE(20)!==1080)throw Error("Check slide "+n);
 if(mode!=="--check" && resolve(images)!==resolve(target))await writeFile(join(target,name),png);
}
if(mode==="--check")process.exit(0);
for(const file of brandAssets){
 const entry=zip.file("ppt/media/"+file);
 if(entry)await writeFile(join(target,file),await entry.async("nodebuffer"));
 else await copyFile("web/"+file.replace(".jpeg",".jpg"),join(target,file));
}
for(const n of [7,8]){
 const name="film"+n+".mp4",data=await zip.file("ppt/media/"+name).async("nodebuffer");
 if(data.toString("ascii",4,8)!=="ftyp")throw Error("Invalid media");
 await writeFile(join(target,name),data);
}
if(resolve(file)!==resolve(target,"master.pptx"))await copyFile(file,join(target,"master.pptx"));
