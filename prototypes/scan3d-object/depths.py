# usage: depths.py <dir, after adjust.py> : each photo's depth from the depth model, put into millimetres by the floor round the object
# (whose place is known). Writes depth<n>.npy (distance along the camera's view, at half size).
import sys, os, numpy as np, cv2, onnxruntime as ort
from common import project, centre, ray
d = sys.argv[1]
ses = ort.InferenceSession(os.path.join(os.path.dirname(__file__), "../../app/src/scan3d/model/depth-anything-v2-small.onnx"))
def model(crop):
    h, w = crop.shape[:2]; s = 1288 / max(h, w); W, H = (int(round(w * s / 14)) * 14, int(round(h * s / 14)) * 14)
    im = cv2.cvtColor(cv2.resize(crop, (W, H), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    im = ((im - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None].astype(np.float32)
    return cv2.resize(ses.run(None, {ses.get_inputs()[0].name: im})[0][0], (w, h), interpolation=cv2.INTER_CUBIC)
z = np.load(f"{d}/cams2.npz")
rng = np.random.default_rng(0)
for key in z.files:
    a = z[key]; cam = (a[:9].reshape(3, 3), a[9:12], a[12], a[13:15], a[15]); n = int(key)
    mask = cv2.imread(f"{d}/m{n}.png", 0) > 127
    im = cv2.resize(cv2.imread(f"{d}/f{n}.jpg"), mask.shape[::-1], interpolation=cv2.INTER_AREA)
    ys, xs = np.nonzero(mask); pad = int(0.3 * max(np.ptp(xs), np.ptp(ys)))
    x0, x1, y0, y1 = max(xs.min() - pad, 0), min(xs.max() + pad, im.shape[1]), max(ys.min() - pad, 0), min(ys.max() + pad, im.shape[0])
    out = model(im[y0:y1, x0:x1])
    ring = ~cv2.dilate(mask[y0:y1, x0:x1].astype(np.uint8), np.ones((31, 31))).astype(bool)
    yy, xx = np.nonzero(ring); pick = rng.choice(len(yy), min(len(yy), 20000), replace=False)
    px = np.stack([xx[pick] + x0, yy[pick] + y0], 1).astype(float)
    C = centre(cam); v = ray(cam, px); t = -C[2] / np.minimum(v[:, 2], -1e-3); hit = C + v * t[:, None]
    on = (v[:, 2] < -0.05) & (np.abs(hit[:, 0]) < 800) & (np.abs(hit[:, 1]) < 500)
    inv = 1.0 / project(hit[on], cam)[1]; val = out[yy[pick][on], xx[pick][on]]
    w = np.ones(len(val))
    for _ in range(12):                                           # model = k / distance + c, ignoring what is not floor
        M = np.stack([inv, np.ones(len(inv))], 1) * w[:, None]
        kk, c = np.linalg.lstsq(M, val * w, rcond=None)[0]
        r = np.abs(val - kk * inv - c); w = 1 / np.maximum(r / (np.median(r) + 1e-6), 1)
    dist = np.zeros(mask.shape, np.float32)
    dist[y0:y1, x0:x1] = kk / np.maximum(out - c, 1e-3)
    np.save(f"{d}/depth{n}.npy", dist)
    my, mx = np.nonzero(mask); pick = rng.choice(len(my), 8000, replace=False)
    px = np.stack([mx[pick], my[pick]], 1).astype(float); C = centre(cam); v = ray(cam, px)
    along = dist[my[pick], mx[pick]] / (v @ cam[0][2])
    P = C + v * along[:, None]
    print(f"photo {n}: floor fits to {np.median(np.abs(val - kk * inv - c)) / kk / np.median(inv) ** 2:.0f} mm; object surface height mm: 5% {np.percentile(P[:,2],5):.0f}, middle {np.median(P[:,2]):.0f}, 95% {np.percentile(P[:,2],95):.0f}")
