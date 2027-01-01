"""Shared pieces for the shading track: brightness of a surface as the frames saw it, and small mesh helpers.

World: page mm, up is -z (see ../../BENCH.md). Brightness is linear light (gamma 2.2 undone), mean of B, G, R.
Everything is capped at 2 threads.
"""
import os
import sys
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "2")
import cv2
import numpy as np
import open3d as o3d

cv2.setNumThreads(2)
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "bench"))
from case import DATA, load_case  # noqa: E402

OUT = DATA / "shading"  # big files of this track
THREADS = 2
SHAPES = ["block", "cylinder", "cup", "mug", "bowl", "bracket", "plate_hole", "pocket_box", "relief_block", "lump"]


def scene_of(verts, tris):
    s = o3d.t.geometry.RaycastingScene(nthreads=THREADS)
    s.add_triangles(np.float32(verts), np.uint32(tris))
    return s


def normals_of(verts, tris):
    """Outward corner normals (area weighted). Fixes the winding first if the mesh is inside out."""
    verts, tris = np.float64(verts), np.int64(tris)
    a, b, c = (verts[tris[:, i]] for i in range(3))
    if np.einsum("ij,ij->i", a, np.cross(b, c)).sum() < 0:  # signed volume
        tris = tris[:, ::-1].copy()
        a, b, c = (verts[tris[:, i]] for i in range(3))
    face = np.cross(b - a, c - a)
    n = np.zeros_like(verts)
    for i in range(3):
        np.add.at(n, tris[:, i], face)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12), tris


def finer(verts, tris, times=1):
    """Each triangle split in four, `times` times."""
    m = o3d.geometry.TriangleMesh(o3d.utility.Vector3dVector(np.float64(verts)), o3d.utility.Vector3iVector(np.int32(tris)))
    m = m.subdivide_midpoint(times)
    return np.asarray(m.vertices), np.asarray(m.triangles).astype(np.int64)


def linear_frame(case, i, blur=0.0):
    """Frame i as linear light, float32 [h, w, 3] in 0..1."""
    im = (case.frame(i).astype(np.float32) / 255) ** 2.2
    return cv2.GaussianBlur(im, (0, 0), blur) if blur else im


def sample(im, xy):
    """Picture values at pixel positions xy [m,2], between pixels too. (cv2.remap takes at most 32767 a row.)"""
    m = len(xy)
    rows = -(-m // 4096)
    pad = np.zeros((rows * 4096, 2), np.float32)
    pad[:m] = xy
    got = cv2.remap(im, pad[:, 0].reshape(rows, 4096), pad[:, 1].reshape(rows, 4096), cv2.INTER_LINEAR)
    return got.reshape(rows * 4096, -1)[:m] if im.ndim == 3 else got.reshape(-1)[:m]


def gather(case, verts, normals, scene, noisy, frames=None, min_facing=0.25, blur=0.0, colour=False):
    """Brightness of each surface point in each view: float32 [views, points], nan where the view cannot see it.

    A view sees a point when the point faces it and nothing of `scene` is in the way (0.6 mm slack).
    Also returns the cosine between the normal and the way to the camera, [views, points].
    """
    frames = range(case.n) if frames is None else frames
    verts = np.float64(verts)
    shape = (len(frames), len(verts)) + ((3,) if colour else ())
    light, facing = np.full(shape, np.nan, np.float32), np.zeros((len(frames), len(verts)), np.float32)
    for k, i in enumerate(frames):
        C = case.centre(i, noisy)
        to = verts - C
        far = np.linalg.norm(to, axis=1)
        d = to / far[:, None]
        cos = -np.einsum("ij,ij->i", d, normals)
        rays = np.concatenate([np.broadcast_to(C, d.shape), d], 1).astype(np.float32)
        hit = scene.cast_rays(o3d.core.Tensor(rays), nthreads=THREADS)["t_hit"].numpy()
        xy, _ = case.project(verts, i, noisy)
        ok = (cos > min_facing) & (hit > far - 0.6) & (xy[:, 0] > 1) & (xy[:, 0] < case.width - 2) & \
             (xy[:, 1] > 1) & (xy[:, 1] < case.height - 2)
        im = linear_frame(case, i, blur)
        got = sample(im, xy)
        got = got if colour else got.mean(1)
        light[k, ok] = got[ok]
        facing[k] = cos
    return light, facing


def middle(light, facing=None):
    """One brightness per point from all views that saw it (median), and how many saw it."""
    seen = np.isfinite(light).sum(0)
    with np.errstate(all="ignore"):
        return np.nanmedian(light, 0), seen


def truth_distance(case, pts):
    """Unsigned distance from points to the truth surface, mm. For scoring and diagnosis only."""
    t = case.truth
    return scene_of(t["verts"], t["tris"]).compute_distance(o3d.core.Tensor(np.float32(pts)), nthreads=THREADS).numpy()


def truth_inside(case, pts):
    """True where the point is inside the truth solid (from its sdf grid). For scoring and diagnosis only."""
    from scipy.ndimage import map_coordinates
    t = case.truth
    idx = [(np.float64(pts)[:, k] - t[a][0]) / (t[a][1] - t[a][0]) for k, a in enumerate("xyz")]
    return map_coordinates(t["sdf"], idx, order=1, mode="nearest") > 0


def hull(case, run="hull"):
    """The outline carve the bench saved (made from TRUE outlines): verts, tris, field, axes."""
    z = np.load(case.dir / f"{run}.npz")
    return np.float64(z["verts"]), np.int64(z["tris"]), z["field"], [z["x"], z["y"], z["z"]]
