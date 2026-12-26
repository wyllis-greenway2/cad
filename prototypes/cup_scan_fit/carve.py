"""Mesh from silhouettes, assuming nothing about the object's shape.
usage: [HEIGHT=mm] carve.py POSES.npz MASKS.npz OUTDIR VIDEO...
HEIGHT is an optional hint: cameras that all look down leave a false cap above the top, and this trims it.

Carve once from the model's cutouts, redo the cutouts guided by that shape, carve again.
Height on the mat is -z (see fit.py). Silhouettes cannot show hollows that no outline passes through.
"""
import os
import sys

import cv2
import numpy as np

import export
import fit

VOXEL = 1.5  # mm on the mat as drawn
MARGIN, TALLEST = 0.0, 200.0
# Share of views a point may fall outside the cutout (bad cutouts). Tightening it lost accuracy on the cup.
ROUGH, TIGHT = 0.12, 0.12


def grid():
    w, d = 7 * 26.0, 9 * 26.0
    axes = [np.arange(-MARGIN, w + MARGIN, VOXEL), np.arange(-MARGIN, d + MARGIN, VOXEL),
            np.arange(-TALLEST, VOXEL, VOXEL)]
    return axes, np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)


def carve(pts, views, K, dist, quantile):
    """Signed distance-like value per point, in mm; positive is inside."""
    values = np.full((len(views), len(pts)), np.nan, np.float16)
    for k, view in enumerate(views):
        R, t, mask = view
        m = mask.astype(np.uint8)
        signed = cv2.distanceTransform(m, cv2.DIST_L2, 3) - cv2.distanceTransform(1 - m, cv2.DIST_L2, 3)
        xy = fit.project(pts, view, K, dist)
        depth = pts @ R[2] + t[2]
        seen = (depth > 1) & np.all((xy > 0) & (xy < fit.SIZE - 1), axis=1)
        x, y = xy[seen].astype(np.float32).T
        n = len(x)
        pad = (-n) % 1024
        sample = cv2.remap(signed, np.pad(x, (0, pad)).reshape(-1, 1024), np.pad(y, (0, pad)).reshape(-1, 1024),
                           cv2.INTER_LINEAR).ravel()[:n]
        values[k, seen] = sample * depth[seen] / K[0, 0]
    out = np.full(len(pts), -5.0, np.float32)
    enough = np.isfinite(values).sum(0) >= max(4, len(views) // 3)
    idx = np.nonzero(enough)[0]
    for part in np.array_split(idx, 40):
        v = np.sort(values[:, part], axis=0)  # NaN (not seen) sorts last
        at = (quantile * (np.isfinite(v).sum(0) - 1)).round().astype(int)
        out[part] = v[at, np.arange(len(part))]
    return out


def surface(field, axes):
    """Surface nets: one vertex per cell the surface crosses, one quad per crossed grid edge."""
    f = np.pad(field, 1, constant_values=-5.0)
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


def build(pts, axes, views, K, dist, quantile):
    field = carve(pts, views, K, dist, quantile).reshape([len(a) for a in axes])
    field[:, :, axes[2] < -TALLEST + VOXEL] = -5.0
    verts, tris = largest_part(*surface(field, axes))
    return smooth(verts, tris), tris


def silhouette(verts, tris, view, K, dist):
    canvas = np.zeros((fit.SIZE, fit.SIZE), np.uint8)
    xy = fit.project(verts, view, K, dist).astype(np.int32)
    for t in xy[tris]:
        cv2.fillConvexPoly(canvas, t, 1)
    return canvas


def redo_cutouts(verts, tris, views, frames, K, dist):
    cv2.setRNGSeed(1)
    out = []
    for view, im in zip(views, frames):
        model = silhouette(verts, tris, view, K, dist)
        label = np.full(model.shape, cv2.GC_BGD, np.uint8)
        label[cv2.dilate(model, np.ones((25, 25))) > 0] = cv2.GC_PR_BGD
        label[model > 0] = cv2.GC_PR_FGD
        label[cv2.erode(model, np.ones((15, 15))) > 0] = cv2.GC_FGD
        cv2.grabCut(im, label, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
        out.append((view[0], view[1], (label == cv2.GC_FGD) | (label == cv2.GC_PR_FGD)))
    return out


def main(poses, masks, outdir, videos):
    views, K, dist = fit.load(poses, masks)
    p, m = np.load(poses), np.load(masks)
    frames = []
    for n in m["index"]:
        cap = cv2.VideoCapture(videos[p["video"][n]])
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(p["frame"][n]))
        frames.append(cv2.resize(cap.read()[1], (fit.SIZE, fit.SIZE)))
    global TALLEST
    TALLEST = float(os.environ.get("HEIGHT", TALLEST))
    axes, pts = grid()

    held = list(range(2, len(views), 5))  # never carved from; only scored
    used = [i for i in range(len(views)) if i not in held]
    verts, tris = build(pts, axes, [views[i] for i in used], K, dist, ROUGH)
    better = redo_cutouts(verts, tris, views, frames, K, dist)
    verts, tris = build(pts, axes, [better[i] for i in used], K, dist, TIGHT)

    score = []
    for i in held:
        a, b = silhouette(verts, tris, views[i], K, dist) > 0, better[i][2]
        score.append((a & b).sum() / (a | b).sum())
    print("held-out views", len(held), "median overlap", round(float(np.median(score)), 3))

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
    main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:])
