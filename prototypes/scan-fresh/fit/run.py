"""From the two videos to a model, in one command. No cut-out network.

usage: run.py EMPTY_PAGE_VIDEO OBJECT_VIDEO DEPTH_MODEL.onnx WORKDIR      (WORKDIR/model.stl is the result)
START=depthcut.py (a step's script) carries on from that step, using what an earlier run left in WORKDIR.
Where a late step finds nothing, the best shape that can still be had is handed over and WORKDIR/fallback is written.
WORKDIR/notes.json (notes.py) says what to tell the person, also when the scan fails.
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


mark = None  # "..." once a step has been counted and the scan begins over: the app counts only "---"


def step(name, script, *args, spare=False, limit=None, **env):
    """Runs one step. With `spare` a step that fails does not end the scan: what it said is returned instead."""
    global start
    if start and script != start:
        return None
    start = None
    t = time.time()
    print(f"{mark or ('...' if limit else '---')} {name}", flush=True)  # (the app counts the lines that begin with ---)
    try:
        done = subprocess.run([sys.executable, "-u", os.path.join(here, script), *args], env={**os.environ, **env},
                              stderr=subprocess.PIPE if spare else None, timeout=limit)
        code, said = done.returncode, (done.stderr or b"").decode(errors="replace")
    except subprocess.TimeoutExpired:
        code, said = 1, f"The step '{name}' took too long"
    if said:
        print(said, flush=True)
    why = None
    if code < 0:  # (killed by the system: it had no chance to say anything)
        because = "probably for lack of memory: film a shorter video" if code == -9 else f"signal {-code}"
        why = f"The step '{name}' was stopped by the system, {because}"
    if code:
        if spare:
            return why or (said.strip().splitlines() or [f"The step '{name}' failed"])[-1]
        # (the step has said why; nothing more is added, so that its sentence is what the app shows)
        sys.exit(why or code)
    took.append((name, time.time() - t))
    return None


def rougher():
    open(w("fallback"), "w").close()


def spare_model(sorry):
    """The final model could not be made: the best shape that can still be had, and only then the failure."""
    rougher()
    if os.path.exists(w("edges", "masks.npz")):  # more views may disagree, and the rim is not trimmed as hard
        if not step("a more lenient model", "carve.py", w("poses_tracked.npz"), w("edges", "masks.npz"), w("model"),
                    spare=True, limit=600, QUANTILE="0.15"):
            return
    for part in ("where", "rough"):
        if os.path.exists(w(part, "mesh_world.npz")):
            if not step(f"the {part} model instead", "fallback.py", w(part, "mesh_world.npz"), w("model"), spare=True, limit=600):
                return
    sys.exit(sorry)


def classic():
    """The model made as it was while scans of real parts came out well (classic/, the processing of 2026-12-30). The
    later changes were tuned on rendered videos and made real scans much worse, so they are only the second choice.
    False where it cannot finish."""
    global start, mark
    counted, start = start, None  # (its own page finding, not the one done while filming)
    mark = "..." if counted else None  # (that one the app has already counted)
    # (carving and object finding are the later ones: on a real scan they gave the same model, and they mend tall parts,
    # upright pictures and films made only from low down)
    c = lambda script: script if script in ("carve.py", "locate.py", "depthedges.py") else os.path.join("classic", script)
    env = {"PYTHONPATH": here}  # (fit, export and poses are shared)

    def run(name, script, *args, **more):
        return not step(name, c(script), *args, spare=True, **env, **more)

    if not run("page positions", "pages_fast.py", work, bare, video):
        return False
    mark = None
    if not (run("lens", "calibrate.py", work, "1")
            and run("follow the page", "track.py", work, "1")):
        return False
    p = np.load(w("poses_tracked.npz"))
    seen = np.nonzero(p["video"] > 0)[0]
    if not len(seen):
        return False
    np.savez(w("frames.npz"), index=seen[np.linspace(0, len(seen) - 1, min(len(seen), 180)).astype(int)])
    done = (run("find the object", "locate.py", work, w("v1.mp4"), w("frames.npz"), w("where"))
            and run("depth on 60 frames", "depthcut.py", depth, work, w("where", "mesh_world.npz"), "60", w("depth"))
            and run("rough model", "carve.py", w("poses_tracked.npz"), w("depth", "masks.npz"), w("rough"))
            and run("fit edges in 180 frames", "hybrid.py", work, w("v1.mp4"), w("frames.npz"), w("edges"),
                    ROUGH=w("rough", "mesh_world.npz")))
    if done:
        # (tops and sides from where depth falls off; without it the model is made from the colour outlines alone)
        carve = lambda folder: run("final model", "carve.py", w("poses_tracked.npz"), w(folder, "masks.npz"), w("model"))
        closer = run("outlines from depth", "depthedges.py", depth, work)
        done = (closer and carve("closer")) or carve("edges")
    made = w("model", "mesh.stl")
    if not done or not os.path.exists(made) or os.path.getsize(made) < 1000:
        return False
    shutil.copy(made, w("model.stl"))
    return True


def scan():
    step("page positions", "pages_fast.py", work, bare, video)
    step("lens", "calibrate.py", work, "1")
    step("follow the page", "track.py", work, "1")
    p = np.load(w("poses_tracked.npz"))
    seen = np.nonzero(p["video"] > 0)[0]
    np.savez(w("frames.npz"), index=seen[np.linspace(0, len(seen) - 1, min(len(seen), 180)).astype(int)])
    step("find the object", "locate.py", work, w("v1.mp4"), w("frames.npz"), w("where"))
    step("depth on 60 frames", "depthcut.py", depth, work, w("where", "mesh_world.npz"), "60", w("depth"))
    if step("rough model", "carve.py", w("poses_tracked.npz"), w("depth", "masks.npz"), w("rough"), spare=True):
        rougher()  # (the first, coarse shape stands in for it)
        shutil.copy(w("where", "mesh_world.npz"), w("rough", "mesh_world.npz"))
    # (the earlier outline fitting and carving strictness: the later ones made a real scan worse)
    sorry = step("fit edges in 180 frames", os.path.join("classic", "hybrid.py"), work, w("v1.mp4"), w("frames.npz"), w("edges"),
                 spare=True, ROUGH=w("rough", "mesh_world.npz"), PYTHONPATH=here)
    sorry = sorry or step("final model", "carve.py", w("poses_tracked.npz"), w("edges", "masks.npz"), w("model"), spare=True)
    if sorry:
        spare_model(sorry)
    shutil.copy(w("model", "mesh.stl"), w("model.stl"))


def notes():
    """What to tell the person; never stops or fails a scan. The app offers the model only when this has ended, so the
    time is limited."""
    try:
        # (all it says goes the ordinary way out: the app reads the other one for why a scan failed)
        subprocess.run([sys.executable, "-u", os.path.join(here, "notes.py"), "full", bare, video, work],
                       stderr=subprocess.STDOUT, timeout=30)
    except Exception as e:
        print("no notes:", e, flush=True)


for part in ("", "where", "depth", "rough", "edges", "model"):
    os.makedirs(os.path.join(work, part), exist_ok=True)
w = lambda *p: os.path.join(work, *p)
# what an earlier run of this scan left, and would now mislead
for old in ("fallback", "notes.json", "model.stl", os.path.join("model", "mesh.stl")):
    if os.path.exists(w(old)):
        os.remove(w(old))
try:
    wanted = start
    if not classic():
        print("... the classic processing could not finish: trying the later one", flush=True)
        mark, start = "...", wanted
        scan()
finally:
    sys.stdout.flush()
    notes()
print("\n".join(f"{name:28s}{s:6.0f} s" for name, s in took))
print(f"{'all':28s}{sum(s for _, s in took):6.0f} s")
