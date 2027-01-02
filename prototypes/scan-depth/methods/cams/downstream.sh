#!/bin/bash
# Round 1 methods on a shadow world (see shadow.py). One job at a time, 2 threads.
# usage: downstream.sh WORLD "carve stereo mono" CASE...
D=/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data
HERE="$(cd "$(dirname "$0")" && pwd)"
world=$1; what=$2; shift 2
export SCAN_DEPTH_DATA=$D/cams/worlds/$world OMP_NUM_THREADS=2
for c in "$@"; do
  for w in $what; do
    start=$(date +%s)
    case $w in
      carve)  (cd $HERE/../../bench && python3 baseline.py $c) ;;
      stereo) (cd $HERE/../stereo && python3 run.py $c noisy) ;;
      mono)   mkdir -p $SCAN_DEPTH_DATA/mono/$c; (cd $HERE/../mono && PYTHONPATH=$HERE/../../bench python3 run_all.py noisy=1 $c) ;;
    esac
    echo "TIME $world $c $w $(( $(date +%s) - start )) s"
  done
done
