"""Shared by the direct path (direct.py): the views of a scanned part, signed distances to their outlines,
truth outlines for the ceiling, a visual hull with no vote, a recipe as a mesh, and the score.

Frames (README.md): the PAGE frame is mm, page at z = 0, height is -z. Here everything is worked in the
UP frame: (x, y, h) with h = -z, so height is positive; `to_page` turns it back for the cameras.
Pictures are the pipeline's 720 square frames; a signed distance is in pixels of those, positive inside.
"""
import json
import os
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
SIZE = 720


class View:
    """One posed picture: R, t (mm) take a page point to the camera; K for the 720 frame; sdf the signed distance."""

    def __init__(self, R, t, K, dist, sdf, frame):
        self.R, self.t, self.K, self.dist, self.sdf, self.frame = R, np.asarray(t, float), K, dist, sdf, frame
        self.rvec = cv2.Rodrigues(R)[0]
        c = -R.T @ self.t
        self.C = np.array([c[0], c[1], -c[2]])  # the camera in the up frame
        self.f = float(K[0, 0])
        self.down = float(np.degrees(np.arctan2(self.C[2], np.hypot(self.C[0] - 105, self.C[1] - 148))))

    def project(self, up):
        """Up-frame points (N, 3) to pixels (N, 2) and their depth along the lens (mm). The lens model is OpenCV's
        (k1, k2, p1, p2, k3), written out here because cv2.projectPoints is some twenty times slower."""
        p = np.asarray(up, float) * [1, 1, -1]
        c = p @ self.R.T + self.t
        z = np.where(np.abs(c[:, 2]) < 1e-9, 1e-9, c[:, 2])
        x, y = c[:, 0] / z, c[:, 1] / z
        k1, k2, p1, p2, k3 = (list(np.ravel(self.dist)) + [0, 0, 0, 0, 0])[:5]
        r2 = x * x + y * y
        radial = 1 + r2 * (k1 + r2 * (k2 + r2 * k3))
        xd = x * radial + 2 * p1 * x * y + p2 * (r2 + 2 * x * x)
        yd = y * radial + p1 * (r2 + 2 * y * y) + 2 * p2 * x * y
        K = self.K
        return np.stack([K[0, 0] * xd + K[0, 2], K[1, 1] * yd + K[1, 2]], -1), c[:, 2]

    def at(self, xy, field=None):
        """The signed distance (or another picture) at pixel places, bilinear; far outside where off the picture."""
        f = self.sdf if field is None else field
        n = len(xy)
        if n == 0:
            return np.zeros(0, np.float32)
        x, y = xy[:, 0].astype(np.float32), xy[:, 1].astype(np.float32)
        pad = (-n) % 1024
        v = cv2.remap(f, np.pad(x, (0, pad)).reshape(-1, 1024), np.pad(y, (0, pad)).reshape(-1, 1024), cv2.INTER_LINEAR,
                      borderMode=cv2.BORDER_CONSTANT, borderValue=-50.0).ravel()[:n]
        return v


def signed(mask):
    """Signed distance of a 0/1 picture in pixels, positive inside, zero half way between the two kinds of pixel."""
    m = (mask > 0).astype(np.uint8)
    inside = cv2.distanceTransform(m, cv2.DIST_L2, 5)
    outside = cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)
    return np.where(m > 0, inside - 0.5, 0.5 - outside).astype(np.float32)


def fine_signed(shape, tris, view, ss=4, size=SIZE):
    """The signed distance to the outline of a body as `view` sees it, finer than a pixel: the body is drawn `ss`
    times larger round where it is, its distance taken there and brought back down. Returns the whole picture.
    `shape` is the corners of a closed mesh (N, 3) with `tris`, or (tris None) a dict for bodies made of flat
    faces: "quads" (Q, 4, 3) drawn whichever way they face, and "caps": flat faces with holes, each a list of
    loops (n, 3), the first the outer one."""
    if tris is not None:
        shape = {"verts": shape, "tris": tris}
    groups, sizes = [], []
    for key in ("verts", "quads"):
        if key in shape and len(shape[key]):
            groups.append(np.asarray(shape[key], float).reshape(-1, 3))
    loops = [loop for cap in shape.get("caps", []) for loop in cap]
    groups += [np.asarray(l, float) for l in loops]
    allp = np.concatenate(groups)
    xy, depth = view.project(allp)
    out = np.full((size, size), -50.0, np.float32)
    lo = np.floor(xy.min(0)).astype(int) - 10
    hi = np.ceil(xy.max(0)).astype(int) + 11
    lo, hi = np.maximum(lo, 0), np.minimum(hi, size)
    if np.any(hi - lo < 4):
        return out
    w, h = int(hi[0] - lo[0]), int(hi[1] - lo[1])
    canvas = np.zeros((h * ss, w * ss), np.uint8)
    # pixel i of the picture covers i-0.5 .. i+0.5; the fine pixels split that evenly. 1/16 of a fine pixel kept.
    pts = np.round(((xy - lo + 0.5) * ss - 0.5) * 16).astype(np.int32)
    at = 0
    if "verts" in shape and len(shape["verts"]):
        n = len(shape["verts"])
        faces = pts[at:at + n][shape["tris"]]
        at += n
        a, b = faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0]
        area = a[:, 0].astype(np.int64) * b[:, 1] - a[:, 1].astype(np.int64) * b[:, 0]
        front = faces[area > 0] if (area > 0).sum() >= (area < 0).sum() else faces[area < 0]
        for t in front:
            cv2.fillConvexPoly(canvas, t, 1, lineType=cv2.LINE_8, shift=4)
    if "quads" in shape and len(shape["quads"]):
        n = len(shape["quads"]) * 4
        for q in pts[at:at + n].reshape(-1, 4, 2):
            cv2.fillConvexPoly(canvas, q, 1, lineType=cv2.LINE_8, shift=4)
        at += n
    for cap in shape.get("caps", []):
        part = []
        for loop in cap:
            part.append(pts[at:at + len(loop)])
            at += len(loop)
        layer = np.zeros_like(canvas)
        cv2.fillPoly(layer, part, 1, lineType=cv2.LINE_8, shift=4)  # even-odd: the holes stay open
        canvas |= layer
    # the fill also paints the pixels its edges pass through: about half a fine pixel too wide all round
    d = signed(canvas) - 0.5
    small = cv2.resize(d, (w, h), interpolation=cv2.INTER_AREA) / ss
    # far from the part the big picture only needs to say "outside, about this far"
    out = np.full((size, size), -50.0, np.float32)
    out[lo[1]:hi[1], lo[0]:hi[0]] = small
    return out


def load_part(d):
    """What is known of a part: its folder's truth and where the scanner's model stands on the page."""
    info = json.load(open(os.path.join(d, "truth.json")))
    world = os.path.join(d, "work", "model", "mesh_world.npz")
    v = np.load(world)["verts"]
    info["scan_middle"] = ((v.max(0) + v.min(0)) / 2)[:2].tolist()
    info["dir"] = d
    return info


def load_views(d, outlines="pipe", poses="tracked", which="edges", ss=4, scale=1.0, shrink=0.0):
    """The posed pictures of a part. outlines: "pipe" (the pipeline's own cutouts, `which` = edges or depth) or
    "true" (the true part drawn with the true cameras); poses: "tracked" (the pipeline's) or "true".
    `scale` brings the scanner's millimetres to real ones about the middle of the page (pagescale.py);
    `shrink` takes that many pixels off the cutouts all round."""
    work = os.path.join(d, "work")
    p, m = np.load(os.path.join(work, "poses_tracked.npz")), np.load(os.path.join(work, which, "masks.npz"))
    true = np.load(os.path.join(d, "truth_poses.npz"))
    half = np.diag([SIZE / 1440, SIZE / 1440, 1.0])
    views, true_views = [], []
    for mask, n in zip(m["masks"], m["index"]):
        f = int(p["frame"][n])
        tv = View(true["object_R"][f], true["object_t"][f], half @ true["K1440"], true["dist"], None, f)
        if poses == "tracked":
            R, t = cv2.Rodrigues(p["rvec"][n])[0], p["tvec"][n] * 1000
            # scanner page point X = real / scale + a, with the page's middle staying where it is; a camera sees
            # the same when its frame is scaled, so only t changes
            a = np.array([105.0, 148.5, 0.0]) * (1 - 1 / scale)
            v = View(R, scale * (R @ a + t), half @ p["K"][n], p["dist"], None, f)
        else:
            v = View(tv.R, tv.t, tv.K, tv.dist, None, f)
        v.mask = mask > 0
        if outlines == "pipe":
            # The scanner's cutouts have false holes (the floor of a bowl seen from above is cut out), so a hole
            # in one cannot be believed: every hole is filled. True holes through a part are lost with them.
            found = cv2.findContours(v.mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]
            full = np.zeros(v.mask.shape, np.uint8)
            cv2.drawContours(full, found, -1, 1, -1)
            v.mask = full > 0
        views.append(v)
        true_views.append(tv)
    if outlines == "pipe":
        for v in views:
            # a light blur takes the pixel steps out of the distance (it is used to a fraction of a pixel)
            v.sdf = cv2.GaussianBlur(signed(v.mask), (0, 0), 0.8) - shrink
    else:
        sdfs = true_sdfs(d, [v.frame for v in views], true_views, ss)
        for v, s in zip(views, sdfs):
            v.sdf = s.astype(np.float32)
            v.mask = s > 0
    return views


def true_sdfs(d, frames, true_views, ss=4):
    """Signed distances to the true outlines (the true part seen by the true cameras), kept beside the part."""
    cache = os.path.join(d, "direct_cache")
    os.makedirs(cache, exist_ok=True)
    path = os.path.join(cache, f"true_sdf_{ss}.npz")
    if os.path.exists(path):
        z = np.load(path)
        if list(z["frames"]) == list(frames):
            return z["sdf"].astype(np.float32)
    t = np.load(os.path.join(d, "truth_world.npz"))
    up = t["verts"] * [1, 1, -1]
    sdf = np.array([np.clip(fine_signed(up, t["tris"], v, ss), -60, 60) for v in true_views], np.float16)
    np.savez_compressed(path, sdf=sdf, frames=np.array(frames))
    return sdf.astype(np.float32)


# ---------- a visual hull with no vote ----------
def hull_field(views, axes, worst=0, every=False):
    """For every point of a grid (up frame) how far inside the outlines it is, in mm: the smallest over the views
    of the signed distance times mm per pixel there (`worst` = 1 takes the second smallest: one bad cutout cannot
    cut the part). Positive inside every outline. A point found 3 mm outside is not looked at again.
    `every`: the smallest, second smallest ... up to `worst`, as a list."""
    pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    low = np.full((worst + 1, len(pts)), 50.0, np.float32)
    alive = np.arange(len(pts))
    for v in views:
        xy, depth = v.project(pts[alive])
        val = v.at(xy) * (depth / v.f).astype(np.float32)
        off = (depth < 1) | np.any((xy < 0) | (xy > SIZE - 1), axis=1)
        val[off] = 50.0  # a view that does not show the point has no say
        cur = low[:, alive]
        for k in range(worst + 1):  # keep the smallest values in order
            swap = val < cur[k]
            cur[k], val = np.where(swap, val, cur[k]), np.where(swap, cur[k], val)
        low[:, alive] = cur
        alive = alive[cur[worst] > -3.0]
    low[low >= 50] = -50
    shape = [len(a) for a in axes]
    return [l.reshape(shape) for l in low] if every else low[worst].reshape(shape)


def hull_box(views, step=4.0, worst=0):
    """Where the part stands: the box of a coarse hull over the whole page (x0, x1, y0, y1, top), up frame."""
    axes = [np.arange(0, 210.1, step), np.arange(0, 297.1, step), np.arange(step / 2, 160, step)]
    f = hull_field(views, axes, worst)
    inside = np.argwhere(f > -2.9)  # (hull_field stops looking at a point once it is 3 mm outside)
    if len(inside) == 0:
        return None
    lo, hi = inside.min(0), inside.max(0)
    return (axes[0][lo[0]] - step, axes[0][hi[0]] + step, axes[1][lo[1]] - step, axes[1][hi[1]] + step,
            axes[2][hi[2]] + step)


# ---------- recipes as meshes ----------
def arc_points(a, b, bulge, step=0.5):
    """Points of the arc from a to b (b left out): `bulge` is its height over the chord as a share of the chord's
    length, positive when the arc lies to the left of the way from a to b (types.ts `Side`)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    chord = np.linalg.norm(b - a)
    if abs(bulge) < 1e-6 or chord < 1e-9:
        return [a]
    s = bulge * chord  # height of the arc, signed
    r = (chord * chord / 4 + s * s) / (2 * abs(s))
    mid = (a + b) / 2
    left = np.array([-(b - a)[1], (b - a)[0]]) / chord
    c = mid + left * (s - np.sign(s) * r)  # the centre lies on the other side of the arc's top
    a0 = np.arctan2(a[1] - c[1], a[0] - c[0])
    sweep = 2 * np.arctan2(abs(s), chord / 2) * 2  # the angle the arc turns through
    sweep = -np.sign(s) * sweep  # left of the way: turning clockwise round its centre
    n = max(2, int(np.ceil(abs(sweep) * r / step)))
    return [c + r * np.array([np.cos(a0 + sweep * i / n), np.sin(a0 + sweep * i / n)]) for i in range(n)]


def flatten(outline, step=0.5):
    """An Outline of types.ts (Loop or Ring) as a closed polygon (N, 2)."""
    if "r" in outline:
        n = max(24, int(np.ceil(2 * np.pi * outline["r"] / step)))
        a = np.arange(n) * 2 * np.pi / n
        return np.c_[outline["c"][0] + outline["r"] * np.cos(a), outline["c"][1] + outline["r"] * np.sin(a)]
    pts, at = [], outline["start"]
    for s in outline["sides"]:
        if s["kind"] == "arc":
            pts += arc_points(at, s["to"], s["bulge"], step)
        else:
            pts.append(np.asarray(at, float))
            if s["kind"] == "curve":
                pts += [np.asarray(q, float) for q in s["through"]]
        at = s["to"]
    return np.array(pts)


def recipe_sdf(recipe, middle):
    """The recipe (model.stl frame, whose middle stands at `middle` on the page) as a signed distance function of
    page points, positive inside: what rig.py's mesher takes."""
    from shapes import polygon
    fr = recipe["frame"]
    o, ex, ey, ez = (np.asarray(fr[k], float) for k in ("o", "x", "y", "z"))

    def local(p):
        m = (p - [middle[0], middle[1], 0]) * [1, -1, -1] - o
        return m @ ex, m @ ey, m @ ez

    if recipe["kind"] == "revolve":
        prof = flatten(recipe["profile"])
        whole = np.array(list(prof) + [(-r, z) for r, z in prof[::-1] if r > 1e-9])

        def f(p):
            x, y, z = local(p)
            return polygon(np.hypot(x, y), z, whole)
        return f

    def g(p):
        x, y, z = local(p)
        best = np.full(len(p), -1e9)
        for slab in recipe["slabs"]:
            for region in slab["regions"]:
                d = polygon(x, y, flatten(region["outer"]))
                for hole in region["holes"]:
                    d = np.minimum(d, -polygon(x, y, flatten(hole)))
                best = np.maximum(best, np.minimum(d, np.minimum(z - slab["z0"], slab["z1"] - z)))
        return best
    return g


def recipe_mesh(recipe, middle, voxel=0.5):
    """The recipe's surface in the page frame (verts, tris), with the same mesher as the truth (rig.mesh_of)."""
    import rig
    return rig.mesh_of(recipe_sdf(recipe, middle), voxel)


def write_stl_model(path, verts_page, tris, middle):
    """A page-frame mesh as an STL in the model.stl frame whose middle stands at `middle`."""
    import rig
    local = (verts_page - [middle[0], middle[1], 0]) * [1, -1, -1]
    faces = local[tris]
    if np.einsum("ij,ij->i", faces[:, 0], np.cross(faces[:, 1], faces[:, 2])).sum() < 0:
        faces = faces[:, ::-1]
    rig.write_stl(path, faces, b"direct")
    return faces


def score_faces(faces_model, info, samples=200000):
    """score.py's measure of a mesh in the model.stl frame (middle at info["scan_middle"]) against the truth."""
    import score
    from scipy.spatial import cKDTree
    truth = score.read_stl(os.path.join(info["dir"], "truth.stl"))
    shift = np.array(info["scan_middle"]) - info["middle"]
    model = faces_model + [shift[0], -shift[1], 0]
    a, b = score.sample(model, samples, 1), score.sample(truth, samples, 2)
    ta, tb = cKDTree(a), cKDTree(b)
    to_truth, to_model = tb.query(a)[0], ta.query(b)[0]
    lo_m, hi_m = model.reshape(-1, 3).min(0), model.reshape(-1, 3).max(0)
    lo_t, hi_t = truth.reshape(-1, 3).min(0), truth.reshape(-1, 3).max(0)
    # the shape alone: what is left after the best rigid move onto the truth (score.py's `after_rigid_fit`)
    R, t = score.rigid_fit(a, tb, b)
    moved = a @ R.T + t
    return {"model_to_truth": score.stats(to_truth), "truth_to_model": score.stats(to_model),
            "size_error": ((hi_m - lo_m) - (hi_t - lo_t)).round(2).tolist(),
            "volume_ratio": score.volume(model) / score.volume(truth),
            "after_rigid_fit": {"model_to_truth": score.stats(tb.query(moved)[0]),
                                "truth_to_model": score.stats(cKDTree(moved).query(b)[0]),
                                "shift_mm": (moved.mean(0) - a.mean(0)).round(3).tolist()}}
