# Desktop sales workspace

> Historical design or offline evaluation. See the [current developer handoff](HANDOFF.md) for the GPT call flow and storage model.

## Start in Projects

Open the local workspace to see each approved project, its originating meeting, build status and available preview. From here a rep can open the desktop assistant, run a rehearsal, go to Calendar, or update the agency library. Long lists belong on the website. The floating window needs room for one useful question and the action the rep can take on it.

[Compact desktop window](references/desktop-island-compact.png) · [Expanded review during a synthetic call](references/desktop-island-expanded.png)

## Follow a meeting

1. **Before.** Find a scheduled meeting in the calendar or agenda. The calendar also includes saved calls. A local recording can be linked to its Google event explicitly. A similar name alone is weak evidence that two records belong together.
2. **At the start.** Open the desktop assistant near the camera. Drag it to a clear part of the screen, or collapse it. Starting desktop capture sends the computer’s output audio to the speech provider. Include the rep’s microphone only when appropriate. Confirm transcription with the participants.
3. **While speaking.** Finalized speech produces a local suggestion automatically. The agency library supplies factual evidence. A ready preview from this meeting can be suggested as a demo. When the rep requests additional AI coaching or a demo build, they can inspect what would be sent before approving the request.
4. **Afterwards.** Open the meeting from Calendar or Meetings. Read the summary first, then inspect agreements, suggested replies, build briefs and transcript. Download a detailed PDF with timestamps, sources and links. Links back into the local workspace resolve on the workstation hosting the call history.

## Build and check in four parts

| Part | Implementation | Acceptance check |
| --- | --- | --- |
| Native window | Desktop process, white translucent surface, separate drag and collapse controls, workspace links and opt-in capture. | Move and collapse the visible window, confirm the work area is exposed, reopen it, and stop a sample session. |
| Project and calendar navigation | Projects as home, month grid and agenda, past calls, future Google events and a specific meeting record. | Navigate across month/year boundaries, open a saved call, and use local records while Calendar is disconnected. |
| Meeting report | Generate the PDF from the selected meeting and its own projects, with the summary first and the complete transcript below. | Export a long record, extract the last timestamp and rupee amount, inspect the rendered pages, and check another client’s details are absent. |
| Evidence and coaching | Distinguish agency knowledge from a prototype. Keep automatic cues local. Support a separately approved OpenAI request and report provider errors. | Replay fixed questions and decisions. Test commercial overclaims, stale evidence and retrieval from other meetings. Inspect the exact outbound request with a provider double. |

## What can go wrong

- **The wrong audio source is active.** Desktop output can contain other applications. Select a quiet output route and use a two-person test to verify the microphone, playback and saved transcript. The computer display and microphone are independent capture surfaces.
- **The assistant covers the client’s screen.** Move or collapse it. Present a specific demo tab. A full-display share can include the overlay. Validate this on the client’s receiving device.
- **A proposal is mistaken for an agreement.** Retain the originating words, subsequent confirmation and withdrawals. The rep’s approval to use OpenAI is a separate event.
- **A generated reply cites irrelevant work.** Keep the source visible and compare the answer with the evidence. A prototype demonstrates an idea; it cannot establish delivery history, price or a promised outcome.
- **A disconnected service looks like an empty day.** Local recordings remain independently available. Use Calendar’s connection and sync messages to distinguish a missing schedule from a successful empty sync.
- **A report omits the final turn.** End the call, check transcription has finished, then download a fresh copy. Each export reflects the local record at download time.

For the current labeled cases and measured behavior, read the [coaching evaluation](03-coaching-evaluation.md).

The first release runs on the agency’s Fedora workstation. Shared accounts, agency-wide backups, other desktop operating systems and receiver-side hardware acceptance are separate release milestones. The [earlier system plan](00-sales-workspace.md) covers the capture-to-demo flow in more detail.
