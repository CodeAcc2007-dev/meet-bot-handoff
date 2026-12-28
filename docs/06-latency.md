# Where the eight seconds went

16 December 2026 · [Back to handoff](HANDOFF.md#latency-results)

A salesperson cares about the delay from the end of a question to a usable answer. For the same five recorded questions, the median fell from **8.454 s to 1.513 s**. We kept GPT-5.4 mini. The important change was when we waited for storage and network setup.

## Evidence

| Hosted Chromium path | Median | Range | At or under 2 s |
| --- | ---: | ---: | ---: |
| 0.10, sequential saves | 8.454 s | 7.598–8.958 s | 0/5 |
| Intermediate, parallel saves and fresh HTTP | 2.264 s | 2.128–2.968 s | 0/5 |
| 0.11, parallel saves and prepared connection | 1.513 s | 1.494–1.679 s | 5/5 |

- [Matched audio runs](references/latency/overlay.csv) include all 15 timings, what we played, what Deepgram heard, the actual reply, the named source and each WAV fingerprint. Each timing column starts at the same audio end event. The columns overlap.
- [Single question controls](references/latency/controls.csv) show 8.068, 2.956 and 2.095 seconds for a separate construction supplier question. The final answer distinguished documented resort work from construction experience. This one missed the target.
- [HTTP measurements](references/latency/http.csv) cover five separate text requests. All durations are milliseconds. The two round trips already include their underlying operations. These tests exclude speech recognition.

On the first HTTP example, transcript and advice took 1,677 and 6,804 ms round trip. Five writes ran in sequence.

| Operation | ms |
| --- | ---: |
| Save transcript | 1,317 |
| Claim turn to prevent a second request | 1,268 |
| Reserve maximum estimated spend | 1,003 |
| Ask GPT | 2,017 |
| Settle usage | 1,098 |
| Save reply | 887 |

The writes totaled 5,573 ms. The model and writes together took 7,590 ms. Reads, authentication, transport and other overhead explain the remainder. The original audio control was a separate run with roughly 0.69 s to the transcript request, 1.33 s saving it and 6.03 s waiting on advice.

## How an answer gets to the screen

1. The [speech relay](../src/relay-advice.ts) hears interim speech and starts a single-use budget reservation and an [OpenAI connection](../src/response-socket.ts). No interim text goes to GPT.
2. A final transcript gets a unique turn ID. The relay checks authorization and reads current agency context in parallel. A microphone check stays local. Unused reservations are released.
3. [Context selection](../src/live-suggestions.ts) uses up to six turns, including pending speech, and eight knowledge excerpts. It puts the strongest retrieved match first. It masks common identifiers, labels mixed audio conservatively and limits text length. This cannot guarantee anonymization.
4. The server waits for a valid reservation, submits once and validates the complete response. HTTP fallback is allowed only before submission. A dropped connection after submission must never trigger a second charge.
5. The overlay receives the suggestion directly. The transcript outbox, reply saving and usage settlement can finish independently. Missing records may be retried during sync. The model request cannot be replayed by a transcript retry. A save warning means the record needs checking even if the reply appeared.

The explicit correction switched from Opro to Proofit. The budget question received no fixed quote or deadline. A pause got a short acknowledgment. An unrelated lunar rover question surfaced an irrelevant example in an earlier iteration, so the prompt was tightened. The final check gave no verified match. Speech recognition still introduced errors. Keep the exact replies for human review. No blinded quality study was run.

## Recheck

Run `python3 docs/references/latency/check.py` from the repository root to recalculate the table without a provider call. Add `--audio` with eSpeak NG installed to regenerate and check the five WAV hashes. Voice data or software version changes may alter the bytes.

For a new live benchmark use the same scripts and order, a fresh simulated call for each package and the same hosted server. Start with a microphone check. Play one WAV at a time in the tab, timestamp the audio ended event, first matching transcript and completed worker reply, then locate that full reply in the overlay accessibility tree. Allow 1.9 s after each answer. Compare the saved record, citations, corrections and ledger delta. Keep test credentials and raw logs private. The historical intermediate build is represented by its measurements.

Five examples cannot establish a production percentile. Measure overlapping voices, relay renewal, short turns, slow networks and a consented two-person call separately. Firefox captions and website rehearsals use the HTTP path. Avoid sending unfinished speech or displaying an unverified answer just to lower the timer.
