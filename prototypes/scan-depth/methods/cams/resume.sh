#!/bin/bash
# The rest of cams_track_runs.sh after it was cut off at 12:53 (in the half-frame refinements). Each step skips
# what is already on disk. One job at a time, 2 threads. Logs: DATA/cams/logs/.
H="$(cd "$(dirname "$0")" && pwd)"; cd $H
DD=/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data
D=$DD/cams
export OMP_NUM_THREADS=2
T="cup__textured__clean block__textured__clean pocket_box__textured__clean bracket__textured__clean"
P="cup__plain__phone block__plain__phone pocket_box__plain__phone plate_hole__plain__phone"
X="cup__textured__phone"
W=$D/worlds
# 1. round 1 stereo and mono on the refined cameras (mono's depth pictures do not depend on cameras: linked, not redone)
for c in $T $P; do
  mkdir -p $W/ref/mono/$c; for f in $DD/mono/$c/inv_*.npz; do ln -sf $f $W/ref/mono/$c/; done
  [ -f $W/ref/cases/$c/result_stereo_noisy.json ] || ./downstream.sh ref stereo $c
  [ -f $W/ref/mono/$c/score_mono_noisy.json ] || ./downstream.sh ref mono $c
done > $D/logs/ref_methods.log 2>&1
[ -f $W/ref/cases/$X/result_stereo_noisy.json ] || ./downstream.sh ref stereo $X >> $D/logs/ref_methods.log 2>&1
for c in $T $P $X; do python3 checks.py $W/ref/cases/$c; done > $D/logs/ref_outline_check2.log 2>&1
# 2. half the frames
for c in $T $P; do
  [ -f $DD/cases/$c/cams_refined_half.npz ] || python3 refine.py $c every=2 tag=half
  [ -f $DD/cases/$c/cams_refined_half70.npz ] || python3 refine.py $c every=2 tag=half70 angle=70 work=n36a70
done > $D/logs/refine_half2.log 2>&1
python3 shadow.py half_page $T $P cams=noisy every=2          > $D/logs/half.log 2>&1
python3 shadow.py half_ref $T $P cams=refined_half every=2   >> $D/logs/half.log 2>&1
./downstream.sh half_page carve $T $P                        >> $D/logs/half.log 2>&1
./downstream.sh half_ref carve $T $P                         >> $D/logs/half.log 2>&1
./downstream.sh half_page stereo cup__textured__clean         > $D/logs/half_methods.log 2>&1
./downstream.sh half_ref stereo cup__textured__clean         >> $D/logs/half_methods.log 2>&1
./downstream.sh half_page mono cup__plain__phone             >> $D/logs/half_methods.log 2>&1
./downstream.sh half_ref mono cup__plain__phone              >> $D/logs/half_methods.log 2>&1
echo RESUME DONE > $D/logs/resume_done
