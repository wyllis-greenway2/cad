"""What the real pipeline found, against the truth.  usage: measure.py CASE [TAG]   (after adapt.py; writes real<TAG>_measure.json)

Cameras: position (mm), turn (degrees) and where the truth mesh's corners land in the picture (px), found camera with
found lens against true camera with true lens. The bench's imitation ("noisy") is measured the same way beside it.
Lens: focal, middle, bend. Outlines: overlap with masks_true, too big / too small, and where.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
import open3d as o3d

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "bench"))
from case import load_case  # noqa: E402


def px(pts, K, dist, R, t):
    return cv2.projectPoints(np.ascontiguousarray(pts, np.float64).reshape(-1, 1, 3), cv2.Rodrigues(R)[0], np.float64(t), K, dist)[0].reshape(-1, 2)


def camera_errors(c, K, dist, R, t, ok):
    """Per frame: position mm, turn degrees, median px error on truth corners, the mean shift in px."""
    v = np.float64(c.truth["verts"])
    v = v[:: max(1, len(v) // 1500)]
    page = np.float64([[x, y, 0] for x in range(15, 200, 20) for y in range(16, 290, 20)])
    pos, turn, pix, shift, allpix, pagepix = [], [], [], [], [], []
    for i in np.nonzero(ok)[0]:
        pos.append(np.linalg.norm(-R[i].T @ t[i] + c.R[i].T @ c.t[i]))
        turn.append(np.degrees(np.arccos(np.clip((np.trace(R[i] @ c.R[i].T) - 1) / 2, -1, 1))))
        d = px(v, K, dist, R[i], t[i]) - px(v, c.K, c.dist, c.R[i], c.t[i])
        pix.append(np.median(np.linalg.norm(d, axis=1)))
        shift.append(d.mean(0))
        allpix.append(np.linalg.norm(d, axis=1))
        a, b = px(page, K, dist, R[i], t[i]), px(page, c.K, c.dist, c.R[i], c.t[i])
        seen = np.all((b > 0) & (b < [c.width, c.height]), axis=1)
        pagepix.append(np.linalg.norm(a - b, axis=1)[seen])
    allpix, shift, pagepix = np.concatenate(allpix), np.array(shift), np.concatenate(pagepix)
    r3 = lambda x: round(float(x), 3)
    return dict(frames=int(ok.sum()), position_mm=dict(median=r3(np.median(pos)), p95=r3(np.percentile(pos, 95)), max=r3(np.max(pos))),
                turn_deg=dict(median=r3(np.median(turn)), p95=r3(np.percentile(turn, 95)), max=r3(np.max(turn))),
                object_px=dict(median=r3(np.median(allpix)), p95=r3(np.percentile(allpix, 95)), max=r3(allpix.max())),
                page_px=dict(median=r3(np.median(pagepix)), p95=r3(np.percentile(pagepix, 95))),
                mean_shift_px=[r3(x) for x in shift.mean(0)],  # a lasting offset of the object in the picture
                shift_size_px_median=r3(np.median(np.linalg.norm(shift, axis=1))))


def world_fit(c, R, t, ok):
    """Best scale, turn and move taking the found camera positions onto the true ones (what a wrong page frame does)."""
    a = np.array([-R[i].T @ t[i] for i in np.nonzero(ok)[0]])
    b = np.array([-c.R[i].T @ c.t[i] for i in np.nonzero(ok)[0]])
    ma, mb = a.mean(0), b.mean(0)
    U, S, Vt = np.linalg.svd((b - mb).T @ (a - ma))
    D = np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))])
    Rw = U @ D @ Vt
    s = np.trace(np.diag(S) @ D) / ((a - ma) ** 2).sum()
    left = np.linalg.norm((s * (a - ma) @ Rw.T + mb) - b, axis=1)
    centre = np.float64(c.meta["aim"])  # where the object is: how far the fit moves a point there
    moved = s * Rw @ (centre - ma) + mb - centre
    return dict(scale=round(float(s), 5), turn_deg=round(float(np.degrees(np.arccos(np.clip((np.trace(Rw) - 1) / 2, -1, 1)))), 3),
                object_moved_mm=[round(float(x), 2) for x in moved], left_over_mm_median=round(float(np.median(left)), 3))


def placement(c, K, dist, R, t, ok):
    """Where the found cameras put the object: the rigid move (R_w, t_w, found world -> true world) after which truth
    corners land nearest to where the true cameras see them. A lasting offset of the page frame (the reference page
    is one flattened video frame) shows up here; it does not bend the shape, it only puts it elsewhere.
    Returns the move, how far it takes the object's middle, and the camera error in px that is left after it."""
    from scipy.optimize import least_squares
    v = np.float64(c.truth["verts"])
    v = v[:: max(1, len(v) // 300)]
    use = np.nonzero(ok)[0]
    want = [px(v, c.K, c.dist, c.R[i], c.t[i]) for i in use]

    def left(p):
        Rw = cv2.Rodrigues(p[:3])[0]
        back = (v - p[3:]) @ Rw  # true world -> found world
        return np.concatenate([(px(back, K, dist, R[i], t[i]) - w).ravel() for i, w in zip(use, want)])

    fit = least_squares(left, np.zeros(6), loss="soft_l1", f_scale=2.0)
    Rw, tw = cv2.Rodrigues(fit.x[:3])[0], fit.x[3:]
    d = np.linalg.norm(left(fit.x).reshape(-1, 2), axis=1)
    mid = np.float64(c.meta["aim"])
    per = d.reshape(len(use), -1)
    return dict(R=Rw.tolist(), t=tw.tolist(), object_moved_mm=[round(float(x), 2) for x in Rw @ mid + tw - mid],
                turn_deg=round(float(np.degrees(np.linalg.norm(fit.x[:3]))), 3),
                object_px_after=dict(median=round(float(np.median(d)), 3), p95=round(float(np.percentile(d, 95)), 3),
                                     max=round(float(d.max()), 3)),
                frame_median_px_after=dict(median=round(float(np.median(np.median(per, 1))), 3),
                                           worst=round(float(np.median(per, 1).max()), 3)))


def outline_errors(c, masks, ok, label=""):
    """Found outlines against masks_true, per frame, and where the difference lies."""
    t = c.truth
    scene = o3d.t.geometry.RaycastingScene(nthreads=2)
    scene.add_triangles(np.float32(t["verts"]), np.uint32(t["tris"]))
    lamp = np.float32(c.meta["light_towards"])
    handle_x = 105 + 36 + 1.0 if c.meta["shape"] == "mug" else None  # the mug's body is 72 across, the handle is at +x
    rows = []
    for i in np.nonzero(ok)[0]:
        a, b = masks[i], c.masks[i]
        if not a.any():
            rows.append(dict(i=int(i), iou=0.0, empty=True))
            continue
        extra, missing = a & ~b, b & ~a
        sd_true = cv2.distanceTransform((~b).astype(np.uint8), cv2.DIST_L2, 5)  # distance to the true outline, outside it
        sd_in = cv2.distanceTransform(b.astype(np.uint8), cv2.DIST_L2, 5)
        edge_real = a & ~cv2.erode(a.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
        signed = np.where(b, 1 - sd_in, sd_true)[edge_real]  # 0: on the true edge; +: the found outline lies outside it
        row = dict(i=int(i), iou=float((a & b).sum() / (a | b).sum()), too_big=float(extra.sum() / b.sum()),
                   too_small=float(missing.sum() / b.sum()), edge_px_mean=float(signed.mean()),
                   edge_px_p95_abs=float(np.percentile(np.abs(signed), 95)), edge_px_out_max=float(signed.max()),
                   edge_px_in_max=float(-signed.min()))
        # extra pixels more than 2 px out: is the page there in the object's own shadow?
        far = extra & (sd_true > 2.5)
        ys, xs = np.nonzero(far)
        if len(ys):
            centre, d = c.rays(i, np.c_[xs, ys])
            s = -centre[2] / d[:, 2]
            q = centre + d * s[:, None]
            q[:, 2] = -0.05
            rays = np.c_[q, np.tile(lamp, (len(q), 1))].astype(np.float32)
            dark = scene.test_occlusions(o3d.core.Tensor(rays)).numpy() & (s > 0)
            row["far_extra"] = float(far.sum() / b.sum())
            row["far_extra_in_shadow"] = float(dark.sum() / b.sum())
        else:
            row["far_extra"] = row["far_extra_in_shadow"] = 0.0
        deep = missing & (sd_in > 2.5)
        row["deep_missing"] = float(deep.sum() / b.sum())
        if handle_x is not None:  # the handle: truth pixels whose surface point lies beyond the body's wall
            centre, d = c.rays(i)
            z = c.depth[i].ravel()
            x = (centre[0] + d[:, 0] * z).reshape(b.shape)
            handle = b & (x > handle_x)
            row["handle_px"] = int(handle.sum())
            row["handle_missed"] = float((handle & ~a).sum() / max(handle.sum(), 1))
            row["body_missed"] = float((b & ~handle & ~a).sum() / max((b & ~handle).sum(), 1))
        row["down"] = float(np.degrees(np.arcsin(-(c.centre(i) - c.meta["aim"])[2] / np.linalg.norm(c.centre(i) - c.meta["aim"]))))
        rows.append(row)
    good = [r for r in rows if "too_big" in r]
    med = lambda k, rs=good: round(float(np.median([r[k] for r in rs])), 4) if rs else None
    mean = lambda k, rs=good: round(float(np.mean([r[k] for r in rs])), 4) if rs else None
    out = dict(frames=len(rows), empty=len(rows) - len(good), iou_median=med("iou"), iou_min=round(min(r["iou"] for r in rows), 4),
               iou_under_090=int(sum(r["iou"] < 0.9 for r in rows)),
               too_big_mean=mean("too_big"), too_small_mean=mean("too_small"), edge_px_mean=mean("edge_px_mean"),
               edge_px_p95_abs_median=med("edge_px_p95_abs"), far_extra_mean=mean("far_extra"),
               far_extra_in_shadow_mean=mean("far_extra_in_shadow"), deep_missing_mean=mean("deep_missing"))
    for name, lo, hi in (("low", 0, 33), ("middle", 33, 56), ("high", 56, 90)):
        ring = [r for r in good if lo <= r["down"] < hi]
        out["ring_" + name] = dict(frames=len(ring), iou_median=med("iou", ring), too_big_mean=mean("too_big", ring),
                                   too_small_mean=mean("too_small", ring), edge_px_mean=mean("edge_px_mean", ring),
                                   far_extra_in_shadow_mean=mean("far_extra_in_shadow", ring))
    if handle_x is not None:
        seen = [r for r in good if r["handle_px"] > 150]
        out["handle"] = dict(frames_with_handle=len(seen), handle_missed_mean=mean("handle_missed", seen),
                             body_missed_mean=mean("body_missed", seen),
                             frames_over_half_missed=int(sum(r["handle_missed"] > 0.5 for r in seen)))
    out["per_frame"] = rows
    return out


def main(name, tag=""):
    c = load_case(name)
    cr, mr = np.load(c.dir / f"cams_real{tag}.npz"), np.load(c.dir / f"masks_real{tag}.npz")
    all_ok = np.ones(c.n, bool)
    out = dict(case=name,
               lens=dict(focal=round(float(cr["K"][0, 0]), 2), focal_true=round(float(c.K[0, 0]), 2),
                         focal_off_percent=round(100 * float(cr["K"][0, 0] / c.K[0, 0] - 1), 2),
                         middle=[round(float(x), 2) for x in cr["K"][:2, 2]], middle_true=[float(x) for x in c.K[:2, 2]],
                         dist=[round(float(x), 4) for x in cr["dist"]], dist_true=[float(x) for x in c.dist],
                         page_long_side_mm=float(cr["page_h"])),
               cameras_real=camera_errors(c, cr["K"], cr["dist"], cr["R"], cr["t"], cr["ok"]),
               cameras_real_true_lens=camera_errors(c, c.K, c.dist, cr["R"], cr["t"], cr["ok"]),
               cameras_noisy=camera_errors(c, c.K, c.dist, c.R_noisy, c.t_noisy, all_ok),
               world_fit=world_fit(c, cr["R"], cr["t"], cr["ok"]),
               placement=placement(c, cr["K"], cr["dist"], cr["R"], cr["t"], cr["ok"]),
               placement_noisy=placement(c, c.K, c.dist, c.R_noisy, c.t_noisy, all_ok),
               outlines=outline_errors(c, mr["masks"], mr["ok"]),
               outlines_first=outline_errors(c, mr["first"], mr["first_ok"]))
    (c.dir / f"real{tag}_measure.json").write_text(json.dumps(out, indent=1))
    brief = {k: v for k, v in out.items()}
    for k in ("outlines", "outlines_first"):
        brief[k] = {a: b for a, b in out[k].items() if a != "per_frame"}
    print(json.dumps(brief, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:3])
