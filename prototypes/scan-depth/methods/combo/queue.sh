#!/bin/bash
# One job at a time: runs the first line of DATA/combo/queue_hi.txt, else of queue_lo.txt; ends when DATA/combo/queue.stop exists.
# Each line is a shell command run from this folder; output goes to DATA/combo/logs/queue.log.
D=/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/combo
cd "$(dirname "$0")"
export OMP_NUM_THREADS=2
while [ ! -f $D/queue.stop ]; do
  for q in $D/queue_hi.txt $D/queue_lo.txt; do
    if [ -s $q ]; then
      line=$(head -1 $q); sed -i 1d $q
      echo "=== $(date +%H:%M:%S) $line" >> $D/logs/queue.log
      bash -c "$line" >> $D/logs/queue.log 2>&1
      continue 2
    fi
  done
  sleep 5
done
