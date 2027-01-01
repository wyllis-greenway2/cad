# One case: film it (kept, so that a change to the scan can be tried again on the same film), make the model, clean it,
# score both. python one.py <work> <id> <tag> [scan code folder] [app folder]
import json
import os
import shutil
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "../scan-fresh/fit"))
W, ID, TAG = os.path.abspath(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
FIT = os.path.abspath(sys.argv[4] if len(sys.argv) > 4 else os.path.join(HERE, "../scan-fresh/fit"))
APP = os.path.abspath(sys.argv[5] if len(sys.argv) > 5 else os.path.join(HERE, "../../app"))
case = json.load(open(W + "/cases.json"))[ID]
D = f"{W}/case/{ID}"
os.makedirs(D, exist_ok=True)


def build():
    import parts
    kind, *rest = case["what"]
    how = {k: v for k, v in case["how"].items() if k != "factor"}
    if kind == "real":
        return parts.real(W + "/gso", rest[0]), how
    if kind == "made":
        return parts.made(rest[0], rest[1], rest[2]), how
    hard, which = rest
    if hard in ("hair", "fuzz"):
        return parts.hairy(which, fuzz=hard == "fuzz"), how
    if hard == "soft":
        return parts.soft_body(3, which), {**how, "soft": 1.0}
    if hard == "wire":
        return parts.wire(which), how
    look = dict(mirror=dict(mirror=0.75, shine=0.9, gloss=120.0), glass=dict(clear=0.82, shine=0.9, gloss=90.0),
                black=dict(shine=0.25), white=dict(shine=0.1), plain=dict(shine=0.2))[hard]
    style = hard if hard in ("black", "white", "plain") else "plain"
    return parts.made(which, 300, style, **look), how


result = dict(id=ID, set=case["set"], group=case["group"], what=case["what"], factor=case["how"].get("factor"))
try:
    if not os.path.exists(f"{D}/truth.npz"):
        import film
        (frames, truth, about), how = build()
        t = time.time()
        film.film(D, frames, how)
        np.savez(f"{D}/truth.npz", v=truth[0], t=truth[1], about=json.dumps(about))
        result["film_s"] = round(time.time() - t)
    import grade
    z = np.load(f"{D}/truth.npz")
    result["name"] = json.loads(str(z["about"]))["name"]
    result["size"] = [round(x) for x in json.loads(str(z["about"]))["size"]]
    work = f"{D}/work_{TAG}"
    shutil.rmtree(work, ignore_errors=True)
    t = time.time()
    with open(f"{D}/run_{TAG}.log", "w") as log:
        done = subprocess.run([sys.executable, "-u", f"{FIT}/run.py", f"{D}/empty.mp4", f"{D}/object.mp4",
                               f"{APP}/src/scan3d/model/depth-anything-v2-small.onnx", work],
                              stdout=log, stderr=subprocess.STDOUT, timeout=900, env={**os.environ, "START": ""})
    result["scan_s"] = round(time.time() - t)
    model = f"{work}/model.stl"
    if done.returncode or not os.path.exists(model):
        tail = open(f"{D}/run_{TAG}.log").read().strip().split("\n")
        steps = [l[4:] for l in tail if l.startswith("--- ")]
        result.update(raw=dict(grade="failed"), failed_at=steps[-1] if steps else "start", why=tail[-1][:300])
    else:
        result["raw"] = grade.score(model, z["v"], z["t"])
        shutil.copy(model, f"{D}/model_{TAG}.stl")
        t = time.time()
        clean = f"{D}/clean_{TAG}.stl"
        done = subprocess.run(["node", f"{HERE}/clean.mjs", model, clean, APP], capture_output=True, text=True, timeout=300)
        result["clean_s"] = round(time.time() - t)
        result["clean"] = grade.score(clean, z["v"], z["t"]) if done.returncode == 0 else dict(grade="failed", why=done.stderr[-300:])
except Exception as e:
    import traceback
    result.update(raw=dict(grade="harness error"), why=f"{type(e).__name__}: {e}", trace=traceback.format_exc()[-800:])
os.makedirs(f"{W}/results/{TAG}", exist_ok=True)
json.dump(result, open(f"{W}/results/{TAG}/{ID}.json", "w"))
