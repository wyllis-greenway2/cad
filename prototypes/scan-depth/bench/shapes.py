"""Truth shapes for the scan-depth bench.  usage: shapes.py [SHAPE...]   (prints size and checks the mesh)

Coordinates are the ones scan-fresh uses: millimetres on an A4 page, x 0..210, y 0..297, the page is z = 0
and UP IS -z (height = -z). Shapes stand on the page, middle at (105, 148).

Each shape is a function f(points[n,3]) -> value[n], POSITIVE INSIDE, zero on the surface. The sign is exact.
The size of the value is millimetres near flat faces but only a lower bound on the true distance elsewhere
(shapes are built with min/max).
"""
import sys

import numpy as np
from skimage import measure

CX, CY = 105.0, 148.0  # middle of an A4 sheet
VOXEL = 0.5  # mm, truth grid and marching cubes
MARGIN = 6.0  # mm of empty grid round the shape


def local(p):
    """x and y from the middle of the sheet, and height above it."""
    return p[:, 0] - CX, p[:, 1] - CY, -p[:, 2]


def box(p, lo, hi):
    """lo and hi are (x, y, height) from the middle of the sheet."""
    q = np.stack(local(p), 1)
    return np.minimum(q - lo, np.array(hi) - q).min(1)


def rod(p, centre, radius, h0, h1):
    """Upright cylinder."""
    x, y, h = local(p)
    return np.minimum(radius - np.hypot(x - centre[0], y - centre[1]), np.minimum(h - h0, h1 - h))


def lying_rod(p, axis, a, b, radius, lo, hi):
    """Cylinder lying along x (axis 0) or y (axis 1); a, b: its middle in the other two of (x, y, height)."""
    q = local(p)
    u, v = [q[i] for i in range(3) if i != axis]
    return np.minimum(radius - np.hypot(u - a, v - b), np.minimum(q[axis] - lo, hi - q[axis]))


def ball(p, centre, radius):
    x, y, h = local(p)
    return radius - np.sqrt((x - centre[0]) ** 2 + (y - centre[1]) ** 2 + (h - centre[2]) ** 2)


def join(*parts):
    return np.maximum.reduce(parts)


def cut(solid, *holes):
    return np.minimum.reduce([solid] + [-h for h in holes])


def blend(a, b, k):
    """Union with a rounded join, k mm wide."""
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.maximum(a, b) + h * h * k / 4


def cup(p):
    return cut(rod(p, (0, 0), 38, 0, 90), rod(p, (0, 0), 34, 6, 91))


def mug(p):
    x, y, h = local(p)
    ring = 5.5 - np.hypot(np.hypot(x - 42, h - 44) - 23, y)  # a torus standing in the plane y = 0
    body = cut(rod(p, (0, 0), 36, 0, 86), rod(p, (0, 0), 32, 6, 87))
    return join(body, cut(ring, rod(p, (0, 0), 34, -1, 87)))


def bowl(p):
    outer = np.minimum(ball(p, (0, 0, 54), 58), box(p, (-70, -70, 0), (70, 70, 32)))
    inner = np.minimum(ball(p, (0, 0, 54), 54), box(p, (-70, -70, 5), (70, 70, 33)))
    return cut(outer, inner)


def pocket_box(p):
    top = box(p, (-20, -15, 20), (20, 15, 46))  # blind pocket from the top, 25 deep
    side = lying_rod(p, 0, 0, 13, 8, 25, 36)  # blind round pocket in the +x face, 10 deep
    return cut(box(p, (-35, -30, 0), (35, 30, 45)), top, side)


def relief_block(p):
    """80 x 60 x 40 block. Top: two 2 mm grooves, a raised ring, an engraved disc. Side y = -30: two 2 mm
    grooves, a raised disc, an engraved square."""
    body = box(p, (-40, -30, 0), (40, 30, 40))
    ring = cut(rod(p, (0, 0), 12, 39, 41.5), rod(p, (0, 0), 8, 40, 42))
    stud = lying_rod(p, 1, -18, 20, 7, -31.5, -29)
    grooves = [box(p, (-41, y - 1, 38), (41, y + 1, 41)) for y in (-20, 20)]
    grooves += [box(p, (-41, -31, h - 1), (41, -28, h + 1)) for h in (8, 32)]
    dimple = rod(p, (0, 0), 4, 39, 41)
    square = box(p, (13, -31, 15), (23, -28.5, 25))
    return cut(join(body, ring, stud), *grooves, dimple, square)


def lump(p):
    """Smooth blob: four lobes with saddles between them and a deep round dent in one flank."""
    f = ball(p, (0, 0, 28), 32)
    for centre, radius in (((30, 8, 22), 24), ((-27, -10, 20), 23), ((4, -6, 56), 19)):
        f = blend(f, ball(p, centre, radius), 14)
    dent = ball(p, (-4, 34, 44), 21)
    f = -blend(-f, dent, 6)
    return np.minimum(f, -p[:, 2])


SHAPES = {
    "block": lambda p: box(p, (-35, -25, 0), (35, 25, 40)),
    "cylinder": lambda p: rod(p, (0, 0), 30, 0, 60),
    "cup": cup,
    "mug": mug,
    "bowl": bowl,
    "bracket": lambda p: join(box(p, (-40, -25, 0), (40, 25, 10)), box(p, (-40, -25, 0), (-28, 25, 60))),
    "plate_hole": lambda p: cut(box(p, (-45, -35, 0), (45, 35, 12)), rod(p, (0, 0), 16, -1, 13)),
    "pocket_box": pocket_box,
    "relief_block": relief_block,
    "lump": lump,
}


def lattice(lo, hi, step=VOXEL):
    """Grid coordinates k * step + step / 2 covering lo..hi. Flat faces at whole mm never land on a grid plane."""
    return np.arange(np.floor(lo / step), np.ceil(hi / step)) * step + step / 2


def points(axes):
    return np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)


def sample(f, axes):
    """f on the grid, float32, shape [len(x), len(y), len(z)], worked out in slabs to save memory."""
    out = np.empty([len(a) for a in axes], np.float32)
    for i in range(0, len(axes[0]), 16):
        part = [axes[0][i:i + 16], axes[1], axes[2]]
        out[i:i + 16] = f(points(part)).reshape([len(a) for a in part])
    return out


def bounds(f):
    """Box round the shape, found on a coarse grid over the whole page."""
    axes = [np.arange(0, 211, 2.0), np.arange(0, 298, 2.0), np.arange(-160, 1, 2.0)]
    inside = np.argwhere(sample(f, axes) > -2)
    return [(axes[i][inside[:, i].min()], axes[i][inside[:, i].max()]) for i in range(3)]


def normals(f, verts, eps=0.02):
    """Outward unit normals from the slope of f."""
    g = np.stack([f(verts + d) - f(verts - d) for d in np.eye(3) * eps], 1)
    return (-g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-12)).astype(np.float32)


def truth(name):
    """dict: verts, tris (watertight, facing out), normals (per vertex), sdf [nx,ny,nz] positive inside, x, y, z."""
    f = SHAPES[name]
    b = bounds(f)
    axes = [lattice(lo - MARGIN, hi + MARGIN) for lo, hi in b[:2]] + [lattice(b[2][0] - MARGIN, 2.0)]
    sdf = sample(f, axes)
    verts, tris, _, _ = measure.marching_cubes(sdf, 0.0)
    verts = verts * VOXEL + [a[0] for a in axes]
    a, b, c = (verts[tris[:, i]] for i in range(3))
    if np.einsum("ij,ij->i", a, np.cross(b, c)).sum() < 0:  # make the faces look outwards
        tris = tris[:, ::-1]
    return dict(verts=verts.astype(np.float32), tris=tris.astype(np.int32), normals=normals(f, verts),
                sdf=np.clip(sdf, -20, 20), x=axes[0], y=axes[1], z=axes[2])


def watertight(tris):
    """True when every edge is used once in each direction."""
    e = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]).astype(np.int64)
    n = int(e.max()) + 1
    there, back = np.unique(e[:, 0] * n + e[:, 1]), np.unique(e[:, 1] * n + e[:, 0])
    return len(there) == len(e) and np.array_equal(there, back)


if __name__ == "__main__":
    for name in sys.argv[1:] or SHAPES:
        t = truth(name)
        v = t["verts"]
        a, b, c = (v[t["tris"][:, i]].astype(np.float64) for i in range(3))
        volume = np.einsum("ij,ij->i", a, np.cross(b, c)).sum() / 6
        print(f"{name:13} size {np.ptp(v, axis=0).round(1)} mm  grid {t['sdf'].shape}  triangles {len(t['tris'])}"
              f"  volume {volume / 1000:.1f} cm3 (grid count {(t['sdf'] > 0).sum() * VOXEL ** 3 / 1000:.1f})"
              f"  watertight {watertight(t['tris'])}", flush=True)
