# Give the rep context for one call

A purchasing lead wants to compare quotes across three properties. On the next call, a useful pointer might be **Ask whether each property chooses its own supplier or purchasing decides for all three**. The rep can use whichever wording fits the conversation.

## Before the call

1. Open **Projects** and choose the project. Click **Add prospect**.
2. Fill in any useful fields. The company starts with the project’s company and can be changed independently. Write one short buyer priority. Leave out secrets and personal details.
3. Click **Save prospect**. The agency can view or edit this contact later with **View prospect**. There is one optional contact per project. Saving the profile alone sends nothing to GPT.

## During the call

1. Start the call in the extension. Open its record on the website under **Meetings**.
2. If necessary, choose **Link to project**, select the project and save. Check the project name.
3. Click **Review call context**. Check only the details useful now and click **Use for this call**. The next live suggestion requests can include those details.
4. To stop early, open **Call context on · Review**, choose **Clear selection**, then **Stop sharing**.

![Role and buyer priority selected for a fictional call, with company left out](references/call-context.png)

The selection belongs to this call. Other meetings start with sharing off, including meetings on the same project. Group calls use it as general background. It does not identify any particular speaker or establish an agreement.

## What goes where

| Detail | Use |
| --- | --- |
| Name, phone and email | Available in the agency’s prospect editor. The live model request excludes these fields. |
| Company, role and buyer priority | Only selected fields can join the live transcript sent to GPT. The service omits fields containing obvious contact information, links or credentials. Read them before approving. |
| Saved suggestions | A cue may mention an approved detail. It can appear in the meeting record and PDF. |
| Other actions | The profile is excluded from standalone Ask GPT requests, knowledge matches, summary inputs and Codex briefs. Text people type, say or approve separately follows each feature’s own rules. |

Ending the meeting, moving it, editing or removing the profile stops sharing. Older tabs must reopen the latest details before approving. A request already underway may finish. Earlier records and suggestions remain. Use **View prospect → Remove** to delete the profile from the current workspace.

The agency shares this workspace. Prospect fields use ordinary project storage and are accessible to workspace users. Keep credentials in the separate encrypted vault. Follow team policies for consent and retention. A name or contact detail spoken on the call may still appear in the transcript.

## Verification

- [Server tests](../test/prospect.test.ts) inspect the model payload using a simulated provider, check both live paths, reload stored state, isolate calls and exercise revocation and stale tabs.
- [Browser test](../test/browser/prospect.mjs) creates a fictional profile in a disposable workspace, links a call, selects two fields, checks the mobile layout, stops sharing and removes the contact.
- The feature uses the existing live generation request. No additional model request is made to store, select or remove a profile.
- On 16 December 2026, read-only checks on the hosted workspace confirmed that an empty prospect profile and context preview loaded with a valid session, anonymous profile access was denied and the project list omitted profile contents. We did not enter real contacts or run a human Meet pilot.
