# Google Calendar and projects

Meet Bot reads one agency account’s **primary calendar**. Everyone signed into this workspace can see its event titles, dates and available Google Meet links. Choose a dedicated agency account if your own calendar has personal events. Meet Bot cannot create, edit or cancel Google events.

## Connect once

1. Open **Calendar → Set up Google Calendar** in Meet Bot. Copy the **Redirect URI** shown there. It must match the deployed website exactly.
2. In the same Google Cloud project, [enable the Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) and configure the OAuth consent screen. For an external app in testing, add the agency account as a test user.
3. Under [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients), create a **Web application** client. Paste the address into **Authorized redirect URIs** and save.
4. Enter the client ID and secret in the Meet Bot setup form. Keep the secret out of chat, screenshots and Git. Choose **Continue to Google** and grant read access with the agency account.
5. Google returns you to Calendar. Select **Upcoming** to check the next 30 days. A successful sync shows the last sync time, even when there are no events.

The hosted setup form uses the server’s encryption key. You can also set `GOOGLE_CALENDAR_CLIENT_ID` and `GOOGLE_CALENDAR_CLIENT_SECRET` on the server. These override form setup and require a restart or redeploy. In that case choose **Connect Google Calendar**. See [Google’s web OAuth guide](https://developers.google.com/identity/protocols/oauth2/web-server).

## Before and after a call

1. Find the event under **Upcoming**, **Month** or **List**. Select **Link to project**, choose an existing project and press **Save link**.
2. Open the linked project. **Upcoming meetings** shows the time and **Join Meet** when available. A booking does not count as a completed call.
3. To reassign it, use **Change project** in Calendar. Choose a different project or **Unlink project**, then save. A reschedule keeps the link if Google retains the event identity. Each occurrence in a recurring series is independent.
4. After the call, select **Link a record** on the event in Month or List. An unfiled recording joins the assigned project. If the recording belongs elsewhere, move it explicitly in Meetings first. Changing a booking later leaves filed recordings in place.

The examples below use fictional data.

![Upcoming shows the moved appointment and its project](references/calendar-upcoming.png)

![The linked booking on the project above saved history](references/calendar-project.png)

## How fresh is the schedule?

- Opening or refocusing Calendar or a linked project requests updates. Visible views check about every two minutes, pausing while you edit. The server reuses recent results for up to a minute. **Sync now** forces a refresh of the current view.
- The hosted scheduler requests the next 30 days once daily at 03:00 UTC, around 08:30 IST. Timing can vary within the hour. The active views handle changes between runs. See [Vercel timing limits](https://vercel.com/docs/cron-jobs/usage-and-pricing).
- Each successful refresh replaces its window. Cancelled events disappear and duplicate pages do not create extra appointments. If Google fails partway through, an available previous schedule stays visible with a warning. Month data is cached briefly in the running server. The upcoming window survives restarts.
- If updates stop, check the last sync, try **Sync now**, then **Reconnect**. For a redirect error, compare the exact scheme, domain and path with the registered URI. Saved meetings work independently.

## Storage and access

The app requests `calendar.events.readonly` and [lists primary calendar events](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) with a limited field selection. It does not request descriptions or attendee lists. The rep selects the project. Similar titles and reused Meet URLs never decide where to file a call.

Hosted installations need a private Blob store and two distinct random secrets of at least 32 characters. Keep `CALENDAR_ENCRYPTION_KEY` stable across deployments. It protects the connection and upcoming events in `calendar.json` using AES-256-GCM. Set `CRON_SECRET` for the [scheduled request](https://vercel.com/docs/cron-jobs/manage-cron-jobs) to `/api/calendar/sync`. Local development uses a private file with mode 0600 in the data directory. That local file is unencrypted.

**Disconnect** clears credentials entered in the form, tokens and the saved schedule. It preserves project links and meeting history. Server environment variables must be removed separately. To revoke the Google grant itself, remove the connection in [Google Account permissions](https://myaccount.google.com/connections).

## Verification and live pilot

Automated checks cover [OAuth, storage, sync and project assignments](../test/calendar.test.ts), [the calendar and project screens](../test/browser/calendar.mjs) and [a signed-in cross-site return](../test/browser/calendar-consent.mjs). Google responses are simulated. The production check covered the setup form, exact callback, Upcoming view and rejection of unauthenticated Calendar and scheduler requests.

After agency consent, use a harmless test event with a Meet link. Verify the local time, link it to a project and open that project on another signed-in device. Move the event in Google and check the new time after the next refresh. Leave the app closed across a scheduled run and confirm success in Vercel’s cron logs. Cancel the test appointment in Google and confirm it disappears while saved calls stay intact.
