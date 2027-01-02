"""The finished model: depth shaping (methods/mono, unchanged) on the carve of two kinds of outline.
usage: full.py CASE...   (after edges.py)

P: the scanner's outlines. D: depth finds the part, the picture's edge sharpens it. Found cameras and lens.
Writes DATA/cases/CASE__P and CASE__D as methods/real/variants.py does, and runs mono on them.
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "bench"))
from case import CASES, load_case  # noqa: E402
from score import score  # noqa: E402

for name in sys.argv[1:]:
    c = load_case(name)
    cr = np.load(c.dir / "cams_real.npz")
    for code, key in (("P", "pipeline"), ("D", "depth_then_picture_edge")):
        out = CASES / f"{name}__{code}"
        (out / "frames").mkdir(parents=True, exist_ok=True)
        for i in range(c.n):
            if not (out / "frames" / f"{i:03d}.jpg").exists():
                os.symlink(c.dir / "frames" / f"{i:03d}.jpg", out / "frames" / f"{i:03d}.jpg")
        for f in ("truth.npz", "scoregrid.npz", "masks_true.npz", "depth_true.npz"):
            if not (out / f).exists():
                os.symlink(c.dir / f, out / f)
        np.savez(out / "cams.npz", K=cr["K"], dist=cr["dist"], R=c.R, t=c.t, R_noisy=cr["R"], t_noisy=cr["t"])
        (out / "meta.json").write_text(json.dumps(dict(c.meta, variant=code)))
        base = {}
        for tag, file in (("8", "hull_noisy"), ("strict", "hull_noisy_strict")):
            shutil.copy(c.dir / f"edges_{key}_{tag}.npz", out / f"{file}.npz")
            z = np.load(out / f"{file}.npz")
            base[file] = score(load_case(out.name), z["verts"], z["tris"])
        (out / "baseline.json").write_text(json.dumps(base))
        mono = HERE.parent / "mono"
        subprocess.run([sys.executable, "run_depth.py", out.name], cwd=mono, check=True)
        subprocess.run([sys.executable, "run_all.py", "noisy=1", "steady=drop", out.name], cwd=mono, check=True)
