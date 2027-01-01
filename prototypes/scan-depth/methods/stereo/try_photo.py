"""Camera correction from texture: error before and after, against the true cameras (measuring only).
usage: try_photo.py CASE [rounds] [page_px] [move_mm]     needs result_stereo_noisy.npz"""
import sys

import numpy as np

import cams
from common import Scan

a = sys.argv
scan = Scan(a[1], "noisy")
z = np.load(scan.case.dir / "result_stereo_noisy.npz")
print("camera error px (median, 95%%) before: %.2f %.2f" % cams.camera_error(scan), flush=True)
cams.photo_adjust(scan, z["verts"], z["tris"], int(a[2]) if len(a) > 2 else 3, page_px=float(a[3]) if len(a) > 3 else 0.5,
                  move_mm=float(a[4]) if len(a) > 4 else 2.5, measure=cams.camera_error)
