# Cameras, the floor, and carving: a point belongs to the object if every photo's cut-out covers it.
import numpy as np, cv2, pycolmap
from scipy import ndimage
from skimage import measure

def load(d):
    """The placed photos: name -> (rotation, shift, focal, centre, bend), pixels of the half-size cut-outs."""
    m = pycolmap.Reconstruction(f"{d}/sparse/0")
    cams = {}
    for i in m.images.values():
        if not i.has_pose: continue
        T = i.cam_from_world().matrix(); c = m.cameras[i.camera_id].params
        cams[int(i.name[1])] = (T[:, :3].copy(), T[:, 3].copy(), c[0] / 2, np.array([c[1] / 2, c[2] / 2]), c[3])
    return cams, np.array([p.xyz for p in m.points3D.values()])

def project(X, cam):
    R, t, f, c, k = cam
    q = X @ R.T + t
    n = q[..., :2] / q[..., 2:3]
    return c + f * n * (1 + k * (n * n).sum(-1, keepdims=True)), q[..., 2]

def centre(cam): return -cam[0].T @ cam[1]

def ray(cam, px):
    """The directions (in the world) seen at pixels of one photo."""
    R, t, f, c, k = cam
    n = (px - c) / f
    u = n.copy()
    for _ in range(8): u = n / (1 + k * (u * u).sum(-1, keepdims=True))
    v = np.c_[u, np.ones(len(u))] @ R
    return v / np.linalg.norm(v, axis=1)[:, None]

def floor(cams, pts, rng=np.random.default_rng(0)):
    """The plane most of the matched spots lie on, facing the cameras: (point on it, normal)."""
    size = np.median(np.linalg.norm(pts - np.median(pts, 0), axis=1))
    best = None
    for _ in range(3000):
        a, b, c = pts[rng.choice(len(pts), 3, replace=False)]
        n = np.cross(b - a, c - a); n /= np.linalg.norm(n)
        if np.mean([(centre(k) - a) @ n for k in cams.values()]) < 0: n = -n
        if any((centre(k) - a) @ n <= 0 for k in cams.values()): continue
        near = np.abs((pts - a) @ n) < 0.02 * size
        if best is None or near.sum() > best[0]: best = (near.sum(), near)
    q = pts[best[1]]; o = q.mean(0); n = np.linalg.svd(q - o)[2][2]
    if (centre(next(iter(cams.values()))) - o) @ n < 0: n = -n
    return o, n, int(best[0])

def masks(d, ns):
    out = {}
    for n in ns:
        m = cv2.imread(f"{d}/m{n}.png", 0) > 127
        out[n] = (ndimage.distance_transform_edt(m) - ndimage.distance_transform_edt(~m)).astype(np.float32)
    return out

def carve(cams, sds, x, y, z, mm=1.0):
    """A signed distance over the grid: positive inside every cut-out. `mm`: millimetres to a world unit."""
    X = np.stack(np.meshgrid(x, y, z, indexing="ij"), -1).astype(np.float32)
    vol = np.full(X.shape[:3], 1e9, np.float32)
    for n, sd in sds.items():
        for i in range(0, len(x), 40):                            # (a slab at a time, for memory)
            p, depth = project(X[i:i + 40], cams[n])
            h, w = sd.shape
            seen = (depth > 0) & (p[..., 0] >= 1) & (p[..., 0] < w - 2) & (p[..., 1] >= 1) & (p[..., 1] < h - 2)
            v = ndimage.map_coordinates(sd, [p[..., 1], p[..., 0]], order=1, mode="nearest") * depth / cams[n][2] * mm
            vol[i:i + 40] = np.minimum(vol[i:i + 40], np.where(seen, v, -30.0))       # (the whole object is in every photo)
    return vol
