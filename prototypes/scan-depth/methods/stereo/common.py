"""Shared bits for the stereo track: paths, thread caps, frames without lens bend, the hull seen from a camera."""
import os
import sys
from pathlib import Path

THREADS = int(os.environ.get("STEREO_THREADS", 2))  # 1 when two runs go side by side (2 threads in all)
os.environ["OMP_NUM_THREADS"] = str(THREADS)
import cv2
import numpy as np

cv2.setNumThreads(THREADS)
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "bench"))
import open3d as o3d  # noqa: E402
from case import DATA, load_case  # noqa: E402
import fresh  # noqa: E402
import score as _score  # noqa: E402
from concurrent.futures import ThreadPoolExecutor  # noqa: E402

cv2.setNumThreads(THREADS)  # fresh.py sets 2 on import
fresh.carve.POOL = ThreadPoolExecutor(THREADS)
_score.THREADS = THREADS

WORK = DATA / "stereo"  # depth maps and other big files of this track


class Scan:
    """A case as a method may see it: frames, one set of cameras, and an outline hull carved with those cameras.

    cams: "true" or "noisy". hull: file name in the case (hull, hull_noisy, hull_noisy_strict) or a path.
    The hull files are carved from the TRUE outlines (the bench's baseline); say so beside any number.
    """

    def __init__(self, name, cams="noisy", hull=None, R=None, t=None):
        self.case = c = load_case(name)
        self.name, self.cams = c.name, cams
        self.K, self.n, self.w, self.h = c.K, c.n, c.width, c.height
        self.R = np.array(c.R_noisy if cams == "noisy" else c.R) if R is None else R
        self.t = np.array(c.t_noisy if cams == "noisy" else c.t) if t is None else t
        hull = hull or ("hull_noisy" if cams == "noisy" else "hull")
        z = np.load(hull if str(hull).endswith(".npz") else c.dir / f"{hull}.npz")
        self.hull = dict(verts=z["verts"], tris=z["tris"], field=z["field"], axes=[z["x"], z["y"], z["z"]])
        self.hull0 = self.hull  # the bench's hull file; .hull may be replaced after the cameras are corrected
        self._gray = None

    @property
    def gray(self):
        """All frames, lens bend taken out (so a plain pinhole K holds), grey float32 [n, h, w]."""
        if self._gray is None:
            c = self.case
            self._gray = np.stack([cv2.cvtColor(cv2.undistort(c.frame(i), c.K, c.dist), cv2.COLOR_BGR2GRAY)
                                   for i in range(c.n)]).astype(np.float32)
        return self._gray

    def scaled(self, f):
        """The same scan with frames f times smaller (for matching with wider windows)."""
        import copy
        small = copy.copy(self)
        small.w, small.h = self.w // f, self.h // f
        small.K = self.K.copy()
        small.K[:2] /= f
        small.K[:2, 2] = (self.K[:2, 2] + 0.5) / f - 0.5
        small._gray = np.stack([cv2.resize(g, (small.w, small.h), interpolation=cv2.INTER_AREA) for g in self.gray])
        return small

    def centre(self, i):
        return -self.R[i].T @ self.t[i]

    def project(self, pts, i):
        """World points -> pixel (pinhole, for the frames of .gray) and depth along camera z."""
        p = pts @ self.R[i].T + self.t[i]
        return (p[:, :2] / p[:, 2:3]) * [self.K[0, 0], self.K[1, 1]] + self.K[:2, 2], p[:, 2]

    def hull_range(self, i):
        """Depth where each pixel's ray enters and leaves the hull, float32 [h, w] each, nan off the hull."""
        return self.mesh_range(self.hull["verts"], self.hull["tris"], i)

    def mesh_range(self, verts, tris, i):
        """Depth where each pixel's ray first enters and last leaves a mesh, float32 [h, w] each, nan off it."""
        scene = o3d.t.geometry.RaycastingScene(nthreads=THREADS)
        scene.add_triangles(np.float32(verts), np.uint32(tris))
        xy, _ = self.project(np.float64(verts), i)  # rays only where the mesh can be
        x0, y0 = np.maximum(np.floor(xy.min(0)).astype(int) - 2, 0)
        x1, y1 = np.minimum(np.ceil(xy.max(0)).astype(int) + 3, [self.w, self.h])
        u, v = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
        d = np.stack([(u - self.K[0, 2]) / self.K[0, 0], (v - self.K[1, 2]) / self.K[1, 1], np.ones(u.shape)], -1)
        d = (d.reshape(-1, 3) @ self.R[i]).astype(np.float32)  # world direction, camera z = 1
        o = np.broadcast_to(self.centre(i).astype(np.float32), d.shape)
        cast = lambda o, d: scene.cast_rays(o3d.core.Tensor(np.c_[o, d]), nthreads=THREADS)["t_hit"].numpy()
        near = cast(o, d)
        far = 2000.0 - cast(o + 2000.0 * d, -d)
        hit = np.isfinite(near)
        out = np.full((2, self.h, self.w), np.nan, np.float32)
        out[0, y0:y1, x0:x1] = np.where(hit, near, np.nan).reshape(u.shape)
        out[1, y0:y1, x0:x1] = np.where(hit, far, np.nan).reshape(u.shape)
        return out[0], out[1]
