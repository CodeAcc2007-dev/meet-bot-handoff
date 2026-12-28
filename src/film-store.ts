import {randomBytes} from "node:crypto";
import {mkdir,stat,writeFile} from "node:fs/promises";
import {createReadStream} from "node:fs";
import {join} from "node:path";
import type {IncomingMessage,ServerResponse} from "node:http";
import {pipeline} from "node:stream/promises";
import {get} from "@vercel/blob";
import {generateClientTokenFromReadWriteToken} from "@vercel/blob/client";
import {cloud} from "./cloud.ts";
import {directory} from "./connection.ts";

const filename=()=>randomBytes(24).toString("hex")+".mp4";
export async function saveFilm(bytes:Buffer){
  const dir=join(directory(),"films"),name=filename();
  await mkdir(dir,{recursive:true,mode:0o700});
  await writeFile(join(dir,name),bytes,{flag:"wx",mode:0o600});
  return "/films/"+name;
}

// Only the authenticated launcher can request a short-lived upload for one
// immutable video. The workspace's read/write credential never leaves Vercel.
export async function filmGrant(){
  const pathname="films/"+filename();
  const token=await generateClientTokenFromReadWriteToken({pathname,validUntil:Date.now()+30*60*1000,
    allowedContentTypes:["video/mp4"],maximumSizeInBytes:64000000,addRandomSuffix:false,allowOverwrite:false});
  return {pathname,token};
}

// The isolated client tab has no meeting session. Only the opaque film URL
// goes to it, just like an MVP preview. Serve media with native range seeking.
export async function serveFilm(req:IncomingMessage,res:ServerResponse,path:string){
  const match=/^\/films\/([a-f0-9]{48}\.mp4)$/.exec(path);
  const fail=(status:number)=>{res.writeHead(status);res.end();};
  if(!match || !["HEAD","GET"].includes(req.method||""))return fail(404);
  const range=req.headers.range;
  const spec=range && /^bytes=(\d*)-(\d*)$/.exec(range);
  if(range && (!spec || !(spec[1]||spec[2])))return fail(416);
  res.setHeader("Cache-Control","private, max-age=3600, immutable");
  res.setHeader("Content-Type","video/mp4");
  res.setHeader("Accept-Ranges","bytes");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","no-referrer");
  try{
    if(cloud){
      const blob=await get(path.slice(1),{access:"private",headers:range?{Range:range}:{}});
      if(!blob?.stream)return fail(404);
      const partial=blob.headers.get("content-range");
      if(partial)res.setHeader("Content-Range",partial);
      if(blob.headers.has("content-length"))res.setHeader("Content-Length",blob.headers.get("content-length")!);
      res.writeHead(partial?206:200);
      if(req.method==="HEAD"){await blob.stream.cancel();res.end();return;}
      await pipeline(blob.stream,res);
      return;
    }
    const file=join(directory(),"films",match[1]);
    const {size}=await stat(file);
    const start=spec?(spec[1]?Number(spec[1]):Math.max(0,size-Number(spec[2]))):0;
    const end=spec && spec[1] && spec[2]?Math.min(Number(spec[2]),size-1):size-1;
    if(start>end){res.setHeader("Content-Range","bytes */"+size);return fail(416);}
    if(spec)res.setHeader("Content-Range",`bytes ${start}-${end}/${size}`);
    res.setHeader("Content-Length",end-start+1);
    res.writeHead(spec?206:200);
    if(req.method==="HEAD"){res.end();return;}
    await pipeline(createReadStream(file,{start,end}),res);
  }catch(e){
    if(res.headersSent)res.destroy();
    else fail((e as NodeJS.ErrnoException).code==="ENOENT"?404:503);
  }
}
