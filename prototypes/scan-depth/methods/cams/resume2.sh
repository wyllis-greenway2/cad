#!/bin/bash
# After resume.sh: the refinement from track "real"'s found cameras, then the cases not refined yet.
H="$(cd "$(dirname "$0")" && pwd)"; cd $H
DD=/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data
D=$DD/cams
export OMP_NUM_THREADS=2
while [ ! -f $D/logs/resume_done ]; do sleep 10; done
V=$(cd $DD/cases && ls -d *__v144 | while read c; do [ -f $c/cams_real.npz ] && echo $c; done)
echo "cases with cams_real.npz: $V" > $D/logs/real.log
python3 real_run.py $V >> $D/logs/real.log 2>&1
./downstream.sh real_page carve $V > $D/logs/real_down.log 2>&1
./downstream.sh real_ref carve $V >> $D/logs/real_down.log 2>&1
for w in real_page real_ref; do
  ./downstream.sh $w stereo cup__textured__phone__v144
  ./downstream.sh $w mono cup__plain__phone__v144
done >> $D/logs/real_down.log 2>&1
REST="cylinder__textured__clean mug__textured__clean bowl__textured__clean lump__textured__clean cylinder__plain__phone mug__plain__phone bowl__plain__phone lump__plain__phone cup__glossy__clean pocket_box__textured__phone plate_hole__textured__clean relief_block__textured__clean bracket__plain__phone relief_block__plain__phone cup__plain__clean lump__glossy__clean"
for c in $REST; do [ -f $DD/cases/$c/cams_refined.npz ] || python3 refine.py $c; done > $D/logs/refine_rest.log 2>&1
echo RESUME2 DONE > $D/logs/resume2_done
