import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { analyze, initialKnowledge } from "../src/sales-analysis.ts";
import type { Knowledge, Meeting } from "../src/sales-analysis.ts";
interface Scenario { case: string; text: string; cue: string; speaker?: string; propose?: boolean }
const scenarios: Scenario[] = JSON.parse(readFileSync(new URL("../fixtures/sales-eval.json", import.meta.url), "utf8"));
const sources: Knowledge[] = [...initialKnowledge,
  { id:"demo:fixture", kind:"demo", title:"Candidate intake", body:"Candidate intake: Review fictional applicants.", url:"/#demo/fixture" },
  { id:"weekend", title:"Weekend support", body:"Our support desk handles weekend phone calls.", url:"" },
];
test("labeled sales retrieval and proposal evaluation", t => {
  const failures: string[] = [];
  let correctCues = 0, correctProposals = 0;
  for (const row of scenarios) {
    const turn = { id:"1", text:row.text, speaker:row.speaker ?? "Prospect", start:0 };
    const meeting: Meeting = { id:"eval", title:row.case, createdAt:"", endedAt:null, turns:[turn], actions:[], suggestions:[], summary:[] };
    analyze(meeting, turn, sources);
    const advice = meeting.suggestions[0];
    const cue = !advice ? "quiet" : advice.source?.id ?? (/verified answer/.test(advice.text) ? "verify" : "followup");
    const proposed = meeting.actions.length > 0;
    if (cue === row.cue) correctCues++; else failures.push(`${row.case} cue: expected ${row.cue}, received ${cue}`);
    if (proposed === Boolean(row.propose)) correctProposals++; else failures.push(`${row.case} proposal: expected ${Boolean(row.propose)}, received ${proposed}`);
  }
  t.diagnostic(`Cue disposition/source ${correctCues}/${scenarios.length}; build proposal ${correctProposals}/${scenarios.length}.`);
  assert.deepEqual(failures, []);
});
