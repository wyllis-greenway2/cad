"""Cameras from the frames alone, then the outline carve with them, scored.
usage: run_case.py CASE_FOLDER_OR_NAME TAG [lens=known|free] [q=0] [features=3000] [pairs=rings|exhaustive] [carve=1] [both=0] [gravity=1.0] [peak=0.0067]

Writes DATA/pagefree/runs/TAG/<case>/: sfm.npz (raw result), report.json (all numbers), and into the case folder
result_pagefree_sim.npz (gauge from truth) and result_pagefree.npz (table from the points, scale from one typed
size). The carve reads the TRUE outlines, like the bench's baseline, so only the cameras differ.

What is truth here and what is not:
- frames, K, dist (lens=known): fair input. lens=free: COLMAP finds one lens (SIMPLE_RADIAL) itself.
- "sim": the found cameras are laid on the true ones by scale, turn and shift (7 numbers from truth). Gives the
  camera errors. Carved and scored only with both=1, or when no table is found.
- "gravity": only when the points hold no table. Up is taken from truth and tipped 1 degree, as a phone's
  motion sensor would give it; table height from the lowest reconstructed points; scale from one typed size.
- "self": table plane from the reconstructed points, up = camera side, scale from ONE typed size (the long side
  of the object seen from above, taken from truth as a user would measure it). Truth then only gives the turn
  round up and the place on the table (3 numbers), which no scan can know and which do not change the shape.
"""
import copy
import json
import sys
import time

sys.path.insert(0, "/home/user/cad/prototypes/scan-depth/bench")
import cv2
import numpy as np

import baseline
from case import DATA, load_case
from score import row, score

import align
import sfm

RUNS = DATA / "pagefree" / "runs"


def with_cameras(case, ok, R, t, K=None, dist=None):
    """The case as the carve sees it, with our cameras in the 'noisy' slot and only the placed frames."""
    c = copy.copy(case)
    c.R_noisy, c.t_noisy, c.n = R, t, len(R)
    if K is not None:
        c.K, c.dist = K, dist
    return c, case.masks[ok]


def carve(case, ok, R, t, q, K=None, dist=None, voxel=1.0):
    c, masks = with_cameras(case, ok, R, t, K, dist)
    lo, hi = baseline.rough_box(c, baseline.views(c, True, masks))
    axes = [np.arange(lo[0], hi[0], voxel), np.arange(lo[1], hi[1], voxel), np.arange(lo[2], 2 * voxel, voxel)]
    field = baseline.outline_field(c, axes, True, q, masks)
    verts, tris = baseline.mesh_of(field, axes)
    return verts, tris, field, axes


def long_side(verts):
    """Long side of the tightest rectangle round the model seen from above, and its height, mm."""
    (_, _), (w, h), _ = cv2.minAreaRect(np.ascontiguousarray(verts[:, :2], np.float32))
    return max(w, h), float(-verts[:, 2].min())


def object_px(case, ok, R, t, K=None, dist=None):
    """How far truth mesh corners land from where the true camera puts them, px (median, 95%)."""
    v = case.truth["verts"][::50].astype(np.float64)
    K, dist = (case.K, case.dist) if K is None else (K, dist)
    d = []
    for i, Ri, ti in zip(np.nonzero(ok)[0], R, t):
        a = cv2.projectPoints(v, cv2.Rodrigues(Ri)[0], ti, K, dist)[0].reshape(-1, 2)
        d.append(np.linalg.norm(a - case.project(v, i)[0], axis=1))
    d = np.concatenate(d)
    return [round(float(np.median(d)), 2), round(float(np.percentile(d, 95)), 2)]


def save(path, verts, tris, field, axes, **more):
    np.savez_compressed(path, verts=verts.astype(np.float32), tris=tris.astype(np.int32), field=field,
                        x=axes[0], y=axes[1], z=axes[2], **more)


def run(name, tag, lens="known", q=0.0, features=3000, pairs="rings", do_carve=True, both=False, gravity=1.0, peak=None, log=print):
    case = load_case(name)
    out = RUNS / tag / case.name
    out.mkdir(parents=True, exist_ok=True)
    names = [f"{i:03d}.jpg" for i in range(case.n)]
    rep = dict(case=case.name, tag=tag, lens=lens, frames=case.n, quantile=q, features=features, pairs=pairs)
    if (out / "sfm.npz").exists():
        r = dict(np.load(out / "sfm.npz"))
    else:
        start = time.time()
        known = lens == "known"
        views = case.meta.get("views_per_ring", 24)
        plist = "exhaustive" if pairs == "exhaustive" else sfm.ring_pairs(case.n // views, views)
        r = sfm.reconstruct(case.dir / "frames", out / "colmap", names, case.K if known else None,
                            case.dist if known else None, pairs=plist, features=features, peak=peak)
        r["seconds"] = time.time() - start
        np.savez_compressed(out / "sfm.npz", **r)
    ok = r["ok"]
    rep.update(placed=int(ok.sum()), models=int(r["models"]), points=len(r["points"]), sfm_seconds=round(float(r["seconds"])),
               reproj_px=round(float(r["reproj"]), 3), points_per_frame=int(np.median(r["obs"][ok])) if ok.any() else 0)
    K = dist = None
    if lens == "free" and ok.any():
        f, cx, cy, k = r["params"]
        K, dist = np.float64([[f, 0, cx - 0.5], [0, f, cy - 0.5], [0, 0, 1]]), np.float64([k, 0, 0, 0, 0])
        rep.update(focal_found=round(float(f), 1), focal_true=round(float(case.K[0, 0]), 1), k1_found=round(float(k), 4))
    if ok.sum() < 8:
        rep["failed"] = "fewer than 8 frames placed"
        (out / "report.json").write_text(json.dumps(rep, indent=1))
        log(json.dumps(rep))
        return rep

    # 1. gauge from truth: the cameras themselves
    R, t, s = align.similarity(r["R"][ok], r["t"][ok], case.R[ok], case.t[ok])
    pos, turn = align.errors(R, t, case.R[ok], case.t[ok])
    rep["sim"] = dict(scale_mm_per_unit=s, pos_mm=[round(float(np.median(pos)), 2), round(float(np.percentile(pos, 95)), 2), round(float(pos.max()), 2)],
                      turn_deg=[round(float(np.median(turn)), 3), round(float(np.percentile(turn, 95)), 3), round(float(turn.max()), 3)],
                      object_px=object_px(case, ok, R, t, K, dist))
    true_long, true_high = long_side(case.truth["verts"])
    plane_thresh = 0.002 * np.median(np.linalg.norm(align.centres(r["R"][ok], r["t"][ok]) - np.median(r["points"], 0), axis=1))
    found = align.table_frame(r["R"][ok], r["t"][ok], r["points"], plane_thresh)  # about 1 mm
    if found is not None and found[2] < max(100, 0.05 * len(r["points"])):
        # Too few points to call it a table. (Plain table, textured cup: 33 of 1044 points, and the plane was
        # 4.7 degrees off: the carve with it scored 0.09.)
        rep["table_refused"] = dict(points_on_it=found[2], of=len(r["points"]))
        found = None
    if do_carve and (both or found is None):
        verts, tris, field, axes = carve(case, ok, R, t, q, K, dist)
        save(case.dir / f"result_pagefree_sim__{tag}.npz", verts, tris, field, axes)
        rep["sim"]["score"] = score(case, verts, tris)
        log(f"| {case.name} | {tag} sim | {ok.sum()} | {row(rep['sim']['score'])} |", flush=True)

    def finish(R2, t2, key, file):
        """Carve with cameras whose table is z = 0, set the scale by the typed long side, score, save.
        The scale the cameras come with (from truth) only lays the grid: the carve does not care about scale,
        the same outlines and cameras grown about a point give the same model, grown."""
        verts, tris, field, axes = carve(case, ok, R2, t2, q, K, dist)
        got_long, got_high = long_side(verts)
        f = true_long / got_long
        rep["typed_size"] = dict(long_side_true=round(true_long, 2), long_side_carved=round(got_long, 2),
                                 height_true=round(true_high, 2), height_carved=round(got_high, 2))
        rep[key]["scale_error_percent"] = round(100 * (f - 1), 2)  # typed scale against the true one
        P = np.r_[align.centres(R2, t2)[:, :2].mean(0), 0]  # grow about the point under the cameras' middle
        verts = P + f * (verts - P)
        axes = [P[i] + f * (axes[i] - P[i]) for i in range(3)]
        t2 = f * t2 + (f - 1) * R2 @ P  # the same cameras in the grown world
        pos, turn = align.errors(R2, t2, case.R[ok], case.t[ok])
        rep[key].update(pos_mm=[round(float(np.median(pos)), 2), round(float(np.percentile(pos, 95)), 2)],
                        turn_deg=[round(float(np.median(turn)), 3), round(float(np.percentile(turn, 95)), 3)],
                        object_px=object_px(case, ok, R2, t2, K, dist))
        save(case.dir / file, verts, tris, field * f, axes)
        rep[key]["score"] = score(case, verts, tris)
        log(f"| {case.name} | {tag} {key} | {ok.sum()} | {row(rep[key]['score'])} |", flush=True)

    # 2. by itself: table from the points, up from the camera side, scale from one typed size
    if found is None:
        rep["self"] = dict(failed="no table plane in the points")
    else:
        Rg, T, on_plane = found
        R1, t1 = align.apply(r["R"][ok], r["t"][ok], 1.0, Rg, T)
        # tilt and height of the found table against the true page, seen through the similarity fit
        _, Rsim, Tsim = align.umeyama(align.centres(r["R"][ok], r["t"][ok]), align.centres(case.R[ok], case.t[ok]))
        tilt = float(np.degrees(np.arccos(np.clip(abs((Rsim @ Rg[2])[2]), -1, 1))))
        height = float(np.median((s * (r["points"] @ Rsim.T) + Tsim)[np.abs(r["points"] @ Rg[2] + T[2]) < plane_thresh][:, 2]))
        rep["self"] = dict(points_on_table=on_plane, table_tilt_deg=round(tilt, 3), table_height_mm=round(height, 2))
        if do_carve:
            s0, Rz, Tz = align.in_plane(R1, t1, case.R[ok], case.t[ok], True)
            R2, t2 = align.apply(R1, s0 * t1, 1.0, Rz, Tz)
            finish(R2, t2, "self", f"result_pagefree__{tag}.npz")
    if found is None and do_carve and gravity:
        # 3. no table in the points, but the phone's motion sensor says which way is down (imitated: the true up,
        # tipped by 'gravity' degrees). Table height: the lowest points of the object (99.5% of points are above it).
        a = np.radians(gravity)
        tip = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
        _, Rsim, Tsim = align.umeyama(align.centres(r["R"][ok], r["t"][ok]), align.centres(case.R[ok], case.t[ok]))
        p = s * (r["points"] @ Rsim.T) + Tsim
        mid = np.median(p, 0)  # tip about the object, so that only the tilt is wrong, not the height as well
        R1, t1 = align.apply(R, t, 1.0, tip, mid - tip @ mid)
        floor = float(np.percentile((p - mid) @ tip[2] + mid[2], 99.5))
        # No new fit of turn and place: the tip is about the object, so it stays where truth has it. (A fit to the
        # true camera positions would push the object 4 mm aside to make up for the cameras the tip moved.)
        R2, t2 = align.apply(R1, t1, 1.0, np.eye(3), np.array([0, 0, -floor]))
        rep["gravity"] = dict(tipped_deg=gravity, table_height_mm=round(floor, 2))
        finish(R2, t2, "gravity", f"result_pagefree_gravity__{tag}.npz")
    (out / "report.json").write_text(json.dumps(rep, indent=1))
    brief = {k: v for k, v in rep.items() if k not in ("sim", "self")}
    brief["sim"] = {k: v for k, v in rep["sim"].items() if k != "score"}
    brief["self"] = {k: v for k, v in rep.get("self", {}).items() if k != "score"}
    brief["gravity"] = {k: v for k, v in rep.get("gravity", {}).items() if k != "score"}
    log(json.dumps(brief), flush=True)
    return rep


if __name__ == "__main__":
    opt = dict(a.split("=") for a in sys.argv[3:])
    run(sys.argv[1], sys.argv[2], opt.get("lens", "known"), float(opt.get("q", 0)), int(opt.get("features", 3000)),
        opt.get("pairs", "rings"), opt.get("carve", "1") == "1", opt.get("both", "0") == "1", float(opt.get("gravity", 1.0)),
        float(opt["peak"]) if "peak" in opt else None)
