# From a clean machine to a test call

[System design](ARCHITECTURE.md) · [Test evidence](VERIFICATION.md) · [Historical checklist](HANDOFF.md)

## Choose the right environment

| Purpose | Command | Workspace | Extension |
| --- | --- | --- | --- |
| Developer exercise | `npm run dev` | http://127.0.0.1:4174 with a separate local archive | `dist/pitch-extensions` |
| Full sales presentation | `npm run pitch` after importing the compact master and building the local extensions | Same loopback address | Same local packages |
| Password-protected server | `npm start` with server settings | Configured public origin, or loopback 4173 for server development | Build with the exact HTTPS origin for a paired deployment |
| Managed hosting | Reviewed staging process in the [README](../README.md#vercel-test-deployment) | Approved project and private store | `dist/extensions` built for that site |

Use a separate browser profile for testing. Both editions use the same extension identity. An extension from one site cannot be switched to a different workspace by editing a URL on its options page. Rebuild and reload when changing origins. If the full master and local packages already exist, a nonproduction `npm start` without an explicit origin starts the private pitch kit.

## First 15 minutes

1. Use Linux with Node.js 22.18 or later in the 22 series, npm, zip and unzip. Python 3 and WeasyPrint enable local PDF export. Check `node -v`, `npm -v`, `zip -v` and `python3 -c "import weasyprint"`.
2. From the repository root run `npm ci`, then `npm run dev`. The command builds the local packages, creates an empty private configuration if missing and starts on loopback. No account or model key is required to open the workspace. Keep the process running. Stop it with Ctrl+C before starting another copy.
3. Open [Meetings](http://127.0.0.1:4174/#meetings), create a fictional project and reload to check persistence. The local data directory is `.pitch-data/`. Use a different absolute `MEET_BOT_LOCAL_DIR` for an independent archive. Local mode is for a trusted single-user computer. Keep the port off the network.
4. In Chrome or Edge, enable developer mode in Extensions and load the unpacked `dist/pitch-extensions/chromium` directory. In Firefox 140+ open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select `dist/pitch-extensions/meet-bot-firefox.zip`. Reload after restarting Firefox. The options page should say **Ready for a test call**. **Open meetings** should reach the same local archive.
5. In a consented test call, refresh Meet, click the toolbar icon and choose **Use Meet captions**. Enable CC in Meet before starting. Firefox uses captions by default. Speak a sample sentence, stop capture and check the saved turn. This exercises the capture path without requiring audio transcription. A model response needs separate access.
6. Use **Setup** to obtain the matching packages from the running server. On another device, a loopback link refers to that device. For remote sales calls use an approved hosted installation or screen-share the client tab.

## Optional private presentation

The approved compact PowerPoint and ten rendered pages are distributed separately. The source repository intentionally excludes the private bundle. If the owner supplies the full pitch ZIP, verify its checksum against the supplied SHA256SUMS, extract it to a private directory and follow its START-HERE guide. To use those assets in this checkout run the following from the repository root.

```sh
export KIT=/absolute/path/to/extracted-kit
node scripts/prepare-pitch.mjs "$KIT/dist/pitch/master.pptx" "$KIT/dist/pitch"
npm run build:local
npm run pitch
```

The preparer checks the approved file hash, ZIP integrity and ten 1920×1080 images before deriving the media. Keep the original slides, notes, rendered pages and films together when reviewing a replacement. A different deck needs a reviewed mapping in [pitch.ts](../src/pitch.ts) and an updated hash. To regenerate the private kit use `node scripts/package-pitch.mjs "/absolute/private/output"` outside the checkout.

## Integrations and credentials

Use separate credentials for each environment. Put private values in the server’s secret manager or a local .env restricted to the owning user with `chmod 600 .env`. On a fresh checkout copy .env.example only if .env does not exist. Restart the server after changes.

| Feature | Required configuration and check |
| --- | --- |
| GPT, planning and debrief | Server-only `OPENAI_API_KEY` and available budget. Run an approved fictional prompt and verify a saved response. Local and hosted spending ledgers are separate. |
| Chromium audio | `DEEPGRAM_API_KEY`, microphone permission when used, and a working WebSocket route. Check distinct tab and microphone turns. Group mode reads named captions instead. |
| Agency website | `MEET_BOT_PUBLIC_ORIGIN`, `MEET_BOT_USERNAME`, `MEET_BOT_PASSWORD`. Optional `MEET_BOT_MEMBERS` maps usernames to passwords. A browser without an agency session gets a separate sample workspace. |
| Packaged browser integration | Set `MEET_BOT_EXTENSION_ORIGIN` at build time, with HTTPS, no path or trailing slash. Run `npm run build:extensions`. A placeholder build is only for tests. Compare both manifest hosts with the workspace and launcher. |
| Linux Codex launcher | ChatGPT desktop with its Codex executable, `/usr/bin/node`, the intended subscription, Playwright and a sandbox-capable Chromium. Follow [launcher setup](04-codex-connector.md#set-up-the-paired-computer). Install after moving the checkout to its final location. The launcher stores absolute dependency paths. A new operator pairs their own approved account. |
| Automatic agency access | [Pairing instructions](04-codex-connector.md#automatic-access-on-the-paired-computer) apply only to the pinned agency deployment. The optional pairing and manual recovery helpers explicitly target that origin. Review them before any migration. Never use them to try credentials against an unapproved destination. |
| Google Calendar | [Register the callback](12-google-calendar.md), configure Google client ID and secret, retain the calendar encryption key for existing data and configure the cron secret where applicable. Local manual appointments work independently. |
| Managed storage | Set `MEET_BOT_CLOUD=1` only with the approved private Blob store, token, origin and server settings. Preserve the spending baseline. Check a non-sensitive record after a restart. Never attach a test instance to the production store. |

## Recovery checklist

| Symptom | First check | Safe recovery |
| --- | --- | --- |
| Empty sample workspace instead of agency records | Profile, origin, pairing and whether the tab says demo | Reopen from the correct extension and restore the approved session. Avoid importing copies of the records. |
| Overlay missing or stuck | Extension ID, permissions, package version and current Meet tab | Reload the extension and refresh the tab after the active call. Use the toolbar to show the panel. |
| Missing speech | Caption language, visible CC rows, Meet mute state, browser permission, provider availability | Try caption mode in a new consented call. Check the saved transcript before retrying a build. |
| Turn appears but no advice | Voice check vs. substantive question, GPT key, budget and sync status | Verify the saved turn and inspect redacted server errors. Preserve the original turn ID on retry. |
| Preview pending or uncertain | Version, time, stage, launcher status and original Cloud thread | Reopen the saved record. Follow [recovery](04-codex-connector.md#failure-and-recovery) before any new submission. Revoke an incorrect link from that version. |
| Blank or wrong presentation | Active server edition, approved asset set, browser profile and selected slide | Run the preparer with `--check`. Reopen the audience tab and use **Show selected**. Share only the audience tab. |
| Port 4174 busy | Identify the current process and any active call | Finish that session before running the isolated local suite. The local identity check pins this exact address. |

## Transfer and rollback

1. Grant the incoming developer private repository access through the owner. Confirm their clean install, source revision, browser builds and synthetic tests. Transfer ownership or invite collaborators only with the owner’s approval.
2. Share the optional pitch kit by an approved private channel. Transfer authorized service access separately. Record the deployment project, data store, account owners, OAuth callback and budget owner in the internal operations system. Keep sensitive identifiers and tokens out of issues and Git.
3. Before moving persistent data, stop writes and create a consistent SQLite backup with the SQLite backup API or a stopped-service copy including any WAL files. Keep permissions and the matching encryption material. For hosted storage retain the existing private store and an owner-approved backup. Verify restoration in isolation.
4. Release the server, launcher and two browser packages from the same tested revision. Save the prior revision and package checksums. Roll back the application and ZIPs together. Check stored record compatibility before rolling back a schema change. Restoring a whole older archive can erase new meetings.
5. After acceptance, review access, revoke temporary sessions and rotate transferred credentials with the owner. Keep the previous service available until the replacement has passed a real two-person pilot.
