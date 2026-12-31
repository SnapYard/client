#!/bin/bash
# Runs on the server, from an unpacked release, to put that release to work. Safe to run again.
# Usage: install.sh <domain> [<discord application> <its public key>]
# With those two, the game may also be played inside Discord as that application's Activity. They are kept until others are given.
set -euo pipefail
CADDY=2.11.9
CADDY_SHA512=9e5e76d7888542924de2c25353ae87c5f77e2a22c5b1198633cae13688922282e05383d142599205c88d8d80eee5e967d291214d7abce4835329a191b20dd6e0
here="$(cd "$(dirname "$0")/../.." && pwd)" domain="$1" app="${2:-}" key="${3:-}" top="${SNAPYARD_TOP:-}" tries="${SNAPYARD_TRIES:-60}"
[[ "$domain" =~ ^[a-z0-9.-]+$ ]] || { echo "Not a domain: $domain"; exit 1; }
[ -z "$app" ] || [[ "$app" =~ ^[0-9]{17,20}$ && "$key" =~ ^[0-9a-f]{64}$ ]] || { echo "Not a Discord application and its public key"; exit 1; }
command -v node >/dev/null || dnf install -y -q nodejs24
if [ "$("$top/usr/local/bin/caddy" version 2>/dev/null | cut -d' ' -f1)" != "v$CADDY" ]; then
  work="$(mktemp -d)"
  curl -fsSL --retry 5 -o "$work/caddy.tgz" "https://github.com/caddyserver/caddy/releases/download/v$CADDY/caddy_${CADDY}_linux_arm64.tar.gz"
  echo "$CADDY_SHA512  $work/caddy.tgz" | sha512sum -c --quiet
  tar -xzf "$work/caddy.tgz" -C "$work" caddy && install -m 0755 "$work/caddy" "$top/usr/local/bin/caddy" && rm -r "$work"
fi
install -d -m 0755 "$top/etc/snapyard"
if [ ! -f "$top/etc/snapyard/env" ]; then
  (umask 077; printf 'RELAY_NAME=relay.%s\nORIGINS=https://%s\nORIGIN_SECRET=%s\n' "$domain" "$domain" "$(head -c 24 /dev/urandom | base64 | tr -d '/+=')" > "$top/etc/snapyard/env")
fi
# Neither is a secret: both are on Discord's developer pages for anybody who has the application.
[ -z "$app" ] || printf 'DISCORD_APP=%s\nDISCORD_KEY=%s\n' "$app" "$key" > "$top/etc/snapyard/activity"
# How long the server keeps its own log. A server that does not take this runs the relay all the same.
keep="$top/etc/systemd/journald.conf.d"
cmp -s "$here/aws/server/journald.conf" "$keep/snapyard.conf" ||
  { install -d -m 0755 "$keep" && install -m 0644 "$here/aws/server/journald.conf" "$keep/snapyard.conf" && systemctl restart systemd-journald; } || true
name="$(sed -n 's/^RELAY_NAME=//p' "$top/etc/snapyard/env" | head -1)"; name="${name:-relay.$domain}"
# The relay by itself, and then as everybody reaches it: through Caddy, by its name and with its certificate.
up() { curl -fsS -m 2 http://127.0.0.1:5190/healthz >/dev/null 2>&1; }
reached() { curl -fsS -m 3 --resolve "$name:443:127.0.0.1" "https://$name/healthz" >/dev/null 2>&1; }
was="$(readlink "$top/opt/snapyard/current" || true)"
# A step that fails here is found out below, like a relay that starts and cannot be reached.
if ln -sfn "$here" "$top/opt/snapyard/current" &&
  install -m 0644 "$here"/aws/server/{relay,caddy}.service "$top/etc/systemd/system/" &&
  systemctl daemon-reload && systemctl enable -q relay caddy && systemctl restart relay caddy; then
  for _ in $(seq "$tries"); do up && reached && { echo "Relay running from $here"; exit 0; }; sleep 0.5; done
fi
if up; then
  # Nothing ran here before, so nobody is cut off: Caddy gets its certificate once the name points at this server.
  [ -n "$was" ] || { echo "Relay running from $here. Caddy does not answer for $name yet"; exit 0; }
  echo "The relay runs, and Caddy does not answer for $name"; journalctl -u caddy -n 20 --no-pager || true
else
  echo "The relay did not start"; journalctl -u relay -n 20 --no-pager || true
fi
if [ -n "$was" ] && [ "$was" != "$here" ] && [ -d "$was/aws/server" ]; then
  # Its services too: a unit file that does not start is as bad as a relay that does not.
  ln -sfn "$was" "$top/opt/snapyard/current"
  install -m 0644 "$was"/aws/server/{relay,caddy}.service "$top/etc/systemd/system/" || true
  systemctl daemon-reload || true; systemctl restart relay caddy || true
  for _ in $(seq "$tries"); do up && reached && { echo "Went back to $was"; exit 1; }; sleep 0.5; done
  echo "Went back to $was, and it does not answer either"
fi
exit 1
