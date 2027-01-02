#!/bin/bash
# The jobs of this track, by name, for queue.sh.   usage: job.sh WHAT CASE [CODE...]
#   pipe SHAPE__LOOK     render the dense case if missing, its baseline, then the real pipeline (sheet known to be A4)
#   adapt CASE           adapt.py and measure.py
#   var CASE CODE...     variants.py
#   stereo CASE CODE...  round 1's stereo, unchanged, on the variant folders
#   mono CASE CODE...    round 1's mono, unchanged, on the variant folders
DATA=${SCAN_DEPTH_DATA:-/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data}
HERE=$(cd "$(dirname "$0")" && pwd)
L=$DATA/real/logs; mkdir -p $L
what=$1; name=$2; shift 2
case $what in
  pipe) $HERE/chain.sh $name ;;
  adapt) cd $HERE; python3 adapt.py $name > $L/$name.adapt.log 2>&1; python3 measure.py $name > $L/$name.measure.log 2>&1 ;;
  var) cd $HERE; python3 variants.py $name "$@" >> $L/$name.variants.log 2>&1 ;;
  stereo) cd $HERE/../stereo; for c in "$@"; do python3 run.py ${name}__$c noisy > $L/${name}__$c.stereo.log 2>&1; done ;;
  mono) cd $HERE/../mono; for c in "$@"; do (python3 run_depth.py ${name}__$c; python3 run_all.py noisy=1 steady=drop ${name}__$c) > $L/${name}__$c.mono.log 2>&1; done ;;
esac
