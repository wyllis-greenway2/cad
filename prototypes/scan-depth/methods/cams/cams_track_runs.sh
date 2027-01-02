#!/bin/bash
# Everything this track ran, in order, one job at a time (2 threads). Logs: DATA/cams/logs/.
H="$(cd "$(dirname "$0")" && pwd)"; cd $H
D=/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/cams
export OMP_NUM_THREADS=2
T="cup__textured__clean block__textured__clean pocket_box__textured__clean bracket__textured__clean"
P="cup__plain__phone block__plain__phone pocket_box__plain__phone plate_hole__plain__phone"
X="cup__textured__phone"
REST="pocket_box__textured__phone cup__plain__clean cup__glossy__clean lump__glossy__clean cylinder__textured__clean mug__textured__clean bowl__textured__clean plate_hole__textured__clean relief_block__textured__clean lump__textured__clean cylinder__plain__phone mug__plain__phone bowl__plain__phone bracket__plain__phone relief_block__plain__phone lump__plain__phone"
step() { echo "== $1"; shift; "$@"; }
while pgrep -f "python3 refine.py" > /dev/null; do sleep 3; done   # (restart: let a refinement in flight finish)
for c in $T $P $X; do [ -f $D/../cases/$c/cams_refined.npz ] || python3 refine.py $c; done >> $D/logs/refine_first.log 2>&1
python3 shadow.py ref $T $P $X                                                     > $D/logs/ref_carve.log 2>&1
./downstream.sh ref carve $T $P $X                                                >> $D/logs/ref_carve.log 2>&1
for c in $T $P $X; do python3 checks.py $D/worlds/ref/cases/$c; done               > $D/logs/ref_outline_check.log 2>&1
for c in cup__plain__phone cylinder__textured__clean; do python3 wild.py page $c; done > $D/logs/wild_page.log 2>&1
for c in cup__textured__clean block__plain__phone; do python3 wild.py outline $D/worlds/ref/cases/$c; done > $D/logs/wild_outline.log 2>&1
python3 variants.py cup__textured__clean block__textured__clean cup__plain__phone block__plain__phone > $D/logs/variants.log 2>&1
for c in $T $P; do python3 refine.py $c every=2 tag=half; python3 refine.py $c every=2 tag=half70 angle=70 work=n36a70; done > $D/logs/refine_half.log 2>&1
python3 shadow.py half_page $T $P cams=noisy every=2                               > $D/logs/half.log 2>&1
python3 shadow.py half_ref $T $P cams=refined_half every=2                        >> $D/logs/half.log 2>&1
./downstream.sh half_page carve $T $P                                             >> $D/logs/half.log 2>&1
./downstream.sh half_ref carve $T $P                                              >> $D/logs/half.log 2>&1
./downstream.sh ref "stereo mono" cup__textured__clean cup__plain__phone block__textured__clean block__plain__phone > $D/logs/ref_methods_1.log 2>&1
./downstream.sh ref "stereo mono" pocket_box__textured__clean pocket_box__plain__phone bracket__textured__clean plate_hole__plain__phone > $D/logs/ref_methods_2.log 2>&1
./downstream.sh ref "stereo" cup__textured__phone                                  > $D/logs/ref_methods_3.log 2>&1
./downstream.sh half_page "stereo" cup__textured__clean                           > $D/logs/half_methods.log 2>&1
./downstream.sh half_ref "stereo" cup__textured__clean                            >> $D/logs/half_methods.log 2>&1
./downstream.sh half_page "mono" cup__plain__phone                                >> $D/logs/half_methods.log 2>&1
./downstream.sh half_ref "mono" cup__plain__phone                                 >> $D/logs/half_methods.log 2>&1
for c in $REST; do python3 refine.py $c; done                                      > $D/logs/refine_rest.log 2>&1
echo QUEUE DONE > $D/logs/done
