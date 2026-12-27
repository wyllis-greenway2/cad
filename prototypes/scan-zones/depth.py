# Throwaway: depth of the panel by Scan to Impression's model, and whether it helps the borders (`try.py`'s bands).
# python depth.py photo model.onnx outdir cx cy half
import sys, numpy as np, onnxruntime as ort, time
from PIL import Image
exec(open(__file__.replace("depth.py", "try.py")).read().split("src, out, cx, cy =")[0])

src, model, out = sys.argv[1:4]; cx, cy, half = map(int, sys.argv[4:7])
im = Image.open(src).convert("RGB")
grey = np.asarray(im.convert("L"), float)
sess = ort.InferenceSession(model, providers=["CPUExecutionProvider"])
MEAN, STD = np.array([.485, .456, .406], np.float32), np.array([.229, .224, .225], np.float32)
ONE = len(sys.argv) > 7  # a single reading at the app's own size
def depth(x0, y0, x1, y1, long=770 if len(sys.argv) > 7 else 1036):
    crop = im.crop((x0, y0, x1, y1))
    k = long / max(crop.size); w, h = (14 * max(2, round(s * k / 14)) for s in crop.size)
    a = (np.asarray(crop.resize((w, h), Image.BILINEAR), np.float32) / 255 - MEAN) / STD
    d = sess.run(None, {sess.get_inputs()[0].name: a.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    return np.asarray(Image.fromarray(d).resize(crop.size, Image.BICUBIC), float)

t0 = time.time()
# read in four overlapping quarters so the small carving has points enough, each set to the whole's scale
a, b, c, d_ = cx - half, cy - half, cx + half, cy + half
whole = depth(a, b, c, d_)
acc = np.zeros_like(whole); wt = np.zeros_like(whole); n = 2 * half; q = int(n * 0.6)
for oy in (() if ONE else (0, n - q)):
    for ox in (0, n - q):
        p = depth(a + ox, b + oy, a + ox + q, b + oy + q)
        ref = whole[oy:oy + q, ox:ox + q]
        s, o = np.polyfit(p.ravel(), ref.ravel(), 1); p = s * p + o
        f = np.clip(np.minimum(np.arange(q) + 1, q - np.arange(q)) / (q * 0.2), 0.02, 1); f = np.outer(f, f)
        acc[oy:oy + q, ox:ox + q] += p * f; wt[oy:oy + q, ox:ox + q] += f
dp = np.where(wt > 0, acc / np.maximum(wt, 1e-9), whole)
print(f"depth read in {time.time() - t0:.1f}s")
full = np.full(grey.shape, float(dp.min())); full[b:d_, a:c] = dp
Image.fromarray((255 * (dp - dp.min()) / np.ptp(dp)).astype(np.uint8)).save(out + "/depth.png")

np.save(out + "/depth.npy", full)
soft = blur(grey, 1.0); gy, gx = np.gradient(soft); mag = np.hypot(gx, gy)
ev = np.minimum(1, mag / (2.5 * (blur(mag, grey.shape[1] / 40) + mag.mean())))
# the depth's own local relief: broad slopes taken off
rel = full - blur(full, 14)

def strip(img, side, r0, r1):
    u = np.arange(-r0, r0, 1.0); v = np.arange(r0, r1, 1.0)[:, None]
    U = np.broadcast_to(u, (len(v), len(u))); V = np.broadcast_to(v, U.shape)
    x, y = [(cx + U, cy - V), (cx + V, cy + U), (cx - U, cy + V), (cx - V, cy - U)][side]
    return sample(img, x, y)

def flat(S): return blur(S - S.mean(1, keepdims=True), 1.0)

for side, name in enumerate(("top", "right", "bottom", "left")):
    E = flat(strip(ev, side, 262, 317)); D = flat(strip(rel, side, 262, 317)); H = strip(full, side, 262, 317); G = strip(grey, side, 262, 317)
    T = 57 if side in (1, 3) else 58
    L = E.shape[1]
    # which tells a copy from a near miss better: edges, or depth?
    for label, S in (("edges", E), ("depth", D)):
        def score(shift):
            cells = [S[:, p:p + T] for p in range(shift, L - T, T)]
            return np.mean([np.dot(norm(x.ravel()), norm(np.median([y for j, y in enumerate(cells) if j != i], 0).ravel())) for i, x in enumerate(cells)])
        phase = max(range(T), key=score)
        cells = [S[:, p:p + T] for p in range(phase, L - T, T)]
        ref = norm(np.median(cells, 0).ravel())
        right = np.mean([np.dot(norm(x.ravel()), ref) for x in cells])
        wrong = np.mean([np.dot(norm(S[:, p + T // 2:p + T // 2 + T].ravel()), ref) for p in range(phase, L - 2 * T, T)])
        print(f"{name} {label}: left-out copy predicted {score(phase):.2f}; at a place {right:.2f}, half a step off {wrong:.2f}")
    # where to cut. A border of flowers is its own mirror image about a flower AND about a gap: two answers, to be told apart
    row = np.median([G[:, p:p + T] for p in range(0, L - T, T)], 0)
    mirrored = lambda c: float(np.dot(norm((np.roll(row, -c, 1) - row.mean()).ravel()), norm((np.roll(row, -c, 1)[:, ::-1] - row.mean()).ravel())))
    m = np.array([mirrored(c) for c in range(T)])
    two = [c for c in range(T) if m[c] >= m[(c - 1) % T] and m[c] >= m[(c + 1) % T]]
    two = sorted(two, key=lambda c: -m[c])[:2]
    def middle(img, c):
        cell = np.median([img[:, p:p + T] for p in range(c, L - T, T)], 0)
        return cell[:, T // 3:2 * T // 3]
    for label, pick in (("symmetry only", two[0]),
                        ("+ detail in the middle", max(two, key=lambda c: middle(np.abs(E), c).mean())),
                        ("+ height in the middle", max(two, key=lambda c: middle(H, c).mean())),
        ("cut along the grooves", int(np.argmin(np.median([H[:, p:p + T] for p in range(0, L - T, T)], 0).mean(0)))),
        ("no depth, least detail", int(np.argmin(np.median([np.abs(E[:, p:p + T]) for p in range(0, L - T, T)], 0).mean(0))))):
        cells = [G[:, p:p + T] for p in range(pick, L - T, T)]
        print(f"{name} cut by {label}: at {pick}")
        Image.fromarray(np.median(cells, 0).astype(np.uint8)).resize((232, 220), Image.BICUBIC).save(f"{out}/{name}-{label.split()[-1]}.png")
