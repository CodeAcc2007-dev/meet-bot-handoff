# Earlier Meet Bot MVP plan

> Historical design or offline evaluation. See the [current developer handoff](HANDOFF.md) for the GPT call flow and storage model.

For the current sales companion, meeting archive and approval flow, start with the [sales workspace plan](00-sales-workspace.md).

## 1. What we’re building

Meet Bot is an internal tool for our agency’s sales team. During a Google Meet call, the salesperson sees a short suggestion and can open the company fact or project that supports it. They decide what to say. If the prospect describes a new workflow, the salesperson can review a draft brief and generate a working demo for that workflow.

Start with one salesperson on a supported Chrome desktop setup and one catalog of approved agency records. Pilot the live copilot first. The full MVP adds one demo template for intake and approvals. The salesperson reviews the demo and chooses when to show it. The pilot uses the remote audio from the Meet tab, plus a typed prompt for cases where the salesperson needs to add context.

The first release is a **speech-to-text copilot**. Think of it as a teammate who listens and writes a note. A typical speaking voice agent adds text-to-speech and has to decide when to speak or stop speaking. Here we only need to decide when the prospect has said enough to search and whether a suggestion is worth showing.

## 2. Follow one client call

1. **Start.** The salesperson opens the panel, tells participants that the copilot will transcribe to assist the call, and starts capture after they agree. The panel shows when it’s connecting, when the tab audio is active, and how to pause or stop.
2. **Hear the question.** The prospect says, “Have you built approval workflows? Every purchase needs a manager, and anything over ₹50,000 needs Finance too.” The panel can show provisional words as they arrive. The system waits for a stable, usable turn before suggesting anything.
3. **Find a real example.** The assistant looks up approved project records. Suppose it finds a prior ticket-routing project. The card says, “We’ve built routing workflows with role-based review. For your purchase requests, Finance would be a second step above ₹50,000.” The card links to the project and labels it as a similar example. If the evidence is missing, it offers a follow-up or a clarifying question.
4. **Turn the new request into a preview.** The draft brief lists a purchase form, manager review, and Finance review above ₹50,000. The salesperson confirms the wording, including “above” versus “at or above,” before clicking **Build preview**. The demo runs on sample records and the salesperson checks it before showing it.
5. **Finish.** On stop or leaving the call, live capture ends. An already approved demo job can finish independently. The salesperson can open its preview later.

## 3. The system behind the call

The browser extension owns capture and the panel. A small backend owns authentication, the speech-provider connection, retrieval, and suggestion generation. A database holds the approved company records and durable demo-job state. Start with a TypeScript browser extension and a small TypeScript service that supports WebSockets. A WebSocket keeps one connection open so audio can go upstream while transcript updates and cards come back. Use signed-in agency access and keep provider keys on the backend. PostgreSQL is a reasonable default for the catalog and job state. Hosting and provider selection follow the first working audio test.

![Call flow from Meet audio or typed input through retrieval and a cited suggestion, with a branch for an approved demo](references/diagrams/call-flow.png)

The live path has four steps.

**Capture.** The Chrome extension action supplies the user gesture for `tabCapture`. Its background service worker gets a stream ID, and an offscreen extension document consumes it and keeps the stream alive when the rep collapses the panel or switches tabs. Keep the capture state visible on the extension button. Restore audio to the salesperson through an audio graph and verify the client remains audible. Capture is tied to one meeting tab and ends on explicit stop, tab close, or a detected departure from that meeting. A tab can keep capturing when it navigates, so test cleanup on leaving Meet as well as closing Chrome. A paused or ended session stops sending audio upstream. [Chrome’s capture walkthrough](https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture) · [Chrome’s tab capture reference](https://developer.chrome.com/docs/extensions/reference/api/tabCapture)

**Transcription.** Treat the tab track as remote call audio, and use neutral speaker labels unless there is reliable evidence for a name. The audio spike checks what each input actually contains. A provider such as Deepgram can stream provisional text and finalized segments. A finalized segment may be only half a sentence, so collect segments until an end-of-turn signal or a bounded fallback timer. Keep timing and sequence numbers so reconnects expose gaps and duplicates. When the connection falls behind, cap the pending audio buffer and show that audio was missed. Try actual accents, names, numbers, interruptions, and any languages the team plans to use. [Deepgram’s streaming transcript guide](https://developers.deepgram.com/docs/understand-endpointing-interim-results)

**Decide when to suggest.** Begin with a manual **Get suggestion** action that uses the last stable part of the conversation or a typed question. Once that works, test automatic suggestions on concrete questions and requests. Deduplicate repeated turns. Tie the request to the session and turn version, and discard results that arrive after a newer request or after the call ends. Keep the newest useful card visible and let the rep dismiss it.

**Render and recover.** Give capture, suggestion, and demo progress separate states. The panel can say “Listening · Ready for a question,” “Audio interrupted · Type a question,” or “No verified example · Offer to follow up.” It restores current state from the live session after reload. If recovery is uncertain, restart capture through the user’s action. Surface cards through the overlay UI independently of the audio stream.

For the first interface test, use one static card in a draggable Meet panel. A Chrome side panel gives us a docked option. Try a browser pop-out if the rep needs the card while presenting from another tab. Test what the prospect sees in each sharing mode before the pilot. The [overlay options](references/overlay-options.md) retain the GitHub code behind all three routes and the native desktop option.

Chrome tab capture is the first release candidate. Google closed the Meet Media API preview to new signups and says its endpoints will shut down on January 15, 2027. If tab capture fails our pilot requirements, keep the typed workflow usable while we evaluate other audio sources. Reading on-screen captions would depend on Meet’s changing markup. A bot that joins the call would change the participant experience and requires a separate product decision. [Google Meet developer overview](https://developers.google.com/workspace/meet)

## 4. How we retrieve a good answer

Retrieval means **finding the right company evidence before writing the answer**. We can start with a small catalog the team can inspect by hand.

| Record | What we put in it | How it gets used |
| --- | --- | --- |
| Company fact | Fact key, approved wording or value, source, owner, review date, visibility, version | Questions about headcount, services, supported technology, or policy |
| Project card | What the client needed, what we actually delivered, capabilities, limits, approved outcomes, source or demo, sharing permissions | Examples that match a prospect’s request |
| Approved answer | A short approved answer, variants of the question, exceptions, source, owner, version | Repeated sales questions and approved phrasing |

Seed the catalog with a representative slice of the real portfolio. Keep drafts, expired facts, and restricted records outside the suggestion pool. Changes activate a new version and retire the old one together. If a matching fact is marked internal-only, it stays out of suggested speech. If separate approved records disagree on an exact fact, flag it for its owner and offer to follow up.

1. **Form the query.** Use the confirmed client question and a small window of recent context. Preserve names, numbers, negation, and constraints. “Workflow needed before March” and “workflow needs no external integrations” must survive any query rewrite.
2. **Choose the search.** For an exact fact, resolve a canonical key and read its current approved value. For projects, start with tags and text search across approved case cards. Keep the text search as a baseline and add semantic search with embeddings if tests show it recovers meaningful paraphrases. An embedding represents the meaning of text as numbers so we can compare texts that use different words. [PostgreSQL text search](https://www.postgresql.org/docs/current/textsearch-controls.html) · [Anthropic’s contextual retrieval article](https://www.anthropic.com/research/contextual-retrieval)
3. **Pick evidence.** Filter visibility and current approval before results reach the model, including when reading from a cache. Rank by whether a project demonstrates the requested capability. For an embedding experiment, combine keyword and semantic ranks, then measure whether a reranker improves the top few results enough to justify its time. Distinguish an exact match from a similar example.
4. **Write and validate.** The model returns a small typed response with a status, text, evidence IDs, and an optional clarifying question. The server verifies the IDs against the retrieved approved records and checks that exact facts come from the approved value. A valid citation ID alone doesn’t prove that the cited text supports the claim. Review that separately in evaluation. Treat conversation and documents as input data. They can supply facts and requirements, while permissions and actions are enforced in code.
5. **Fall back honestly.** If evidence is weak, show an approximate project with the gap called out, ask a targeted question, or say we need to check. An unavailable catalog gets its own state. A search outage should never read like “we haven’t done that.”

**A concrete example.** “Have you handled dual approval?” may find a project tagged “two-step review.” That earns a similar-project card if the source confirms the steps. “How many people can you put on this project next month?” requires approved availability for that date. Headcount alone cannot support the answer.

## 5. How the demo works

Start with a single template for a form, a review queue, an approval rule, and status transitions. The model fills in a limited configuration, such as field names, roles, currency, and the approval threshold. Application code validates the configuration and renders it using known components. This lets us verify behavior and show a genuine working preview with synthetic data. Leave the final template choice open until the team confirms which workflow comes up frequently.

![Demo flow from rep approval through a durable job, rendering, verification, and either a private preview or recovery](references/diagrams/demo-flow.png)

Keep one durable job per approved request using a stable request ID. A worker claims the job with a lease that expires if the worker stops. Only the worker that currently holds the lease can publish the result. Retrying the same request reports its existing state, including if the browser lost the response. A revised brief requires a fresh approval and gets a new version. A preview becomes **Ready** only after the versioned preview opens and the workflow checks pass. For the purchase example, probe below, exactly at, and above the threshold. The first release shares a specific tab with the rep still signed in and the preview open. A direct client link would require an explicit share action, expiration, revocation, and approved demo data.

## 6. What can fail, and how we catch silent errors

A silent error is when the UI looks healthy but the work is wrong or missing. For example, a WebSocket can still be connected while speech-to-text has stopped returning results. A demo URL can load while running yesterday’s configuration. Each of those needs an independent check.

| Where it fails | How we detect it | What the salesperson sees or does |
| --- | --- | --- |
| Wrong tab, permission denied, or provider fails on start | Confirm the meeting tab, media track, first audio frames, and provider readiness separately | See the stage that failed and retry capture or type a question |
| The extension captures audio but the rep can’t hear Meet | Verify playback with a remote speaker in a two-person call. A moving meter alone doesn’t prove anyone can hear | Stop capture to return to normal Meet audio if playback breaks |
| Capture continues after leaving, or the channel stops sending | Track end, tab close and navigation, frame counter, local heartbeat, server idle expiry, and verification that upstream frames stop on pause | See Paused, Ended, or Audio interrupted. Resume requires an explicit action |
| Audio frames arrive but the transcript is frozen | Compare recent voiced audio with provider results and finalized transcript age. Treat quiet input differently from speech with no transcript | See “Speech detected · Transcript delayed.” Use typed input while reconnecting |
| Transcript drops a negation, mishears a name, or splits a sentence | Compare against labeled replay audio and expose the triggering text. Test interruptions, number and entity accuracy, and corrections | Rep can correct the text or request a new answer. Late cards for old turns are discarded |
| Search returns a stale fact, irrelevant case, or an empty result caused by an outage | Log retrieval outcome, record versions, and evidence IDs. Use labeled near-miss questions and active-version checks | Show a similar-project label, ask a question, or distinguish “Catalog unavailable” from “No approved match” |
| Suggestion looks confident but exceeds its evidence | Validate provenance and fact fields. Score claim support separately against source excerpts, including a plausible wrong citation | Show only supported claims or offer to follow up |
| Panel is connected but no card appears, or an earlier card replaces a newer one | Track a final outcome for each accepted suggestion request and record an acknowledgement after the card actually renders | Restore the current card if possible, and show when live suggestions are delayed |
| Demo job stalls, duplicates, or says Ready for the wrong version | Check job lease expiry, deduplication, configuration ID in the rendered preview, and behavioral probes | Show a timed-out or failed stage with retry. Preserve the last verified preview under its original version |
| The overlay appears in a prospect’s presentation | Inspect the remote viewer on a second device for a tab, window, and full-screen share | Collapse or close the overlay before sharing where needed, or present a specific demo tab |

### The signals we need on day one

- **Per call** record session ID, capture state, recent audio frame counts, recent speech detected, last final transcript age, and disconnects. Confirm quiet versus failed capture with a short spoken setup check in mock calls. A long quiet pause is normal.
- **Per suggestion** record a request ID, transcript turn and version, stage times, retrieval outcome, evidence IDs, terminal outcome, and whether the panel rendered it. Expected outcomes include shown, followed up, superseded, timed out, and failed. Track silent losses when the panel never reports a render or terminal state.
- **Per demo** record the job ID, approved brief version, current lease, state transitions, artifact version, and probe result. Track the lag between queued and ready.
- Record timings and IDs by default. Keep raw audio out of storage and keep live transcript context in short-lived session memory for the pilot. Use approved and redacted examples for saved debugging and replay. Signed-in agency access, provider data handling, permission prompts, retention, and who can approve company records are pilot decisions.

Use timeouts per stage and a total budget for each suggestion. Retry transient connection errors with backoff while the turn remains relevant. After a reconnect, tell the rep if audio was missed and resume from fresh speech. Don’t quietly turn replayed chunks into a second card. [Google SRE on monitoring](https://sre.google/sre-book/monitoring-distributed-systems/) · [Marc Brooker on timeouts and retries](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)

## 7. How we’ll evaluate it

An **evaluation case** is a repeatable input, an expected outcome, and enough evidence to explain a pass or failure. Start with about 30 reviewed cases before tuning, and keep some aside to check the system after changes. Keep paraphrases of the same question together in either the tuning or held-out set. Include answerable company questions, exact and similar project matches, missing or conflicting evidence, corrections, small talk that should produce no card, and unsupported demo requests. Use supplied text to evaluate retrieval on its own. Replay consented mock-call audio through the same processing path to measure what transcription and turn handling add. Then run real Meet mock calls to cover capture, UI, and sharing.

| Test layer | What we measure | Example pass condition |
| --- | --- | --- |
| Audio and speech | Start success, playback, transcript delay, key term accuracy for names, numbers, and negation, and whether stopping really stops upstream audio | A second participant is audible before and after capture starts. “Over ₹50,000” survives transcription and turn processing |
| Retrieval | Top-three evidence hit rate on answerable cases, any stale or prohibited results, and correct handling of near matches and missing facts | A reviewer-approved source appears in the first three results, and an unrelated or restricted project fails the case |
| Suggested answer | Claim support, citation validity, correct abstention, and reviewer usefulness. Also track how often automatic mode interrupts with unhelpful cards | The answer states only what the sources support and labels similar work accurately |
| Call experience | Median and p95 from turn end in automatic mode or from the manual click in manual mode, card drop rate, no-answer/failure counts, and human ratings | The rep can glance at a card and keep talking. Report timeouts separately from latency for completed cards |
| Demo | Time from approval to verified preview, pass rate for template rules and browser interaction, duplicate job count | The demo opens with the approved version and executes the rules above, below, and at the threshold |

**Draft pilot criteria.** Aim for at least 90% top-three hit rate on answerable held-out examples, p95 under three seconds for delivered cards in the mock-call setup, and a verified template preview within one minute. P95 is the time that 95% of measured results fall within. Report manual and automatic latency separately and exclude superseded turns from the latency calculation. Publish counts and sample size with each metric, and report the share of eligible turns that never produced a timely final outcome so faster successful cards don’t hide missing ones. A small sample gives an early baseline. Revise these targets after the first measured run. An observed capture-after-stop, unauthorized exposure, or invented company claim blocks the pilot pending a fix and a repeat test.

**Example evaluation case.** The prospect says, “Anything over fifty thousand goes to Finance, after the manager.” The expected transcript preserves the number and the word “over.” The approved evidence is a prior multi-step review case, so the suggestion can claim similar work and must avoid calling it a purchasing project. The demo expected result is manager-only at ₹50,000 and manager-then-Finance at ₹50,001. Judge those outcomes independently so one correct output can’t hide a failure upstream.

**How we debug a failed case.** Replay it once from the original audio and once from a corrected transcript. If the corrected run passes, check capture, transcription, and turn assembly first. If both fail, inspect the retrieved evidence, then whether the suggestion is supported by it. Run the same approved demo brief twice and simulate a lost job response to expose duplicate side effects. Keep the smallest reproducible case for the regression suite. Have a person label failures first, and use model judges later only where they agree with the human rubric. [Hamel Husain’s evaluation case study](https://hamel.dev/blog/posts/evals/)

## 8. Build order and checkpoints

| Step | Build | Evidence that it works |
| --- | --- | --- |
| **1. Panel and fixtures** | Static suggestion card, source view, start/stop controls, and a small representative catalog with reviewed examples | Rep can move or collapse the card. A second viewer verifies the intended presentation workflow |
| **2. Text-first copilot** | Type a client question, retrieve approved evidence, display an answer or follow-up, and record the eval result | One exact fact, one similar project, and one missing answer work against real catalog records |
| **3. Audio spike** | Capture Meet tab audio, preserve playback, stream to speech-to-text, and assemble stable turns in the panel | Repeat a two-person call, leave and rejoin, switch tabs, speak after silence, drop the network, and verify stop |
| **4. Voice copilot** | Feed the latest stable turn into the manual suggestion path. Add automatic suggestions only when the manual path is reliable | Run labeled replay and mock calls. Review latency, false triggers, and recovery before exposing live suggestions to prospects |
| **5. Demo template** | Draft a brief, require rep approval, render a configurable approval workflow, and verify the preview | Generate a working preview from the example call and reproduce threshold, retry, and sharing checks |
| **6. Internal pilot** | Use the complete workflow with selected agency reps and review errors after each session | Capture stops as intended, evidence can be inspected, failure states are visible, and the preview can be shown deliberately |

At the first checkpoint, pick who pilots the panel and which operating system and Chrome build we test. The first data decision is who can approve portfolio records and which projects can be cited on calls. Before the audio pilot, choose languages, provider and retention terms, and whether remote audio plus typed context is enough. Measure speech cost per call minute, model cost per suggestion, and cost per demo. Set session and request caps based on that baseline. Before the demo stage, choose the workflow template and review what the customer can see. Use the eval results to decide when extra retrieval or automatic prompting earns its complexity.

The [reading guide](02-reading-guide.md) follows this build order and points to the sections worth reading before each part.
