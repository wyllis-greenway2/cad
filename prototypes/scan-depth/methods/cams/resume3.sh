#!/bin/bash
# After resume2.sh (stopped by hand in its last loop to put this first): track "real"'s three later cases, then
# camera errors on more of the default set.
H="$(cd "$(dirname "$0")" && pwd)"; cd $H
DD=/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data
D=$DD/cams
export OMP_NUM_THREADS=2 SCAN_DEPTH_DATA=$DD PYTHONPATH=$H/../../bench
while pgrep -f "python3 refine.py" > /dev/null; do sleep 3; done
V="bracket__plain__phone__v144 bracket__textured__phone__v144 pocket_box__plain__phone__v144"
python3 real_run.py $V > $D/logs/real2.log 2>&1
for c in $V; do python3 gauge.py $c cams_real.npz cams_refined_real.npz cams_refined_real_fk.npz; done > $D/logs/gauge_real2.log 2>&1
REST="mug__textured__clean bowl__textured__clean lump__textured__clean mug__plain__phone bowl__plain__phone lump__plain__phone cup__glossy__clean"
for c in $REST; do [ -f $DD/cases/$c/cams_refined.npz ] || python3 refine.py $c; done >> $D/logs/refine_rest.log 2>&1
echo RESUME3 DONE > $D/logs/resume3_done
