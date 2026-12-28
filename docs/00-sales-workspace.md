# AlphaCode’s sales assistant

> Historical design or offline evaluation. See the [current developer handoff](HANDOFF.md) for the GPT call flow and storage model.

## 1. What a rep sees

Before a call, the rep opens Calendar, finds the client and joins their Google Meet. During the call, their companion sits near the top of the display. The compact state leaves room for faces and slides. When a client finishes a useful thought, the assistant can surface a short reply, a question to ask, or a related AlphaCode project. A greeting should pass quietly.

Suppose the client says, “Our recruiters open every résumé by hand.” A useful next question would be “What should a reviewer see first?” An agency case study can support a claim only when its recorded details match. The rep can keep talking while the assistant works. The website is where the detailed transcript belongs.

If the client and rep settle on a first version, the companion offers a draft brief. The rep sees and edits the exact client information before sending it to OpenAI. For the recruiting example, “Create a review queue using fictional applicants and let a recruiter mark a file for follow-up” is enough. The rep can leave out names, addresses and actual applicant records. A generated demo stays in the project queue for the rep to inspect and present. A suggestion, a client statement and an approved build are three different things in the meeting record.

The compact control and expanded approval below are Chromium captures from a synthetic sales call. The system window border and position depend on the desktop.

![Compact sales companion](references/companion-compact.png)

![Sales cue and editable OpenAI brief](references/companion-review.png)

## 2. Follow the data

```mermaid
flowchart TD
    A[Meet tab audio and optional rep microphone] --> B[Deepgram speech recognition]
    B --> C[Final transcript turns]
    C --> D[Local meeting history]
    C --> E[Local suggestion and decision rules]
    K[Editable AlphaCode knowledge] --> E
    E --> F[Private companion cue]
    E --> G[Proposed demo brief]
    G --> H[Rep edits and approves the exact brief]
    H --> I[Project queue]
    I --> J[OpenAI builds a structured demo specification]
    J --> L[Website renders a preview]
    D --> M[Meeting recap]
    E --> M
    I --> M
    N[Read-only Google Calendar] --> O[Upcoming meetings and Meet links]
```

The workstation is the storage boundary for this version. Each rep using a different machine would have a separate history. An agency-wide rollout would need authenticated accounts, shared storage, access rules, backups and a retention policy before importing client sessions. OpenAI approval applies to the draft sent for generation. Starting transcription separately streams audio to Deepgram. The app should explain both decisions in the places they happen.

## 3. Build and verify in submissions

| Submission | Behavior to deliver | How to check it |
| --- | --- | --- |
| Live companion | Capture the selected tab, optionally include the rep, distinguish listening from connection trouble, surface a relevant cue without a transcript click. | Replay speech, silence and a dropped stream. Inspect the controlled Meet tab and companion independently. |
| Call memory and knowledge | Save finalized turns to a meeting. Attach each suggestion and proposed action to its source turn. Use the agency’s current knowledge and retain a readable recap. | Reopen a meeting after a server restart. Edit or remove a fact and try a new relevant question. Check the old meeting’s record separately. |
| Parallel demos | Show the editable brief, queue the approved text, and render a constrained interactive prototype. Keep capture running through generation. | Inspect the outgoing request. Double-click approval. Disconnect the provider. Open the resulting preview and exercise it. |
| Calendar and workspace | List the next 30 days from the primary calendar, link to Meet, find completed calls and reopen their projects. | Check consent denial, expired access, all-day and recurring events, an empty schedule and loss of network. |
| Agency pilot | Run two-person calls using the actual laptops, microphones and presentation modes. Compare what the presenter and client see. | Save results by OS, browser, display scaling, audio route and share surface. Approve individual combinations for use. |

## 4. Design decisions

- Place a short cue near eye level. Keep the transcript and the agency library on the website. An actionable prompt needs one legible sentence and a clear way to read or approve its brief.
- Use a separate companion window on Meet. A browser page cannot promise full-display capture exclusion. Share a particular demo tab. Verify what the remote viewer receives before treating a device and share mode as private.
- Show the origin of a fact. Use a question when the agency lacks evidence for a price, date, integration or outcome. The rep should be able to read a suggestion aloud.
- A structured preview keeps model output inside a renderer the agency controls. A production integration, such as actually reading applicant mail or connecting a client’s CRM, is a separate project.
- Use only the minimum calendar scope for reading events. Treat account disconnection, a failed sync and a successfully loaded empty calendar as different visible states.

## 5. Where a healthy-looking screen can mislead

| Failure | Consequence | Detection or recovery to verify |
| --- | --- | --- |
| Rep’s microphone is off, or the source track ends | The client’s words survive while the rep’s commitments disappear | Show which sources are active. Stop or flag an interrupted track. Compare a two-speaker recording against the saved turns. |
| Silence, cross-talk or a dropped number changes a decision | A plausible draft contains the wrong threshold or owner | Display the originating words and editable brief. Test amounts, names, negation and corrections in noisy recordings. |
| A repeated final turn or retried approval arrives | Duplicate transcript, cue or provider spend | Stable request IDs and replay tests. Interrupt a request after storage but before its response reaches the client. |
| A relevant project has similar vocabulary but different results | The rep promises work AlphaCode has never delivered | Check the project source. Use supported facts and a clarification for missing details. Include near-miss examples in grading. |
| Capture continues through a storage or network failure | An incomplete history looks complete | Surface pending writes or failures. End the call during the outage, then restore the service and compare the archive with the spoken script. |
| The build fails, stalls or returns unusable output | The rep thinks a demo exists | Show a distinct queue state. Validate the response before rendering and review the preview before presenting it. |
| An old agreement is superseded | A draft or recap repeats obsolete scope | Test “actually, skip that.” Require explicit review. Treat correction handling as a pilot acceptance item. |
| The presenter shares the wrong surface | Private sales cues appear to the client | Inspect the receiver’s view while switching tabs, sharing windows and presenting the whole desktop. |
| A recording outlives the sales need | Client content remains on the machine | Establish a named owner, retention period, deletion and restore procedure before agency rollout. |

## 6. How we decide whether to use it on client calls

Freeze a small set of synthetic calls before tuning. Include web development, email triage, recruiting, a multi-agent brief, a price question without evidence, a declined idea and a revised decision. Have a salesperson label the moments where a cue helps, where silence is better and which commitments actually became final.

For each run, record the turn text, expected cue, shown cue, source, exact approved data and demo outcome. Score unsupported claims, missed useful cues, distracting cues and falsely finalized commitments separately. Measure end-of-speech to first useful cue, and approval to usable preview. Report median and slowest cases on a small pilot. Keep warm and disconnected runs separate. For subjective wording, show the same turns to two reviewers with the system version hidden.

Release gates for the supervised pilot are zero unapproved OpenAI payloads, zero invented price or delivery claims in the frozen set, zero duplicate project submissions on retry and no private cue visible on a tested shared demo tab. Check the real devices and providers separately from the deterministic tests. These are proposed gates, not measured production performance.

## 7. Read in this order

1. Look at how a dictation product keeps states readable in a small floating control. [Wispr Flow bar](https://docs.wisprflow.ai/articles/1790396454-move-and-dock-the-flow-bar-on-desktop)
2. Compare actual window and panel implementations, including Onscreenly and Open-Cluely. [Overlay research with pinned source links](references/overlay-options.md)
3. See what the calendar connector can retrieve and why a desktop app uses a browser approval step. [Google Calendar event listing](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) and [Google desktop OAuth](https://developers.google.com/identity/protocols/oauth2/native-app)
4. For deeper reading on speech recognition, retrieval and evaluation, continue with the existing [reading guide](02-reading-guide.md).
