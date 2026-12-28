import {test} from "node:test";
import assert from "node:assert/strict";
import { Sales } from "../src/sales.ts";
import type {Meeting} from "../src/sales-analysis.ts";
import { hostedReport } from "../src/hosted-report.ts";
import {PDFDocument} from "pdf-lib";

test("A new function instance can append and retry a turn, close the meeting and export its PDF",async ()=>{
  const base = "/api/sales/meetings";
  const first = Sales.fromSnapshot();
  first.dispatch("POST",base,{title:"A fictional client",id:"x"});
  const second = Sales.fromSnapshot(JSON.parse(JSON.stringify(first.snapshot())));
  first.close();
  const turn = {id:"1",text:"We need a purchase approval workflow for ₹50,000."};
  second.dispatch("POST",base+"/x/turns",turn);
  const third = Sales.fromSnapshot(second.snapshot());
  second.close();
  third.dispatch("POST",base+"/x/turns",turn);
  const saved = third.dispatch("POST",base+"/x/end") as Meeting;
  third.close();
  assert.equal(saved.turns.length,1);
  assert.ok(saved.summary.length);
  const report = await PDFDocument.load(await hostedReport(saved,[],"https://example.org"));
  assert.equal(report.getTitle(),saved.title);
  assert.ok(report.getPageCount());
});
