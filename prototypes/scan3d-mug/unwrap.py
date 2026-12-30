# usage: unwrap.py <dir, after cut.py and fit.py> : each photo's wall laid out flat (angle round x height), how far the mug was turned in each
# (found by sliding the flat walls over each other), and the seven joined into one: wall.npz, walls.png.
import sys, os, numpy as np, cv2
from scipy import ndimage
import onnxruntime as ort
from marks import VIEWS
from fit_lib import profile, project, camera
d = sys.argv[1]
fit = np.load(f"{d}/fit.npz"); p, cams = fit["p"], fit["cams"]
NT, NH = 1440, 396                                                # a quarter of a degree, a quarter of a millimetre
z = (np.arange(NH) + 0.5) / NH * p[0]
zz, rr = profile(p, 400); r = np.interp(z, zz, rr); slope = np.gradient(r, z)
th = (np.arange(NT) / NT) * 2 * np.pi - np.pi                     # 0 faces the camera, + to the right
T, Z = np.meshgrid(th, z)
P = np.stack([r[:, None] * np.sin(T), -r[:, None] * np.cos(T), Z], -1)
N = np.stack([np.sin(T), -np.cos(T), -slope[:, None] * np.ones_like(T)], -1); N /= np.linalg.norm(N, axis=-1)[..., None]

ses = ort.InferenceSession(os.path.join(os.path.dirname(__file__), "../../app/src/scan3d/model/depth-anything-v2-small.onnx"))
def depth_of(crop):
    h, w = crop.shape[:2]; s = 1288 / max(h, w)
    W, H = (int(round(w * s / 14)) * 14, int(round(h * s / 14)) * 14)
    im = cv2.cvtColor(cv2.resize(crop, (W, H), interpolation=cv2.INTER_CUBIC), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    im = ((im - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None].astype(np.float32)
    out = ses.run(None, {ses.get_inputs()[0].name: im})[0][0]
    return cv2.resize(out, (w, h), interpolation=cv2.INTER_CUBIC)

flats = []
for (n, v), c in zip(VIEWS.items(), cams):
    full = cv2.imread(f"{d}/v{n}.png"); x0, y0, x1, y1 = v["box"]
    mask = cv2.imread(f"{d}/v{n}_mask.png", 0) > 127
    dp = np.zeros(full.shape[:2], np.float32); dp[y0:y1, x0:x1] = depth_of(full[y0:y1, x0:x1])
    q = project(P, c); at = [q[..., 1], q[..., 0]]
    eye = camera(c)[0]
    to = eye - P; face = (N * to).sum(-1) / np.linalg.norm(to, axis=-1)
    w = np.clip((face - 0.12) / 0.78, 0, 1) ** 2           # (the foot is only ever seen at a slant)
    w *= ndimage.map_coordinates(cv2.erode(mask.astype(np.uint8), np.ones((9, 9))).astype(np.float32), at, order=1)
    h = v["handle"]
    if h is not None and abs(h) < 115:                            # (where the handle is in front of the wall)
        away = np.abs((np.degrees(T) - h + 180) % 360 - 180)
        w *= np.clip((away - (24 if abs(h) > 75 else 34)) / 8, 0, 1)
    sample = lambda a: ndimage.map_coordinates(a.astype(np.float32), at, order=1, mode="nearest")
    grey = sample(cv2.cvtColor(full, cv2.COLOR_BGR2GRAY))
    lab = cv2.cvtColor(full, cv2.COLOR_BGR2LAB).astype(np.float32)
    flats.append(dict(w=w, grey=grey, depth=sample(dp), brown=sample(lab[..., 2])))

def high(a, w, s):
    """What differs from its surroundings (over s samples), counting only where seen."""
    m = (w > 0.02).astype(np.float32)
    soft = lambda x: ndimage.gaussian_filter(x, s, mode=("reflect", "wrap"))      # (round the mug it has no ends)
    return np.where(m > 0, a - soft(a * m) / np.maximum(soft(m), 1e-3), 0)
for f in flats:
    g = high(f["grey"], f["w"], 14); sd = np.sqrt(ndimage.gaussian_filter(g * g, 30)) + 6
    f["match"] = g / sd
    f["stain"] = np.clip(high(f["brown"], f["w"], 40) - 3, 0, None) / 6

# how far each was turned: slide pairs over each other (in angle), then agree all the turns together
def slide(a, b):
    wa, wb = np.sqrt(a["w"]) * (a["w"] > 0.02), np.sqrt(b["w"]) * (b["w"] > 0.02)
    def corr(u, v): return np.fft.irfft((np.fft.rfft(u, axis=1) * np.conj(np.fft.rfft(v, axis=1))).sum(0), NT)
    s = np.zeros(NT); norm = np.zeros(NT)
    for key, k in (("match", 1.0), ("stain", 3.0)):
        s += k * corr(a[key] * wa ** 2, b[key] * wb ** 2)
    na = corr((a["match"] ** 2 + 3 * a["stain"] ** 2) * wa ** 2, wb ** 2); nb = corr(wa ** 2, (b["match"] ** 2 + 3 * b["stain"] ** 2) * wb ** 2)
    over = corr(wa, wb)
    score = s / np.sqrt(np.maximum(na, 1) * np.maximum(nb, 1)) * np.clip(over / 6000, 0, 1)
    return score                                                  # score[k]: b moved k samples to the right lies on a
S = {(i, j): slide(flats[i], flats[j]) for i in range(7) for j in range(7) if i < j}
handle = [VIEWS[n]["handle"] for n in VIEWS]
def score(turns):                                                 # turns in samples: a view's angle on the mug = its own - turn
    return sum(S[i, j][int(turns[i] - turns[j]) % NT] for i, j in S)
best = None
rng = np.random.default_rng(1)
for trial in range(40):
    t = np.array([((handle[i] + rng.uniform(-25, 25)) if handle[i] is not None else rng.uniform(130, 230)) * 4 for i in range(7)]).round()
    for _ in range(6):
        for i in range(7):
            cand = np.arange(-NT // 2, NT // 2)
            if handle[i] is not None:
                cand = cand[np.abs((cand / 4 - handle[i] + 180) % 360 - 180) <= 14]
            else:
                cand = cand[np.abs(cand / 4) >= 120]                  # (hidden: the handle is behind)
            vals = [score(np.r_[t[:i], k, t[i + 1:]]) for k in cand]
            t[i] = cand[int(np.argmax(vals))]
        sc = score(t)
        for i in range(7):                                        # (two that agree with each other move together)
            for j in range(i + 1, 7):
                for shift in range(-44 * 4, 44 * 4 + 1, 2):
                    u = t.copy(); u[[i, j]] += shift
                    ok = all((abs(((u[k] / 4 - handle[k] + 180) % 360) - 180) <= 14) if handle[k] is not None else abs(((u[k] / 4 + 180) % 360) - 180) >= 120 for k in (i, j))
                    if ok and score(u) > sc + 1e-6: t, sc = u, score(u)
    if best is None or sc > best[0]: best = (sc, t.copy())
turns = best[1].astype(int) % NT
print("handle / turn found in each photo, degrees:", [int(round(((t / 4 + 180) % 360) - 180)) for t in turns])
print("how alike overlapping photos are (1 = the same):", {f"{i + 1}-{j + 1}": round(float(S[i, j][(turns[i] - turns[j]) % NT]), 2) for i, j in S if S[i, j][(turns[i] - turns[j]) % NT] > 0.08})

# on the mug: angle 0 where the handle is. A view's sample at angle a (from facing the camera) is the mug's a - turn.
for f, t in zip(flats, turns):
    for k in ("w", "grey", "depth", "brown"): f[k] = np.roll(f[k], -t, axis=1)
def join(maps, ws):
    a, w = np.stack(maps), np.stack(ws)
    return (a * w).sum(0) / np.maximum(w.sum(0), 1e-6), w.sum(0)
W = [f["w"] ** 2 for f in flats]
grey, seen = join([high(f["grey"], f["w"], 14) for f in flats], W)
depth, _ = join([high(f["depth"], f["w"], 14) / max(np.std(high(f["depth"], f["w"], 14)[f["w"] > 0.3]), 1e-6) for f in flats], W)
tone, _ = join([f["grey"] for f in flats], W)
np.savez(f"{d}/wall.npz", grey=grey, depth=depth, seen=seen, turns=turns, z=z, r=r)
show = lambda a: np.clip(a, 0, 255).astype(np.uint8)[::-1]
cv2.imwrite(f"{d}/walls.png", np.vstack([show(tone), np.full((6, NT), 0, np.uint8), show(128 + grey * 5), np.full((6, NT), 0, np.uint8), show(128 + depth * 45)]))
if os.environ.get("PEAKS"):
    for i, j in S:
        k = np.argsort(S[i, j])[::-1]; got = []
        for a in k:
            deg = ((a / 4 + 180) % 360) - 180
            if all(abs(((deg - g + 180) % 360) - 180) > 8 for g, _ in got): got.append((deg, S[i, j][a]))
            if len(got) == 4: break
        print(f"{i + 1}-{j + 1}:", [(round(float(a)), round(float(b), 2)) for a, b in got])
if os.environ.get("STRIPS"):                                       # each photo's flat wall, turned by where its handle was seen
    rows = []
    for k, (f, t) in enumerate(zip(flats, turns)):
        want = handle[k] if handle[k] is not None else ((t / 4 + 180) % 360) - 180
        g = np.roll(high(np.roll(f["grey"], t, 1), np.roll(f["w"], t, 1), 14), -int(want * 4), 1)
        a = np.clip(128 + g * 5, 0, 255).astype(np.uint8)[::-1]
        a = cv2.cvtColor(a[:300], cv2.COLOR_GRAY2BGR); cv2.putText(a, f"{k + 1}: {want:.0f}", (690, 40), 0, 1.2, (0, 0, 255), 3)
        rows += [a, np.zeros((6, NT, 3), np.uint8)]
    cv2.imwrite(f"{d}/strips.png", np.vstack(rows))
