# Presenting a demo

Open [Presentation](http://127.0.0.1:4174/#presentation) in the local workspace. The master has 12 slides. The OKNO tour plays on slide 8, after its overview on 7. NHB Ball & Roller appears on 9 and its video plays on 10. The two video shortcuts preview the tours privately.

1. Click **Present** on the page you want the audience to see. Share only the new presentation tab. The sidebar selects a private preview. **Show selected** sends it to the audience. **Show next** advances the audience. The current video starts automatically on that tab.
2. Click **Animate** or **Create slide**. For slides, you can choose a [prepared example](19-project-sources.md) to edit without a model call. Animation requests can be entirely new. For a custom generation, expand **Review project details to send** before submitting. Describe the subject, action and preferred duration. Choosing an example shares that example with OpenAI. Otherwise only the prompt is sent. The transcript is never attached to this request.
3. Generate and review. **Later** lets you continue presenting while you wait. Reopen the draft, inspect the result and insert it. Items added on the master page stay in this browser tab through refresh. For a persistent deck, open a meeting's Presentation or **Open pitch & studio** from Meet.
4. During a call the overlay has **Slide** and **Explainer**. Each opens the same editor. **Add to end of deck** saves a new page to the meeting without advancing the client tab. A change requires an explicit action to show it.
5. **Save video** downloads the finished MP4. The web presentation plays it in the selected meeting. PowerPoint export still contains a static summary of newly generated films. Embed the MP4 separately when sending a PowerPoint copy.

## How generation works

With 0.22.0, the overlay’s **Explainer** and the website’s **Animate** send the approved request and optional selected example to Codex Cloud using the desktop ChatGPT subscription. They do not send the full meeting transcript. The CLI requests `gpt-6.3-astra` for each new film. Slides and suggestions use the separate GPT API budget.

1. Codex writes a complete JavaScript function for the requested illustration, movement, timing and captions. The returned metadata carries the title, description, presenter question and duration of 5 to 40 seconds. A storyboard alone fails validation. Older presentations retain their original playback support.
2. A separate sandboxed Chromium instance runs the drawing function in a disposable offline worker on this device. It receives elapsed time and an empty canvas. Slow drawings use up to four parallel workers. The encoder accepts only frames. It stops on timeouts, broken drawings or static and blank results. Check accuracy, legibility and the proposed outcome before adding the film.
3. The renderer produces a silent 1920 × 1080 H.264 MP4 at 60 fps. The deck stores a video reference. No generated script runs in Meet, in the extension or on the presentation page. Anyone with the unguessable video link can play that file. Keep the link private.
4. Leave the call tab open and use **Later** to continue while Codex works. Reopen the draft to preview. **Add to end of deck** appends to the meeting. **Insert after** on the website places the clip after the selected slide. Neither advances the audience tab. Allow several minutes for a custom film.
5. On loopback the service holds preview tickets for 20 minutes. Restarting clears pending tickets. Local source files and completed videos are in the private data directory under `film-sources/` and `films/`. If confirmation is lost, check the existing Codex chat before submitting again.

## Hosted connector

The HTTPS website cannot launch the desktop CLI by itself. Use the origin-specific extension and the launcher on a Linux agency computer already paired with the workspace. Keep the computer on. A public visitor cannot submit tasks against the owner's subscription. The browser does not receive the account credentials. The extension can refresh its existing session.

- Install root and browser dependencies, including sandbox-capable Playwright Chromium. Use `node connector/install.mjs https://YOUR-WORKSPACE` for a new installation. On an existing paired installation use `node connector/update-studio.mjs` to preserve the launcher settings. Keep the checkout and dependencies accessible to the launcher. See [agency access](04-codex-connector.md).
- Package with `MEET_BOT_EXTENSION_ORIGIN=https://YOUR-WORKSPACE npm run build:extensions`. Use the HTTPS origin that matches the launcher, website and server setting. Load the hosted ZIP after extracting it. The loopback ZIP connects only to 127.0.0.1.
- The signed-in extension requests one 30-minute private upload grant for a single MP4 of up to 64 MB. The native launcher submits the approved brief, renders, uploads directly to private Vercel Blob, then verifies byte-range playback. The browser polls the same job. No serverless function waits for Codex, runs Chromium or accepts the entire upload. The deferred task needs an active private store. Local launcher records keep source code under the job directory.
- Deployment acceptance requires a live test of the target extension, agency pairing, storage, playback, saving and reopening. Simulated HTTPS tests do not establish the status of a real deployment.

## Verification on 26 December 2026

- In a mock Meet with the packaged Chromium extension, a rep requested a nine-second solar eclipse. Codex Cloud wrote the drawing code, a second caption arrived during generation, and the private preview appeared at 1 minute 48 seconds on the call clock. Adding the film created page 13. After reopening, the downloaded MP4 matched the saved file and the separate client tab played it.
- A precision bearing cutaway exceeded the old render deadline. The same Cloud source rendered in 137 seconds after parallel drawing was added. That time excludes authoring. The recovered film was attached separately. It and a 20-second Cell Board illustration both passed the download and client playback tests.
- Run `npm run check` and `npm test`. After building the HTTPS extension, run `node test/browser/hosted-films.mjs` to check approval, launch and polling with simulated native replies. Run `node test/browser/film-render.mjs` for rendering, scoped upload, playback and rejection of blank or stalled code. These tests use synthetic storage. The staged HTTP function also served a simulated byte range and rejected an unauthenticated upload request. Live Vercel and a real multi-person Meet remain separate checks.

## Returning to a call

Open **Meetings**, then the call. A completed delivery includes **Open preview**, **Open Codex Cloud chat** and its approved brief. Local chat links use the desktop handler and appear only when the launcher record matches the meeting, revision and preview path. Keep local job records private. The public preview contains no chat ID. The PDF links to the preview and meeting. Sales suggestions and the full transcript stay in the record even without a build.

## Verification

Run `npm run check` and `npm test`. Exercise the media pipeline with `node test/browser/film-render.mjs` and the hosted package with `node test/browser/hosted-films.mjs`. The tests simulate storage and hosted account calls. Rebuild the local packages with `MEET_BOT_LOCAL_TEST=1 npm run build:extensions`. Use an isolated Chromium profile for a mock Meet. While a film is pending, check that a second caption is stored. Add the film once and reopen the ended meeting to verify playback. A real multi-device call is a separate acceptance check.

## Operating the deployed demo

The latest extension uses English Meet captions in the isolated demo. With consent, saved captions feed suggestions, on-demand **Plan MVP** and end-of-call notes. **Copy prompt** gives the salesperson a reviewed brief to use in Codex. An agency device can approve a build directly and revise a ready version. A revision is a new build from a changed brief. It keeps the original link available.

When a previously approved agency build loses confirmation, use the original Codex thread. Retrieve only the previously approved result as JSONL and review the output before publishing. An operator on the original device can run `node connector/recover-preview.mjs MEETING_ID RESULT.jsonl --publish-approved` with the Playwright browser dependencies installed. This requires an existing matching thread, private workspace settings, and the job in the uncertain state. A fresh callback key invalidates the original one. The tool checks the hosted preview on mobile and desktop before marking it ready. Do not commit the JSONL, job files, private settings or capability links.
