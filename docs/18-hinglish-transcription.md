# Which speech settings work best for Meet Bot?

25 December 2026 · Local benchmark with live speech APIs

**Local version 0.20.5 uses Nova-3 Hindi with 200 ms of silence for English and Hinglish calls.** It tied for the fewest word errors on the Hinglish track and returned the full utterances fastest. The 750 ms baseline is preserved in the replay script.

## What to check during a call

Open **More controls → Latest transcript**. A note such as **Confirm “delivery”** means the recognizer was unsure. Ask whether freight is included. The note stays out of the saved words and build prompt. It checks selected words and numbers with confidence below 0.70 and cannot detect every omission.

For caption mode, wait for **Captions** on the Meet Bot overlay before speaking. The reader excludes the visible text when it starts. If Meet rewrites that earlier text and the boundary is unclear, the reader can skip that update to keep earlier discussion private.

## Stress checks on 0.20.5

- The packaged Chromium mock call saved all six lines and returned three English cues. It preserved supplier quotations, delivery costs and the second approval above ₹50,000. A separate captions test saved two mixed-language turns without opening audio capture.
- A browser redraw changed digit grouping, punctuation and an unfinished Hindi word in pre-start captions. Only the two subsequent lines were saved once the reader was active. An earlier test injected the first line before the reader was ready. That line was excluded.
- The audio verifier ran 30 combinations of mono, stereo, partial packets, connection startup, normal listening and stream renewal. It checked final audio and repeated stop requests. A separate forced storage failure produced a visible error. A blocked older meeting stayed queued while the new meeting synced in order.
- The relay preserves confirmed speech on provider disconnect and splits long turns at the 8,000-character storage limit. Caption edits and Hindi vowel marks are covered by regression tests. The assistant skips acknowledgments and unfinished requests. A correction about another app cannot cancel an RFQ proposal just because they share the word “app”.
- The additional vocabulary hint **delivery cost** recovered “delivery” on a rapid English-to-Hindi switch. The microphone result still omitted “खर्चा” and flagged “delivery” for confirmation. The other channel preserved the full phrase. A mid-sentence pause can still produce “location” for “quotation”. Shorter pause detection, forced finalization and audio filters did not reliably fix this. No replacement words are invented.

The comparisons below predate the additional vocabulary hint. They are benchmarks of the original inputs, not accuracy guarantees for live calls. The latest checks used synthetic audio, simulated Meet pages and the real speech and coaching services. A live human call and Firefox runtime remain unverified in this pass.

## What a salesperson would notice

- **The RFQ question came through sooner.** The previous 750 ms setting bundled all three microphone lines into one result. By the time the first request reached the coach, the speaker had already asked about the app and added delivery costs. At 200 ms each arrived separately.
- **A missing word changed the brief.** All five 200 ms runs preserved supplier quote comparison, the RFQ question, delivery cost and the instruction to route requests **above** ₹50,000 to finance for a second approval. GPT-4o Transcribe often handled the opening Hindi more faithfully, but lost the word “delivery” in every scored run. Nova-3 multilingual changed “above” to “about.”
- **Fast recognition still needs context.** In a separate break test we inserted 320 ms of extra silence in the first Hindi sentence and in the English approval instruction. At 200 ms the first request split into two fragments. With that pause, all tested Nova-3 Hindi settings misheard “quotation” as “location.” The app should buffer unfinished phrases before offering advice and ask for confirmation if a critical term is unclear.

## Results

Each row uses five replays of the same six lines. The two middle timing columns measure the three Hinglish lines only. All times are seconds from the end of speech to a final transcript, including the wait for silence. P90 is the delay at or below which 90% of delivered lines arrived. The range shows the fastest and slowest run medians across **both** tracks. Coverage counts lines with a final result, including mistranscriptions. Missing lines count as deletions in word error rate and are excluded from latency.

| Configuration | Hinglish word error ↓ | English word error ↓ | Hinglish median | Hinglish P90 | Both tracks, median range | Coverage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Nova-3 Hindi · 200 ms** | 10.3% | 0.0% | 0.76 | 0.80 | 0.76–0.84 | 30/30 |
| Nova-3 Hindi · 250 ms | 10.3% | 0.0% | 0.85 | 0.90 | 0.82–0.90 | 30/30 |
| Nova-3 Hindi · 300 ms | 10.3% | 0.0% | 0.85 | 0.93 | 0.85–0.91 | 30/30 |
| Nova-3 Hindi · 350 ms | 10.3% | 3.1% | 0.97 | 3.25 | 0.93–0.98 | 30/30 |
| GPT-4o Transcribe | 11.0% | 0.6% | 1.22 | 1.30 | 1.14–1.28 | 30/30 |
| Nova-3 Hindi · 750 ms (previous) | 13.8% | 0.0% | 4.59 | 6.95 | 1.29–1.41 | 30/30 |
| GPT-4o Mini Transcribe | 17.2% | 3.1% | 1.10 | 1.21 | 1.09–1.16 | 30/30 |
| Flux multilingual 1.5 | 48.3% | 6.2% | 1.07 | 2.95 | 0.78–0.85 | 30/30 |
| Nova-3 multilingual · 350 ms | 51.7% | 3.1% | 4.08 | 5.25 | — | 25/30 |
| GPT Live Transcribe | 53.8% | 0.0% | 1.13 | 1.31 | 1.07–1.27 | 30/30 |
| Nova-2 Hindi | 100.0% | 3.1% | — | — | — | 15/30 |

The combined median across both tracks fell from 1.39 s to 0.77 s. For the Hinglish track alone, the drop from 4.59 s to 0.76 s reflects the short pauses in this particular sample. A person who pauses for longer between sentences may see a smaller gain. The 200 ms result had 15 errors across 145 repeated Hinglish word positions, GPT-4o had 16. That one-word margin is too small to establish a general accuracy advantage.

## How to interpret the numbers

- **Audio.** The original mock Meet used an English approvals fixture on the tab and a synthetic eSpeak NG Hindi/English microphone track. Both play simultaneously on separate channels. The microphone has 29 normalized words and the English track has 32. Each replay lasts 19 seconds including trailing silence. The old screencast had no audio track. Five repeats measure consistency on these voices, not five independent conversations.
- **Timing.** The runner sends 100 ms frames at real-time speed. Acoustic endpoints came from FFmpeg silence detection at −39 dB. It times final text, since partial transcripts can change. If multiple sentences arrive together they share one arrival time. It excludes connection setup, browser microphone processing, GPT suggestion generation and overlay rendering. This measures when the coach can receive text.
- **Model setup.** Nova ran through Meet Bot's actual two-channel relay at 16 kHz. Nova-3 used the app's vocabulary hints. Nova-2 used no hints. Flux used two independent streams with English/Hindi hints, the same keyterms and a 500 ms end timeout. OpenAI used two 24 kHz WebSockets, bilingual instructions, the same vocabulary and a client-side 350 ms silence detector. These are practical streaming configurations. Different turn detectors affect the results.
- **Controls.** The nine primary configurations ran concurrently in five rounds, rotating launch order. The 250 and 300 ms checks followed in a separate batch. Connection failures and missing text are tracked separately. The pause test is excluded from the main table. No error-free handshake was counted as evidence that transcription succeeded.
- **Scoring.** Count word substitutions, insertions and deletions divided by reference words. Normalize punctuation, case, amounts and listed transliterations. Do not forgive changes to quantities, threshold direction or project names. Romanized Hindi can have spellings outside the normalization list. Check the transcripts alongside the scores.
- **Next validation.** Test the leading settings on a consented human Hinglish recording that includes interruptions, corrections, accents and prices. Review false starts, missed requirements and the delay to a useful suggestion before treating the synthetic results as representative of client meetings.

## Follow-up checks on 0.20.4

The packaged Chromium extension saved six final lines from a mock Meet using the speech and coaching APIs. The microphone switched between Hindi and English while the tab played English. All three coaching cues were English. The saved notes retained the second approval above ₹50,000. No language selection was needed.

A harder synthetic test put English and Hindi directly next to each other on both channels. Both produced mixed-language text in the same turn. One delivery-cost clause went missing. Broader vocabulary hints then caused a quotation to be misheard as a location, so the narrower list was retained. Check important amounts and requirements aloud.

An offline feasibility check used the cached [faster-whisper](https://github.com/SYSTRAN/faster-whisper) medium model on the laptop GPU. Automatic detection misidentified the first synthetic Hindi segment as Hungarian. Forcing Hindi degraded English. A separate check of a user-provided voice note ran locally only. This was an exploratory check, outside the five-run comparison.

For calls where a separate speech API fee is undesirable, enable **Use Meet captions** and [turn on captions in Meet](https://support.google.com/meet/answer/9300310?hl=en). A simulated caption feed preserved a mixed Hindi and English sentence and the reply, with no audio capture document opened. This checks ingestion, not Google's recognition accuracy. OpenAI coaching and notes remain metered.

## Evidence

[Reference audio and reproduction instructions](../experiments/hinglish/README.md) · [All final transcripts and timings](../experiments/hinglish/results.json) · [Pause test](../experiments/hinglish/pause-test.json) · [Scoring code](../experiments/hinglish/score.py)

Provider settings follow the [Deepgram model guide](https://developers.deepgram.com/docs/models-languages-overview), [Flux streaming guide](https://developers.deepgram.com/docs/flux/quickstart) and [OpenAI realtime transcription guide](https://developers.openai.com/api/docs/guides/realtime-transcription).
