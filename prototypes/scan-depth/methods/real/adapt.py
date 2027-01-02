"""What scan-fresh's real pipeline found, written into a bench case in the bench's formats.

usage: adapt.py CASE [WORKDIR] [TAG]    (WORKDIR defaults to DATA/real/work/CASE; it is what run.py left behind.
                                          TAG, e.g. _asis, is put behind "real" in every file name written)

Reads (nothing from the truth):
  WORKDIR/poses_tracked.npz  K [m,3,3], dist [5], video [m], frame [m], rvec [m,3], tvec [m,3]
      one row per located frame; video 0 is the bare page, 1 the object. K and pixels are those of the 1440 x 1440
      padded frame (the 720 x 1280 frame enlarged 1.125 times, black on the right). tvec is in METRES. World is page
      mm, up is -z, p_cam = R p_world + t: the bench's convention, but the page's long side is whatever
      pages_fast.sheet_shape measured, and the page's corners are where it saw them in the bare-page video.
  WORKDIR/edges/masks.npz    masks uint8 [k,720,720] (the padded frame halved), index [k] (rows of poses_tracked)
  WORKDIR/depth/masks.npz    the first outlines, from the depth network, 60 frames, same layout
  WORKDIR/model/mesh_world.npz   the pipeline's own model, verts in world mm
Writes into the case folder:
  cams_real.npz   K [3,3] and dist [5] for 720 x 1280 pixels, R [n,3,3], t [n,3] (mm), ok [n] (frame was located),
                  page_h (the long side the pipeline believed, mm)
  masks_real.npz  masks bool [n,1280,720] (false everywhere for a frame without one), ok [n],
                  first bool [n,1280,720] and first_ok [n]: the depth network's outlines where there is one
  hull_real.npz, hull_real_strict.npz   the outline carve from those, in baseline.py's format (8% and 0% may disagree)
A bench frame k is video frame meta["video_frame"][k] (k itself in the default cases).
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "bench"))
from case import DATA, load_case  # noqa: E402

BIG = 1440 / 1280  # bench pixel -> padded frame pixel: x_big = (x + 0.5) * BIG - 0.5


def lens_to_bench(K_big):
    """The file's K is twice the K that calibrate.py and track.py used on the 720 x 720 halved frame, and every later
    step halves it again. A halved pixel x sits at 2x + 0.5 of the padded frame, so the cameras in the file are right
    for a K whose middle is half a padded pixel further on. (Read as the padded frame's own K, every camera would be
    0.44 bench pixels off sideways; that slip would be this adapter's, not the pipeline's.)"""
    K = np.array(K_big, np.float64)
    K[0, 0] /= BIG
    K[1, 1] /= BIG
    K[:2, 2] = (K[:2, 2] + 0.5 + 0.5) / BIG - 0.5
    return K


def mask_to_bench(m720, width=720, height=1280):
    side = max(width, height)
    return cv2.resize(m720.astype(np.uint8) * 255, (side, side), interpolation=cv2.INTER_LINEAR)[:height, :width] > 127


def read(case, work):
    """dict with K, dist, R, t, ok, masks, mask_ok, first, first_ok, page_h for the case's frames."""
    c = load_case(case)
    p = np.load(Path(work) / "poses_tracked.npz")
    frames = c.meta.get("video_frame", list(range(c.n)))
    row = {int(f): n for n, (v, f) in enumerate(zip(p["video"], p["frame"])) if v == 1}
    rows = [row.get(int(f), -1) for f in frames]
    ok = np.array([r >= 0 for r in rows])
    R = np.array([cv2.Rodrigues(p["rvec"][r])[0] if r >= 0 else np.eye(3) for r in rows])
    t = np.array([p["tvec"][r] * 1000 if r >= 0 else np.zeros(3) for r in rows])
    out = dict(K=lens_to_bench(p["K"][p["video"] == 1][0]), dist=np.float64(p["dist"]).ravel()[:5], R=R, t=t, ok=ok,
               rows=np.array(rows), located=int((p["video"] == 1).sum()))
    ref = cv2.imread(str(Path(work) / "reference.png"))
    out["page_h"] = ref.shape[0] / 5.0  # pages_fast draws the reference at 5 px a mm
    for key, file in (("masks", "edges"), ("first", "depth")):
        m = np.load(Path(work) / file / "masks.npz")
        at = {int(n): j for j, n in enumerate(m["index"])}
        have = np.array([r in at for r in rows])
        masks = np.zeros((c.n, c.height, c.width), bool)
        for k, r in enumerate(rows):
            if r in at:
                masks[k] = mask_to_bench(m["masks"][at[r]], c.width, c.height)
        out[key], out[key + "_ok"] = masks, have
    return c, out


class Swapped:
    """A Case with other cameras and lens in the 'noisy' slot, so bench/baseline.py carves with them unchanged."""

    def __init__(self, c, K, dist, R, t, keep):
        self.c, self.K, self.dist = c, K, dist
        self.R_noisy, self.t_noisy = R[keep], t[keep]
        self.n, self.width, self.height, self.name, self.dir = int(keep.sum()), c.width, c.height, c.name, c.dir

    def cam(self, i, noisy=True):
        return self.R_noisy[i], self.t_noisy[i]


def carve(c, K, dist, R, t, masks, keep, quantile, voxel=1.0):
    """The bench's outline carve (baseline.py) with any cameras, lens and outlines. Returns what hull*.npz holds."""
    import baseline
    s = Swapped(c, K, dist, R, t, keep)
    m = masks[keep]
    lo, hi = baseline.rough_box(s, baseline.views(s, True, m))
    axes = [np.arange(lo[0], hi[0], voxel), np.arange(lo[1], hi[1], voxel), np.arange(lo[2], 2 * voxel, voxel)]
    field = baseline.outline_field(s, axes, True, quantile, m)
    verts, tris = baseline.mesh_of(field, axes)
    return dict(verts=verts.astype(np.float32), tris=tris.astype(np.int32), field=field, x=axes[0], y=axes[1], z=axes[2],
                quantile=quantile, noisy=True)


def main(case, work=None, tag=""):
    work = work or DATA / "real" / "work" / case
    c, r = read(case, work)
    np.savez(c.dir / f"cams_real{tag}.npz", K=r["K"], dist=r["dist"], R=r["R"], t=r["t"], ok=r["ok"], page_h=r["page_h"])
    np.savez_compressed(c.dir / f"masks_real{tag}.npz", masks=r["masks"], ok=r["masks_ok"], first=r["first"],
                        first_ok=r["first_ok"])
    keep = r["ok"] & r["masks_ok"]
    print(f"{case}: {r['located']} video frames located, {int(r['ok'].sum())} of the case's {c.n} frames have a camera, "
          f"{int(keep.sum())} an outline too; focal {r['K'][0, 0]:.1f} (true {c.K[0, 0]:.1f}), "
          f"lens {r['dist'][:2].round(3)} (true {c.dist[:2]}), page long side {r['page_h']:.1f} mm", flush=True)
    from score import row, score
    res = {}
    for file, q in ((f"hull_real{tag}", 0.08), (f"hull_real{tag}_strict", 0.0)):
        h = carve(c, r["K"], r["dist"], r["R"], r["t"], r["masks"], keep, q)
        np.savez_compressed(c.dir / f"{file}.npz", **h)
        res[file] = score(c, h["verts"], h["tris"])
        print(f"| {case} | {file} | {row(res[file])} |", flush=True)
    z = np.load(Path(work) / "model" / "mesh_world.npz")
    res["pipeline_model"] = score(c, z["verts"], z["tris"])
    print(f"| {case} | pipeline's own model | {row(res['pipeline_model'])} | closed {res['pipeline_model']['closed']}")
    (c.dir / f"real{tag}.json").write_text(json.dumps(res, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:4])
