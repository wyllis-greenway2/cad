"""How good are the models now, over every real scan kept? Each change to the processing is judged on all of them.

usage: scorecard.py LABEL [AGAINST_LABEL]
Remakes every scan in ../capture/captures with run.py as it stands and writes captures/scorecard/LABEL/:
report.txt, models.png (four views of each) and outlines_<scan>.png (the outlines found, drawn on the frames). The
scans themselves are not touched. Run again after being cut off, it keeps the scans already made.

The numbers: overlap is how well the model's outline matches frames it was not built from (higher is better; it cannot
see outlines that are wrong the same way everywhere, so look at the pictures); roughness is lower for a smoother
surface; "from" is the distance from the same scan's model under AGAINST_LABEL.
"""
import glob
import json
import os
import re
import subprocess
import sys

import cv2
import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import export  # noqa: E402

captures = os.path.abspath(os.path.join(here, "..", "capture", "captures"))
depth = os.path.abspath(os.path.join(here, "..", "..", "..", "app", "src", "scan3d", "model", "depth-anything-v2-small.onnx"))
if len(sys.argv) < 2:
    sys.exit(__doc__)
board = os.path.join(captures, "scorecard", sys.argv[1])
against = os.path.join(captures, "scorecard", sys.argv[2]) if len(sys.argv) > 2 else None


def read(path):
    rec = np.fromfile(path, dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")], offset=84)
    return rec["v"].astype(float)


def roughness(faces):
    """The mean angle, in degrees, between triangles that share an edge: lumps and pits raise it."""
    _, ids = np.unique(np.round(faces.reshape(-1, 3), 3), axis=0, return_inverse=True)
    ids = ids.reshape(-1, 3)
    normals = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)
    edges = np.sort(np.concatenate([ids[:, [0, 1]], ids[:, [1, 2]], ids[:, [2, 0]]]), axis=1)
    which = np.tile(np.arange(len(ids)), 3)
    order = np.lexsort((edges[:, 1], edges[:, 0]))
    edges, which = edges[order], which[order]
    pair = np.nonzero(np.all(edges[1:] == edges[:-1], axis=1))[0]
    cos = np.clip((normals[which[pair]] * normals[which[pair + 1]]).sum(1), -1, 1)
    return float(np.degrees(np.arccos(cos)).mean())


def apart(a, b):
    """How far points of one model are from the other's points, mm: typical and nearly worst."""
    points = lambda f: np.concatenate([f.reshape(-1, 3), f.mean(1)])
    pa, pb = points(a), points(b)
    pa, pb = pa[:: max(1, len(pa) // 3000)], pb[:: max(1, len(pb) // 30000)]
    near = np.concatenate([np.sqrt(((pa[i : i + 200, None] - pb[None]) ** 2).sum(2).min(1)) for i in range(0, len(pa), 200)])
    return float(np.median(near)), float(np.percentile(near, 98))


def outlines(work, picture):
    """Twelve of the frames the model was carved from, each with the outline found on it."""
    saved, poses = np.load(os.path.join(work, "edges", "masks.npz")), np.load(os.path.join(work, "poses_tracked.npz"))
    masks, index = saved["masks"], saved["index"]
    pick = np.linspace(0, len(index) - 1, min(12, len(index))).astype(int)
    want = {int(poses["frame"][index[k]]): k for k in pick if poses["video"][index[k]] == 1}
    video, tiles, i = cv2.VideoCapture(os.path.join(work, "v1.mp4")), [], -1
    while want:
        ok, im = video.read()
        if not ok:
            break
        i += 1
        if i not in want:
            continue
        mask = (masks[want.pop(i)] > 0).astype(np.uint8)
        im = cv2.resize(im, mask.shape[::-1], interpolation=cv2.INTER_AREA)
        cv2.drawContours(im, cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)[0], -1, (0, 255, 0), 2)
        ys, xs = np.nonzero(mask)  # (only the part: the rest of the sheet has writing on it)
        if len(xs):
            side = int(max(np.ptp(xs), np.ptp(ys)) * 0.65) + 20
            x, y = int(xs.mean()), int(ys.mean())
            im = cv2.copyMakeBorder(im, side, side, side, side, cv2.BORDER_CONSTANT)[y : y + 2 * side, x : x + 2 * side]
        tiles.append(cv2.resize(im, (360, 360)))
    tiles += [np.zeros((360, 360, 3), np.uint8)] * (-len(tiles) % 4)
    if tiles:
        cv2.imwrite(picture, np.vstack([np.hstack(tiles[i : i + 4]) for i in range(0, len(tiles), 4)]))


os.makedirs(board, exist_ok=True)
rows, sheet = [], []
for folder in sorted(glob.glob(os.path.join(captures, "2*"))):
    scan = os.path.basename(folder)
    if os.environ.get("ONLY", "") not in scan:  # ONLY=19-44-36 makes just that one
        continue
    videos = [glob.glob(os.path.join(folder, name + ".*")) for name in ("bare", "object")]
    if not all(videos):
        continue
    try:
        scan_name = json.load(open(os.path.join(folder, "meta.json"))).get("name") or ""
    except (OSError, ValueError):
        scan_name = ""
    work = os.path.join(board, scan)
    done, log_path = os.path.join(work, "done"), os.path.join(work, "log.txt")
    os.makedirs(work, exist_ok=True)
    print(scan, scan_name, flush=True)
    if not os.path.exists(done):
        with open(log_path, "w") as log:
            code = subprocess.run([sys.executable, "-u", os.path.join(here, "run.py"), videos[0][0], videos[1][0], depth, work],
                                  stdout=log, stderr=subprocess.STDOUT).returncode
        open(done, "w").write(str(code))
    try:
        log = open(log_path, errors="replace").read()
        faces = read(os.path.join(work, "model.stl"))
        overlap = re.findall(r"median overlap ([\d.]+)", log)
        size = np.ptp(faces.reshape(-1, 3), axis=0)
        says = (f"overlap {overlap[-1] if overlap else '?'}  roughness {roughness(faces):.1f}  "
                f"size {size[0]:.0f} x {size[1]:.0f} x {size[2]:.0f}")
        if "the classic processing could not finish" in log:
            says += "  (backup path)"
        if against and os.path.exists(os.path.join(against, scan, "model.stl")):
            typical, worst = apart(faces, read(os.path.join(against, scan, "model.stl")))
            says += f"  from {sys.argv[2]} {typical:.1f} / {worst:.1f} mm"
        picture = np.hstack([export.render(faces, yaw, pitch) for yaw, pitch in ((0.3, 0.45), (1.9, 0.45), (3.5, 0.45), (0.3, 1.3))])
    except Exception as e:
        says, picture = f"no model ({type(e).__name__}); see scorecard/{sys.argv[1]}/{scan}/log.txt", None
    try:
        outlines(work, os.path.join(board, f"outlines_{scan}.png"))
    except Exception as e:
        print("    no outline picture:", e, flush=True)
    rows.append(f"{scan}  {scan_name[:20]:20s}  {says}")
    print("    " + says, flush=True)
    title = np.full((40, 2400, 3), 255, np.uint8)
    cv2.putText(title, f"{scan} {scan_name}:  {says}", (10, 27), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 0), 1, cv2.LINE_AA)
    sheet.append(title)
    if picture is not None:
        sheet.append(picture)
    open(os.path.join(board, "report.txt"), "w").write("\n".join(rows) + "\n")

if sheet:
    cv2.imwrite(os.path.join(board, "models.png"), np.vstack(sheet))
print("\nwritten:", board)
