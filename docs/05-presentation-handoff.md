# Sales presentations

## Start with the AlphaCode master

Follow the [private pitch test](14-pitch-test.md). Run `npm run pitch` with the installed private assets. Choose **Presentation** in the sidebar or **Meetings → Master PPT**. This opens the original without creating a call. On a live call choose **Open pitch & studio** from the overlay, pick an optional contact and choose **Start pitch** or **Prepare privately**. A previously saved deck keeps its original order.

The master has twelve slides. The OKNO overview is on 7 and its video plays on 8. NHB Ball & Roller is on 9 and its video plays on 10. How we work and Next steps follow on 11 and 12. Choose **Create slide** or **Animate** to open the corresponding editor. For slides, **Write locally** also works without a provider. Recordings of new explainers are separate from their editable PowerPoint handouts.

## Try the older supplier exercise with a colleague

The internal test fixture remains at `#slides` for regression checks. The sample covers a buyer’s dilemma, Opro Maldives, a comparison of two fictional quotes and a proposed next step. The amounts and dates are illustrative. They describe neither Opro’s pricing nor a commercial offer from AlphaCode.

1. Open the client tab. In Meet, share only the tab titled **AlphaCode AI · Presentation**. Keep the presenter controls in your own tab.
2. Return to the presenter. Check the private talking point, read what is up next and choose **Show next**. Ask your colleague which slide they can see.
3. Select another slide in the order to preview it privately. Choose **Show selected** when ready. **End presentation** clears the client screen.
4. Use **Download PowerPoint** for an editable copy. This includes the whole approved slide order. Remove any unwanted slide before sending a file.

The rehearsal is read-only. Changes to a real deck belong to its meeting. The [design proposal](13-on-demand-studio.md) explains the rationale for the private drawer.

## During a meeting

From the extension menu, open the meeting record and select **Presentation**. You can also open the record in Meetings. If the private master is missing, review the fallback slides and select **Use this design**. This saves the deck for this call. Other signed-in agency users can open it.

The presenter checks the latest saved turn about every three seconds while visible on an active call and refreshes on return. It uses the same retrieval logic as the sales cue. No additional model call or slide service receives the transcript. New calls in the private package use the compact master. Speech can privately suggest a relevant master page or an approved example. It cannot select, draft or animate slides. The supplier comparison with fictional prices belongs to the rehearsal.

![Private presenter showing a suggested Opro example](references/presentation-suggestion.png)

- **Use next** puts the suggested example after the selected slide. **Skip** dismisses it for this deck. Neither changes the client screen.
- **Add slide** lets you choose an available example or write your own slide and private talking point. Place only shareable information in the title and body. The limit is 16 slides.
- **Earlier**, **Later** and **Remove** change the saved order. **Edit** changes authored text. Editing the sample comparison turns it into a text slide. You can also edit the table directly in the exported file.
- The rep controls every advance. Keep the presentation and presenter tabs open in the same browser profile. The client tab uses a random, local browser channel. Sending someone its URL does not transmit the deck.

![The client tab shows only the selected example](references/presentation-client.png)

## Evidence, privacy and recovery

The source list includes unchanged curated cases and short project examples approved for reuse. The limit is 65 characters for the title and 245 for the body. Longer copy stays out of the picker to avoid dropping qualifications. Draft knowledge, demos and unreviewed changes do not qualify.

A matching example can appear once. A new topic or withdrawal can clear the pending recommendation. Changes to the evidence block stale approvals and exports. Remove an outdated slide and add the reviewed version. If two users edit the same deck, the second change must use the latest revision. Reopen the editor after a conflict.

The shared tab receives only the selected visual content. It never loads a meeting or accesses the sales API. Private speaking notes stay in the agency workspace. Content already shown or downloaded cannot be recalled. If a source changes while its slide is visible, advance or end the presentation. A whole-screen share can expose the private workspace.

## Verification

Run `node --test test/slides.test.ts` and `node test/browser/slides.mjs`. The tests exercise source removal, topic changes, versions, native PowerPoint text and tables, private notes, browser updates and persistence. The Firefox extension test also opens the presenter and its client tab from a signed-in meeting. See [browser setup](../test/browser/README.md).

On 16 December 2026 the hosted Chromium check opened the shared tab, advanced to Opro and downloaded four editable slides. LibreOffice rendered all four. Signed-out attempts to retrieve or export the rehearsal received HTTP 401. The PowerPoint writer uses a static CommonJS adapter in the staged server because the original ES module import and a dynamic require both failed on Vercel. Preserve the adapter in the deployment and repeat a hosted download after dependency changes.

The remaining acceptance check is a live two-person Meet with a sales rep. Confirm what the other participant sees before using client material. Check the file in the team’s installed Microsoft PowerPoint version.

## Photograph

The contextual Maldives photograph comes from [Dr. Ondřej Havelka on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Aerial_shot_of_a_small_island_on_a_coral_reef_in_the_Maldives.jpg), licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The slide displays a cropped view under the same licence. The photo illustrates the location and makes no claim about a particular customer property.

## Private package check on 20 December 2026

The local test kit uses the compact master with SHA-256 `b66814eb90a77118df37b253f9a4f50862efbfe80c0da8e7c22f07c2706002ea`. The source file and its ten approved 1920 × 1080 renders stay outside Git. The kit carries one copy of the master. Startup extracts each embedded MP4. To refresh the test kit with those same assets, run the following from the repository root.

```sh
node scripts/prepare-pitch.mjs "/path/to/AlphaCodeAI Master - Compact.pptx" "/path/to/approved/renders"
node scripts/package-pitch.mjs "/private/path/outside/the/repo"
npm run pitch
```

The render folder must contain slide1.png through slide10.png. A new master requires reviewing slide numbers, media relationships, cues, XML export and the pinned hash. Keep the output directory private. Public checkouts without the assets can still exercise the previous sample.

| Check | Result |
| --- | --- |
| TypeScript and server tests | Type check and 122 tests passed, including invalid motion inputs, changed sources and first-time contact setup. |
| `node test/browser/pitch.mjs` | Chrome played and paused both 1080p videos. Insertion stayed private. The 12-slide export retained both films and omitted notes. Reload, narrow layout and audience isolation passed. |
| `node test/browser/check.mjs --pitch` | An isolated mock Meet exercised the Chromium overlay, a cancelled prompt, one approved request, private draft return and continued listening. Speech and launcher responses were simulated. |
| `node test/browser/prospect.mjs` and `node test/browser/slides.mjs` | Context selection and revocation, older decks and private presentation controls passed. |
| Firefox | Firefox 162 passed the signed-in caption, record and client-tab checks with a temporary profile. This check excludes the paired launcher. |
| Installed host | An idle status request confirmed the paired ChatGPT account and Cloud CLI support. No live generation was submitted. |
| Clean kit | Fresh dependency install, automatic local access, the local extension, private asset checks, new prospect, rehearsal and an arbitrary three-step workflow passed. |

For recording checks set `PITCH_RECORD` to an existing output directory and keep Chrome in the foreground. Our sample H.264 export was 1920 × 1080, 15.01 seconds at about 30 fps. Browser recording performance varies. The two tours use the original video streams with the repeated overview frames trimmed from both ends. Confirm the actual remote Meet frame rate and PowerPoint playback on the target setup.
