# usage: read.py <dir with front.jpg and side.jpg> : the depth model's answer and a cut-out mask for each view
import sys, os
import numpy as np, cv2, onnxruntime as ort
d = sys.argv[1]
model = os.path.join(os.path.dirname(__file__), "../../app/src/scan3d/model/depth-anything-v2-small.onnx")
s = ort.InferenceSession(model)
for name in ("front", "side"):
    im = cv2.imread(f"{d}/{name}.jpg")
    h, w = im.shape[:2]
    k = 1288 / max(w, h)
    size = (14 * round(w * k / 14), 14 * round(h * k / 14))
    x = cv2.resize(im, size)[:, :, ::-1].astype(np.float32) / 255
    x = ((x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None].astype(np.float32)
    out = s.run(None, {s.get_inputs()[0].name: x})[0].squeeze()
    depth = cv2.resize(out, (w, h), interpolation=cv2.INTER_CUBIC)
    # the board behind is a plane: fitted to the picture's left and right margins and taken off
    yy, xx = np.mgrid[0:h, 0:w]
    edge = (xx < w * 0.06) | (xx > w * 0.94) | (yy < h * 0.03)
    A = np.stack([xx[edge], yy[edge], np.ones(edge.sum())], 1)
    c = np.linalg.lstsq(A, depth[edge], rcond=None)[0]
    rise = depth - (c[0] * xx + c[1] * yy + c[2])
    rise /= np.percentile(rise, 99.5)
    np.save(f"{d}/{name}.npy", rise.astype(np.float32))
    # the carving: what stands off the board, then GrabCut to find its edge by colour too
    seed = (rise > 0.16).astype(np.uint8)
    seed = cv2.morphologyEx(seed, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    small = cv2.resize(im, None, fx=0.5, fy=0.5)
    sm = cv2.resize(seed, (small.shape[1], small.shape[0]), interpolation=cv2.INTER_NEAREST)
    m = np.where(sm, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    m[cv2.erode(sm, np.ones((15, 15), np.uint8)) > 0] = cv2.GC_FGD
    m[cv2.dilate(sm, np.ones((25, 25), np.uint8)) == 0] = cv2.GC_BGD
    cv2.grabCut(small, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    fg = np.isin(m, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(fg)
    fg = (lab == 1 + stats[1:, cv2.CC_STAT_AREA].argmax()).astype(np.uint8)
    fg = cv2.resize(fg * 255, (w, h), interpolation=cv2.INTER_LINEAR) > 127
    cv2.imwrite(f"{d}/{name}_mask.png", fg.astype(np.uint8) * 255)
    show = np.hstack([im, cv2.cvtColor((np.clip(rise, 0, 1) * 255).astype(np.uint8), cv2.COLOR_GRAY2BGR), np.where(fg[..., None], im, 255)])
    cv2.imwrite(f"{d}/{name}_seen.jpg", cv2.resize(show, None, fx=1800 / show.shape[1], fy=1800 / show.shape[1]))
    print(name, w, h, c)
