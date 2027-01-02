# Films a part on a printed page with a made phone. The coordinates are the scan's own: page millimetres, x along the
# short side, y along the long side, the table at z = 0 and up is -z. Writes empty.mp4 (the bare page) and object.mp4.
import cv2
import numpy as np
from numba import njit

W, H = 810, 1440
PAGE_W, PAGE_H = 210.0, 297.0
PAD = 60  # the picture is drawn this much larger, so that a lens that bends has something to bend in


@njit(cache=True, nogil=True)
def raster(xy, z, tris, depth, ids, bary):
    """Nearest triangle at each pixel, with where in it (perspective right). z is the distance along the view."""
    h, w = depth.shape
    for t in range(tris.shape[0]):
        a, b, c = tris[t, 0], tris[t, 1], tris[t, 2]
        za, zb, zc = z[a], z[b], z[c]
        if za < 5 or zb < 5 or zc < 5:
            continue
        ax, ay, bx, by, cx, cy = xy[a, 0], xy[a, 1], xy[b, 0], xy[b, 1], xy[c, 0], xy[c, 1]
        area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if abs(area) < 1e-9:
            continue
        x0 = max(int(np.floor(min(ax, bx, cx))), 0); x1 = min(int(np.ceil(max(ax, bx, cx))), w - 1)
        y0 = max(int(np.floor(min(ay, by, cy))), 0); y1 = min(int(np.ceil(max(ay, by, cy))), h - 1)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                u = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area
                v = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area
                q = 1.0 - u - v
                if u < -1e-6 or v < -1e-6 or q < -1e-6:
                    continue
                iz = u / za + v / zb + q / zc
                d = 1.0 / iz
                if d < depth[y, x]:
                    depth[y, x] = d
                    ids[y, x] = t
                    bary[y, x, 0] = u / za * d
                    bary[y, x, 1] = v / zb * d


def look_at(eye, aim):
    forward = aim - eye
    forward = forward / np.linalg.norm(forward)
    right = np.cross(forward, [0, 0, -1.0])
    if np.linalg.norm(right) < 1e-6:
        right = np.array([1.0, 0, 0])
    right /= np.linalg.norm(right)
    R = np.array([right, np.cross(forward, right), forward])
    return R, -R @ eye


class Mesh:
    """A thing to draw. colour: (n, 3) per triangle BGR, or a texture with uv (n, 3, 2). look: shine, mirror, clear."""

    def __init__(self, verts, tris, colour=(150, 150, 150), uv=None, texture=None, shine=0.15, gloss=30.0, mirror=0.0,
                 clear=0.0, casts=True):
        self.verts = np.asarray(verts, np.float64)
        self.tris = np.asarray(tris, np.int64)
        self.uv, self.texture = uv, texture
        self.colour = np.broadcast_to(np.asarray(colour, np.float32), (len(self.tris), 3))
        self.shine, self.gloss, self.mirror, self.clear, self.casts = shine, gloss, mirror, clear, casts
        self.normals = None

    def shade_normals(self):
        """Per corner, smooth where the surface bends gently and sharp at edges."""
        v, t = self.verts, self.tris
        face = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        flat = face / np.maximum(np.linalg.norm(face, axis=1), 1e-12)[:, None]
        acc = np.zeros_like(v)
        for k in range(3):
            np.add.at(acc, t[:, k], face)
        acc /= np.maximum(np.linalg.norm(acc, axis=1), 1e-12)[:, None]
        corner = acc[t]
        sharp = (corner * flat[:, None]).sum(2) < 0.6
        corner[sharp] = np.broadcast_to(flat[:, None], corner.shape)[sharp]
        self.normals = corner.astype(np.float32)


@njit(cache=True, nogil=True)
def shade(out, ids, bary, corners, normals, uvs, colours, mat, mats, texels, texinfo, eye, way, sun, sky, sd, sR, sorigin, sscale, phase, clear_pass):
    """Colours every pixel that a triangle was found for. mats: shine, gloss, mirror, clear, texture number (-1 none)."""
    h, w = ids.shape
    behind = out.copy() if clear_pass else out
    windows = ((0.9, 0.35, 0.45, 140.0), (3.7, 0.5, 0.35, 90.0), (2.2, 0.6, 0.1, -60.0), (5.4, 0.3, 0.2, -70.0))
    for y in range(h):
        for x in range(w):
            t = ids[y, x]
            if t < 0:
                continue
            u = bary[y, x, 0]; v = bary[y, x, 1]; q = 1.0 - u - v
            m = mat[t]
            px = u * corners[t, 0, 0] + v * corners[t, 1, 0] + q * corners[t, 2, 0]
            py = u * corners[t, 0, 1] + v * corners[t, 1, 1] + q * corners[t, 2, 1]
            pz = u * corners[t, 0, 2] + v * corners[t, 1, 2] + q * corners[t, 2, 2]
            nx = u * normals[t, 0, 0] + v * normals[t, 1, 0] + q * normals[t, 2, 0]
            ny = u * normals[t, 0, 1] + v * normals[t, 1, 1] + q * normals[t, 2, 1]
            nz = u * normals[t, 0, 2] + v * normals[t, 1, 2] + q * normals[t, 2, 2]
            l = (nx * nx + ny * ny + nz * nz) ** 0.5 + 1e-9
            nx /= l; ny /= l; nz /= l
            ex = eye[0] - px; ey = eye[1] - py; ez = eye[2] - pz
            l = (ex * ex + ey * ey + ez * ez) ** 0.5 + 1e-9
            ex /= l; ey /= l; ez /= l
            ne = nx * ex + ny * ey + nz * ez
            if ne < 0:
                nx = -nx; ny = -ny; nz = -nz; ne = -ne
            tex = int(mats[m, 4])
            if tex >= 0:
                tu = (u * uvs[t, 0, 0] + v * uvs[t, 1, 0] + q * uvs[t, 2, 0]) % 1.0
                tv = (u * uvs[t, 0, 1] + v * uvs[t, 1, 1] + q * uvs[t, 2, 1]) % 1.0
                off, th, tw = texinfo[tex, 0], texinfo[tex, 1], texinfo[tex, 2]
                k = off + (int((1.0 - tv) * (th - 1)) * tw + int(tu * (tw - 1))) * 3
                b0 = float(texels[k]); b1 = float(texels[k + 1]); b2 = float(texels[k + 2])
            else:
                b0 = colours[t, 0]; b1 = colours[t, 1]; b2 = colours[t, 2]
            ox = px + 1.2 * nx - sorigin[0]; oy = py + 1.2 * ny - sorigin[1]; oz = pz + 1.2 * nz - sorigin[2]
            sx = int((ox * sR[0, 0] + oy * sR[0, 1] + oz * sR[0, 2]) * sscale)
            sy = int((ox * sR[1, 0] + oy * sR[1, 1] + oz * sR[1, 2]) * sscale)
            along = ox * sR[2, 0] + oy * sR[2, 1] + oz * sR[2, 2]
            sx = min(max(sx, 0), sd.shape[1] - 1); sy = min(max(sy, 0), sd.shape[0] - 1)
            lit = 1.0 if sd[sy, sx] > along - 1.5 else 0.0
            facing = max(nx * way[0] + ny * way[1] + nz * way[2], 0.0)
            shine, gloss, mirror, clear = mats[m, 0], mats[m, 1], mats[m, 2], mats[m, 3]
            f = sky * (0.8 + 0.2 * max(-nz, 0.0)) + sun * facing * lit
            hx = ex + way[0]; hy = ey + way[1]; hz = ez + way[2]
            l = (hx * hx + hy * hy + hz * hz) ** 0.5 + 1e-9
            gleam = 255.0 * shine * max((nx * hx + ny * hy + nz * hz) / l, 0.0) ** gloss * lit
            c0 = b0 * f + gleam; c1 = b1 * f + gleam; c2 = b2 * f + gleam
            if mirror > 0 or clear > 0:
                # what it mirrors: a room, darker below, with two windows and a few dark shapes
                rx = 2 * ne * nx - ex; ry = 2 * ne * ny - ey; rz = 2 * ne * nz - ez
                up = -rz
                base = 90.0 + 100.0 * min(max(up + 0.3, 0.0), 1.0)
                around = np.arctan2(ry, rx)
                for at, wide, high, value in windows:
                    d = (around - at - phase + np.pi) % (2 * np.pi) - np.pi
                    base += value * np.exp(-((d / wide) ** 4) - (((up - high) / 0.22) ** 4))
                base = min(max(base * (sky + sun), 0.0), 255.0)
                if mirror > 0:
                    c0 = c0 * (1 - mirror) + base * (b0 / 255.0 * 0.6 + 0.4) * mirror
                    c1 = c1 * (1 - mirror) + base * 0.98 * (b1 / 255.0 * 0.6 + 0.4) * mirror
                    c2 = c2 * (1 - mirror) + base * 0.95 * (b2 / 255.0 * 0.6 + 0.4) * mirror
                if clear > 0:
                    rim = (1 - ne) ** 2
                    keep = min(max(clear * (1 - rim), 0.0), 1.0)
                    # (what is behind is seen shifted, as through thick glass)
                    bx = min(max(x + int(nx * 10), 0), w - 1); by = min(max(y + int(ny * 10), 0), h - 1)
                    c0 = behind[by, bx, 0] * keep + (c0 * 0.4 + base * 0.6) * (1 - keep)
                    c1 = behind[by, bx, 1] * keep + (c1 * 0.4 + base * 0.6) * (1 - keep)
                    c2 = behind[by, bx, 2] * keep + (c2 * 0.4 + base * 0.6) * (1 - keep)
            out[y, x, 0] = c0; out[y, x, 1] = c1; out[y, x, 2] = c2


class Pictures:
    """The textures of a film, end to end, each laid in once."""

    def __init__(self):
        self.at, self.list, self.info, self.size, self.flat = {}, [], [], 0, None

    def number(self, texture):
        k = self.at.get(id(texture))
        if k is None:
            k = self.at[id(texture)] = len(self.list)
            self.list.append(texture)
            self.info.append((self.size, texture.shape[0], texture.shape[1]))
            self.size += texture.size
            self.flat = None
        return k

    def all(self):
        if self.flat is None:
            self.flat = np.concatenate([t.ravel() for t in self.list])
        return self.flat, np.array(self.info, np.int64)


def render(meshes, K, R, t, light, room, pictures):
    """One clean picture, (H + 2 PAD, W + 2 PAD, 3) float BGR."""
    w, h = W + 2 * PAD, H + 2 * PAD
    out = np.empty((h, w, 3), np.float32)
    out[:] = room["back"]
    depth = np.full((h, w), 1e9, np.float64)
    eye = -R.T @ t
    sd, sR, sorigin, sscale = light["map"]
    for clear_pass in (False, True):
        group = [m for m in meshes if (m.clear > 0) == clear_pass]
        if not group:
            continue
        offsets = np.cumsum([0] + [len(m.verts) for m in group])
        verts = np.concatenate([m.verts for m in group])
        tris = np.concatenate([m.tris + o for m, o in zip(group, offsets)])
        mat = np.concatenate([np.full(len(m.tris), i, np.int64) for i, m in enumerate(group)])
        mats = np.array([(m.shine, m.gloss, m.mirror, m.clear, -1 if m.texture is None else pictures.number(m.texture)) for m in group], np.float64)
        normals = np.concatenate([m.normals for m in group])
        uvs = np.concatenate([np.zeros((len(m.tris), 3, 2), np.float32) if m.uv is None else m.uv.astype(np.float32) for m in group])
        colours = np.concatenate([m.colour for m in group]).astype(np.float32)
        texels, texinfo = pictures.all()
        p = verts @ R.T + t
        z = p[:, 2].copy()
        xy = p[:, :2] / np.maximum(z, 1e-3)[:, None] * [K[0, 0], K[1, 1]] + [K[0, 2] + PAD, K[1, 2] + PAD]
        ids = np.full((h, w), -1, np.int32)
        bary = np.zeros((h, w, 2), np.float64)
        raster(xy, z, tris, depth, ids, bary)
        shade(out, ids, bary, verts[tris], normals, uvs, colours, mat, mats, texels, texinfo, eye,
              light["way"], float(light["sun"]), float(light["sky"]), sd, sR, sorigin, float(sscale), float(room["phase"]), clear_pass)
    return out


def shadow_map(meshes, way):
    """How far along the lamp's way the first thing is, over the table."""
    way = way / np.linalg.norm(way)
    right = np.cross(-way, [0, 1.0, 0])
    right /= np.linalg.norm(right)
    sR = np.array([right, np.cross(-way, right), -way])
    origin = np.array([PAGE_W / 2, PAGE_H / 2, 0.0]) + way * 900
    corner = np.array([-400.0, -400.0])
    scale, n = 1.5, 1200
    depth = np.full((n, n), 1e9, np.float64)
    ids = np.full((n, n), -1, np.int32)
    bary = np.zeros((n, n, 2), np.float64)
    shift = origin + sR[0] * corner[0] + sR[1] * corner[1]
    for m in meshes:
        if not m.casts or m.clear:
            continue
        q = (m.verts - shift) @ sR.T
        raster(q[:, :2] * scale, q[:, 2], m.tris, depth, ids, bary)
    return depth.astype(np.float32), sR, shift, scale


def print_page(rng, marks=1.0, style="text"):
    """The picture on the sheet, 6 pixels a millimetre."""
    px = 6
    page = np.full((int(PAGE_H * px), int(PAGE_W * px), 3), 236, np.uint8)
    letters = "abcdefghijklmnopqrstuvwxyz0123456789"
    ink = lambda c: tuple(int(236 + (x - 236) * marks) for x in c)
    if style == "text":
        for row in range(16, 290, 9):
            text = "".join(rng.choice(list(letters + "     "), 46))
            cv2.putText(page, text, (10 * px, row * px), cv2.FONT_HERSHEY_SIMPLEX, 0.9, ink((45, 40, 40)), 2, cv2.LINE_AA)
        for _ in range(14):
            c = (int(rng.integers(15, 195)) * px, int(rng.integers(15, 280)) * px)
            cv2.circle(page, c, int(rng.integers(3, 9)) * px, ink(tuple(rng.integers(30, 200, 3))), -1, cv2.LINE_AA)
    elif style == "sparse":  # a letter: a few lines at the top and a signature
        for row in range(25, 85, 10):
            text = "".join(rng.choice(list(letters + "     "), 36))
            cv2.putText(page, text, (20 * px, row * px), cv2.FONT_HERSHEY_SIMPLEX, 0.9, ink((45, 40, 40)), 2, cv2.LINE_AA)
        cv2.putText(page, "yours truly", (120 * px, 260 * px), cv2.FONT_HERSHEY_SCRIPT_SIMPLEX, 2.0, ink((90, 40, 20)), 3, cv2.LINE_AA)
    elif style == "grid":  # squared paper: every place looks like the next
        for x in range(0, int(PAGE_W), 5):
            cv2.line(page, (x * px, 0), (x * px, page.shape[0]), ink((200, 150, 110)), 2)
        for y in range(0, int(PAGE_H), 5):
            cv2.line(page, (0, y * px), (page.shape[1], y * px), ink((200, 150, 110)), 2)
        cv2.putText(page, "name:", (15 * px, 20 * px), cv2.FONT_HERSHEY_SIMPLEX, 1.4, ink((40, 40, 40)), 3)
    return page


def page_mesh(picture, rng, bent=0.0, torn=False):
    """The sheet as a fine net: curled up to `bent` mm at one end and corner, a corner torn off when asked."""
    nx, ny = 43, 60
    x, y = np.meshgrid(np.linspace(0, PAGE_W, nx), np.linspace(0, PAGE_H, ny))
    lift = np.zeros_like(x)
    if bent:
        lift += bent * np.clip((y / PAGE_H - 0.7) / 0.3, 0, 1) ** 2
        lift += bent * 0.6 * np.clip(1 - np.hypot(x, y) / 90, 0, 1) ** 2
        lift += bent * 0.15 * (1 + np.sin(x / 37 + rng.uniform(0, 6)) * np.sin(y / 53 + rng.uniform(0, 6)))
    verts = np.stack([x.ravel(), y.ravel(), -0.3 - lift.ravel()], 1)
    uvs = np.stack([x.ravel() / PAGE_W, 1 - y.ravel() / PAGE_H], 1)
    tris = []
    for j in range(ny - 1):
        for i in range(nx - 1):
            a = j * nx + i
            tris += [(a, a + 1, a + nx + 1), (a, a + nx + 1, a + nx)]
    tris = np.array(tris)
    if torn:
        mid = verts[tris].mean(1)
        jag = 6 * np.sin(mid[:, 0] / 4) + 4 * np.sin(mid[:, 1] / 3)
        tris = tris[(PAGE_W - mid[:, 0]) + (PAGE_H - mid[:, 1]) > 45 + jag]
    m = Mesh(verts, tris, uv=uvs[tris], texture=picture, shine=0.03, casts=bent > 0)
    return m


def table_mesh(rng, kind="wood"):
    size, px = 900, 2
    n = size * px
    if kind == "wood":
        grain = cv2.resize(rng.normal(0, 1, (n // 3, 24)).astype(np.float32), (n, n))
        pic = np.clip(np.float32([60, 105, 160]) + grain[..., None] * [9, 14, 18], 0, 255).astype(np.uint8)
    elif kind == "white":
        pic = np.clip(225 + cv2.GaussianBlur(rng.normal(0, 8, (n, n)).astype(np.float32), (0, 0), 2), 0, 255).astype(np.uint8)
        pic = cv2.cvtColor(pic, cv2.COLOR_GRAY2BGR)
    elif kind == "cloth":
        yy, xx = np.mgrid[0:n, 0:n]
        check = (((xx // 60) + (yy // 60)) % 2)
        pic = np.where(check[..., None] > 0, np.uint8([60, 50, 170]), np.uint8([200, 205, 215]))
    else:  # dark
        pic = np.clip(35 + rng.normal(0, 5, (n, n, 3)), 0, 255).astype(np.uint8)
    o = np.array([PAGE_W / 2 - size / 2, PAGE_H / 2 - size / 2])
    verts, uv, tris = [], [], []
    k = 12
    for j in range(k + 1):
        for i in range(k + 1):
            verts.append((o[0] + size * i / k, o[1] + size * j / k, 0.0))
            uv.append((i / k, 1 - j / k))
    for j in range(k):
        for i in range(k):
            a = j * (k + 1) + i
            tris += [(a, a + 1, a + k + 2), (a, a + k + 2, a + k + 1)]
    tris = np.array(tris)
    return Mesh(np.array(verts), tris, uv=np.array(uv)[tris], texture=pic, shine=0.04, casts=False)


def capsule_mesh(a, b, r, colour, sides=14):
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    e = np.cross(d, [0.3, 0.5, 0.8]); e /= np.linalg.norm(e)
    f = np.cross(d, e)
    rings = [(a - d * r * 0.9, r * 0.3), (a - d * r * 0.5, r * 0.85), (a, r), (b, r), (b + d * r * 0.5, r * 0.85), (b + d * r * 0.9, r * 0.3)]
    verts = [c + rr * (np.cos(t) * e + np.sin(t) * f) for c, rr in rings for t in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
    tris = []
    for j in range(len(rings) - 1):
        for i in range(sides):
            p, q = j * sides + i, j * sides + (i + 1) % sides
            tris += [(p, q, q + sides), (p, q + sides, p + sides)]
    return Mesh(np.array(verts), np.array(tris), colour)


def hand_meshes(at, towards):
    """A hand reaching in from off the page."""
    skin = (130, 165, 215)
    at, towards = np.array(at, float), np.array(towards, float)
    towards /= np.linalg.norm(towards)
    side = np.cross(towards, [0, 0, 1.0]); side /= np.linalg.norm(side)
    wrist = at - towards * 90
    out = [capsule_mesh(wrist - towards * 260, wrist, 30, skin)]
    for k in range(-2, 2):
        base = wrist + side * (k + 0.5) * 20
        out.append(capsule_mesh(base, at + side * (k + 0.5) * 24, 10, skin))
    return out


def lens(K, dist):
    """Where each pixel of the taken picture comes from in the drawn one."""
    grid = np.stack(np.meshgrid(np.arange(W), np.arange(H)), -1).reshape(-1, 1, 2).astype(np.float64)
    ideal = cv2.undistortPoints(grid, K, dist, P=K).reshape(H, W, 2).astype(np.float32) + PAD
    return ideal[..., 0], ideal[..., 1]


DEFAULT = dict(
    seed=1, focal=1600.0, dist=(0.06, -0.12), shake=1.6, blur=0.5, noise=3.0, light=1.0, sun=0.65, sky=0.4,
    lamp=(0.45, -0.3, -0.84), glare=0.25, vignette=0.3, flicker=0.0, drift=0.0, jpeg=0, rolling=0.0, focus=0.0,
    marks=1.0, print="text", bent=0.0, torn=False, table="wood", hand=False, clutter=False, turntable=False,
    heights=(62, 40, 18), sweep=360, distance=470, frames=135, bump=0.0, soft=0.0, warm=0.0)


def film(out, parts, how):
    """parts: function(frame number, count) -> list of Mesh. how: the DEFAULT keys that differ."""
    c = {**DEFAULT, **how}
    rng = np.random.default_rng(c["seed"])
    focal = c["focal"] * W / 1080  # (the setting is as for a 1080 wide picture)
    K = np.float64([[focal, 0, W / 2], [0, focal, H / 2], [0, 0, 1]])
    dist = np.float64([c["dist"][0], c["dist"][1], 0, 0, 0])
    maps = lens(K, dist)
    room = dict(back=np.float32([90, 90, 90]), phase=rng.uniform(0, 6.28))
    table = table_mesh(rng, c["table"])
    page = page_mesh(print_page(rng, c["marks"], c["print"]), rng, c["bent"], c["torn"])
    table.shade_normals(); page.shade_normals()
    way = np.float64(c["lamp"]); way /= np.linalg.norm(way)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    vignette = 1.04 - c["vignette"] * (((xx - W / 2) ** 2 + (yy - H / 2) ** 2) / (H / 2) ** 2)
    first = parts(0, 1)
    top = min(m.verts[:, 2].min() for m in first)
    aim = np.float64([PAGE_W / 2, PAGE_H / 2, top * 0.4])
    # stand back far enough that the page's middle and the part are in the picture
    reach = max(c["distance"], 2.6 * max(-top, 150) * c["focal"] / 1600)
    centre = np.array([PAGE_W / 2, PAGE_H / 2, 0.0])
    clutter = []
    if c["clutter"]:
        for x, y, r, col in ((-60, 60, 30, (40, 90, 40)), (280, 220, 40, (150, 60, 40)), (120, -70, 25, (30, 30, 30)), (200, 280, 11, (30, 140, 200))):
            clutter.append(capsule_mesh((x, y, -r), (x + 30, y + 10, -r), r, col))
        for m in clutter:
            m.shade_normals()

    per = c["frames"]
    shots = dict(
        empty=[(a, d, reach + 50) for a, d in (c.get("bare") or [(a, 68) for a in np.linspace(80, 100, 60)])],
        # (a hand does not jump: it rises or sinks from one height to the next as it goes round)
        object=[(a, d if k == 0 or i >= per // 5 else c["heights"][k - 1] + (d - c["heights"][k - 1]) * i / (per // 5), reach + 10 - 10 * k)
                for k, d in enumerate(c["heights"]) for i, a in enumerate(np.linspace(0, c["sweep"], per, endpoint=False))])
    pictures = Pictures()
    cameras = dict(focal=focal, dist=dist)
    for file, list_ in shots.items():
        video = cv2.VideoWriter(f"{out}/{file}.mp4", cv2.VideoWriter_fourcc(*"mp4v"), 30, (W, H))
        shake, last = np.zeros(3), None
        shadow_still = None
        for n, (angle, down, distance) in enumerate(list_):
            shake = 0.85 * shake + rng.normal(0, c["shake"] * 0.8, 3)
            bare = file == "empty"
            things = [] if bare else parts(n, len(list_))
            turning = c["turntable"] and not bare
            at = 90.0 if turning else angle
            a, d = np.radians(at + shake[0] * 0.15), np.radians(down + shake[1] * 0.15)
            eye = aim + (distance + shake[2]) * np.array([np.cos(d) * np.cos(a), np.cos(d) * np.sin(a), -np.sin(d)])
            R, t = look_at(eye, aim + shake)
            cameras.setdefault(file, []).append(np.c_[R, t])
            scene_page, extra = page, list(clutter)
            if turning:
                # the sheet and what is on it turn; the table, the lamp and the phone stay
                q = np.radians(90 - angle)
                turn = np.array([[np.cos(q), -np.sin(q), 0], [np.sin(q), np.cos(q), 0], [0, 0, 1]])
                spin = lambda m: _moved(m, (m.verts - centre) @ turn.T + centre)
                scene_page = spin(page)
                things = [spin(m) for m in things]
            hands = []
            if c["hand"] and not bare and n % 97 > 70:
                s = (n % 97 - 70) / 27
                hands = hand_meshes((PAGE_W / 2 + 190 - 90 * np.sin(s * np.pi), PAGE_H / 2 + 30, -70), (-1, -0.1, 0.1))
                for m in hands:
                    m.shade_normals()
            if not bare:
                for m in things:
                    if m.normals is None:
                        m.shade_normals()
            casting = things + hands + extra + ([scene_page] if c["bent"] else [])
            moving = turning or c["soft"] or c["bump"] or hands
            if bare or moving or shadow_still is None:
                smap = shadow_map(casting, way)
                if not bare and not moving:
                    shadow_still = smap
            else:
                smap = shadow_still
            wobble = 1 + c["flicker"] * np.sin(n * 2.1) + c["drift"] * np.sin(n / 35.0)
            light = dict(way=way, sun=c["sun"] * c["light"] * wobble, sky=c["sky"] * c["light"] * wobble, map=smap)
            im = render([table, scene_page] + things + hands + extra, K, R, t, light, room, pictures)
            if c["glare"]:
                gx = PAD + W * (0.5 + 0.4 * np.sin(n / 40)); gy = PAD + H * 0.55
                ys, xs = np.ogrid[0:im.shape[0], 0:im.shape[1]]
                im *= (1 + c["glare"] * np.exp(-((xs - gx) ** 2 + (ys - gy) ** 2) / 180.0 ** 2)).astype(np.float32)[..., None]
            taken = cv2.remap(im, *maps, cv2.INTER_LINEAR, borderValue=(90, 90, 90))
            here = (aim @ R.T + t)
            here = here[:2] / here[2] * focal
            moved = np.zeros(2) if last is None else here - last + rng.normal(0, 2 * c["shake"], 2)
            last = here
            if c["rolling"]:
                # the rows are taken one after another while the phone moves
                lag = (np.mgrid[0:H, 0:W][0].astype(np.float32) / H - 0.5) * c["rolling"]
                taken = cv2.remap(taken, (xx + lag * float(moved[0])).astype(np.float32), (yy + lag * float(moved[1])).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            length = int(min(np.linalg.norm(moved) * c["blur"], 25))
            if length > 1:
                length = length * 3 // 4 or 1
                kernel = np.zeros((2 * length + 1,) * 2, np.float32)
                step = moved / np.linalg.norm(moved) * length / 2
                cv2.line(kernel, tuple((length - step).astype(int)), tuple((length + step).astype(int)), 1.0, 1)
                taken = cv2.filter2D(taken, -1, kernel / kernel.sum())
            if c["focus"]:
                soft = c["focus"] * max(0.0, np.sin(n / 13.0)) ** 4
                if soft > 0.4:
                    taken = cv2.GaussianBlur(taken, (0, 0), soft)
            taken = taken * vignette[..., None]
            if c["warm"]:
                taken = taken * np.float32([1 - c["warm"], 1, 1 + c["warm"] * 0.5])
            taken = np.clip(taken + rng.standard_normal(taken.shape, np.float32) * c["noise"], 0, 255).astype(np.uint8)
            if c["jpeg"]:
                taken = cv2.imdecode(cv2.imencode(".jpg", taken, [cv2.IMWRITE_JPEG_QUALITY, c["jpeg"]])[1], 1)
            video.write(taken)
        video.release()
    np.savez(f"{out}/cameras.npz", **cameras)  # where the phone truly was at each frame


def _moved(m, verts):
    out = Mesh(verts, m.tris, m.colour, m.uv, m.texture, m.shine, m.gloss, m.mirror, m.clear, m.casts)
    out.shade_normals()
    return out
