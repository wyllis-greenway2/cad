"""Load one bench case.  from case import load_case; c = load_case("cup__textured__clean")

World: page millimetres, x 0..210, y 0..297, page at z = 0, UP IS -z. Camera: OpenCV (x right, y down, z forward),
p_cam = R @ p_world + t. Pixels: OpenCV, whole numbers are pixel middles. See ../BENCH.md.
"""
import json
import os
from pathlib import Path

import cv2
import numpy as np

DATA = Path(os.environ.get("SCAN_DEPTH_DATA", "/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data"))
CASES = DATA / "cases"


class Case:
    def __init__(self, folder):
        self.dir = Path(folder)
        self.name = self.dir.name
        self.meta = json.loads((self.dir / "meta.json").read_text())
        cams = np.load(self.dir / "cams.npz")
        self.K, self.dist = cams["K"], cams["dist"]  # 3x3, and 5 OpenCV lens numbers (zeros in "clean")
        self.R, self.t = cams["R"], cams["t"]  # true, [n,3,3] and [n,3]
        self.R_noisy, self.t_noisy = cams["R_noisy"], cams["t_noisy"]  # what a page finder would give
        self.n = len(self.R)
        self.width, self.height = self.meta["width"], self.meta["height"]
        self._cache = {}

    def _npz(self, file, key):
        if (file, key) not in self._cache:
            self._cache[file, key] = np.load(self.dir / file)[key]
        return self._cache[file, key]

    def frame(self, i):
        """Frame i as the phone saved it, BGR uint8 [height, width, 3]."""
        return cv2.imread(str(self.dir / "frames" / f"{i:03d}.jpg"))

    @property
    def masks(self):
        """True outlines, bool [n, height, width]: the pixel's middle ray hits the object."""
        return self._npz("masks_true.npz", "masks")

    @property
    def depth(self):
        """True depth of the object, float32 mm along the camera's z axis, [n, height, width]; nan off the object."""
        return self._npz("depth_true.npz", "depth")

    @property
    def truth(self):
        """dict: verts, tris, normals, sdf [nx,ny,nz] (positive inside), x, y, z (the grid's coordinates)."""
        return {k: self._npz("truth.npz", k) for k in ("verts", "tris", "normals", "sdf", "x", "y", "z")}

    def cam(self, i, noisy=False):
        return (self.R_noisy[i], self.t_noisy[i]) if noisy else (self.R[i], self.t[i])

    def centre(self, i, noisy=False):
        """Where the camera is, world mm."""
        R, t = self.cam(i, noisy)
        return -R.T @ t

    def project(self, pts, i, noisy=False):
        """World points [m,3] -> pixels [m,2] and depth [m] (mm along the camera's z axis)."""
        R, t = self.cam(i, noisy)
        xy = cv2.projectPoints(np.float64(pts).reshape(-1, 1, 3), cv2.Rodrigues(R)[0], t, self.K, self.dist)[0]
        return xy.reshape(-1, 2), np.float64(pts) @ R[2] + t[2]

    def rays(self, i, pixels=None, noisy=False):
        """Camera middle and world directions [m,3] for pixels [m,2] (default: every pixel, row by row).

        A direction has camera z = 1, so world point = centre + depth * direction.
        """
        if pixels is None:
            pixels = np.stack(np.meshgrid(np.arange(self.width), np.arange(self.height)), -1)
        flat = cv2.undistortPoints(np.float64(pixels).reshape(-1, 1, 2), self.K, self.dist).reshape(-1, 2)
        R, _ = self.cam(i, noisy)
        return self.centre(i, noisy), np.c_[flat, np.ones(len(flat))] @ R

    def page_depth(self, i, noisy=False):
        """Depth of the table plane z = 0 at every pixel, float32 [height, width]; nan above the horizon.

        It is the depth behind the object too. The sheet itself is where the hit has 0 < x < 210, 0 < y < 297.
        """
        c, d = self.rays(i, noisy=noisy)
        with np.errstate(divide="ignore"):
            s = -c[2] / d[:, 2]
        return np.where(s > 0, s, np.nan).astype(np.float32).reshape(self.height, self.width)


def load_case(name_or_folder):
    folder = Path(name_or_folder)
    return Case(folder if (folder / "meta.json").exists() else CASES / str(name_or_folder))


def load_mesh(path):
    """verts [n,3] float, tris [m,3] int from .npz (verts, tris), .stl or .ply. World coordinates, mm."""
    if str(path).endswith(".npz"):
        z = np.load(path)
        return np.float64(z["verts"]), np.int64(z["tris"])
    import open3d as o3d
    mesh = o3d.io.read_triangle_mesh(str(path)).remove_duplicated_vertices()
    return np.asarray(mesh.vertices, np.float64), np.asarray(mesh.triangles, np.int64)
