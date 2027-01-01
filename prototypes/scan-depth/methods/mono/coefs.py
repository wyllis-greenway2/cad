"""Print each frame's fitted numbers, to see how steady the network's scale is over a case.
usage: coefs.py CASE [mode=hull] [step=4]"""
import sys
import numpy as np
import mono

name = sys.argv[1]
o = dict(a.split("=") for a in sys.argv[2:])
c = mono.load_case(name)
inv, boxes = mono.depth_maps(c)
h = mono.load_hull(c, False)
sc = mono.scene(h["verts"], h["tris"])
for i in range(0, c.n, int(o.get("step", 4))):
    page, sheet, hull, inside = mono.view_geometry(c, i, boxes[i], sc, False)
    z, coef = mono.align(inv[i], page, sheet, hull, o.get("mode", "hull"), tol=(3, 2, 1))
    obj = np.isfinite(hull)
    med = np.median(inv[i][obj])
    print(i, "a %.3f b %.3f  a/(a+b) %.3f  tilts %s  median inv %.2f  raw a %.4f" % (
        coef[0], coef[1], coef[0] / (coef[0] + coef[1]), np.round(coef[2:], 3), med, coef[0] / med))
