#!/usr/bin/env bash
# Start the on-demand, user-owned loopback server before opening the browser.
set -euo pipefail
cd "$(dirname "$0")/.."
systemctl --user start meet-bot-local.service
for attempt in {1..50}; do
  if curl --silent --fail --max-time 1 -H 'Sec-Fetch-Site: same-origin' http://127.0.0.1:4174/api/auth/session | grep -q '"localTest":true'; then
    exec xdg-open http://127.0.0.1:4174/
  fi
  sleep .25
done
echo 'Local workspace unavailable. Check journalctl --user -u meet-bot-local.service' >&2
exit 1
