"""First look: one case, page visible, lens known. usage: first.py CASE"""
import sys, time
sys.path.insert(0, "/home/user/cad/prototypes/scan-depth/bench")
import numpy as np
from case import load_case, DATA
import sfm, align

c = load_case(sys.argv[1])
names = [f"{i:03d}.jpg" for i in range(c.n)]
t0 = time.time()
r = sfm.reconstruct(c.dir / "frames", DATA / "pagefree" / "first" / c.name, names, c.K, c.dist)
ok = r["ok"]
print("seconds", round(time.time() - t0), "placed", ok.sum(), "of", c.n, "models", r["models"], "points", len(r["points"]), "reproj px", round(r["reproj"], 3))
R, t, s = align.similarity(r["R"][ok], r["t"][ok], c.R[ok], c.t[ok])
pos, turn = align.errors(R, t, c.R[ok], c.t[ok])
print("scale", s, "pos mm median/95/max", np.median(pos).round(2), np.percentile(pos, 95).round(2), pos.max().round(2),
      "turn deg", np.median(turn).round(3), turn.max().round(3))
