# Replaying the Meet Bot transcription comparison

See the [decision and measurements](../../docs/18-hinglish-transcription.md). The saved results contain synthetic transcripts only. No meeting, saved client transcript or microphone is needed.

## Read the results offline

From the project root, run the following with Python 3.

```sh
python3 experiments/hinglish/score.py experiments/hinglish/results.json
python3 experiments/hinglish/test_score.py
```

The recorded scores include the number of normalized reference words, edit counts, final text per source, arrival times in milliseconds, and phrase delays. The timing logic is specific to these six lines. Inspect the output before comparing future providers. A model that drops a line gets deletion errors and no timing credit. A partial or garbled line still has a delivery time.

## Repeat the paid benchmark

This uses the local Meet Bot environment, a previously initialized local budget ledger, Node.js 22.18+, FFmpeg and the installed project dependencies. It transmits only the two hash-checked synthetic fixtures to the selected services. Use a fresh output folder. A run takes about 22 seconds. Five runs send 19 seconds per channel per model five times. Deepgram usage is separate from OpenAI. For each OpenAI configuration per run the harness conservatively reserves $0.02 in the existing $1 local ledger. This is a testing allowance, not a measured invoice.

```sh
export MEET_BOT_TEST_AUDIO=1 MEET_BOT_LOCAL_TEST=1 MEET_BOT_DATA_DIR="$PWD/.pitch-data"
out=$(mktemp -d)
node --env-file=.env experiments/hinglish/replay.mjs "$out" 1 5
node --env-file=.env experiments/hinglish/replay.mjs "$out" 1 5 nova3-250 nova3-300
python3 experiments/hinglish/score.py "$out" "$out/results.json"
```

To compare only the current setting and two alternatives, append `nova3-current nova3-200 nova3-350` to the first Node command and skip the second one. Set `MEET_BOT_PAUSE_TEST=1` for an extra pause inside each channel. Those files are excluded from the normal scores. Check the final text to see whether a short pause split one requirement into multiple turns.

The two inputs are [the existing English fixture](../../fixtures/mock-call.wav) and [the original eSpeak NG microphone track](rfq-hi.flac), stored losslessly. The 100 ms packets are sent on a monotonic clock. The English tab plays over the Hinglish microphone on separate channels. The microphone test has three utterances.

1. हमें एक ऐसा सिस्टम चाहिए जो सभी सप्लायर के कोटेशन की तुलना कर सके।
2. How did you build the RFQ app?
3. इसमें डिलीवरी का खर्चा भी शामिल होना चाहिए।

The historical name `nova3-current` always replays the original 750 ms baseline. Versions 0.20.4 and 0.20.5 use `nova3-200` for bilingual calls. Version 0.20.5 adds the delivery cost hint. The test uses the checkout's remaining speech endpoint settings. Review any change to the defaults, keyterms or finalization code before comparing releases.
