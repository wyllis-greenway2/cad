# Scores the kept models again (after a change to the grader): python regrade.py <work> <tag>
import json
import sys
from pathlib import Path

import numpy as np

import grade

W, tag = sys.argv[1], sys.argv[2]
for f in sorted(Path(f"{W}/results/{tag}").glob("*.json"), key=lambda p: int(p.stem)):
    r = json.load(open(f))
    D = f"{W}/case/{r['id']}"
    z = np.load(f"{D}/truth.npz")
    for key, name in (("raw", f"model_{tag}.stl"), ("clean", f"clean_{tag}.stl")):
        if Path(f"{D}/{name}").exists():
            r[key] = grade.score(f"{D}/{name}", z["v"], z["t"])
    json.dump(r, open(f, "w"))
    print(r["id"], r.get("name"), {k: (r[k].get("grade"), r[k].get("f"), r[k].get("size_mm")) for k in ("raw", "clean") if k in r})
