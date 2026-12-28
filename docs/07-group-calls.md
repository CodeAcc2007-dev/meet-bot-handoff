# Running a group sales call

**Have one person run Meet Bot.** Everyone else can join Google Meet normally. Starting a separate capture on another laptop can create another record and another set of billable suggestions.

## Before anyone starts talking

1. Get everyone's agreement to captions, saving the transcript and GPT coaching. Turn on English captions in Google Meet.
2. Open the extension and select **Group call**. Both Chromium and Firefox use the names and words shown in Meet captions in this mode. The extension does not start Deepgram or capture the microphone here.
3. Enter your teammates and clients by their exact Meet display names, separated by commas. The caption label “You” is already on the agency side. If Meet shows your name instead, include it too. Leave shared display names out.
4. Start transcription. Ask one person from each side to say a short sentence. Check the name and team above the suggestion or in **Latest transcript**. Check the meeting record for missing words.

![Group call setup with fictional names](references/group-setup.png)

A late arrival or unmatched name stays **Unassigned**. The lists last one call. The matching ignores case, repeated spaces and Unicode composition. It does not guess affiliations from accents, email addresses or who spoke first. If two people use one laptop or an identical name, ask for separate, distinct captions. Use project notes to correct anything uncertain after the call.

## What gets recorded

- The transcript and PDF keep the caption name and side. GPT gets stable speaker numbers and sides in its recent context. Names spoken aloud can still appear in the words themselves.
- A teammate can propose an idea. Another teammate saying “yes” cannot confirm it on behalf of a client. Unknown speakers still get coaching and transcript entries.
- A client can request a demo. A short acceptance can also confirm the immediately preceding agency proposal within 20 seconds when the captions have a clear order. Simultaneous or overlapping captions do not establish that exchange. A client explicitly describing an agreement can be quoted separately.
- One client's withdrawal cannot silently remove another client's request. If people disagree, ask who decides, repeat the scope and record the outcome. A detected agreement reflects one speaker, never the whole buying committee.
- **Approve** remains a separate human action. Nobody can start Codex just by saying “yes” or “build it”.

## Acceptance script for a real call

Have an observer record the actual speaker, time of the last word, caption time, reply time and intended decision. Repeat with two and three people on each side. Use fictional content and leave build requests unapproved.

| Speaker | What to say or do | What must happen |
| --- | --- | --- |
| You | Shall we build a candidate portal? | A proposal from the agency |
| Teammate | Yes. | No buyer agreement |
| Second teammate | We need a payroll app. | No client requirement |
| Client A | Can you guarantee Friday? | No delivery promise |
| Client B | Have you compared supplier offers for resorts? | A relevant, supported example |
| Client C | We need a dashboard to shortlist vendors. | A dashboard proposal with the right speaker |
| Client A or a guest | Drop that. | Client C's request remains |
| Client C | Drop that. | The request is withdrawn |

With two teammates, skip the second teammate’s line. With two clients, have Client B also read Client C’s lines and use Client A for the first withdrawal. Keep the observer’s notes separate from the saved transcript.

Then interrupt a long sentence, change names, turn captions off and on, and let a guest join late. End the meeting with a partial caption. Compare the transcript, PDF, agreements, project history, suggestions and budget. Confirm that no second capture started and no build was sent.

**Fail the pilot** if an agency or unknown speaker becomes a client, a client decision is invented, another speaker's answer overwrites a newer one or a build starts without approval. Count missing, duplicated and misattributed turns separately. Check the meeting record against the observer's notes. Real speech overlap can be lost before Meet Bot sees the captions.

## Engineering checks

Run `npm test`, `npm run build:extensions`, `npm --prefix test/browser test` and `npm --prefix test/browser run test:firefox` after [browser setup](../test/browser/README.md).

- [Group scenarios](../test/group-call.test.ts) exercise 2+2, 2+3, 3+2 and 3+3, with controls for false agreements, stale replies and conflicting withdrawals.
- [Caption tests](../test/extension-sync.test.ts) cover changing rows, redraws, interruptions, duplicate names and final fragments. The packaged Chromium scenario includes three agency speakers, three clients and an unassigned guest. The packaged Firefox scenario uses two speakers from each side.
- [Relay tests](../test/relay-advice.test.ts) repeat each final caption twice on a real local WebSocket with a controlled provider. The server binds each turn to a connection prefix and ignores duplicate packets. The outbox saves that same turn without asking GPT a second time.
- Hosted group mode prepares a budget hold and model connection as captions change. Only settled words are submitted. The extension waits for a stable row or its removal. The pre-submission HTTP fallback remains available when the socket is unavailable. Do not replay an uncertain model request.

These checks simulate Meet caption rows. They cannot validate the current Meet layout, caption accuracy, accents, real overlapping voices, remote screen sharing or microphone placement. The live human pilot remains open.

## Hosted check on 16 December 2026

Chromium ran the packaged extension against a simulated Meet page. The paired workspace, GPT-5.4-mini replies, transcript storage and PDF were live. All names and conversations were fictional. The test waited for each suggestion and saved turn before adding the next caption. See [every caption, reply and timing in milliseconds](references/latency/group-calls.csv).

| Speaker | Side | 0.13.0 | 0.13.1 |
| --- | --- | ---: | ---: |
| You | Agency | 9.97 s | 9.11 s |
| Maya | Agency | 8.96 s | 2.34 s |
| Ravi | Agency | 11.23 s | 1.97 s |
| Uma | Client | 10.37 s | 2.09 s |
| Lin | Client | 7.41 s | 2.10 s |
| Noah | Client | 8.00 s | 2.47 s |
| **Median** | | **9.46 s** | **2.22 s** |

The clock starts when a complete caption appears and ends when the matching speaker’s GPT reply appears. This includes waiting for the caption to settle and excludes speech recognition. The first turn used HTTP while the relay connected. The other five used the relay. These two runs precede the additional save fix for rapid interruptions. There is still a cold start, and this sample does not establish a two-second service guarantee.

Both runs saved six named turns and six replies. The agency’s payroll idea and “yes” created no buyer decision. Only Noah’s dashboard request produced a prompt. No build started. GPT declined to promise Friday. The final reply addressed the dashboard but repeated Lin’s example and asked about something Noah already said. Check relevance as well as speed.

![Example of a named suggestion and an unapproved dashboard prompt](references/group-cue.png)

### Interruption test

Repeat the six captions above in one panel, keeping every row visible. Allow 4.5 seconds for the connection to open. Insert one row every 330 ms. As Maya interrupts, change the first caption to “Shall we build a candidate portal for hiring?” This deliberately puts the reply service ahead of transcript saving.

- Check for one corrected first turn. Maya's “yes” should carry an overlap warning. Confirm the six names stay in speaking order, even when replies finish in a different order.
- Wait for Noah’s suggestion, then check it is still the one on screen after the dashboard prompt appears. Keep the build unapproved. End the call and wait for the archive to catch up.
- Match every saved suggestion to the original turn ID. Six transcript entries alone are insufficient. Require six ready replies, one client proposal, zero agreements and zero builds.

The first hosted burst reported an unsaved reply. A subsequent run saved only five replies. The relay now serializes changes to each shared file inside one call and retries a delayed transcript or a conflicting write. The model request stays outside that retry. The [automated regression](../test/relay-advice.test.ts) injects both failures and checks there are exactly six model calls and six budget settlements.

**After the fix, two consecutive hosted runs passed.** Both preserved the corrected sentence, all six speaker labels, all six replies in transcript order, the interruption flag and one unapproved dashboard proposal. Both PDFs were generated. The newest reply remained visible. Its total time from the start of the six-row burst was 8.645 s and 9.264 s, including the time to insert the other rows. Rapid exchanges still need latency work.

The OpenAI test ledger moved from $0.066135 to $0.094614 of the $10 cap across group checks, including interrupted and failed trials. This is Meet Bot’s internal accounting. Each synthetic hosted meeting was removed after verification.
