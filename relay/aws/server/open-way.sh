#!/bin/bash
# Runs on the server, from an unpacked release of the Discord bot. Has the web server in front pass /discord/ on to the bot, before the next relay
# brings that by itself. The relay goes on as it is. The first time, every open game loses its line for a moment and calls again by itself.
# Usage: open-way.sh <domain>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)" domain="$1" top="${SNAPYARD_TOP:-}" wait="${SNAPYARD_WAIT:-15}"
[[ "$domain" =~ ^[a-z0-9.-]+$ ]] || { echo "Not a domain: $domain"; exit 1; }
at="$(readlink -f "$top/opt/snapyard/current/aws/server/Caddyfile")"
through() { curl -fsS -m 3 "https://relay.$domain/discord/" 2>/dev/null | grep '"ok":true' >/dev/null; }
if through; then echo "The way is open already"; exit 0; fi
curl -fsS -m 3 http://127.0.0.1:5197/discord/ >/dev/null 2>&1 || { echo "The bot does not answer yet. Send it first: deploy.mjs bot"; exit 1; }
cp "$at" "$at.was"
# Written whole beside it, so that it is never read half.
install -m 0644 "$here/Caddyfile" "$at.new"; mv "$at.new" "$at"
systemctl kill --kill-whom=main -s SIGUSR1 caddy
for _ in $(seq "$wait"); do
  if through; then rm "$at.was"; echo "The way is open"; exit 0; fi
  sleep 1
done
# If the web server did not take the new file, it still goes by the old one. If it did, this brings the old one back.
mv "$at.was" "$at"; systemctl kill --kill-whom=main -s SIGUSR1 caddy
echo "The way did not open, and the web server is as it was. The next relay brings it: deploy.mjs relay"
journalctl -u caddy -n 10 --no-pager
exit 1
