"""Video test rig: render a known part as the two phone videos, run the real scan pipeline on them.

usage: rig.py make OUT NAME...    OUT/NAME/{empty.mp4, object.mp4, truth.stl, truth_world.npz, truth_poses.npz, ...}
       rig.py scan OUT NAME...    OUT/NAME/work/ (the pipeline's own folder, model.stl in it) and OUT/NAME/scan.log
       rig.py all OUT [NAME...]   make then scan, one part after another (all parts when none is named)
       rig.py list

The renderer and the pipeline are prototypes/scan-fresh/fit/{render,run}.py, used as they are (imported, never
edited). THREADS (default 2) is how many processor cores the pipeline may use; VOXEL (default 0.5) is the step
of the truth mesh in mm; FOCAL (default 933.3, in pixels of the 1920 high video) is the lens. README.md says what frame everything is in.
"""
import json
import os
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FIT = os.path.join(HERE, "..", "scan-fresh", "fit")
DEPTH = os.path.join(HERE, "..", "..", "app", "src", "scan3d", "model", "depth-anything-v2-small.onnx")
sys.path.insert(0, FIT)
sys.path.insert(0, HERE)

from shapes import PARTS  # noqa: E402


def write_stl(path, faces, title):
    rec = np.zeros(len(faces), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")])
    rec["v"] = faces
    with open(path, "wb") as out:
        out.write(title.ljust(80, b" ") + np.uint32(len(faces)).tobytes() + rec.tobytes())


def to_model_frame(verts, tris):
    """Page frame to the frame of the pipeline's model.stl, exactly as carve.py writes it:
    middle of the bounding box on the z axis, page at z = 0, height up, y turned over."""
    mid = (verts.max(0) + verts.min(0)) / 2
    local = (verts - [mid[0], mid[1], 0]) * [1, -1, -1]
    faces = local[tris]
    if np.einsum("ij,ij->i", faces[:, 0], np.cross(faces[:, 1], faces[:, 2])).sum() < 0:
        faces = faces[:, ::-1]
    return faces, mid


def mesh_of(f, voxel):
    """The surface of a signed distance function in the page frame, with the pipeline's own mesher."""
    import carve
    coarse = [np.arange(30, 181, 2.0), np.arange(60, 241, 2.0), np.arange(-112, 3, 2.0)]
    pts = np.stack(np.meshgrid(*coarse, indexing="ij"), -1).reshape(-1, 3)
    inside = pts[f(pts) > -2]
    low, high = inside.min(0) - 2 * voxel - 2, inside.max(0) + 2 * voxel + 2
    high[2] = min(high[2], 2.0)
    axes = [np.arange(low[i], high[i], voxel) for i in range(3)]
    field = np.empty([len(a) for a in axes], np.float32)
    plane = np.stack(np.meshgrid(axes[1], axes[2], indexing="ij"), -1).reshape(-1, 2)
    for i, x in enumerate(axes[0]):  # a slice at a time: the whole grid at once would not fit in memory
        field[i] = f(np.c_[np.full(len(plane), x), plane]).reshape(field.shape[1:])
    carve.VOXEL = voxel
    return carve.surface(np.clip(field, -5, 5), axes)


def volume(verts, tris):
    a, b, c = verts[tris[:, 0]], verts[tris[:, 1]], verts[tris[:, 2]]
    return abs(float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum()) / 6)


def make(out, name):
    import carve
    import experiments
    import render
    family, f = PARTS[name]
    d = os.path.join(out, name)
    os.makedirs(d, exist_ok=True)
    start = time.time()

    # render.py takes a key of experiments.SHAPES: add ours to that table in this process only
    experiments.SHAPES[name] = f
    # it makes the cameras as it goes: note each one on the way past
    seen, shown, real_camera, real_surface = [], [], render.camera, carve.surface

    # The pipeline reads the sheet's shape with a lens of 700 px at 1440 (pages_fast.sheet_shape); with render.py's
    # own 1600 px at 1920 it reads 1.352 for an A4 sheet and everything after is skewed. So the videos are made
    # with the lens it expects, and the camera held nearer by the same factor, which keeps the page as large.
    focal, real_focal, real_K = float(os.environ.get("FOCAL", 700 * 1920 / 1440)), render.FOCAL, render.K
    near = focal / real_focal
    render.FOCAL = focal
    render.K = np.float64([[focal, 0, render.W / 2], [0, focal, render.H / 2], [0, 0, 1]])

    def camera(angle, down, distance, aim):
        R, t = real_camera(angle, down, distance * near, aim)
        seen.append((R.copy(), np.asarray(t, float).copy()))
        return R, t

    def surface(*a):
        shown.append(real_surface(*a))
        return shown[-1]

    render.camera, carve.surface = camera, surface
    try:
        render.main(d, name)
    finally:
        render.camera, carve.surface = real_camera, real_surface
        used_K, render.FOCAL, render.K = render.K, real_focal, real_K
    took = time.time() - start

    import cv2
    counts = [int(cv2.VideoCapture(os.path.join(d, v + ".mp4")).get(cv2.CAP_PROP_FRAME_COUNT)) for v in ("empty", "object")]
    assert sum(counts) == len(seen), (counts, len(seen))  # i18n:ok not shown to people
    R, t = np.array([s[0] for s in seen]), np.array([s[1] for s in seen])
    s = 1440 / max(render.W, render.H)  # the pipeline pads every frame to 1440 square, picture at the top left
    np.savez(os.path.join(d, "truth_poses.npz"),
             K=used_K, dist=render.DIST, size=np.array([render.W, render.H]),
             K1440=np.diag([s, s, 1.0]) @ used_K,
             empty_R=R[:counts[0]], empty_t=t[:counts[0]], object_R=R[counts[0]:], object_t=t[counts[0]:])

    voxel = float(os.environ.get("VOXEL", 0.5))
    verts, tris = mesh_of(f, voxel)
    faces, mid = to_model_frame(verts, tris)
    write_stl(os.path.join(d, "truth.stl"), faces, b"truth " + name.encode())
    np.savez_compressed(os.path.join(d, "truth_world.npz"), verts=verts, tris=tris)
    # what the videos really show: render.py's own 1.5 mm mesh of the same function (edges a little rounded)
    sv, st = shown[0]
    np.savez_compressed(os.path.join(d, "shown_world.npz"), verts=sv, tris=st)
    info = {"name": name, "family": family, "voxel": voxel, "triangles": int(len(tris)),
            "size": np.ptp(verts, axis=0).round(3).tolist(), "volume": round(volume(verts, tris), 1),
            "middle": [round(float(mid[0]), 3), round(float(mid[1]), 3)],
            "frames": {"empty": counts[0], "object": counts[1]}, "render_seconds": round(took, 1), "focal": focal,
            "frame": "truth.stl = (page - [middle_x, middle_y, 0]) * [1, -1, -1], mm"}
    with open(os.path.join(d, "truth.json"), "w") as out_file:
        json.dump(info, out_file, indent=1)
    print(f"{name}: rendered in {took:.0f} s, truth {len(tris)} triangles, size {info['size']}", flush=True)


def scan(out, name):
    d = os.path.abspath(os.path.join(out, name))
    work = os.path.join(d, "work")
    os.makedirs(work, exist_ok=True)
    threads = int(os.environ.get("THREADS", 2))
    env = {**os.environ, "START": "", "OMP_NUM_THREADS": str(threads), "OPENBLAS_NUM_THREADS": str(threads)}
    cores = sorted(os.sched_getaffinity(0))[-threads:]
    start = time.time()
    with open(os.path.join(d, "scan.log"), "w") as log:
        # as app/scanserver.ts starts it: run.py EMPTY OBJECT DEPTH WORK, START empty
        code = subprocess.run([sys.executable, "-u", os.path.join(FIT, "run.py"), os.path.join(d, "empty.mp4"),
                               os.path.join(d, "object.mp4"), os.path.abspath(DEPTH), work], env=env, stdout=log,
                              stderr=subprocess.STDOUT, preexec_fn=lambda: os.sched_setaffinity(0, cores)).returncode
    took = time.time() - start
    ok = code == 0 and os.path.exists(os.path.join(work, "model.stl"))
    with open(os.path.join(d, "scan.json"), "w") as out_file:
        json.dump({"ok": ok, "code": code, "seconds": round(took, 1), "threads": threads}, out_file)
    print(f"{name}: scan {'done' if ok else 'FAILED'} in {took:.0f} s (log {os.path.join(d, 'scan.log')})", flush=True)
    return ok


def main(argv):
    if len(argv) < 2 or argv[1] == "list":
        print("\n".join(f"{n:10s}{fam}" for n, (fam, _) in PARTS.items()))
        return
    what, out, names = argv[1], argv[2], argv[3:] or list(PARTS)
    for name in names:  # one at a time: every step is heavy on the processor
        if what in ("make", "all"):
            make(out, name)
        if what in ("scan", "all"):
            scan(out, name)


if __name__ == "__main__":
    main(sys.argv)
