"""Cross-sections: truth, the outline model, and a result, side by side.  usage: pictures.py CASE RESULT.npz OUT.png [run]

Two rows: the upright cut through the object's middle along the lamp's direction (lamp on the right), and the
upright cut across it. Grey = solid in that model, white line = the truth's outline, yellow arrow = lamp rays.
"""
import sys

import cv2
import numpy as np
import open3d as o3d

import common as cm

PX = 0.25  # mm a pixel


def cut(scene, centre, u, half, top):
    a = np.arange(-half, half, PX)
    b = np.arange(top, -3, -PX)  # height above the page, top row first
    ga, gb = np.meshgrid(a, b)
    pts = centre + ga[..., None] * u + gb[..., None] * np.array([0, 0, -1.0])
    return scene.compute_occupancy(o3d.core.Tensor(pts.astype(np.float32)), nthreads=2, nsamples=3).numpy() > 0.5


def main(name, result, out, run="hull_noisy_strict"):
    case = cm.load_case(name)
    t = case.truth
    models = [("truth", t["verts"], t["tris"]), ("outlines", *cm.hull(case, run)[:2])]
    z = np.load(result)
    models.append(("shading", z["verts"], z["tris"]))
    L = np.float64(case.meta["light_towards"])
    l = np.r_[L[:2], 0] / np.linalg.norm(L[:2])
    centre = np.r_[(t["verts"].min(0)[:2] + t["verts"].max(0)[:2]) / 2, 0]
    half = 0.5 * np.linalg.norm(np.ptp(t["verts"][:, :2], axis=0)) + 6
    top = -t["verts"][:, 2].min() + 12
    scenes = [cm.scene_of(v, tr) for _, v, tr in models]
    rows = []
    for u in (l, np.array([-l[1], l[0], 0])):
        truth = cut(scenes[0], centre, u, half, top)
        edge = cv2.morphologyEx(truth.astype(np.uint8), cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) > 0
        panels = []
        for (label, _, _), s in zip(models, scenes):
            m = cut(s, centre, u, half, top)
            im = np.where(m[..., None], np.uint8([150, 150, 150]), np.uint8([30, 30, 30])).astype(np.uint8)
            im[edge] = 255
            cv2.putText(im, label, (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1, cv2.LINE_AA)
            if u is l:  # lamp rays come down from the right
                p0 = np.array([im.shape[1] - 10, 8.0])
                d = np.array([-np.linalg.norm(L[:2]), -L[2]]) * 40
                cv2.arrowedLine(im, tuple(p0.astype(int)), tuple((p0 + d).astype(int)), (0, 220, 255), 1, cv2.LINE_AA)
            panels.append(im)
        rows.append(np.hstack(panels))
    im = np.vstack(rows)
    scale = min(1.0, 1100 / im.shape[1])
    cv2.imwrite(out, cv2.resize(im, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA))


if __name__ == "__main__":
    main(*sys.argv[1:])
