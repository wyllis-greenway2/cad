"""Ray traced phone-like video of a truth shape on the printed page.

usage: render.py SHAPE LOOK CAPTURE [VIEWS_PER_RING]     (writes one case folder, see ../BENCH.md)

LOOK: textured (matte, fine 3D texture), plain (matte, one colour), glossy (plain with a strong highlight),
and from round 2: wood (grain, low contrast), faint (the texture at a tenth of its contrast), logo (plain with a
few printed marks), ceramic (pale, glossy, a faint embossed band).
CAPTURE: clean (no lens distortion, blur or noise; cameras exactly on their rings) or phone (shake, roll,
motion blur, lens distortion, uneven light, glare, noise: scan-fresh's imitation), and from round 2: turntable
(the page and the object turn on a disc, the phone, the room and the lamp stand still; phone-like frames) and
turntable_clean (the same with clean frames). Any look goes with any capture.

Light: one soft lamp (an area light, so shadows have soft edges) plus light from all round. What the lamp and the
surroundings reach is worked out once per shape, at every mesh corner and on the table, by shadow rays. That part
does not depend on the camera; the highlight does.
"""
import json
import os
import sys
import zlib
from pathlib import Path

import cv2
import numpy as np
import open3d as o3d
from scipy import ndimage

import fresh
import shapes
from case import CASES, DATA

W, H = 720, 1280
SS = 2  # rays per pixel, each way
FOCAL = fresh.render.FOCAL * W / fresh.render.W  # the same lens as scan-fresh's render, fewer pixels
K = np.float64([[FOCAL, 0, (W - 1) / 2], [0, FOCAL, (H - 1) / 2], [0, 0, 1]])
DIST = fresh.render.DIST
PX, ORIGIN, TABLE = fresh.render.PX, fresh.render.ORIGIN, fresh.render.TABLE
LIGHT = fresh.render.LIGHT / np.linalg.norm(fresh.render.LIGHT)  # towards the lamp; up is -z
LAMP = 0.09  # the lamp's radius as seen from the object (tan of about 5 degrees)
SUN, SKY = 0.9, 0.4  # strength of the lamp and of the light from all round
BOUNCE, INSIDE = 0.55, 0.12  # light from all round that comes off the table, and off the object itself
RINGS = ((20, 450), (45, 470), (65, 480))  # degrees looking down, mm from the aim point
GREY = (90, 90, 90)  # beyond the table
PAGE_SEED = 7  # scan-fresh's page
# base colour BGR 0..255, texture on/off, highlight (strength, sharpness)
LOOKS = {"textured": ((105, 140, 175), True, (0.03, 16)),
         "plain": ((150, 110, 70), False, (0.03, 16)),
         "glossy": ((150, 110, 70), False, (0.8, 150)),
         # round 2. What is painted on them is in paint() below.
         "wood": ((105, 150, 190), True, (0.05, 24)),
         "faint": ((105, 140, 175), True, (0.03, 16)),
         "logo": ((150, 110, 70), False, (0.03, 16)),
         "ceramic": ((208, 222, 230), False, (0.8, 150))}
NOISY_PX = 3.5  # error of each page mark, pixels, when imitating the page finder's camera positions
THREADS = fresh.THREADS


def linear(srgb):
    return (np.float32(srgb) / 255) ** 2.2


def sphere_dirs(n):
    """n directions spread evenly over the sphere."""
    i = np.arange(n) + 0.5
    z, a = 1 - 2 * i / n, i * np.pi * (3 - np.sqrt(5))
    return np.c_[np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z].astype(np.float32)


def lamp_dirs(n, light=None):
    """n directions spread over the lamp's disc."""
    light = LIGHT if light is None else light
    i = np.arange(n) + 0.5
    r, a = LAMP * np.sqrt(i / n), i * np.pi * (3 - np.sqrt(5))
    side = np.cross(light, [0, 0, 1.0])
    side /= np.linalg.norm(side)
    d = light + np.outer(r * np.cos(a), side) + np.outer(r * np.sin(a), np.cross(light, side))
    return (d / np.linalg.norm(d, axis=1, keepdims=True)).astype(np.float32)


class Model:
    """A truth shape ready to draw: mesh, ray scene, and the light each mesh corner gets."""

    def __init__(self, name):
        self.name = name
        cache = DATA / "truth" / f"{name}.npz"
        if not cache.exists():
            cache.parent.mkdir(parents=True, exist_ok=True)
            np.savez_compressed(cache, **shapes.truth(name))
        self.truth_file = cache
        z = np.load(cache)
        self.verts, self.tris, self.normals = z["verts"], z["tris"], z["normals"]
        self.scene = o3d.t.geometry.RaycastingScene(nthreads=THREADS)
        self.scene.add_triangles(self.verts, self.tris.astype(np.uint32))
        lo, hi = self.verts.min(0), self.verts.max(0)
        self.lo, self.hi = lo, hi
        self.corners = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
        self.aim = np.float64([shapes.CX, shapes.CY, lo[2] / 2])
        self.lamp, self.sky = self.lit(self.verts + 0.05 * self.normals, self.normals)

    def blocked(self, start, direction):
        rays = np.concatenate([start, np.broadcast_to(direction, start.shape)], 1).astype(np.float32)
        return self.scene.test_occlusions(o3d.core.Tensor(rays), nthreads=THREADS).numpy()

    def lit(self, pts, normals):
        """Per point: share of the lamp it sees (0..1), and light from all round (1 = open sky)."""
        pts = pts.astype(np.float32)
        lamp = np.zeros(len(pts), np.float32)
        for d in lamp_dirs(48):
            lamp += ~self.blocked(pts, d)
        sky, weight = np.zeros(len(pts), np.float32), np.zeros(len(pts), np.float32)
        for d in sphere_dirs(160):
            w = np.maximum(normals @ d, 0)
            use = w > 0
            got = np.where(self.blocked(pts[use], d), INSIDE, BOUNCE if d[2] > 0 else 1.0)
            sky[use] += w[use] * got
            weight += w
        return lamp / 48, sky / np.maximum(weight, 1e-6)

    def lamp_share(self, pts, light, n=48):
        """Share of a lamp towards `light` that each point sees (0..1)."""
        pts = pts.astype(np.float32)
        lamp = np.zeros(len(pts), np.float32)
        for d in lamp_dirs(n, light):
            lamp += ~self.blocked(pts, d)
        return lamp / n


def table_picture(model=None):
    """scan-fresh's table and page, with the object's shadow painted in. Three sizes, for looking from far."""
    table = fresh.render.scene(np.random.default_rng(PAGE_SEED))
    if model is not None:
        step = 0.5  # mm
        lo = np.maximum(model.lo[:2] - 170, ORIGIN + 1)
        hi = np.minimum(model.hi[:2] + 170, ORIGIN + TABLE - 1)
        xs, ys = np.arange(lo[0], hi[0], step), np.arange(lo[1], hi[1], step)
        gx, gy = np.meshgrid(xs, ys)
        pts = np.c_[gx.ravel(), gy.ravel(), np.full(gx.size, -0.02)]
        lamp, sky = model.lit(pts, np.broadcast_to(np.float32([0, 0, -1]), pts.shape))
        light = (SKY * sky + SUN * -LIGHT[2] * lamp) / (SKY + SUN * -LIGHT[2])
        light = cv2.GaussianBlur(light.reshape(gx.shape), (0, 0), 1.0)
        edge = np.minimum.reduce([gx - lo[0], hi[0] - gx, gy - lo[1], hi[1] - gy]) / 30  # fade out: no seam
        light = 1 + (light - 1) * np.clip(edge, 0, 1)
        x0, y0 = np.round((lo - ORIGIN) * PX).astype(int)
        n = int(step * PX)
        big = cv2.resize(light, None, fx=n, fy=n, interpolation=cv2.INTER_LINEAR)
        part = table[y0:y0 + big.shape[0], x0:x0 + big.shape[1]]
        part[:] = np.clip(255 * (linear(part) * big[..., None]) ** (1 / 2.2) + 0.5, 0, 255)
    half = cv2.resize(table, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    return [table, half, cv2.resize(half, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)]


def pixel_dirs(dist, ss):
    """Camera-space ray (x, y, 1) of every sub-pixel, [H*ss, W*ss, 3] float32; lens distortion included."""
    xs, ys = (np.arange(W * ss) + 0.5) / ss - 0.5, (np.arange(H * ss) + 0.5) / ss - 0.5
    grid = np.stack(np.meshgrid(xs, ys), -1).reshape(-1, 1, 2)
    flat = cv2.undistortPoints(grid, K, dist).reshape(H * ss, W * ss, 2)
    return np.dstack([flat, np.ones(flat.shape[:2])]).astype(np.float32)


NOISE = np.random.default_rng(3).random((3, 48, 48, 48)).astype(np.float32)


def texture(p):
    """Fine 3D pattern, per point and colour channel, about 0.45..1.25: 1.3 mm speckle over 6 mm blotches."""
    out = np.empty((len(p), 3), np.float32)
    for c in range(3):
        fine = ndimage.map_coordinates(NOISE[c], (p / 1.3 + 7 * c).T, order=1, mode="grid-wrap")
        wide = ndimage.map_coordinates(NOISE[(c + 1) % 3], (p / 6.0).T, order=1, mode="grid-wrap")
        blotch = ndimage.map_coordinates(NOISE[0], (p / 6.0 + 11).T, order=1, mode="grid-wrap")  # all channels
        out[:, c] = 0.45 + 0.4 * fine + 0.15 * wide + 0.25 * blotch
    return out


def noise(c, q):
    return ndimage.map_coordinates(NOISE[c], q.T, order=1, mode="grid-wrap")


def wood(p):
    """Grain: growth rings 2 to 3 mm apart round an axis that lies along x below the object, and fine streaks
    along it. About 0.85..1.1, a quarter of the contrast of `textured`, and nearly nothing along the grain."""
    q = p - np.float32([shapes.CX, shapes.CY + 25, 70])
    across = np.hypot(q[:, 1] + 0.12 * q[:, 0], q[:, 2] - 0.2 * q[:, 0])  # the axis leans a little
    ring = 0.5 + 0.5 * np.sin(2 * np.pi * (across / 2.6 + 1.6 * noise(0, p / np.float32([60, 14, 14]))))
    streak = noise(1, p / np.float32([18, 0.9, 0.9])) - 0.5
    m = 1.04 - 0.14 * ring ** 3 + 0.10 * streak
    return 1 + (m - 1)[:, None] * np.float32([1.3, 1.0, 0.8])  # dark rings are browner, not greyer


LOGOS = (("CAD", (35, 35, 40)), ("27", (40, 40, 200)), ("ml", (35, 35, 40)), ("O=", (230, 230, 230)), ("X4", (35, 35, 40)))
LOGO_PX = 10  # bitmap pixels per mm; a mark is 22 x 11 mm, its strokes 1.2 mm


def logos(model):
    """Five printed marks: where (a mesh corner), facing, right and down on the surface, bitmap, ink. Spread over
    the open outside of the shape (farthest first), seeded by the shape's name."""
    if not hasattr(model, "logos"):
        rng = np.random.default_rng(zlib.crc32(model.name.encode()))
        ok = np.nonzero((model.normals[:, 2] < 0.3) & (model.sky > 0.55))[0]
        ok = ok[rng.choice(len(ok), min(len(ok), 20000), replace=False)]
        from scipy.spatial import cKDTree
        near = cKDTree(model.verts).query_ball_point(model.verts[ok], 9.0)  # keep places with room for a mark:
        full = np.median([len(k) for k in near])  # the surface runs on for 9 mm all round, facing much the same way
        roomy = [len(k) > 0.8 * full and (model.normals[k] @ model.normals[i] > 0.8).mean() > 0.9 for i, k in zip(ok, near)]
        ok = ok[np.array(roomy)] if sum(roomy) >= len(LOGOS) else ok
        pick, far = [ok[0]], np.full(len(ok), np.inf)
        for _ in LOGOS[1:]:
            far = np.minimum(far, np.linalg.norm(model.verts[ok] - model.verts[pick[-1]], axis=1))
            pick.append(ok[far.argmax()])
        model.logos = []
        for i, (text, ink) in zip(pick, LOGOS):
            n = model.normals[i].astype(np.float64)
            right = np.cross([0, 0, 1.0], -n)
            right = right / np.linalg.norm(right) if np.linalg.norm(right) > 0.3 else np.float64([1, 0, 0])
            down = np.cross(-n, right)
            bitmap = np.zeros((11 * LOGO_PX, 22 * LOGO_PX), np.uint8)
            cv2.putText(bitmap, text, (8, 90), cv2.FONT_HERSHEY_DUPLEX, 3.2, 255, 12, cv2.LINE_AA)
            model.logos.append((model.verts[i].astype(np.float64), n, right, down / np.linalg.norm(down),
                                np.float32(bitmap) / 255, ink))
    return model.logos


def band(p, top):
    """Height of the ceramic look's embossing in mm (0 to about 0.2): a belt round the object between 45% and 62%
    of its height, with a raised rim and a dimple pattern 6 mm apart. Too low to be in the truth; it only tilts
    the shading."""
    h = -p[:, 2] / top
    belt = np.clip((h - 0.45) / 0.012, 0, 1) * np.clip((0.62 - h) / 0.012, 0, 1)
    belt = belt * belt * (3 - 2 * belt)
    return belt * (0.10 + 0.08 * np.sin(2 * np.pi * (p[:, 0] + p[:, 1]) / 6) * np.sin(2 * np.pi * (p[:, 0] - p[:, 1] + 2 * p[:, 2]) / 6))


def paint(look, model, p, n):
    """What a look puts on the surface: the colour (linear, [m,3]) and the normal to shade with."""
    base = LOOKS[look][0]
    if look == "wood":
        return linear(np.clip(np.float32(base) * wood(p), 0, 255)), n
    if look == "faint":
        return linear(np.clip(np.float32(base) * (0.85 + 0.1 * (texture(p) - 0.85)), 0, 255)), n
    if LOOKS[look][1]:
        return linear(np.clip(np.float32(base) * texture(p), 0, 255)), n
    colour = np.broadcast_to(linear(base), p.shape)
    if look == "logo":
        colour = colour.copy()
        for at, facing, right, down, bitmap, ink in logos(model):
            q = p - at
            u, v = (q @ right + 11) * LOGO_PX, (q @ down + 5.5) * LOGO_PX
            near = (np.abs(q @ facing) < 3) & (n @ facing > 0.5) & (u > 0) & (u < bitmap.shape[1] - 1) & (v > 0) & (v < bitmap.shape[0] - 1)
            a = ndimage.map_coordinates(bitmap, [v[near], u[near]], order=1)[:, None]
            colour[near] = (1 - a) * colour[near] + a * linear(ink)
    if look == "ceramic":
        top = float(-model.lo[2])
        colour = colour * (0.985 + 0.03 * noise(2, p / 9.0))[:, None]  # the glaze is not perfectly even
        slope = np.stack([band(p + d, top) - band(p - d, top) for d in np.eye(3, dtype=np.float32) * 0.05], 1) / 0.1
        n = n - (slope - (slope * n).sum(1, keepdims=True) * n)  # tilt by the embossing's slope along the surface
        n = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
    return colour, n


def glaze(p, ray, n, angle):
    """What a glazed surface mirrors of the room, added to the ceramic look: a bright window with a cross bar
    (40 degrees wide, to one side of where the walk-around starts), a pale ceiling, a dim rest. ray: from the eye,
    n: normals, both in page coordinates; angle: how far the disc is turned (0 in a walk-around, where the room
    stands still on the page). Strength follows the angle of view as on glass (4% head on, all at a glance)."""
    ray = ray / np.linalg.norm(ray, axis=1, keepdims=True)
    cos = -(ray * n).sum(1, keepdims=True)
    r = (ray + 2 * cos * n) @ turned(-angle).T.astype(np.float32)  # mirrored, in the room's coordinates
    around = np.degrees(np.arctan2(r[:, 1], r[:, 0]))
    up = -r[:, 2] / (np.hypot(r[:, 0], r[:, 1]) + 1e-6)
    soft = lambda v, lo, hi, w: np.clip((v - lo) / w, 0, 1) * np.clip((hi - v) / w, 0, 1)
    pane = soft(around, 35, 75, 2) * soft(up, 0.1, 0.9, 0.04)
    pane = pane * (1 - soft(around, 53.5, 56.5, 0.5)) * (1 - soft(up, 0.47, 0.53, 0.01))
    room = 0.25 + 6 * pane + 1.2 * np.clip((up - 2.0) / 0.5, 0, 1)
    m = ray + 2 * cos * n  # looking down, the glaze mirrors the white sheet where that is what lies there
    with np.errstate(divide="ignore", invalid="ignore"):
        far = np.where(m[:, 2] > 1e-3, -p[:, 2] / m[:, 2], -1)
    x, y = p[:, 0] + far * m[:, 0], p[:, 1] + far * m[:, 1]
    room = np.where((far > 0) & (x > 0) & (x < 210) & (y > 0) & (y < 297), 0.85, room)
    return (0.04 + 0.96 * (1 - np.clip(cos[:, 0], 0, 1)) ** 5) * room


def turned(angle):
    a = np.radians(angle)
    return np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])


class Turntable:
    """The "turntable" capture: the page lies on a disc that turns under the object; the phone, the room and the
    lamp stand still. Everything is still worked out in page coordinates, where the camera goes round as in a
    walk-around. So in page coordinates the lamp goes round with the camera, and whatever is off the disc (the
    room's table, 1.2 m square, and the wall behind it) goes round with it too."""
    RADIUS = 200.0  # of the disc, mm, middle at the page's middle
    HALF, ROOM_PX = 600.0, 2  # half the room table's side in mm; its picture's pixels per mm
    WALL_PX, WALL_UP, WALL_DOWN = 6, 0.7, 1.6  # wall picture: pixels per degree round; slope it covers up and down

    def __init__(self):
        rng = np.random.default_rng(11)
        table = fresh.render.scene(np.random.default_rng(PAGE_SEED))
        middle = tuple(int(v) for v in np.round((np.float64([shapes.CX, shapes.CY]) - ORIGIN) * PX))
        cv2.circle(table, middle, int(self.RADIUS * PX) - 6, (40, 40, 40), 12, cv2.LINE_AA)  # the disc's rim
        half = cv2.resize(table, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
        self.mips = [table, half, cv2.resize(half, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)]
        n = int(2 * self.HALF * self.ROOM_PX)
        soft = lambda size, blur: cv2.resize(cv2.GaussianBlur(rng.normal(0, 1, (size, size, 3)).astype(np.float32), (0, 0), blur), (n, n))
        cloth = np.float32([120, 150, 140]) + 38 * soft(n // 8, 1.2) + 60 * soft(n // 80, 1.5)  # mottled, 5 and 60 mm
        for k in range(0, n, 90 * self.ROOM_PX):  # a check pattern every 90 mm
            cloth[k:k + 8 * self.ROOM_PX] *= 0.8
            cloth[:, k:k + 8 * self.ROOM_PX] *= 0.8
        for _ in range(40):  # things lying on the table
            c = tuple(int(v) for v in rng.integers(0, n, 2))
            cv2.circle(cloth, c, int(rng.integers(8, 30)) * self.ROOM_PX, tuple(float(v) for v in rng.integers(30, 230, 3)), -1, cv2.LINE_AA)
        self.cloth = np.clip(cv2.GaussianBlur(cloth, (0, 0), 1.5), 0, 255).astype(np.uint8)
        w, h = 360 * self.WALL_PX, int((self.WALL_UP + self.WALL_DOWN) * 400)
        wall = np.float32([150, 160, 165]) + 25 * cv2.resize(rng.normal(0, 1, (8, 48, 3)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
        for _ in range(160):  # furniture, frames, books: still things with edges, in dull colours
            x, y = int(rng.integers(0, w)), int(rng.integers(0, h))
            colour = rng.integers(40, 220) + rng.integers(-35, 35, 3)
            cv2.rectangle(wall, (x, y), (x + int(rng.integers(10, 160)), y + int(rng.integers(10, 200))),
                          tuple(float(v) for v in colour), -1 if rng.random() < 0.7 else 6)
        wall[int(self.WALL_UP * 400):] = wall[int(self.WALL_UP * 400):] * 0.55 + 20  # below eye level: the floor, darker
        self.wall = np.clip(cv2.GaussianBlur(wall, (0, 0), 2), 0, 255).astype(np.uint8)
        self.angle, self.light, self.lamp, self.ground = 0.0, LIGHT, None, None

    def turn(self, angle, model):
        """Set the disc to `angle` (degrees; the camera's angle round the object in page coordinates)."""
        self.angle = angle
        self.light = turned(angle) @ LIGHT
        self.ground = None
        if model is None:
            return
        self.lamp = model.lamp_share(model.verts + 0.05 * model.normals, self.light)
        if not hasattr(model, "ground_sky"):  # light from all round on the disc: the same at every angle
            lo, hi = np.maximum(model.lo[:2] - 170, ORIGIN + 1), np.minimum(model.hi[:2] + 170, ORIGIN + TABLE - 1)
            gx, gy = np.meshgrid(np.arange(lo[0], hi[0], 1.0), np.arange(lo[1], hi[1], 1.0))
            pts = np.c_[gx.ravel(), gy.ravel(), np.full(gx.size, -0.02)]
            sky = model.lit(pts, np.broadcast_to(np.float32([0, 0, -1]), pts.shape))[1].reshape(gx.shape)
            edge = np.minimum.reduce([gx - lo[0], hi[0] - gx, gy - lo[1], hi[1] - gy]) / 30
            model.ground_sky = (lo, 1 + (cv2.GaussianBlur(sky, (0, 0), 0.7) - 1) * np.clip(edge, 0, 1))
        lo, hi = model.lo[:2] - 110, model.hi[:2] + 110  # a shadow is at most 0.65 of the height long
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0], 1.0), np.arange(lo[1], hi[1], 1.0))
        lamp = model.lamp_share(np.c_[gx.ravel(), gy.ravel(), np.full(gx.size, -0.02)], self.light, 24)
        self.ground = (lo, cv2.GaussianBlur(lamp.reshape(gx.shape), (0, 0), 0.7), *model.ground_sky)

    def backdrop(self, im, C, d, s):
        """Put the still room round the disc and the object's shadow on the disc. im: the table picture as drawn
        ([h,w,3] uint8); C, d, s: camera middle, ray directions [h*w,3] and how far along each the page plane is."""
        shape = im.shape[:2]
        hit = s > 0
        x = np.where(hit, C[0] + s * d[:, 0], 1e6).astype(np.float32).reshape(shape)
        y = np.where(hit, C[1] + s * d[:, 1], 1e6).astype(np.float32).reshape(shape)
        back = turned(-self.angle)[:2, :2].astype(np.float32)  # page coordinates to the room's
        rx, ry = (back @ np.stack([x.ravel() - shapes.CX, y.ravel() - shapes.CY])).reshape(2, *shape)
        dx, dy = (back @ d[:, :2].T).reshape(2, *shape)
        around = np.degrees(np.arctan2(dy, dx)) % 360
        slope = np.clip(d[:, 2].reshape(shape) / np.hypot(dx, dy), -self.WALL_UP, self.WALL_DOWN)
        room = cv2.remap(self.wall, around * self.WALL_PX, (slope + self.WALL_UP) * 400, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        table = (np.abs(rx) < self.HALF) & (np.abs(ry) < self.HALF) & hit.reshape(shape)
        cloth = cv2.remap(self.cloth, (rx + self.HALF) * self.ROOM_PX, (ry + self.HALF) * self.ROOM_PX, cv2.INTER_LINEAR)
        room[table] = cloth[table]
        disc = np.hypot(x - shapes.CX, y - shapes.CY) < self.RADIUS
        im = np.where(disc[..., None], im, room)
        if self.ground is not None:
            lo, lamp, lo2, sky = self.ground
            lo, lo2 = np.float32(lo), np.float32(lo2)
            light = (SKY * cv2.remap(sky, x - lo2[0], y - lo2[1], cv2.INTER_LINEAR, borderValue=1.0)
                     + SUN * -LIGHT[2] * cv2.remap(lamp, x - lo[0], y - lo[1], cv2.INTER_LINEAR, borderValue=1.0)) / (SKY + SUN * -LIGHT[2])
            dark = (light < 0.997) & disc
            im[dark] = np.clip(255 * (linear(im[dark]) * light[dark][:, None]) ** (1 / 2.2) + 0.5, 0, 255)
        return im


def box_in_frame(model, R, t, dist):
    """Pixel rectangle that surely holds the object."""
    xy = cv2.projectPoints(model.corners, cv2.Rodrigues(R)[0], t, K, dist)[0].reshape(-1, 2)
    x0, y0 = np.clip(np.floor(xy.min(0)).astype(int) - 6, 0, [W, H])
    x1, y1 = np.clip(np.ceil(xy.max(0)).astype(int) + 7, 0, [W, H])
    return x0, y0, x1, y1


def draw(mips, model, look, R, t, dirs, dirs1, dist, stage=None):
    """One sharp frame (BGR uint8), its true outline (bool) and true object depth (float32 mm, nan elsewhere).
    stage: a Turntable set to this frame's angle, or None for a walk-around."""
    light = LIGHT if stage is None else stage.light
    C = (-R.T @ t).astype(np.float32)
    R32 = R.astype(np.float32)
    d = dirs.reshape(-1, 3) @ R32  # world directions, camera z = 1 along each
    with np.errstate(divide="ignore", invalid="ignore"):
        s = np.where(d[:, 2] > 1e-6, -C[2] / d[:, 2], -1)
        u = np.where(s > 0, (C[0] + s * d[:, 0] - ORIGIN[0]) * PX, -1e6).astype(np.float32).reshape(dirs.shape[:2])
        v = np.where(s > 0, (C[1] + s * d[:, 1] - ORIGIN[1]) * PX, -1e6).astype(np.float32).reshape(dirs.shape[:2])
        # table texture pixels under one sub-pixel, along the line of sight: picks the picture size
        spread = (s * (d * d).sum(1) / (FOCAL * SS * np.maximum(d[:, 2], 1e-6)) * PX).reshape(dirs.shape[:2])
    im = cv2.remap(mips[0], u, v, cv2.INTER_LINEAR, borderValue=GREY)
    for level, limit in ((1, 1.6), (2, 3.2)):
        far = spread > limit
        if far.any():
            f = 2 ** level
            small = cv2.remap(mips[level], (u + 0.5) / f - 0.5, (v + 0.5) / f - 0.5, cv2.INTER_LINEAR, borderValue=GREY)
            im[far] = small[far]
    if stage is not None:
        im = stage.backdrop(im, C, d, s)
    mask, depth = np.zeros((H, W), bool), np.full((H, W), np.nan, np.float32)
    if model is None:
        return cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA), mask, depth

    x0, y0, x1, y1 = box_in_frame(model, R, t, dist)
    part = d.reshape(dirs.shape)[y0 * SS:y1 * SS, x0 * SS:x1 * SS].reshape(-1, 3)
    rays = np.concatenate([np.broadcast_to(C, part.shape), part], 1)
    got = model.scene.cast_rays(o3d.core.Tensor(rays), nthreads=THREADS)
    far = got["t_hit"].numpy()
    hit = np.isfinite(far)
    tri = model.tris[got["primitive_ids"].numpy()[hit]]
    uv = got["primitive_uvs"].numpy()[hit]
    w = np.c_[1 - uv.sum(1), uv]  # weights of the triangle's three corners
    ray = part[hit]
    p = C + far[hit, None] * ray
    n = np.einsum("ij,ijk->ik", w, model.normals[tri])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    lamp = np.einsum("ij,ij->i", w, (model.lamp if stage is None else stage.lamp)[tri])
    sky = np.einsum("ij,ij->i", w, model.sky[tri])
    shine, sharp = LOOKS[look][2]
    colour, n = paint(look, model, p, n)
    facing = np.maximum(n @ light.astype(np.float32), 0)
    out = colour * ((SKY * sky + SUN * lamp * facing) / (SKY + SUN * -LIGHT[2]))[:, None]
    to_eye = -ray / np.linalg.norm(ray, axis=1, keepdims=True)
    half = to_eye + light.astype(np.float32)
    half /= np.linalg.norm(half, axis=1, keepdims=True)
    out = out + (shine * lamp * (facing > 0) * np.maximum(np.einsum("ij,ij->i", n, half), 0) ** sharp)[:, None]
    if look == "ceramic":
        out = out + (glaze(p, ray, n, 0.0 if stage is None else stage.angle) * np.clip(2 * sky - 0.6, 0, 1))[:, None]
    box = im[y0 * SS:y1 * SS, x0 * SS:x1 * SS]
    flat = box.reshape(-1, 3)
    flat[hit] = 255 * np.clip(out, 0, 1) ** (1 / 2.2) + 0.5
    im[y0 * SS:y1 * SS, x0 * SS:x1 * SS] = flat.reshape(box.shape)

    mid = (dirs1[y0:y1, x0:x1].reshape(-1, 3) @ R32)
    far = model.scene.cast_rays(o3d.core.Tensor(np.concatenate([np.broadcast_to(C, mid.shape), mid], 1)),
                                nthreads=THREADS)["t_hit"].numpy().reshape(y1 - y0, x1 - x0)
    mask[y0:y1, x0:x1] = np.isfinite(far)
    depth[y0:y1, x0:x1] = np.where(np.isfinite(far), far, np.nan)
    return cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA), mask, depth


def hand_and_sensor(im, moved, rng, light):
    """Hand and sensor on a sharp frame: motion blur, uneven light, noise. scan-fresh's render.phone with one
    thing put right: its blur line is drawn from whole-pixel ends that are both rounded down, which moves the
    whole picture half a pixel right and down in most blurred frames. Here the line's ends keep their fractions,
    so the blur is centred and the frame stays where cams.npz says. Draws from rng exactly as the original does.
    """
    length = int(min(np.linalg.norm(moved) * 0.5, 15))
    if length > 1:
        kernel = np.zeros((2 * length + 1,) * 2, np.float32)
        step = moved / np.linalg.norm(moved) * length / 2
        ends = [tuple(int(v) for v in np.round((length + k * step) * 256)) for k in (-1, 1)]
        cv2.line(kernel, ends[0], ends[1], 1.0, 1, cv2.LINE_AA, 8)
        kernel = (kernel + kernel[::-1, ::-1]) / 2  # the same either way along the line: no shift at all
        im = cv2.filter2D(im, -1, kernel / kernel.sum())
    noisy = im * light + rng.normal(0, 3, im.shape)
    return np.clip(noisy, 0, 255).astype(np.uint8)


def roll(R, t, degrees):
    a = np.radians(degrees)
    turn = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    return turn @ R, turn @ t


def disturb(R, t, dist, mask, rng):
    """The camera a page finder would report: located from marks on the page, each seen NOISY_PX off."""
    marks = np.array([[x, y, 0.0] for x in np.arange(15, 200, 20) for y in np.arange(16, 290, 20)])
    rvec = cv2.Rodrigues(R)[0]
    xy = cv2.projectPoints(marks, rvec, t, K, dist)[0].reshape(-1, 2)
    i = np.round(xy).astype(int)
    seen = (i[:, 0] >= 0) & (i[:, 0] < W) & (i[:, 1] >= 0) & (i[:, 1] < H) & (marks @ R[2] + t[2] > 0)
    hidden = cv2.dilate(mask.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    seen[seen] = ~hidden[i[seen, 1], i[seen, 0]]
    if seen.sum() < 6:
        seen[:] = True
    off = xy[seen] + rng.normal(0, NOISY_PX, (seen.sum(), 2))
    _, r2, t2 = cv2.solvePnP(marks[seen], off, K, dist, rvec.copy(), t.reshape(3, 1).copy(), useExtrinsicGuess=True)
    return cv2.Rodrigues(r2)[0], t2.ravel()


def shots(views):
    """(angle round, degrees down, distance) per frame: three rings, each turned a little against the last."""
    return [(a + k * 360 / views / 3, down, far) for k, (down, far) in enumerate(RINGS)
            for a in np.linspace(0, 360, views, endpoint=False)]


def outline_hull(model, cams, masks, dist):
    """Score grid (1 mm): what the true outlines and true cameras leave standing, and the truth, as bools."""
    lo, hi = model.lo, model.hi
    tall = 2.3 * max(hi[0] - lo[0], hi[1] - lo[1]) / 2  # outlines can leave a cap this high on a flat top
    k = lambda a, b: np.arange(np.floor(a), np.ceil(b)) + 0.25  # every other point of the truth grid
    axes = [k(lo[0] - 14, hi[0] + 14), k(lo[1] - 14, hi[1] + 14), k(lo[2] - tall, 3.0)]
    pts = shapes.points(axes)
    alive = np.nonzero(pts[:, 2] < 0)[0]
    for (R, t), mask in zip(cams, masks):
        xy = cv2.projectPoints(pts[alive], cv2.Rodrigues(R)[0], t, K, dist)[0].reshape(-1, 2)
        i = np.round(xy).astype(int)
        inside = (i[:, 0] >= 0) & (i[:, 0] < W) & (i[:, 1] >= 0) & (i[:, 1] < H)
        keep = ~inside  # a view has no say on what it does not see
        keep[inside] = mask[i[inside, 1], i[inside, 0]]
        alive = alive[keep]
    hull = np.zeros(len(pts), bool)
    hull[alive] = True
    shape_of = [len(a) for a in axes]
    truth = shapes.sample(shapes.SHAPES[model.name], axes) > 0
    return dict(x=axes[0], y=axes[1], z=axes[2], hull=hull.reshape(shape_of) | truth, truth=truth)


def make_case(shape, look, capture, views=24, model=None, log=print):
    model = model or Model(shape)
    name = f"{shape}__{look}__{capture}" + ("" if views == 24 else f"__{views}")
    out = CASES / name
    (out / "frames").mkdir(parents=True, exist_ok=True)
    phone = capture in ("phone", "turntable")
    stage = Turntable() if capture.startswith("turntable") else None
    lights = []
    dist = DIST if phone else np.zeros(5)
    rng = np.random.default_rng(zlib.crc32(name.encode()))
    dirs, dirs1 = pixel_dirs(dist, SS), pixel_dirs(dist, 1)
    if stage is None and not hasattr(model, "mips"):
        model.mips = table_picture(model)
    yy, xx = np.mgrid[0:H, 0:W]
    vignette = 1.04 - 0.3 * (((xx - W / 2) ** 2 + (yy - H / 2) ** 2) / (H / 2) ** 2)
    scale = W / fresh.render.W

    def film(file, path, thing, mips):
        video = cv2.VideoWriter(str(out / f"{file}.mp4"), cv2.VideoWriter_fourcc(*"mp4v"), 30, (W, H)) if phone else None
        shake, last, kept = np.zeros(3), None, []
        for n, (angle, down, far) in enumerate(path):
            aim = model.aim if thing else np.float64([shapes.CX, shapes.CY, -25])
            if phone:
                shake = 0.85 * shake + rng.normal(0, 1.6, 3)
                R, t = fresh.render.camera(angle + shake[0] * 0.15, down + shake[1] * 0.15, far + shake[2], aim + shake)
                R, t = roll(R, t, 1.5 * np.sin(n / 9 + 1) + 0.4 * shake[1])
            else:
                R, t = fresh.render.camera(angle, down, far, aim)
            if stage is not None:
                stage.turn(angle, thing)
                lights.append(stage.light.tolist())
            im, mask, depth = draw(mips, thing, look, R, t, dirs, dirs1, dist, stage)
            if phone:
                here = cv2.projectPoints(aim[None], cv2.Rodrigues(R)[0], t, K, dist)[0].ravel() + 8 * scale * np.sin([n / 7, n / 11])
                moved = np.zeros(2) if last is None else here - last + rng.normal(0, 3 * scale, 2)
                last = here
                moved *= min(1, 20 / (np.linalg.norm(moved) + 1e-9))  # at most 10 pixels of blur at this frame size
                glare = 1 + 0.25 * np.exp(-((xx - W * (0.5 + 0.4 * np.sin(n / 40))) ** 2 + (yy - H * 0.55) ** 2) / (180 * scale) ** 2)
                im = hand_and_sensor(im, moved, rng, (vignette * glare)[..., None])
                video.write(im)
            if thing:
                cv2.imwrite(str(out / "frames" / f"{n:03d}.jpg"), im, [cv2.IMWRITE_JPEG_QUALITY, 92])
                kept.append((R, t, mask, depth, *disturb(R, t, dist, mask, rng)))
        if video:
            video.release()
        return kept

    if phone:
        film("empty", [(a, 68, 520) for a in np.linspace(80, 100, 60)], None, stage.mips if stage else table_picture())
        lights = []
    kept = film("object", shots(views), model, stage.mips if stage else model.mips)
    R, t, masks, depth, Rn, tn = (np.array(a) for a in zip(*kept))
    np.savez(out / "cams.npz", K=K, dist=dist, R=R, t=t, R_noisy=Rn, t_noisy=tn)
    np.savez_compressed(out / "masks_true.npz", masks=masks)
    np.savez_compressed(out / "depth_true.npz", depth=depth)
    np.savez_compressed(out / "scoregrid.npz", **outline_hull(model, list(zip(R, t)), masks, dist))
    if (out / "truth.npz").exists():
        (out / "truth.npz").unlink()
    try:
        os.link(model.truth_file, out / "truth.npz")
    except OSError:
        import shutil
        shutil.copy(model.truth_file, out / "truth.npz")
    where = np.linalg.norm(np.einsum("nji,nj->ni", R, t) - np.einsum("nji,nj->ni", Rn, tn), axis=1)
    turn = np.degrees(np.arccos(np.clip((np.einsum("nij,nij->n", R, Rn) - 1) / 2, -1, 1)))
    meta = dict(shape=shape, look=look, capture=capture, frames=len(R), views_per_ring=views, width=W, height=H,
                rings_down_degrees=[r[0] for r in RINGS], rings_distance_mm=[r[1] for r in RINGS],
                light_towards=LIGHT.tolist(), aim=model.aim.tolist(), size_mm=(model.hi - model.lo).tolist(),
                noisy_camera_mark_error_px=NOISY_PX,
                noisy_camera_position_error_mm=dict(median=float(np.median(where)), max=float(where.max())),
                noisy_camera_turn_error_degrees=dict(median=float(np.median(turn)), max=float(turn.max())),
                units="mm, page coordinates, up is -z", page_seed=PAGE_SEED)
    if stage is not None:  # the lamp stands still in the room, so in page coordinates it goes round with the camera
        meta.update(turntable=True, light_towards=lights[0], light_towards_by_frame=lights,
                    turntable_radius_mm=stage.RADIUS)
    (out / "meta.json").write_text(json.dumps(meta, indent=1))
    log(f"{name}: {len(R)} frames, noisy cameras off by {np.median(where):.1f} mm and {np.median(turn):.2f} degrees (median)")
    return out


if __name__ == "__main__":
    make_case(sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 24)
