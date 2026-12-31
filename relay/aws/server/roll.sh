#!/bin/bash
# Runs on the server, from an unpacked release, to put that release to work as a cell behind the router: see relay/router.ts.
# Not in use yet: "Cells: not live yet" in relay/aws/README.md says what it is for. Safe to run again.
# Usage: roll.sh           a cell from this release starts beside those that run, and those drain. Open games go on
#        roll.sh router    the same, and the router starts again from this release: every line drops for a moment, and calls again
#        roll.sh back      stops the router and every cell, which closes their games, for install.sh to put a relay by itself there
set -euo pipefail
here="$(cd "$(dirname "$0")/../.." && pwd)" how="${1:-}" top="${SNAPYARD_TOP:-}" tries="${SNAPYARD_TRIES:-60}"
case "$how" in "" | router | back) ;; *) echo "Say nothing, router or back"; exit 1 ;; esac
list="$top/etc/snapyard/cells" links="$top/opt/snapyard/cells" router="$top/opt/snapyard/router"
running() { systemctl is-active -q "$1"; }
# The cells that run, by their ports. There is room for nine: one that takes what is new, and those that still drain.
cells() { for p in $(seq 5201 5209); do ! running "relay-cell@$p" || echo "$p"; done; }
up() { curl -fsS -m 2 "http://127.0.0.1:$1/healthz" >/dev/null 2>&1; }
wait_for() { for _ in $(seq "$tries"); do "$@" && return 0; sleep 0.5; done; return 1; }
# Whole beside it and then swapped, so that the router never reads half a list.
write() { printf '%s\n' "$@" > "$list.new"; chmod 0644 "$list.new"; mv "$list.new" "$list"; }
if [ "$how" = back ]; then
  systemctl disable -q --now relay-router || true
  for p in $(cells); do systemctl disable -q --now "relay-cell@$p" || true; done
  rm -rf "$links" "$router" "$list"
  echo "The router and its cells have stopped"; exit 0
fi
[ -f "$top/etc/snapyard/env" ] || { echo "Nothing runs here yet: send the relay by itself first"; exit 1; }
before="$(cells)" port=""
for p in $(seq 5201 5209); do grep -qx "$p" <<<"$before" || { port="$p"; break; }; done
[ -n "$port" ] || { echo "Nine cells run already: wait for one to have drained"; exit 1; }
first=""; running relay-router || first=1
was="$(readlink "$router" || true)" since="$(date +%s)"
install -d -m 0755 "$links"
ln -sfn "$here" "$links/$port"
install -m 0644 "$here"/aws/server/{relay-router,relay-cell@}.service "$top/etc/systemd/system/"
systemctl daemon-reload
# The first time, the relay by itself goes before anything starts: it has the port that the router takes, and the folder that the cells
# keep bug reports in belongs to one user at a time. Its games close here, this once.
[ -z "$first" ] || systemctl disable -q --now relay || true
alone() { systemctl disable -q --now relay-router || true; rm -rf "$router" "$list"; systemctl enable -q --now relay || true; echo "Went back to the relay by itself"; }
systemctl enable -q "relay-cell@$port"
systemctl restart "relay-cell@$port" || true
# Takes the new cell away again, so that all is as it was.
undo() { systemctl disable -q --now "relay-cell@$port" || true; rm -f "$links/$port"; write $before; }
if ! wait_for up "$port"; then
  echo "The new cell did not start"; journalctl -u "relay-cell@$port" -n 20 --no-pager || true
  undo
  if [ -n "$first" ]; then alone; else echo "Nothing else has changed"; fi
  exit 1
fi
write $before "$port"
if [ -n "$first" ] || [ "$how" = router ]; then
  ln -sfn "$here" "$router"
  systemctl enable -q relay-router
  systemctl restart relay-router || true
  if ! wait_for up 5190; then
    echo "The router did not start"; journalctl -u relay-router -n 20 --no-pager || true
    undo
    if [ -n "$first" ]; then
      alone
    elif [ -n "$was" ]; then
      ln -sfn "$was" "$router"; systemctl restart relay-router || true
      if wait_for up 5190; then echo "Went back to the router of $was"; else echo "Went back to the router of $was, and it does not answer either"; fi
    fi
    exit 1
  fi
fi
# Not before the router sends what is new to the new cell: otherwise nobody would take it for a moment.
# grep reads to the end: one that left at the first match would cut journalctl off, and with pipefail that reads as not found.
seen() { journalctl -u relay-router --since "@$since" --no-pager 2>/dev/null | grep -F "Cell 127.0.0.1:$port answers" >/dev/null; }
if ! wait_for seen; then
  echo "The router has not found the cell on port $port. The cells before go on as they were, and so does that one"; exit 1
fi
for p in $before; do
  # It stops by itself when its last game has gone, and must not come back when the server starts again.
  systemctl kill -s USR2 "relay-cell@$p" || true
  systemctl disable -q "relay-cell@$p" || true
  echo "The cell on port $p drains"
done
for l in "$links"/*; do grep -qx "$(basename "$l")" <<<"$(cells)" || rm -f "$l"; done
# Keeps the last five, and whatever still runs.
used="$(for l in "$top/opt/snapyard/current" "$router" "$links"/*; do readlink "$l" || true; done)"
ls -1d "$top"/opt/snapyard/releases/* 2>/dev/null | sort -r | tail -n +6 | grep -vxF "$used" | xargs -r rm -rf || true
echo "A cell from $here takes what is new, on port $port. The router runs from $(readlink "$router")"
