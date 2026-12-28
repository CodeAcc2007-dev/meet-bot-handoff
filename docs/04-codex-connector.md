# Take Meet Bot into a call

For slides and explainers, follow the [live overlay steps](16-live-presentation.md). Creating a presentation draft is separate from commissioning a software build.

## Start the extension

Use Setup on the matching workspace to get its extension. Check the version against the release you are running. The [local package](14-pitch-test.md) uses the same paired Codex account and serves the completed preview on this computer only. Starting capture sends recent transcript segments and agency knowledge excerpts to OpenAI for live coaching. Disable any older copy. For Chromium, extract the ZIP and load the folder containing manifest.json in Developer mode. Firefox accepts the ZIP as a temporary add-on until the browser restarts. On the paired test computer, open the workspace in the browser with the extension enabled. Both the website and the extension connect automatically. Other devices have separate demo records and can plan from captions. Only a recognized agency device can launch a build on the owner's Codex subscription. There is no Meet Bot login form.

Open Google Meet, get everyone’s agreement and start transcription from the toolbar. For [group calls](07-group-calls.md), both browsers read named captions. In regular mode Chromium captures Meet audio and includes your microphone by default. It hears your microphone even when muted in Meet. Uncheck that option for tab audio only. If asked, grant microphone permission and start again. Firefox needs English Meet captions switched on. Mixed audio cannot reliably tell who made each statement.

Before starting the sales conversation, say “Mic check” and look for **Ready**. You can also say “If you can hear me, say hi.” Wait for **Hi** to confirm that speech made it through transcription and sync.

![Hosted check with synthetic microphone input](references/voice-check.png)

When you leave the call, look for **Call finished**. If the overlay stays active, stop it manually. Choose **File in a new or existing project** to open the record. If you closed the tab, use **Meetings**. Use **Link to project** or **New project** to file it. To remove a test record, choose **Delete meeting** and confirm.

Open a project to see requirements, agreed decisions and tasks. Select the source beside any item to read the discussion. Use **Add WhatsApp** for a grouped chat summary or **Project notes** on a call to include follow-up work.

Share only a separate client-facing tab. Anyone who can see the Meet tab or your whole screen may see the overlay.

## Try this with a colleague

1. Ask “Have you helped anyone compare supplier offers?” The rep should see the Opro Maldives case, one follow-up and a link to the source.

![Related work in a simulated meeting](references/live-case.png)

2. Say “We need a dashboard to compare supplier quotes.” Use **Plan with GPT** to include the saved discussion. If no proposal appeared, choose **More controls → Plan MVP with GPT**. Review **Full brief** for the planned workflow, sample data, exclusions and tests. See [how the planner handles client priorities](15-mvp-planner.md).

3. **Change** lets you replace the proposed wording. **Later** keeps it in the overlay for this call. **Resume build** brings it back. The draft disappears on reload or stop. Expand **Build instructions** to see the exact output requirements appended to the brief.

![Edited fictional supplier request and publishing disclosure](references/codex-approval.png)

4. Use fictional data. **Approve** starts one cloud chat and authorizes a shareable preview. Anyone with the unlisted URL can open it. Meet Bot sends the edited text and the output requirements to Codex. No extra transcript, meeting title, attachments, workspace password or Vercel credentials are included.
5. Continue the conversation. The bar shows confirmed stages. Codex can spend most of the time on a single stage. A bar halfway across does not predict the time left.

![Live advice above the build stage](references/codex-running.png)

6. **Preview ready** appears after the shared link passes its checks. Choose **Open preview** to try it yourself. Share just that tab or use **Copy link**. Meet Bot never sends the URL to a client.

![Verified preview in the overlay](references/codex-ready.png)

7. If the conversation ends first, open **Meetings** and select the call. Link the call to a project to keep the preview in project history. **Remove link** revokes access for everyone. Deleting the meeting also removes its previews. Revocation cannot erase copies already downloaded.

## Present the demo

Once the preview passes its checks, **How to present · Private** appears in the suggestion box. If you are reading an expanded answer, use **Presenter notes** beside the link. Use the opening line, follow the sample actions and finish with the question. **Back to suggestions** returns to the call. Afterward, open the meeting or linked project and expand the notes under the corresponding version.

For an automation, show what starts it, which cases need a person and what changes when that person decides. For a website, follow a visitor from the homepage to the main action. Rehearse the clicks before sharing. Use sample data and explain which services still need connecting. Share the preview tab alone if you are sharing your screen.

The paired launcher requests the private guide with the same build. Only the HTML goes to the preview. Older or incomplete responses use a labelled walkthrough based on the approved brief. Removing the preview also clears its notes from the meeting. The original Cloud chat remains separate.

## Who does what

| Step | Where it runs | Evidence used |
| --- | --- | --- |
| Approve | Browser extension and signed-in workspace | Latest proposal, permission to publish and one claim per meeting and proposal |
| Submit | Paired Linux launcher | ChatGPT login and account fingerprint checked before launching |
| Build | Codex Cloud | New thread and turn events from the installed CLI |
| Retrieve | Launcher | Final assistant message from a successfully completed turn |
| Check file | Launcher | One bounded HTML document with inline code and a primary interaction |
| Publish | Existing Vercel workspace | A random link to a sandboxed document in the private agency archive |
| Verify | Fresh signed-out Chromium sessions | Deployed URL, sandbox and source match, main button changes text, no unexpected network requests and layout fits 390 and 1,280 px |
| Present | Overlay and website | Ready event after verification. The rep can review and copy the link |

This release supports a **single offline HTML prototype** with inline CSS and JavaScript. No repository, package installation by the model, backend, database or per-demo infrastructure is needed. The preview uses an opaque sandboxed frame with scripts allowed and restrictive browser policies. Treat generated content as untrusted. The smoke test cannot prove every workflow, visual quality, accuracy or suitability for a client.

## Update a paired computer

After an active build finishes, use `node connector/update-studio.mjs` from the trusted release to update the native launcher without changing the paired account. The ZIP updates the browser scripts only. The launcher updater checks known prior file hashes, retains backups, and leaves credentials and job history in place.

## Set up the paired computer

On Linux sign in to the ChatGPT desktop app using the subscription you want to pair. The installer expects Node at `/usr/bin/node` and Codex at `/usr/lib/chatgpt/resources/codex`. From a trusted checkout, run the following commands with your own deployed HTTPS origin.

```sh
npm ci --prefix test/browser
npx --prefix test/browser playwright install chromium
node connector/install.mjs https://your-workspace.example
```

Keep that directory available. The installer checks sandboxed Chromium and saves the Playwright module path. Run it again after moving the checkout. The launcher binds the browser integration to one workspace origin and an account fingerprint. A different account or origin stops submission. Browser ZIPs contain no pairing data.

The launcher passes the approved prompt on standard input to `codex exec --cloud --json`. This installation created a new [Codex Cloud chat](https://learn.chatgpt.com/docs/cloud) for each submission. The [JSON event stream](https://learn.chatgpt.com/docs/non-interactive-mode) supplies the thread and turn state. Meet Bot takes the last completed assistant message as the delivery only after successful exit and turn completion. It never opens a URL proposed by the model. The link comes from Meet Bot on Vercel. No Vercel Sandbox or OpenAI API fallback is used for Codex builds. Live advice still uses the separate GPT API budget.

### Updating a paired computer

When updating an existing paired installation in place, run `node connector/update-studio.mjs` from the trusted checkout. It verifies the account and only replaces recognized older launcher files. The current delivery check accepts SVG icons and artwork that reference symbols in the same file. Custom installations must be reviewed separately. Updating the website or reloading the extension alone leaves the installed validator unchanged.

## Failure and recovery

The launcher uses the thread ID from the approved build. If that stream ends before confirmation, it asks Codex for the previously completed file in the same conversation. It can try twice. It never chooses the most recent chat, creates a replacement thread or sends the meeting transcript again. If a completed answer fails the file checks, it can ask once for a corrected HTML package in the same thread. These follow-up turns can consume Codex subscription usage.

The worker retries temporary status delivery failures with the original job credential. The overlay keeps the last confirmed state across failed reads. If the panel was collapsed, a verified link reopens it. A ready link is a synthetic prototype on the Meet Bot Vercel domain. The person presenting decides when to show the tab to a client.

- Keep the paired computer awake and online through verification. A detached worker can finish after the call or browser closes. Switching devices lets you read synced progress, but a second device cannot take over the worker.
- An interrupted submission can leave an unconfirmed job. Check recent Codex chats before starting a different proposal. If the cloud never issued a thread ID, the launcher will not guess or submit another build. A new scope needs a new approval.
- The worker receives a one-hour, single-job credential. Repeated status events are safe. The archive holds the credential digest. Meeting reads omit the credential and HTML. The overlay polls roughly every four seconds during a build. Active records poll every three seconds and active projects every four.
- A missing HTML answer, invalid document, broken main interaction or failed signed-out check keeps the link off the overlay. Check the meeting for the stage and the cloud chat for the result. A failed verification removes the candidate. A withdrawn proposal also invalidates the link. Neither action cancels an existing Codex chat.
- Local status under `~/.local/share/meet-bot-codex/jobs` contains the phase, time, thread ID and any ready path. Keep it private. Do not commit session files, prompts, URLs or customer artifacts.

## Automatic access on the paired computer

Version 0.17.0 uses the installed launcher for the hosted agency workspace. Normal server sessions still expire. After expiry the launcher obtains a fresh session using the owner's private workspace settings. No password or API key is bundled in a ZIP. The website and extension use separate sessions.

Only enable this on a trusted OS account. Anyone with access to that account and the installed extension can open the agency workspace. For a new installation, install or update the Linux launcher first. Keep the original project folder and its private, owner-only `.env` in place. Run `node connector/pair-workspace.mjs` from the project directory. Rerun it after moving the folder. The configured site must be the official hosted AlphaCode workspace. To stop renewal use `node connector/pair-workspace.mjs --disable` and clear the website and extension data in your browser once all pending recordings have synced.

## Verification

### 24 December 2026 · Hosted 0.20.0

For the [deployed check](../test/browser/README.md#live-codex-delivery-on-the-deployed-workspace), Chromium loaded the ZIP downloaded from production into a fresh profile on the paired computer. The Meet page and six caption turns were simulated. Planning, approval in the overlay, Codex Cloud, publishing and signed-out browser checks used the live services. Both hosted browser ZIPs matched the release files. Only Chromium ran this call.

**Delivery after browser closure.** The first test browser process ended during generation. We marked the interrupted mock meeting ended while the worker was still building. The deployed workspace marked the sole delivery ready 5 min 13 sec after approval. A separate browser with the record open showed the link after 5 min 19 sec without a refresh. No one retrieved a file or published a link by hand.

The first demo opened without a session at 1440 and 390 pixels. Reserving a camera changed four available and two reserved to three of each. The kit lost its Reserve action and moved to the reserved filter. Undo restored the counts and availability. Both widths fit without horizontal overflow.

**Delivery on the call.** In a fresh mock meeting the test clicked Approve once and collapsed the panel after Codex started. The launcher rejected the initial package, requested a corrected file in the same thread and tested the published candidate. The overlay expanded automatically. Open preview opened the exact URL seen by a second browser on the meeting record. After the call ended, the record still contained six turns and one ready delivery.

| Second run | Time since approval |
| --- | ---: |
| Overlay reported cloud chat created | 48 sec |
| Overlay reported build in progress | 51 sec |
| Server recorded retrieval | 3 min 57 sec |
| Server marked the link ready | 5 min 26 sec |
| Second browser displayed the link | 5 min 30 sec |
| Overlay displayed Preview ready | 5 min 32 sec |

Frame Desk passed the same signed-out filter, reserve and undo checks at both widths. Reservations reset on reload. The timings include polling and a single automatic packaging correction. Neither run forced a cloud connection loss. A real multi-person Meet remains to be checked.

### 22 December 2026 · Hosted 0.15.0

One mock Meet in Chromium used six synthetic caption turns across two clients and one salesperson. The 0.15.0 production packages matched both local ZIPs byte for byte. The planner ran on the released server. It kept the corrected eight-seat limit, active membership rule, confirmed-member list and coordinator cancellations. It left out payments and supplier recommendations. The brief went through the overlay unchanged to a fresh Codex Cloud chat. No replay was used.

| Observed event | Time after approval |
| --- | --- |
| Overlay showed startup | 9 seconds |
| Overlay showed Codex building | 55 seconds |
| Overlay showed retrieval | 5 min 2 sec |
| Overlay showed layout tests | 5 min 5 sec |
| Overlay showed publishing | 5 min 11 sec |
| Overlay showed **Preview ready** | 5 min 14 sec |
| **Open preview** opened the published demo | 5 min 15 sec |
| Second browser showed the same link without refreshing | 5 min 17 sec |

Planning took about eight seconds before review. The saved meeting retained all six turns and a single ready job with the matching URL after the call ended. These timings include polling and apply to one run.

**Folio Museum** opened in signed-out Chromium. At widths of 1440, 390 and 320 pixels, an expired member was blocked. An active member booked a seat, dropping availability from five to four. The booking survived a month change, duplicate booking was disabled, and cancellation restored the fifth seat. The full-session, last-seat and reset checks passed. No external requests or runtime errors occurred during those checks. The calendar fit at those widths and at 768 pixels.

The print illustration, typography and colour hierarchy worked well on desktop. At phone widths the calendar hides workshop names until selection. The sample calendar starts in September 2026, which was already past on the test date. Future briefs should use upcoming dates and provide an easy way to browse named workshops on small screens. Sample access and bookings reset on reload. Physical phones and actual Meet audio remain untested in this run.

### 21 December 2026 · Hosted 0.14.1

Three real cloud tasks from simulated group calls returned working supplier dashboards after 201, 212 and 239 seconds. The initial validators blocked publication on inline SVG icons, including positioned icons and JavaScript-generated names. The paired launcher now validates same-page SVG references against the rendered document. All three returned files passed local delivery tests after the fix.

A separate mock call replayed the third response at the Codex CLI boundary with the same approved brief. Real publication and verification ran on the deployed workspace. A second browser session at phone width showed the link after 24 seconds and the overlay after 27 seconds, both without a refresh. These times exclude generation. The overlay opened the exact recovered demo. Fresh signed-out sessions at 390 and 1440 pixels verified shortlist counts and price sorting. The hosted record retained the link after the call ended.

The 22 December run covers fresh generation. A real multi-person call is still pending. No extra generation is needed for local regression testing. Run `node test/browser/delivery.mjs` to check local and external references, browser interaction, progress sync and revocation.

### Earlier live checks

The December 2026 trial used a simulated Meet tab, synthetic microphone and tab audio, real Deepgram and GPT, an approved edited brief, the paired Codex subscription and the deployed workspace. The first supplier preview was ready 170 seconds after the meeting record was created, including the voice check and editing. The test browser closed during retrieval. The launcher still delivered the link. A separate signed-out browser added and removed a supplier and a new mobile-sized session showed the link on the saved meeting. Build time varies with each task.

On the second run we collapsed the overlay during generation. The meeting record and overlay updated without a refresh. The overlay expanded and the rep opened the working demo from the call. The shortlist count changed from zero to one and back. The meeting ended automatically. Revoking this test link returned HTTP 404 while the first preview still returned HTTP 200.

| Observed milestone | Seconds after clicking Approve |
| --- | ---: |
| Workspace recorded start | 3.4 |
| Cloud thread created | 43.0 |
| Cloud turn running | 46.6 |
| Retrieving HTML | 162.6 |
| Checking the hosted URL | 166.2 |
| Ready observed in the workspace | 169.9 |

The observer polled every 3.5 seconds. Short stages can fall between samples. This measures when the observer saw each stage. It cannot separate cloud queueing from network and reporting time. The corresponding GPT suggestions took 2.083 s and 1.479 s from synthetic speech ending. The two new rehearsals moved the shared API ledger from $0.064827 to $0.066135. The API ledger excludes Codex subscription usage and Deepgram costs.

[Automated browser checks](../test/browser/README.md) also exercise closure before completion, project status, link removal, and the Firefox caption and review path. A two-person call and separate physical devices remain to be tested.
