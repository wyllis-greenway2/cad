"""The real mug scan as two bench cases WITHOUT truth, built from disjoint halves of the video.

usage: adapt.py [FRAMES_PER_HALF=72] [WIDTH=810]      (after look_cams.py)

Every located frame of the object video goes to half A or B by the pipeline outline nearest to it in time
(outline 0, 2, 4 ... -> A; 1, 3, 5 ... -> B), so a half owns its frames AND its outlines. Per half:
  frames/000.jpg ...     sharp frames spread over viewing directions (blurriest 30% dropped, then farthest-point choice)
  cams.npz               K, dist (the pipeline's found lens), R, t (page cameras, mm); R_noisy = R, t_noisy = t
  meta.json              width, height, frames, source frame numbers
  outlines.npz           that half's pipeline outlines (edges/masks.npz, 720 px) with K, R, t: for the hull and for checks
  hull_noisy.npz         bench/baseline.py's carve of those outlines, 8% of views may disagree (as carve.py does)
  hull_noisy_strict.npz  the same, no view may disagree
There is no truth: no masks_true, depth_true, truth, scoregrid. "noisy" here means "the only cameras there are".
Also R2/held/: 16 frames used by neither half and carrying no outline, for checks.
"""
import json
import sys

import numpy as np

from mugc import CASES, R2, UP, WORK, cv2, tracked
import baseline

PER = int(sys.argv[1]) if len(sys.argv) > 1 else 72
WIDTH = int(sys.argv[2]) if len(sys.argv) > 2 else 810
SUFFIX = "" if WIDTH == 810 else f"_{WIDTH}"

p = tracked()
info = np.load(R2 / "frames_info.npz")
m = np.load(WORK / "edges" / "masks.npz")
all_rows = np.load(WORK / "poses_tracked.npz")["video"]
row_to_k = {int(r): k for k, r in enumerate(p["row"])}
mask_k = np.array([row_to_k[int(r)] for r in m["index"]])  # position of each outline's frame among the located frames
nearest = np.abs(np.arange(len(p["frame"]))[:, None] - mask_k[None]).argmin(1)
half = nearest % 2
C = -np.einsum("nji,nj->ni", p["R"], p["t"])
hullv = np.load(WORK / "model" / "mesh_world.npz")["verts"]
look = C - (hullv.min(0) + hullv.max(0)) / 2
look /= np.linalg.norm(look, axis=1, keepdims=True)


def spread(cands, n):
    """Farthest-point choice of n frames by viewing direction, starting from the sharpest."""
    chosen = [cands[np.argmax(info["sharp"][cands])]]
    far = 1 - look[cands] @ look[chosen[0]]
    while len(chosen) < n:
        chosen.append(cands[np.argmax(far)])
        far = np.minimum(far, 1 - look[cands] @ look[chosen[-1]])
    return np.array(sorted(chosen))


picks = {}
for h, name in enumerate("AB"):
    cands = np.nonzero(half == h)[0]
    cands = cands[info["sharp"][cands] >= np.percentile(info["sharp"][cands], 30)]
    picks[name] = spread(cands, PER)
used = np.concatenate(list(picks.values()))
rest = np.setdiff1d(np.arange(len(half)), np.concatenate([used, mask_k]))
rest = rest[info["sharp"][rest] >= np.percentile(info["sharp"][rest], 30)]
picks["held"] = spread(rest, 16)

scale = WIDTH / 810  # the pipeline's K is for the 810 x 1440 picture inside its 1440 square
K = p["K"].copy()
K[:2] *= scale
K[:2, 2] = (p["K"][:2, 2] + 0.5) * scale - 0.5
W, H = WIDTH, int(round(1440 * scale))

where = {}
for name, ks in picks.items():
    d = R2 / "held" if name == "held" else CASES / f"mug_{name}{SUFFIX}"
    (d / "frames").mkdir(parents=True, exist_ok=True)
    for n, k in enumerate(ks):
        where[int(p["frame"][k])] = d / "frames" / f"{n:03d}.jpg"
    np.savez(d / "cams.npz", K=K, dist=p["dist"], R=p["R"][ks], t=p["t"][ks], R_noisy=p["R"][ks], t_noisy=p["t"][ks],
             frame=p["frame"][ks])
    (d / "meta.json").write_text(json.dumps(dict(shape="real mug", look="real", capture="real", frames=len(ks), width=W,
                                                 height=H, source_frames=[int(f) for f in p["frame"][ks]], truth=False)))
    gap = np.degrees(np.arccos(np.clip(np.sort(look[ks] @ look[ks].T, axis=1)[:, -2], -1, 1)))
    print(f"{name}: {len(ks)} frames, nearest other view {np.median(gap):.1f} deg at the median, {gap.max():.1f} worst; "
          f"sharpness median {np.median(info['sharp'][ks]):.0f}")

cap, i = cv2.VideoCapture(str(UP / "object.webm")), 0
while True:
    ok, im = cap.read()
    if not ok:
        break
    if i in where:
        if im.shape[1] != W:
            im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(where[i]), im, [cv2.IMWRITE_JPEG_QUALITY, 95])
    i += 1


class Outlines:
    """The pipeline's outlines of one half, in the shape bench/baseline.py wants a case."""

    def __init__(self, idx):
        ks = mask_k[idx]
        self.n, self.width, self.height = len(idx), 720, 720
        self.K = p["K"].copy()
        self.K[:2] *= 0.5  # fit.load's own scaling of K for the 720 px masks
        self.dist, self.R, self.t = p["dist"], p["R"][ks], p["t"][ks]
        self.masks = m["masks"][idx] > 0

    def cam(self, i, noisy=False):
        return self.R[i], self.t[i]


if SUFFIX:
    sys.exit()  # the hulls do not depend on the frame size: link or copy them from the 810 case
for h, name in enumerate("AB"):
    o = Outlines(np.arange(h, len(mask_k), 2))
    d = CASES / f"mug_{name}"
    np.savez_compressed(d / "outlines.npz", masks=o.masks, K=o.K, dist=o.dist, R=o.R, t=o.t)
    lo, hi = baseline.rough_box(o, baseline.views(o, True, o.masks))
    axes = [np.arange(lo[0], hi[0], 1.0), np.arange(lo[1], hi[1], 1.0), np.arange(lo[2], 2.0, 1.0)]
    for file, q in (("hull_noisy", 0.08), ("hull_noisy_strict", 0.0)):
        field = baseline.outline_field(o, axes, True, q, o.masks)
        verts, tris = baseline.mesh_of(field, axes)
        np.savez_compressed(d / f"{file}.npz", verts=verts.astype(np.float32), tris=tris.astype(np.int32), field=field,
                            x=axes[0], y=axes[1], z=axes[2], quantile=q, noisy=True)
        print(f"{name} {file}: {o.n} outlines, size {np.ptp(verts, axis=0).round(1)} mm, volume {(field > 0).sum() / 1000:.0f} cm3")
