"""How far the pipeline's model.stl is from the truth, per part.  usage: score.py OUT [NAME...]

Both meshes are put in the part frame (the frame of truth.stl: mm, page at z = 0, height up) using only the
known frame relation (README.md), no fitted alignment. Distances are between dense surface samples, both ways.
The residual after a best rigid fit is reported apart, and so is how well the cameras were found.
Prints a table and writes OUT/scores.json.
"""
import json
import os
import sys

import numpy as np
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shapes import PARTS  # noqa: E402

SAMPLES = 200000


def read_stl(path):
    with open(path, "rb") as f:
        f.seek(80)
        n = int(np.frombuffer(f.read(4), "<u4")[0])
        rec = np.frombuffer(f.read(), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")], count=n)
    return rec["v"].astype(np.float64)


def sample(faces, n, seed):
    a, b, c = faces[:, 0], faces[:, 1], faces[:, 2]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    rng = np.random.default_rng(seed)
    i = rng.choice(len(faces), n, p=area / area.sum())
    r, s = np.sqrt(rng.random(n))[:, None], rng.random(n)[:, None]
    return (1 - r) * a[i] + r * (1 - s) * b[i] + r * s * c[i]


def volume(faces):
    return abs(float(np.einsum("ij,ij->i", faces[:, 0], np.cross(faces[:, 1], faces[:, 2])).sum()) / 6)


def stats(d):
    return {"mean": float(d.mean()), "median": float(np.median(d)), "p95": float(np.percentile(d, 95)),
            "max": float(d.max())}


def rigid_fit(src, dst_tree, dst, rounds=30):
    """Best rigid move of src onto dst (closest points, a tenth of them, farthest pairs left out)."""
    R, t = np.eye(3), np.zeros(3)
    pts = src[::10]
    for _ in range(rounds):
        now = pts @ R.T + t
        d, i = dst_tree.query(now)
        keep = d < np.percentile(d, 90)
        a, b = now[keep], dst[i[keep]]
        ca, cb = a.mean(0), b.mean(0)
        u, _, vt = np.linalg.svd((a - ca).T @ (b - cb))
        step = (u @ np.diag([1, 1, np.sign(np.linalg.det(u @ vt))]) @ vt).T
        R, t = step @ R, step @ (t - ca) + cb
    return R, t


def cameras(d):
    """Camera positions the pipeline found against the true ones (page frame, mm and degrees)."""
    import cv2
    found, true = np.load(os.path.join(d, "work", "poses_tracked.npz")), np.load(os.path.join(d, "truth_poses.npz"))
    gap, turn = [], []
    for n in np.nonzero(found["video"] == 1)[0]:
        f = int(found["frame"][n])
        R = cv2.Rodrigues(found["rvec"][n])[0]
        C = -R.T @ (found["tvec"][n] * 1000)
        Rt, tt = true["object_R"][f], true["object_t"][f]
        gap.append(np.linalg.norm(C + Rt.T @ tt))
        turn.append(np.degrees(np.arccos(np.clip((np.trace(R @ Rt.T) - 1) / 2, -1, 1))))
    k = found["K"][found["video"] == 1][0]
    return {"frames_found": len(gap), "frames": int(len(true["object_R"])),
            "position_mm": {"median": float(np.median(gap)), "p95": float(np.percentile(gap, 95))},
            "angle_deg": {"median": float(np.median(turn)), "p95": float(np.percentile(turn, 95))},
            "focal": float(k[0, 0]), "focal_true": float(true["K1440"][0, 0]),
            "dist": found["dist"].ravel()[:2].round(4).tolist(), "dist_true": true["dist"][:2].tolist()}


def outlines(d):
    """The pipeline's final outlines against the true ones (the mesh the video shows, drawn with the true camera)."""
    sys.path.insert(0, os.path.join(HERE, "..", "scan-fresh", "fit"))
    import carve
    import fit
    work = os.path.join(d, "work")
    views, K, _ = fit.load(os.path.join(work, "poses_tracked.npz"), os.path.join(work, "edges", "masks.npz"))
    index, found = np.load(os.path.join(work, "edges", "masks.npz"))["index"], np.load(os.path.join(work, "poses_tracked.npz"))
    true, shown = np.load(os.path.join(d, "truth_poses.npz")), np.load(os.path.join(d, "shown_world.npz"))
    half = np.diag([fit.SIZE / 1440, fit.SIZE / 1440, 1]) @ true["K1440"]
    overlap, wider = [], []
    for view, n in zip(views, index):
        f = int(found["frame"][n])
        real = carve.silhouette(shown["verts"], shown["tris"], (true["object_R"][f], true["object_t"][f], None, half), K, true["dist"]) > 0
        overlap.append((view[2] & real).sum() / max((view[2] | real).sum(), 1))
        wider.append((view[2].sum() - real.sum()) / max(real.sum(), 1))
    return {"views": len(overlap), "overlap_median": float(np.median(overlap)), "overlap_p05": float(np.percentile(overlap, 5)),
            "area_ratio_median": float(1 + np.median(wider))}


def score(d, name):
    info = json.load(open(os.path.join(d, "truth.json")))
    truth = read_stl(os.path.join(d, "truth.stl"))
    model = read_stl(os.path.join(d, "work", "model.stl"))
    out = {"family": info["family"], "triangles": int(len(model))}
    # model.stl is centred on its own bounding box; carve.py's mesh_world.npz says where that was on the page
    world = os.path.join(d, "work", "model", "mesh_world.npz")
    shift = np.zeros(2)
    if os.path.exists(world):
        v = np.load(world)["verts"]
        shift = ((v.max(0) + v.min(0)) / 2)[:2] - info["middle"]
        model = model + [shift[0], -shift[1], 0]
        out["frame"] = "page"
    else:
        out["frame"] = "boxes"  # no page position kept: the two bounding boxes are laid over each other
    out["middle_off_mm"] = shift.round(3).tolist()  # page x, y

    a, b = sample(model, SAMPLES, 1), sample(truth, SAMPLES, 2)
    ta, tb = cKDTree(a), cKDTree(b)
    to_truth, to_model = tb.query(a)[0], ta.query(b)[0]
    out["model_to_truth"], out["truth_to_model"] = stats(to_truth), stats(to_model)
    out["both"] = stats(np.r_[to_truth, to_model])
    # which side of the true surface the model lies on, from the part's own function (page frame)
    page = a * [1, -1, -1] + [info["middle"][0], info["middle"][1], 0]
    outside = PARTS[name][1](page) < 0
    out["outside_share"] = float(outside.mean())
    out["signed_mean"] = float(np.where(outside, to_truth, -to_truth).mean())  # positive: model is too big

    lo_m, hi_m = model.reshape(-1, 3).min(0), model.reshape(-1, 3).max(0)
    lo_t, hi_t = truth.reshape(-1, 3).min(0), truth.reshape(-1, 3).max(0)
    out["size"], out["size_true"] = (hi_m - lo_m).round(2).tolist(), (hi_t - lo_t).round(2).tolist()
    out["size_error"] = ((hi_m - lo_m) - (hi_t - lo_t)).round(2).tolist()
    out["volume_ratio"] = volume(model) / volume(truth)

    R, t = rigid_fit(a, tb, b)
    moved = a @ R.T + t
    out["after_rigid_fit"] = {"model_to_truth": stats(tb.query(moved)[0]), "truth_to_model": stats(cKDTree(moved).query(b)[0]),
                              "turn_deg": float(np.degrees(np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1)))),
                              "shift_mm": (moved.mean(0) - a.mean(0)).round(3).tolist()}

    shown = os.path.join(d, "shown_world.npz")
    if os.path.exists(shown):  # how far the mesh in the videos already is from the truth: nothing can beat this
        z = np.load(shown)
        s = sample(((z["verts"] - [info["middle"][0], info["middle"][1], 0]) * [1, -1, -1])[z["tris"]], SAMPLES, 3)
        out["shown_to_truth"] = stats(tb.query(s)[0])
    try:
        out["cameras"] = cameras(d)
    except Exception as e:  # noqa: BLE001
        out["cameras"] = {"error": str(e)}
    try:
        out["outlines"] = outlines(d)
    except Exception as e:  # noqa: BLE001
        out["outlines"] = {"error": str(e)}
    if os.path.exists(os.path.join(d, "scan.json")):
        out["scan"] = json.load(open(os.path.join(d, "scan.json")))
    return out


def main(out, names):
    names = names or [n for n in PARTS if os.path.exists(os.path.join(out, n, "truth.stl"))]
    scores = {}
    for name in names:
        d = os.path.join(out, name)
        if not os.path.exists(os.path.join(d, "work", "model.stl")):
            scores[name] = {"family": PARTS[name][0], "failed": True}
            continue
        scores[name] = score(d, name)
    with open(os.path.join(out, "scores.json"), "w") as f:
        json.dump(scores, f, indent=1)

    f2 = lambda s: f"{s['mean']:5.2f} {s['median']:5.2f} {s['p95']:5.2f} {s['max']:6.2f}"
    print("distances in mm: mean median p95 max")
    print(f"{'part':9s}{'family':7s} {'model to truth':>24s} | {'truth to model':>24s} | {'size error x y z':>19s} | "
          f"{'vol':>5s} {'out':>4s} {'sign':>5s} | {'fit: mean  p95':>14s} | {'cam mm':>6s} {'outl':>5s} {'s':>5s}")
    for name, s in scores.items():
        if s.get("failed"):
            print(f"{name:9s}{s['family']:7s} no model.stl")
            continue
        e, fit, cam = s["size_error"], s["after_rigid_fit"], s["cameras"]
        both = np.mean([fit["model_to_truth"]["mean"], fit["truth_to_model"]["mean"]])
        p95 = max(fit["model_to_truth"]["p95"], fit["truth_to_model"]["p95"])
        print(f"{name:9s}{s['family']:7s} {f2(s['model_to_truth'])} | {f2(s['truth_to_model'])} | "
              f"{e[0]:+6.2f}{e[1]:+6.2f}{e[2]:+6.2f} | {s['volume_ratio']:5.2f} {s['outside_share']:4.0%} {s['signed_mean']:+5.2f} | "
              f"{both:7.2f} {p95:6.2f} | {cam.get('position_mm', {}).get('median', float('nan')):6.2f} {s['outlines'].get('overlap_median', float('nan')):5.3f} "
              f"{s.get('scan', {}).get('seconds', float('nan')):5.0f}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
