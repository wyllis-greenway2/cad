# The parts: real scanned household objects (Google Scanned Objects), made shapes with exact sizes, and hard cases.
# A part is (meshes(frame, count) -> [Mesh], truth (verts, tris), about) standing on the middle of the page.
import io
import json
import os
import sys
import urllib.parse
import urllib.request
import zipfile

import cv2
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../scan-fresh/fit"))
import carve  # noqa: E402
from film import Mesh, PAGE_H, PAGE_W, capsule_mesh  # noqa: E402

MID = np.array([PAGE_W / 2, PAGE_H / 2, 0.0])
FUEL = "https://fuel.gazebosim.org/1.0/GoogleResearch/models"


def fetch(url, tries=3):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "scan-test"}), timeout=90) as r:
                return r.read()
        except Exception:
            if k == tries - 1:
                raise


def gso_names(cache):
    path = os.path.join(cache, "names.json")
    if not os.path.exists(path):
        names = []
        for page in range(1, 60):
            try:
                got = json.loads(fetch(f"{FUEL}?per_page=100&page={page}"))
            except Exception:
                break
            if not got:
                break
            names += [m["name"] for m in got]
        json.dump(names, open(path, "w"))
    return json.load(open(path))


def gso_load(cache, name):
    """The object's mesh in millimetres (z up as it comes), its uv and its picture."""
    folder = os.path.join(cache, name)
    if not os.path.exists(os.path.join(folder, "meshes/model.obj")):
        data = fetch(f"{FUEL}/{urllib.parse.quote(name)}.zip")
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            for item in ("meshes/model.obj", "materials/textures/texture.png"):
                os.makedirs(os.path.dirname(os.path.join(folder, item)), exist_ok=True)
                open(os.path.join(folder, item), "wb").write(z.read(item))
    v, vt, f, ft = [], [], [], []
    for line in open(os.path.join(folder, "meshes/model.obj")):
        p = line.split()
        if not p:
            continue
        if p[0] == "v":
            v.append([float(x) for x in p[1:4]])
        elif p[0] == "vt":
            vt.append([float(x) for x in p[1:3]])
        elif p[0] == "f":
            ids = [c.split("/") for c in p[1:]]
            for i in range(1, len(ids) - 1):
                f.append([int(ids[k][0]) - 1 for k in (0, i, i + 1)])
                ft.append([int(ids[k][1]) - 1 for k in (0, i, i + 1)])
    texture = cv2.imread(os.path.join(folder, "materials/textures/texture.png"))
    texture = cv2.resize(texture, (1024, 1024), interpolation=cv2.INTER_AREA)
    return np.array(v) * 1000.0, np.array(f), np.array(vt)[np.array(ft)], texture


def stand(v):
    """From a thing's own frame (z up) to the page: turned over, not mirrored, on the table, in the middle."""
    v = v * np.array([1.0, -1.0, -1.0])
    lo, hi = v.min(0), v.max(0)
    return v - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2]] + MID - [0, 0, 0.4]


def fits(size):
    return size[0] <= 190 and size[1] <= 250 and size[2] <= 230 and size.max() >= 45


def still(meshes):
    for m in meshes:
        m.shade_normals()
    return lambda n, count: meshes


def real(cache, name, **look):
    v, f, uv, texture = gso_load(cache, name)
    size = np.ptp(v, axis=0)
    # lie it down when it is taller than it may be
    v = stand(v)
    if look.get("plain") is not None:
        mesh = Mesh(v, f, look.pop("plain"), **{k: x for k, x in look.items()})
    else:
        look.pop("plain", None)
        mesh = Mesh(v, f, uv=uv, texture=texture, **look)
    return still([mesh]), (v, f), dict(kind="real", name=name, size=size.tolist())


# ---------- made shapes ----------
def box(p, c, h):
    q = np.abs(p - c) - h
    return -(np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0))


def cyl(p, c, r, h, axis=2):
    o = [k for k in range(3) if k != axis]
    a = np.hypot(p[:, o[0]] - c[o[0]], p[:, o[1]] - c[o[1]]) - r
    b = np.abs(p[:, axis] - c[axis]) - h
    return -(np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0))


def ball(p, c, r):
    return r - np.linalg.norm(p - np.array(c), axis=1)


def rod(p, a, b, r):
    a, b = np.array(a, float), np.array(b, float)
    t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return r - np.linalg.norm(p - a - t[:, None] * (b - a), axis=1)


U = lambda *x: np.max(x, axis=0)
I = lambda *x: np.min(x, axis=0)
CUT = lambda a, b: np.minimum(a, -b)


def made_field(kind, r):
    """One made shape, z up, sizes in mm drawn at random. Returns (field, lo, hi, what)."""
    u = r.uniform
    if kind == "block":
        a, b, c = u(20, 60), u(15, 45), u(15, 50)
        return (lambda p: box(p, [0, 0, c], [a, b, c])), (-a, -b, 0), (a, b, 2 * c)
    if kind == "cylinder":
        R, h = u(18, 55), u(15, 70)
        return (lambda p: cyl(p, [0, 0, h], R, h)), (-R, -R, 0), (R, R, 2 * h)
    if kind == "lbracket":
        a, b, t, h = u(30, 60), u(15, 35), u(8, 16), u(40, 90)
        return (lambda p: U(box(p, [0, 0, t / 2], [a, b, t / 2]), box(p, [-a + t / 2, 0, h / 2], [t / 2, b, h / 2]))), (-a, -b, 0), (a, b, h)
    if kind == "steps":
        a, b, s = u(35, 60), u(20, 35), u(10, 18)
        return (lambda p: U(box(p, [0, 0, s / 2], [a, b, s / 2]), box(p, [-a / 4, 0, 1.5 * s], [a * 0.7, b * 0.75, s / 2]), box(p, [-a / 2, 0, 2.5 * s], [a * 0.4, b * 0.5, s / 2]))), (-a, -b, 0), (a, b, 3 * s)
    if kind == "plate_holes":
        a, b, t, rr = u(45, 75), u(35, 55), u(10, 22), u(8, 16)
        return (lambda p: CUT(CUT(box(p, [0, 0, t / 2], [a, b, t / 2]), cyl(p, [-a / 2, 0, t / 2], rr, t)), cyl(p, [a / 2.5, 0, t / 2], rr * 1.4, t))), (-a, -b, 0), (a, b, t)
    if kind == "cup":
        R, h, w = u(28, 45), u(60, 100), u(4, 7)
        return (lambda p: CUT(cyl(p, [0, 0, h / 2], R, h / 2), cyl(p, [0, 0, h / 2 + 8], R - w, h / 2))), (-R, -R, 0), (R, R, h)
    if kind == "mug":
        R, h, rr = u(30, 42), u(65, 100), u(5, 8)
        ring = h * 0.28
        def f(p):
            q = p - [R - 1, 0, h / 2]
            loop = np.hypot(np.hypot(q[:, 0], q[:, 2]) - ring, q[:, 1])
            return U(cyl(p, [0, 0, h / 2], R, h / 2), np.where(q[:, 0] > -3, rr - loop, -100.0))
        return f, (-R, -R, 0), (R + ring + rr, R, h)
    if kind == "table_legs":
        a, b, h, t, leg = u(40, 60), u(30, 45), u(45, 80), u(6, 10), u(3.5, 6)
        return (lambda p: U(box(p, [0, 0, h - t / 2], [a, b, t / 2]), *[cyl(p, [sx * (a - leg - 2), sy * (b - leg - 2), h / 2], leg, h / 2) for sx in (-1, 1) for sy in (-1, 1)])), (-a, -b, 0), (a, b, h)
    if kind == "tee_pipe":
        R, h, w = u(14, 22), u(70, 110), u(3, 5)
        return (lambda p: CUT(CUT(U(cyl(p, [0, 0, h / 2], R, h / 2), cyl(p, [30, 0, h * 0.6], R * 0.8, 30, 0)), cyl(p, [0, 0, h / 2], R - w, h)), cyl(p, [35, 0, h * 0.6], R * 0.8 - w, 35, 0))), (-R, -R, 0), (60, R, h)
    if kind == "vase":
        h = u(90, 150)
        prof = [u(22, 40) for _ in range(5)]
        def f(p):
            rr = np.interp(p[:, 2], np.linspace(0, h, 5), prof)
            return np.minimum(rr - np.hypot(p[:, 0], p[:, 1]), np.minimum(p[:, 2], h - p[:, 2]))
        m = max(prof)
        return f, (-m, -m, 0), (m, m, h)
    if kind == "figure":
        s = u(0.8, 1.25)
        def f(p):
            q = p / s
            return s * U(ball(q, [0, 0, 22], 22), ball(q, [0, 0, 52], 14), rod(q, [0, 0, 30], [30, 0, 50], 6), rod(q, [0, 0, 30], [-28, 8, 16], 7), rod(q, [0, 0, 55], [0, 0, 78], 3.5))
        return f, (-36 * s, -22 * s, 0), (36 * s, 22 * s, 82 * s)
    if kind == "gear":
        R, t, teeth = u(30, 55), u(12, 25), int(r.integers(10, 22))
        def f(p):
            a = np.arctan2(p[:, 1], p[:, 0])
            rr = R + 4.5 * np.clip(3 * np.sin(teeth * a), -1, 1)
            return CUT(np.minimum(rr - np.hypot(p[:, 0], p[:, 1]), np.minimum(p[:, 2], t - p[:, 2])), cyl(p, [0, 0, t / 2], R * 0.25, t))
        return f, (-R - 5, -R - 5, 0), (R + 5, R + 5, t)
    if kind == "thin_wall":
        a, h, w = u(35, 55), u(30, 60), u(2.0, 3.5)
        return (lambda p: CUT(box(p, [0, 0, h / 2], [a, a * 0.7, h / 2]), box(p, [0, 0, h / 2 + w], [a - w, a * 0.7 - w, h / 2]))), (-a, -a * 0.7, 0), (a, a * 0.7, h)
    if kind == "torus":
        R, rr = u(30, 50), u(8, 16)
        return (lambda p: rr - np.hypot(np.hypot(p[:, 0], p[:, 1]) - R, p[:, 2] - rr)), (-R - rr, -R - rr, 0), (R + rr, R + rr, 2 * rr)
    if kind == "arch":
        a, b, h = u(45, 65), u(12, 20), u(50, 80)
        return (lambda p: CUT(box(p, [0, 0, h / 2], [a, b, h / 2]), cyl(p, [0, 0, 0], a * 0.6, b * 2, 1))), (-a, -b, 0), (a, b, h)
    if kind == "screwdriver":
        L, R, rr = u(60, 80), u(12, 16), u(2.5, 4)
        return (lambda p: U(cyl(p, [-L / 2, 0, R], R, L / 2, 0), cyl(p, [L / 2, 0, R], rr, L / 2, 0), box(p, [L, 0, R], [6, rr, 1.5]))), (-L, -R, 0), (L + 6, R, 2 * R)
    raise KeyError(kind)


MADE = ["block", "cylinder", "lbracket", "steps", "plate_holes", "cup", "mug", "table_legs", "tee_pipe", "vase", "figure", "gear", "thin_wall", "torus", "arch", "screwdriver"]


def surface_of(field, lo, hi, step=1.0):
    carve.VOXEL = step
    axes = [np.arange(lo[i] - 4, hi[i] + 4, step) for i in range(3)]
    p = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    values = np.concatenate([field(p[i:i + 500000]) for i in range(0, len(p), 500000)])
    v, t = carve.surface(values.reshape([len(a) for a in axes]).astype(np.float32), axes)
    v, t = np.asarray(v, float), np.asarray(t)
    # the drawing wants outward winding; either way the shading turns it to the eye
    return v, t


def paint(v, t, rng, style):
    mid = v[t].mean(1)
    base = rng.uniform(40, 200, 3)
    if style == "plain":
        return np.broadcast_to(base, (len(t), 3)).astype(np.float32)
    if style == "black":
        return np.full((len(t), 3), 22, np.float32)
    if style == "white":
        return np.full((len(t), 3), 235, np.float32)
    k = rng.uniform(-0.45, 0.45, (3, 3))
    speck = np.sin(mid @ k[0]) * np.sin(mid @ k[1]) + 0.6 * np.sin(mid @ k[2])
    return np.clip(base + 45 * speck[:, None] * rng.uniform(0.5, 1.2, 3), 0, 255).astype(np.float32)


def made(kind, seed, style="speckled", **look):
    rng = np.random.default_rng(seed)
    field, lo, hi = made_field(kind, rng)
    v, t = surface_of(field, lo, hi)
    size = np.ptp(v, axis=0)
    v = stand(v)
    mesh = Mesh(v, t, paint(v, t, rng, style), **look)
    return still([mesh]), (v, t), dict(kind="made", name=f"{kind} {seed} {style}", size=size.tolist())


# ---------- hard cases ----------
def hairy(seed, strands=2600, long=18.0, fuzz=False):
    """A head or a plush toy: a solid core with hairs (or a short dense fuzz) standing out of it. The truth is the core."""
    rng = np.random.default_rng(seed)
    R = rng.uniform(28, 40)
    field = lambda p: U(ball(p, [0, 0, R * 1.3], R), rod(p, [0, 0, 6], [0, 0, R * 0.6], R * 0.42), cyl(p, [0, 0, 4], R * 0.8, 4))
    v, t = surface_of(field, (-R, -R, 0), (R, R, R * 2.3), 1.5)
    core = stand(v)
    n = np.cross(core[t[:, 1]] - core[t[:, 0]], core[t[:, 2]] - core[t[:, 0]])
    area = np.linalg.norm(n, axis=1)
    centre = core.mean(0)
    n = n / np.maximum(area, 1e-9)[:, None]
    n[((core[t].mean(1) - centre) * n).sum(1) < 0] *= -1
    on = core[t].mean(1)[:, 2] < core[:, 2].min() + (1.6 * R if not fuzz else 3 * R)
    ids = rng.choice(np.nonzero(on)[0], 14000 if fuzz else strands, p=area[on] / area[on].sum())
    length = 4.0 if fuzz else long
    verts, tris, colours = [], [], []
    hair = np.array([30, 60, 100]) if not fuzz else np.array([90, 140, 200])
    for i, tri in enumerate(ids):
        w = rng.dirichlet([1, 1, 1])
        at = w @ core[t[tri]]
        d = n[tri] + rng.normal(0, 0.35, 3)
        d /= np.linalg.norm(d)
        side = np.cross(d, rng.normal(0, 1, 3))
        side /= np.linalg.norm(side)
        droop = np.array([0, 0, 0.0 if fuzz else rng.uniform(0.2, 0.9)])
        pts = [at + d * length * s + droop * length * s * s for s in (0, 0.5, 1.0)]
        for a, b, wa, wb in ((pts[0], pts[1], 0.6, 0.45), (pts[1], pts[2], 0.45, 0.15)):
            k = len(verts)
            verts += [a - side * wa, a + side * wa, b + side * wb, b - side * wb]
            tris += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
            shade = np.clip(hair * rng.uniform(0.6, 1.5), 0, 255)
            colours += [shade, shade]
    skin = Mesh(core, t, paint(core, t, rng, "speckled"))
    strands_mesh = Mesh(np.array(verts), np.array(tris), np.array(colours, np.float32), shine=0.05)
    size = np.ptp(core, axis=0)
    return still([skin, strands_mesh]), (core, t), dict(kind="hard", name=("fuzzy toy" if fuzz else "doll with hair") + f" {seed}", size=size.tolist())


def soft_body(seed, amount):
    """A soft doll that gives: it sways and swells a little as it is filmed (`amount`, mm). The truth is its rest shape."""
    rng = np.random.default_rng(seed)
    field, lo, hi = made_field("figure", rng)
    v, t = surface_of(field, lo, hi, 1.3)
    v = stand(v)
    colours = paint(v, t, rng, "speckled")
    height = v[:, 2].max() - v[:, 2]

    def frames(n, count):
        s = (height / max(height.max(), 1)) ** 2
        moved = v.copy()
        moved[:, 0] += amount * s * np.sin(n / 9.0)
        moved[:, 1] += amount * s * np.sin(n / 13.0 + 1)
        m = Mesh(moved, t, colours)
        m.shade_normals()
        return [m]
    return frames, (v, t), dict(kind="hard", name=f"soft doll {seed} gives {amount:g} mm", size=np.ptp(v, axis=0).tolist())


def wire(seed):
    """Thin things only: a wire stand."""
    rng = np.random.default_rng(seed)
    r = rng.uniform(1.6, 3.0)
    h = rng.uniform(60, 100)
    field = lambda p: U(cyl(p, [0, 0, 3], 30, 3), rod(p, [-20, 0, 4], [-20, 0, h], r), rod(p, [20, 0, 4], [20, 0, h], r), rod(p, [-20, 0, h], [20, 0, h], r), rod(p, [0, 0, h], [0, 30, h * 0.5], r))
    v, t = surface_of(field, (-32, -32, 0), (32, 34, h + r))
    v = stand(v)
    return still([Mesh(v, t, paint(v, t, rng, "speckled"))]), (v, t), dict(kind="hard", name=f"wire stand {seed}, {2 * r:.1f} mm wire", size=np.ptp(v, axis=0).tolist())
