# Meet Bot · Private pitch test

Use one computer and one browser profile for the call, controls and client tab. This package contains AlphaCode’s private master presentation. Keep it inside the agency.

## 1. Open the workspace

If the test workspace is already running, go straight to [Meetings](http://127.0.0.1:4174/#meetings).

For a fresh install, extract the full ZIP to a private folder. Use Node.js 22.18 or newer and run these commands there.

```sh
npm ci
npm run pitch
```

Leave that terminal open. **The test website and both local extensions open without a login.** The first start creates a private `.env` with empty provider key fields. Existing provider settings are preserved. A new installation stores its records in `.pitch-data` unless you set MEET_BOT_LOCAL_DIR. Hosted data directories and hosted-only billing settings are ignored. The local workspace limits OpenAI requests to a cumulative $1 in its SQLite ledger. Transcription and Codex subscription usage are separate.

The presentation works without provider keys. For a live Chromium call, set `DEEPGRAM_API_KEY` for audio and `OPENAI_API_KEY` for GPT coaching in the server’s `.env` and restart. Firefox uses Meet captions. Viewing the master does not require a microphone. The separate PDF report feature uses Python with WeasyPrint.

## 2. Schedule a meeting

Choose **Schedule meeting** in Calendar, Meetings or a project. Choose a date on the calendar first to prefill it. Set the start and end times in your device’s time zone. Paste the Google Meet URL now or add it later. This saves a local appointment without sending invitations, creating a Google event or starting a transcript.

In a project, **Link meeting** also lists existing upcoming appointments and saved calls. To reschedule or remove an appointment, open **Edit meeting** in Calendar. **Delete project** requires confirmation. It removes project details and approved sales examples. Linked appointments, call records and WhatsApp conversations are kept and can be refiled.

## 3. Open the presentation

1. Choose **Presentation** in the sidebar or **Master PPT** in Meetings. Download the original with **Download PowerPoint**.
2. Choose **Present**. This opens the master without creating a meeting. In Google Meet share only the newly opened **AlphaCode AI · Presentation** tab. Never share the whole desktop or the presenter tab. Return to the presenter controls.
3. Select **OKNO Modhomes** on slide 7 and press **Show selected**. Press **Show next** to play the OKNO tour on 8, again for the NHB Ball & Roller overview on 9, and again for its video on 10. Both tours play muted at 1080p/60. Slide 11 is **How we work** and 12 is **Next steps**.
4. Use **Add video** to insert a local MP4 or WebM after the selected page. The browser checks that it plays. The video stays in this tab and appears on the client screen only when presented. It is released on leaving the deck or reloading. The downloaded PowerPoint keeps the original embedded films.
5. For custom pages, open **Create slide** or **Animate**, enter the request, and review the draft. During a call, the overlay can send a slide or animation straight to the meeting deck. Select **Show selected** when you want to show it. The standalone master keeps generated additions in the current tab. Meeting decks save approved generated additions with the call.
6. **End presentation** clears the client tab. Transcription continues until stopped or the meeting ends.

## 4. Join a test call

Use a separate test browser profile if an existing extension points at the hosted workspace. Both editions use the same extension identity. The local ZIPs are in `dist/pitch-extensions` and are also available from Setup.

- For Chrome or Edge, extract the Chromium ZIP. Open the browser’s extensions page, enable developer mode and load the unpacked folder containing manifest.json.
- For Firefox, open `about:debugging#/runtime/this-firefox` and load the Firefox ZIP as a temporary add-on.
- The local build connects automatically to **http://127.0.0.1:4174**. Refresh Meet, open Meet Bot and get everyone’s permission before starting transcription. Use a test call without confidential information.
- Chromium defaults to **English + Hinglish** on both audio sources. For a call without a separate speech API charge, select **Use Meet captions** and enable CC in Meet. GPT use is still metered. See [audio settings and the RFQ example](17-rfq-and-call-quality.md).
- Choose **Open pitch & studio** in the live overlay or **Present** beside the live meeting on the website. Select an existing contact and link the meeting, create a contact and project, or start a general pitch immediately.
- On a linked live call, **Choose context for GPT** lets you opt into company, role or buyer priority. Saving a contact alone enables none of these fields. Speech and coaching continue separately. Only share the audience tab. Ask a colleague to confirm that no private notes, controls, transcripts or drafts appear.
- **End presentation** clears what the client sees. Stop transcription independently when the conversation ends.

### During and after a conversation

The selected suggestion stays in view as you listen. **Latest +2** means two suggestions arrived after it. Use the arrows beside the count, or click the suggestion and press **←** or **→**. **View more** reveals the supporting points. A changed requirement can lead to a new question. Earlier suggestions remain available, even when the client has already answered them. The suggestions are separate from what people actually said.

After the call, open **Meetings** and select the record. The recap follows the conversation. Click a speaker to check the original words. Older calls can show excerpts until you choose **Summarize by speaker**. This sends the saved conversation for new meeting notes. The PDF keeps timestamps in the full transcript for verification.

In Chromium, leave **Include my microphone** on to distinguish your voice from Meet audio and use headphones to reduce echo. The microphone is labelled **You**. Multiple people sharing it cannot be separated. For individual names use **Group call**, enter exact teammate and client names and enable Meet CC. Names missing from the roster stay unassigned. Simultaneous speech can be flagged where timing or caption updates support it. Check the transcript before treating overlapping words as a decision.

## 5. Use Codex on request

The Linux launcher uses the paired ChatGPT desktop account for a separate Codex Cloud task. An already updated launcher needs no new pairing. For the previous paired release, run `node connector/update-studio.mjs`. For a new Linux installation with the ChatGPT desktop app signed in, install the launcher prerequisites and run the installer.

```sh
npm ci --prefix test/browser
npx --prefix test/browser playwright install chromium
node connector/install.mjs
```

The local extension accepts delivery only at **http://127.0.0.1:4174**. The launcher keeps the existing hosted destination separate. In the overlay open **More controls → Plan MVP with GPT**. Check or edit the brief, then click **Approve** once. Codex Cloud receives the approved text, and the launcher verifies the returned demo at phone and desktop widths. The resulting link opens on this computer only. Share the preview tab in Meet to show a remote customer.

Keep the computer awake. Website files, slide playback, downloaded PDFs and the meeting archive use the local server. Deepgram, OpenAI and Codex Cloud still need the internet. The local audio connection has no four-minute serverless rollover.

## 6. Design and acceptance

The master sets a widescreen 16:9 frame. Use a short italic serif headline, a small sans-serif label and one concrete explanation. Light pages pair paper #F6F8FB with navy #091226 and cobalt #003DFF. Explainers use the navy background with white text and sky #86CEFF. Motion follows three short steps and a closing line with easing sampled from Reanimate.Ease. The browser renders the approved text using a fixed layout. No model code runs inside the audience page.

Before using a real client call, check both voices, slide readability, video smoothness and what the remote viewer sees. Confirm that cancelling a brief creates no task. Check the exact audience view and the edited PowerPoint file on the presentation computer. The local package does not change the hosted website or Google Calendar.
