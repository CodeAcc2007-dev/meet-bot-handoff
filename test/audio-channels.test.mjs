import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

test("audio worklet interleaves tab then mic, substituting silence for a disconnected source",()=>{
  let Encoder;
  runInNewContext(readFileSync(new URL("../extension/pcm-worklet.js",import.meta.url),"utf8"),{
    AudioWorkletProcessor:class {port={}}, registerProcessor:(_,type)=>{Encoder=type;}
  });
  const encoder=new Encoder({processorOptions:{channels:2}});
  let packet;
  encoder.port.postMessage=data=>{packet=new Int16Array(data);};
  const samples=new Float32Array(800).fill(1);
  encoder.process([[samples],[samples.map(v=>-v)]]);
  assert.equal(packet,undefined);
  encoder.process([[],[samples]]);
  assert.equal(packet.length,3200);
  assert.deepEqual([...packet.slice(1598,1602)],[32767,-32768,0,32767]);
  const messages=[];
  encoder.port.postMessage=message=>messages.push(message);
  encoder.process([[samples],[samples.map(v=>-v)]]);
  encoder.port.onmessage({data:"flush"});
  encoder.port.onmessage({data:"flush"});
  assert.equal(messages.length,2);
  assert.equal(messages[0].byteLength,3200);
  assert.deepEqual([...new Int16Array(messages[0]).slice(-2)],[32767,-32768]);
  assert.equal(messages[1],"flushed");
  assert.equal(encoder.process([[samples]]),false);
});
