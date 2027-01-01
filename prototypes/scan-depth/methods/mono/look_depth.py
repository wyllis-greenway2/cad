"""Pictures of one frame's depth: crop, network output, true depth, aligned depth, error.
usage: look_depth.py CASE FRAME... [margin=1.15] [mode=page+rim]  -> DATA/mono/dbg/<case>_<frame>.png"""
import sys
import cv2
import numpy as np
import mono

name = sys.argv[1]
o = dict(a.split("=") for a in sys.argv[2:] if "=" in a)
margin, mode = float(o.get("margin", 1.15)), o.get("mode", "page+rim")
c = mono.load_case(name)
inv, boxes = mono.depth_maps(c, margin, log=print)
h = mono.load_hull(c, False)
sc = mono.scene(h["verts"], h["tris"])


def colour(a, lo, hi):
    u = np.uint8(np.clip((a - lo) / (hi - lo), 0, 1) * 255)
    out = cv2.applyColorMap(u, cv2.COLORMAP_TURBO)
    out[~np.isfinite(a)] = 0
    return out


for i in [int(a) for a in sys.argv[2:] if "=" not in a]:
    page, sheet, hull, inside = mono.view_geometry(c, i, boxes[i], sc, False)
    pix = mono.crop_pixels(boxes[i]).astype(np.float32)
    true = cv2.remap(c.depth[i], pix[..., 0], pix[..., 1], cv2.INTER_NEAREST, borderValue=np.nan)
    scene_true = np.where(np.isfinite(true), true, page)
    z, coef = mono.align(inv[i], page, sheet, hull, mode)
    lo, hi = np.nanpercentile(scene_true, [1, 99])
    e = z - scene_true
    tiles = [mono.crop_image(c.frame(i), boxes[i]), colour(inv[i], inv[i].min(), inv[i].max()),
             colour(scene_true, lo, hi), colour(z, lo, hi), colour(e, -15, 15)]
    out = cv2.resize(np.hstack(tiles), None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(mono.OUT / "dbg" / f"{name}_{i:03d}.png"), out)
    print(i, "coef", coef, "median e on object", np.nanmedian(e[np.isfinite(true)]))
