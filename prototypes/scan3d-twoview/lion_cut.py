import sys, numpy as np, cv2, onnxruntime as ort
# usage: lion_cut.py <dir with sheet.jpg, the four views of the lion> : each view cut out, with its depth, and the two sides laid over each other
from scipy import ndimage
d = sys.argv[1]
sheet = cv2.imread(f"{d}/sheet.jpg")
H, W = sheet.shape[:2]
print(W, H)
import os
s = ort.InferenceSession(os.path.join(os.path.dirname(__file__), "../../app/src/scan3d/model/depth-anything-v2-small.onnx"))
boxes = {"front": (0, 0.072, 0.5, 0.47), "left": (0.5, 0.072, 1, 0.47), "right": (0, 0.548, 0.5, 0.96), "back": (0.5, 0.548, 1, 0.96)}
for name, (x0, y0, x1, y1) in boxes.items():
    im = sheet[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)]
    im = cv2.resize(im, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    h, w = im.shape[:2]
    k = 1288 / max(w, h)
    size = (14 * round(w * k / 14), 14 * round(h * k / 14))
    x = cv2.resize(im, size)[:, :, ::-1].astype(np.float32) / 255
    x = ((x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None].astype(np.float32)
    depth = cv2.resize(s.run(None, {s.get_inputs()[0].name: x})[0].squeeze(), (w, h), interpolation=cv2.INTER_CUBIC)
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    # the lion is dark on white; the soft shadow under it is light
    m = np.where(g < 150, cv2.GC_FGD, np.where(g > 228, cv2.GC_BGD, cv2.GC_PR_BGD)).astype(np.uint8)
    m[(g >= 150) & (g < 195)] = cv2.GC_PR_FGD
    cv2.grabCut(im, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    fg = np.isin(m, (cv2.GC_FGD, cv2.GC_PR_FGD))
    lab, n = ndimage.label(fg)
    fg = lab == 1 + np.argmax(ndimage.sum(fg, lab, range(1, n + 1)))
    lo, hi = np.percentile(depth[fg], [1, 99])
    depth = np.clip((depth - lo) / (hi - lo), 0, 1.1)
    cv2.imwrite(f"{d}/{name}.png", im); cv2.imwrite(f"{d}/{name}_mask.png", fg.astype(np.uint8) * 255); np.save(f"{d}/{name}.npy", depth.astype(np.float32))
def box(n):
    m = cv2.imread(f"{d}/{n}_mask.png", 0) > 127; ys, xs = np.nonzero(m); return xs.min(), xs.max(), ys.min(), ys.max()
for n in boxes: print(n, box(n))
# left and right brought to one size and laid over each other, the right one mirrored
def fitted(n, flip):
    m = cv2.imread(f"{d}/{n}_mask.png", 0); dp = np.load(f"{d}/{n}.npy")
    if flip: m, dp = m[:, ::-1], dp[:, ::-1]
    ys, xs = np.nonzero(m > 127)
    crop = lambda a: cv2.resize(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1], (1400, int(1400 * (ys.max() - ys.min()) / (xs.max() - xs.min()))))
    return crop(m) > 127, crop(dp) * (crop(m) > 127)
a, ad = fitted("left", False); b, bd = fitted("right", True)
h = max(a.shape[0], b.shape[0]); pad = lambda x: np.pad(x, ((h - x.shape[0], 0), (0, 0)))
a, b, ad, bd = map(pad, (a, b, ad, bd))
over = np.full((h, 1400, 3), 255, np.uint8)
over[a & b] = (120, 120, 120); over[a & ~b] = (60, 60, 220); over[b & ~a] = (220, 120, 40)
print("overlap of the two sides", round((a & b).sum() / (a | b).sum(), 3))
g = lambda x: cv2.cvtColor((np.clip(x, 0, 1) * 255).astype(np.uint8), cv2.COLOR_GRAY2BGR)
cv2.imwrite(f"{d}/check.png", np.vstack([over, np.hstack([g(ad), g(bd)])[:, ::2]]))
