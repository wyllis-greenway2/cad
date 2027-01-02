"""The app's scan (run.py's "classic" steps) on a dense bench case, with the sheet given as A4.   usage: pipe.py SHAPE__LOOK

The steps and their arguments are run.py's classic(). The one change: classic/pages_fast.sheet_shape is answered with
A4, because on the bench's lens it reads the sheet 4% short (as methods/real found for the other page finder).
Renders the case first if it is missing, and writes cams_real.npz and masks_real.npz with methods/real/adapt.py.
"""
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROTO = HERE.parents[2]
FIT = PROTO / "scan-fresh" / "fit"
REAL = HERE.parent / "real"
sys.path.insert(0, str(HERE.parents[1] / "bench"))
from case import CASES, DATA  # noqa: E402

A4 = ("import sys; sys.path[:0] = [sys.argv[1] + '/classic', sys.argv[1]]; import pages_fast; "
      "pages_fast.sheet_shape = lambda path: 297 / 210; pages_fast.main(sys.argv[2], sys.argv[3:])")
depth = str(PROTO.parent / "app/src/scan3d/model/depth-anything-v2-small.onnx")

shape, look = sys.argv[1].split("__")
name = f"{shape}__{look}__phone__v144"
case, work = CASES / name, DATA / "real" / "work" / name
env = {**os.environ, "OMP_NUM_THREADS": "2", "PYTHONPATH": str(FIT)}


def run(*args, cwd=None):
    print("---", Path(args[0]).name, flush=True)
    subprocess.run([sys.executable, "-u", *map(str, args)], check=True, env=env, cwd=cwd)


if not (case / "meta.json").exists():
    run(REAL / "make_dense.py", shape, look)
for part in ("where", "depth", "rough", "edges", "model"):
    (work / part).mkdir(parents=True, exist_ok=True)
w = lambda *p: work.joinpath(*p)
print("--- page positions", flush=True)
subprocess.run([sys.executable, "-u", "-c", A4, str(FIT), str(work), str(case / "empty.mp4"), str(case / "object.mp4")], check=True, env=env)
c = FIT / "classic"
run(c / "calibrate.py", work, "1")
run(c / "track.py", work, "1")
subprocess.run([sys.executable, "-c", "import sys, numpy as np; W = sys.argv[1]; p = np.load(W + '/poses_tracked.npz'); "
                "s = np.nonzero(p['video'] > 0)[0]; np.savez(W + '/frames.npz', index=s[np.linspace(0, len(s) - 1, min(len(s), 180)).astype(int)])",
                str(work)], check=True)
run(FIT / "locate.py", work, w("v1.mp4"), w("frames.npz"), w("where"))
run(c / "depthcut.py", depth, work, w("where", "mesh_world.npz"), "60", w("depth"))
run(FIT / "carve.py", w("poses_tracked.npz"), w("depth", "masks.npz"), w("rough"))
env["ROUGH"] = str(w("rough", "mesh_world.npz"))
run(c / "hybrid.py", work, w("v1.mp4"), w("frames.npz"), w("edges"))
run(FIT / "carve.py", w("poses_tracked.npz"), w("edges", "masks.npz"), w("model"))
run(REAL / "adapt.py", name)
