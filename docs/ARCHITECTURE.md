# Meet Bot engineering guide

[Start here](../README.md) · [Setup, recovery and transfer](OPERATIONS.md) · [Release evidence](VERIFICATION.md) · [Previous delivery history](HANDOFF.md)

Meet Bot helps an agency salesperson answer a buyer during a call, demonstrate an idea and leave a reviewable record. One person operates the private panel. A separate browser tab shows only the chosen presentation or demo. The browser extension controls capture and the workspace owns the record. Agency users share the workspace. The original English and Hinglish use cases are in [conversation examples](10-conversations.md).

## Running components

```mermaid
flowchart LR
  M[Meet tab] -->|toolbar and visible captions| UI[Private extension panel]
  UI <-->|extension messages| BG[Background worker]
  BG <-->|Chromium audio| OS[Offscreen recorder]
  OS <-->|WebSocket| S[Workspace server]
  BG <-->|HTTPS or loopback| S
  W[Private web workspace] <-->|HTTP| S
  W -->|selected slide only| A[Audience tab]
  S -->|audio| D[Deepgram]
  S -->|selected context| G[OpenAI]
  S <-->|local| Q[(SQLite)]
  S <-->|hosted| B[(Private Blob)]
  BG <-->|native messaging| H[Paired Linux launcher]
  H <-->|approved brief| C[Codex Cloud]
  H -->|signed delivery events| S
  S -->|isolated HTML| P[Client preview]
```

The arrows show data movement. The user approves capture, external lookups, build submission and presentation changes separately. The local workspace still uses external services for enabled AI features.

## From the toolbar to a saved meeting

1. [Build](../scripts/build-extensions.mjs) substitutes the workspace origin, bundles the shared Studio editor and fonts, and creates a separate manifest and ZIP for each browser. The Chromium public key keeps the extension ID stable. Firefox uses its own add-on ID and omits Chromium audio permissions.
2. [Background](../extension/background.js) handles toolbar actions, account state, capture, meeting operations and the native bridge. [Workspace](../extension/workspace.js) resolves the account and sends requests. [Test access](../extension/test-access.js) connects the configured workspace tab to the extension. The host page cannot approve a film with an untrusted click.
3. [Content](../extension/content.js) renders a closed shadow root in Meet. [Island styles](../extension/island-style.js) control drag, sizing, motion, focus and narrow layouts. Toolbar visibility, recording state, selected suggestion and draft progress are separate. Collapsing the panel does not stop capture. The detached companion uses the same controls.
4. With permission Chromium captures tab sound and optionally the microphone in [offscreen](../extension/offscreen.js) and [the audio worklet](../extension/pcm-worklet.js). The [transcription relay](../src/transcription.ts) connects to Deepgram. A muted Meet microphone can still be audible to the extension. Firefox, group calls and caption mode read visible [captions](../extension/captions.js). Assign each speaker to the correct side before a group call.
5. [Outbox](../extension/outbox.js) queues writes for their originating account. Keep turn IDs stable across retries. [Sales](../src/sales.ts) stores the meeting, turns and action changes. [Relay advice](../src/relay-advice.ts) and [live suggestions](../src/live-suggestions.ts) use the finalized question, prior context and selected evidence. [Budget reservations](../src/openai-budget.ts) limit provider use. A voice check confirms capture only. Confirm a separate, grounded suggestion and saved turn.
6. Stop or leave the call to finish capture. Check the meeting for transcript, notes, decisions, outstanding work, presentations and demo versions. The review in [project updates](09-project-updates.md) lets a person resolve changes before updating the project. Calendar appointments, Google events, meetings and WhatsApp records are different entities.

## Demo lifecycle

```mermaid
sequenceDiagram
  participant R as Salesperson
  participant E as Extension
  participant W as Workspace
  participant L as Launcher
  participant C as Codex Cloud
  R->>E: Plan from this conversation
  E->>W: Request plan for current turn
  W-->>E: Editable brief or clarification
  R->>E: Approve brief and preview
  E->>W: Claim this version
  W-->>E: Job ID and callback key
  E->>L: Approved prompt and destination
  L->>C: Start one cloud thread
  C-->>L: Final answer with private guide and HTML
  L->>W: Upload candidate HTML
  L->>W: Check sandbox at phone and desktop sizes
  L->>W: Ready with private notes
  W-->>E: Preview link and private guide
```

- [Planner](../src/mvp-planner.ts) turns approved context into a website, automation or other app brief. An optional public site review and a local rehearsal are separate from submitting a Cloud job. [Rehearsal](../extension/rehearsal.js) consumes a one-use sample. Changing the brief invalidates it.
- [Build requirements](../extension/build-brief.js) describe the page, visible primary action and “How it works” diagram. The [launcher](../connector/host.mjs) checks the paired account and workspace. It sends the approved prompt through standard input. An interrupted connection can resume the same thread. Check the saved chat before retrying an uncertain submission.
- [Connector delivery](../connector/delivery.mjs) separates the guide from HTML, checks the offline page and runs Chromium checks against the served sandbox. [Server delivery](../src/delivery.ts) enforces stage order, callback authentication and version checks. The normal sequence is starting → submitted → running → retrieving → testing → publishing → verifying → ready. Failed verification discards the candidate. A revision gets its own link. A withdrawn or revoked version cannot be republished by a late callback.
- [Presenter notes](../src/presenter.ts) accept an opening, three short steps and a closing question. Missing or unusable notes fall back to a clearly marked rehearsal from the approved brief. The [panel](../extension/content.js), [review page](../extension/cloud.js) and [meeting or project record](../web/portfolio.js) display the guide. A client link serves the HTML alone. Screen sharing the entire desktop can still expose the seller’s notes.
- [Presentation](../web/slides.js) and [Studio](../web/studio.js) prepare private drafts. [The audience renderer](../web/present.js) receives a selected frame via a browser channel and loads display assets. Adding a draft leaves the existing audience slide in place. A live film uses a separate render and upload path through [film processing](../connector/film.mjs) and [film storage](../src/film-store.ts). Keep MP4 delivery, PowerPoint export and the HTML demo lifecycle separate.

## Records and permissions

| Data | Where it lives | What to protect |
| --- | --- | --- |
| Local sales archive | SQLite under the selected private data directory | Meeting text, approved knowledge, project records, slides and demo documents |
| Hosted archive | Private Blob objects managed by [cloud storage](../src/cloud.ts) and [cloud sales](../src/cloud-sales.ts) | Preserve the store and conditional write checks. Concurrent archives can retry a mutation. Run paid work outside that retry. |
| Browser demo | Separate random visitor capability and [demo archive](../src/demo-workspace.ts) | Limited routes. Local demo data is in memory. Hosted demos use separate objects and quotas. |
| Agency access | [Access checks](../src/workspace-access.ts) and [sessions](../src/account.ts) | Workspace members share agency data. Extension and web sessions have different scopes. Speech uses a short-lived ticket. |
| Credentials and OAuth | Server environment, calendar store, paired user’s device and browser profile | Supply through approved channels. Preserve encryption keys for the same store. Never transfer another user’s browser profile. |
| Build records | Version metadata in the meeting, candidate content in deliveries, thread status under the launcher’s jobs directory | Anyone with a working preview URL can open it. Removal cannot recall downloaded copies or delete a Cloud chat. |
| Reports | [Local PDF](../src/report.ts), [hosted PDF](../src/hosted-report.ts) and [PowerPoint](../src/powerpoint.ts) | Treat exported files as private client material. |

## Decisions and consequences

| Decision | Reason | Cost or constraint |
| --- | --- | --- |
| Separate browser capture from the overlay | A salesperson can collapse or detach the panel during a call. | Test browser suspension, reconnect, stop and meeting-end paths. |
| Support captions and audio | Named group turns and Firefox need captions. Chromium can capture tab and microphone separately. | Caption quality depends on the live Meet UI. Audio needs provider access and consent. |
| Keep suggestions and approvals independent | A suggested answer can be late or wrong. A build can spend subscription usage and publish a URL. | Preserve the user’s selected answer and revalidate the approved version before submission. |
| Reuse the same Studio renderer | One set of slide and motion rules serves the overlay, presenter and client. | Validate private and audience surfaces separately after layout changes. |
| Limit generated demos to an offline page | Salespeople can show a working flow quickly with fictional data. | Integrations, payments and persistence are simulated. A passing button test cannot assess the sales pitch. |
| Generate the guide alongside the demo | The builder knows the control labels and chosen sample data. | Rehearse before sharing. Earlier HTML-only builds have less specific notes. |
| Keep the master deck and native identity separate from Git | The source is transferable without copying agency media, secrets or a developer’s account. | The new operator must obtain the approved deck separately and pair their own machine. |

## Further reading

- **Background and choices** — [initial plan](01-mvp-plan.md), [reading guide](02-reading-guide.md), [coaching evaluation](03-coaching-evaluation.md), [latency results](06-latency.md), [overlay design sources](references/overlay-options.md).
- **Selling and review** — [sales workspace](00-sales-workspace.md), [group calls](07-group-calls.md), [project knowledge](08-project-intelligence.md), [prospect details](11-prospect-context.md), [Calendar](12-google-calendar.md), [company knowledge request](21-company-knowledge-request.md).
- **Presentation design** — [handoff](05-presentation-handoff.md), [Studio](13-on-demand-studio.md), [live presentation](16-live-presentation.md), [sources](19-project-sources.md), [design matrix](20-design-matrix.md).
- **MVP and speech** — [launcher and recovery](04-codex-connector.md), [planning](15-mvp-planner.md), [sample prompts](16-mvp-sample-prompts.md), [RFQ checks](17-rfq-and-call-quality.md), [Hinglish](18-hinglish-transcription.md), [deal previews](22-deal-previews.md).
- **Historical alternatives** — [desktop prototype](03-desktop-sales-workspace.md), [tab capture experiment](../experiments/tab-audio/README.md). These are independent of the current extension build.
