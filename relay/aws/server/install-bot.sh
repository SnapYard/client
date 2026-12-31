#!/bin/bash
# Runs on the server, from an unpacked release of the Discord bot, to put that release to work. Safe to run again. It leaves the relay alone.
# Usage: install-bot.sh <domain>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)" domain="$1" top="${SNAPYARD_TOP:-}" wait="${SNAPYARD_WAIT:-15}"
[[ "$domain" =~ ^[a-z0-9.-]+$ ]] || { echo "Not a domain: $domain"; exit 1; }
command -v node >/dev/null || { echo "Send the relay first: it brings what the bot needs"; exit 1; }
install -d -m 0755 "$top/etc/snapyard" "$top/opt/snapyard/bot"
# Settings such as SNAPYARD_SOURCE can be added to this file by hand, and stay.
[ -f "$top/etc/snapyard/discord-env" ] || printf 'SNAPYARD_SITE=https://%s\n' "$domain" > "$top/etc/snapyard/discord-env"
# The bot does not start without the number of its application, so the one that runs is left as it is.
grep -qsE '^DISCORD_(PLAY_)?APP=[0-9]{17,20}$' "$top/etc/snapyard/activity" "$top/etc/snapyard/discord-env" || {
  echo "The server does not know the bot's application. Send the relay with SNAPYARD_DISCORD_APP and SNAPYARD_DISCORD_KEY set, or add DISCORD_PLAY_APP=<its number> to /etc/snapyard/discord-env"; exit 1; }
# The service wants this file. While it is empty no videos are posted: deploy.mjs bot-videos fills it.
[ -f "$top/etc/snapyard/discord-videos" ] || install -m 0600 /dev/null "$top/etc/snapyard/discord-videos"
was="$(readlink "$top/opt/snapyard/bot/current" || true)"
ln -sfn "$here" "$top/opt/snapyard/bot/current"
install -m 0644 "$here/snapyard-discord.service" "$top/etc/systemd/system/snapyard-discord.service"
systemctl daemon-reload; systemctl enable -q snapyard-discord
if [ ! -s "$top/etc/snapyard/discord-token" ]; then echo "The bot is installed. It starts once its token is there: deploy.mjs bot-token <file>"; exit 0; fi
since="$(date '+%Y-%m-%d %H:%M:%S')"
# A restart that fails is found out below, like a bot that starts and is not let in.
systemctl restart snapyard-discord || true
# It says so when Discord has let it in.
for _ in $(seq "$wait"); do
  if journalctl -u snapyard-discord --since "$since" --no-pager -o cat | grep '^Connected' >/dev/null; then echo "The bot is running from $here"; exit 0; fi
  sleep 1
done
echo "The bot did not start"; journalctl -u snapyard-discord --since "$since" -n 20 --no-pager
if [ -n "$was" ] && [ "$was" != "$here" ] && [ -f "$was/snapyard-discord.service" ]; then
  # Its service too: a unit file that does not start is as bad as a bot that does not.
  ln -sfn "$was" "$top/opt/snapyard/bot/current"
  install -m 0644 "$was/snapyard-discord.service" "$top/etc/systemd/system/snapyard-discord.service" || true
  systemctl daemon-reload || true; systemctl restart snapyard-discord || true
  echo "Went back to $was"
fi
exit 1
