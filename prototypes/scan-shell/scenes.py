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


# ---- the old instant print ----
def aged(img):
    """A picture as an old print would have it: warm, faded blacks, grain, dim corners."""
    h, w = img.shape[:2]
    g = cv2.GaussianBlur(cv2.cvtColor(np.clip(img, 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 1.2) / 255
    tone = (rgb("2e2118") + g[..., None] * (rgb("f0ddb8") - rgb("2e2118")))
    tone = .8 * tone + .2 * np.clip(img, 0, 255)
    yy, xx = np.mgrid[-1:1:h * 1j, -1:1:w * 1j]
    tone *= (1 - .28 * np.clip(xx ** 2 + yy ** 2 - .35, 0, 1))[..., None]
    tone += cv2.GaussianBlur(rng.normal(0, 1, (h, w)).astype(np.float32), (0, 0), .9)[..., None] * 16
    return np.clip(tone, 0, 255)

def print_of(photo):
    """The photo mounted on its paper: a wide foot, as instant prints have."""
    h, w = 720, 660
    card = np.full((h, w, 3), rgb("f2ead8"), np.float32)
    card += cv2.GaussianBlur(rng.normal(0, 1, (h, w)).astype(np.float32), (0, 0), 1.5)[..., None] * 7
    card[36:36 + 570, 45:45 + 570] = cv2.resize(photo, (570, 570))
    return card

def gasket_photo():
    n = 570
    g = np.linspace(-2.1, 2.1, n)
    X, Y = np.meshgrid(g, -g)
    paper = np.full((n, n, 3), rgb("d8cbb0"), np.float32) + cv2.GaussianBlur(rng.normal(0, 1, (n, n)).astype(np.float32), (0, 0), 2)[..., None] * 22
    inside = np.clip(.5 - gasket(X, Y) / (4.2 / n), 0, 1)
    shade = np.clip(.5 - gasket(X - .07, Y + .09) / .09, 0, 1)
    paper *= (1 - .35 * shade * (1 - inside))[..., None]
    part = np.full((n, n, 3), rgb("4a4643"), np.float32) + cv2.GaussianBlur(rng.normal(0, 1, (n, n)).astype(np.float32), (0, 0), 1)[..., None] * 24
    edge = np.clip(.5 - gasket(X + .03, Y - .04) / (4.2 / n), 0, 1)
    part += (inside * (1 - edge))[..., None] * 60
    return aged(paper * (1 - inside[..., None]) + part * inside[..., None])

def carving_photo():
    n = 570
    g = np.linspace(-1, 1, n)
    X, Y = np.meshgrid(g, -g)
    h = carving(X, Y) * 1.0
    dx, dy = np.gradient(h, g[1] - g[0], axis=1), -np.gradient(h, g[1] - g[0], axis=0)
    N = np.stack([-dx, -dy, np.ones_like(h)], -1); N /= np.linalg.norm(N, axis=-1)[..., None]
    L = np.array([-.6, .65, .45]); L /= np.linalg.norm(L)
    lit = .25 + .95 * np.clip(N @ L, 0, 1) - .9 * np.clip(ndimage.gaussian_filter(h, 9) - h, 0, .2)
    grain = ndimage.gaussian_filter(rng.normal(0, 1, (n, n)), (14, 1)) * 2.2
    return aged(rgb("a9754a") * (lit + .10 * grain)[..., None])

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
    s.line([*V, V[0]], "b9ae98", .8)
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
               zip([(.02, .02), (.98, .02), (.98, .98), (.02, .98)], [(-.98, .98), (.98, .98), (.98, -.98), (-.98, -.98)])])
    s.save(f"impression-{theme}")

def sphinx():
    """A lying sphinx on its plinth, its face towards -y."""
    def rbox(X, Y, Z, c, half, r):
        q = [np.abs(V - o) - h + r for V, o, h in zip((X, Y, Z), c, half)]
        return np.sqrt(sum(np.maximum(a, 0) ** 2 for a in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
    def capsule(X, Y, Z, a, b, r):
        a, b = np.array(a, float), np.array(b, float); d = b - a
        t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1] + (Z - a[2]) * d[2]) / d.dot(d), 0, 1)
        return np.sqrt((X - a[0] - t * d[0]) ** 2 + (Y - a[1] - t * d[1]) ** 2 + (Z - a[2] - t * d[2]) ** 2) - r
    def f(X, Y, Z):
        A = np.abs(X)  # (both sides alike)
        d = smin(ellipsoid(X, Y, Z, (0, .22, .72), (.44, 1.0, .42)), ellipsoid(X, Y, Z, (0, -.40, .90), (.43, .40, .58)), .28)
        d = smin(d, ellipsoid(A, Y, Z, (.37, .84, .68), (.25, .46, .44)), .09)                        # haunches
        d = smin(d, capsule(A, Y, Z, (.50, .82, .37), (.52, .26, .37), .105), .05)                    # hind paws
        d = smin(d, ellipsoid(A, Y, Z, (.37, -.46, .66), (.17, .25, .40)), .10)                       # shoulders
        d = smin(d, capsule(A, Y, Z, (.36, -.50, .41), (.36, -1.22, .39), .12), .09)                  # forelegs
        paw = ellipsoid(A, Y, Z, (.36, -1.28, .38), (.17, .24, .125))
        for x in (.30, .36, .42): paw = np.maximum(paw, -capsule(A, Y, Z, (x, -1.56, .45), (x, -1.36, .50), .014))
        d = smin(d, paw, .04)
        d = smin(d, capsule(X, Y, Z, (.30, 1.22, .36), (.60, 1.02, .34), .075), .04)                  # the tail round the haunch
        d = smin(d, capsule(X, Y, Z, (.60, 1.02, .34), (.66, .55, .34), .065), .03)
        d = smin(d, capsule(X, Y, Z, (0, -.50, 1.20), (0, -.56, 1.55), .17), .12)                     # neck
        # the headcloth: a dome, wings that flare to the shoulders, and two flaps on the chest, ribbed
        drop = np.clip((1.95 - Z) / .6, 0, 1)
        wing = .24 + .34 * drop
        cloth = np.maximum.reduce([(A - wing) * .87, Z - 1.93, 1.36 - Z, np.abs(Y + .56 - .22 * drop) - (.19 - .07 * drop)]) - .045
        cloth = smin(cloth, ellipsoid(X, Y, Z, (0, -.55, 1.87), (.34, .34, .28)), .14)
        lap = rbox(A, Y - .16 * (Z - 1.2), Z, (.26, -.76, 1.20), (.115, .055, .30), .04)
        cloth = smin(cloth, lap, .05)
        cloth = np.maximum(cloth, -ellipsoid(X, Y, Z, (0, -.86, 1.66), (.255, .24, .33)))             # open for the face
        cloth = cloth + .0045 * np.sin(Z * 62) * np.clip((1.95 - Z) * 5, 0, 1)
        d = smin(d, cloth, .025)
        face = ellipsoid(X, Y, Z, (0, -.68, 1.67), (.225, .235, .31))
        face = np.maximum(face, -ellipsoid(A, Y, Z, (.092, -.915, 1.745), (.068, .05, .034)))
        face = smin(face, ellipsoid(A, Y, Z, (.092, -.868, 1.742), (.045, .03, .022)), .008)          # eyes
        face = smin(face, capsule(X, Y, Z, (0, -.905, 1.76), (0, -.945, 1.635), .028), .035)          # nose
        face = smin(face, ellipsoid(X, Y, Z, (0, -.895, 1.555), (.07, .032, .022)), .015)             # lips
        face = np.maximum(face, -capsule(X, Y, Z, (-.065, -.928, 1.553), (.065, -.928, 1.553), .007))
        d = smin(d, face, .015)
        d = smin(d, ellipsoid(A, Y, Z, (.245, -.64, 1.69), (.035, .06, .09)), .015)                   # ears
        d = smin(d, np.maximum.reduce([A - .30, np.abs(Z - 1.91) - .028, ellipsoid(X, Y, Z, (0, -.60, 1.90), (.31, .31, .25))]), .008)  # band
        d = smin(d, capsule(X, Y, Z, (0, -.88, 1.93), (0, -.92, 2.10), .033), .02)                    # the cobra
        d = smin(d, capsule(X, Y, Z, (0, -.86, 1.40), (0, -.90, 1.17), .05), .02)                     # beard
        plinth = np.minimum(rbox(X, Y, Z, (0, -.04, .14), (.72, 1.62, .14), .025), rbox(X, Y, Z, (0, -.04, .265), (.66, 1.56, .03), .01))
        return -np.minimum(np.maximum(d, .27 - Z), plinth)
    return implicit(f, (-.85, -1.78, -.04), (.85, 1.72, 2.2), .014)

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
    s = Scene(theme, Cam(35, 17, 12.2, (-.1, .05, 1.08)))
    s.grid()
    body = sphinx()
    a, b, c = 1.9, 2.3, 2.5  # the cube: half width, half depth, height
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
    parts = [body]
    front = [np.c_[l[:, 0], np.full(len(l), b), l[:, 1]] for l in outline(parts, [0, 2])]
    side = [np.c_[np.full(len(l), -a), l[:, 0], l[:, 1]] for l in outline(parts, [1, 2])]
    for loop in front + side: s.line([*loop, loop[0]], s.t["sketch"], 2.4, glow=2.5)
    for y, z in ((-1.5, .38), (-.55, 2.13), (1.24, .68)):
        s.line([(0, y, z), (-a, y, z)], s.t["teal"], 1, .75, dash=6); s.dot((-a, y, z), s.t["sketch"], 3)
    for x, z in ((0, 2.13), (.70, .14), (-.70, .14)):
        s.line([(x, .1, z), (x, b, z)], s.t["teal"], 1, .75, dash=6); s.dot((x, b, z), s.t["sketch"], 3)
    s.shadow(body[0], body[1][::5], soft=10)
    s.mesh(*body, s.t["body"], shine=.18)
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
