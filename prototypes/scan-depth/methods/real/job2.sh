#!/bin/bash
# Jobs that run two single-thread processes side by side (still two threads in all).
#   render2 SHAPE__LOOK SHAPE__LOOK     two dense cases rendered at once, one core each
#   stereo2 CASE CODE CODE              round 1's stereo on two variant folders at once, one thread each
DATA=${SCAN_DEPTH_DATA:-/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data}
HERE=$(cd "$(dirname "$0")" && pwd)
L=$DATA/real/logs; mkdir -p $L $DATA/real/work
what=$1; shift
case $what in
  render2)
    core=1
    for sl in "$@"; do
      shape=${sl%%__*}; look=${sl##*__}; name=${shape}__${look}__phone__v144
      [ -f $DATA/cases/$name/meta.json ] || (time taskset -c $core python3 $HERE/make_dense.py $shape $look) > $DATA/real/work/$name.render.log 2>&1 &
      core=3
    done
    wait ;;
  stereo2)
    name=$1; shift; core=1
    cd $HERE/../stereo
    for c in "$@"; do
      STEREO_THREADS=1 OMP_NUM_THREADS=1 taskset -c $core python3 run.py ${name}__$c noisy > $L/${name}__$c.stereo.log 2>&1 &
      core=3
    done
    wait ;;
esac
