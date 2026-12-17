#!/bin/bash
# Bounded watcher for chained phone queues: exits when every given chain log has "CHAIN DONE" or after <minutes>
# (keep it under the 2 h background limit, e.g. 100), then prints the state. The session starts it again while
# anything is still running, so the wait never dies silently at the limit.
# Usage: watch.sh <minutes> <chain-log>...
MIN=$1; shift; END=$(( $(date +%s) + MIN * 60 ))
while [ "$(date +%s)" -lt "$END" ]; do
  all=1; for f in "$@"; do grep -q "CHAIN DONE" "$f" 2>/dev/null || all=0; done
  [ $all = 1 ] && break; /bin/sleep 60
done
for f in "$@"; do
  if grep -q "CHAIN DONE" "$f"; then s=DONE; else s=RUNNING; fi
  echo "== $s $(basename "$f"): $(grep -cE '^=== [0-9:]{8} [a-z]+ ' "$f") plans started, last: $(grep -E '^=== [0-9:]{8} [a-z]+ ' "$f" | tail -1 | cut -c1-110)"
  grep -E "APP-DIED|TIMEOUT|^  fail |STOP file" "$f" | tail -5 | cut -c1-160
done
[ $all = 1 ] && echo "WATCH: ALL DONE" || echo "WATCH: STILL RUNNING - start watch.sh again"
