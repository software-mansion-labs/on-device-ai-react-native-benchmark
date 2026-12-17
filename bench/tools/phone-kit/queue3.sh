#!/bin/bash
# usage: queue3.sh <target> <runDir> <outSub> <orderFile with "variant planId" lines>
# Recreated 2026-11-30 from the session transcript (the /tmp/s40 copy was cleaned up by macOS). Paths below still use /tmp/s40
# for STOP files, done markers and per-plan logs: mkdir -p /tmp/s40 first.
R=$(git -C "$(dirname "$0")" rev-parse --show-toplevel); cd "$R"
target=$1; RD=$R/bench/results/runs/$2; sub=$3; order=$4
while read var pid; do
  [ -z "$pid" ] && continue
  [ -f /tmp/s40/STOP-$target ] && { echo "=== STOP file"; break; }
  [ -f /tmp/s40/done-$pid ] && continue
  if [ "$target" = galaxy-s23 ]; then t0=$(date +%s); while :; do bt=$(adb shell dumpsys battery < /dev/null | grep -m1 "^ *temperature:" | tr -dc "0-9"); ts=$(adb shell dumpsys thermalservice < /dev/null | grep -m1 "Thermal Status:" | tr -dc "0-9"); [ "${bt:-999}" -le 350 ] && [ "${ts:-9}" -le 1 ] && break; [ $(( $(date +%s) - t0 )) -gt 1200 ] && { echo "    own gate TIMEOUT bt=$bt st=$ts"; break; }; /bin/sleep 20; done; echo "    own gate: battery $bt status $ts waited $(( $(date +%s) - t0 ))s"; fi
  echo "=== $(date +%H:%M:%S) $var $pid"
  python3 -I bench/tools/driver/driver.py seed-data $target $var $RD/plans/$pid.json < /dev/null 2>&1 | tail -1 | cut -c1-160
  to=""; case "$pid" in *sttlive*) to="--timeout 5400";; esac  # live plans run in real time: 10 long-form recordings need ~40 min, the driver default (180 + 150 s x results) cuts them at 6 of 10
  python3 -I bench/tools/driver/driver.py run $target $var $RD/plans/$pid.json $to --out $RD/$sub --log-dir $RD/device-logs < /dev/null > /tmp/s40/run-$pid.log 2>&1
  grep -E "DONE|pulled|STALL|APP-DIED|TIMEOUT|ERROR|refus" /tmp/s40/run-$pid.log | tail -4 | cut -c1-220
  grep -q "pulled [0-9]* result" /tmp/s40/run-$pid.log && ! grep -q "  fail " /tmp/s40/run-$pid.log && touch /tmp/s40/done-$pid
  if [ "$target" = iphone-17 ]; then
    st=$(python3 -I -c "import json,sys;print(json.load(open(sys.argv[1]))['end']['state'])" $RD/$sub/thermal/$pid/thermal.json 2>/dev/null)
    case "$st" in serious|critical) s=360;; fair) s=150;; nominal) s=30;; *) s=240;; esac
    echo "    ios end state: ${st:-unknown}, cooling ${s}s"; /bin/sleep $s
  fi
done < $RD/plans/$order
echo "=== QUEUE DONE $(date +%H:%M:%S) $order"
