import { WebSocket, WebSocketServer } from "ws";
import { Sales } from "../../src/sales.ts";
import { createMeetBotServer } from "../../src/server.ts";
import { once } from "node:events";

const speech = new WebSocketServer({host:"127.0.0.1",port:0});
await once(speech,"listening");
speech.on("connection",peer => {
  let detected = false;
  peer.on("message",(data,binary) => {
    if (!binary) {
      if (JSON.parse(data).type === "Finalize") peer.send(JSON.stringify({type:"Results",from_finalize:true}));
      return;
    }
    if (detected) return;
    let peak = 0;
    for (let i=0;i<data.length;i+=2) peak=Math.max(peak,Math.abs(data.readInt16LE(i)));
    if (peak < 250) return;
    detected = true;
    const sentences = ["Have you built a purchase approval workflow?", "We need a website to review resumes."];
    for (const [i,transcript] of sentences.entries()) peer.send(JSON.stringify({
      type:"Results", is_final:true,speech_final:true,start:i,duration:1,channel:{alternatives:[{transcript}]}
    }));
  });
});
let attempts = 0;
const store = new Sales(":memory:",async () => {
  if (!attempts++) throw Error("Simulated build interruption.");
  return {kind:"website",title:"Applicant inbox",description:"Review incoming applications.",fields:["Name"],steps:["Review"]};
},()=>true);
const server = createMeetBotServer(() => new WebSocket("ws://127.0.0.1:" + speech.address().port),store);
server.listen(0,"127.0.0.1");
await once(server,"listening");
console.log(server.address().port);
