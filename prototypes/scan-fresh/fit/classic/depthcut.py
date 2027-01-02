"""Outlines from a depth model: calibrate its depth on the page, keep what stands above it.

usage: depthcut.py MODEL WORKDIR BOX_MESH COUNT OUT
"""
import os, sys, time, cv2, numpy as np

model, W, box, count, OUT = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), sys.argv[5]


def engine(path):
    """The depth model as a function: OpenVINO when installed (five times faster here), else onnxruntime."""
    try:
        sys.modules["openvino_telemetry"] = None  # it reports use to Google Analytics; unimportable, it is skipped
        import openvino
    except ImportError:
        import onnxruntime
        opts = onnxruntime.SessionOptions(); opts.log_severity_level = 3
        # onnxruntime 1.23 (the newest for Python 3.10) crashes on this model in one of its further rewrites
        opts.graph_optimization_level = onnxruntime.GraphOptimizationLevel.ORT_ENABLE_BASIC
        net = onnxruntime.InferenceSession(path, opts)
        name = net.get_inputs()[0].name
        print("depth engine: onnxruntime (pip install openvino for a much faster one)", flush=True)
        return lambda a: net.run(None, {name: a})[0]
    core = openvino.Core()
    net = core.read_model(path)
    net.reshape([1, 3, N, N])
    # the graphics chip when OpenVINO finds one (Intel's needs the package intel-opencl-icd); SCAN_DEPTH_DEVICE=CPU: not
    devices = [os.environ.get("SCAN_DEPTH_DEVICE")] if os.environ.get("SCAN_DEPTH_DEVICE") else (["GPU"] if any(d.startswith("GPU") for d in core.available_devices) else []) + ["CPU"]
    for device in devices:
        try:
            run = core.compile_model(net, device, {"INFERENCE_PRECISION_HINT": "f32"})
            if device != "CPU" and not np.isfinite(run(np.zeros((1, 3, N, N), np.float32))[0]).all():
                raise RuntimeError("answers that are not numbers")
            print("depth engine: OpenVINO on", device, flush=True)
            return lambda a: run(a)[0]
        except Exception as e:
            if device == devices[-1]:
                raise
            print(f"depth engine: not on {device} ({str(e).splitlines()[0][:100]})", flush=True)


N = 518
depth = engine(model)
p = np.load(W + "/poses_tracked.npz"); dist = p["dist"]
index = np.load(W + "/frames.npz")["index"]
index = index[np.linspace(0, len(index) - 1, count).astype(int)]
v = np.load(box)["verts"]
low, high = v.min(0) - 15, v.max(0) + 15
high[2] = 0
corners = np.array([[x, y, z] for x in (low[0], high[0]) for y in (low[1], high[1]) for z in (low[2], high[2])])
cap, frames, i = cv2.VideoCapture(W + "/v1.mp4"), {}, -1
want = {int(p["frame"][n]): n for n in index}
while True:
    ok, im = cap.read()
    if not ok: break
    i += 1
    if i in want: frames[want[i]] = im


def raised(lift):
    """The box's corners with its top `lift` mm higher (up is -z). locate.py only sees what differs on the page, so the
    top of a tall part, seen against the table, can be missing from the box."""
    return corners - np.array([0.0, 0.0, lift]) * (corners[:, 2:] == low[2])


start, masks, heights, lifted = time.time(), [], [], 0
for n in index:
    K = p["K"][n]; R = cv2.Rodrigues(p["rvec"][n])[0]; t = p["tvec"][n] * 1000; C = -R.T @ t
    for lift in (0, 40, 80, 120):  # mm added on top of the box, for as long as the outline runs into it
        hull = cv2.convexHull(cv2.projectPoints(raised(lift), p["rvec"][n], t, K, dist)[0].astype(np.float32))
        x, y, w, h = cv2.boundingRect(hull)
        side = int(max(w, h) * 1.15); x, y = x + w // 2 - side // 2, y + h // 2 - side // 2
        crop = cv2.warpAffine(frames[n], np.float32([[1, 0, -x], [0, 1, -y]]), (side, side), borderMode=cv2.BORDER_REPLICATE)
        a = cv2.resize(cv2.cvtColor(crop, cv2.COLOR_BGR2RGB), (N, N), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
        a = ((a - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None]
        inv = depth(a.astype(np.float32)).squeeze().astype(np.float32)
        inv = cv2.resize(inv, (N, N))
        gy, gx = np.mgrid[0:N, 0:N].astype(np.float64)
        pix = np.stack([x + (gx + 0.5) * side / N, y + (gy + 0.5) * side / N], -1).reshape(-1, 1, 2)
        rays = cv2.undistortPoints(pix, K, dist).reshape(-1, 2)
        d = np.c_[rays, np.ones(len(rays))] @ R  # world direction, one unit of depth along the camera
        with np.errstate(divide="ignore", invalid="ignore"):
            s = -C[2] / d[:, 2]
        q = C[:2] + d[:, :2] * s[:, None]
        inside = (pix[:, 0, 0] >= 0) & (pix[:, 0, 0] < 808) & (pix[:, 0, 1] >= 0) & (pix[:, 0, 1] < 1438)
        footprint = np.all((q > low[:2]) & (q < high[:2]), axis=1)
        page = inside & (s > 0) & (q[:, 0] > 2) & (q[:, 0] < 208) & (q[:, 1] > 2) & (q[:, 1] < 295) & ~footprint
        if page.sum() < 1500:  # too little bare page in the crop: use the table around it, the same plane
            page = inside & (s > 0) & ~footprint
        A = np.c_[1 / s[page], np.ones(page.sum())]; yv = inv.ravel()[page].astype(np.float64)
        weight = np.ones(len(yv))
        for _ in range(10):
            coef = np.linalg.lstsq(A * weight[:, None], yv * weight, rcond=None)[0]
            err = np.abs(A @ coef - yv)
            weight = 1 / (1 + (err / (1.5 * np.median(err) + 1e-6)) ** 4)
        z = coef[0] / np.maximum(inv.ravel() - coef[1], 1e-6)
        height = -(C[2] + d[:, 2] * z)
        within = np.zeros((N, N), np.uint8)
        cv2.fillConvexPoly(within, ((hull.reshape(-1, 2) - [x, y]) * N / side).astype(np.int32), 1)
        at = C[:2] + d[:, :2] * z[:, None]  # where the depth puts this pixel, seen from above
        near = np.all((at > low[:2] - 8) & (at < high[:2] + 8), axis=1).reshape(N, N)
        mask = ((height.reshape(N, N) > 5) & near & (within > 0)).astype(np.uint8)
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        num, lab, stats, _ = cv2.connectedComponentsWithStats(mask)
        if num > 1:
            mask = (lab == 1 + np.argmax(stats[1:, 4])).astype(np.uint8)
        edge = within - cv2.erode(within, np.ones((5, 5), np.uint8))
        if np.count_nonzero(mask & edge) < 12:  # the part ends inside the box: nothing was cut off
            break
    lifted += lift > 0
    full = cv2.warpAffine(cv2.resize(mask, (side, side), interpolation=cv2.INTER_LINEAR) * 255,
                          np.float32([[1, 0, x], [0, 1, y]]), (1440, 1440))
    masks.append((cv2.resize(full, (720, 720)) > 127).astype(np.uint8))
    elev = np.degrees(np.arcsin(-C[2] / np.linalg.norm(C - [105, 148, 0])))
    if elev > 70 and mask.any():
        inner = cv2.erode(mask, np.ones((9, 9), np.uint8))
        m = cv2.moments(mask, True); cx, cy = int(m["m10"] / m["m00"]), int(m["m01"] / m["m00"])
        hm = height.reshape(N, N)
        heights.append((np.percentile(hm[inner > 0], 95), np.median(hm[cy - 15:cy + 15, cx - 15:cx + 15])))
np.savez_compressed(OUT + "/masks.npz", masks=np.array(masks), index=index)
print(f"box raised for {lifted} of {len(index)} views")
print(f"{len(index)} depth outlines in {time.time() - start:.0f} s ({(time.time() - start) / len(index):.1f} s each)")
if heights:
    r, c = np.median(np.array(heights), axis=0)
    print(f"from {len(heights)} views looking down: rim about {r:.0f} mm high, middle of the top about {c:.0f} mm high")
