# Meet Bot · AlphaCode AI

When a prospect asks “Have you done this before?”, the person on the call has only a few seconds to find a relevant example. Meet Bot listens with consent, looks up the agency’s past work and shows one English talking point inside Google Meet.

> **Internal AlphaCode AI project.** Private handoff for authorised team members. No public use, deployment or redistribution is authorised. [Usage terms](LICENSE)

## Start here · 0.24.0

[Set up a new machine](docs/OPERATIONS.md) · [Architecture and decisions](docs/ARCHITECTURE.md) · [Verification and remaining checks](docs/VERIFICATION.md) · [Delivery history](docs/HANDOFF.md)

This is a source snapshot for transfer. The agency database, provider keys, personal launcher identity, approved master deck and client recordings stay outside Git. Earlier version numbers and dated deployment results in the project notes are historical.

[Connect Google Calendar](docs/12-google-calendar.md) to see the next 30 days, link a meeting to an existing project and join from its project page.

[Rehearse a presentation](docs/05-presentation-handoff.md) in Meetings or open a call record to prepare a deck. Preview examples privately, share the client tab and export an editable PowerPoint.

## From a call to a prototype

1. The browser extension captures agreed audio or visible captions. The rep sees a short English cue and its supporting project when one is available.
2. The rep can edit a proposed demo brief and decide whether to start a build.
3. The workspace keeps the call record and approved project work together for follow-up.

[English and Hinglish examples](docs/10-conversations.md) show what happens when a buyer describes a problem, asks about past work or changes their mind.

**How fast is it?** Across five matched recorded questions, the median time from the end of the question to the on-screen suggestion fell from 8.45 s to 1.51 s. [Measurements and limitations](docs/06-latency.md) · [Release checklist](docs/HANDOFF.md#delivery-checklist)

## Run locally

On Linux install Node.js 22.18 or newer in the 22 series, npm, zip and unzip. Install Python 3 with WeasyPrint for PDF reports. From the repository root run the following.

```sh
npm ci
npm run dev
```

Open [Meetings](http://127.0.0.1:4174/#meetings) and keep the server running. This builds both extensions and starts with an isolated archive. No private deck or service key is needed for setup. Load `dist/pitch-extensions/chromium` as an unpacked extension, or load `dist/pitch-extensions/meet-bot-firefox.zip` as a temporary Firefox add-on. Refresh the Meet tab. Use only fictional data for the first test.

**For the full presentation**, get the private kit from the project owner. [Import the assets](docs/OPERATIONS.md#optional-private-presentation) before starting the full pitch. See [integration setup](docs/OPERATIONS.md#integrations-and-credentials) for AI features, Calendar, hosted access and the optional Linux Codex launcher.

**For maintainers**, run `npm run verify` for strict TypeScript checks, automated tests and all four browser packages. The [test guide](docs/VERIFICATION.md) covers isolated browser runs and live acceptance separately.

## Try a call with consent

**Preparing for a specific buyer?** [Save a prospect and choose context for one live call](docs/11-prospect-context.md). The profile stays in the agency workspace until a rep selects individual business details to share with GPT.

**More than two people on the call?** Choose one recorder, enable English captions and select **Group call** before starting. Enter the Meet names for each side. On both browsers this mode reads captions only. See the [group setup and test script](docs/07-group-calls.md).

1. Open the workspace. Unpaired browsers get an isolated demo. See [paired access](docs/04-codex-connector.md#automatic-access-on-the-paired-computer) for agency records and cloud tasks.
2. Choose **Setup** in the sidebar. Download the build for your browser and follow the instructions on that page.
3. The ZIP already points to the configured workspace. Open the toolbar action in your Meet call to show the overlay.
4. Get everyone’s agreement. Starting capture authorizes sending recent transcript text and agency knowledge excerpts to OpenAI on each finalized turn. In regular mode Firefox reads Meet’s visible captions. Chromium includes tab audio and your microphone by default. The extension microphone stays live while Meet is muted. Uncheck it for tab audio only. Say “Mic check” after starting and look for **Ready**. Use [Slide or Explainer](docs/13-on-demand-studio.md) to add material to the meeting deck while talking. Share a separate demo tab when presenting, since the overlay is part of the Meet page.
5. Stop capture and open the record in **Meetings**. The transcript, supported cues and proposed work sync to the agency workspace. Colleagues with agency access can read the record from another browser. Open a meeting record to review a coaching request or edit a proposed demo. A demo build requires its own approval.

## Project workspace

After a linked call ends or a WhatsApp conversation is added, open **Review update** to resolve changed requirements and approve an editable project summary. [See the walkthrough](docs/09-project-updates.md).

[Project intelligence and knowledge retrieval](docs/08-project-intelligence.md) explains how to check progress, approve an example from completed work, and test a prospect question in Knowledge without calling GPT.

Use **New project** for real agency work. Choose **Link meeting** to file an existing call. A meeting can belong to one project at a time, and its demos follow it. Pinned projects come first, then projects with the newest calls. Account names come from server sessions. The default login is shared. To give colleagues independent pins, set the sensitive server variable `MEET_BOT_MEMBERS` to a JSON object mapping unique usernames to separate strong passwords. All members have access to the same agency projects.

**Edit project** changes the summary, cover, stage, repositories and deployment URLs. Use **Add WhatsApp** to group a discussion by date and participants. Open a history entry to read the evidence or edit its notes. Requirements, decisions and checkable tasks appear above the history with links back to their sources. From a saved meeting, choose **New project** or **Link to project**. Deleting a finished meeting also removes its project notes and saved demos. Automatic stage considers written requirements and decisions alongside build evidence from linked calls, from discovery through a proposed brief, an approved brief and a ready preview. Choose a manual stage for delivery or testing. Recordings imported as timestamped notes are labelled separately from verbatim transcripts.

**Access** stores project logins encrypted in the browser with AES-GCM and a key derived using PBKDF2-SHA256. Use a long, unique project passphrase. The server cannot recover a lost passphrase. Do not put secrets into descriptions, URLs, meeting notes or build prompts. Keep provider keys in server environment settings.

The project cards adapt the image, caption and hover behavior of [Project Card by Ravi Katiyar](https://21st.dev/@ravikatiyar162/components/project-card) with five original vector covers.

## Start a Codex Cloud build

In the Meet overlay choose **Approve**, **Change** or **Later** under the proposed build. The Linux launcher checks the paired ChatGPT account on this computer. The task runs in a new Codex Cloud chat. A verified single-page preview stays on the configured workspace. Local links work on the same computer. Anyone who can reach a hosted link can open it. Use fictional data only. The record shows progress and lets you remove the link. See the [setup, call walkthrough and recovery guide](docs/04-codex-connector.md). The inline editor and saved-record review field adapt the [Origin UI textarea](https://21st.dev/@originui/components/textarea) to native extension HTML and CSS.

When the demo is ready, **How to present · Private** provides a plain-language opener, actions to demonstrate, and a closing question. Choose **Back to suggestions** to resume the conversation. The private meeting record holds each version’s link and notes. [How to present an automation or homepage](docs/04-codex-connector.md#present-the-demo).

## GPT suggestions and spending

Set `OPENAI_API_KEY` on the server and restart it. Use a dedicated key with its own $10 limit. The key stays on the server. Some approved visitor features can use the hosted allocation under a separate quota.

Hosted Chromium since 0.11 prepares an OpenAI connection and a single-use budget reservation while someone speaks. Only finalized text is eligible for submission. The overlay can show a validated reply before the record finishes saving. Hosted group calls use the same fast path on both browsers when connected. Regular Firefox captions, fallback and website rehearsals continue to save each turn before requesting advice. See the [timings and pilot script](docs/HANDOFF.md#five-turn-check).

[The spending ledger](src/openai-budget.ts) reserves an estimated maximum before sending a request. The configured limit is $1 for the private loopback kit and $10 for the standard ledger. The balance follows the storage volume. An unknown outcome may retain a reservation. Treat these as application estimates. Check provider billing and quotas before a pilot. The Codex subscription is separate.

## Vercel test deployment

The private Blob store holds the agency archive, hashed sessions and the spending ledger. Conditional writes protect simultaneous updates. Keep the same store attached on redeploy. Each update currently rewrites the agency archive, so this setup is intended for small pilots. The website exports PDFs in Node. [Google Calendar setup](docs/12-google-calendar.md) requires a web OAuth client, a separate encryption key and a scheduler secret. Calendar credentials and the upcoming schedule live in a separate encrypted Blob.

Chromium audio renews its streaming connection every 250 seconds, retaining the same meeting ID and buffering up to 16 seconds of PCM during handoff. Firefox uses the page captions. A visible connection error means the rep should restart capture and check the meeting for missing words.

Keep the Vercel production values of `MEET_BOT_PUBLIC_ORIGIN`, `MEET_BOT_USERNAME`, `MEET_BOT_PASSWORD`, `OPENAI_API_KEY`, `DEEPGRAM_API_KEY`, `BLOB_READ_WRITE_TOKEN` and `MEET_BOT_SPENT_MICROS` server-side. The last value is the one-time opening balance in millionths of a dollar. Keep `MEET_BOT_HOSTED_BILLING=1` in the developer .env to disable local paid requests when sharing the hosted key. Use a private password and invalidate test sessions before taking real client calls.

Only the release owner should run the production command below. First verify the intended team, project link, storage and rollback revision. The private repository contains no project link. Deploy from the staged directory. It contains compiled JavaScript and selected resources, and excludes local environment files.

```sh
npm ci
npm run check && npm test
MEET_BOT_LOCAL_TEST=0 MEET_BOT_EXTENSION_ORIGIN="${MEET_BOT_PUBLIC_ORIGIN:?Set the production HTTPS origin}" npm run build:extensions
stage=$(MEET_BOT_STAGE_PITCH=1 bash scripts/stage-vercel.sh) && (cd "$stage" && vercel deploy --prod)
```

The agency release requires the approved compact PPTX and ten rendered pages in `dist/pitch`. Staging checks the deck hash, archive integrity and image dimensions. Vercel extracts the two films during the build. The Presentation tab shares the ten rendered pages and the two films with visitors. The editable PowerPoint with speaker notes requires agency access. Serve the files through the function and keep them out of `public/` and Git. Omit `MEET_BOT_STAGE_PITCH=1` only for a build without the agency presentation.

After deployment, run `node test/browser/deployed-presentation.mjs` against the production site. Check the production address in both extension ZIPs and the paired launcher. Open **Presentation** and play slides 8 and 10 in the audience tab. A signed-out request to `/api/pitch/master.pptx` must return 401.

## Self-host with a persistent volume

The team needs one HTTPS service with WebSocket upgrades and a writable volume. Browser-only access covers calls and records. One-click Codex submission also needs the launcher. The supplied container builds both extension downloads and includes the PDF renderer.

1. Build the root `Dockerfile` with `--build-arg MEET_BOT_EXTENSION_ORIGIN=https://meet.example.org` using your exact origin. Deploy a single instance. Mount persistent storage at `/data`, writable by UID 1000.
2. Set `MEET_BOT_PUBLIC_ORIGIN` to the exact public origin, for example `https://meet.example.org`. Terminate TLS at the host and forward the original Host header and WebSocket upgrades to container port 4173 (or the configured `PORT`). Exact origin checks protect the login and the recording relay.
3. Set `MEET_BOT_USERNAME` and `MEET_BOT_PASSWORD` for the agency. Set a private password before storing client calls. Supply `DEEPGRAM_API_KEY` on the server for audio transcription. Caption capture runs without Deepgram. GPT advice requires an OpenAI key.
4. The root URL serves the website. **Setup** provides the browser packages built for that origin. Firefox’s unsigned build requires temporary loading after each browser restart. Persistent installation on standard Firefox needs a Mozilla-signed release.

Meeting records live in SQLite. Keep the deployment on one instance with its volume attached when redeploying. The paired launcher can renew sessions after a service restart. All configured members share one agency archive.

## Earlier prototype

The earlier [native desktop assistant](desktop/README.md) is available for the legacy loopback service (`node --env-file-if-exists=.env src/server.ts` without a public origin).

## Checks and references

Run `npm run check` and `npm test`. The [browser checks](test/browser/README.md) exercise the workspace and browser builds. The [project plan](docs/00-sales-workspace.md) and [reading guide](docs/02-reading-guide.md) cover retrieval, meeting records and evaluation.

The left navigation adapts the collapsible rail, keyboard shortcut and mobile drawer from [Animated Sidebar by starc007](https://21st.dev/@starc007/components/animated-sidebar). The navigation and toolbar artwork use the component’s Lucide icon family, rendered from lucide-static 1.92.0. [Icon license](web/licenses/lucide.txt)
