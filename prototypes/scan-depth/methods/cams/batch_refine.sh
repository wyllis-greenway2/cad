#!/bin/bash
# Refine every case, the ones used downstream first. One at a time, 2 threads.
cd "$(dirname "$0")"
export OMP_NUM_THREADS=2
FIRST="cup__textured__clean block__textured__clean pocket_box__textured__clean bracket__textured__clean cup__plain__phone block__plain__phone pocket_box__plain__phone plate_hole__plain__phone cup__textured__phone"
REST="pocket_box__textured__phone cup__plain__clean cup__glossy__clean lump__glossy__clean cylinder__textured__clean mug__textured__clean bowl__textured__clean plate_hole__textured__clean relief_block__textured__clean lump__textured__clean cylinder__plain__phone mug__plain__phone bowl__plain__phone bracket__plain__phone relief_block__plain__phone lump__plain__phone"
for c in $FIRST $REST; do python3 refine.py $c "$@"; done
