# Desktop call companion

Meet Bot is a small native sales assistant for one AlphaCode representative. The white strip opens at the top of the laptop display. Use the chevron to expand or collapse the actual window. Drag the header to reposition it. The top edge flares when docked and rounds off when detached. Under **More controls (•••)**, choose **Wider view** to give a long reply more room. A new sales suggestion or proposed demo expands it again.

## Open a call

1. Launch **Meet Bot** from the Fedora application menu or run `desktop/launch` from the project. The launcher starts the local website if needed. It opens with capture off.
2. Open Google Meet normally. With participant agreement, click **Start listening** in the companion. It captures the laptop’s selected audio output, including sounds from other applications. Headphones keep the client audio out of your microphone.
3. **Include my microphone** adds the salesperson’s voice, even while muted in Meet. Mixed audio is labeled *Call audio*. The app never routes the microphone back to the speakers. The output and mic are selected when the call starts. Stop and restart after changing devices.
4. A finalized turn can bring up a sourced company reference, a suggested reply, or a demo proposal. **More controls → Review with AI** opens the selected turn in the website for further review. **Review demo brief** opens a separate editor. **Back to call** keeps the draft; **Send to OpenAI** authorizes that text. The call continues while the build runs. A failed build can be retried after reviewing its approved brief.
5. The square **Stop listening** control beside the timer releases both devices, requests the final words and closes the meeting record. **More controls → Open meeting** opens its transcript, suggestions, and summary. Share the Meet tab or a specific application window to keep the companion outside that selection. Entire-display sharing can include the companion.

## Runtime

The tested host runs Fedora KDE and PipeWire’s PulseAudio compatibility service. It has Python 3, PySide6 with Qt WebSockets, FFmpeg with the PulseAudio input, pactl, curl, Node 22.18 or later and the project's installed npm dependencies. The parent service holds provider credentials. Calendar and project administration live in the website.

The companion uses Qt/XCB under XWayland for top placement, dragging and the always-on-top window hint. On KDE it requests compositor blur behind its rounded white surface. The desktop theme and compositor determine the blur effect. Set `QT_QPA_PLATFORM` before launch to choose another Qt backend. Window placement on native Wayland depends on the compositor. Windows and macOS capture adapters remain future work.

Run `desktop/register` after moving the project. It registers the current checkout as the per-user **Meet Bot** application and the `meetbot://open` handler. A second launch raises the existing window. Website launch requests only show the app. A session always requires the salesperson’s **Start listening** click.

## Storage and recovery

The UI streams 16 kHz mono PCM to the local WebSocket. It stores finalized text in a private SQLite outbox under `$XDG_DATA_HOME/meet-bot` (normally `~/.local/share/meet-bot`) before sending it to the sales API. A temporary write failure keeps pending turns in order and retries with the same turn identifiers. Restarting the companion resumes queued writes and finalizes any locally interrupted meeting. The backend stores the meeting history. Audio stays in process memory. Backend startup logs appear under `$XDG_STATE_HOME/meet-bot/service.log` when the desktop launcher starts it.

## Verification

Run `QT_QPA_PLATFORM=xcb python3 desktop/tests/check.py` from the project. It creates two temporary PipeWire null sinks, plays the synthetic call into each, then unloads them. The host’s default input and output settings are preserved. The exercise uses the real Qt UI, FFmpeg capture, relay and sales store with test speech and generation providers. It checks automatic suggestions, both audio inputs, written records, reviewed approval, interrupted generation, reviewed retry and shutdown. Set `MEET_BOT_DESKTOP_ARTIFACTS` to a directory to save the native compact and review views.

The native window was also launched through the installed desktop entry on Fedora KDE. Its window reported the always-on-top and KWin blur properties. An isolated cold launch started a local service and opened with zero meetings. A physical two-person Meet call and recipient-side screen-sharing check still require a human call.

## Design references

The compact status and expanded cue follow the hierarchy in [Apple’s Live Activities guidance](https://developer.apple.com/design/human-interface-guidelines/live-activities). The narrow control row and separate content states draw on [VoiceInk’s MiniRecorderView](https://github.com/Beingpax/VoiceInk/blob/baf4556c6d62d70d2f85d4526f39bca26d362c0f/VoiceInk/Features/Recording/Views/MiniRecorderView.swift). The docked silhouette draws on the curved shoulders in [Top Notch](https://github.com/techuila/top-notch/blob/5a9d171ee719c2f87c395bbe04b66f11a83637be/Sources/NotchCore/NotchSilhouette.swift). The app draws its own icons, window outline and background in Qt.
