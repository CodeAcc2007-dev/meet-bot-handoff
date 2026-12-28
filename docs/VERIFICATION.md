# Release verification · 0.24.0

29 December 2026 · Linux · Node 22.23.4 · Chromium 156 · Firefox 162

The checks below used disposable profiles, fictional meetings and simulated provider responses. The paired launcher status check was read-only. No customer meeting, production deployment, paid transcription or new Cloud generation was used for this release.

## Results

| Area | Observed evidence |
| --- | --- |
| Clean source install | Both npm lockfiles installed. Strict TypeScript and all 182 automated tests passed. The regular browser suite passed in the separate source checkout without the private presentation. |
| Developer setup | `npm run dev` opened a new loopback workspace without keys or a deck. The extension options linked to its empty archive. Both ZIPs downloaded from the server matched the built bytes. |
| Browser packages | The regular and local variants of Chromium and Firefox loaded in isolated profiles. Mock calls exercised the toolbar, capture, collapse, stop, saved records and build review. Firefox used a disposable home without the native host. |
| Sales overlay | Selected suggestions, delayed responses, group captions, keyboard navigation, microphone check, narrow layouts, failure state, caller isolation and restored history passed. Setup, microphone and review pages fit 320, 390 and 1120 CSS pixels. The overlay fit 320, 390 and 1280 pixels, including a reduced-motion 320×360 test. |
| Sales workflow | Project edits, encrypted browser access, appointments, simulated Google consent, evidence review, prospect context, meeting records, PDF export and demo isolation passed. |
| Demos | Website and automation rehearsals ran in Chromium and Firefox. Checks covered stale plans, private guide packaging, return to suggestions, saved versions, malformed notes, sandbox interaction, revocation and separate phone and desktop checks. |
| Presentation | The private master loaded twelve positions including two 1080p videos. Slide insertion, client isolation, presenter selection, reload, local video, editable PowerPoint, motion, mock private upload and partial playback passed. |
| Launcher | The installed launcher reported idle, paired, Studio v2 and presenter-note support. Its local and hosted destinations matched the builds on the test machine. Installed Chrome, Chromium and Firefox registrations matched the host path and extension IDs. Cloud calls in browser tests used fixtures. |
| Transfer kit | Built outside Git, checked SHA256SUMS, extracted and installed separately. TypeScript and 182 tests passed in the extracted copy. |
| Deployment preparation | Compiled the Vercel staging directory using dummy project metadata. Replayed the Docker build with production-only dependencies and fetched both browser downloads, web assets and the server entry page. The container engine could not create its user namespace. A container image was not launched. |

## Repeat the checks

From a clean Linux checkout, install the prerequisites in [Operations](OPERATIONS.md). Use a disposable environment without provider credentials. The owner must authorise local browser runs. Review [browser test scope](../test/browser/README.md) before enabling any external integration.

```sh
npm ci
npm ci --prefix test/browser
npm run verify
npx --prefix test/browser playwright install chromium firefox
npm --prefix test/browser test
npm --prefix test/browser run test:extensions
node test/browser/no-login.mjs
node test/browser/deal-previews.mjs
node test/browser/film-render.mjs
```

The Playwright Firefox binary exercises web pages. The add-on tests use desktop Firefox, geckodriver, OpenSSL and temporary profiles. Set GECKODRIVER to its absolute executable path if it is outside PATH.

```sh
MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1 npm --prefix test/browser run test:firefox
```

For the full local presentation checks, [import the private assets](OPERATIONS.md#optional-private-presentation). Finish any active test session and free port 4174 first. The local fixtures bind that port themselves. The presentation test uses Google Chrome or the executable specified by PITCH_BROWSER.

```sh
npm run build:local
npm --prefix test/browser run test:local
MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1 node test/browser/firefox-extension.mjs --local-pitch
node test/browser/pitch.mjs
node test/browser/slide-matrix.mjs
```

Start `npm run pitch` and run `node test/browser/local-presentation.mjs` in a second terminal. Check both ZIP archives with `unzip -t`. After any release rebuild, reload the installed extensions and refresh Meet.

## Changes that explain this release

- Unified the two browser settings pages. The bundled address determines the local instructions. A placeholder package explains how to get a configured build.
- Aligned the build controls at narrow widths. Preserved access to the ordinary conversation while private presenter guidance is open.
- Removed obsolete test paths for the retired Studio form. Current tests distinguish local animation polling from hosted upload grants and verify the meeting ID on project lookups.
- Restricted the slide test exception to reviewed image requests. The audience must never request the meeting or private sales APIs.
- Fixed missing WebP images and type declarations in the transfer archive, sibling directory handling, and missing Docker build dependencies, assets and runtime modules.
- Enabled TypeScript unused variable and parameter checks. Cross-file extension globals, historical data readers and the standalone desktop prototype still have callers or independent entry points.

## Owner acceptance before a release

1. Test on two real devices in a consented Meet. Verify caption names, tab audio, optional microphone, mute behavior, reconnect and what the second participant sees while sharing.
2. With an authorised test account and budget, verify one GPT suggestion, speech recognition, Calendar callback and a fresh website or automation build through Codex Cloud. Compare the generated notes with each control. Check the saved chat, approved version, signed-out link and revocation.
3. Build and run the actual production image on a supported host if using Docker. Verify TLS, WebSocket upgrades, persistent storage and restart recovery. For managed hosting confirm the intended project and store before a separate release approval.
4. Test the receiving developer’s launcher, account and browser on their own machine. Access transfer and production cutover remain owner decisions.
