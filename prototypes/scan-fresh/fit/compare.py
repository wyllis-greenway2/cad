"""Which later change spoils real scans: one captured scan is made with the processing of 2026-12-30 (classic/), then
again with one later change at a time, and the models are put side by side.

usage: compare.py [CAPTURE_FOLDER]      (none: the newest scan in ../capture/captures)
Run again after being cut off, it keeps the variants already made (delete CAPTURE_FOLDER/compare to start over).
Writes CAPTURE_FOLDER/compare/compare.png and report.txt; the scan itself is not touched.
"""
import glob
import os
import shutil
import subprocess
import sys

import cv2
import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import export  # noqa: E402

captures = os.path.join(here, "..", "capture", "captures")
folder = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else None
if not folder:
    have = sorted(d for d in glob.glob(os.path.join(captures, "*")) if glob.glob(os.path.join(d, "object.*")))
    if not have:
        sys.exit("no captured scan found in " + captures)
    folder = os.path.abspath(have[-1])
bare, video = (glob.glob(os.path.join(folder, name + ".*"))[0] for name in ("bare", "object"))
depth = os.path.join(here, "..", "..", "..", "app", "src", "scan3d", "model", "depth-anything-v2-small.onnx")
out = os.path.join(folder, "compare")

STAGES = ["pages", "lens", "follow", "where", "depth", "rough", "edges", "model"]
STRICT = {"QUANTILE": "0.03", "REACH": "0", "ALLOWED": "0.001"}
# name, the stages done the later way, and what the final carving is told
VARIANTS = [
    ("1 Dec 30 (the base)", [], {}),
    ("2 stricter final carving", [], STRICT),
    ("3 later carving code", ["rough", "model"], {}),
    ("4 later outline fitting", ["edges"], {}),
    ("5 later depth cutout", ["depth"], {}),
    ("6 later object finding", ["where"], {}),
    ("7 later page reading", ["pages", "lens", "follow"], {}),
    ("8 all of the later ones", STAGES, STRICT),
    ("9 page reading, old lens", ["pages", "lens", "follow"], {}),
    ("10 Dec 30, measured lens", [], {}),
]


def commands(stage, work):
    w = lambda *p: os.path.join(work, *p)
    return {
        "pages": ("pages_fast.py", [work, bare, video], {}),
        "lens": ("calibrate.py", [work, "1"], {}),
        "follow": ("track.py", [work, "1"], {}),
        "where": ("locate.py", [work, w("v1.mp4"), w("frames.npz"), w("where")], {}),
        "depth": ("depthcut.py", [depth, work, w("where", "mesh_world.npz"), "60", w("depth")], {}),
        "rough": ("carve.py", [w("poses_tracked.npz"), w("depth", "masks.npz"), w("rough")], {}),
        "edges": ("hybrid.py", [work, w("v1.mp4"), w("frames.npz"), w("edges")], {"ROUGH": w("rough", "mesh_world.npz")}),
        "model": ("carve.py", [w("poses_tracked.npz"), w("edges", "masks.npz"), w("model")], {}),
    }[stage]


def make(number, later, final):
    """The work folder of one variant; the steps before its first change are the base's."""
    work = os.path.join(out, str(number))
    # (a variant already made is kept, so that a run cut off is carried on: its model is newer than its last log line)
    made, said = os.path.join(work, "model", "mesh.stl"), os.path.join(work, "log.txt")
    if os.path.exists(made) and os.path.exists(said) and os.path.getmtime(made) >= os.path.getmtime(said):
        print("    already made", flush=True)
        return made
    shutil.rmtree(work, ignore_errors=True)
    changed = [STAGES.index(s) for s in later] + ([STAGES.index("model")] if final else [])
    first = 0 if number in (1, 10) else min(changed)
    if first:
        shutil.copytree(os.path.join(out, "1"), work)
    for part in ("", "where", "depth", "rough", "edges", "model"):
        os.makedirs(os.path.join(work, part), exist_ok=True)
    with open(os.path.join(work, "log.txt"), "w") as log:
        for stage in STAGES[first:]:
            script, args, env = commands(stage, work)
            new = stage in later or (stage == "model" and "ALLOWED" in final)  # (only the later carving reads it)
            path = os.path.join(here, script) if new else os.path.join(here, "classic", script)
            env = {**os.environ, **env, "PYTHONPATH": here, **(final if stage == "model" else {})}
            if stage == "where":
                p = np.load(os.path.join(work, "poses_tracked.npz"))
                seen = np.nonzero(p["video"] > 0)[0]
                np.savez(os.path.join(work, "frames.npz"),
                         index=seen[np.linspace(0, len(seen) - 1, min(len(seen), 180)).astype(int)])
            print("   ", stage, "(later)" if new else "", flush=True)
            if number == 9 and stage == "pages":
                env["FOCAL"] = "700"  # (the lens taken as it was on Dec 30, not estimated from the sheet)
            if number == 10 and stage == "pages":
                env["SCAN_LENS"] = "measured"
            log.write(f"--- {stage}{' (later)' if new else ''}\n")
            log.flush()
            subprocess.run([sys.executable, "-u", path, *args], env=env, stdout=log, stderr=subprocess.STDOUT, check=True)
    return os.path.join(work, "model", "mesh.stl")


def read(path):
    rec = np.fromfile(path, dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")], offset=84)
    return rec["v"].astype(float)


def roughness(faces):
    """The mean angle, in degrees, between triangles that share an edge: lumps and pits raise it."""
    _, ids = np.unique(np.round(faces.reshape(-1, 3), 3), axis=0, return_inverse=True)
    ids = ids.reshape(-1, 3)
    normals = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)
    edges = np.sort(np.concatenate([ids[:, [0, 1]], ids[:, [1, 2]], ids[:, [2, 0]]]), axis=1)
    which = np.tile(np.arange(len(ids)), 3)
    order = np.lexsort((edges[:, 1], edges[:, 0]))
    edges, which = edges[order], which[order]
    pair = np.nonzero(np.all(edges[1:] == edges[:-1], axis=1))[0]
    cos = np.clip((normals[which[pair]] * normals[which[pair + 1]]).sum(1), -1, 1)
    return float(np.degrees(np.arccos(cos)).mean())


def apart(a, b):
    """How far points of one model are from the other's points, mm: typical and nearly worst."""
    points = lambda f: np.concatenate([f.reshape(-1, 3), f.mean(1)])
    pa, pb = points(a), points(b)
    pa, pb = pa[:: max(1, len(pa) // 3000)], pb[:: max(1, len(pb) // 30000)]
    near = np.concatenate([np.sqrt(((pa[i : i + 200, None] - pb[None]) ** 2).sum(2).min(1)) for i in range(0, len(pa), 200)])
    return float(np.median(near)), float(np.percentile(near, 98))


os.makedirs(out, exist_ok=True)
base, rows, report = None, [], [f"scan {os.path.basename(folder)}"]
for number, (name, later, final) in enumerate(VARIANTS, 1):
    print(name, flush=True)
    try:
        faces = read(make(number, later, final))
        if base is None:
            base = faces
        typical, worst = apart(faces, base)
        size = np.ptp(faces.reshape(-1, 3), axis=0)
        says = f"roughness {roughness(faces):.1f}  size {size[0]:.0f} x {size[1]:.0f} x {size[2]:.0f}  from base {typical:.1f} / {worst:.1f} mm"
        picture = np.hstack([export.render(faces, yaw, pitch) for yaw, pitch in ((0.3, 0.45), (1.9, 0.45), (3.5, 0.45), (0.3, 1.3))])
    except Exception as e:
        says, picture = f"could not be made ({type(e).__name__}); see compare/{number}/log.txt", None
    report.append(f"{name:28s}{says}")
    print(report[-1], flush=True)
    rows.append((name, says, picture))
    if number == 1 and picture is None:
        break

wide = max([p.shape[1] for _, _, p in rows if p is not None] or [1200])
sheet = []
for name, says, picture in rows:
    title = np.full((40, wide, 3), 255, np.uint8)
    cv2.putText(title, f"{name}:  {says}", (10, 27), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 0), 1, cv2.LINE_AA)
    sheet.append(title)
    if picture is not None:
        sheet.append(picture if picture.ndim == 3 else cv2.cvtColor(picture, cv2.COLOR_GRAY2BGR))
cv2.imwrite(os.path.join(out, "compare.png"), np.vstack(sheet))
open(os.path.join(out, "report.txt"), "w").write("\n".join(report) + "\n")
print("\nwritten:", os.path.join(out, "compare.png"))
