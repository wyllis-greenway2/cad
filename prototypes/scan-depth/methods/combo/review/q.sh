#!/bin/bash
# The review's queue: one job at a time, lines of DATA/combo/review/queue.txt, each run from methods/combo.
D=/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/combo/review
cd "$(dirname "$0")/.."
export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2 MKL_NUM_THREADS=2 COMBO_WORLD=$D/world
while [ ! -f $D/queue.stop ]; do
  if [ -s $D/queue.txt ]; then
    line=$(head -1 $D/queue.txt); sed -i 1d $D/queue.txt
    echo "=== $(date +%H:%M:%S) $line" >> $D/queue.log
    bash -c "$line" >> $D/queue.log 2>&1
    echo "--- $(date +%H:%M:%S) exit $?" >> $D/queue.log
  else sleep 5; fi
done
