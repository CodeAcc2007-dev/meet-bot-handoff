# Using completed work on the next call

A prospect asks, “Can you route new leads to a reviewer?” A salesperson should be able to mention a relevant delivery without exposing the client’s private discussion.

## 1. Check progress

Open **Projects** and choose a project. **Progress** shows completed tasks, the first open task from the newest applicable conversation and the most recent decision. Each link opens the original meeting or WhatsApp entry. Within one record, the first written decision takes precedence over automatically detected agreements.

Written requirements and decisions count toward **Planning**. Approved builds and previews can advance the automatic stage. A manual stage takes precedence. Rehearsals stay out of progress. The project description remains editable and is never rewritten by GPT.

## 2. Approve an example

1. Open the source record and review the delivery notes. Mark a task complete only if the work is done. On a **Live** or **Completed** project, written discussion notes can also support an example.
2. Return to project history and choose **Use as sales example** under the finished conversation.
3. Enter a short title and one verified claim. Describe what was delivered, who reviewed the result and what the system actually did. Omit private names, numbers, logins and unverified results. Add a public case study link only if it is safe to open.
4. Choose **Approve for sales**. This approves reuse throughout the agency. It cannot start a build.

![Reviewing a fictional example against private notes](references/project-approval.png)

Each source conversation supports one example. **Review example** edits it. **Knowledge → Remove** withdraws it. Changing notes or reopening a task pauses reuse until the team reviews it again. Moving or deleting the record removes the linked entry. Rolling back a Live or Completed stage pauses examples supported only by that stage and written notes. Already saved suggestions preserve the evidence quoted at the time.

## 3. Check what a question retrieves

In **Knowledge**, type a question and select **Check match**. This checks the source for one standalone question. It costs no GPT credit and creates no call. Open the source record to verify it. For a miss, improve the wording with the terms a prospect would use.

![Checking which example supports a prospect question](references/knowledge-match.png)

## 4. What reaches GPT

The live service sends up to six recent turns and at most one matched excerpt. Project evidence contributes up to 80 characters of title and 430 of approved copy. The private source record, reviewer identity, project login vault, repository list and public link are excluded from the model input. Words people say in the current meeting can still include names or sensitive details. The salesperson must review the claim and any public URL.

The matcher checks titles, shared terms, common variants and curated case aliases. Equal custom matches, unsupported topics and commercial promises can return no example. GPT still writes the reply. A short follow-up can reuse the preceding topic for up to 45 seconds. The previous speaker’s topic is excluded for different named clients, overlapping captions or explicitly unassigned speakers. Mixed audio cannot reliably distinguish people.

A source match alone cannot verify a claim, an industry match or delivery quality. A completed task can be administrative. Confirm delivery independently before approving. Unusual paraphrases, Hindi and mixed-language wording need more evaluation. Matching uses English terms and [selected Roman Hinglish phrases](10-conversations.md). It requires no embedding service or separate search database.

## Verification

- [Project and retrieval tests](../test/project-intelligence.test.ts) cover stale approvals, source changes, deleted evidence, conflicting matches and private fields. Both the fast relay and the saved-turn path receive the same approved copy.
- [Browser checks](../test/browser/history.mjs) exercise the project, WhatsApp notes, approval, match preview, pause and reapproval at desktop and mobile widths in a disposable workspace.
- [Call questions](HANDOFF.md#five-turn-check) cover a relevant example, an explicit correction, a deadline, a pause and an unsupported request. Check citations separately from whether the reply is worth saying aloud.

### Hosted results on 16 December 2026

[Questions, citations and answers from both runs](references/project-retrieval.csv) use fictional questions against the existing hosted agency library. The six standalone previews selected Opro, Proofit, no fact for three unsuitable questions, then Shapotools. The GPT-5.4-mini checks used **Ask GPT** for the first five questions in each run. Every response had the expected citation or no citation. The ledger stayed unchanged during previews and rose from $0.094614 to $0.099771 across ten generated replies.

One reply initially asked another question after the prospect requested a pause. The retest stopped after the acknowledgment. The second Proofit response cited the correct case but said little about the work. Keep scoring usefulness separately. These calls measured selection and wording only. Live meeting latency and recognition accuracy require a separate pilot.

### Next priorities

1. [Project updates and conflict review](09-project-updates.md) are available. Verify proposed changes with a sales rep before wider use.
2. Evaluate phrasing, speaker changes and Hindi-English questions on an agency-reviewed set. Score source selection, factual support, useful wording and response time independently.
3. [Optional prospect context](11-prospect-context.md) is available. [Google Calendar sync and project linking](12-google-calendar.md) are ready for agency consent and a live check.
4. Improve generated demo design and interaction checks. Review the [presentation rehearsal](05-presentation-handoff.md) on a live call. Animation stays deferred.

## Selective coaching in the local extension 0.20.2

The transcript keeps all turns. Simple acknowledgements, pauses, meeting logistics and immediate repeats can skip GPT. For other turns GPT can stay quiet. A skipped turn is a completed decision and can be replayed without another charge. A provider failure still shows a warning.

The overlay shows one English pointer. Select **View more** to keep the supporting bullets visible as the conversation continues. **View less** hides the extra detail. The selected suggestion stays in place. Use the arrows to browse, or Latest to jump to the newest suggestion. A voice check clears after five seconds. Saved talking points can be reopened in the meeting record.

Direct project questions use the current knowledge entry. The approved master supplies OKNO on slide 7, NHB Ball & Roller on 9 and Shapotools on 4. NHP is a speech alias for NHB. Reviewed bullets cover the customer problem, workflow, human decisions and a follow-up. Verify technical stack, pricing and results separately if the evidence does not cover them. Editing or removing an example disables its original prepared bullets.

Run `node test/browser/local-cues.mjs` after building the local extension. The browser test injects synthetic state into the real Chromium overlay on a simulated Meet page.
