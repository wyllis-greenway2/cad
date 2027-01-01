"""Where stereo finds matches on the real mug: the glazed inside against the patterned and the plain outside.

usage: share.py [hull=hull_noisy] [tag=]        (after run_stereo.py on mug_A and mug_B)
A pixel's part is read off where its line of sight enters the outline model: the cap over the opening (the view is
into the mug), the outside wall's lower half (embossed), its upper half (plain glaze), the handle.
Per part: pixels a frame, texture (median spread of grey in the 7 px window, grey levels of 255), share matched
at full size with score over 0.7 (the number behind round 1's 0.33 gate), share with any match over 0.5 at any
size, and share whose depth the neighbours confirmed (what the fusion uses).
Also prints the window spread on three bench cases, for comparison (needs the bench data).
"""
import sys

import mugc
import numpy as np

sys.path.insert(0, str(mugc.METHODS / "stereo"))
from common import Scan, cv2  # noqa: E402
from measure import frame_of  # noqa: E402

opts = dict(a.split("=") for a in sys.argv[1:])
hull, tag = opts.get("hull", "hull_noisy"), opts.get("tag", "")
PARTS = ["into the opening", "outside, lower (embossed)", "outside, upper (plain)", "handle"]


def spread(g):
    box = lambda a: cv2.boxFilter(a, -1, (7, 7))
    return np.sqrt(np.maximum(box(g * g) - box(g) ** 2, 0))


tot = np.zeros((len(PARTS), 5))
for half in "AB":
    scan = Scan(str(mugc.CASES / f"mug_{half}{mugc.SUFFIX}"), "noisy", hull)
    centre, top, handle, radius = frame_of(scan.hull["field"], scan.hull["axes"])
    z = np.load(mugc.R2 / "stereo" / f"mug_{half}{mugc.SUFFIX}" / f"depth_noisy_{hull}{tag}_p_m.npz")
    kept = np.load(mugc.R2 / "results" / f"mug_{half}{mugc.SUFFIX}" / f"stereo{tag}_kept.npz")["depth"]
    Kinv = np.linalg.inv(scan.K)
    for i in range(scan.n):
        near = scan.hull_range(i)[0]
        ys, xs = np.nonzero(np.isfinite(near))
        P = ((np.c_[xs, ys, np.ones(len(xs))] @ Kinv.T) * near[ys, xs][:, None] - scan.t[i]) @ scan.R[i]
        r, h = np.hypot(P[:, 0] - centre[0], P[:, 1] - centre[1]), -P[:, 2]
        off = np.abs(np.angle(np.exp(1j * (np.arctan2(P[:, 1] - centre[1], P[:, 0] - centre[0]) - handle))))
        wall = (r > radius - 6) & (r < radius + 3) & (off > np.radians(40))
        part = np.full(len(xs), -1)
        part[(r < radius - 6) & (h > 0.75 * top)] = 0
        part[wall & (h > 8) & (h < 0.45 * top)] = 1
        part[wall & (h > 0.55 * top) & (h < 0.85 * top)] = 2
        part[(r > radius + 3) & (off < np.radians(30))] = 3
        s = spread(scan.gray[i])[ys, xs]
        full = (z["extra"][i][2][ys, xs] == 1) & (z["score"][i][ys, xs] > 0.7)
        some = z["score"][i][ys, xs] > 0.5
        conf = np.isfinite(kept[i][ys, xs])
        for k in range(len(PARTS)):
            m = part == k
            tot[k] += [m.sum(), s[m].sum(), full[m].sum(), some[m].sum(), conf[m].sum()]
n = 144
print("| part of the mug | pixels a frame | grey spread in a 7 px window | matched at full size, score > 0.7 | any match > 0.5 | confirmed by neighbours |")
print("|---|---|---|---|---|---|")
for k, name in enumerate(PARTS):
    a = tot[k]
    print(f"| {name} | {a[0] / n:.0f} | {a[1] / a[0]:.1f} | {a[2] / a[0]:.3f} | {a[3] / a[0]:.3f} | {a[4] / a[0]:.3f} |")

bench = "/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/cases/"
for name in ("cup__textured__clean", "cup__textured__phone", "cup__plain__phone"):
    try:
        s = Scan(bench + name, "noisy")
    except Exception as e:
        print(name, "not there:", e)
        continue
    vals = []
    for i in range(0, s.n, 8):
        on = np.isfinite(s.hull_range(i)[0])
        g = cv2.cvtColor(cv2.undistort(s.case.frame(i), s.case.K, s.case.dist), cv2.COLOR_BGR2GRAY).astype(np.float32)
        vals.append(np.mean(spread(g)[on]))
    print(f"bench {name}: grey spread in a 7 px window on the object {np.mean(vals):.1f}")
