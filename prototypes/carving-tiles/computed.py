# Tiles computed from their geometry (throwaway): flutes, dentil, guilloche, egg and dart, star and rosette. One repeat each, exact ends.
# python computed.py outdir
import sys, numpy as np
from lib import save_height, seam, shade

H = 256
def grid(w, h=H): return np.meshgrid(np.arange(w) + 0.5, np.arange(h) + 0.5)
def dome(d, r): return np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1))  # a round bead of half-width r, d from its middle

def flutes(w=96):
    x, y = grid(w); r = w * 0.36
    # a channel with rounded ends, cut into a flat band
    d = np.hypot(x - w / 2, y - np.clip(y, 40 + r * 0, H - 40))
    return 0.8 - 0.65 * dome(d, r)

def dentil(w=110):
    x, y = grid(w)
    h = np.full(x.shape, 0.15)
    h[(y > 60) & (y < 196) & (x > w * 0.17) & (x < w * 0.83)] = 0.85
    h[y <= 44] = 0.95; h[y >= 212] = 0.55
    return h

def guilloche(w=192):
    x, y = grid(w); h = np.full(x.shape, 0.12); R, half = w * 0.36, w * 0.085
    # two strands crossing as sine waves, each over at one crossing and under at the next, round a boss
    for k, sign in ((0, 1), (1, -1)):
        t = 2 * np.pi * x / w; mid = H / 2 + sign * R * np.sin(t)
        slope = sign * R * np.cos(t) * 2 * np.pi / w
        d = np.abs(y - mid) / np.sqrt(1 + slope ** 2)
        over = 0.5 + 0.5 * np.cos(t + (0 if k == 0 else np.pi))  # high at its own crossing
        body = dome(d, half) * (0.35 + 0.45 * over) + 0.12
        h = np.where(d < half, np.maximum(h, body - 0.05 * dome(d, half * 0.25)), h)
    for cx in (w / 4, 3 * w / 4):
        h = np.maximum(h, 0.12 + 0.6 * dome(np.hypot(x - cx, y - H / 2), w * 0.1))
    return h

def egg_and_dart(w=180):
    x, y = grid(w); h = np.full(x.shape, 0.2); cx = w / 2
    e = np.hypot((x - cx) / (w * 0.25), (y - 122) / 92)
    h = np.where(e < 1, 0.2 + 0.7 * np.sqrt(np.clip(1 - e ** 2, 0, 1)), h)
    # the shell round the egg: a groove and a raised rim
    h = np.where((e > 1.08) & (e < 1.38) & (y > 70), 0.2 + 0.55 * dome(e - 1.23, 0.15), h)
    for ex in (0, w):  # the dart, half at each end, so it is whole where two tiles meet
        u = np.abs(x - ex); taper = np.clip((225 - y) / 180, 0, 1) * 13 + 1
        h = np.where((u < taper) & (y > 40) & (y < 222), np.maximum(h, 0.2 + 0.55 * (1 - u / taper)), h)
    h[y <= 30] = 0.9; h[y >= 232] = 0.5
    return h

def star_rosette(S=512):
    """Eight-point stars (two squares) with a moulded rim and a rosette, tip to tip, a small rosette in each cross between."""
    x, y = grid(S, S); u, v = np.abs(x - S / 2), np.abs(y - S / 2)
    a = S / 2 / np.sqrt(2)  # so that the points meet the next star's
    d = np.minimum(np.maximum(u, v) - a, (u + v - np.sqrt(2) * a) / np.sqrt(2))  # to the star's outline, inside < 0
    h = np.where(d < 0, 0.28, 0.08)
    for at, half, high in ((0.0, S * 0.026, 0.72), (-S * 0.062, S * 0.013, 0.5)):  # the outer rim and an inner bead
        off = np.abs(d - at)
        h = np.where(off < half, np.maximum(h, 0.2 + (high - 0.2) * dome(off, half) ** 0.6), h)
    for cx, cy, R, n in [(S / 2, S / 2, S * 0.24, 8)] + [(i * S, j * S, S * 0.13, 4) for i in (0, 1) for j in (0, 1)]:
        dx, dy = x - cx, y - cy; r = np.hypot(dx, dy); th = np.arctan2(dy, dx)
        for turn, size, base, rise in ((0, 1.0, 0.3, 0.34), (np.pi / n, 0.64, 0.46, 0.38)):  # two rings of petals
            w = np.pi / n; local = (th - turn + w) % (2 * w) - w
            edge = R * size * (0.6 + 0.4 * np.clip(np.cos(local / w * np.pi / 2), 0, 1) ** 0.6)
            petal = base + rise * np.sqrt(np.clip(1 - (local / w) ** 2, 0, 1)) * (0.4 + 0.6 * np.sin(np.pi * np.clip(r / edge, 0, 1)))
            petal -= 0.07 * dome(np.abs(local) * r, R * 0.04)  # the rib
            h = np.where(r < edge, np.maximum(h, petal), h)
        h = np.where(r < R * 0.22, np.maximum(h, 0.62 + 0.36 * dome(r, R * 0.22)), h)
    return h

if __name__ == "__main__":
    for f in (flutes, dentil, guilloche, egg_and_dart, star_rosette):
        h = f(); save_height(h, f"{sys.argv[1]}/{f.__name__}.png")
        shade(np.tile(h, (1, 4)), 26).save(f"{sys.argv[1]}/{f.__name__}_x4.png")
        print(f.__name__, h.shape[::-1], "join", round(seam(h), 2))
