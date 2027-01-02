"""Cross-checks a finished scan's outlines with the depth model (combine.py) and carves the model again.

usage: crosscheck.py SCORECARD_FOLDER [PART_OF_A_SCAN_NAME]
       EDGES=depth crosscheck.py ...   instead: outlines from depth edges, with the scan's own outline kept for the bottom
                                       (writes edges_only/, edges_model/ and edges.png)
For each scan under captures/scorecard/LABEL (or any folder of run.py work folders, or one work folder) it writes beside
what is there: cross/masks.npz, cross_model/mesh.stl and cross.png (top: the model before and after; below: frames, the
old outline green, what depth added red). Nothing the scan made is changed.
"""
import glob
import os
import subprocess
import sys
import time

import cv2
import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import export  # noqa: E402
from combine import combine, depth_outline  # noqa: E402

N = 518
MODEL = os.path.abspath(os.path.join(here, "..", "..", "..", "app", "src", "scan3d", "model", "depth-anything-v2-small.onnx"))


def engine(model=MODEL):
    try:
        sys.modules["openvino_telemetry"] = None  # it reports use to Google Analytics; unimportable, it is skipped
        import openvino
        core = openvino.Core()
        net = core.read_model(model)
        net.reshape([1, 3, N, N])
        run = core.compile_model(net, "CPU", {"INFERENCE_PRECISION_HINT": "f32"})
        return lambda a: run(a)[0]
    except ImportError:
        import onnxruntime
        opts = onnxruntime.SessionOptions()
        opts.log_severity_level = 3
        opts.graph_optimization_level = onnxruntime.GraphOptimizationLevel.ORT_ENABLE_BASIC  # (see depthcut.py)
        net = onnxruntime.InferenceSession(model, opts)
        return lambda a: net.run(None, {net.get_inputs()[0].name: a})[0]


def faces(path):
    rec = np.fromfile(path, dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")], offset=84)
    return rec["v"].astype(float)


ALONE = os.environ.get("EDGES") == "depth"
MASKS, MODELDIR, PICTURE = ("edges_only", "edges_model", "edges.png") if ALONE else ("cross", "cross_model", "cross.png")


def base(foot, K, rvec, tvec, dist, side):
    """Where this view sees the bottom of the part: its footprint and the first 35 mm above. Depth shows no edge where
    the part meets the table, so inside this the scan's own outline is kept as well."""
    pts = np.concatenate([np.c_[foot, np.zeros(len(foot))], np.c_[foot, np.full(len(foot), -35.0)]])
    xy = cv2.projectPoints(pts, rvec, tvec * 1000, K, dist)[0].reshape(-1, 2)
    mask = np.zeros((side, side), np.uint8)
    cv2.fillConvexPoly(mask, cv2.convexHull(xy.astype(np.float32)).astype(np.int32), 1)
    return mask


def outlines(work, depth, alone):
    """The scan's outlines gone over with the depth model: (masks, their views, pictures of 12, how many changed, by how much)."""
    saved, p = np.load(os.path.join(work, "edges", "masks.npz")), np.load(os.path.join(work, "poses_tracked.npz"))
    masks, index, dist = saved["masks"].copy(), saved["index"], p["dist"]
    foot = None
    if alone:  # the rough shape says what ground the part stands on
        verts = np.load(os.path.join(work, "rough", "mesh_world.npz"))["verts"]
        low = verts[verts[:, 2] > -35][:, :2]
        foot = cv2.convexHull(low.astype(np.float32)).reshape(-1, 2).astype(float)
    want = {int(p["frame"][n]): k for k, n in enumerate(index) if p["video"][n] == 1}
    shown = set(np.linspace(0, len(index) - 1, min(12, len(index))).astype(int).tolist())
    video, i, changed, added, tiles = cv2.VideoCapture(os.path.join(work, "v1.mp4")), -1, 0, [], {}
    while want:
        ok, im = video.read()
        if not ok:
            break
        i += 1
        if i not in want:
            continue
        k = want.pop(i)
        n = index[k]
        old = cv2.resize(masks[k].astype(np.uint8), (1440, 1440), interpolation=cv2.INTER_NEAREST)
        x, y, w, h = cv2.boundingRect(old)
        if not w or not h:
            continue
        side = int(max(w, h) * 1.6)
        x, y = x + w // 2 - side // 2, y + h // 2 - side // 2
        move = np.float32([[1, 0, -x], [0, 1, -y]])
        crop = cv2.warpAffine(im, move, (side, side), borderMode=cv2.BORDER_REPLICATE)
        outline = cv2.warpAffine(old, move, (side, side), flags=cv2.INTER_NEAREST)
        a = cv2.resize(cv2.cvtColor(crop, cv2.COLOR_BGR2RGB), (N, N), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
        a = ((a - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None]
        near = cv2.resize(depth(a.astype(np.float32)).squeeze().astype(np.float32), (N, N))
        # the bare paper, from where the camera was
        K, R, t = p["K"][n], cv2.Rodrigues(p["rvec"][n])[0], p["tvec"][n] * 1000
        C = -R.T @ t
        gy, gx = np.mgrid[0:N, 0:N].astype(np.float64)
        pix = np.stack([x + (gx + 0.5) * side / N, y + (gy + 0.5) * side / N], -1).reshape(-1, 1, 2)
        ray = np.c_[cv2.undistortPoints(pix, K, dist).reshape(-1, 2), np.ones(N * N)] @ R
        with np.errstate(divide="ignore", invalid="ignore"):
            s = -C[2] / ray[:, 2]
        q = C[:2] + ray[:, :2] * s[:, None]
        inside = (pix[:, 0, 0] >= 0) & (pix[:, 0, 0] < 808) & (pix[:, 0, 1] >= 0) & (pix[:, 0, 1] < 1438)
        sheet = (inside & (s > 0) & (q[:, 0] > 2) & (q[:, 0] < 208) & (q[:, 1] > 2) & (q[:, 1] < 295)).reshape(N, N)
        small = cv2.resize(outline, (N, N), interpolation=cv2.INTER_NEAREST) > 0
        if alone:
            found = depth_outline(small, near, sheet).astype(np.uint8)
            full = cv2.warpAffine(cv2.resize(found, (side, side), interpolation=cv2.INTER_NEAREST),
                                  np.float32([[1, 0, x], [0, 1, y]]), (1440, 1440), flags=cv2.INTER_NEAREST)
            old = cv2.resize(masks[k].astype(np.uint8), (1440, 1440), interpolation=cv2.INTER_NEAREST)
            full |= old & base(foot, K, p["rvec"][n], p["tvec"][n], dist, 1440)
            masks[k] = cv2.resize(full, (720, 720), interpolation=cv2.INTER_NEAREST) > 0
            changed += 1
            whole = cv2.resize(cv2.warpAffine(full, move, (side, side), flags=cv2.INTER_NEAREST), (N, N), interpolation=cv2.INTER_NEAREST)
            more = whole.astype(np.uint8)
        else:
            more = (combine(small, near, sheet) & ~small).astype(np.uint8)
        if more.any() and not alone:
            big = cv2.resize(more, (side, side), interpolation=cv2.INTER_NEAREST)
            full = cv2.warpAffine(big, np.float32([[1, 0, x], [0, 1, y]]), (1440, 1440), flags=cv2.INTER_NEAREST)
            masks[k] = masks[k].astype(bool) | (cv2.resize(full, (720, 720), interpolation=cv2.INTER_NEAREST) > 0)
            changed += 1
            added.append(more.sum() / max(small.sum(), 1))
        if k in shown:
            tile = cv2.resize(crop, (360, 360))
            for mask, colour in ((small, (0, 255, 0)), (more > 0, (0, 0, 255))):
                m = cv2.resize(mask.astype(np.uint8), (360, 360), interpolation=cv2.INTER_NEAREST)
                cv2.drawContours(tile, cv2.findContours(m, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)[0], -1, colour, 2)
            tiles[k] = tile
    return masks, index, tiles, changed, added


def one(work, depth):
    masks, index, tiles, changed, added = outlines(work, depth, ALONE)
    for name in (MASKS, MODELDIR):
        os.makedirs(os.path.join(work, name), exist_ok=True)
    np.savez_compressed(os.path.join(work, MASKS, "masks.npz"), masks=masks, index=index)
    done = subprocess.run([sys.executable, os.path.join(here, "carve.py"), os.path.join(work, "poses_tracked.npz"),
                           os.path.join(work, MASKS, "masks.npz"), os.path.join(work, MODELDIR)],
                          env={**os.environ, "PYTHONPATH": here}, capture_output=True, text=True)
    made = os.path.join(work, MODELDIR, "mesh.stl")
    if done.returncode or not os.path.exists(made):
        return f"carving failed: {(done.stderr.strip().splitlines() or ['?'])[-1]}"
    before, after = faces(os.path.join(work, "model.stl")), faces(made)
    says = []
    row = []
    for label, f in (("before", before), ("after", after)):
        size = np.ptp(f.reshape(-1, 3), axis=0)
        says.append(f"{label} {size[0]:.0f} x {size[1]:.0f} x {size[2]:.0f}")
        row += [export.render(f, 0.3, 0.45), export.render(f, 1.9, 0.45)]
        cv2.putText(row[-2], label, (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 255), 2)
    picture = np.hstack(row)
    grid = [tiles[k] for k in sorted(tiles)]
    grid += [np.zeros((360, 360, 3), np.uint8)] * (-len(grid) % 4)
    if grid:
        grid = np.vstack([np.hstack(grid[j : j + 4]) for j in range(0, len(grid), 4)])
        picture = cv2.resize(picture, (grid.shape[1], picture.shape[0] * grid.shape[1] // picture.shape[1]))
        picture = np.vstack([picture, grid])
    cv2.imwrite(os.path.join(work, PICTURE), picture)
    if ALONE:
        return f"{says[0]}  {says[1]}  outlines from depth in {changed} of {len(index)} views"
    return (f"{says[0]}  {says[1]}  added in {changed} of {len(index)} views"
            + (f", typically {100 * float(np.median(added)):.0f}% more" if added else ""))


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    top = os.path.abspath(sys.argv[1])
    works = [top] if os.path.exists(os.path.join(top, "edges", "masks.npz")) else sorted(
        os.path.dirname(os.path.dirname(f)) for f in glob.glob(os.path.join(top, "*", "edges", "masks.npz")))
    works = [w for w in works if len(sys.argv) < 3 or sys.argv[2] in os.path.basename(w)]
    if not works:
        sys.exit("no finished scans in " + top)
    depth = engine()
    for work in works:
        t = time.time()
        try:
            said = one(work, depth)
        except Exception as e:
            said = f"failed: {type(e).__name__}: {e}"
        print(f"{os.path.basename(work)}  {said}  ({time.time() - t:.0f} s)", flush=True)
    print(f"pictures: {PICTURE} in each scan's folder")
