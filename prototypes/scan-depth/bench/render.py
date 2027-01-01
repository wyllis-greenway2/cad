"""Ray traced phone-like video of a truth shape on the printed page.

usage: render.py SHAPE LOOK CAPTURE [VIEWS_PER_RING]     (writes one case folder, see ../BENCH.md)

LOOK: textured (matte, fine 3D texture), plain (matte, one colour), glossy (plain with a strong highlight).
CAPTURE: clean (no lens distortion, blur or noise; cameras exactly on their rings) or phone (shake, roll,
motion blur, lens distortion, uneven light, glare, noise: scan-fresh's imitation).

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
         "glossy": ((150, 110, 70), False, (0.8, 150))}
NOISY_PX = 3.5  # error of each page mark, pixels, when imitating the page finder's camera positions
THREADS = fresh.THREADS


def linear(srgb):
    return (np.float32(srgb) / 255) ** 2.2


def sphere_dirs(n):
    """n directions spread evenly over the sphere."""
    i = np.arange(n) + 0.5
    z, a = 1 - 2 * i / n, i * np.pi * (3 - np.sqrt(5))
    return np.c_[np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z].astype(np.float32)


def lamp_dirs(n):
    """n directions spread over the lamp's disc."""
    i = np.arange(n) + 0.5
    r, a = LAMP * np.sqrt(i / n), i * np.pi * (3 - np.sqrt(5))
    side = np.cross(LIGHT, [0, 0, 1.0])
    side /= np.linalg.norm(side)
    d = LIGHT + np.outer(r * np.cos(a), side) + np.outer(r * np.sin(a), np.cross(LIGHT, side))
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


def box_in_frame(model, R, t, dist):
    """Pixel rectangle that surely holds the object."""
    xy = cv2.projectPoints(model.corners, cv2.Rodrigues(R)[0], t, K, dist)[0].reshape(-1, 2)
    x0, y0 = np.clip(np.floor(xy.min(0)).astype(int) - 6, 0, [W, H])
    x1, y1 = np.clip(np.ceil(xy.max(0)).astype(int) + 7, 0, [W, H])
    return x0, y0, x1, y1


def draw(mips, model, look, R, t, dirs, dirs1, dist):
    """One sharp frame (BGR uint8), its true outline (bool) and true object depth (float32 mm, nan elsewhere)."""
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
    lamp = np.einsum("ij,ij->i", w, model.lamp[tri])
    sky = np.einsum("ij,ij->i", w, model.sky[tri])
    base, textured, (shine, sharp) = LOOKS[look]
    colour = np.broadcast_to(linear(base), p.shape)
    if textured:
        colour = linear(np.clip(np.float32(base) * texture(p), 0, 255))
    facing = np.maximum(n @ LIGHT.astype(np.float32), 0)
    out = colour * ((SKY * sky + SUN * lamp * facing) / (SKY + SUN * -LIGHT[2]))[:, None]
    to_eye = -ray / np.linalg.norm(ray, axis=1, keepdims=True)
    half = to_eye + LIGHT.astype(np.float32)
    half /= np.linalg.norm(half, axis=1, keepdims=True)
    out = out + (shine * lamp * (facing > 0) * np.maximum(np.einsum("ij,ij->i", n, half), 0) ** sharp)[:, None]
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
    phone = capture == "phone"
    dist = DIST if phone else np.zeros(5)
    rng = np.random.default_rng(zlib.crc32(name.encode()))
    dirs, dirs1 = pixel_dirs(dist, SS), pixel_dirs(dist, 1)
    if not hasattr(model, "mips"):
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
            im, mask, depth = draw(mips, thing, look, R, t, dirs, dirs1, dist)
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
        film("empty", [(a, 68, 520) for a in np.linspace(80, 100, 60)], None, table_picture())
    kept = film("object", shots(views), model, model.mips)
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
    (out / "meta.json").write_text(json.dumps(meta, indent=1))
    log(f"{name}: {len(R)} frames, noisy cameras off by {np.median(where):.1f} mm and {np.median(turn):.2f} degrees (median)")
    return out


if __name__ == "__main__":
    make_case(sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 24)
