"""Mesh from silhouettes, assuming nothing about the object's shape.
usage: [HEIGHT=mm] [QUANTILE=share] carve.py POSES.npz MASKS.npz OUTDIR

Cameras that only look down leave a false cap above the top; `trim` removes it, on the assumption that the top
is flat. HEIGHT is an optional limit on how tall the object can be.
QUANTILE is the share of views a point may fall outside the cutout (allows for bad cutouts).
Height on the mat is -z (see fit.py). Silhouettes cannot show hollows that no outline passes through.
"""
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np

import export
import fit

VOXEL = 1.5  # mm on the mat as drawn
ALLOWED = float(os.environ.get("ALLOWED", 0.003))  # share of cutout area that trimming the top may lose
# Cutouts often miss a part that only peeks out from behind the object. So a view has no say on a point that lies
# behind the object's middle (by BEHIND of its width) and just outside the outline (within REACH of its width).
BEHIND = float(os.environ.get("BEHIND", 0.15))
REACH = float(os.environ.get("REACH", 0.3))
MARGIN, TALLEST = 0.0, 260.0
POOL = ThreadPoolExecutor(os.cpu_count())


def grid():
    w, d = 220.0, 300.0  # covers the printed mat and a sheet of paper
    axes = [np.arange(-MARGIN, w + MARGIN, VOXEL), np.arange(-MARGIN, d + MARGIN, VOXEL),
            np.arange(-TALLEST, VOXEL, VOXEL)]
    return axes, np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)


def carve(pts, views, K, dist, quantile, body=None):
    """Signed distance-like value per point, in mm; positive is inside."""
    values = np.full((len(views), len(pts)), np.nan, np.float16)
    def one(k):
        view = views[k]
        R, t, mask = view[:3]
        m = mask.astype(np.uint8)
        signed = cv2.distanceTransform(m, cv2.DIST_L2, 3) - cv2.distanceTransform(1 - m, cv2.DIST_L2, 3)
        xy = fit.project(pts, view, K, dist)
        depth = pts @ R[2] + t[2]
        # only the picture itself has a say, not the black the frames are padded to a square with (its middle is the
        # lens's centre): a part that leaves a portrait picture to one side was carved away by it
        picture = np.minimum(2 * view[3][:2, 2], fit.SIZE) - 1
        seen = (depth > 1) & np.all((xy > 0) & (xy < picture), axis=1)
        x, y = xy[seen].astype(np.float32).T
        n = len(x)
        pad = (-n) % 1024
        sample = cv2.remap(signed, np.pad(x, (0, pad)).reshape(-1, 1024), np.pad(y, (0, pad)).reshape(-1, 1024),
                           cv2.INTER_LINEAR).ravel()[:n]
        value = sample * depth[seen] / view[3][0, 0]
        if body is not None:
            middle, width = body
            away = R[2, :2] / (np.linalg.norm(R[2, :2]) + 1e-9)  # the way the camera looks, along the table
            hidden = ((pts[seen, :2] - middle[:2]) @ away > BEHIND * width) & (value < 0) & (value > -REACH * width)
            value[hidden] = np.nan
        values[k, seen] = value

    list(POOL.map(one, range(len(views))))
    out = np.full(len(pts), -5.0, np.float32)
    enough = np.isfinite(values).sum(0) >= max(4, len(views) // 3)
    idx = np.nonzero(enough)[0]

    def vote(part):
        v = np.sort(values[:, part], axis=0)  # NaN (not seen) sorts last
        at = (quantile * (np.isfinite(v).sum(0) - 1)).round().astype(int)
        out[part] = v[at, np.arange(len(part))]

    list(POOL.map(vote, np.array_split(idx, 40)))
    return out


def coarse(views, K, dist, quantile):
    """A quick blocky model of what stands on the page."""
    global VOXEL
    fine, VOXEL = VOXEL, 6.0
    axes, pts = grid()
    above = pts[:, 2] < -8  # leave the sheet itself out
    field = np.full(len(pts), -5.0, np.float32)
    field[above] = carve(pts[above], views, K, dist, quantile)
    verts, tris = largest_part(*surface(field.reshape([len(a) for a in axes]), axes))
    VOXEL = fine
    return verts, tris


def around(views, K, dist, quantile, margin=12.0):
    """The fine grid, only where a quick coarse carve finds something above the page."""
    verts, _ = coarse(views[::3], K, dist, max(quantile, 0.15))
    low, high = verts.min(0) - margin, verts.max(0) + margin
    high[2] = VOXEL
    axes = [np.arange(low[i], high[i], VOXEL) for i in range(3)]
    return axes, np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)


def join_corners(f):
    """Fills cells of `f` wherever the solid would touch itself only along an edge or at a corner.

    There the surface has an edge shared by four triangles, which is no solid and which the app refuses.
    """
    filled = 0.25 * VOXEL
    while True:
        inside = f > 0
        add = np.zeros_like(inside)
        for axis in range(3):  # two cells meeting along an edge: the square of four is diagonal
            m, out = np.moveaxis(inside, axis, 0), np.moveaxis(add, axis, 0)
            a, b, c, d = m[:, :-1, :-1], m[:, 1:, 1:], m[:, :-1, 1:], m[:, 1:, :-1]
            out[:, :-1, 1:] |= a & b & ~c & ~d
            out[:, :-1, :-1] |= c & d & ~a & ~b
        # two cells meeting at a corner (or two empty ones): the block of eight holds just that opposite pair
        near, far = slice(None, -1), slice(1, None)
        corner = [(i, j, k) for i in (near, far) for j in (near, far) for k in (near, far)]
        total = sum(inside[c].astype(np.int8) for c in corner)
        for one, other in zip(corner[:4], corner[:3:-1]):
            step = (one[0], one[1], far if one[2] is near else near)
            add[step] |= (total == 2) & inside[one] & inside[other]  # (grows until they share a face)
            lone = (total == 6) & ~inside[one] & ~inside[other]
            add[one] |= lone
        add &= ~inside
        add[0], add[-1], add[:, 0], add[:, -1], add[:, :, 0], add[:, :, -1] = (False,) * 6
        if not add.any():
            return
        f[add] = filled


def surface(field, axes):
    """Surface nets: one vertex per cell the surface crosses, one quad per crossed grid edge."""
    f = np.pad(field, 1, constant_values=-5.0)
    join_corners(f)
    inside = f > 0
    cells = tuple(n - 1 for n in f.shape)
    total, count = np.zeros(cells + (3,)), np.zeros(cells)
    for axis in range(3):
        a = f.take(range(f.shape[axis] - 1), axis)
        b = f.take(range(1, f.shape[axis]), axis)
        edges = np.nonzero((a > 0) != (b > 0))
        at = np.array(edges, float).T
        at[:, axis] += a[edges] / (a[edges] - b[edges])
        others = [i for i in range(3) if i != axis]
        for du in (0, 1):
            for dv in (0, 1):
                c = np.array(edges).T.copy()
                c[:, others[0]] -= du
                c[:, others[1]] -= dv
                np.add.at(total, tuple(c.T), at)
                np.add.at(count, tuple(c.T), 1)
    used = count > 0
    number = np.full(cells, -1)
    number[used] = np.arange(used.sum())
    start = np.array([a[0] for a in axes]) - VOXEL
    verts = start + total[used] / count[used][:, None] * VOXEL
    tris = []
    for axis in range(3):
        a = inside.take(range(f.shape[axis] - 1), axis)
        b = inside.take(range(1, f.shape[axis]), axis)
        u, v = (axis + 1) % 3, (axis + 2) % 3
        edges = np.array(np.nonzero(a != b)).T
        quad = []
        for du, dv in ((1, 1), (0, 1), (0, 0), (1, 0)):
            c = edges.copy()
            c[:, u] -= du
            c[:, v] -= dv
            quad.append(number[tuple(c.T)])
        q = np.stack(quad, 1)
        flip = ~a[tuple(edges.T)]
        q[flip] = q[flip][:, ::-1]
        tris += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    return verts, np.concatenate(tris)


def largest_part(verts, tris):
    label = np.arange(len(verts))
    while True:
        low = label[tris].min(1)
        new = label.copy()
        np.minimum.at(new, tris.ravel(), np.repeat(low, 3))
        new = new[new]
        if np.array_equal(new, label):
            break
        label = new
    if not len(tris):  # nothing stands where all the views agree: say so (a made-up shape would be worse)
        sys.exit("No model could be made: the part could not be told apart from the sheet. Film it in bright, steady light, "
                 "closer, on a printed sheet, with the whole part in view")
    keep = tris[label[tris[:, 0]] == np.bincount(label[tris[:, 0]]).argmax()]
    used, keep = np.unique(keep, return_inverse=True)
    return verts[used], keep.reshape(-1, 3)


def smooth(verts, tris, rounds=8):
    edges = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]])
    edges = np.concatenate([edges, edges[:, ::-1]])
    degree = np.bincount(edges[:, 0], minlength=len(verts))[:, None]
    for i in range(rounds * 2):  # Taubin: smooth, then undo the shrinking
        total = np.zeros_like(verts)
        np.add.at(total, edges[:, 0], verts[edges[:, 1]])
        verts = verts + (0.5 if i % 2 == 0 else -0.53) * (total / degree - verts)
    return verts


def build(pts, axes, views, K, dist, quantile, body=None):
    field = carve(pts, views, K, dist, quantile, body).reshape([len(a) for a in axes])
    field[:, :, axes[2] < -TALLEST + VOXEL] = -5.0
    verts, tris = largest_part(*surface(field, axes))
    return smooth(verts, tris), tris


def silhouette(verts, tris, view, K, dist):
    canvas = np.zeros((fit.SIZE, fit.SIZE), np.uint8)
    xy = fit.project(verts, view, K, dist).astype(np.int32)
    faces = xy[tris]
    a, b = faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0]
    # a closed surface covers the same ground with the half that faces one way (a flat sliver counts for both)
    for t in faces[a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] >= 0]:
        cv2.fillConvexPoly(canvas, t, 1)
    return canvas


def coverage(views, around):
    """Degrees of the circle round the object that the cameras cover, and the lowest and highest view."""
    centres = np.array([-v[0].T @ v[1] for v in views]) - around
    angle = np.sort(np.degrees(np.arctan2(centres[:, 1], centres[:, 0])))
    gap = np.diff(np.r_[angle, angle[0] + 360]).max()
    down = np.degrees(np.arctan2(-centres[:, 2], np.hypot(centres[:, 0], centres[:, 1])))
    return 360 - gap, down.min(), down.max()


def covered(verts, tris, views, K, dist):
    return np.mean([(silhouette(verts, tris, v, K, dist).astype(bool) & v[2]).sum() / max(v[2].sum(), 1)
                    for v in views])


def trim(verts, tris, views, K, dist):
    views = views[::3]
    full = covered(verts, tris, views, K, dist)
    # a false cap comes of never looking from near the side: with such a view the top is already bounded, and only a
    # lighter trim is safe (the full one took 2 mm off most parts)
    low_view = coverage(views, (verts.max(0) + verts.min(0)) / 2)[1]
    allowed = ALLOWED if low_view < 30 else max(ALLOWED, 0.003)
    low, high = 0.5 * -verts[:, 2].min(), -verts[:, 2].min()  # heights; height is -z
    for _ in range(8):
        mid = (low + high) / 2
        cut = np.c_[verts[:, :2], np.maximum(verts[:, 2], -mid)]
        if full - covered(cut, tris, views, K, dist) > allowed:
            low = mid
        else:
            high = mid
    return np.c_[verts[:, :2], np.maximum(verts[:, 2], -high)]


def main(poses, masks, outdir):
    views, K, dist = fit.load(poses, masks)
    global TALLEST
    TALLEST = float(os.environ.get("HEIGHT", TALLEST))
    held = list(range(2, len(views), 5))  # never carved from; only scored
    used = [i for i in range(len(views)) if i not in held]
    quantile = float(os.environ.get("QUANTILE", 0.08))
    axes, pts = around([views[i] for i in used], K, dist, quantile)
    print("fine grid", [len(a) for a in axes], flush=True)
    verts, tris = build(pts, axes, [views[i] for i in used], K, dist, quantile)
    if REACH > 0:  # again, now that the first model says what is behind what
        body = ((verts.max(0) + verts.min(0)) / 2, float(np.ptp(verts[:, :2], axis=0).mean()))
        verts, tris = build(pts, axes, [views[i] for i in used], K, dist, quantile, body)

    verts = trim(verts, tris, [views[i] for i in used], K, dist)

    score = []
    for i in held:
        a, b = silhouette(verts, tris, views[i], K, dist) > 0, views[i][2]
        score.append((a & b).sum() / (a | b).sum())
    print("held-out views", len(held), "median overlap", round(float(np.median(score)), 3))

    round_it, low, high = coverage(views, (verts.max(0) + verts.min(0)) / 2)
    print(f"cameras cover {round_it:.0f} degrees round the object, looking down {low:.0f} to {high:.0f} degrees")
    if round_it < 270:
        print("WARNING: not filmed from all round, so the shape is unreliable on the unseen side")
    if low > 35:
        print("WARNING: no view from near the side, so expect walls or a skirt under anything that overhangs")
    np.savez_compressed(outdir + "/mesh_world.npz", verts=verts, tris=tris)

    save(verts, tris, outdir)


def save(verts, tris, outdir):
    """The mesh as the model handed out: centred, with up as +z."""
    mid = (verts.max(0) + verts.min(0)) / 2
    local = (verts - [mid[0], mid[1], 0]) * [1, -1, -1]
    faces = local[tris]
    if np.einsum("ij,ij->i", faces[:, 0], np.cross(faces[:, 1], faces[:, 2])).sum() < 0:
        faces = faces[:, ::-1]
    print("size", np.ptp(local, axis=0).round(1), "triangles", len(faces))
    rec = np.zeros(len(faces), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")])
    rec["v"] = faces
    with open(outdir + "/mesh.stl", "wb") as out:
        out.write(b"silhouette mesh".ljust(80, b" ") + np.uint32(len(faces)).tobytes() + rec.tobytes())
    cv2.imwrite(outdir + "/mesh_preview.png", np.hstack(
        [export.render(faces, yaw, pitch) for yaw, pitch in ((0.3, 0.45), (1.9, 0.45), (0.3, 1.3))]))


if __name__ == "__main__":
    main(*sys.argv[1:4])
