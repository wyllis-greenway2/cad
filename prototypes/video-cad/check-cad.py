"""Check A of docs/video_to_cad_plan.md: app/scancad/cad.py against the rig's parts, whose true shape is known.

usage: check-cad.py OUT [NAME...]      (OUT as `rig.py all OUT` made it; all twelve parts when none is named)

Runs the program on each OUT/NAME/work, scores the plans it writes against OUT/NAME/truth.stl (score.py's measure) and
says what does not pass. It is a test: run only when a testing session asks for it. To be run on 2 cores
(`taskset -c 0,1`), which the time limit is written for.
"""
import json
import os
import shutil
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lib  # noqa: E402

CAD = os.path.join(HERE, "..", "..", "app", "scancad", "cad.py")
PARTS = "block shaft bracket bottle nut mug knob bowl plate tee pebble figure".split()
# family, and the most the model may stand from the truth (mean mm); these lead with a plan that fits
MUST = {"block": ("prism", 0.50), "bracket": ("prism", 0.80), "tee": ("prism", 0.80), "shaft": ("revolve", 0.55),
        "bottle": ("revolve", 0.60), "knob": ("revolve", 0.80), "nut": ("prism", 0.90)}
PLATE = 0.70  # mm: the plate has a pulled plan this near (its `fits` may be false)
SECONDS = 180
SCALE = (0.993, 0.996)


def run(out, name):
    d = os.path.join(os.path.abspath(out), name)
    work = os.path.join(d, "work")
    # the rig logs the scan beside the work folder; the app's server logs it inside, which is where cad.py reads it
    if not os.path.exists(os.path.join(work, "log.txt")):
        shutil.copy(os.path.join(d, "scan.log"), os.path.join(work, "log.txt"))
    done = subprocess.run([sys.executable, "-u", CAD, work], capture_output=True, text=True)
    path = os.path.join(work, "cad.json")
    if done.returncode or not os.path.exists(path):
        return None, [f"{name}: no cad.json (code {done.returncode}) {done.stderr.strip()[-300:]}"]
    return json.load(open(path)), ([f"{name}: a family failed"] if ": failed (" in done.stdout else [])


def errors(out, name, answer):
    """Mean distance, model to truth, of each plan."""
    d = os.path.join(os.path.abspath(out), name)
    info = lib.load_part(d)
    # cad.py writes the recipe about the model's middle in real millimetres (cad.py `scanned_middle`)
    ratio = 297 / 210  # the rig renders A4
    page = np.array([105.0, 105.0 * ratio])
    info["scan_middle"] = (page + answer["scale"] * (np.array(info["scan_middle"]) - page)).tolist()
    got = []
    for plan in answer["plans"]:
        verts, tris = lib.recipe_mesh(plan["recipe"], info["scan_middle"])
        stl = os.path.join(d, f"cad_{plan['family']}.stl")
        faces = lib.write_stl_model(stl, verts, tris, info["scan_middle"])
        got.append(lib.score_faces(faces, info)["model_to_truth"]["mean"])
    return got


def main(out, names):
    wrong = []
    for name in names or PARTS:
        answer, faults = run(out, name)
        wrong += faults
        if answer is None:
            continue
        err = errors(out, name, answer)
        rows = [(p["family"], p["fits"], e) for p, e in zip(answer["plans"], err)]
        print(f"{name:8s} {answer['seconds']:6.1f} s  scale {answer['scale']:.4f}  {answer['why']}  "
              + "  ".join(f"{f} {'fits' if ok else 'far'} {e:.2f}" for f, ok, e in rows), flush=True)
        if answer["seconds"] > SECONDS:
            wrong.append(f"{name}: {answer['seconds']} s, over {SECONDS}")
        if not SCALE[0] <= answer["scale"] <= SCALE[1]:
            wrong.append(f"{name}: scale {answer['scale']}")
        if name in MUST:
            family, most = MUST[name]
            first = next((r for r in rows if r[1]), None)
            if first is None or first[0] != family or first[2] > most:
                wrong.append(f"{name}: the first plan that fits is {first}, wanted {family} at most {most}")
        if name == "plate" and not any(f == "prism" and e <= PLATE for f, _, e in rows):
            wrong.append(f"plate: no pulled plan within {PLATE}")
    print("\n".join(wrong) if wrong else "pass")
    return 1 if wrong else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2:]))
