// Exercise actual sandbox, encoding, Vercel client and range proxy. The object
// store is simulated. No network connection or live provider token is needed.
import assert from "node:assert/strict";
import {once} from "node:events";
import {createServer} from "node:http";
import {MockAgent,setGlobalDispatcher,getGlobalDispatcher} from "undici";
import {chromium} from "playwright";
import {publishFilm,renderFilm} from "../../connector/film.mjs";

process.env.MEET_BOT_CLOUD="1";
process.env.BLOB_READ_WRITE_TOKEN="vercel_blob_rw_teststore_synthetic";
const {filmGrant,serveFilm}=await import("../../src/film-store.ts");
const grant=await filmGrant();
const originalFetch=globalThis.fetch;
const previous=getGlobalDispatcher(),mock=new MockAgent();
mock.disableNetConnect();mock.enableNetConnect(/^127\.0\.0\.1:/);setGlobalDispatcher(mock);
let data,uploads=0;
const blobUrl="https://teststore.private.blob.vercel-storage.com/"+grant.pathname;
const server=createServer(async(req,res)=>{
  if(req.method!=="PUT")return serveFilm(req,res,req.url);
  assert.equal(req.headers.authorization,"Bearer "+grant.token);
  assert.equal(new URL(req.url,origin).searchParams.get("pathname"),grant.pathname);
  assert.equal(req.headers["x-vercel-blob-access"],"private");
  const chunks=[];
  for await(const chunk of req)chunks.push(chunk);
  data=Buffer.concat(chunks);uploads++;
  res.setHeader("Content-Type","application/json");
  res.end(JSON.stringify({url:blobUrl,pathname:grant.pathname,contentType:"video/mp4",downloadUrl:blobUrl,contentDisposition:"inline"}));
});
server.listen(0,"127.0.0.1");
await once(server,"listening");
const origin="http://127.0.0.1:"+server.address().port;
process.env.VERCEL_BLOB_API_URL=origin;
const mux=new URL("../../node_modules/mp4-muxer/build/mp4-muxer.js",import.meta.url).href;
try{
  const draft={title:"Test",body:"A moving shape",note:"Review?",seconds:5,code:`function draw(c,t){
    c.fillStyle="#142b55";c.fillRect(0,0,1280,720);
    c.fillStyle="orange";c.fillRect(100+160*t,220,165,169);
  }`};
  mock.get(new URL(blobUrl).origin).intercept({path:new URL(blobUrl).pathname,method:"GET",
    headers:{authorization:"Bearer "+process.env.BLOB_READ_WRITE_TOKEN,range:"bytes=0-31"}
  }).reply(()=>({statusCode:206,data:data.subarray(0,32),responseOptions:{headers:{
     "content-type":"video/mp4","content-length":"32","content-range":"bytes 0-31/"+data.length
  }}}));
  const result=await publishFilm(draft,{...grant,origin},{mux,client:import.meta.resolve("@vercel/blob/client")},chromium,async()=>{},originalFetch);
  assert.equal(result.film.video,"/"+grant.pathname);
  assert.equal(uploads,1);
  assert.equal(data.toString("ascii",4,8),"ftyp");
  assert.ok(!JSON.stringify(result).includes(grant.token));
  assert.ok(!JSON.stringify(result).includes("function draw"));
  console.log("PASS isolated render, MP4, scoped private upload, 206 playback");
  await assert.rejects(renderFilm(chromium,new URL(mux),{...draft,code:"function draw(c){c.fillRect(1,1,10,10)}"}),/Blank/);
  await assert.rejects(renderFilm(chromium,new URL(mux),{...draft,code:"function draw(c){while(true){}}"}),/timed out/);
  console.log("PASS blank and stalled generated code rejected");
}finally{setGlobalDispatcher(previous);await mock.close();server.close();}
