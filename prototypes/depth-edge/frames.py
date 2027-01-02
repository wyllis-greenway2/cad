"""Views with their true outlines, rendered: usage frames.py OUT GSO_CACHE. Needs numba (test use only, as scan-stress)."""
import os
import sys
import tempfile

import cv2
import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(here, "../scan-stress"), os.path.join(here, "../scan-fresh/fit")]
import film as F  # noqa: E402
import parts  # noqa: E402

out, cache = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
os.makedirs(cache, exist_ok=True)


def jar():
    """A tall jar with a wider shiny lid, golden, on a wooden table: the shape that showed the fault."""
    v, t = parts.surface_of(lambda p: parts.U(parts.cyl(p, [0, 0, 55], 31, 55), parts.cyl(p, [0, 0, 116], 34, 8)), (-34, -34, 0), (34, 34, 124))
    v = parts.stand(v)
    up = -v[t].mean(1)[:, 2]
    colour = np.where(up[:, None] > 108, np.float32([40, 150, 190]), np.float32([105, 150, 180]))
    m = F.Mesh(v, t, colour, shine=0.6, gloss=25, mirror=0.15)
    return parts.still([m]), (v, t), dict(name="jar")


def pick(words):
    names = parts.gso_names(cache)
    for name in names:
        if all(w.lower() in name.lower() for w in words):
            try:
                got = parts.real(cache, name)
                if parts.fits(np.array(got[2]["size"])):
                    return got
            except Exception as e:
                print("  cannot use", name, e)
    return None


things = [("jar", jar), ("mug", lambda: parts.made("mug", 3)), ("cylinder-white", lambda: parts.made("cylinder", 5, style="white")),
          ("lbracket", lambda: parts.made("lbracket", 2)), ("screwdriver", lambda: parts.made("screwdriver", 4)),
          ("shoe", lambda: pick(["shoe"])), ("bottle", lambda: pick(["bottle"])), ("toy", lambda: pick(["dino"])),
          ("box", lambda: pick(["box"]))]
for label, make in things:
    got = make()
    if got is None:
        print(label, "not found")
        continue
    meshes, (v, t), about = got
    t = np.asarray(t)
    work = tempfile.mkdtemp()
    how = dict(frames=4, heights=(55, 35, 15), bare=[(90, 68)], dist=(0.0, 0.0), seed=len(label), hand=False,
               warm=0.12 if label in ("jar", "shoe") else 0.0, light=0.65 if label in ("lbracket", "toy") else 1.0)
    F.film(work, meshes, how)
    cameras = np.load(work + "/cameras.npz")
    focal = float(cameras["focal"])
    K = np.float64([[focal, 0, F.W / 2], [0, focal, F.H / 2], [0, 0, 1]])
    cap, n, kept = cv2.VideoCapture(work + "/object.mp4"), 0, 0
    while True:
        ok, im = cap.read()
        if not ok:
            break
        Rt = cameras["object"][n]
        p = v @ Rt[:, :3].T + Rt[:, 3]
        xy = (p[:, :2] / p[:, 2:] * focal + [F.W / 2, F.H / 2]).astype(np.float32)
        truth = np.zeros((F.H, F.W), np.uint8)
        for tri in xy[t]:
            cv2.fillConvexPoly(truth, tri.astype(np.int32), 255)
        if n % 2 == 0:
            np.savez_compressed(f"{out}/{label}_{n:02d}.npz", im=im, truth=truth, K=K, R=Rt[:, :3], t=Rt[:, 3],
                                low=v.min(0), high=v.max(0))
            kept += 1
        n += 1
    print(label, about.get("name"), kept, "views", flush=True)
