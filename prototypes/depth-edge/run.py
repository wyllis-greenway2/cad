"""usage: run.py OUT VIEWS_DIR [real]
VIEWS_DIR holds frames.py's views, or with `real` pairs NAME.png + NAME_truth.png (an outline drawn by hand)."""
import glob
import os
import sys
import time

import cv2
import numpy as np
import onnxruntime

from methods import METHODS, SHEET, largest

here = os.path.dirname(os.path.abspath(__file__))
net = onnxruntime.InferenceSession(os.path.join(here, "../../app/src/scan3d/model/depth-anything-v2-small.onnx"))
KEPT = {}


def read_depth(crop, n):
    a = cv2.resize(cv2.cvtColor(crop, cv2.COLOR_BGR2RGB), (n, n), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255
    a = ((a - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None].astype(np.float32)
    return net.run(None, {net.get_inputs()[0].name: a})[0].squeeze().astype(np.float32)


def heights(v, x, y, side, depth, tilt=False):
    """Each pixel's height over the table, mm, and whether it is near where the part stands: as depthcut.py does it."""
    n = depth.shape[0]
    K, R, t = v["K"], v["R"], v["t"]
    C = -R.T @ t
    gy, gx = np.mgrid[0:n, 0:n]
    pix = np.stack([x + (gx + 0.5) * side / n, y + (gy + 0.5) * side / n], -1).reshape(-1, 1, 2)
    d = np.c_[cv2.undistortPoints(pix, K, None).reshape(-1, 2), np.ones(n * n)] @ R
    with np.errstate(divide="ignore", invalid="ignore"):
        s = -C[2] / d[:, 2]
    q = C[:2] + d[:, :2] * s[:, None]
    low, high = v["low"][:2] - 15, v["high"][:2] + 15
    page = (s > 0) & (q[:, 0] > 2) & (q[:, 0] < 208) & (q[:, 1] > 2) & (q[:, 1] < 295) & ~np.all((q > low) & (q < high), axis=1)
    A, z = np.c_[1 / s[page], np.ones(page.sum())], depth.ravel()[page].astype(np.float64)
    weight = np.ones(len(z))
    for _ in range(10):
        c = np.linalg.lstsq(A * weight[:, None], z * weight, rcond=None)[0]
        err = np.abs(A @ c - z)
        weight = 1 / (1 + (err / (1.5 * np.median(err) + 1e-6)) ** 4)
    dist = c[0] / np.maximum(depth.ravel() - c[1], 1e-6)
    if tilt:  # the scale as above; what still leans across the sheet is then laid flat on it
        more = np.c_[np.ones(n * n), gx.ravel() / n, gy.ravel() / n]
        left = depth.ravel()[page] - (c[0] / s[page] + c[1])
        w2 = np.ones(len(left))
        for _ in range(10):
            lean = np.linalg.lstsq(more[page] * w2[:, None], left * w2, rcond=None)[0]
            err = np.abs(more[page] @ lean - left)
            w2 = 1 / (1 + (err / (1.5 * np.median(err) + 1e-6)) ** 4)
        dist = c[0] / np.maximum(depth.ravel() - more @ lean - c[1], 1e-6)
    at = C[:2] + d[:, :2] * dist[:, None]
    near = np.all((at > low - 8) & (at < high + 8), axis=1)
    return (-(C[2] + d[:, 2] * dist)).reshape(n, n).astype(np.float32), near.reshape(n, n)


def tabled(v, x, y, side, depth):
    """How far each pixel stands in front of the table, with no millimetres: the flat table is fitted to the pixels the
    camera's pose says are bare sheet (not to the crop's rim, which can be wall or floor far behind)."""
    n = depth.shape[0]
    K, R, t = v["K"], v["R"], v["t"]
    C = -R.T @ t
    gy, gx = np.mgrid[0:n, 0:n]
    pix = np.stack([x + (gx + 0.5) * side / n, y + (gy + 0.5) * side / n], -1).reshape(-1, 1, 2)
    d = np.c_[cv2.undistortPoints(pix, K, None).reshape(-1, 2), np.ones(n * n)] @ R
    with np.errstate(divide="ignore", invalid="ignore"):
        s = -C[2] / d[:, 2]
    q = C[:2] + d[:, :2] * s[:, None]
    inside = (pix[:, 0, 0] >= 0) & (pix[:, 0, 0] < 808) & (pix[:, 0, 1] >= 0) & (pix[:, 0, 1] < 1438)
    low, high = v["low"][:2] - 15, v["high"][:2] + 15
    page = inside & (s > 0) & (q[:, 0] > 2) & (q[:, 0] < 208) & (q[:, 1] > 2) & (q[:, 1] < 295) & ~np.all((q > low) & (q < high), axis=1)
    A = np.c_[np.ones(n * n), gx.ravel() / n, gy.ravel() / n]
    z = depth.ravel().astype(np.float64)
    weight = np.ones(page.sum())
    for _ in range(10):
        c = np.linalg.lstsq(A[page] * weight[:, None], z[page] * weight, rcond=None)[0]
        err = np.abs(A[page] @ c - z[page])
        weight = 1 / (1 + (err / (1.5 * np.median(err) + 1e-6)) ** 4)
    e = np.where(inside, np.clip(z - A @ c, 0, None), 0).reshape(n, n).astype(np.float32)
    return e / (np.percentile(e, 97) + 1e-9)


def current(high, near):
    """As the scan does it now: what stands over 5 mm is the part."""
    return largest(cv2.morphologyEx(((high > 5) & near).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)))


def score(mask, truth):
    both, either = np.count_nonzero(mask & truth), np.count_nonzero(mask | truth)
    edge = lambda m: m ^ cv2.erode(m, np.ones((3, 3), np.uint8))
    a, b = edge(mask), edge(truth)
    if not a.any() or not b.any():
        return 0.0, 100.0
    da, db = cv2.distanceTransform(1 - a, cv2.DIST_L2, 3), cv2.distanceTransform(1 - b, cv2.DIST_L2, 3)
    return both / either, float((db[a > 0].mean() + da[b > 0].mean()) / 2)


def on_sheet(depth, page):
    """How far each pixel stands in front of the flat table fitted to the bare sheet, 0 to about 1."""
    h, w = depth.shape
    y, x = np.mgrid[0:h, 0:w]
    A, z = np.dstack([np.ones((h, w)), x / w, y / h]), depth.astype(np.float64)
    weight = np.ones(page.sum())
    for _ in range(10):
        c = np.linalg.lstsq(A[page] * weight[:, None], z[page] * weight, rcond=None)[0]
        err = np.abs(A[page] @ c - z[page])
        weight = 1 / (1 + (err / (1.5 * np.median(err) + 1e-6)) ** 4)
    e = np.clip(z - A @ c, 0, None).astype(np.float32)
    return e / (np.percentile(e, 97) + 1e-9)


def views(folder, real):
    if real:
        for path in sorted(glob.glob(os.path.join(folder, "*_truth.png"))):
            name = os.path.basename(path)[: -len("_truth.png")]
            im, truth = cv2.imread(os.path.join(folder, name + ".png")), cv2.imread(path, 0)
            page = os.path.join(folder, name + "_page.png")  # the bare sheet, outlined by hand: stands in for the camera's pose
            yield name, im, (truth > 127).astype(np.uint8), 0, 0, im.shape[0], cv2.imread(page, 0) if os.path.exists(page) else None
    else:
        for path in sorted(glob.glob(os.path.join(folder, "*.npz"))):
            v = np.load(path)
            truth = (v["truth"] > 127).astype(np.uint8)
            rng = np.random.default_rng(sum(map(ord, os.path.basename(path))))
            bx, by, w, h = cv2.boundingRect(truth)  # a box about the part, off centre as a rough first guess would be
            side = int(max(w, h) * rng.uniform(1.3, 1.6))
            x = int(bx + w / 2 - side / 2 + rng.uniform(-0.08, 0.08) * side)
            y = int(by + h / 2 - side / 2 + rng.uniform(-0.08, 0.08) * side)
            move = np.float32([[1, 0, -x], [0, 1, -y]])
            im = cv2.warpAffine(v["im"], move, (side, side), borderMode=cv2.BORDER_REPLICATE)
            truth = cv2.warpAffine(truth, move, (side, side), flags=cv2.INTER_NEAREST)
            yield os.path.basename(path)[:-4], im, truth, x, y, side, v


SIZES = [int(a) for a in os.environ.get("SIZES", "518,1036").split(",")]


def main(out, folder, real):
    os.makedirs(out, exist_ok=True)
    table, times = {}, {}
    for name, im, truth, x, y, side, v in views(folder, real):
        shown = [("truth", truth)]
        for n in SIZES:
            start = time.time()
            depth = read_depth(im, n)
            times.setdefault(n, []).append(time.time() - start)
            # (all compared at the crop's own size)
            same = cv2.resize(depth, (side, side), interpolation=cv2.INTER_LINEAR)
            results = {k: f(im, same) for k, f in METHODS.items()}
            if v is not None and not real:
                high, near = heights(v, x, y, side, depth)
                results["as now (5 mm on sheet)"] = cv2.resize(current(high, near), (side, side), interpolation=cv2.INTER_NEAREST)
                high = cv2.resize(np.where(near, np.nan_to_num(high), 0).astype(np.float32), (side, side))
                results.update({k: f(im, high) for k, f in SHEET.items()})
                high, near = heights(v, x, y, side, depth, tilt=True)
                e = cv2.resize(tabled(v, x, y, side, depth), (side, side))
                for share in (0.08, 0.15, 0.3):  # (methods.py counts in "mm": 3 is the level where the part begins)
                    units = e * 3 / share
                    results.update({f"{k}, table {share}": f(im, units) for k, f in SHEET.items() if "colour fit" in k and "height" not in k or "over 2" in k or k == "sheet, then depth falls"})
                results["as now, flattened"] = cv2.resize(current(high, near), (side, side), interpolation=cv2.INTER_NEAREST)
                high = cv2.resize(np.where(near, np.nan_to_num(high), 0).astype(np.float32), (side, side))
                results.update({k + ", flattened": f(im, high) for k, f in SHEET.items()})
            if real and v is not None:
                e = on_sheet(same, (v > 127) & (cv2.dilate(truth, np.ones((15, 15), np.uint8)) == 0))
                wide = (v > 127) | (np.pad(np.zeros((side - 2 * (side // 16),) * 2, bool), side // 16, constant_values=True))
                w = on_sheet(same, wide & (cv2.dilate(truth, np.ones((15, 15), np.uint8)) == 0))
                for share in (0.08, 0.15, 0.3):  # the same, the table fitted to the sheet and the crop's rim together
                    results.update({f"{k}, sheet+rim {share}": f(im, w * 3 / share) for k, f in SHEET.items() if ("colour fit" in k and "height" not in k) or "over 2" in k or k == "sheet, then depth falls"})
                for share in (0.08, 0.15, 0.3, 0.5):
                    results.update({f"{k}, table {share}": f(im, e * 3 / share) for k, f in SHEET.items() if ("colour fit" in k and "height" not in k) or "over 2" in k or k == "sheet, then depth falls"})
            for k, mask in results.items():
                key = f"{k} @{n}"
                table.setdefault(key, {})[name] = score(mask, truth)
                if n == 518 and k in ("as now (5 mm on sheet)", "sheet, then colour fit, flattened", "sheet, then colour fit, table 0.08", "sheet, then colour fit, table 0.15", "sheet, then depth falls, table 0.15"):
                    shown.append((k, mask))
        if real:
            shown += [(k, results[k]) for k in ("cut low", "depth falls fastest", "depth then colour fit", "sheet, then colour fit, table 0.15", "sheet, then depth falls, table 0.15") if k in results]
            shown = shown[:1] + shown[-5:]
        row = []
        for label, mask in shown:
            p = im.copy()
            cv2.drawContours(p, cv2.findContours(mask.astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)[0], -1, (0, 255, 0), max(1, side // 250))
            p = cv2.resize(p, (360, 360))
            cv2.putText(p, label, (6, 18), 0, 0.5, (0, 0, 255), 1, cv2.LINE_AA)
            row.append(p)
        cv2.imwrite(f"{out}/{name}.png", np.hstack(row))
        print(name, flush=True)
    names = sorted({n for r in table.values() for n in r})
    groups = sorted({n.rsplit("_", 1)[0] for n in names})
    lines = [f"{len(names)} views. Overlap with the true outline (1 is exact); edge: mean distance from it, pixels. Worst is the lowest overlap.", ""]
    lines.append(f"{'method':36s}{'overlap':>8s}{'edge':>7s}{'worst':>7s}   " + " ".join(f"{g[:10]:>10s}" for g in groups))
    for key, rows in sorted(table.items(), key=lambda kv: -np.mean([s[0] for s in kv[1].values()])):
        s = np.array(list(rows.values()))
        per = " ".join(f"{np.mean([rows[n][0] for n in rows if n.rsplit('_', 1)[0] == g]):10.3f}" for g in groups)
        lines.append(f"{key:36s}{s[:, 0].mean():8.3f}{s[:, 1].mean():7.1f}{s[:, 0].min():7.2f}   {per}")
    lines += ["", "depth model, seconds a view: " + ", ".join(f"{n}: {np.median(t):.2f}" for n, t in times.items())]
    open(f"{out}/report.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], len(sys.argv) > 3 and sys.argv[3] == "real")
