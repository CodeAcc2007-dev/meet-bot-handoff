import { projects, workflowAutomation } from "./catalog.ts";
import type { Evidence } from "./catalog.ts";

export const maxQuestionLength = 500;

export type Suggestion = {details?:string[]} & (
  | { kind: "answer" | "similar_project"; text: string; evidence: [Evidence] }
  | { kind: "follow_up"; text: string; evidence: [] });

const directWorkflowService =
  /^(?:(?:do you|do we|does (?:your|the|our) agency) (?:offer|provide|do) (?:internal )?workflow automation|(?:is )?workflow automation (?:available|a service))(?: (?:as a service|for internal business processes))?$/;
const projectQuestion =
  /\b(?:have (?:you|we) (?:built|done|delivered|worked on)|case stud(?:y|ies)|(?:an? )?example(?:s)? of|past projects?|portfolio)\b/;
const negatedCapability = /\b(?:without|except|exclude|excluding|must not|do not|don t|no)\b/;

function normalize(question: string) {
  return question.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function suggest(question: string): Suggestion {
  const query = normalize(question);

  if (directWorkflowService.test(query)) {
    return {
      kind: "answer",
      text: workflowAutomation.excerpt,
      evidence: [workflowAutomation],
    };
  }

  if (projectQuestion.test(query) && !negatedCapability.test(query)) {
    const ranked = projects
      .map((project) => ({
        evidence: project.evidence,
        matches: project.capabilities.filter((aliases) =>
          aliases.some((alias) => ` ${query} `.includes(` ${alias} `)),
        ).length,
      }))
      .filter((project) => project.matches > 0)
      .sort((left, right) => right.matches - left.matches);

    const best = ranked[0];
    if (best && best.matches > (ranked[1]?.matches ?? 0)) {
      return {
        kind: "similar_project",
        text: `${best.evidence.excerpt} Use it as a related example and confirm the prospect’s exact requirements separately.`,
        evidence: [best.evidence],
      };
    }
  }

  return {
    kind: "follow_up",
    text: "I couldn’t verify that from AlphaCode AI’s public information. I’ll check and follow up.",
    evidence: [],
  };
}
