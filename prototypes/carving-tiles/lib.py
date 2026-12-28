# Shared by the pilot tiles (throwaway): a height picture in [0,1], how well its ends meet, and a shaded view of it.
import numpy as np
from PIL import Image

def save_height(h, path):
    Image.fromarray(np.round(np.clip(h, 0, 1) * 65535).astype(np.uint16)).save(path)

def seam(h, axis=1):
    """The step across the join, in units of the usual step between neighbouring columns (1 = the join cannot be told)."""
    a = h if axis == 1 else h.T
    usual = np.abs(np.diff(a, axis=1)).mean()
    return float(np.abs(a[:, 0] - a[:, -1]).mean() / max(usual, 1e-9))

def shade(h, depth_px=None):
    """The relief lit from the upper left, `depth_px` the carving's depth in pixels."""
    depth_px = depth_px or h.shape[0] * 0.07
    gy, gx = np.gradient(np.pad(h * depth_px, 1, mode="edge"))
    gx, gy = gx[1:-1, 1:-1], gy[1:-1, 1:-1]
    n = np.dstack([-gx, -gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    light = np.array([-0.55, -0.65, 0.52]); light /= np.linalg.norm(light)
    lit = np.clip(n @ light, 0, 1)
    v = 0.18 + 0.72 * lit + 0.10 * h
    return Image.fromarray(np.uint8(np.clip(v, 0, 1)[..., None] * np.array([232, 196, 150])))
