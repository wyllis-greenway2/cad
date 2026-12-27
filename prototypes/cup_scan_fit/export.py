"""Write cup.stl and preview.png from the fit.  usage: export.py DIR [measured_line_mm]

The silhouettes cannot see inside the cup: WALL and FLOOR are GUESSES, not measurements.
The handle is a second shell that overlaps the body (no boolean union).
"""
import sys

import cv2
import numpy as np

import fit

WALL, FLOOR = 4.5, 8.0  # guessed, mm
SEG = 96


def strip(a, b):
    """Triangles joining two loops of equal length."""
    a2, b2 = np.roll(a, -1, axis=0), np.roll(b, -1, axis=0)
    return np.concatenate([np.stack([a, a2, b2], 1), np.stack([a, b2, b], 1)])


def mesh(b, h):
    H, radii = b[2], b[3:]
    z = H * fit.LEVELS
    zi = np.linspace(FLOOR, H, 12)
    profile = [(0.01, 0)] + list(zip(radii, z)) + list(zip(np.interp(zi, z, radii) - WALL, zi))[::-1] + [(0.01, FLOOR)]
    t = np.linspace(0, 2 * np.pi, SEG, endpoint=False)
    loops = [np.c_[r * np.cos(t), r * np.sin(t), np.full(SEG, y)] for r, y in profile]
    body = np.concatenate([strip(p, q) for p, q in zip(loops, loops[1:])])
    # Handle, moved to the same frame: axis at the origin, height upwards.
    sections = [(s - [b[0], b[1], 0]) * [1, -1, -1] for s in fit.handle_sections(b, h)]
    handle = [strip(q, p) for p, q in zip(sections, sections[1:])]
    for end, flip in ((sections[0], False), (sections[-1], True)):
        c = np.repeat(end.mean(0)[None], len(end), 0)
        tri = np.stack([end, np.roll(end, -1, 0), c], 1)
        handle.append(tri if flip else tri[:, ::-1])
    return np.concatenate([body] + handle)


def render(tris, yaw, pitch, size=600):
    cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
    R = np.array([[1, 0, 0], [0, sp, -cp], [0, cp, sp]]) @ np.array([[cy, -sy, 0], [sy, cy, 0], [0, 0, 1]])
    centre = (tris.reshape(-1, 3).max(0) + tris.reshape(-1, 3).min(0)) / 2
    v = (tris - centre) @ R.T
    normal = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])
    normal /= np.linalg.norm(normal, axis=1, keepdims=True) + 1e-12
    shade = 60 + 180 * np.abs(normal @ np.array([0.3, -0.5, 0.81]))
    img = np.full((size, size, 3), 255, np.uint8)
    scale = size / max(190, 1.1 * np.linalg.norm(np.ptp(tris.reshape(-1, 3), axis=0)))  # whole object in view
    for i in np.argsort(v[:, :, 2].mean(1)):  # far to near
        pts = (v[i, :, :2] * [scale, scale] + size / 2).astype(np.int32)
        cv2.fillConvexPoly(img, pts, (int(shade[i]),) * 3, cv2.LINE_AA)
    return img


def main(folder, line_mm=100.0):
    f = np.load(folder + "/fit.npz")
    tris = mesh(f["b"], f["h"]) * (float(line_mm) / 100)
    rec = np.zeros(len(tris), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")])
    rec["v"] = tris
    with open(folder + "/cup.stl", "wb") as out:
        out.write(b"cup fit".ljust(80, b" ") + np.uint32(len(tris)).tobytes() + rec.tobytes())
    unscaled = mesh(f["b"], f["h"])
    angle = np.arctan2(-np.sin(f["h"][0]), np.cos(f["h"][0]))
    views = [render(unscaled, -angle, 0.45), render(unscaled, -angle - 1.2, 0.9)]
    cv2.imwrite(folder + "/preview.png", np.hstack(views))


if __name__ == "__main__":
    main(*sys.argv[1:])
