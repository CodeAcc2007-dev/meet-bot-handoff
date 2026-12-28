# How we check sales coaching

> Historical design or offline evaluation. See the [current developer handoff](HANDOFF.md) for the GPT call flow and storage model.

## During a call

Finalized speech can trigger a local suggestion, a question for the rep to ask, or a draft build brief. Greetings and clear exclusions should stay quiet. A matching agency fact carries its source. An available prototype can be suggested as a demo on the meeting that created it. A demo does not establish that AlphaCode delivered similar work for a client.

For an optional OpenAI coaching question, the rep reviews the text to send and any accompanying source passage. A changed or deleted passage requires a fresh review. Only the approved inputs go into the model request. The saved question records which turn prompted it. A note of client agreement and permission to send a model request are independent.

## Reproduce the local check

From the project directory, run `node --test test/sales-eval.test.ts`. Each case has a transcript line, an expected cue or source, and an expected decision about offering a build. The fixtures include a meeting-local demo and one custom knowledge entry alongside the seven agency entries.

| What we measured | Result on the labeled set |
| --- | --- |
| Correct source or response category | 48 of 48 |
| Correct decision to offer or withhold a build | 48 of 48 |

The cases cover greetings, uncertainty, an explicitly excluded topic, missing company figures, unsupported pricing, an agency reference, an available demo, and text with filler words or irregular punctuation. One example checks that a prototype cannot be cited as delivered project experience. Another checks that a request for a minute to discuss budget does not trigger a build.

## Check consent and recovery

Run `node --test test/sales.test.ts` for multi-turn and storage checks. These tests exercise commercial agreement, withdrawn requirements, saved call history and exact input review. A controlled OpenAI response lets the tests inspect the submitted fields, simulate malformed output and verify that duplicate submissions do not generate another question. They also check that fresh transcript lines survive while a request is in progress.

## What the results cover

These are authored regression examples used while developing the rules. They give repeatable results for known cases. They do not estimate accuracy on unseen sales conversations. Retrieval uses matching terms, curated aliases and paired subject and task phrases. A short follow-up can reuse a recent case match. Price objections, existing systems, privacy and closing questions take priority over generic case suggestions. A paraphrase, conflicting sources, or a recognition mistake that changes a product name can cause a missed match. The offline suite does not measure speech recognition accuracy, latency during a real two-person call, or the usefulness of live OpenAI wording.

For an agency pilot, label previously unseen call excerpts before running them. Record the source a rep should see, whether the assistant should stay quiet, and whether someone explicitly requested or withdrew a build. Review incorrect source claims first. Score live questions separately for relevance, plain language, and whether the client already supplied the answer.
