# Reviewing a project after a conversation

The client agreed to a Friday launch in Meet. On WhatsApp they moved it to Monday and dropped SMS alerts. Priya will send the designs. Nobody has confirmed who signs off.

## 1. Find the update

Link a finished Meet or recording to its project, or add a WhatsApp conversation from project history. Open **Projects** and look for **Update ready**. Open the project and click **Review update**. A live call enters the draft once it ends. Rehearsals are excluded.

The first review starts from the recorded statements. Later reviews separate previously accepted items, new evidence and statements you left out. Open a dated source link in a new tab to check the original wording. When available, the speaker and timestamp appear beside the link.

![A fictional Meet and WhatsApp update with two conflicting statements](references/project-conflicts.png)

## 2. Decide what is current

- Uncheck the old Friday launch and the original request for SMS alerts. Keep Monday and the removal of SMS alerts.
- Keep Priya’s task and the open question about sign-off. Leave both versions of a disputed statement out if nobody has resolved it.
- Read the proposed description. Edit it directly, rebuild it from the selection or keep the current description.
- **Approve update** saves the description and selected scope together. **Cancel** leaves the project untouched. Approval does not publish a sales example, send a message or launch a Codex build.

If another rep edits the notes while you are reviewing, the old draft cannot be approved. Copy any edits you want to keep, close the review, refresh and check the updated evidence.

## 3. Check the result

The project shows the accepted decisions, requirements, exclusions, tasks and questions. Check off a task as the work gets done. A written task stays linked to the original notes. A task extracted from speech is tracked in the reviewed project. Both conversations stay in history, including the outdated request.

![The reviewed project with a completed task and an unresolved decision](references/project-reviewed.png)

**Review scope** reopens the selection. When a selected statement is changed, deleted or moved, it can disappear from the evidence list. A warning asks you to review the description. Previously approved wording is retained until edited, so remove outdated or sensitive text there too. The summary is a snapshot and does not rewrite itself when someone checks off a task.

## How the draft works

The server assembles the draft when it reads the project. It uses structured notes, recorded agreements, withdrawn requests and selected English and Roman Hinglish phrases in transcripts and imported notes. The first draft costs no model credits. New evidence does not overwrite a reviewed description or replace an accepted decision by itself.

**Send selected lines to GPT** is optional. Check the selected wording for private information first. The server validates the source revision, resolves the selected IDs and sends their text, category and completion state. It omits the rest of the conversation, login vault and project description. Names inside selected sentences can still be sent. A failed rewrite leaves the editable draft available. Only approval saves the result.

Conflict checks cover some explicit exclusions, changed dates, costs and reporting frequencies. They can miss paraphrases, indirect rejections, Hindi or mixed-language exchanges and unrelated references to the same feature. They can also flag two valid milestones. Review the evidence and dates yourself. A speaker label or a model rewrite cannot establish contractual agreement.

## Checks on 16 December 2026

- [Server tests](../test/project-update.test.ts) cover conflicts, consent, stale revisions, selected-only inputs, task persistence, removals and moved sources.
- [Browser test](../test/browser/project-update.mjs) uses a disposable project and simulated GPT success and failure. It checks cancellation, mobile layout, stale approval, task completion and reload.
- A separate hosted check used four fictional statements. GPT-5.4-mini kept Monday, dropped SMS alerts, assigned the designs to Priya and left sign-off unresolved. The ledger went from $0.099771 to $0.100132. The temporary record was deleted and the project description, version and source revision were verified unchanged.
- [Conversation tests](10-conversations.md) cover how indirect problems, tentative ideas and explicit requests reach the draft.
- Real multi-person Meet testing is still open. See the [pilot script](07-group-calls.md).
