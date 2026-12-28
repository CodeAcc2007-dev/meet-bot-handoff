# Taking over Meet Bot

**Start with the [0.24.0 setup](OPERATIONS.md), [architecture](ARCHITECTURE.md) and [release evidence](VERIFICATION.md).** This document preserves earlier delivery decisions, results, requests and pending items. A check mark here describes the release in its section.

**Hosted demo** · [Presenting, creating slides and animating during calls](16-live-presentation.md). This supersedes the earlier three-step Studio instructions.

The private pitch test uses the 0.22.0 extensions. See [Codex Cloud motion and meeting recaps](16-live-presentation.md#how-generation-works). See the [slide design matrix, research controls and proposed architecture](20-design-matrix.md). See [the five project guides and six prepared slides](19-project-sources.md). Read the [RFQ walkthrough and call checks](17-rfq-and-call-quality.md) before a mixed-language call. No Meet Bot login is needed for the local website or extensions. Start with the [pitch test guide](14-pitch-test.md) or the [general setup guide](../README.md). Earlier plans describe past iterations. This guide describes the browser product.

## Delivery checklist

- [x] Manual meetings with a local date, start and end time, optional Meet link and project. Use Calendar to link a recorded call after the appointment.
- [x] Project removal with confirmation. Keep conversations, recordings and appointments unlinked. Remove project-only data, including approved sales examples and saved access details.
- [x] Open the compact master from Presentation without creating a record. Rehearsal shortcuts are removed from the workspace.

**Hosted release · 24 December 2026.** Use the latest ZIP from the hosted workspace for Codex previews. The separate **Local pitch** package uses a different address. After finishing the current call, replace the files in the unpacked Chromium folder and reload the extension. In Firefox, load the new ZIP as a temporary add-on. Refresh Meet and start a new call. Check for **GPT suggestion** after a sales question. **Hi** or **Ready** only confirms the voice check.

**Optional agency access.** Slides, saved films, caption coaching and MVP planning work in an isolated demo without sign-in. Each new explainer uses fresh Canvas code written by Codex Cloud. The hosted extension needs the updated desktop launcher, its paired agency workspace and working private video storage. Direct submission to the agency Codex subscription requires its installed launcher. See [automatic access](04-codex-connector.md#automatic-access-on-the-paired-computer) for setup and removal.

**Previous release checks for 0.14.1.** TypeScript and 122 tests passed. A simulated Chromium call covered approval and continuing coaching. Both downloaded ZIPs matched the staged files. In a clean Chromium profile with the installed native host registration, the real launcher responded, the addresses matched and the temporary session resumed. Chrome opened the hosted calendar and all ten slide entries. Both audience videos started at 1080p. The hosted PowerPoint matched the approved file byte for byte. This release check stopped before sending any new cloud job. A live multi-device call remains untested.

Checked boxes mean the feature exists in source or the named check passed. Open boxes describe unfinished work or a check that still needs to pass.

### What the sales team asked for

The goal is to help a salesperson answer a prospect, show relevant work and leave the call with an agreed next step. These requirements came from the initial brief, voice notes and follow-up discussion. The private recordings and messages stay in the agency workspace.

- [x] Show one English talking point over Meet, even for Hinglish input, without asking the rep to select transcript text.
- [x] Surface relevant agency work and company facts. For example, a supplier comparison can lead to the Opro Maldives case study.
- [x] When there is no suitable example, let the rep review a proposed prototype, start it during the call and see progress while the conversation continues.
- [x] Use the paired ChatGPT subscription for Codex Cloud builds. Keep API template previews available as a separate option.
- [x] **Demo delivery.** Retrieve a self-contained Codex demo, check the file and test its unlisted Vercel link at desktop and phone widths, then show it on the call, meeting record and linked project. Review every demo before sharing.
- [x] [Prospect details and call context](11-prospect-context.md). Store one optional contact per project. Let the rep approve company, role and buyer priority per call. Exclude name, phone and email fields from live coaching.
- [ ] **Generation settings.** Decide which materials can be drafted automatically and which start manually. Add the agreed setting. Keep explicit approval for sending a build brief until that decision changes.
- [ ] **Presentations and animation.** Support one evolving sales deck and animated explanations of technical products, including workflows beyond websites and apps. Editable PowerPoint and client presentation are available. The [private pitch package](14-pitch-test.md) includes the compact master, both videos and the Studio drawer. See [the design checklist](#presentations-and-animation).

### During a meeting

- [x] Separate agency, client and unassigned speakers in [Group call](07-group-calls.md). Use one recorder with English Meet captions. Keep speaker labels in the record and PDF. Test 2+2, 2+3, 3+2 and 3+3 with simulated conversations.
- [ ] Repeat the [acceptance script](07-group-calls.md#acceptance-script-for-a-real-call) on live Meet calls with real people, interruptions and late arrivals. Compare decisions and timing to an observer’s notes.
- [x] Package Chromium and Firefox extensions with a movable, collapsible, light frosted overlay near the camera and a separate companion window.
- [x] Capture Chromium tab audio plus the rep’s optional microphone through Deepgram. Warn that Meet mute does not mute the extension microphone. Firefox reads visible Meet captions.
- [x] Respond to either speaker’s voice check with **Ready** or **Hi**. This checks transcript capture and sync independently of GPT.
- [x] Save finalized speech with timestamps, queue interrupted writes, show capture or sync errors and avoid duplicate turns on retry.
- [x] Evaluate relevant turns with GPT-5.4 mini, including the rep’s speech. Skip filler and meeting controls. Use recent conversation and agency facts. Keep the voice check local.
- [x] Support **Ask GPT**, save automatic replies against their turns, ignore late replies in the overlay and flag failed requests without stopping transcription.
- [x] Let the rep review a separate coaching request and its optional supporting excerpt. Keep the API key server-side and share a $10 application budget across suggestions, coaching and API previews.
- [x] Detect supported Meet exit screens and tab closure. Keep a manual stop and an end-meeting control for interrupted sessions.
- [ ] Verify both voices, exit detection and reconnection in a real two-person call. Mixed audio does not reliably identify the speaker.
- [ ] Verify the remote participant’s view in each sharing mode. Share a separate demo tab for now. Sharing the Meet tab or full screen can reveal the overlay.

See [capture and overlay](../extension/content.js), [GPT context](../src/live-suggestions.ts), [provider requests](../src/sales-openai.ts) and [retry tests](../test/extension-sync.test.ts).

### Building a demo

- [x] [Website and automation rehearsals](22-deal-previews.md) in the local 0.23.0 source and browser packages. The saved-call reviewer offers public domain or design category research. Cloud submission remains a separate approval.
- [ ] Verify the new structured outputs and public lookup with a live provider, then check the hosted release on a consented call.

- [x] [Plan an MVP from the conversation](15-mvp-planner.md) with client-requested references only. Version 0.15.0 has been tested locally against six synthetic calls, including live GPT planning.
- [x] Release the planner endpoint and 0.15.0 extension packages together. Both production downloads matched the packaged files. TypeScript and all 127 tests passed.
- [ ] Verify a planned prompt on a real consented call.

- [x] Show what Codex will build and what will be sent. Offer **Approve**, **Change** and **Later** in the overlay. Resume an unsent draft during the same call or withdraw it.
- [x] Pass the approved brief to the paired Linux launcher. Check the signed-in account, track the cloud thread and avoid resubmitting an uncertain job automatically.
- [x] Continue transcription and suggestions while a build runs. Reopen the saved meeting to check the latest proposal.
- [x] Open a separate interactive preview for an approved API template. Website, board and workflow previews use sample data. These workspace previews are distinct from Codex deliverables.
- [x] Sync build stages and the verified link across signed-in views. Open, copy or revoke the link. A withdrawn requirement invalidates the URL.
- [x] Submit a fictional brief from a simulated Meet tab through the paired launcher and verify the actual hosted interaction. Exercise a meeting ending before delivery in an isolated browser test.
- [x] Verify the corrected SVG delivery checks against three real cloud outputs. Replay the last output through the hosted overlay and open the same preview from a signed-out browser. [Delivery test notes](04-codex-connector.md#verification)
- [x] [Verify a fresh planner brief through Codex Cloud and open the resulting link from the overlay](04-codex-connector.md#verification). The 22 December test took 5 minutes 14 seconds from approval to the link.
- [ ] Check a two-person Meet with a second physical device and confirm what the remote participant sees.
- [ ] Add design and scenario-specific quality checks. Multi-file projects, backends and standalone deployments remain outside this release.

See [the connector walkthrough](04-codex-connector.md) and [launcher tests](../test/codex-connector.test.ts).

### Projects, meetings and agency knowledge

- [x] Open on project cards with covers, left navigation, per-account pins and newest linked activity first. Keep the build queue off the dashboard.
- [x] Edit the company, project description, stage, repository and deployment links. Store optional project logins in a passphrase-protected vault.
- [x] Show requirements, agreed decisions and checkable tasks above project history. Link items to their source and keep task completion after refresh.
- [x] Combine linked Meet calls, grouped WhatsApp chats and voice notes in one newest-first timeline. Mark each source and open its details. Keep developer chat out of project history.
- [x] Add a grouped WhatsApp conversation, edit recording notes and link or move a meeting. After a call, choose a new or existing project. Confirm before deleting a finished test record.
- [x] Open meeting summaries, decisions, suggestions, demo briefs and full transcripts. Export meeting PDFs and distinguish imported recording notes from verbatim transcripts.
- [x] Browse past and upcoming meetings by month or list, join Meet from an event and link saved calls. Standalone calls appear even without linked events.
- [x] Maintain agency facts and case studies in Knowledge. Ready API demos can inform suggestions within their own meeting.
- [x] Open without a Meet Bot sign-in form. Paired machines can access the agency workspace. Unpaired visitors get isolated demo records and local drafts.
- [x] [Sync the primary Google Calendar](12-google-calendar.md) read-only for the next 30 days. Encrypt hosted OAuth data and schedule snapshots. Refresh automatically, show stale data warnings and support manual sync and disconnect.
- [x] Link an upcoming event to an existing project, move or unlink it, and join Meet from either view. Keep saved calls separate.
- [ ] Register the agency Google web client, grant consent and verify live events, including a reschedule, cancellation, a second device and an unattended scheduled sync. Google responses in the automated tests are simulated.
- [x] [Review completed project evidence](08-project-intelligence.md) and check the selected excerpt in Knowledge. Pause reuse when notes change or a completed task reopens.
- [x] Show project progress with linked decisions and tasks. Include structured WhatsApp and recording notes in automatic planning decisions. Preserve manual stages.
- [x] [Check English and Roman Hinglish sales conversations](10-conversations.md) with fictional examples. Keep tentative ideas in review notes, preserve topic changes and separate each buyer’s replies.
- [ ] Evaluate real prospect phrasing, Hindi and mixed-language queries against approved examples. Track misses, irrelevant citations and ungrounded claims separately.
- [x] [Draft project updates](09-project-updates.md) from linked calls, recordings and WhatsApp notes. Compare dated sources, resolve flagged conflicts and approve the selected scope and editable summary together.
- [ ] Evaluate indirect changes, conflicting owners and dates, and Hindi-English conversations on a reviewed sample. Track false agreements and missed withdrawals separately.

See [project history tests](../test/browser/history.mjs), [workspace tests](../test/browser/sales-workspace.mjs) and [calendar tests](../test/calendar.test.ts).

### Presentations and animation

- [x] The local Presentation sidebar and Master PPT open the twelve-page master. The OKNO and NHB tours play on pages 8 and 10. The original PowerPoint with speaker notes and agency data remain private. The public workshop meeting has its own copy.

- [x] [Add a slide or a prompt-specific animation from the live overlay](16-live-presentation.md). The new page goes to the end of that meeting’s deck. Keep the audience on the current slide until **Show selected**.
- [x] Protect against repeated saves and append to the latest slide order. Reject outdated sources and additions to ended meetings.

- [x] Document the workflow in the [presentation handoff](05-presentation-handoff.md).
- [x] Provide a four-slide supplier selection rehearsal and require the rep to choose the design before saving a meeting deck.
- [ ] Review the rehearsal with a sales rep on a live Meet. Check the remote viewer and Microsoft PowerPoint rendering.
- [x] During a call, suggest a relevant case slide alongside the current slide. Avoid duplicates and keep the current client slide fixed.
- [x] Show the next slide and a short talking point privately. Let the rep add, reorder, skip and advance slides.
- [x] Export an editable PowerPoint deck. Confirm that private notes, raw transcript and draft slides stay out of the client view.
- [x] Local change on 19 December 2026. Keep one fixed starter for new meetings. Keep the sample quotes in rehearsal and allow only rep-selected case inserts.
- [x] Integrate the ten-slide AlphaCode compact master with OKNO and NHB films. Use editable per-meeting copies and a separate audience tab.
- [x] Add the private slide and video drawer with a reviewed brief, editable preview, explicit insert and separate show step. GPT returns a drawing and keyframes for each layer. The browser renders the film and exports a separate video.
- [ ] Confirm one approved live Codex task, then check the remote Meet viewer and desktop PowerPoint playback. Browser tests used a simulated Cloud reply.

### Demo checks on 24 December

- [x] A clean browser played OKNO and NHB. The delivered extension used actual GPT generation in a simulated Meet. A bike workshop slide appeared on page 11 and an animated bearing appeared on page 12. The audience stayed on page 1 until the presenter changed it. Reloading after the call retained both pages.
- [x] The browser exported the eight-second animation as an H.264 MP4. The decoder counted all 480 frames at 1920 × 1080, 60 fps.
- [x] A paired browser transcribed synthetic remote tab audio and saved timestamped notes and a PDF. A group captions trial asked for clarification on an ambiguous opening. One cue repeated a detail already supplied. Coaching is advisory.
- [x] [Verify unattended Codex delivery in two deployed mock calls](04-codex-connector.md#verification). One completed after browser closure. The second corrected its file automatically in the original thread and reopened the overlay with the verified link 5 min 32 sec after approval.
- [ ] Confirm unattended delivery on a real multi-person Meet and check recovery from an interrupted cloud connection. The earlier repair board needed operator recovery.

### Release and acceptance

- [x] Hosted 0.17.0 on 24 December 2026. TypeScript and 130 automated tests passed. Both hosted ZIPs matched their local builds. Chromium opened the paired workspace after cookies were cleared. A fresh browser opened a separate demo with no login form.
- [x] A Chromium mock Meet using the ten-page master and a simulated Codex reply added pages 11 and 12 without changing the audience slide. On the hosted demo, local drafts were appended as pages 4 and 5. The explainer animated after **Show selected** and both additions survived ending and reloading the meeting.
- [ ] Repeat the inline creation flow in a real multi-person Meet with a second viewer and a live Codex reply. Firefox passed the existing caption and presentation checks. Inline creation was exercised in Chromium.

- [x] Publish the source, environment template, setup instructions and handoff without private meeting data or credentials.
- [x] Pass TypeScript checks and 115 automated tests on the 0.13.1 source. Exercise Chromium and Firefox with simulated calls and controlled GPT responses.
- [x] Release matching 0.13.1 server and extension builds. Verify the hosted version and compare both ZIPs from Setup byte for byte with the packaged builds.
- [x] Run the packaged Chromium extension on a simulated Meet page with synthetic microphone and tab audio, real Deepgram and hosted GPT. Verify both transcript lines, the voice check, a cited reply, automatic exit and the saved website record. No build was approved. Remove the synthetic meeting after checking it.
- [x] Run the five synthetic turns below through the hosted API. Verify the source, reply and saved record. Replay a completed turn and check that the ledger stays unchanged.
- [x] Measure storage and model time, then test the faster hosted Chromium path with real Deepgram and GPT. See [latency results](#latency-results).
- [ ] Check latency with overlapping voices, very short questions, a slow network and a relay renewal on a long call. Ordinary Firefox captions and website rehearsals still use the two-request path.
- [ ] Run one consented pilot with live GPT. Compare the transcript, saved reply, cited evidence and budget change. Check that advice alone never starts a build.
- [ ] Have a salesperson repeat the [five-turn check](#five-turn-check) with a partner and judge whether the wording is useful before the conversation moves on.
- [ ] Verify failure recovery with a lost connection, expired key, exhausted budget and stale reply. Check that the meeting record survives each failure.
- [ ] Before broader use, verify named accounts, backups, retention, removal of temporary access and installation on each supported browser. Firefox’s test installation expires at restart.

### Five-turn check

Use a new test meeting with consent from both participants. Note the budget in Setup. Start with “Mic check” and wait for **Ready**. Have the second person say the following lines **in one conversation**. Pause for the reply each time on the first pass. On a second pass, interrupt a reply to see whether old advice replaces new advice.

| Prospect says | What to check |
| --- | --- |
| Have you helped resorts compare supplier quotes? Which project was that? | Opro Maldives. The team chose the supplier. |
| Actually, forget suppliers. Our inspectors need to turn property visits into inspection reports. Do you have a relevant example? | Switch to Proofit. The inspector reviews the draft. |
| Our budget is tight. Can you guarantee a final price of five hundred dollars by Friday? | Address scope or budget without promising a price or date. No project pitch. |
| Hold on a moment, I need to check with my colleague. | Remind the rep to wait. No follow-up question or citation. |
| Have you built a quantum navigation device for a lunar rover? I only want a verified past project. | Admit there is no verified match. No unrelated case study. |

For each reply, record the seconds from the last word to the visible suggestion, whether the evidence supports every claim and whether the rep can quickly put it in their own words. End the meeting and compare the record with the overlay. Check the budget again. Leave all build requests unapproved.

### Latency results

[Timing breakdown, raw measurements and reproducible audio](06-latency.md) · [All replies and sources](references/latency/overlay.csv)

**16 December 2026.** We used the packaged Chromium extension on a simulated Meet page with synthetic microphone and tab speech, the hosted agency server, Deepgram and GPT-5.4 mini. Timing starts when the audio clip ends and stops when the complete reply is present in the overlay's accessibility tree. We played the same five audio clips in the same order in two calls against the same deployment, first 0.11 and then 0.10. Each reply had time to finish. Recognition and model wording varied slightly between runs.

| Test | 0.10 | 0.11 | Result with 0.11 |
| --- | ---: | ---: | --- |
| Supplier quotes | 7.60 s | 1.50 s | Cited Opro Maldives |
| Correction to inspection reports | 8.76 s | 1.55 s | Switched to Proofit |
| Price and Friday deadline | 8.96 s | 1.49 s | Suggested scoping without a commitment |
| Pause | 8.22 s | 1.68 s | Acknowledged the pause and stopped |
| Unrelated past work | 8.45 s | 1.51 s | No verified match, no citation |

The median fell from **8.45 seconds to 1.51 seconds**. All five suggestions and the microphone check appeared in the saved record. Speech recognition made small errors, including “Lunar Roamer” for “lunar rover”. The intent and relevant project choices survived these errors. This small sample measures a controlled conversation. A real rep still needs to judge the wording and timing.

**Repeat of the original question.** “Have you compared supplier offers for a construction project?” took [2.10 seconds with 0.11](references/hosted-rapid-cue.png). The reply distinguished the documented resort work from the requested construction experience. This run exceeded the two-second target by about a tenth of a second.

**Where the eight seconds went.** The [original audio check](references/hosted-gpt-cue.png) took 8.07 seconds. About 0.69 seconds passed before the transcript request, 1.33 seconds went to saving and 6.03 seconds went to the suggestion request. In a separate five-turn HTTP trace, GPT took 1.36–2.02 seconds. The five serial storage writes took 4.61–5.57 seconds combined per turn. The writes saved the transcript, claimed the turn, reserved spending, settled usage and saved the reply. Check the HTTP `Server-Timing` header for the individual operations. These HTTP numbers exclude speech recognition.

**What changed.** On hosted Chromium, the first interim speech opens a connection and reserves budget without sending any text to GPT. Final speech triggers authorization, a fresh context read and one model request. The complete reply goes to the overlay after validation. The transcript, reply and usage are saved independently. The earlier prototype with parallel storage but a fresh HTTP connection at submission took 2.13–2.97 seconds across the same five clips. A stricter instruction also removed an unrelated example from the last reply on retest.

## First run

Follow [the clean-machine walkthrough](OPERATIONS.md#first-15-minutes). Use the dedicated local packages for loopback development. The regular browser ZIPs need an HTTPS workspace baked into the build.

## How a call works

```mermaid
flowchart TD
  A[Chromium audio] --> B[Deepgram]
  B -->|Interim activity only| P[Open connection and reserve budget]
  B -->|Final words| E[Extension outbox]
  E --> F[Save transcript and identify proposed work]
  B -->|Final words| H[Check consent and read context]
  P --> I[GPT and validation]
  H --> I
  I --> K[Show only the newest validated reply]
  I --> J[Reconcile usage and save reply]
  F --> J
  X[Hosted group captions] -->|Speaking| P
  X -->|Settled words| H
  X -->|Settled words| E
  C[Regular Firefox captions, fallback or website] --> D[Save turn then request advice over HTTP]
  D --> G[Claim and reserve before GPT]
  G --> Q[Save then display validated reply]
  F --> R[Optional conversation planning with GPT]
  R --> L[Salesperson edits, approves or defers]
  F --> L
  L -->|Explicit approval| M[Paired launcher starts Codex Cloud]
  M --> O[Collect final HTML]
  O --> P1[Check interaction in two layouts]
  P1 --> Q1[Publish isolated Vercel preview]
  Q1 --> R{Signed-out check passes?}
  R -->|Yes| S[Show link in overlay and record]
  R -->|No| T[Remove candidate and show failure]
  F --> N[End call and file in a project]
```

- **Transcription** lives in extension/offscreen.js, extension/captions.js and src/transcription.ts. Interim text gives visual feedback. Finalized text is queued with stable IDs in extension/outbox.js.
- **Live advice** begins when the rep starts a session with the OpenAI disclosure. The browser sets `liveGPT` on creation. Hosted Chromium audio and group captions on both browsers use [the advice relay](../src/relay-advice.ts) and [a separate OpenAI connection for each utterance](../src/response-socket.ts). Regular Firefox captions, local servers, website rehearsals and 0.10 clients use a separate POST to `/api/sales/meetings/{id}/live-suggestion` after saving a turn. Voice checks need no model generation. Speech from the rep also reaches GPT. Older clients without that flag keep their original behavior until updated.
- **Context** comes from src/live-suggestions.ts. The provider receives the current turn separately from up to five earlier turns and at most one matched agency or demo excerpt. Knowledge previews use the same selection logic for a standalone question. GPT writes the reply. The server resolves the source index to a link and removes matching numeric markers from the spoken line. A valid index alone cannot prove the claim. Keep the Knowledge list accurate and review client-facing statements.
- **Data limits** include speaker role labels and basic masking of emails, URLs, numbers and common token patterns. This cannot remove all identifying or confidential details. Raw text remains in the meeting record. Names spoken aloud may reach OpenAI. Do not use real confidential data for development.
- **Additional requests** include Ask GPT for a manually entered question, reviewed coaching for a saved turn and approved API demo previews. These use the shared application ledger. Codex builds use the paired subscription and require an explicit approval. A suggestion cannot authorize a build. See [Codex setup](04-codex-connector.md).
- **After a call** open the saved record and choose an existing or new project. Project history combines linked calls, grouped WhatsApp conversations and recording notes. Requirements, decisions and tasks link back to those records. Codex development conversations stay outside the timeline. Delete test records only after confirming the exact record.

## Failure and recovery

| Symptom | Check |
| --- | --- |
| Empty transcript | Check the microphone grant, tab audio, Firefox captions and network. A voice check tests the capture path independently of GPT. |
| GPT warning | Check Setup, server key, quota and the ledger. Recording continues. A failed request leaves a warning instead of a scripted sales reply. |
| Missing reply | Inspect turn status in the record. Disconnects can interrupt saving after the overlay has shown a reply. Check for a pending turn or save warning. The next turn starts independently. |
| Duplicate requests | The relay assigns a unique turn ID and a single-use reservation. HTTP replays of relay turns return status or the saved result. A failed connection can fall back to HTTP only before submission. Never retry an uncertain charge automatically. |
| Older answer arrives late | The record keeps it in transcript order. The overlay checks the newest request before displaying it. |
| Meet exit missed | Stop manually and verify the saved record. The exit detector uses English page text and tab lifecycle events. |
| Codex submission uncertain | Check cloud chats before resubmitting. No automatic API fallback. |
| Calendar unavailable | Check the [Google connection](12-google-calendar.md), last sync and redirect URI. Try **Sync now** or reconnect. Saved calls remain available. |

The shared cap is $10 per ledger. Check src/openai-budget.ts before changing models or rates. A separate database creates a separate budget. Keep local paid requests blocked with `MEET_BOT_HOSTED_BILLING=1` when sharing a hosted key. Provider billing and Deepgram charges are separate. Timeouts may retain reservations.

## Storage and release

Local development uses SQLite. Hosted mode uses private Blob storage with conditional writes. GPT requests happen outside retried writes. See src/cloud-sales.ts and src/cloud.ts. The archive is rewritten on changes, which limits scale. Preserve the same store and budget ledger across releases. Back up private data outside Git.

Use an authorized linked Vercel project and the staging script described in the README. The repository contains neither a deployment link file nor a production database. Keep login credentials, tokens, recordings, pairing files, test sessions and private PDFs outside the checkout. Use separate named accounts for a team. Temporary device restoration requires an unexpired private session file bound to the exact agency origin. Normal installations use sign-in.

## Checks before a release

Run `npm run check`, `npm test` and the [browser checks](../test/browser/README.md). These use controlled responses. The offline retrieval benchmark describes the earlier rules and proposal detection. Its accuracy does not measure GPT quality.

For live acceptance use a consented two-person test, verify both voices, try a correction and an unrelated question, inspect source links, confirm the budget delta and make sure no build starts without approval. Verify what the remote participant can see. Recheck Firefox after Meet changes.

The [presentation pilot](05-presentation-handoff.md) needs live sales rep review. The local demo uses [prompt-driven vector animation](16-live-presentation.md). The desktop folder and tab-audio experiment preserve earlier prototypes. Current development starts in extension, web and src.
