"""Make phone-like videos of a shape whose truth is known, on a printed page.  usage: render.py OUTDIR "SHAPE"

Writes empty.mp4 (the bare page), object.mp4 and truth.npz (for score.py). Imitates a hand-held phone: three
circles at different heights, shake, motion blur, lens distortion, uneven light, glare, noise. SHAPE is a key of
experiments.SHAPES.
"""
import sys

import cv2
import numpy as np

import carve
from experiments import SHAPES

W, H, FOCAL = 1080, 1920, 1600.0
K = np.float64([[FOCAL, 0, W / 2], [0, FOCAL, H / 2], [0, 0, 1]])
DIST = np.float64([0.06, -0.12, 0, 0, 0])
PX = 6  # texture pixels per mm
TABLE = 700.0  # side of the table picture, mm
ORIGIN = np.float64([-245, -200])  # page mm of the table picture's corner
LIGHT = np.float64([0.45, -0.3, -0.84])  # towards the light; up is -z


def scene(rng):
    n = int(TABLE * PX)
    grain = cv2.resize(rng.normal(0, 1, (n // 3, 24)).astype(np.float32), (n, n))
    table = np.clip(np.float32([60, 105, 160]) + grain[..., None] * [9, 14, 18], 0, 255).astype(np.uint8)
    x, y = (-ORIGIN * PX).astype(int)
    page = table[y:y + 297 * PX, x:x + 210 * PX]
    page[:] = (236, 236, 234)
    letters = "abcdefghijklmnopqrstuvwxyz0123456789"
    for row in range(16, 290, 9):
        text = "".join(rng.choice(list(letters + "     "), 46))
        cv2.putText(page, text, (10 * PX, row * PX), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (45, 40, 40), 2, cv2.LINE_AA)
    for _ in range(14):  # some logos, so no two places look alike
        c = (int(rng.integers(15, 195)) * PX, int(rng.integers(15, 280)) * PX)
        cv2.circle(page, c, int(rng.integers(3, 9)) * PX, tuple(int(v) for v in rng.integers(30, 200, 3)), -1, cv2.LINE_AA)
    return table


def camera(angle, down, distance, aim):
    a, d = np.radians(angle), np.radians(down)
    eye = aim + distance * np.array([np.cos(d) * np.cos(a), np.cos(d) * np.sin(a), -np.sin(d)])
    forward = (aim - eye) / distance
    right = np.cross(forward, [0, 0, -1])
    right /= np.linalg.norm(right)
    R = np.array([right, np.cross(forward, right), forward])
    return R, -R @ eye


def pinhole(pts, R, t):
    p = pts @ R.T + t
    return (p[:, :2] / p[:, 2:]) * FOCAL + [W / 2, H / 2], p[:, 2]


def draw(table, mesh, R, t, shadow, rng):
    to_mm = np.array([[1 / PX, 0, ORIGIN[0]], [0, 1 / PX, ORIGIN[1]], [0, 0, 1]])
    homography = K @ np.column_stack([R[:, 0], R[:, 1], t]) @ to_mm
    im = cv2.warpPerspective(table, homography, (W, H), flags=cv2.INTER_LINEAR, borderValue=(90, 90, 90))
    if mesh is None:
        return im
    verts, tris, normals, colours = mesh
    dark = np.zeros((H, W), np.uint8)
    flat, _ = pinhole(shadow, R, t)
    for tri in flat[tris].astype(np.int32):
        cv2.fillConvexPoly(dark, tri, 255)
    soft = cv2.GaussianBlur(dark, (31, 31), 0)[..., None] / 255.0
    im = (im * (1 - 0.35 * soft)).astype(np.uint8)
    xy, depth = pinhole(verts, R, t)
    eye = -R.T @ t
    facing = np.einsum("ij,ij->i", normals, eye - verts[tris[:, 0]]) > 0
    half = LIGHT + (eye - verts.mean(0)) / np.linalg.norm(eye - verts.mean(0))
    half /= np.linalg.norm(half)
    shade = 0.35 + 0.65 * np.clip(normals @ LIGHT, 0, 1)
    shine = 140 * np.clip(normals @ half, 0, 1) ** 40
    for i in np.argsort(-depth[tris].mean(1)):
        if facing[i]:
            colour = np.clip(colours[i] * shade[i] + shine[i], 0, 255)
            cv2.fillConvexPoly(im, xy[tris[i]].astype(np.int32), [int(c) for c in colour], cv2.LINE_AA)
    return im


def phone(im, moved, rng, maps, light):
    """What the lens, the hand and the sensor do to a clean picture."""
    im = cv2.remap(im, *maps, cv2.INTER_LINEAR, borderValue=(90, 90, 90))
    length = int(min(np.linalg.norm(moved) * 0.5, 15))
    if length > 1:
        kernel = np.zeros((2 * length + 1,) * 2, np.float32)
        step = moved / np.linalg.norm(moved) * length / 2
        cv2.line(kernel, tuple((length - step).astype(int)), tuple((length + step).astype(int)), 1.0, 1)
        im = cv2.filter2D(im, -1, kernel / kernel.sum())
    noisy = im * light + rng.normal(0, 3, im.shape)
    return np.clip(noisy, 0, 255).astype(np.uint8)


def main(out, name):
    rng = np.random.default_rng(7)
    table = scene(rng)
    carve.VOXEL = 1.5
    axes = [np.arange(30, 181, 1.5), np.arange(60, 241, 1.5), np.arange(-110, 2, 1.5)]
    pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    field = SHAPES[name](pts).astype(np.float32).reshape([len(a) for a in axes])
    verts, tris = carve.surface(field, axes)
    normals = np.cross(verts[tris[:, 1]] - verts[tris[:, 0]], verts[tris[:, 2]] - verts[tris[:, 0]])
    normals /= np.linalg.norm(normals, axis=1, keepdims=True) + 1e-12
    mid = verts[tris].mean(1)
    if np.einsum("ij,ij->i", mid - verts.mean(0), normals).sum() < 0:
        normals = -normals
    speckle = np.sin(mid @ [0.35, 0.21, 0.4]) * np.sin(mid @ [-0.17, 0.43, 0.11])
    colours = np.float64([150, 110, 70]) + 30 * speckle[:, None]
    shadow = verts - LIGHT * (verts[:, 2] / LIGHT[2])[:, None]
    mesh = (verts, tris, normals, colours)

    np.savez(f"{out}/truth.npz", size=np.ptp(verts, axis=0), rotation=np.eye(3), centre=(verts.max(0) + verts.min(0)) / 2)

    grid = np.stack(np.meshgrid(np.arange(W), np.arange(H)), -1).reshape(-1, 1, 2).astype(np.float64)
    ideal = cv2.undistortPoints(grid, K, DIST, P=K).reshape(H, W, 2).astype(np.float32)
    maps = (ideal[..., 0], ideal[..., 1])
    yy, xx = np.mgrid[0:H, 0:W]
    vignette = 1.04 - 0.3 * (((xx - W / 2) ** 2 + (yy - H / 2) ** 2) / (H / 2) ** 2)
    aim = np.float64([105, 148, -25])

    for file, shots, thing in (("empty", [(a, 68, 520) for a in np.linspace(80, 100, 60)], None),
                               ("object", [(a, d, r) for d, r in ((62, 480), (40, 470), (18, 450))
                                           for a in np.linspace(0, 360, 90, endpoint=False)], mesh)):
        video = cv2.VideoWriter(f"{out}/{file}.mp4", cv2.VideoWriter_fourcc(*"mp4v"), 30, (W, H))
        shake, last = np.zeros(3), None
        for n, (angle, down, distance) in enumerate(shots):
            shake = 0.85 * shake + rng.normal(0, 1.6, 3)
            R, t = camera(angle + shake[0] * 0.15, down + shake[1] * 0.15, distance + shake[2], aim + shake)
            here = pinhole(aim[None], R, t)[0][0] + 8 * np.sin([n / 7, n / 11])
            moved = np.zeros(2) if last is None else here - last + rng.normal(0, 3, 2)
            last = here
            glare = 1 + 0.25 * np.exp(-((xx - W * (0.5 + 0.4 * np.sin(n / 40))) ** 2 + (yy - H * 0.55) ** 2) / 180 ** 2)
            video.write(phone(draw(table, thing, R, t, shadow, rng), moved, rng, maps, (vignette * glare)[..., None]))
        video.release()
        print(file, len(shots), "frames", flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:3])
