#!/bin/bash
# One heavy job at a time: runs the first line of DATA/real/queue.txt, removes it, and so on. Lines can be added
# or reordered while it runs. Every job is held to two cores (CORES, default 1,3: another session pinned core 0). Log: DATA/real/queue.log and DATA/real/logs/.
DATA=${SCAN_DEPTH_DATA:-/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data}
Q=$DATA/real/queue.txt
cd "$(dirname "$0")"
export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2
mkdir -p $DATA/real/logs
while pgrep -f "scan-fresh/fit/run.py|real/job" > /dev/null; do sleep 5; done
while true; do
  job=$(head -n 1 $Q 2>/dev/null)
  if [ -z "$job" ]; then [ -f $DATA/real/queue.stop ] && exit; sleep 10; continue; fi
  sed -i 1d $Q
  echo "$(date -u +%H:%M:%S) start $job" >> $DATA/real/queue.log
  taskset -c ${CORES:-1,3} bash -c "$job"
  echo "$(date -u +%H:%M:%S) end   $job ($?)" >> $DATA/real/queue.log
done
