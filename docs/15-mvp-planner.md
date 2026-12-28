# How Meet Bot plans a working demo

The client’s conversation sets the scope. A project with similar keywords has no say in the plan. The salesperson sees a short proposed outcome, can expand the full brief and can change it before approving a build.

[Rehearse a homepage or automation and optionally research a public site](22-deal-previews.md)

## 1. During a call

1. With consent, check **Plan MVP automatically** at call setup to draft a plan when Meet Bot detects a new build proposal. Otherwise use **Plan with GPT** under a proposal or **More controls → Plan MVP with GPT** during the call. A saved meeting also has a planning option in the extension’s Codex review window.
2. Read the outcome. If GPT asks a question, get an answer from the buyer before continuing. A salesperson can also choose **Change** and write a brief.
3. Expand **Full brief** for the workflow, priorities, proposed interactions, dependencies, design direction and acceptance checks. The reference title appears here if a past example was supplied. Open **Build instructions** for the fixed delivery rules.
4. Use **Approve**, **Change** or **Later**. Approving sends the reviewed brief and fixed instructions to Codex. Anyone with the resulting preview link can access it. Keep the demo fictional.
5. If the conversation has moved on, refresh the plan or explicitly keep the current scope after checking the new discussion. A changed proposal replaces the old candidate. A withdrawn one cannot be submitted.

## 2. How features earn their place

| Priority | What the reviewer should expect |
| --- | --- |
| Build first | A client goal people can complete from input through a meaningful outcome. Client constraints, corrections and who makes each decision matter. |
| Supporting interactions | Useful refinements to the same task. These are proposals for review. |
| Simulate now | An external step with labelled sample data that changes the next screen or the underlying demo state. |
| Leave for implementation | Live services, persistent data or work the buyer explicitly deferred. |
| Exclude | Rejected scope that should stay out of the build. |

For example, a buyer can import offers from a sample inbox, compare prices, see why a bid missed a deadline and record an override. The production mailbox connection waits for credentials. The preview uses local in-memory state and resets on reload.

## 3. When an older project may enter

The planner does not consume coaching suggestions, prior search history, linked project history, credentials or past demos. Saved-call reviewers can explicitly include public website research for the current plan. It reads the saved turns in order with speaker roles. It may supply one current, approved example when an identified client requests the same product or a particular feature. A short explicit follow-up can refer to the immediately preceding example. Mentioning a similar industry, pitching an example on the agency side or declining it does not authorize retrieval.

Use named group captions when speaker identity matters. Mixed audio alone cannot authorize a historical lookup. Ambiguous names, unavailable examples and unrecognized phrasing can leave the plan without a reference. Ask the client to explain the behavior they want.

## 4. Data and limits

Planning is optional. It sends the saved conversation to GPT after removing speaker labels and common contact or credential patterns. Free-form speech can still contain sensitive details. Obtain consent first. The proposal is separate from the live coaching request, which retains its own knowledge retrieval rules.

The server reads a meeting snapshot, processes older turns in chronological batches and compresses earlier decisions when needed. The last batch is used with the running summary. Up to 12 batches of roughly 17,500 bytes each are accepted. Larger calls stop with an explanation. Summaries can lose detail. Confirm quantities, access rules and corrections before approval.

A plan can contain up to nine features. Each feature must cite a real turn internally. Source checks catch missing turns, unassigned suggestions and unsupported agency proposals. They cannot prove that a paraphrase is correct. The brief is capped at 4,800 characters before fixed instructions. The launcher expects one offline HTML demo, no live services or credentials. It can exercise a primary interaction and check layout. It cannot certify every business rule.

## 5. Validation on 22 December 2026

[Read the six calls and the exact prompts prepared for Codex](16-mvp-sample-prompts.md)

Six fictional calls used live GPT-5.4 mini. Five produced detailed briefs and one returned a clarification. The short calls took 4.8–6.2 seconds on the second pass. The 141-turn call took 11.2 seconds. Earlier runs included two responses around 25 seconds. Actual planning time varies.

The shared usage ledger increased from $0.151737 to $0.175445 over 11 planning runs, a difference of $0.023708 against the $10 cap. This includes the first five trials, their reruns and the longer call. It measures planning only.

| Call | Decision checked |
| --- | --- |
| Hotel purchasing | Compare offers by deadline and rupee price, explain rejection and allow a reasoned override. Simulate the inbox. Keep out the previous supplier project. |
| Repair dispatch | Show skills, workload and sample travel times. Keep the dispatch decision manual. |
| Rental bike inspection | Reuse only the requested review step from Proofit. Mechanics correct damage notes. Supervisors view the final list. |
| Unclear portal | Ask whether buyers or salespeople will use the portal. Withhold the build brief. |
| Hindi and English admissions call | Enforce 20 seats, prevent duplicates and handle waiting lists after cancellations. Leave payments out. |
| Museum booking | Preserve the opening members-only rule, apply the change from 12 to 8 seats and allow the coordinator to undo a booking. Ignore unrelated purchasing. |

The first pass deferred an entire mailbox workflow and introduced an extra supervisor approval. The revised instructions require visible simulated behavior and preserve read-only roles. Review the generated plan even when the feature list looks right.

The Chromium and Firefox extension checks used deterministic model responses and isolated profiles. Chromium exercised editing, explicit approval, a fake native host, automatic group planning and stale-plan handling. Firefox exercised saved-call planning, including the named reference. No new Codex Cloud job or production rollout was part of the planner test.

To run local checks, use `npm run check`, `npm test`, `npm run build:extensions`, `node test/browser/check.mjs` and `node test/browser/firefox-extension.mjs` with the required drivers. The optional `scripts/check-mvp-planner.mjs --live` uses the paid provider and requires the configured shared budget. Keep the server and extension versions together.
