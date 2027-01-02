"""One real scan, three ways.   usage: real_scan.py SCAN_FOLDER OUT_FOLDER

SCAN_FOLDER holds the app's two videos, bare.mp4|webm and object.mp4|webm. OUT_FOLDER must be outside the repository:
the sheet in the pictures can be a personal document. Set SCAN_DEPTH_DATA to a folder outside it too.

  today.stl         the app's own scan (run.py, unchanged)
  depth.stl         the app's outlines, carved strictly on 72 frames, then depth shaping (methods/mono)
  depth_edges.stl   the same with outlines from depth, sharpened on the picture (edges.py)
  compare.jpg       the three side by side
There is no truth here: nothing is scored, the result is for looking at and measuring against the part.
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

import cv2
import numpy as np
import open3d as o3d

HERE = Path(__file__).resolve().parent
PROTO = HERE.parents[2]
FIT = PROTO / "scan-fresh" / "fit"
sys.path[:0] = [str(HERE), str(HERE.parent / "real"), str(HERE.parent / "mono"), str(HERE.parents[1] / "bench")]
import baseline  # noqa: E402
import edges  # noqa: E402
import fuse  # noqa: E402
import mono  # noqa: E402
from adapt import carve  # noqa: E402
from case import CASES, load_case  # noqa: E402

COUNT = 72
scan, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
if PROTO.parent in out.parents or PROTO.parent == out:
    sys.exit("OUT_FOLDER must be outside the repository")
work = out / "work"
work.mkdir(parents=True, exist_ok=True)
video = lambda name: next(p for p in (scan / f"{name}.mp4", scan / f"{name}.webm") if p.exists())
env = {**os.environ, "PYTHONPATH": str(FIT)}
if not (work / "model.stl").exists():
    subprocess.run([sys.executable, "-u", str(FIT / "run.py"), str(video("bare")), str(video("object")), mono.MODEL, str(work)], check=True)
shutil.copy(work / "model.stl", out / "today.stl")

p = np.load(work / "poses_tracked.npz")
own = np.load(work / "edges" / "masks.npz")
at = {int(n): j for j, n in enumerate(own["index"])}
rows = [int(n) for n in own["index"] if p["video"][n] == 1 and own["masks"][at[int(n)]].any()]
rows = [rows[i] for i in np.linspace(0, len(rows) - 1, min(COUNT, len(rows))).astype(int)]

# the pipeline's pictures are 1440 square, padded right or below: cut back to the film's own shape
cap = cv2.VideoCapture(str(video("object")))
first = cap.read()[1]
cap.release()
scale = 1440 / max(first.shape[:2])
width, height = round(first.shape[1] * scale), round(first.shape[0] * scale)

case = CASES / out.name
(case / "frames").mkdir(parents=True, exist_ok=True)
want = {int(p["frame"][n]): k for k, n in enumerate(rows)}
cap, i = cv2.VideoCapture(str(work / "v1.mp4")), -1
while True:
    ok, im = cap.read()
    if not ok:
        break
    i += 1
    if i in want:
        cv2.imwrite(str(case / "frames" / f"{want[i]:03d}.jpg"), im[:height, :width], [cv2.IMWRITE_JPEG_QUALITY, 95])

K = np.array(p["K"][rows[0]], np.float64)
K[:2, 2] += 0.5  # (see methods/real/adapt.lens_to_bench)
dist = np.float64(p["dist"]).ravel()[:5]
R = np.array([cv2.Rodrigues(p["rvec"][n])[0] for n in rows])
t = np.array([p["tvec"][n].ravel() * 1000 for n in rows])
n = len(rows)
np.savez(case / "cams.npz", K=K, dist=dist, R=R, t=t, R_noisy=R, t_noisy=t)
(case / "meta.json").write_text(f'{{"width": {width}, "height": {height}, "frames": {n}}}')
c = load_case(out.name)


def full_size(masks720):
    return np.array([cv2.resize(m * 255, (1440, 1440), interpolation=cv2.INTER_LINEAR)[:height, :width] > 127 for m in masks720])


pipeline = full_size([own["masks"][at[r]] for r in rows])
tmp = work / "edges_depth"
(tmp / "depth").mkdir(parents=True, exist_ok=True)
for f in ("poses_tracked.npz", "v1.mp4"):
    if not (tmp / f).exists():
        os.symlink(work / f, tmp / f)
np.savez(tmp / "frames.npz", index=rows)
subprocess.run([sys.executable, str(FIT / "classic" / "depthcut.py"), mono.MODEL, str(tmp), str(work / "where" / "mesh_world.npz"),
                str(n), str(tmp / "depth")], check=True, env=env)
d = np.load(tmp / "depth" / "masks.npz")
where = {int(r): j for j, r in enumerate(d["index"])}
depth = full_size([d["masks"][where[r]] for r in rows])
guided = np.array([edges.grabcut(c, k, edges.ndimage.binary_fill_holes(depth[k])) for k in range(n)])


def write_stl(path, v, tri):
    m = o3d.geometry.TriangleMesh(o3d.utility.Vector3dVector(np.float64(v)), o3d.utility.Vector3iVector(np.int32(tri)))
    m.compute_triangle_normals()
    o3d.io.write_triangle_mesh(str(path), m)


for name, masks in (("depth", pipeline), ("depth_edges", guided)):
    keep = masks.any((1, 2))
    np.savez_compressed(out / f"outlines_{name}.npz", masks=masks)
    h = carve(c, K, dist, R, t, masks, keep, 0.0)
    for f in ("hull_noisy.npz", "hull_noisy_strict.npz"):
        np.savez_compressed(case / f, **h)
    shutil.rmtree(mono.OUT / out.name, ignore_errors=True)  # (the cache is of the other start)
    depths, h = fuse.aligned_depths(c, True, 1, steady="drop")
    S, idx = fuse.collect(c, True, depths, h)
    field, _ = fuse.decide(S, idx, h, 6, 0, 4, 0.5)
    v, tri = baseline.mesh_of(field, [h["x"], h["y"], h["z"]])
    write_stl(out / f"{name}.stl", v, tri)
    print(name, "done", flush=True)


def draw(mesh, mid, span, size=600):
    eye = mid + np.float32([150, 170, -200])
    f = (mid - eye) / np.linalg.norm(mid - eye)
    r = np.cross(f, [0, 0, -1])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    g = ((np.arange(size) + 0.5) / size - 0.5) * span
    gx, gy = np.meshgrid(g, -g)
    o = eye + gx[..., None] * r + gy[..., None] * u
    s = o3d.t.geometry.RaycastingScene()
    s.add_triangles(np.float32(mesh.vertices), np.uint32(mesh.triangles))
    hit = s.cast_rays(o3d.core.Tensor(np.concatenate([o, np.broadcast_to(f, o.shape)], -1).astype(np.float32)))
    light = np.float32([0.3, 0.8, -0.55])
    shade = 60 + 170 * np.abs(hit["primitive_normals"].numpy() @ (light / np.linalg.norm(light)))
    return np.where(np.isfinite(hit["t_hit"].numpy()), shade, 255).astype(np.uint8)


meshes = [o3d.io.read_triangle_mesh(str(out / f"{m}.stl")) for m in ("depth", "depth_edges")]
# (today.stl is moved and turned for printing: the picture takes the same model from before that)
z = np.load(work / "model" / "mesh_world.npz")
meshes.insert(0, o3d.geometry.TriangleMesh(o3d.utility.Vector3dVector(np.float64(z["verts"])), o3d.utility.Vector3iVector(np.int32(z["tris"]))))
lo, hi = meshes[0].get_min_bound(), meshes[0].get_max_bound()
panels = []
for mesh, title in zip(meshes, ("today's scan", "+ depth shaping", "+ depth outlines too")):
    im = draw(mesh, np.float32((lo + hi) / 2), float(np.linalg.norm(hi - lo)) * 1.15)
    cv2.putText(im, title, (12, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, 0, 2, cv2.LINE_AA)
    panels.append(im)
cv2.imwrite(str(out / "compare.jpg"), np.hstack(panels))
print("wrote", out)
