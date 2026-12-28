# Add a slide or explainer while speaking

Use [the current live presentation guide](16-live-presentation.md) for 0.22.0. New videos use original drawing code written by Codex Cloud. This page records the earlier proposal and retired workflow.

## Archived extension 0.17.0

1. Start transcription in Google Meet. Use **Open pitch & studio** in that call and select **Start pitch**. For an existing deck, select **Open client tab**. Share only the presentation tab. Return to Meet. The standalone master and an open desktop PowerPoint file do not follow meeting changes.
2. Choose **Slide** or **Explainer** in the Meet overlay. Type a short request. Example — “Show how Opro compared supplier offers.” Check the selected example. Clear it if you want a proposed workflow.
3. Choose **Review brief** and **Create with Codex** to approve a private task on a paired machine. It sends the request and selected example, excluding the transcript. Choose **Later** to go back to coaching. Resume the draft when it is ready. Keep the meeting tab open.
4. For the fastest demo choose **Write locally**. Enter three steps on separate lines for a custom explainer or use an approved example. Check the headline, copy and private talking point.
5. Select **Preview**, then **Add to end of deck**. Look for the page number. Nothing changes on the audience screen. Select that page in the presenter tab and click **Show selected** when ready.

Each explainer is a silent 15-second browser animation. **Save video** records a separate file. Downloaded PowerPoint copies show the new workflow as a static slide. The master stays unchanged. Unpaired browsers can view the ten-page master and both films. New calls start with the master and support local editing. Existing meeting decks keep their saved edits. Agency access is required for the original PowerPoint and for Codex.

The extension requests approved examples for the active meeting. Saving uses a unique slide ID and the latest deck order. Retry the same preview if a response is lost. The presenter receives a refresh notification and also checks for changes on returning to the tab. A changed source or ended call blocks the insertion.

## Earlier local workflow

For the 20 December 2026 local test, use the [current setup and operator guide](14-pitch-test.md). The working version accepts a reviewed text storyboard from Codex and renders it locally. The separate file-return flow described below remains a design option.

## Original design proposal from 19 December 2026

**First deliverable — one approved AlphaCode presentation.** The original rehearsal used placeholder slides before the master deck was reviewed. The rep should be able to run the whole call with generation switched off.

## 1. How a call should feel

Keep the coaching strip at the top. A small **Create** tab on the right opens a private, collapsible Codex window. Leave it closed until the rep needs it. The coach can still surface a relevant, approved case.

| What the rep does | What Meet Bot does |
| --- | --- |
| Hears “How did you choose suppliers?” | No creative job starts. A related example may appear privately. |
| Opens Create and types “Show Orpo in 15 seconds” | Resolves Opro Maldives. Offers any approved matching clip first, then a new explainer if needed. |
| Checks the suggested brief | Shows the intended result, exactly which company facts will leave the workspace, and **Create**, **Change**, **Later**. The full instructions expand in place. |
| Selects Create | Starts one separate Codex task for this request. The drawer can close immediately. Coaching and any MVP build continue. |
| Sees “Preview ready” | Reviews privately, requests changes or chooses **Play for client**. A slide offers **Insert after current** followed by a separate **Show**. Neither arrival nor insertion changes the client screen. |

The panel accepts **Slide** or **Explainer**. A short typed request is enough. Optional push-to-talk would capture only a deliberate dictation. Hearing the same words anywhere in the call grants no authorization. Opening the panel, typing and expanding the brief should cost no model calls.

Share only the dedicated presentation tab. A drawer in Meet could be visible to someone seeing that tab or the whole screen. Do not claim that it is invisible.

## 2. What to design before connecting Codex

Use one 16:9 master with a short main story and an appendix of verified work. A generated insert inherits the approved type scale, margins, colours, image treatment, diagram conventions and motion examples. The master stays unchanged across meetings.

| Page | Purpose | Evidence needed |
| --- | --- | --- |
| Opening | State what AlphaCode helps a team do. | Approved positioning and identity assets. |
| Client problem | Give the rep one concrete question that opens discovery. | Real, anonymised example of a bottleneck. |
| Approach | Show how a request becomes a prototype and who reviews it. | The agency’s actual delivery process. |
| Proof | Demonstrate one decision in a real project. | Verified workflow, cleared visual and a human decision. |
| Result | Explain what changed for the team. | Approved outcome. Use a qualitative result when no metric is verified. |
| Next conversation | Agree on one example, a reviewer and the criterion for success. | Rep-confirmed next step. |
| Optional appendix | One detailed page per approved project. | Source, revision, permitted names, visuals and claims. |

Start the design test with the opening, the Opro workflow and the result page. Review at screen-share size. A salesperson should be able to explain the workflow in one breath. Keep one English speaking cue in the private presenter. Do not put it on the slide. Once those pages work, finish and approve the master, then create one reference clip in the same visual style.

## 3. Turning shorthand into a production brief

At the rep’s request, search the approved project library by name, alias and problem. Show the matched project, facts and source revision. If two names match, ask the rep to choose. If the library lacks evidence, offer a clearly labelled hypothetical example or wait for a source. Keep meeting quotes, client names and internal notes out unless the rep deliberately includes a cleared excerpt.

Combine a versioned set of creative instructions with the requested format, audience, selected facts, master design reference and output checks. Build that brief in Meet Bot. Have Codex do the creative planning in the same approved task. This avoids paying a second model to rewrite a short prompt.

### Example for a video

> **Rep** — “Show Orpo in 15 seconds.”
>
> **Review** — “Show how Opro Maldives compared supplier offers against resort needs. End with the team choosing from a shortlist. Silent, 15 seconds. Uses one approved case. No client transcript.”

**Expanded directions for Codex**

> Make a silent 16:9 explainer for a buyer watching over Meet. Match the approved AlphaCode deck. In the first four seconds, establish a resort requirement beside incoming supplier offers. Over the next six seconds, visually align the offers with that requirement and bring the shortlist forward. Hold the last five seconds on the team making the choice. Preserve visual continuity so viewers can follow an offer through the decision. Keep labels readable at half size. Use illustrative, anonymous offers. Do not add prices, guaranteed savings, integration details or automated selection. Return a playable MP4, a poster and a short private speaking cue. Keep the cue outside the video.

### Example for a slide

> **Rep** — “One slide on who made the final decision.”
>
> **Expanded directions** — Create one editable case slide in the master layout. Lead with “The resort team chose the supplier.” Show resort requirements, comparison of offers, then a shortlist for human review. Use only approved Opro facts. Add the private cue “Ask what breaks a tie between two offers.” Identify the source revision separately. Return only the insert. Do not regenerate the master deck.

These examples use the approved [Opro case entry](../src/case-studies.ts). The library also contains Proofit and Shapotools. Verify the spelling, source and sharing permissions for Higher Lanes and OKNO before using either as proof. A project name does not establish a workflow or result.

## 4. How to connect it later

1. **Separate the jobs.** Reuse the paired account check and progress events from the [existing MVP connector](04-codex-connector.md). Keep one private creative conversation per request and revisions in that conversation. No idle agent. Keep the MVP task independent. The current launcher reads final HTML and publishes a demo. A creative job must bypass that publishing path.
2. **Use the existing subscription first.** Test a dedicated [Codex Cloud environment](https://learn.chatgpt.com/docs/environments/cloud-environments) with pinned creative tools, approved design references and no access to the agency archive. Use the available account model. Verify Astra availability in that environment before promising it. Local skills do not prove cloud installation. The paired launcher still has to start the job and retrieve status.
3. **Render on demand.** For a slide, have Codex return structured copy and layout choices to a trusted renderer using the approved master. For video, use Codex to author the motion design and [HyperFrames](https://github.com/heygen-com/hyperframes) to render it in the isolated cloud workspace. Use the [Remotion Codex plugin](https://www.remotion.dev/docs/agents/codex-plugin) as the alternative for React compositions. The [hosted HyperFrames connector](https://help.heygen.com/en/articles/15001510-how-to-create-videos-with-hyperframes-by-heygen) is an optional separate service with its own account and limits. The first trial needs no extra provider.
4. **Prove private return before building the drawer.** [Codex JSON events](https://developers.openai.com/codex/noninteractive/) report progress. A completed turn alone does not deliver an MP4. First test whether the selected environment can return a file that Meet Bot can fetch. If needed, test a one-use, expiring upload permission limited to one job, file type and size. Keep storage credentials out of prompts. Store the file privately, validate it and read it back as an authorized rep. Never run generated video code inside Meet or the extension.
5. **Make the result safe to show.** Check file type, timing, readability, source revision, claim accuracy, playback and the absence of private cues. Show only confirmed stages. If the call ends, keep the result in the meeting for later. Cancelled, stale or failed jobs stay off the client screen. If the launcher disconnects, recover the existing job before submitting another.

## 5. First acceptance test

Use a fictional meeting and the approved Opro facts. Say the request aloud without touching Create and verify zero creative jobs. Submit it twice rapidly and verify one job. Test one slide and one clip. Check that both can be retrieved privately, that another user cannot fetch the files without permission and that a paused or failed job leaves the presenter usable.

Measure approval to private preview separately from render time. Compare a cold run with repeat runs. A previous local ten-second sample took about nine seconds to render from an existing composition. That excludes Codex authoring, setup, file delivery and review. It is not a live turnaround estimate. Keep approved clips immediately available if generation takes longer than the conversation.

**Still unverified** — a live subscription-backed video returning to Meet Bot, reliable model selection, master-deck fidelity and what a remote participant sees on a real call.
