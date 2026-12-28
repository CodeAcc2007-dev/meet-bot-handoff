import assert from "node:assert/strict";
import { test } from "node:test";
import { suggest } from "../src/suggestions.ts";

const cases = [
  {
    name: "exact service question",
    question: "Does your agency offer workflow automation?",
    kind: "answer",
    evidenceId: "alphacode-applied-ai",
  },
  {
    name: "related work with a qualification",
    question: "Have you built an approval workflow in SAP?",
    kind: "similar_project",
    evidenceId: "alphacode-shapotools",
  },
  {
    name: "the panel’s example wording also finds the related project",
    question: "Have we built a two-step approval flow?",
    kind: "similar_project",
    evidenceId: "alphacode-shapotools",
  },
  {
    name: "another portfolio example",
    question: "Have you delivered an enquiry form?",
    kind: "similar_project",
    evidenceId: "alphacode-proofit",
  },
  {
    name: "exact number missing",
    question: "How many employees do you have?",
    kind: "follow_up",
  },
  {
    name: "extra unsupported condition on a known service",
    question: "Do you offer workflow automation with a guaranteed one-day launch?",
    kind: "follow_up",
  },
  {
    name: "closely ranked portfolio evidence",
    question: "Have you built an approval workflow and enquiry form together?",
    kind: "follow_up",
  },
  {
    name: "negation could reverse the match",
    question: "Have you built anything without an approval workflow?",
    kind: "follow_up",
  },
  {
    name: "unrelated request",
    question: "Do you provide semiconductors?",
    kind: "follow_up",
  },
] as const;

for (const item of cases) {
  test(item.name, () => {
    const result = suggest(item.question);
    assert.equal(result.kind, item.kind);
    assert.deepEqual(result.evidence.map(({ id }) => id), "evidenceId" in item ? [item.evidenceId] : []);
    if (result.kind === "similar_project") {
      assert.match(result.text, /related example/);
    }
  });
}
