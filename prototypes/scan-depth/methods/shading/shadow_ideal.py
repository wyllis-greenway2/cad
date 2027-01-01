"""Upper bound for shadow carving: the TRUE shadow of the TRUE shape under a point lamp, known exactly.

usage: shadow_ideal.py [CASE...]
A cell of the outline model is proven empty when the lamp's ray through it reaches the page without touching the
truth. No real shadow map can do better. Uses truth all the way: a ceiling, not a method.
"""
import sys

import numpy as np
import open3d as o3d

import common as cm

for name in sys.argv[1:] or [f"{s}__textured__clean" for s in cm.SHAPES]:
    case = cm.load_case(name)
    L = np.float64(case.meta["light_towards"])
    t = case.truth
    scene = cm.scene_of(t["verts"], t["tris"])
    for run in ("hull", "hull_noisy_strict"):
        _, _, field, axes = cm.hull(case, run)
        pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
        solid = cm.truth_inside(case, pts)
        wrong = np.where((field.ravel() > 0) & ~solid)[0]
        # a free line both ways: up to the lamp and down to the page
        free = np.ones(len(wrong), bool)
        for d in (L, -L):
            rays = np.c_[pts[wrong], np.broadcast_to(d, (len(wrong), 3))].astype(np.float32)
            free &= ~scene.test_occlusions(o3d.core.Tensor(rays), nthreads=cm.THREADS).numpy()
        print(f"{name:30s} {run:18s} wrong volume {len(wrong) / 1000:6.1f} cm3, the ideal shadow removes "
              f"{100 * free.mean():5.2f}% of it", flush=True)
