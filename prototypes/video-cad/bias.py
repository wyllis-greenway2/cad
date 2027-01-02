"""The systematic errors the direct path inherits from the scanner, each measured apart. usage: bias.py OUT [NAME...]

1. Cutouts: are the scanner's outlines bigger than the true ones? On the true outline (the true part drawn with the
   true camera of the same picture) the scanner's signed distance is read: plus means its cutout reaches further
   out. The foot of the part (what shows below 6 mm of height) is read apart: there the cutouts lose a strip.
2. Cameras: how far the scanner's cameras are from the true ones, and what that does in the picture: points of a
   square round the part are drawn with both, at the page and above it.
3. The page: the scale and shift pagescale.py reads from the sheet's own edges (no truth), beside the scale
   measured in 2.
Prints a table and writes OUT/direct_bias.json.
"""
import json
import os
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lib  # noqa: E402
import pagescale  # noqa: E402

FOOT = 6.0


def cutouts(d, which):
    true = lib.load_views(d, "true", "true")
    pipe = lib.load_views(d, "pipe", "true", which)
    by_frame = {v.frame: v for v in true}
    t = np.load(os.path.join(d, "truth_world.npz"))
    up = t["verts"] * [1, 1, -1]
    low = up[up[:, 2] < FOOT]
    rows = []
    for v in pipe:
        tv = by_frame[v.frame]
        foot = np.zeros((lib.SIZE, lib.SIZE), np.uint8)
        xy = np.round(tv.project(low)[0]).astype(int)
        ok = np.all((xy >= 0) & (xy < lib.SIZE), axis=1)
        foot[xy[ok, 1], xy[ok, 0]] = 1
        foot = cv2.dilate(foot, np.ones((5, 5), np.uint8)) > 0
        edge = np.abs(tv.sdf) < 0.5
        e = lib.signed(v.mask)
        body, base = edge & ~foot, edge & foot
        mm = np.linalg.norm(tv.C - [105, 148, 20]) / tv.f
        both = (v.mask & (tv.sdf > 0)).sum() / max((v.mask | (tv.sdf > 0)).sum(), 1)
        rows.append((tv.down, e[body].mean() if body.any() else np.nan, e[base].mean() if base.any() else np.nan,
                     np.abs(e[body]).mean() if body.any() else np.nan, mm, both))
    r = np.array(rows)
    third = np.array_split(np.argsort(r[:, 0]), 3)
    return {"views": len(r), "mm_per_pixel": float(r[:, 4].mean()),
            "body_px": float(np.nanmean(r[:, 1])), "foot_px": float(np.nanmean(r[:, 2])), "body_abs_px": float(np.nanmean(r[:, 3])),
            "body_px_by_round": [float(np.nanmean(r[g, 1])) for g in third],
            "foot_px_by_round": [float(np.nanmean(r[g, 2])) for g in third],
            "overlap": float(np.median(r[:, 5]))}


def cameras(d):
    a, b = lib.load_views(d, "pipe", "tracked"), lib.load_views(d, "pipe", "true")
    g = np.array([[x, y] for x in (-40, 0, 40) for y in (-40, 0, 40)], float)
    gap = np.array([va.C - vb.C for va, vb in zip(a, b)])
    sight = np.array([(vb.C - [105, 148, 30]) / np.linalg.norm(vb.C - [105, 148, 30]) for vb in b])
    out = {"position_mm": float(np.median(np.linalg.norm(gap, axis=1))),
           "along_sight_mm": float(np.median((gap * sight).sum(1))),  # plus: the scanner's camera is farther away
           "focal": float(a[0].f * 2), "focal_true": float(b[0].f * 2), "at_height": {}}
    for h in (0, 50, 100):
        P = np.c_[105 + g[:, 0], 148 + g[:, 1], np.full(9, h)]
        s, up = [], []
        for va, vb in zip(a, b):
            pa, pb = va.project(P)[0], vb.project(P)[0]
            s.append(np.linalg.norm(pa - pa.mean(0), axis=1).mean() / np.linalg.norm(pb - pb.mean(0), axis=1).mean())
            up.append((pa.mean(0) - pb.mean(0))[1])
        out["at_height"][str(h)] = {"scale": float(np.mean(s)), "down_px": float(np.mean(up))}
    return out


def main(out, names):
    names = names or sorted(n for n in os.listdir(out) if os.path.exists(os.path.join(out, n, "work", "model.stl")))
    res = {}
    print("cutouts: the scanner's outline against the true one, pixels of the 720 frame (plus: the cutout is bigger); "
          "body = above 6 mm, by round low/mid/high; foot = below")
    print(f"{'part':8s} {'edges body':>10s} {'low':>6s} {'mid':>6s} {'high':>6s} {'foot':>6s} {'low':>6s} {'mid':>6s} {'high':>6s} {'overlap':>7s} | "
          f"{'depth body':>10s} {'foot':>6s} | {'cam mm':>6s} {'along':>6s} {'scale0':>7s} {'scale100':>8s} | {'page: scale':>11s} {'corner x y':>13s}")
    for name in names:
        d = os.path.join(out, name)
        r = {"edges": cutouts(d, "edges"), "depth": cutouts(d, "depth"), "cameras": cameras(d), "page": pagescale.estimate(d)}
        res[name] = r
        e, dp, c, pg = r["edges"], r["depth"], r["cameras"], r["page"] or {"scale": np.nan, "corner": [np.nan, np.nan]}
        print(f"{name:8s} {e['body_px']:+10.2f} " + " ".join(f"{x:+6.2f}" for x in e["body_px_by_round"]) + f" {e['foot_px']:+6.2f} " +
              " ".join(f"{x:+6.2f}" for x in e["foot_px_by_round"]) + f" {e['overlap']:7.3f} | {dp['body_px']:+10.2f} {dp['foot_px']:+6.2f} | "
              f"{c['position_mm']:6.2f} {c['along_sight_mm']:+6.2f} {c['at_height']['0']['scale']:7.4f} {c['at_height']['100']['scale']:8.4f} | "
              f"{pg['scale']:11.4f} {pg['corner'][0]:+6.2f} {pg['corner'][1]:+6.2f}", flush=True)
    with open(os.path.join(out, "direct_bias.json"), "w") as f:
        json.dump(res, f, indent=1)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
