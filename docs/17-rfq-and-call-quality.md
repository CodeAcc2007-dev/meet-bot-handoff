# RFQ walkthrough and call checks

25 December 2026 · Local extension 0.20.5

## What to say about the RFQ app

A buyer has three quotes for the same order. The cheapest one leaves an item blank and another adds freight. The first question is whether the offers cover the same items.

- Collect each supplier’s quote against the requested items. A zero or missing rate counts as unquoted.
- For complete offers, multiply the quantities by quoted rates, then add duties and freight. This gives the total the buyer can compare.
- Clear up differences with suppliers before approval. Reviewers can consider quality and delivery alongside price.
- Choose one qualified, complete offer, split the order across suppliers, or reject it. A split must cover every item with a qualified price.
- Compare the expected delivery with what arrived. The team can rate the supplier after receipt.

**Useful question** — “Where does your team lose time today, checking what each quote covers or getting approval to split the order?”

In Meet Bot, ask **RFQ app** and expand **View more**. Shapotools has a separate tender-response story. If a customer uses both names together, confirm which process they mean. The buyer comparing incoming quotes and an engineer preparing an outgoing tender response have different jobs.

## What the sources establish

The [RFQ app at the reviewed revision](https://github.com/cyberpaapi/rfq-app/tree/f41fca3ed98f2c64a96c895700a4d415492cb2c7) identifies itself as OPRO Procurement Suite. The [RFQ routes](https://github.com/cyberpaapi/rfq-app/blob/f41fca3ed98f2c64a96c895700a4d415492cb2c7/server/routes/rfqs.js) cover approvals, awards, delivery and ratings. The [evaluation rules](https://github.com/cyberpaapi/rfq-app/blob/f41fca3ed98f2c64a96c895700a4d415492cb2c7/shared/evaluation.js) check price coverage, total cost and split awards. This was the latest RFQ backend I found on the supplied account. The older OPRO catalogue alone cannot establish those rules.

The source supports a product walkthrough. It does not establish a particular client, production rollout, time saving or revenue result. Keep the separate Opro Maldives example independent. Only the RFQ walkthrough was added to the knowledge library.

| Other matching source | What it supports | Limit |
| --- | --- | --- |
| [Proofit application](https://github.com/cyberpaapi/proofit-app/blob/7abf0eb68e83400bcc1a2bf5333dcf6e78e3735a/api/workspace.ts) | Workspace revision checks when saving reports. See also [report syncing](https://github.com/cyberpaapi/proofit-app/blob/7abf0eb68e83400bcc1a2bf5333dcf6e78e3735a/src/lib/report-sync.ts). | The marketing site is a separate repository. |
| [OKNO owner workspace](19-project-sources.md#okno-modhomes) | The local Signature collection, published content and enquiry handlers. | Confirm whether enquiries are enabled for the installation. |

No separate Shapotools or NHB backend was verified on that account.

## Before the next call

1. Reload the local unpacked Chromium extension and refresh Google Meet. Get consent for transcription and coaching.
2. Leave **Include my microphone** selected to capture both sources. The microphone stays active even if muted in Meet. Use headphones to reduce acoustic echo.
3. Leave **Use Meet captions** clear for bilingual audio. English and Hinglish work on either channel in one session. Start transcription. Wait for **Listening** and say “Mic check.”
4. Ask a second participant to say a project name, an amount and a condition. Check **Latest transcript** for both labels. Ask them to repeat an unclear name or share the repository link before relying on it.
5. Ask about the RFQ app. Check the cited case and the expanded bullets. Verify the amount and condition in the saved notes after the call.

**You** identifies the microphone. **Meet participants** identifies audio from the tab. Everyone on that tab shares the label. For named speakers use Group call and Meet captions. Firefox uses captions. Chromium also offers **Use Meet captions** without a roster. Enable CC in Meet and verify the words on screen. In this mode Meet Bot reads the captions as supplied and does not open its own microphone or contact Deepgram. Recognition depends on Meet's caption settings. GPT suggestions and summaries still use OpenAI. The workspace runs locally. Audio mode sends speech to Deepgram and GPT coaching sends conversation context to OpenAI.

## What changed and what to verify

- Chromium sends 16 kHz PCM from the tab and optional microphone. With both enabled the channels have independent finalization and deduplication. Tab-only capture remains mono. See [Deepgram multichannel](https://developers.deepgram.com/docs/multichannel).
- Echo cancellation and noise suppression stay on by default. In a quiet room with headphones, **Headphones only · turn off mic filters** disables echo cancellation, noise suppression and automatic gain control. This recovered more of a synthetic opening sentence during simultaneous speech. Some Hindi words still came through incorrectly. Leave the option clear on speakers to reduce echo.
- The speech model remains Nova-3. The bilingual audio profile uses 200 ms of silence for endpointing. A single stream carries English and Hinglish. Very short unfinished phrases such as “एक ऐसा system” stay in the recent conversation without an immediate coaching request. [Vocabulary hints](https://developers.deepgram.com/docs/keyterm) include the agency's product names and procurement terms. Hints cannot guarantee the spelling of a new repository.
- A selected suggestion stays visible until you move on. Use the arrows to browse, or Latest to jump to the newest suggestion. A voice check clears after five seconds. The transcript panel retains six finalized turns while open in the call.
- Standalone controls such as “share this tab instead” remain in the transcript. New controls do not become project tasks or invalidate an approved scope. A substantive new turn still requires checking the plan. Previously approved summaries and historical notes remain unchanged.
- The project review can flag old selections whose classification has changed. Review new evidence before accepting it. A demonstration readout without a supported buyer request belongs in discussion.

## Verification limits

See the [follow-up streaming comparison](18-hinglish-transcription.md) for the delay and word errors by model and silence setting. The defaults described above are unchanged.

The synthetic English test included a second approval above ₹50,000. English and Hindi modes retained “above” in the direct comparison. General multilingual mode returned “about” on that sample. The Hindi test included supplier quotations, a spoken RFQ question and delivery costs. Vocabulary hints corrected one “location” substitution in direct streaming. The browser test also exercised overlapping speech, saved notes and live GPT coaching. A synthetic voice test cannot estimate accuracy for human accents, laptop echo or a noisy room. Do not quote a word error rate from it.

Run `npm run check` and `npm test` for the offline checks. With the local server running and Playwright available, `node test/browser/local-cues.mjs` exercises the packaged overlay. Keep private recordings and transcripts out of test fixtures.
