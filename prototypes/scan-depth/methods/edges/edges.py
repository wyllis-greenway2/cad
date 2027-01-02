"""Can the depth model give better outlines for the profile carve?   usage: edges.py CASE...
(CASE is a dense phone case the real pipeline has run on and adapt.py has read: cams_real.npz, masks_real.npz.)

Learns: whether outlines from depth (alone, or mixed with the pipeline's own) beat the pipeline's, as pictures and as
carved models. Cameras and lens are the FOUND ones throughout; truth is used only to score (and for the row "true
outlines", the most any outline method could give with these cameras).

The depth outlines are the scanner's own depthcut.py (what stands 5 mm above the page by the depth model).
"""
import json
import os
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "real"))
sys.path.insert(0, str(HERE.parent / "mono"))
sys.path.insert(0, str(HERE.parents[1] / "bench"))
from adapt import carve, mask_to_bench  # noqa: E402
from case import DATA, load_case  # noqa: E402
from mono import MODEL  # noqa: E402
from score import score  # noqa: E402

FIT = HERE.parents[2] / "scan-fresh" / "fit"


def depth_outlines(c, idx):
    """The scanner's own depth outlines (classic/depthcut.py, unchanged, box from its own "where" step) on every
    bench frame in idx. Returned in the bench's picture size."""
    work = DATA / "real" / "work" / c.name
    tmp = DATA / "edges" / c.name
    (tmp / "depth").mkdir(parents=True, exist_ok=True)
    for f in ("poses_tracked.npz", "v1.mp4"):
        if not (tmp / f).exists():
            os.symlink(work / f, tmp / f)
    p = np.load(work / "poses_tracked.npz")
    row = {int(f): n for n, (v, f) in enumerate(zip(p["video"], p["frame"])) if v == 1}
    frames = c.meta["video_frame"]
    rows = [row[int(frames[i])] for i in idx]
    np.savez(tmp / "frames.npz", index=rows)
    if not (tmp / "depth" / "masks.npz").exists():
        subprocess.run([sys.executable, str(FIT / "classic" / "depthcut.py"), MODEL, str(tmp),
                        str(work / "where" / "mesh_world.npz"), str(len(rows)), str(tmp / "depth")],
                       check=True, env={**os.environ, "PYTHONPATH": str(FIT)})
    m = np.load(tmp / "depth" / "masks.npz")
    at = {int(n): j for j, n in enumerate(m["index"])}
    out = np.zeros((c.n, c.height, c.width), bool)
    for i, r in zip(idx, rows):
        out[i] = mask_to_bench(m["masks"][at[r]], c.width, c.height)
    return out


def grabcut(c, i, seed, band=7):
    """The picture's own edge, looked for within `band` px of the seed outline."""
    ys, xs = np.nonzero(seed)
    if len(xs) < 100:
        return seed
    x0, x1 = max(xs.min() - 40, 0), min(xs.max() + 41, c.width)
    y0, y1 = max(ys.min() - 40, 0), min(ys.max() + 41, c.height)
    s = seed[y0:y1, x0:x1].astype(np.uint8)
    k = np.ones((2 * band + 1, 2 * band + 1), np.uint8)
    m = np.full(s.shape, cv2.GC_BGD, np.uint8)
    m[cv2.dilate(s, k) > 0] = cv2.GC_PR_BGD
    m[s > 0] = cv2.GC_PR_FGD
    m[cv2.erode(s, k) > 0] = cv2.GC_FGD
    cv2.setRNGSeed(1)
    bg, fg = np.zeros((1, 65)), np.zeros((1, 65))
    cv2.grabCut(c.frame(i)[y0:y1, x0:x1], m, None, bg, fg, 4, cv2.GC_INIT_WITH_MASK)
    out = np.zeros_like(seed)
    out[y0:y1, x0:x1] = (m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD)
    return out


def grow(m, k):
    return cv2.dilate(m.astype(np.uint8), np.ones((2 * k + 1, 2 * k + 1), np.uint8)) > 0


def shrink(m, k):
    return cv2.erode(m.astype(np.uint8), np.ones((2 * k + 1, 2 * k + 1), np.uint8)) > 0


def picture_scores(c, masks, idx):
    iou, big, small = [], [], []
    for i in idx:
        a, b = masks[i], c.masks[i]
        iou.append((a & b).sum() / max((a | b).sum(), 1))
        big.append((a & ~grow(b, 2)).sum() / b.sum())  # more than 2 px outside the true edge
        small.append((b & ~grow(a, 2)).sum() / b.sum())  # more than 2 px inside it
    return dict(iou=float(np.mean(iou)), far_out=float(np.mean(big)), deep_in=float(np.mean(small)))


def main(name):
    c = load_case(name)
    cr, mr = np.load(c.dir / "cams_real.npz"), np.load(c.dir / "masks_real.npz")
    K, dist, R, t = cr["K"], cr["dist"], cr["R"], cr["t"]
    own = mr["masks"]
    keep = cr["ok"] & mr["ok"] & own.any((1, 2))
    idx = np.nonzero(keep)[0]
    sets = {"pipeline": own, "depth": depth_outlines(c, idx)}
    filled = np.zeros_like(own)
    for i in idx:
        filled[i] = ndimage.binary_fill_holes(sets["depth"][i])
    sets["depth_filled"] = filled
    d = filled
    edge, limited, union = np.zeros_like(own), np.zeros_like(own), np.zeros_like(own)
    for i in idx:
        edge[i] = grabcut(c, i, d[i])
        limited[i] = own[i] & grow(d[i], 6) if d[i].any() else own[i]
        union[i] = own[i] | (d[i] & grow(own[i], 40))
    sets.update({"depth_then_picture_edge": edge, "pipeline_limited_by_depth": limited, "pipeline_plus_depth": union,
                 "true_outlines": c.masks})
    res = {}
    for key, m in sets.items():
        use = keep & m.any((1, 2))
        row = picture_scores(c, m, idx)
        row["frames"] = int(use.sum())
        for tag, q in (("8", 0.08), ("strict", 0.0)):
            try:
                h = carve(c, K, dist, R, t, m, use, q)
                s = score(c, h["verts"], h["tris"])
                row[tag] = {k: s[k] for k in ("volume_overlap", "cavity_recall", "false_carve", "extra")}
                np.savez_compressed(c.dir / f"edges_{key}_{tag}.npz", **h)
            except (Exception, SystemExit) as e:  # (carve.py ends the program where nothing is left)
                row[tag] = str(e)
        res[key] = row
        print(f"| {name} | {key} | iou {row['iou']:.3f} out {row['far_out']:.3f} in {row['deep_in']:.3f} | " + " | ".join(
            f"{tag}: {r['volume_overlap']:.3f}/{r['false_carve']:.3f}" if isinstance(r, dict) else f"{tag}: {r}"
            for tag, r in ((a, row[a]) for a in ("8", "strict"))), flush=True)
    (DATA / f"edges_{name}.json").write_text(json.dumps(res, indent=1))
    np.savez_compressed(c.dir / "edges_masks.npz", **{k: v for k, v in sets.items() if k != "true_outlines"})


if __name__ == "__main__":
    for n in sys.argv[1:]:
        main(n)
