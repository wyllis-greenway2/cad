# Throwaway (dec_scan_compose): large shapes first (circles and squares about a centre), then the order inside each zone.
# python try.py photo outdir cx cy
import sys, numpy as np
from PIL import Image, ImageDraw

def blur(a, s):
    r = int(3 * s) + 1; k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * s * s)); k /= k.sum()
    for ax in (0, 1):
        a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode="edge"), k, "valid"), ax, a)
    return a

def sample(a, x, y):
    h, w = a.shape
    x = np.clip(x, 0, w - 1.001); y = np.clip(y, 0, h - 1.001)
    x0 = x.astype(int); y0 = y.astype(int); fx = x - x0; fy = y - y0
    return (a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy) + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy

def peaks(v, least, apart):
    out = []
    for i in np.argsort(-v):
        if v[i] < least: break
        if all(abs(i - j) >= apart for j in out): out.append(int(i))
    return sorted(out)

def norm(a):
    a = a - a.mean(-1, keepdims=True)
    return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)

src, out, cx, cy = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
grey = np.asarray(Image.open(src).convert("L"), float)
h, w = grey.shape
soft = blur(grey, 1.0)
gy, gx = np.gradient(soft)
mag = np.hypot(gx, gy)
# edges by local contrast, as compose.ts has them
ev = np.minimum(1, mag / (2.5 * (blur(mag, w / 40) + mag.mean())))
reach = min(cx, cy, w - 1 - cx, h - 1 - cy)
coarse = blur(ev, 3)

# 1. large first: how much of a whole circle, and of a whole square, is edge at each size
th = np.linspace(0, 2 * np.pi, 720, endpoint=False)
radii = np.arange(20, int(reach))
def cover(px, py, nx, ny):
    g = sample(gx, px, py) * nx + sample(gy, px, py) * ny
    return max(np.mean(g > 6), np.mean(g < -6))  # one and the same way round: a rim, not texture
circ = np.array([cover(cx + r * np.cos(th), cy + r * np.sin(th), np.cos(th), np.sin(th)) for r in radii])
t = np.linspace(-1, 1, 180)
def square(d):
    px = np.concatenate([cx + d * t, cx + d * t, np.full(180, cx - d), np.full(180, cx + d)])
    py = np.concatenate([np.full(180, cy - d), np.full(180, cy + d), cy + d * t, cy + d * t])
    nx = np.repeat([0, 0, -1, 1], 180); ny = np.repeat([-1, 1, 0, 0], 180)
    return cover(px, py, nx, ny)
sq = np.array([square(d) for d in radii])
rings = [int(radii[i]) for i in peaks(circ, 0.45, 14)]
boxes = [int(radii[i]) for i in peaks(sq, 0.35, 14)]
print("circles", [(r, round(float(circ[r - 20]), 2)) for r in rings])
print("squares", [(d, round(float(sq[d - 20]), 2)) for d in boxes])

# 2. inside each ring zone: how many times it goes round, and whether it mirrors
def ring_order(r0, r1):
    rr = np.arange(r0 + 4, r1 - 3, 2.0)
    n = 720
    P = sample(coarse, cx + rr[:, None] * np.cos(th), cy + rr[:, None] * np.sin(th))
    Z = P - P.mean(1, keepdims=True); den = (Z * Z).sum() + 1e-9
    at = lambda s: float((Z * np.roll(Z, s, 1)).sum() / den)
    chance = float(np.median([at(s) for s in range(23, 697, 7)]))
    turns = {k: at(round(n / k)) for k in (2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32)}
    flips = [float((Z * np.roll(Z[:, ::-1], s, 1)).sum() / den) for s in range(n)]
    m = int(np.argmax(flips))
    return turns, chance, flips[m], ((m - 1) / 2 * 360 / n) % 180
edges = [20] + rings
for a, b in zip(edges, edges[1:]):
    if b - a < 24: continue
    turns, chance, flip, axis = ring_order(a, b)
    best = sorted(turns.items(), key=lambda kv: -kv[1])[:3]
    print(f"ring {a}-{b}: chance {chance:.2f}; turns " + ", ".join(f"{k}x {v:.2f}" for k, v in best) + f"; mirror {flip:.2f} about {axis:.0f} deg")

# 3. inside each square band: the period along each side, and every place the motif sits
pic = Image.fromarray(grey.astype(np.uint8)).convert("RGB")
draw = ImageDraw.Draw(pic)
tiles = []
bands = [(a, b) for a, b in zip(boxes, boxes[1:]) if 16 <= b - a <= 80]
for a, b in bands:
    for side, turn in (("top", 0), ("right", 1), ("bottom", 2), ("left", 3)):
        u = np.arange(-a, a, 1.0); v = np.arange(a, b, 1.0)[:, None]
        U = np.broadcast_to(u, (len(v), len(u))); V = np.broadcast_to(v, U.shape)
        x, y = [(cx + U, cy - V), (cx + V, cy + U), (cx - U, cy + V), (cx - V, cy - U)][turn]
        S = sample(ev, x, y); G = sample(grey, x, y)
        Z = blur(S - S.mean(1, keepdims=True), 1.0)
        S = Z
        lags = np.arange(12, min(160, len(u) // 3))
        ac = np.array([(Z[:, l:] * Z[:, :-l]).sum() / (np.sqrt((Z[:, l:] ** 2).sum() * (Z[:, :-l] ** 2).sum()) + 1e-9) for l in lags])
        lo = [i for i in range(1, len(ac) - 1) if ac[i] >= ac[i - 1] and ac[i] >= ac[i + 1] and ac[i] > 0.15]
        if not lo: print(f"band {a}-{b} {side}: no order"); continue
        T = int(lags[next(i for i in lo if ac[i] >= 0.7 * max(ac[j] for j in lo))])
        # the motif: one period, placed where the copies agree most, each copy nudged to lie on their middle
        start = max(range(T), key=lambda s: np.mean([np.dot(norm(S[:, p:p + T].ravel()), norm(S[:, s:s + T].ravel())) for p in range(s, len(u) - T, T)]))
        places = list(range(start, len(u) - T + 1, T))
        ref = norm(S[:, start:start + T].ravel())
        for _ in range(2):
            moved = []
            for p in places:
                q = max(range(max(0, p - T // 6), min(len(u) - T, p + T // 6) + 1), key=lambda q: np.dot(norm(S[:, q:q + T].ravel()), ref))
                moved.append(q)
            med = np.median([G[:, q:q + T] for q in moved], 0)
            ref = norm(np.median([S[:, q:q + T] for q in moved], 0).ravel())
        med = np.median([G[:, q:q + T] for q in moved], 0)
        shared = np.median([S[:, q:q + T] for q in moved], 0)
        kept = float(shared.std() / np.mean([S[:, q:q + T].std() for q in moved]))
        alike = [float(np.dot(norm(S[:, q:q + T].ravel()), ref)) for q in moved]
        good = sum(s > 0.35 for s in alike)
        print(f"band {a}-{b} {side}: period {T}px, {good}/{len(moved)} places match the shared shape (mean {np.mean(alike):.2f}), detail kept {kept:.2f}")
        if kept < 0.62: continue
        # cut where the shared shape is most nearly its own mirror image, so a cell is one whole motif
        row = np.median([G[:, q:q + T] for q in moved], 0)
        cut = max(range(T), key=lambda c: float(np.dot(norm((np.roll(row, -c, 1) - row.mean()).ravel()), norm((np.roll(row, -c, 1)[:, ::-1] - row.mean()).ravel()))))
        moved = [q + cut for q in moved if q + cut + T <= len(u)]
        med = np.median([G[:, q:q + T] for q in moved], 0)
        tiles.append((f"{a}-{b} {side}", G[:, moved[len(moved) // 2]:moved[len(moved) // 2] + T], med))
        for q, s in zip(moved, alike):
            if s > 0.35:
                pts = []
                for uu, vv in ((q, 0), (q + T, 0), (q + T, b - a), (q, b - a)):
                    U1, V1 = -a + uu, a + vv
                    pts.append([(cx + U1, cy - V1), (cx + V1, cy + U1), (cx - U1, cy + V1), (cx - V1, cy - U1)][turn])
                draw.polygon(pts, outline=(0, 220, 255))
for r in rings: draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 40, 40), width=3)
for d in boxes: draw.rectangle([cx - d, cy - d, cx + d, cy + d], outline=(60, 220, 60), width=2)
pic.crop((int(cx - reach), int(cy - reach), int(cx + reach), int(cy + reach))).save(out + "/zones.png")
if tiles:
    S = 4; wide = max(t[1].shape[1] for t in tiles) * S
    sheet = Image.new("L", (wide * 2 + 20, sum(t[1].shape[0] * S + 10 for t in tiles)), 255); y = 0
    for name, one, med in tiles:
        for i, im in enumerate((one, med)):
            sheet.paste(Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).resize((im.shape[1] * S, im.shape[0] * S), Image.BICUBIC), (i * (wide + 20), y))
        y += one.shape[0] * S + 10
    sheet.save(out + "/motifs.png")
