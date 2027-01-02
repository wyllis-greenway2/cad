"""One sheet of finished models: the truth, today's scan, and depth shaping on both kinds of outline.   usage: picture.py (after full.py)"""
import sys
from pathlib import Path

import cv2
import numpy as np
import open3d as o3d

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "bench"))
from case import CASES, DATA  # noqa: E402

ROWS = [("bracket__plain", "L bracket"), ("pocket_box__textured", "box with pockets"), ("block__plain", "block"), ("cup__plain", "cup")]
COLS = ["true part", "today's scan", "+ depth shaping", "+ depth outlines too"]


def draw(v, t, size=360):
    mid = np.float32([105, 148, -30])
    eye = mid + np.float32([150, 170, -200])  # up is -z
    f = (mid - eye) / np.linalg.norm(mid - eye)
    r = np.cross(f, [0, 0, -1]); r /= np.linalg.norm(r)
    u = np.cross(r, f)
    g = (np.arange(size) + 0.5) / size * 150 - 75
    gx, gy = np.meshgrid(g, -g)
    o = eye + gx[..., None] * r + gy[..., None] * u
    rays = np.concatenate([o, np.broadcast_to(f, o.shape)], -1).astype(np.float32)
    s = o3d.t.geometry.RaycastingScene()
    s.add_triangles(np.float32(v), np.uint32(t))
    hit = s.cast_rays(o3d.core.Tensor(rays))
    n = hit["primitive_normals"].numpy()
    light = np.float32([0.3, 0.8, -0.55]); light /= np.linalg.norm(light)
    shade = 60 + 170 * np.abs(n @ light)
    return np.where(np.isfinite(hit["t_hit"].numpy()), shade, 255).astype(np.uint8)


def label(text, w, h=30):
    im = np.full((h, w), 255, np.uint8)
    cv2.putText(im, text, (8, 21), cv2.FONT_HERSHEY_SIMPLEX, 0.6, 0, 1, cv2.LINE_AA)
    return im


sheet = [np.hstack([label(c, 360) for c in COLS])]
for key, title in ROWS:
    name = f"{key}__phone__v144"
    meshes = [np.load(CASES / name / "truth.npz"), np.load(DATA / "real" / "work" / name / "model" / "mesh_world.npz"),
              np.load(CASES / f"{name}__P" / "result_mono_noisy_drop.npz"), np.load(CASES / f"{name}__D" / "result_mono_noisy_drop.npz")]
    sheet.append(label(title, 1440))
    sheet.append(np.hstack([draw(m["verts"], m["tris"] if "tris" in m else m["faces"]) for m in meshes]))
(HERE / "pictures").mkdir(exist_ok=True)
cv2.imwrite(str(HERE / "pictures" / "finished.jpg"), np.vstack(sheet), [cv2.IMWRITE_JPEG_QUALITY, 88])
