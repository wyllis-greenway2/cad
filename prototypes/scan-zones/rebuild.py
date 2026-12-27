# Throwaway: the depth reading taken as measurements, and the panel rebuilt from them as straight frames, true circles,
# one flower evenly spaced, and a mirror only where the two sides agree. python rebuild.py photo depth.npy outdir
# (the zones of the deity panel as `try.py` found them are written in below).
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFont
exec(open(__file__.replace("rebuild.py", "try.py")).read().split("src, out, cx, cy =")[0])

src, npy, out = sys.argv[1:4]
grey = np.asarray(Image.open(src).convert("L"), float)
H = np.load(npy)
CX, CY, OUT, BAND, IN = 429.0, 645.0, 363, 317, 262
RINGS = [(88, 112), (236, 266)]
h, w = H.shape
yy, xx = np.mgrid[0:h, 0:w].astype(float)
panel = np.maximum(abs(xx - CX), abs(yy - CY)) <= OUT
# the reading's lean taken off, and 0..1 over the panel
A = np.stack([xx[panel], yy[panel], np.ones(panel.sum())], 1)
lean = np.linalg.lstsq(A, H[panel], rcond=None)[0]
H = H - (lean[0] * xx + lean[1] * yy + lean[2])
lo, hi = np.percentile(H[panel], (1, 99.5)); H = np.clip((H - lo) / (hi - lo), 0, 1)
H[~panel] = 0
fine = grey - blur(grey, 3)  # the photo's small marks
new = H.copy()
said = []

# side-local coordinates: u along the side, v outwards, for the four sides
def place(side, U, V):
    return [(CX + U, CY - V), (CX + V, CY + U), (CX - U, CY + V), (CX - V, CY - U)][side]
ox, oy = xx - CX, yy - CY
sides = np.where(abs(oy) >= abs(ox), np.where(oy < 0, 0, 2), np.where(ox > 0, 1, 3))
U = np.choose(sides, [ox, oy, -ox, -oy]); V = np.choose(sides, [-oy, ox, oy, -ox])

# 1. straight frames: one cross-section for all four sides; what is carved on it is kept, its own wander along the side is not
def bar(v0, v1):
    u = np.arange(-v0, v0, 1.0); v = np.arange(v0, v1 + 1, 1.0)
    UU, VV = np.meshgrid(u, v)
    S = np.stack([sample(H, *place(s, UU, VV)) for s in range(4)])
    profile = np.median(S, (0, 2))
    zone = (V >= v0) & (V <= v1) & panel
    wander = np.zeros_like(H)
    for s in range(4):
        base = blur(S[s], 20) - profile[:, None]  # the broad unevenness
        at = zone & (sides == s)
        wander[at] = sample(base, U[at] - u[0], V[at] - v0)
    new[zone] = H[zone] - wander[zone]
    said.append(f"frame {v0}-{v1}: one cross-section, unevenness removed (rms {np.sqrt((wander[zone]**2).mean()):.3f})")
bar(BAND, OUT)

# 2. true circles: each rim gets its own centre, then one cross-section all the way round
th = np.linspace(0, 2 * np.pi, 720, endpoint=False)
gy, gx = np.gradient(blur(H, 1.0))
for r0, r1 in RINGS:
    best = (-1,)
    for dx in range(-14, 15, 2):
        for dy in range(-14, 15, 2):
            for r in (r0, r1):
                for rr in range(r - 6, r + 7, 2):
                    g = sample(gx, CX + dx + rr * np.cos(th), CY + dy + rr * np.sin(th)) * np.cos(th) + sample(gy, CX + dx + rr * np.cos(th), CY + dy + rr * np.sin(th)) * np.sin(th)
                    v = abs(np.mean(np.tanh(g * 40)))
                    if v > best[0]: best = (v, dx, dy)
    _, dx, dy = best
    rr = np.arange(r0 - 6, r1 + 7, 1.0)
    profile = np.median(sample(H, CX + dx + rr[:, None] * np.cos(th), CY + dy + rr[:, None] * np.sin(th)), 1)
    R = np.hypot(xx - CX - dx, yy - CY - dy)
    ideal = np.interp(R, rr, profile)
    # the rim itself is where its section stands high; ease into what is round it
    high = rr[profile > profile.min() + 0.55 * np.ptp(profile)]
    a, b = high.min() - 2, high.max() + 2
    f = np.clip(np.minimum(R - a, b - R) / 3 + 1, 0, 1)
    new = f * ideal + (1 - f) * new
    said.append(f"rim {r0}-{r1}: true circle, centre off the panel's by ({dx}, {dy}) px, radius {a:.0f} to {b:.0f}")

# 3. one flower: how many along a side is a whole number, the spacing is the side divided by it
width = BAND - IN
n = round(2 * IN / 57.5); T = 2 * IN / n
cu = (np.arange(64) + 0.5) / 64; cv = (np.arange(64) + 0.5) / 64
CU, CV = np.meshgrid(cu, cv)
cells, marks = [], []
# measured where it is, side by side: the band's own inner edge, and the grooves' own spacing and start
for s in range(4):
    best = (1e9,)
    for dv in range(-10, 11):
        v = np.arange(IN + dv + 6, IN + dv + width - 6, 1.0)
        for Tm in np.arange(T - 2, T + 2.1, 0.25):
            for start in np.arange(-IN - 14, -IN + 15, 1.0):
                cuts = start + Tm * np.arange(n + 1)
                UU, VV = np.meshgrid(cuts, v)
                low = sample(H, *place(s, UU, VV)).mean()
                UU, VV = np.meshgrid(cuts[:-1] + Tm / 2, v)
                score = low - sample(H, *place(s, UU, VV)).mean()  # low on the cuts, high between them
                if score < best[0]: best = (score, dv, Tm, start)
    _, dv, Tm, start = best
    print(f"side {s}: band moved {dv} px, grooves every {Tm:.2f} px from {start:.0f}")
    for k in range(n):
        x, y = place(s, start + (k + CU) * Tm, IN + dv + CV * width)
        cells.append(sample(H, x, y)); marks.append(sample(blur(fine, 0.8), x, y))
four = lambda a: (a + a[:, ::-1] + a[::-1] + a[::-1, ::-1]) / 4  # the flower mirrors both ways
one = four(np.median(cells, 0)); detail = four(np.median(marks, 0))
alike = [float(np.dot(norm((c - c.mean()).ravel()), norm((one - one.mean()).ravel()))) for c in cells]
flower = np.clip(one + 0.0015 * detail, 0, 1)
said.append(f"border: {n} flowers a side plus corners, spacing {T:.1f} px, one shape from {len(cells)} copies (likeness {np.mean(alike):.2f})")
# every cell and the four corners
zone = (V >= IN) & (V <= BAND) & panel
corner = zone & (abs(U) > IN)
mid = zone & ~corner
new[mid] = sample(flower, ((U[mid] + IN) / T % 1) * 64 - 0.5, (V[mid] - IN) / width * 64 - 0.5)
new[corner] = sample(flower, np.clip((abs(U[corner]) - IN) / width, 0, 1) * 64 - 0.5, (V[corner] - IN) / width * 64 - 0.5)

# 4. the carved field: mirrored left to right only where both sides say nearly the same
field = (np.maximum(abs(ox), abs(oy)) < IN)
other = sample(H, 2 * CX - xx + 8, yy)
for r0, r1 in RINGS: field &= ~((np.hypot(ox, oy) > r0 - 6) & (np.hypot(ox, oy) < r1 + 6))
agree = np.clip((0.22 - blur(abs(H - other), 6)) / 0.1, 0, 1)
new[field] = (H + agree * (other - H) / 2)[field]
said.append(f"carved field: mirror used fully on {100 * np.mean(agree[field] > 0.9):.0f}% of it, not at all on {100 * np.mean(agree[field] < 0.1):.0f}%")
print("\n".join(said))

def shade(a):
    z = blur(a, 0.6) * 38
    gy, gx = np.gradient(z)
    nz = 1 / np.sqrt(1 + gx ** 2 + gy ** 2); L = np.array([-0.5, -0.6, 0.62]); L = L / np.linalg.norm(L)
    s = np.clip((-gx * L[0] - gy * L[1] + L[2]) * nz, 0, 1)
    img = np.where(panel, 40 + 200 * s * (0.65 + 0.35 * a), 255)
    return Image.fromarray(img.astype(np.uint8)).crop((int(CX - OUT - 8), int(CY - OUT - 8), int(CX + OUT + 8), int(CY + OUT + 8)))
a, b = shade(H), shade(new)
sheet = Image.new("L", (a.width * 2 + 20, a.height + 40), 255); d = ImageDraw.Draw(sheet)
f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 24)
d.text((10, 6), "Depth reading as it is", font=f, fill=0); d.text((a.width + 30, 6), "Rebuilt with what the patterns say", font=f, fill=0)
sheet.paste(a, (0, 40)); sheet.paste(b, (a.width + 20, 40)); sheet.save(out + "/rebuilt.png")
box = (20, 20, 300, 300)
z = Image.new("L", (1140, 560), 255); z.paste(a.crop(box).resize((560, 560), Image.BICUBIC), (0, 0)); z.paste(b.crop(box).resize((560, 560), Image.BICUBIC), (580, 0)); z.save(out + "/rebuilt-corner.png")
