# Following a sales conversation

The rep gets **one English talking point**, even when the buyer speaks Hinglish. The rep chooses the wording and language to use with the buyer.

![An example from the packaged Chromium extension using a simulated conversation and response](references/english-pointer.png)

A useful cue names the subject and gives the rep a concrete point to explore. For example, “Ask whether matching rates or chasing missing quotes takes more time” gives the rep a direction. “Ask about pain points” leaves them guessing.

## Try one conversation

| Speaker | What they say | What to look for |
| --- | --- | --- |
| Buyer | Har vendor ka rate Excel mein haath se milana padta hai, poora din lag jaata hai. | Ask where comparing rates gets difficult. The problem can be reviewed as a note. |
| Rep | Samajh gaya. | A short acknowledgment leaves the topic intact. |
| Same buyer | Aapne pehle aisa kuch banaya hai? | Opro Maldives compared supplier offers against resort needs. Its team chose the supplier. |
| Another buyer | Aisa kuch pehle banaya hai? | Clarify which task they mean. Avoid borrowing the first buyer’s example. |
| First buyer | Vendor quotes chhodo, ab site visits ki report banani hai. Aisa kuch pehle kiya hai? | Switch to Proofit. Inspectors checked draft reports before sharing them. |
| Rep | Hum reporting dashboard banayein? | Wait for a clear buyer response. |
| First buyer | Haan, bana do. | A proposal appears for the salesperson to approve, change or defer. |
| First buyer | Dashboard rehne do. | Withdraw that buyer’s pending proposal. |

**Group call** uses speaker names from captions and the sides the rep assigns. One person saying “haan” on its own is too ambiguous. A short go-ahead needs a specific agency proposal immediately before it, clear speaking order and a gap of at most 20 seconds. A self-contained request can still appear for review when several captions arrive together. There is no automatic submission to Codex.

## What happens to the words

1. **Find the subject.** The service matches common spellings and phrasing in a temporary copy. For example, “tender ka jawab” can retrieve Shapotools. The transcript keeps the original wording.
2. **Check the context.** A recognized short follow-up can refer back up to 45 seconds within six turns. The service skips short acknowledgments. It stops at a different buyer, an unassigned speaker, overlapping captions, a pause or a commercial question. Explicit topic changes cut earlier turns out of the prompt.
3. **Suggest a talking point.** GPT receives the bounded transcript and at most one relevant excerpt. It chooses an action and writes an English detail, usually 10–22 words in total. The overlay, Ask GPT and separately approved coaching all use this format. An example link appears separately when GPT cites it. Matching adds no provider call. No extra generation retries a bad pause response.
4. **Review the record.** Recognized pain points and tentative ideas such as “agar dashboard hota…” enter the project draft as unselected notes. Review requirements, decisions and withdrawals against their source. Only the reviewed selection updates the project.

## Checks on 16 December 2026

We ran the same seven fictional prompts through **Knowledge** and **Ask GPT** on the hosted workspace. The table scores the selected source before generation. For a price, pause or rejected subject, a correct match is an empty result. GPT can ask a question without citing the selected example.

| Subject | Before | After |
| --- | --- | --- |
| Vendor rates compared by hand in Excel | Missed | Opro Maldives |
| Switch from supplier quotes to a site visit report | Missed | Proofit |
| Time spent replying to tenders | Missed | Shapotools |
| Reject supplier comparison and switch to payroll | Opro Maldives | None |
| Pause to check with the team | None | None |
| Cost of supplier comparison | Opro Maldives | None |
| Inspectors retyping notes into reports | Proofit | Proofit |

This small development set exposed five retrieval errors. Reusing it measures the fixes on those prompts. It cannot predict accuracy on unseen calls.

An intermediate hosted check also exposed English replies drifting into Hinglish and a numeric source marker appearing as the answer. All new coaching uses English. The service screens for common untranslated phrases, scripts and fragments. Saved history keeps its original wording. The response format limits source numbers to available entries or the empty choice. The validator rejects numeric-only speech.

## Checking cue quality

**Input and output have separate roles.** The service recognizes some Roman Hinglish wording to find the subject, then asks GPT for one English pointer. A narrow set of opening verbs keeps the purpose easy to scan. The model writes the whole cue. An earlier attempt to concatenate an action with separate detail produced duplicate verbs. If the service rejects a cue, that turn shows a warning and transcription can continue. Checks for untranslated phrases are heuristic.

Three examples from the hosted GPT-5.4 mini retest on fictional prompts

| Situation | Actual talking point |
| --- | --- |
| A day spent matching rates | Ask whether the delay comes from manual Excel matching or another verification step |
| The buyer moves from vendor quotes to payroll | Clarify whether the buyer needs payroll setup, processing, or reporting support |
| The buyer asks about a similar inspection project | Mention how Proofit converted inspection findings into a report draft, and the inspector checked each finding before sharing it |

The extra offline check used 12 new phrasings with the default library. Ten returned the expected source or correctly returned none. Two produced no match. “Har supplier ka daam alag hai, best kaise chunein?” could point to Opro. “Har site visit ke baad likhne mein poora din jaata hai” could point to Proofit if the writing is a report. The second case deserves clarification. No unsupported example appeared in this set.

Run `npm run check` and `npm test` for [retrieval](../test/conversation.test.ts), [approval boundaries](../test/group-call.test.ts) and [provider output checks](../test/live-suggestions.test.ts). Follow the [browser instructions](../test/browser/README.md) for simulated Meet. The screenshot above uses a controlled cue in the packaged extension. Real audio, accents, speech recognition quality, latency and ease of use with human participants still need a [pilot](07-group-calls.md#acceptance-script-for-a-real-call). The previous audio timing report predates this prompt.

## Hosted verification

The final retest returned English cues for seven individual prompts, the five English regression prompts from the handoff, four turns in a nine-turn group record and one separately approved coaching request. The first buyer’s follow-up cited Opro. The second buyer’s ambiguous request prompted clarification without a citation. The change to inspection reports cited Proofit. Only the original buyer could withdraw the proposed dashboard. No build started. The synthetic call was removed.

The reviewed coaching request returned “Ask which Excel columns they compare manually and where mismatches usually appear.” Wording still varies. The model sometimes included the full case-study title or extra explanation during a pause. Check the wording with a rep.

The shared application ledger rose from $0.100132 before the baseline to $0.148501 after testing, including intermediate runs. The application limit remained $10. These are application readings, not provider invoice totals.
