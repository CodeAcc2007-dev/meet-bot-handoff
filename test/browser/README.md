# Browser checks

Use the deployed version for acceptance. Only run local tests when the owner explicitly asks for local testing. The [release matrix](../../docs/VERIFICATION.md) separates the private kit, mock services and live checks.

Run `node test/browser/deployed-presentation.mjs` to exercise the production sidebar, all ten slide images, both videos in the audience tab and a reload. This check does not write to meetings or start any model calls.

## Local checks by request

For the private kit, stop any server on port 4174 before running these isolated checks. These use the local extension ZIPs directly and require no Meet Bot credentials.

```sh
npm run build:local
node test/browser/project-guides.mjs
node test/browser/manual-meetings.mjs
node test/browser/check.mjs --local-pitch
MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1 node test/browser/firefox-extension.mjs --local-pitch
```

The following checks exercise the regular hosted-account build.

The tests create temporary profiles and servers with their own meeting data. They use synthetic calls and require no paid provider keys.

```sh
npm ci
npm ci --prefix test/browser
npm run build:extensions
npx --prefix test/browser playwright install chromium
npm --prefix test/browser test
npm --prefix test/browser run test:firefox
```

The Chromium check needs OpenSSL. The Firefox check needs desktop Firefox and geckodriver on the PATH, or an absolute binary path in `GECKODRIVER`.

- **Chromium** loads the packaged extension directory, grants the test website permission in the temporary profile, supplies a disposable test session and dispatches the toolbar action. A disposable TLS certificate and a browser-only hostname let the test exercise an HTTPS workspace and its secure WebSocket on a single machine. The call plays sample audio, the extension captures it, and a synthetic speech provider responds after receiving nonzero audio. The check finds the resulting cue and transcript in the signed-in website and verifies sign-out.
- **Firefox** installs the packaged ZIP in Firefox, uses a disposable profile and opens the real toolbar action. It exercises caption capture, automatic guidance, collapse, stop, and the saved website record. Set `FIREFOX_OVERLAY_SCREENSHOT` to capture it.
- **Presentations** run through rehearsal export, meeting design approval, private case suggestions, a separate client tab, slide insertion, reload and mobile. Run `node test/browser/slides.mjs` for this check.
- **Calendar** uses fictional appointments across two months, a reschedule, reassignment, cancellation, a narrow viewport and a stale response. A separate signed-in test returns from a simulated Google consent page through the real callback and disconnects. Run `node test/browser/calendar.mjs && node test/browser/calendar-consent.mjs` for these two checks.
- **Group calls** use synthetic named caption rows in both packaged extensions. Chromium exercises three teammates, three clients and an unassigned guest. Firefox exercises two on each side. See the [live pilot script](../../docs/07-group-calls.md).
- **Codex delivery** runs a local workflow with disposable data, including an invalid result, a button that does nothing, signed status events, a post-call update in two browser contexts, a public sandboxed preview and removal. Run `node test/browser/delivery.mjs` alone or provide a saved fictional final HTML answer as the argument. For a real submission use the [paired workspace](../../docs/04-codex-connector.md). The test hostname cannot submit a real build.
- **Project updates** run through a Friday-to-Monday change, a dropped feature, private draft editing, simulated GPT failure and recovery, stale review rejection and persistent tasks. Run `node test/browser/project-update.mjs` for this scenario alone.
- **Website** runs the scripted studio, PDF, calendar, knowledge and legacy review flows against isolated data and provider fixtures.

These tests cover functional compatibility with the tested desktop browser builds. Live Google Meet layout, device audio quality and what a remote viewer sees while presenting need a two-person call.

## Live Codex delivery on the deployed workspace

This opt-in check runs in Chromium on a paired Linux computer. It uses a real GPT planner, spends Codex subscription usage and publishes a fictional demo to an unlisted URL. It also saves a meeting to the agency workspace. Keep the output folder private. This is independent of the default browser tests.

```sh
export MEET_BOT_RUN_DIR="$(mktemp -d)"
curl -fsS https://alphacode-meetbot.vercel.app/downloads/meet-bot-chromium.zip -o "$MEET_BOT_RUN_DIR/chromium.zip"
unzip -q "$MEET_BOT_RUN_DIR/chromium.zip" -d "$MEET_BOT_RUN_DIR/deployed-extension"
MEET_BOT_REAL_DELIVERY=1 node test/browser/deployed-codex.mjs
```

The script substitutes a simulated Meet tab and caption rows. It uses the hosted extension, agency workspace and production publishing path. It plans a camera kit reservation demo, clicks Approve once, collapses the overlay during the build and checks that Open preview opens the same working URL saved in the single delivery record. Review the screenshots and check the generated filters, reservation totals and undo behaviour separately. This does not exercise live audio.

## Loopback checks

Use `MEET_BOT_LOCAL_TEST=1 npm run build:extensions` and `npm run pitch` on port 4174. These checks do not require a Vercel deployment.

- `node test/browser/local-presentation.mjs` checks the 12-slide sequence, muted playback of both films, an inserted local file, privacy until presentation, removal, PowerPoint download and reduced motion. Set `PITCH_FULL_PLAYBACK=1` to watch both master films through the final frame.
- `MEET_BOT_TEST_AUDIO=1 node test/browser/local-audio.mjs` uses real Deepgram and OpenAI. The packaged Chromium extension listens to the existing fixture with the microphone disabled. It requests a plan around four minutes, replays the fixture after the old 250-second cutoff and requires more saved turns in the same call. The sample can be audible.
- For the real Codex check above, unpack `dist/pitch-extensions/meet-bot-chromium.zip` into the private run directory's `deployed-extension` folder and set `MEET_BOT_LOCAL_TEST=1` alongside the two opt-in variables. This sends the approved fictional brief to Codex Cloud. The preview must open on 127.0.0.1.

### Split shipment scenario

Set `MEET_BOT_SCENARIO=split` with the real delivery check above to use ten caption turns from two client and two agency speakers. The local pitch version requires the new planner and architecture controls. Each invocation saves a new mock meeting and uses a real Codex Cloud task. Keep the run directory private.

Check that the overlay expands on completion, opens the saved link and lets the buyer open and close **How it works**. The script records both views. Check the business rules separately on the generated link at desktop and phone widths.

- Confirm a split on the 18-light order. Look for 12 reserved, zero available, six due Friday and a simulated receipt.
- Try a second confirmation, then undo and check that the original stock returns.
- Wait for Friday instead. All 18 should ship together, with no current stock held.
- Try the order with eight available. The minimum of ten should prevent a split.
- Compare the proposed architecture with the selected order before and after confirmation.
