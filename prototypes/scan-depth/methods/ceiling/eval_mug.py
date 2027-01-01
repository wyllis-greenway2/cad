"""Score one run_case.py result on the real mug against the page pipeline, and look inside it.
usage: eval_mug.py CASE_DIR RESULT.npz HULL_mesh_world.npz OUT_DIR [own|page]

CASE_DIR/page_cameras.npz comes from pick_frames.py. HULL is scan-fresh's model/mesh_world.npz (page frame, mm, up = -z).
(a) cameras: the model's camera centres are laid over the page's by one similarity (scale, turn, shift);
    position error is given as a percent of each camera's distance to the object, rotation error in degrees.
(b) geometry: the depth maps are fused (truncated signed distance, 1 mm cells) in the page frame, either with the
    model's own cameras ("own", after that similarity) or with the page's cameras and one scale per frame ("page",
    scale from the flat page around the object; "page+shift" also fits an offset). Pictures: OUT_DIR/views_*.png (colour = surface direction,
    no page texture) and OUT_DIR/section_*.png (vertical cut through the middle; hull outline in red).
"""
import sys

import cv2
import numpy as np
from skimage import measure

CASE, RES, HULL, OUT = sys.argv[1:5]
MODE = sys.argv[5] if len(sys.argv) > 5 else "own"   # own | page | page+shift
SHIFT = MODE.endswith("+shift")
VOX, TRUNC, MARGIN = 1.0, 4.0, 12.0

pc = np.load(CASE + "/page_cameras.npz")
r = np.load(RES)
tag = f"{str(r['model'])}_{len(r['R'])}_{MODE}"
hull = np.load(HULL)
hv, ht = hull["verts"], hull["tris"]
centre = (hv.min(0) + hv.max(0)) / 2
Rp, tp = pc["R"], pc["t"] * 1000  # page frame in mm
Cp = -np.einsum("nji,nj->ni", Rp, tp)
Rm, tm = r["R"], r["t"]
Cm = -np.einsum("nji,nj->ni", Rm, tm)
n, h, w = r["depth"].shape


def umeyama(a, b):
    """s, R, t with b ~ s R a + t"""
    ma, mb = a.mean(0), b.mean(0)
    U, S, Vt = np.linalg.svd((b - mb).T @ (a - ma) / len(a))
    D = np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))])
    R = U @ D @ Vt
    s = np.trace(np.diag(S) @ D) / ((a - ma) ** 2).sum(1).mean()
    return s, R, mb - s * R @ ma


s, Rs, ts = umeyama(Cm, Cp)
Ca = s * Cm @ Rs.T + ts
dist_obj = np.linalg.norm(Cp - centre, axis=1)
pos = np.linalg.norm(Ca - Cp, axis=1)
Ra = Rm @ Rs.T  # the model's cameras turned into the page frame
# The model takes the picture's middle for the lens's middle. A crop that is off the lens's middle is, to it, a camera
# turned a little: compare with that turned camera, so the crop itself does not count as an error.
Kc = pc["K"] if pc["K"].ndim == 3 else np.repeat(pc["K"][None], n, 0)
side = pc["side"] if "side" in pc else None
Rcmp = []
for i in range(n):
    mid = np.array([side[i] / 2, side[i] / 2, 1.0]) if side is not None else np.array([pc["size"][0] / 2, pc["size"][1] / 2, 1.0])
    c = np.linalg.solve(Kc[i], mid); c /= np.linalg.norm(c)
    ax = np.cross(c, [0, 0, 1.0]); sn = np.linalg.norm(ax)
    fix = cv2.Rodrigues(ax / sn * np.arcsin(sn))[0] if sn > 1e-9 else np.eye(3)
    Rcmp.append(fix @ Rp[i])
ang = np.degrees(np.arccos(np.clip((np.einsum("nij,nij->n", Ra, np.array(Rcmp)) - 1) / 2, -1, 1)))
print(f"[{tag}] cameras after similarity: position error median {np.median(pos):.1f} mm, max {pos.max():.1f} mm "
      f"= {np.median(pos / dist_obj) * 100:.1f}% median, {(pos / dist_obj).max() * 100:.1f}% max of the distance to the "
      f"object (median {np.median(dist_obj):.0f} mm); rotation error median {np.median(ang):.2f} deg, max {ang.max():.2f} deg")
# the lens, at the input picture's size (crops: one lens and one size a frame)
if "side" in pc:
    sx = sy = pc["side"] / w
else:
    sx, sy = np.full(n, pc["size"][0] / w), np.full(n, pc["size"][1] / h)
Kin = pc["K"] if pc["K"].ndim == 3 else np.repeat(pc["K"][None], n, 0)
print(f"[{tag}] focal px at input size: model fx {np.median(r['K'][:, 0, 0] * sx):.0f} fy {np.median(r['K'][:, 1, 1] * sy):.0f}, "
      f"page pipeline {Kin[0, 0, 0]:.0f}")

# cameras and depth used for the fusion, all in page mm
v, u = np.mgrid[:h, :w]
box = np.array([hv.min(0) - MARGIN, hv.max(0) + MARGIN])
corners = np.array([[box[i, 0], box[j, 1], box[k, 2]] for i in (0, 1) for j in (0, 1) for k in (0, 1)])
views, plane_res = [], []
for i in range(n):
    if MODE == "own":
        K, R, t, d = r["K"][i], Ra[i], -Ra[i] @ Ca[i], r["depth"][i] * s
    else:
        K, R, t = np.diag([1 / sx[i], 1 / sy[i], 1]) @ Kin[i], Rp[i], tp[i]
        # true depth of the page plane (z = 0) along each pixel's ray, where the ray misses the object's box
        ray = np.stack([(u + 0.5 - K[0, 2]) / K[0, 0], (v + 0.5 - K[1, 2]) / K[1, 1], np.ones_like(u, float)], -1) @ R
        lam = -Cp[i, 2] / ray[..., 2]
        c2 = (hv @ R.T + t) @ K.T
        obj = np.zeros((h, w), np.uint8)
        cv2.fillConvexPoly(obj, cv2.convexHull((c2[:, :2] / c2[:, 2:]).astype(np.int32)), 1)
        grow = 2 * (w // 40) + 1
        off = cv2.dilate(obj, np.ones((grow, grow), np.uint8)) == 0
        off &= (lam > 0) & (lam < 900) & (r["conf"][i] > np.quantile(r["conf"][i], 0.3))
        # scale (and shift) of the model's depth
        dd, ll = r["depth"][i][off], lam[off]
        k, b = np.median(ll / dd), 0.0
        for _ in range(3 if SHIFT else 0):  # start from the plain scale, drop the worst fifth, fit a line, again
            res = np.abs(k * dd + b - ll)
            good = res <= np.quantile(res, 0.8)
            k, b = np.polyfit(dd[good], ll[good], 1)
        d = r["depth"][i] * k + b
        plane_res.append(np.median(np.abs(d[off] - lam[off])))
    views.append((K, R, t, d, r["conf"][i]))
if plane_res:
    print(f"[{tag}] flat page around the object, depth misfit after one scale (and shift, if asked) per frame: median {np.median(plane_res):.1f} mm, "
          f"worst frame {np.max(plane_res):.1f} mm")

# fuse
axes = [np.arange(box[0, a], box[1, a] + VOX, VOX) for a in range(3)]
G = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
tsdf, wsum = np.zeros(len(G), np.float32), np.zeros(len(G), np.float32)
for K, R, t, d, c in views:
    cam = G @ R.T + t
    z = cam[:, 2]
    px = np.round(cam[:, 0] / z * K[0, 0] + K[0, 2] - 0.5).astype(int)
    py = np.round(cam[:, 1] / z * K[1, 1] + K[1, 2] - 0.5).astype(int)
    ok = (z > 1) & (px >= 0) & (px < w) & (py >= 0) & (py < h)
    dm = np.zeros(len(G), np.float32)
    dm[ok] = d[py[ok], px[ok]]
    sd = dm - z
    ok &= (dm > 0) & (sd > -TRUNC)
    val = np.clip(sd / TRUNC, -1, 1).astype(np.float32)
    tsdf[ok] += val[ok]
    wsum[ok] += 1
shape = [len(a) for a in axes]
field = np.where(wsum >= 2, tsdf / np.maximum(wsum, 1), -1.0).reshape(shape)  # never seen from in front = solid
verts, tris, _, _ = measure.marching_cubes(field, 0.0)
verts = verts * VOX + box[0]
np.savez_compressed(f"{OUT}/fused_{tag}.npz", verts=verts, tris=tris, field=field.astype(np.float32), origin=box[0], vox=VOX)


def shade(verts, tris, az, el, size=420, keep=None):
    """Picture of a mesh from a direction (degrees round the up axis, degrees above level); colour = surface direction."""
    p0, p1, p2 = verts[tris[:, 0]], verts[tris[:, 1]], verts[tris[:, 2]]
    nrm = np.cross(p1 - p0, p2 - p0)
    area = np.linalg.norm(nrm, axis=1) + 1e-9
    nrm /= area[:, None]
    per = np.maximum(1, (area / 2 / 0.12).astype(int))  # points every ~0.35 mm
    idx = np.repeat(np.arange(len(tris)), per)
    rnd = np.random.default_rng(0).random((len(idx), 2))
    flip = rnd.sum(1) > 1
    rnd[flip] = 1 - rnd[flip]
    P = p0[idx] + (p1 - p0)[idx] * rnd[:, :1] + (p2 - p0)[idx] * rnd[:, 1:]
    N = nrm[idx]
    if keep is not None:
        m = keep(P)
        P, N = P[m], N[m]
    a, e = np.radians(az), np.radians(el)
    up = np.array([0, 0, -1.0])  # the page frame's up
    look = -(np.cos(e) * np.array([np.cos(a), np.sin(a), 0]) + np.sin(e) * up)  # from the eye to the object
    right = np.cross(look, up); right /= np.linalg.norm(right)
    top = np.cross(right, look)
    Q = (P - centre)
    xs, ys, zs = Q @ right, Q @ top, Q @ look
    scale = size / 150.0
    ix = np.round(size / 2 + xs * scale).astype(int)
    iy = np.round(size / 2 - ys * scale).astype(int)
    ok = (ix >= 0) & (ix < size) & (iy >= 0) & (iy < size)
    order = np.argsort(-zs[ok])  # far first, near last wins
    img = np.full((size, size, 3), 255, np.uint8)
    facing = np.abs(N @ look)
    col = (0.25 + 0.75 * facing)[:, None] * (0.5 + 0.5 * np.stack([N @ right, N @ top, np.abs(N @ look)], 1)) * 255
    img[iy[ok][order], ix[ok][order]] = np.clip(col[ok][order], 0, 255).astype(np.uint8)
    return img


def section(field_or_mesh, axis_val, horizontal_axis, scale=5):
    """Vertical cut. Returns a picture: solid cells grey, with the hull's cut outline in red."""
    ia = 1 - horizontal_axis  # the axis that is held fixed
    k = int(round((axis_val - box[0, ia]) / VOX))
    cut = field[:, k, :] if ia == 1 else field[k, :, :]
    seen = (wsum.reshape(shape)[:, k, :] if ia == 1 else wsum.reshape(shape)[k, :, :]) >= 2
    img = np.full(cut.shape + (3,), 255, np.uint8)
    img[(cut < 0) & seen] = (90, 90, 90)       # behind a seen surface
    img[(cut < 0) & ~seen] = (200, 200, 200)   # never seen
    img = cv2.resize(img.transpose(1, 0, 2), None, fx=scale, fy=scale, interpolation=cv2.INTER_NEAREST)
    # hull outline in the same plane
    import trimesh
    m = trimesh.Trimesh(hv, ht, process=False)
    nrm = np.zeros(3); nrm[ia] = 1
    org = centre.copy(); org[ia] = axis_val
    sec = m.section(plane_origin=org, plane_normal=nrm)
    if sec is not None:
        for ent in sec.discrete:
            pts = np.c_[(ent[:, horizontal_axis] - box[0, horizontal_axis]) / VOX, (ent[:, 2] - box[0, 2]) / VOX] * scale
            cv2.polylines(img, [pts.astype(np.int32)], False, (0, 0, 255), 2)
    return img


inside = lambda P: np.all((P > box[0] + 2) & (P < box[1] - [2, 2, 5]), axis=1)  # drop the box walls and the page slab
rows = []
for el in (25, 60):
    rows.append(np.hstack([shade(verts, tris, az, el, keep=inside) for az in (0, 90, 180, 270)]))
rows.append(np.hstack([shade(hv, ht, az, 25) for az in (0, 90, 180, 270)]))
cv2.imwrite(f"{OUT}/views_{tag}.png", np.vstack(rows))
cv2.imwrite(f"{OUT}/section_{tag}.png", np.hstack([section(field, centre[1], 0), section(field, centre[0], 1)]))

# how deep is the hollow? along the middle column, first solid cell below the rim
ci = [int(round((centre[a] - box[0, a]) / VOX)) for a in (0, 1)]
col = field[ci[0] - 3:ci[0] + 4, ci[1] - 3:ci[1] + 4, :]
zs = axes[2]
solid = (col < 0).mean((0, 1)) > 0.5
top_of_hull = -hv[:, 2].min()
free_top = zs[np.argmax(solid)] if solid.any() else np.nan
print(f"[{tag}] middle column: hull top at {top_of_hull:.0f} mm above the page; fused surface first solid at {-free_top:.0f} mm "
      f"above the page (a floor near 5-15 mm means the hollow was seen)")
