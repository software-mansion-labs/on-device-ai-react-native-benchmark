#!/bin/bash
# usage: guard.sh <log> <max swap growth MB> <min free disk MB> -- cmd...
LOG=$1; MAXSW=$2; MINDF=$3; shift 4
base=$(sysctl -n vm.swapusage | sed -E 's/.*used = ([0-9.]+)M.*/\1/' | cut -d. -f1)
"$@" > "$LOG" 2>&1 &
pid=$!
peak=0; start=$(date +%s)
while kill -0 $pid 2>/dev/null; do
  sw=$(sysctl -n vm.swapusage | sed -E 's/.*used = ([0-9.]+)M.*/\1/' | cut -d. -f1)
  dfm=$(df -m / | tail -1 | awk '{print $4}')
  mem=$(top -l 1 -pid $pid -stats mem 2>/dev/null | tail -1)
  m=$(echo "$mem" | sed -E 's/([0-9]+)G.*/\1000/; s/([0-9]+)M.*/\1/; s/[^0-9]//g'); [ -z "$m" ] && m=0
  [ "$m" -gt "$peak" ] && peak=$m
  if [ $((sw-base)) -gt "$MAXSW" ] || [ "$dfm" -lt "$MINDF" ]; then
    echo "GUARD: killing after $(( $(date +%s)-start )) s: swap +$((sw-base)) MB, free disk $dfm MB, process mem $mem (peak ~${peak} MB)" | tee -a "$LOG"
    pkill -P $pid; kill $pid; sleep 2; kill -9 $pid 2>/dev/null; exit 99
  fi
  sleep 2
done
wait $pid; rc=$?
echo "GUARD: exit $rc after $(( $(date +%s)-start )) s; peak process mem ~${peak} MB; swap now +$(( $(sysctl -n vm.swapusage | sed -E 's/.*used = ([0-9.]+)M.*/\1/' | cut -d. -f1)-base )) MB" | tee -a "$LOG"
exit $rc
