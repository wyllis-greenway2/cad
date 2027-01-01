"""From the two videos to a model, in one command. No cut-out network.

usage: run.py EMPTY_PAGE_VIDEO OBJECT_VIDEO DEPTH_MODEL.onnx WORKDIR      (WORKDIR/model.stl is the result)
START=depthcut.py (a step's script) carries on from that step, using what an earlier run left in WORKDIR.
"""
import os
import shutil
import subprocess
import sys
import time

import numpy as np

bare, video, depth, work = (os.path.abspath(a) for a in sys.argv[1:5])
here = os.path.dirname(os.path.abspath(__file__))
took = []
start = os.environ.get("START")


def step(name, script, *args, **env):
    global start
    if start and script != start:
        return
    start = None
    t = time.time()
    print(f"--- {name}", flush=True)
    done = subprocess.run([sys.executable, "-u", os.path.join(here, script), *args], env={**os.environ, **env})
    if done.returncode < 0:  # (killed by the system: it had no chance to say anything)
        why = "probably for lack of memory: film a shorter video" if done.returncode == -9 else f"signal {-done.returncode}"
        sys.exit(f"The step '{name}' was stopped by the system, {why}")
    if done.returncode:  # (the step has said why; nothing more is added, so that its sentence is what the app shows)
        sys.exit(done.returncode)
    took.append((name, time.time() - t))


for part in ("", "where", "depth", "rough", "edges", "model"):
    os.makedirs(os.path.join(work, part), exist_ok=True)
w = lambda *p: os.path.join(work, *p)
step("page positions", "pages_fast.py", work, bare, video)
step("lens", "calibrate.py", work, "1")
step("follow the page", "track.py", work, "1")
p = np.load(w("poses_tracked.npz"))
seen = np.nonzero(p["video"] > 0)[0]
np.savez(w("frames.npz"), index=seen[np.linspace(0, len(seen) - 1, min(len(seen), 180)).astype(int)])
step("find the object", "locate.py", work, w("v1.mp4"), w("frames.npz"), w("where"))
step("depth on 60 frames", "depthcut.py", depth, work, w("where", "mesh_world.npz"), "60", w("depth"))
step("rough model", "carve.py", w("poses_tracked.npz"), w("depth", "masks.npz"), w("rough"))
step("fit edges in 180 frames", "hybrid.py", work, w("v1.mp4"), w("frames.npz"), w("edges"),
     ROUGH=w("rough", "mesh_world.npz"))
# (these outlines are close to exact, so fewer views may disagree, and none is excused for points behind the object:
# with the rough model's leniency a box came out 6 mm too wide on every side)
step("final model", "carve.py", w("poses_tracked.npz"), w("edges", "masks.npz"), w("model"), QUANTILE="0.03", REACH="0", ALLOWED="0.001")
shutil.copy(w("model", "mesh.stl"), w("model.stl"))
print("\n".join(f"{name:28s}{s:6.0f} s" for name, s in took))
print(f"{'all':28s}{sum(s for _, s in took):6.0f} s")
