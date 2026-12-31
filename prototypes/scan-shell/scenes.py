# Scan start cards as little world-view scenes.  usage: python scenes.py OUTDIR
# Needs numpy, scipy, opencv, scikit-image (not in the app). Everything drawn is made here: no photographs.
import sys
import numpy as np, cv2
from scipy import ndimage
from skimage import measure

OUT = sys.argv[1]
W, H, SS = 800, 520, 2  # the card, and the supersampling
rng = np.random.default_rng(3)
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)[::-1]  # (BGR, as cv2)

THEMES = {
    "light": dict(bg=("ffffff", "eef0f3"), grid="9ea1ab", ink="2b2b2d", teal="12a7a2", glow="1ab8b3", body="c9c9cd", cube="1c7f9c", sketch="0f8f8a", shadow=.20),
    "dark": dict(bg=("24262c", "141519"), grid="666975", ink="e2e3e8", teal="35e0da", glow="1ab8b3", body="b9bcc6", cube="4fc3e8", sketch="5ff0ea", shadow=.45),
}

class Cam:
    def __init__(self, az, el, dist, target, fov=30):
        a, e = np.radians(az), np.radians(el)
        self.eye = np.array(target) + dist * np.array([np.cos(e) * np.sin(a), -np.cos(e) * np.cos(a), np.sin(e)])
        f = np.array(target) - self.eye; f /= np.linalg.norm(f)
        r = np.cross(f, [0, 0, 1]); r /= np.linalg.norm(r)
        self.R = np.stack([r, np.cross(r, f), f]); self.k = (H * SS / 2) / np.tan(np.radians(fov) / 2)
    def __call__(self, P):
        q = (np.atleast_2d(P) - self.eye) @ self.R.T
        return np.stack([W * SS / 2 + self.k * q[:, 0] / q[:, 2], H * SS / 2 - self.k * q[:, 1] / q[:, 2]], 1), q[:, 2]

class Scene:
    def __init__(self, theme, cam):
        self.t, self.cam = THEMES[theme], cam
        a, b = (rgb(c) for c in self.t["bg"])
        k = np.linspace(0, 1, H * SS, dtype=np.float32)[:, None, None]
        self.img = np.repeat(a * (1 - k) + b * k, W * SS, 1)
        self.z = np.full((H * SS, W * SS), 1e9, np.float32)

    def line(self, pts, colour, width=1.5, alpha=1.0, dash=0, glow=0):
        """A line through points of the world, over what is there."""
        p, _ = self.cam(np.asarray(pts, float))
        layer = np.zeros(self.z.shape, np.uint8)
        for a, b in zip(p[:-1], p[1:]):
            n = max(1, int(np.linalg.norm(b - a) / (dash * SS))) if dash else 1
            for i in range(n):
                if dash and i % 2: continue
                u, v = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
                cv2.line(layer, (int(u[0] * 16), int(u[1] * 16)), (int(v[0] * 16), int(v[1] * 16)), 255, max(1, int(width * SS)), cv2.LINE_AA, 4)
        m = layer.astype(np.float32) / 255
        if glow:
            g = cv2.GaussianBlur(m, (0, 0), glow * SS)
            g = np.clip(g / max(g.max(), 1e-6) * 1.5, 0, 1)
            self.blend(rgb(self.t["glow"]), g * .55 * alpha)
        self.blend(rgb(colour), m * alpha)

    def blend(self, colour, a):
        self.img += a[..., None] * (colour - self.img)

    def dot(self, P, colour, r=4, ring=None):
        p, _ = self.cam(P)
        c = (int(p[0, 0]), int(p[0, 1]))
        cv2.circle(self.img, c, int(r * SS), [float(x) for x in rgb(colour)], -1, cv2.LINE_AA)
        if ring: cv2.circle(self.img, c, int(r * SS), [float(x) for x in rgb(ring)], int(1.2 * SS), cv2.LINE_AA)

    def grid(self, size=4, step=.5, z=0.0):
        for v in np.arange(-size, size + 1e-6, step):
            fade = max(0, 1 - (abs(v) / size) ** 2) * .5
            self.line([(v, -size, z), (v, size, z)], self.t["grid"], .7, fade)
            self.line([(-size, v, z), (size, v, z)], self.t["grid"], .7, fade)

    def shadow(self, V, F, z=0.0, soft=14):
        S = V - np.outer((V[:, 2] - z) / .9, np.array([.35, .25, .9]))
        p, _ = self.cam(S)
        m = np.zeros(self.z.shape, np.uint8)
        for tri in F: cv2.fillConvexPoly(m, p[tri].astype(np.int32), 255)
        self.blend(np.zeros(3, np.float32), cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), soft * SS) * self.t["shadow"])

    def mesh(self, V, F, colour=None, uv=None, tex=None, smooth=True, shine=.25, flat=False):
        p, depth = self.cam(V)
        fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        fn /= np.maximum(np.linalg.norm(fn, axis=1)[:, None], 1e-12)
        N = np.zeros_like(V)
        if smooth:
            for k in range(3): np.add.at(N, F[:, k], fn)
            N /= np.maximum(np.linalg.norm(N, axis=1)[:, None], 1e-12)
        base = None if colour is None else (rgb(colour) if isinstance(colour, str) else colour)
        key, fill = np.array([-.55, -.6, .65]), np.array([.8, -.2, .25])
        key /= np.linalg.norm(key); fill /= np.linalg.norm(fill)
        for i, tri in enumerate(F):
            a, b, c = p[tri]
            x0, y0 = max(0, int(min(a[0], b[0], c[0]))), max(0, int(min(a[1], b[1], c[1])))
            x1, y1 = min(W * SS - 1, int(max(a[0], b[0], c[0])) + 1), min(H * SS - 1, int(max(a[1], b[1], c[1])) + 1)
            den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if x1 < x0 or y1 < y0 or abs(den) < 1e-9: continue
            xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
            l0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
            l1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
            l2 = 1 - l0 - l1
            inside = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
            if not inside.any(): continue
            w = np.stack([l0, l1, l2], -1)[inside] / depth[tri]
            d = 1 / w.sum(1); w *= d[:, None]
            yy, xx = ys[inside].astype(int), xs[inside].astype(int)
            near = d < self.z[yy, xx]
            if not near.any(): continue
            yy, xx, w, d = yy[near], xx[near], w[near], d[near]
            n = w @ N[tri] if smooth else np.tile(fn[i], (len(d), 1))
            n /= np.maximum(np.linalg.norm(n, axis=1)[:, None], 1e-12)
            view = self.cam.eye - w @ V[tri]; view /= np.linalg.norm(view, axis=1)[:, None]
            n = np.where((n * view).sum(1)[:, None] < 0, -n, n)
            if tex is not None:
                t = w @ uv[tri]
                col = tex[np.clip((t[:, 1] * (tex.shape[0] - 1)).astype(int), 0, tex.shape[0] - 1), np.clip((t[:, 0] * (tex.shape[1] - 1)).astype(int), 0, tex.shape[1] - 1)]
            else: col = base
            if flat: out = np.ones((len(d), 1)) * col
            else:
                light = .38 + .55 * np.clip(n @ key, 0, 1) + .22 * np.clip(n @ fill, 0, 1) + .12 * np.clip(n[:, 2], 0, 1)
                half = key + view; half /= np.linalg.norm(half, axis=1)[:, None]
                out = col * light[:, None] + 255 * shine * np.clip((n * half).sum(1), 0, 1)[:, None] ** 40
            self.img[yy, xx] = np.clip(out, 0, 255); self.z[yy, xx] = d

    def save(self, name):
        cv2.imwrite(f"{OUT}/{name}.png", cv2.resize(np.clip(self.img, 0, 255).astype(np.uint8), (W, H), interpolation=cv2.INTER_AREA))


# ---- shapes ----
def grid_mesh(P):
    """A sheet of points (rows, columns, 3) as triangles."""
    h, w, _ = P.shape
    i = np.arange(h * w).reshape(h, w)
    a, b, c, d = i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]
    return P.reshape(-1, 3), np.concatenate([np.stack([a, d, c], -1).reshape(-1, 3), np.stack([a, c, b], -1).reshape(-1, 3)])

def implicit(f, lo, hi, step):
    axes = [np.arange(l, h + step, step) for l, h in zip(lo, hi)]
    X, Y, Z = np.meshgrid(*axes, indexing="ij")
    V, F, _, _ = measure.marching_cubes(f(X, Y, Z), 0, spacing=(step,) * 3)
    return V + lo, F[:, ::-1]

def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)

def ellipsoid(X, Y, Z, c, r):
    q = np.sqrt(((X - c[0]) / r[0]) ** 2 + ((Y - c[1]) / r[1]) ** 2 + ((Z - c[2]) / r[2]) ** 2)
    return (q - 1) * min(r)

# a gasket, as seen from above: negative inside
def gasket(x, y):
    ring = np.hypot(x, y) - 1.0
    ears = np.minimum(np.hypot(x - 1.45, y) - .46, np.hypot(x + 1.45, y) - .46)
    body = smin(ring, ears, .55)
    holes = np.minimum(np.hypot(x, y) - .62, np.minimum(np.hypot(x - 1.45, y) - .18, np.hypot(x + 1.45, y) - .18))
    return np.maximum(body, -holes)

def loops(f, span=2.1, n=600):
    g = np.linspace(-span, span, n)
    X, Y = np.meshgrid(g, g)
    out = [np.stack([g[0] + c[:, 1] * (g[1] - g[0]), g[0] + c[:, 0] * (g[1] - g[0])], 1) for c in measure.find_contours(f(X, Y), 0)]
    return sorted(out, key=len, reverse=True)

# the carved panel: heights over -1..1
def carving(x, y):
    r, a = np.hypot(x, y), np.arctan2(y, x)
    def petals(n, turn, inner, outer, width, high):
        k = (a - turn) % (2 * np.pi / n) - np.pi / n
        u, v = (r * np.cos(k) - (inner + outer) / 2) / ((outer - inner) / 2), r * np.sin(k) / width
        d = u ** 2 + (v / np.clip(1 - .35 * u, .3, 2)) ** 2
        return high * np.sqrt(np.clip(1 - d, 0, 1)) * (1 - .35 * np.exp(-(v * 6) ** 2) * (d < .8))
    h = np.maximum(petals(8, 0, .14, .72, .17, .17), petals(8, np.pi / 8, .1, .55, .12, .23))
    h = np.maximum(h, .26 * np.sqrt(np.clip(1 - (r / .18) ** 2, 0, 1)))
    h += .07 * np.exp(-((r - .82) / .035) ** 2)
    edge = np.maximum(np.abs(x), np.abs(y))
    h += .09 * np.exp(-((edge - .91) / .04) ** 2)
    for sx in (-.74, .74):
        for sy in (-.74, .74): h = np.maximum(h, .1 * np.sqrt(np.clip(1 - np.hypot(x - sx, y - sy) ** 2 / .1 ** 2, 0, 1)))
    return h


# ---- the colour prints ----
N = 570  # the photo's side

def noise(sigma, size=(N, N)):
    n = ndimage.gaussian_filter(rng.normal(0, 1, size), sigma)
    return (n / n.std()).astype(np.float32)

def developed(img):
    """A picture as a colour film print: warm, a little soft, lifted blacks, grain, dim corners, a date in the corner."""
    img = cv2.GaussianBlur(np.clip(img, 0, 255).astype(np.float32), (0, 0), .8) / 255
    img = img * img * (3 - 2 * img) * .35 + img * .65
    img = img * np.array([.90, .99, 1.04], np.float32) + np.array([.055, .032, .02], np.float32)
    yy, xx = np.mgrid[-1:1:N * 1j, -1:1:N * 1j]
    img *= (1 - .30 * np.clip(xx ** 2 + yy ** 2 - .4, 0, 1))[..., None]
    img = np.clip(img * 255 + noise(.8)[..., None] * 7, 0, 255)
    stamp = np.zeros((N, N), np.uint8)
    cv2.putText(stamp, "12 31 '26", (N - 200, N - 26), cv2.FONT_HERSHEY_DUPLEX, 1.05, 255, 2, cv2.LINE_AA)
    m = stamp.astype(np.float32) / 255
    img += (rgb("ff9a2e") - img) * np.clip(m + cv2.GaussianBlur(m, (0, 0), 3) * .6, 0, 1)[..., None]
    return img

def camera_mark(card, x, y, ink):
    c = [float(v) for v in ink]
    cv2.rectangle(card, (x, y + 9), (x + 58, y + 46), c, -1, cv2.LINE_AA)
    cv2.rectangle(card, (x + 15, y), (x + 38, y + 10), c, -1, cv2.LINE_AA)
    cv2.circle(card, (x + 29, y + 28), 13, [float(v) for v in rgb("efe4c8")], -1, cv2.LINE_AA)
    cv2.circle(card, (x + 29, y + 28), 8, c, -1, cv2.LINE_AA)
    cv2.circle(card, (x + 49, y + 17), 3, [float(v) for v in rgb("efe4c8")], -1, cv2.LINE_AA)

def print_of(photo):
    """The photo mounted on its paper: a wide foot with the film's name and a camera."""
    h, w = 720, 660
    paper = rgb("e3d5b4") + noise(1.5, (h, w))[..., None] * 3
    card = np.clip(paper, 0, 255).astype(np.uint8)
    card[36:36 + N, 45:45 + N] = np.clip(cv2.resize(photo, (N, N)), 0, 255).astype(np.uint8)
    cv2.rectangle(card, (43, 34), (46 + N, 37 + N), [float(v) for v in rgb("8c7a58")], 3, cv2.LINE_AA)
    camera_mark(card, 50, 640, rgb("4a3b28"))
    cv2.putText(card, "COLOR FILM  400", (130, 678), cv2.FONT_HERSHEY_DUPLEX, 1.15, [float(v) for v in rgb("4a3b28")], 2, cv2.LINE_AA)
    for k, c in enumerate(("d9432f", "e8862a", "f0bd35")):
        cv2.rectangle(card, (552 + k * 22, 642), (568 + k * 22, 688), [float(v) for v in rgb(c)], -1)
    return card.astype(np.float32)

def gasket_photo():
    g = np.linspace(-2.1, 2.1, N)
    X, Y = np.meshgrid(g, -g)
    # a wooden bench under it
    row = np.floor((Y + 2.1) / 1.05)
    tone = .9 + .1 * np.sin(row * 2.6) + noise((1.2, 26)) * .07 + .08 * np.sin(Y * 23 + noise((9, 60)) * 2.2)
    wood = rgb("c9874a") * tone[..., None]
    seam = np.abs((Y + 2.1) / 1.05 - np.round((Y + 2.1) / 1.05)) * 1.05
    wood *= (1 - .45 * np.clip(1 - seam / .018, 0, 1))[..., None]
    wood *= (1.12 - .22 * np.clip((X - Y + 4.2) / 8.4, 0, 1))[..., None]
    inside = np.clip(.5 - gasket(X, Y) / (4.2 / N), 0, 1)
    shade = cv2.GaussianBlur(np.clip(.5 - gasket(X - .08, Y + .1) / .05, 0, 1).astype(np.float32), (0, 0), 7)
    wood *= (1 - .5 * shade)[..., None]
    part = rgb("33312f") + noise(1)[..., None] * 9
    lit = np.clip(.5 - gasket(X + .035, Y - .045) / (4.2 / N), 0, 1)
    part = part + (inside * (1 - lit))[..., None] * 75
    return developed(wood * (1 - inside[..., None]) + part * inside[..., None])

PANEL = 440  # the carving's side within its photo

def carving_photo():
    # the wall behind: brick
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    bh, bw = 78, 176
    course = np.floor(yy / bh)
    xs = xx + (course % 2) * bw / 2
    tone = .9 + .16 * np.sin(course * 5.3 + np.floor(xs / bw) * 2.7)
    brick = rgb("a9503a") * (tone + noise(4) * .07 + noise(.8) * .05)[..., None]
    mortar = (np.minimum(yy % bh, bh - yy % bh) < 5) | (np.minimum(xs % bw, bw - xs % bw) < 5)
    wall = np.where(mortar[..., None], rgb("c9bba6") + noise(1)[..., None] * 12, brick).astype(np.float32)
    # the panel, in white house paint
    g = np.linspace(-1, 1, PANEL)
    X, Y = np.meshgrid(g, -g)
    h = carving(X, Y)
    h_brushed = h + noise((.8, 7), h.shape) * .0012
    dx, dy = np.gradient(h_brushed, g[1] - g[0], axis=1), -np.gradient(h_brushed, g[1] - g[0], axis=0)
    n = np.stack([-dx, -dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1)[..., None]
    L = np.array([-.6, .65, .5]); L /= np.linalg.norm(L)
    lam = np.clip(n @ L, 0, 1)
    ao = np.clip(ndimage.gaussian_filter(h, 7) - h, 0, .15)
    lit = .50 + .56 * lam - 1.3 * ao + .10 * lam ** 24
    panel = rgb("f1eee4") * lit[..., None]
    o = (N - PANEL) // 2
    shade = np.zeros((N, N), np.float32); shade[o + 22:o + PANEL + 22, o + 16:o + PANEL + 16] = 1
    wall *= (1 - .55 * cv2.GaussianBlur(shade, (0, 0), 10))[..., None]
    wall[o:o + PANEL, o:o + PANEL] = panel
    return developed(wall)

def standing_print(s, card, centre, size, turn, lean):
    """The print stood in the world, turned and leaned back. Returns a function: a place on the photo (0..1) to the world."""
    w, h = size, size * 720 / 660
    a, l = np.radians(turn), np.radians(lean)
    right = np.array([np.cos(a), np.sin(a), 0])
    up = np.array([-np.sin(a) * np.sin(l), np.cos(a) * np.sin(l), np.cos(l)])
    at = lambda u, v: np.array(centre) + (u - .5) * w * right + (.5 - v) * h * up
    V = np.array([at(0, 0), at(1, 0), at(1, 1), at(0, 1)])
    F = np.array([[0, 3, 2], [0, 2, 1]])
    s.shadow(V, F, soft=18)
    s.mesh(V, F, uv=np.array([[0, 0], [1, 0], [1, 1], [0, 1]], float), tex=card, smooth=False, flat=True)
    s.line([*V, V[0]], "77674a", 1.8)
    return lambda u, v: at((45 + u * 570) / 660, (36 + v * 570) / 720)

def lasers(s, pairs):
    for a, b in pairs:
        s.line([a, b], s.t["teal"], .9, .95, glow=2.2)
        s.dot(a, "eafffe", 3.6, s.t["teal"])
        s.dot(b, "eafffe", 3.6, s.t["teal"])


# ---- the four ----
def sketch_scene(theme):
    s = Scene(theme, Cam(-4, 30, 10.3, (.05, 0, .75)))
    s.grid()
    at = standing_print(s, print_of(gasket_photo()), (-2.0, .5, 1.45), 2.4, 14, 10)
    centre, k = np.array([1.75, -.5, .02]), .78
    ls = loops(gasket)
    world = [centre + np.c_[l * k, np.zeros(len(l))] for l in ls]
    # a faint fill under the sketch, then the lines
    p, _ = s.cam(world[0])
    m = np.zeros(s.z.shape, np.uint8)
    cv2.fillPoly(m, [p.astype(np.int32)], 255)
    for hole in world[1:]: cv2.fillPoly(m, [s.cam(hole)[0].astype(np.int32)], 0)
    s.blend(rgb(s.t["glow"]), m.astype(np.float32) / 255 * .16)
    for l in world: s.line([*l, l[0]], s.t["sketch"], 2.2, glow=2)
    for x in (-1.45, 0, 1.45):
        s.line([centre + k * np.array([x - .3, 0, 0]), centre + k * np.array([x + .3, 0, 0])], s.t["ink"], .8, .55, dash=5)
        s.line([centre + k * np.array([x, -.3, 0]), centre + k * np.array([x, .3, 0])], s.t["ink"], .8, .55, dash=5)
        s.dot(centre + k * np.array([x, 0, 0]), s.t["ink"], 2.6)
    y = -1.45
    s.line([centre + k * np.array([-1.91, y, 0]), centre + k * np.array([1.91, y, 0])], s.t["ink"], 1, .8)
    for x in (-1.91, 1.91): s.line([centre + k * np.array([x, y - .14, 0]), centre + k * np.array([x, y + .14, 0])], s.t["ink"], 1, .8)
    # from the same places of the part in the photo to the sketch
    spots = [(-1.91, 0), (0, 1.0), (1.91, 0), (0, -1.0)]
    lasers(s, [(at(.5 + x / 4.2, .5 - y / 4.2), centre + k * np.array([x, y, 0])) for x, y in spots])
    s.save(f"sketch-{theme}")

def impression_scene(theme):
    s = Scene(theme, Cam(-4, 22, 10.4, (.1, 0, 1.25)))
    s.grid()
    at = standing_print(s, print_of(carving_photo()), (-2.05, .35, 1.45), 2.4, 16, 8)
    centre, half = np.array([1.75, -.1, 1.3]), 1.2
    a = np.radians(-31)
    right, out, up = np.array([np.cos(a), np.sin(a), 0]), np.array([np.sin(a), -np.cos(a), 0]), np.array([0, 0, 1.])
    place = lambda x, z, d: centre + half * (np.asarray(x)[..., None] * right + np.asarray(z)[..., None] * up + np.asarray(d)[..., None] * out)
    g = np.linspace(-1, 1, 240)
    X, Z = np.meshgrid(g, g[::-1])
    V, F = grid_mesh(place(X, Z, carving(X, Z) * .9))
    thick = -.16
    sides = [(g, np.ones_like(g)), (np.ones_like(g), g[::-1]), (g[::-1], -np.ones_like(g)), (-np.ones_like(g), g)]
    walls = [grid_mesh(np.stack([place(x, z, carving(x, z) * .9), place(x, z, np.full_like(x, thick))])) for x, z in sides]
    allV, allF, n = [V], [F], len(V)
    for v, f in walls: allV.append(v); allF.append(f + n); n += len(v)
    grey = s.t["body"]
    s.shadow(np.concatenate(allV), np.concatenate(allF)[::7], soft=16)
    s.mesh(V, F, grey, shine=.12)
    for v, f in walls: s.mesh(v, f, grey, smooth=False, shine=.05)
    lasers(s, [(at(u, v), place(x, z, carving(np.array(x), np.array(z)) * .9)) for (u, v), (x, z) in
               zip([((N - PANEL) / 2 / N + i * PANEL / N, (N - PANEL) / 2 / N + j * PANEL / N) for i, j in ((.02, .02), (.98, .02), (.98, .98), (.02, .98))], [(-.98, .98), (.98, .98), (.98, -.98), (-.98, -.98)])])
    s.save(f"impression-{theme}")

def car():
    """A toy car, its nose towards -y: (body, wheels, glass and hubs)."""
    def rbox(X, Y, Z, c, half, r):
        q = [np.abs(V - o) - h + r for V, o, h in zip((X, Y, Z), c, half)]
        return np.sqrt(sum(np.maximum(a, 0) ** 2 for a in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
    def prism(X, Y, Z, profile, half, r):
        d = np.abs(X) - half + r
        for (y0, z0), (y1, z1) in zip(profile, profile[1:] + profile[:1]):
            n = np.array([z1 - z0, y0 - y1]); n = n / np.linalg.norm(n)
            d = np.maximum(d, (Y - y0) * n[0] + (Z - z0) * n[1] + r)
        return d - r
    cabin = [(-.52, .70), (.92, .70), (.66, 1.34), (-.14, 1.34)]  # (round the cabin against the clock)
    def body(X, Y, Z):
        d = smin(rbox(X, Y, Z, (0, 0, .58), (.66, 1.30, .27), .2), prism(X, Y, Z, cabin, .57, .13), .07)
        for y in (-.80, .80): d = np.maximum(d, .43 - np.hypot(Y - y, Z - .36))
        return -d
    V, F = implicit(body, (-.8, -1.42, .2), (.8, 1.42, 1.45), .022)
    def wheels(X, Y, Z):
        d = np.full_like(X, 9)
        for y in (-.80, .80):
            r = np.hypot(Y - y, Z - .36)
            tyre = np.hypot(np.maximum(r - .27, 0), np.maximum(np.abs(np.abs(X) - .64) - .06, 0)) - .09
            d = np.minimum(d, np.minimum(tyre, np.maximum(r - .2, np.abs(np.abs(X) - .63) - .11)))
        return -d
    W = implicit(wheels, (-.85, -1.25, -.05), (.85, 1.25, .8), .018)
    caps = implicit(lambda X, Y, Z: -np.minimum.reduce([np.maximum(np.hypot(Y - y, Z - .36) - .11, np.abs(np.abs(X) - .75) - .035) for y in (-.80, .80)]), (-.85, -1.0, .2), (.85, 1.0, .52), .012)
    lamps = implicit(lambda X, Y, Z: -np.minimum.reduce([ellipsoid(X, Y, Z, (x, -1.29, .62), (.11, .07, .09)) for x in (-.38, .38)]), (-.55, -1.42, .48), (.55, -1.18, .76), .012)
    def windows(X, Y, Z):
        side = np.maximum(prism(X, Y, Z, [(-.34, .84), (.20, .84), (.20, 1.22), (-.10, 1.22)], .60, .03), .5 - np.abs(X))
        back = np.maximum(prism(X, Y, Z, [(.30, .84), (.74, .84), (.60, 1.22), (.30, 1.22)], .60, .03), .5 - np.abs(X))
        screen = np.maximum(np.abs(X) - .45, np.maximum(np.abs((Y + .52) * .860 - (Z - .70) * .510 + .012) - .025, np.abs(Z - 1.04) - .19))
        return -np.minimum(np.minimum(side, back), screen)
    G = implicit(windows, (-.68, -.62, .76), (.68, .82, 1.32), .012)
    return (V, F), W, caps, lamps, G

def outline(parts, axes):
    """The silhouette of the parts looked at along one axis, as loops in the two others."""
    step, lo = .006, np.array([-1.5, -.2])
    m = np.zeros((int(2.3 / step), int(3.0 / step)), np.uint8)
    for V, F in parts:
        p = ((V[:, axes] - lo) / step).astype(np.int32)
        for tri in F: cv2.fillConvexPoly(m, p[tri], 255)
    m = np.pad(cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)), 2)
    c = measure.find_contours(ndimage.gaussian_filter(m.astype(float), 2), 128)
    return [(x[:, ::-1] - 2) * step + lo for x in c if len(x) > 100]

def views_scene(theme):
    s = Scene(theme, Cam(38, 26, 12, (-.1, .1, .8)))
    s.grid()
    body, wheels, caps, lamps, glass = car()
    a, b, c = 2.0, 2.3, 2.1  # the cube: half width, half depth, height
    corner = lambda i, j, k: np.array([a if i else -a, b if j else -b, c if k else 0])
    cube = s.t["cube"]
    # the two faces the outlines lie on: the back (front view) and the left (side view)
    for face in ([(0, 1, 0), (1, 1, 0), (1, 1, 1), (0, 1, 1)], [(0, 0, 0), (0, 1, 0), (0, 1, 1), (0, 0, 1)]):
        p, _ = s.cam(np.array([corner(*q) for q in face]))
        m = np.zeros(s.z.shape, np.uint8)
        cv2.fillConvexPoly(m, p.astype(np.int32), 255)
        s.blend(rgb(cube), m.astype(np.float32) / 255 * .09)
    for q in ((0, 1, 0), (0, 1, 1)): s.line([corner(*q), corner(1, q[1], q[2])], cube, 1.4)
    for k in (0, 1): s.line([corner(0, 0, k), corner(0, 1, k)], cube, 1.4)
    for i, j in ((0, 1), (1, 1), (0, 0)): s.line([corner(i, j, 0), corner(i, j, 1)], cube, 1.4)
    parts = [body, wheels]
    front = [np.c_[l[:, 0], np.full(len(l), b), l[:, 1]] for l in outline(parts, [0, 2])]
    side = [np.c_[np.full(len(l), -a), l[:, 0], l[:, 1]] for l in outline(parts, [1, 2])]
    for loop in front + side: s.line([*loop, loop[0]], s.t["sketch"], 2.4, glow=2.5)
    for y, z in ((-1.3, .58), (.3, 1.34), (1.3, .58)):
        s.line([(0, y, z), (-a, y, z)], s.t["teal"], 1, .75, dash=6); s.dot((-a, y, z), s.t["sketch"], 3)
    for x, z in ((0, 1.34), (.66, .58), (-.66, .58)):
        s.line([(x, .1, z), (x, b, z)], s.t["teal"], 1, .75, dash=6); s.dot((x, b, z), s.t["sketch"], 3)
    s.shadow(body[0], body[1][::5], soft=10)
    s.mesh(*body, s.t["body"], shine=.3)
    s.mesh(*wheels, "55575e", shine=.15)
    s.mesh(*caps, s.t["body"], shine=.5)
    s.mesh(*lamps, "eceef2", shine=.7)
    s.mesh(*glass, "6b6f79", shine=.7)
    # the near edges, over the model
    for k in (0, 1): s.line([corner(0, 0, k), corner(1, 0, k), corner(1, 1, k)], cube, 1.4, .9)
    s.line([corner(1, 0, 0), corner(1, 0, 1)], cube, 1.4, .9)
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1): s.dot(corner(i, j, k), cube, 3)
    s.save(f"views-{theme}")

def mug():
    # the wall's profile: up the outside, over the rim, down the inside
    prof = np.array([(0, .02), (.56, .02), (.62, .08), (.64, 1.3), (.625, 1.36), (.59, 1.38), (.555, 1.36), (.545, 1.3), (.53, .2), (.48, .14), (0, .14)])
    t = np.linspace(0, 2 * np.pi, 160)
    body = grid_mesh(np.stack([np.stack([r * np.cos(t), r * np.sin(t), np.full_like(t, z)], 1) for r, z in prof]))
    u = np.linspace(-.1, np.pi + .1, 60)
    path = np.stack([.62 + .38 * np.sin(np.clip(u, 0, np.pi)) ** .8, np.zeros_like(u), .7 - .42 * np.cos(u)], 1)
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    B = np.array([0, 1., 0]); N = np.cross(B, T)
    v = np.linspace(0, 2 * np.pi, 24)
    handle = grid_mesh(path[:, None] + .085 * np.cos(v)[None, :, None] * N[:, None] + .11 * np.sin(v)[None, :, None] * B)
    return body, handle

def box(centre, axes, half):
    V = np.array([centre + sum(s * h * ax for s, h, ax in zip((i, j, k), half, axes)) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)])
    quads = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return V, np.array([t for q in quads for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))])

def tube(centre, axis, r0, r1, length):
    axis = axis / np.linalg.norm(axis)
    a = np.cross(axis, [0, 0, 1.]); a /= np.linalg.norm(a); b = np.cross(axis, a)
    t = np.linspace(0, 2 * np.pi, 48)
    ring = lambda d, r: centre + d * axis + r * (np.cos(t)[:, None] * a + np.sin(t)[:, None] * b)
    return grid_mesh(np.stack([ring(0, 0), ring(0, r0), ring(length, r1), ring(length, r1 * .8), ring(length * .75, 0)]))

def camera(s, pos, look):
    f = look - pos; f /= np.linalg.norm(f)
    r = np.cross(f, [0, 0, 1.]); r /= np.linalg.norm(r); u = np.cross(r, f)
    dark = "3a3d45"
    s.mesh(*box(pos, (f, r, u), (.42, .24, .28)), dark, smooth=False, shine=.3)
    s.mesh(*tube(pos + .42 * f, f, .16, .29, .34), "24262b", smooth=False, shine=.5)
    for d in (-.22, .24): s.mesh(*tube(pos + d * f + .5 * u - .07 * r, r, .23, .23, .14), "1ab8b3", smooth=False)
    s.dot(pos + .15 * u + .26 * r - .26 * f, "e0524a", 4.5)

def arc(s, radius, z, a0, a1):
    t = np.radians(np.linspace(a0, a1, 90))
    pts = np.stack([radius * np.cos(t), radius * np.sin(t), np.full_like(t, z)], 1)
    s.line(pts, s.t["teal"], 4, glow=5)
    tip, back = pts[-1], pts[-8]
    d = tip - back; d /= np.linalg.norm(d)
    side = np.cross(d, [0, 0, 1.])
    head = np.array([tip + .3 * d, tip + .17 * side, tip - .17 * side])
    p, _ = s.cam(head)
    cv2.fillConvexPoly(s.img, p.astype(np.int32), [float(x) for x in rgb(s.t["teal"])], cv2.LINE_AA)

def video_scene(theme):
    s = Scene(theme, Cam(-12, 29, 11, (0, 0, .75)))
    s.grid()
    R = 2.35
    t = np.linspace(0, 2 * np.pi, 200)
    s.line(np.stack([R * np.cos(t), R * np.sin(t), np.full_like(t, .9)], 1), s.t["teal"], 1.2, .6, dash=7)
    body, handle = mug()
    s.shadow(body[0], body[1][::3], soft=12)
    s.mesh(*body, s.t["body"], shine=.4)
    s.mesh(*handle, s.t["body"], shine=.4)
    arc(s, R, .9, 15, 118)
    arc(s, R, .9, 160, 232)
    for deg, z in ((-50, .9),):
        a = np.radians(deg)
        pos = np.array([R * np.cos(a), R * np.sin(a), z + .4])
        look = np.array([0, 0, .75])
        for dx, dz in ((-.55, .7), (.55, .7), (-.55, -.65), (.55, -.65)):
            r = np.array([-np.sin(a), np.cos(a), 0])
            s.line([pos, look + dx * r + np.array([0, 0, dz])], s.t["teal"], .9, .5)
        camera(s, pos, look)
    s.save(f"video-{theme}")

if __name__ == "__main__":
    only = sys.argv[2:] or ["sketch", "impression", "views", "video"]
    for theme in THEMES:
        for name in only:
            globals()[f"{name}_scene"](theme)
            print(name, theme, flush=True)
    if len(only) == 4:
        titles = [("sketch", "Image to sketch"), ("impression", "Image to 3D impression"), ("views", "Views to 3D model"), ("video", "Video to 3D model")]
        for theme, t in THEMES.items():
            bg, card, ink = (("fafafa", "ffffff", "2b2b2d") if theme == "light" else ("101114", "1d1f24", "ececee"))
            sheet = np.full((1200, 1672, 3), rgb(bg), np.uint8)
            for i, (name, title) in enumerate(titles):
                x, y = 24 + (i % 2) * 824, 24 + (i // 2) * 588
                sheet[y:y + 564, x:x + 800] = rgb(card)
                sheet[y:y + 520, x:x + 800] = cv2.imread(f"{OUT}/{name}-{theme}.png")
                cv2.putText(sheet, title, (x + 18, y + 550), cv2.FONT_HERSHEY_DUPLEX, .9, [float(c) for c in rgb(ink)], 1, cv2.LINE_AA)
            cv2.imwrite(f"{OUT}/cards-{theme}.png", sheet)
