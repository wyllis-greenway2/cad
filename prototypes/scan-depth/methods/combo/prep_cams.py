"""Refine the page cameras of cases that have no saved refinement yet.  usage: prep_cams.py CASE..."""
import sys
import lib

for name in sys.argv[1:]:
    print(name, lib.refined_cameras(name)[3], flush=True)
