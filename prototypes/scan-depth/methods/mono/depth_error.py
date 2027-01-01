"""How good is the aligned single-picture depth, frame by frame, against depth_true?

usage: depth_error.py CASE [noisy=0] [step=6] [margin=1.15] [modes=page,page+rim,page+hull] [warp=0]
Prints per mode: error (aligned - true, mm) on object pixels: median, median |e|, p90 |e|; the same on "hollow"
pixels (true surface more than 3 mm behind the hull) and on "hull right" pixels (within 1 mm).
"""
import sys

import numpy as np

import mono
from mono import N


def stats(e):
    e = e[np.isfinite(e)]
    if len(e) == 0:
        return "   -"
    return f"{np.median(e):+6.2f} {np.median(np.abs(e)):5.2f} {np.percentile(np.abs(e), 90):6.2f}"


def main():
    name = sys.argv[1]
    o = dict(a.split("=") for a in sys.argv[2:])
    noisy, step, margin = bool(int(o.get("noisy", 0))), int(o.get("step", 6)), float(o.get("margin", 1.15))
    modes, warp, quad = o.get("modes", "hull").split(","), bool(int(o.get("warp", 1))), bool(int(o.get("quad", 0)))
    rim = int(o.get('rim', 6))
    tol = [float(x) for x in o.get('tol', '3').split(',')]
    c = mono.load_case(name)
    inv, boxes = mono.depth_maps(c, margin, log=print)
    h = mono.load_hull(c, noisy)
    sc = mono.scene(h["verts"], h["tris"])
    errs = {m: dict(all=[], hollow=[], right=[], ring=[]) for m in modes}
    for i in range(0, c.n, step):
        page, sheet, hull, inside = mono.view_geometry(c, i, boxes[i], sc, noisy)
        pix = mono.crop_pixels(boxes[i]).astype(np.float32)
        import cv2
        true = cv2.remap(c.depth[i], pix[..., 0], pix[..., 1], cv2.INTER_NEAREST, borderValue=np.nan)
        for m in modes:
            z, coef = mono.align(inv[i], page, sheet, hull, m, warp=warp, quad=quad, tol=tol, rim=rim)
            e = z - true
            ok = np.isfinite(true) & np.isfinite(hull)
            errs[m]["all"].append(e[ok])
            errs[m]["hollow"].append(e[ok & (true - hull > 3)])
            errs[m]["right"].append(e[ok & (np.abs(true - hull) < 1)])
            eh = e[ok & (true - hull > 3)]
            eh = eh[np.isfinite(eh)]
            errs[m]["ring"].append((i, np.nanmedian(e[ok]), np.nanmedian(np.abs(e[ok])),
                                    np.median(eh) if len(eh) > 50 else np.nan))
    print(f"{name} noisy={int(noisy)} margin={margin} warp={int(warp)} quad={int(quad)} tol={tol} rim={rim}   (bias, median |e|, p90 |e|) mm")
    for m in modes:
        print(f"  {m:10s} all {stats(np.concatenate(errs[m]['all']))} | hollow {stats(np.concatenate(errs[m]['hollow']))}"
              f" | hull right {stats(np.concatenate(errs[m]['right']))}")
        r = np.array(errs[m]["ring"])
        third = c.n // 3
        print("     per ring median |e| (low, mid, high):",
              " ".join(f"{np.median(r[(r[:, 0] // third) == k, 2]):.2f}" for k in range(3)),
              "  worst frame:", f"{r[:, 2].max():.2f}", "  hollow bias per ring:",
              " ".join(f"{np.nanmedian(r[(r[:, 0] // third) == k, 3]):+.2f}" for k in range(3)))


if __name__ == "__main__":
    main()
