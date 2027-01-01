"""Find the lamp's direction from the coarse surface's shading.  usage: light.py [CASE...]

Model: brightness = a + b * max(n . L, 0). Fitted as a plane in the normal (brightness = a + n . c, L = c / |c|)
on the points that are lit, a few rounds, dropping the worst points each time.
Prints the angle to the true light (meta.json, used only to check).
"""
import sys

import numpy as np

import common as cm


def from_shading(bright, normals, rounds=6):
    """L (unit, towards the lamp), a (light from all round), b (lamp), from per point brightness and normals."""
    ok = np.isfinite(bright)
    use = ok & (bright > np.nanpercentile(bright, 35))  # start with the brighter points: surely lit
    for _ in range(rounds):
        A = np.c_[np.ones(use.sum()), normals[use]]
        sol = np.linalg.lstsq(A, bright[use], rcond=None)[0]
        a, c = sol[0], sol[1:]
        b = np.linalg.norm(c)
        L = c / b
        facing = normals @ L
        res = np.abs(bright - (a + b * np.maximum(facing, 0)))
        use = ok & (facing > 0.15) & (res < np.nanpercentile(res[ok & (facing > 0.15)], 80))
    return L, a, b


def coarse_brightness(case, run, noisy, step=3):
    """Hull corners, their normals and median brightness over every `step`-th frame (blurred a little)."""
    verts, tris, _, _ = cm.hull(case, run)
    normals, tris = cm.normals_of(verts, tris)
    light, _ = cm.gather(case, verts, normals, cm.scene_of(verts, tris), noisy, range(0, case.n, step), blur=1.0)
    return verts, tris, normals, cm.middle(light)[0]


if __name__ == "__main__":
    for name in sys.argv[1:] or [f"{s}__{l}" for s in cm.SHAPES for l in ("plain__phone", "textured__clean")]:
        case = cm.load_case(name)
        for run, noisy in (("hull", False), ("hull_noisy_strict", True)):
            verts, tris, normals, bright = coarse_brightness(case, run, noisy)
            L, a, b = from_shading(bright, normals)
            true = np.float64(case.meta["light_towards"])
            print(f"{name:32s} {run:18s} L {np.round(L, 2)} off by {np.degrees(np.arccos(np.clip(L @ true, -1, 1))):5.1f} deg"
                  f"  all-round {a:.3f} lamp {b:.3f}", flush=True)
