#!/bin/bash
# waits for the unchanged run on the first case, keeps it as __asis, then runs the chain with the sheet known to be A4
DATA=/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data
while pgrep -f "scan-fresh/fit/run.py" > /dev/null; do sleep 5; done
mv $DATA/real/work/cup__textured__phone__v144 $DATA/real/work/cup__textured__phone__v144__asis
mv $DATA/real/work/cup__textured__phone__v144.log $DATA/real/work/cup__textured__phone__v144__asis.log
$(dirname "$0")/chain.sh "$1"
