# How far the scan's camera positions are from the true ones, for a case already run: python poses_check.py <work> <tag> ids…
import sys

import cv2
import numpy as np

W, TAG, ids = sys.argv[1], sys.argv[2], sys.argv[3:]
for i in ids:
    D = f"{W}/case/{i}"
    try:
        p = np.load(f"{D}/work_{TAG}/poses_tracked.npz")
        c = np.load(f"{D}/cameras.npz")
    except Exception:
        print(i, "no positions")
        continue
    sel = p["video"] == 1
    got = np.array([-cv2.Rodrigues(r)[0].T @ t * 1000 for r, t in zip(p["rvec"][sel], p["tvec"][sel])])
    true = np.array([-m[:, :3].T @ m[:, 3] for m in c["object"]])[p["frame"][sel]]
    # the scan may name the page's corners from another end: the best turn, then the best shift and size (what remains is noise)
    best = None
    for q in np.arange(4) * np.pi / 2:
        turn = np.array([[np.cos(q), np.sin(q), 0], [-np.sin(q), np.cos(q), 0], [0, 0, 1]])
        g = (got - [105, 148.5, 0]) @ turn + [105, 148.5, 0]
        off = np.median(np.linalg.norm(g - true, axis=1))
        if best is None or off < best[0]:
            best = (off, g)
    off, g = best
    gm, tm = g.mean(0), true.mean(0)
    u, sv, vt = np.linalg.svd((g - gm).T @ (true - tm))
    R = u @ vt
    scale = sv.sum() / ((g - gm) ** 2).sum()
    rest = np.linalg.norm(scale * (g - gm) @ R + tm - true, axis=1)
    print(f"case {i}: {sel.sum()} of {len(c['object'])} frames, {off:.1f} mm off; shift {np.round(gm - tm, 1)}, size x{1 / scale:.3f}, "
          f"turned {np.degrees(np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))):.1f} deg, left over {np.median(rest):.1f} mm; "
          f"focal {p['K'][sel][0][0, 0]:.0f} ({float(c['focal']):.0f}), bend {np.round(p['dist'][:2], 2)} ({np.round(c['dist'][:2], 2)})")
