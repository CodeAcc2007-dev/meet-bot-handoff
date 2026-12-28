# Readings for the Meet Bot MVP

Read the [MVP plan](01-mvp-plan.md) first. Then take these one at a time, as you reach that step in the build. The short notes tell you what to look for in each source.

## 1. How a panel sits beside or over Meet

Start with **Meet Translate’s panel source**. Read `createPanel`, the three drag functions, and `toggleMinimize`. See where the extension adds its own element and how it keeps the panel inside the viewport. That explains most of what our first overlay needs. [Meet Translate on GitHub](https://github.com/haminh7036/meet-translate/blob/f4a39c2b3d3b9839e038215e13792b244d034763/src/content/panel.ts#L43-L214)

If you’re comparing a docked panel with a pop-out, read the examples for a site-specific side panel and François Beaufort’s sections on opening and closing a Document Picture-in-Picture window. [Chrome Side Panel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel) · [François Beaufort on Document Picture-in-Picture](https://developer.chrome.com/docs/web-platform/document-picture-in-picture)

## 2. How search finds company evidence

Read Daniel Ford’s **Introducing Contextual Retrieval**. Start with “A primer on RAG” and look at the diagram that combines keyword and semantic retrieval. Then read the first part of “Further boosting performance with Reranking.” You should be able to explain why searching for a project by name and finding a project from a paraphrase are different tasks. The published measurements come from Anthropic’s evaluated datasets. We’ll run the comparison on our own catalog. [Daniel Ford, Anthropic](https://www.anthropic.com/research/contextual-retrieval)

When you’re ready to implement the simplest baseline, read **Parsing Queries** and **Ranking Search Results** in PostgreSQL’s docs. Look at `websearch_to_tsquery` and `ts_rank`. Exact company facts still use a direct lookup of the approved record. [PostgreSQL text search](https://www.postgresql.org/docs/current/textsearch-controls.html#TEXTSEARCH-PARSING-QUERIES)

## 3. How the extension gets the call audio

Read **Audio recording and screen capture**, starting at “Tab capture based on user gesture” and continuing through “Record audio and video in the background.” Trace three things in the example: where the user action comes from, which code consumes the stream, and why it connects that stream back to the speakers. The same ideas apply to capturing audio alone. [Chrome Extensions team](https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture#tab-capture-based-on-user-gesture)

## 4. How continuous speech becomes usable turns

Read Jesse Hall’s **Turn detection for voice agents**. Focus on “What is turn detection?”, the difference between voice activity detection and endpointing, and how the endpoint affects latency. The useful question for our product is when the rep has enough of the client’s thought to search. [Jesse Hall, LiveKit](https://livekit.com/blog/turn-detection-voice-agents-vad-endpointing-model-based-detection)

Read the examples in Deepgram’s guide. Follow a long question across multiple finalized segments and notice which event indicates a pause. This is the part you’ll need when wiring the first speech-to-text prototype. [Deepgram on endpointing and interim results](https://developers.deepgram.com/docs/understand-endpointing-interim-results)

## 5. How to tell whether the copilot is correct

Read **Your AI Product Needs Evals** by Hamel Husain. Start at “The Types of Evaluation” and read Level 1 and the logging and human-review portions of Level 2. The real estate assistant example shows how observed failures turn into repeatable checks. [Hamel Husain](https://hamel.dev/blog/posts/evals/)

For answers backed by sources, read Eugene Yan’s **Evaluating Long-Context Question & Answer Systems**. Look at the part on QASPER and its evidence selection measure. It gives a concrete example of scoring whether the answer is supported separately from whether it sounds right. [Eugene Yan](https://eugeneyan.com/writing/qa-evals/)

## 6. How to find silent failures

Read Rob Ewaschuk’s **Monitoring Distributed Systems**. Focus on “Symptoms Versus Causes,” “Black-Box Versus White-Box,” and “The Four Golden Signals.” Apply the distinction to a socket that is connected while the UI receives no new text. The socket is an internal signal. The stale transcript is the symptom a rep experiences. [Rob Ewaschuk, Google SRE book](https://sre.google/sre-book/monitoring-distributed-systems/)

When setting stage deadlines, read Marc Brooker’s sections on timeouts and retries. Think through what happens if we get a provider timeout while the client is already asking a new question. [Marc Brooker, Amazon Builders’ Library](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)

## 7. How a demo request becomes a verifiable preview

Read **Creating your first schema** through properties, required fields, and nested data. A schema describes which fields are valid. It gives the template renderer a predictable input even when a model writes the first draft. [JSON Schema project guide](https://json-schema.org/learn/getting-started-step-by-step)

Then read Malcolm Featonby’s **Making retries safe with idempotent APIs**. Focus on “Retrying and side effects,” “Retries and semantic equivalence,” and “Same client request ID, different intent.” Map that to pressing Build twice and to clicking Build again after changing the threshold. [Malcolm Featonby, Amazon Builders’ Library](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/)

## First reading session

Read the plan, then read the LiveKit turn-detection article and the first three sections of Anthropic’s retrieval article. Walk the purchase-approval example through your own words. Identify when enough text exists to search, what approved evidence would support the answer, and what the panel should show if the evidence is missing.
