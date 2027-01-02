#!/bin/bash
# Render the dense cases and run scan-fresh's real pipeline on each, one after another, on two cores.
# usage: chain.sh "cup__textured pocket_box__textured ..." [asis]      logs in DATA/real/work/
# Without "asis" the page finder is told the sheet is A4 (pages_a4.py) and run.py carries on from its second step.
# With "asis" run.py runs unchanged, into DATA/real/work/<case>__asis.
DATA=${SCAN_DEPTH_DATA:-/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data}
HERE=$(cd "$(dirname "$0")" && pwd)
FIT=$HERE/../../../scan-fresh/fit
MODEL=$HERE/../../../../app/src/scan3d/model/depth-anything-v2-small.onnx
export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2
mkdir -p $DATA/real/work
for sl in $1; do
  shape=${sl%%__*}; look=${sl##*__}; name=${shape}__${look}__phone__v144
  C=$DATA/cases/$name; W=$DATA/real/work/$name
  if [ ! -f $C/meta.json ]; then
    (time python3 $HERE/make_dense.py $shape $look) > $DATA/real/work/$name.render.log 2>&1
  fi
  if [ ! -f $C/baseline.json ]; then
    (cd $HERE/../../bench && python3 baseline.py $name) > $DATA/real/work/$name.baseline.log 2>&1
  fi
  if [ "$2" = asis ]; then
    W=${W}__asis; mkdir -p $W
    [ -f $W/model.stl ] || (time python3 $FIT/run.py $C/empty.mp4 $C/object.mp4 $MODEL $W) > $W.log 2>&1
  elif [ ! -f $W/model.stl ]; then
    mkdir -p $W/where $W/depth $W/rough $W/edges $W/model
    (time (python3 $HERE/pages_a4.py $W $C/empty.mp4 $C/object.mp4 &&
      START=calibrate.py python3 $FIT/run.py $C/empty.mp4 $C/object.mp4 $MODEL $W)) > $W.log 2>&1
  fi
  echo "$name $2 done $(date -u +%H:%M)" >> $DATA/real/work/chain.log
done
