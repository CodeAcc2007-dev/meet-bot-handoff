# Rehearse a website or automation deal

## On the call

Ask who will visit the homepage, what they came for and what they should do next. For a redesign, ask what should stay and what is getting in the way. For an automation, ask for the event that starts the work, the rule that changes the result and a case that needs a human decision.

With consent, use **Plan MVP** in Meet. When the planner returns a website or automation sample, **Open rehearsal** opens a separate tab. Check it privately before sharing that tab. Choose another project or record to show a second path. **Reset** clears the current run. Closing the tab discards the rehearsal. Open it again from the plan to start over.

A clarification means the goal is still unclear. Record the answer and refresh the plan. If you change the brief by hand the earlier sample no longer applies. Refreshing the plan reads the meeting again and replaces your edits.

## After the call

For a website, the approved build prompt asks for an animated hero, four or more distinct sections after it, a working primary action and a branded footer with grouped navigation. Honour requests for a shorter or static page. Check the opening, a scroll reveal and one interaction on both screen sizes. Make sure the same content and controls work with reduced motion. Unbuilt secondary destinations can be marked unavailable. Test every link in the main journey.

These are design instructions for the generated homepage. The compact on-call rehearsal stays separate. The automatic browser check verifies the primary action, layout and proposed architecture toggle. Review page depth and motion visually before sharing.

Open the saved meeting and click the Meet Bot toolbar icon. In **Website deal · optional research**, choose one of these settings before **Plan with GPT**.

| Setting | What is sent to web search | What to review |
| --- | --- | --- |
| Conversation only | Nothing | The offer, target visitor and intended action |
| Review a public site | The public domain you enter | Current services, navigation and conversion path |
| Find design inspiration | A short category such as “residential architecture portfolio” | A design reference from Dribbble, GetLayers or 21st.dev |

The public lookup uses the existing budgeted OpenAI web search. It reads one cited source, without account access or page screenshots. Check the source against the buyer’s comments. A failed lookup is labelled and planning continues from the conversation. Only the transcript planner receives the redacted call and any reviewed public context. The source link stays in the reviewer. The plan can reflect the findings, so check it for identifying details.

The rehearsal uses a validated data structure from the same planning response. It has no separate build queue. If the sample is unavailable the editable plan remains usable. Rehearsals are simulations with fixed examples. No message, order or calendar invitation is sent. A connected integration and unrestricted input rules require implementation.

**Approve** separately sends the displayed brief and instructions to the paired Codex launcher. Review the resulting unlisted link before sharing. The cloud job generates its own offline HTML. Its layout can differ from the rehearsal. The **Approve API preview** path uses only its edited brief and also supports websites and automations. Existing boards, manual workflows and saved enquiries still work.

## Design and verification

The native renderer adapts the alternating, centre-first shutters of [Slat Shutter Hero by sajad](https://21st.dev/@sajad/components/slat-shutter-hero) and the connected pending and completed markers of [Process Timeline by shadcnui-blocks](https://21st.dev/@shadcnui-blocks/components/timeline-05). Component source was retrieved through the 21st.dev MCP using IDs 46728 and 28381. A button controls the transition and reduced motion swaps scenes immediately. The image-led project gallery takes inspiration from [tubik’s architecture homepage](https://dribbble.com/shots/27477734-Architecture-Studio-Website-Homepage). The exterior and interior views are AI-generated illustrations of a fictional project. Other themes use local vector art. These assets and the bundled DM Sans font need no runtime design service.

The design review used pstack-engineering, design-taste-frontend, imagegen and the 21st.dev MCP. The UI library check favoured native controls and CSS for the extension. Figma and Canva are available for source designs, and Higgsfield for generated media. No client design file or new video was needed here. The offline renderer uses browser animation APIs and local assets. There is no runtime access to this computer’s MCP credentials. GetLayers and Dribbble are web search sources.

Run `node scripts/sample-deals.mjs` to package two fictional previews in the ignored output directory. Open `output/deal-demos/website.html` for the studio homepage or `output/deal-demos/automation.html` for procurement. The script only reads the public fixtures and renderer. These local HTML files embed the artwork and font. They do not go through the 48 KB Cloud output path.

Build the server and extensions from the same revision. The browser regression in `test/browser/deal-previews.mjs` covers Chromium and Firefox at 390 and 1,366 pixels, the gallery and scene switch, a cancelled run, both outcomes and reset. The Chromium package check covers saved and live rehearsal handoff with a simulated provider. See the [browser test guide](../test/browser/README.md) for environment and approval requirements.
