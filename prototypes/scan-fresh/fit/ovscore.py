"""Lighter cutout models against the big one's masks, on the same zoomed-in crops. usage: bench.py WORKDIR MODELDIR"""
import sys, time, cv2, numpy as np, openvino as ov
W, M = sys.argv[1], sys.argv[2]
ref = np.load(W + "/t_masks2.npz"); p = np.load(W + "/poses_tracked.npz")
pick = np.linspace(0, len(ref["index"]) - 1, 24).astype(int)
want = {int(p["frame"][ref["index"][k]]): k for k in pick if p["video"][ref["index"][k]] == 1}
cap = cv2.VideoCapture(W + "/v1.mp4"); crops = []; i = -1
while True:
    ok, im = cap.read()
    if not ok: break
    i += 1
    if i not in want: continue
    truth = ref["masks"][want[i]]
    x, y, w, h = [2 * v for v in cv2.boundingRect(truth)]
    side = int(max(w, h) * 1.3); x, y = x + w // 2 - side // 2, y + h // 2 - side // 2
    move = np.float32([[1, 0, -x], [0, 1, -y]])
    crops.append((cv2.warpAffine(im, move, (side, side), borderMode=cv2.BORDER_REPLICATE), x, y, side, truth))
core = ov.Core()
for precision in ("f32", "bf16"):
    net = core.compile_model(f"{M}/birefnet.onnx", "CPU", {"PERFORMANCE_HINT": "LATENCY", "INFERENCE_PRECISION_HINT": precision})
    scores, times = [], []
    for crop, x, y, side, truth in crops:
        a = cv2.resize(cv2.cvtColor(crop, cv2.COLOR_BGR2RGB), (1024, 1024)).astype(np.float32) / 255
        a = ((a - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None].astype(np.float32)
        t = time.time(); out = list(net(a).values())[-1][0, 0]; times.append(time.time() - t)
        out = 1 / (1 + np.exp(-out.astype(np.float64)))
        full = cv2.warpAffine(cv2.resize(out, (side, side)), np.float32([[1, 0, x], [0, 1, y]]), (1440, 1440))
        mask = (cv2.resize(full, (720, 720)) > 0.5).astype(np.uint8)
        n, lab, stats, _ = cv2.connectedComponentsWithStats(mask)
        mask = (lab == 1 + np.argmax(stats[1:, 4])).astype(np.uint8) if n > 1 else mask
        scores.append((mask & truth).sum() / max((mask | truth).sum(), 1))
    print(f"openvino {precision}: {np.median(times):.2f} s a frame, agreement median {np.median(scores):.3f}, worst {min(scores):.3f}", flush=True)
