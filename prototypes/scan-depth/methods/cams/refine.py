"""Refine the page cameras of a case with feature tracks, keeping the page as the frame of reference.

usage: refine.py CASE... [key=value ...]
  every=1      use every n-th frame only (2 = half the frames)
  sigma=3.5    how much a page camera is trusted: px per sheet grid point (20 mm grid)
  mode=prior   prior: page cameras as a soft prior inside the adjustment
               align: adjustment with no prior, then a robust similarity back onto the page cameras
  lens=        free lens numbers, e.g. lens=f or lens=f,k1,k2 (default: the given lens is kept)
  source=noisy which cameras to start from: noisy (cams.npz R_noisy, t_noisy) or real (cams_real.npz)
  tag=         result goes to cams_refined[_tag].npz in the case
  redo=1       do not reuse saved features
  feat=flat    where features come from: flat = the frames flattened onto the table with their page cameras
               (print on the sheet then matches from any side), frame = the frames as they are, or frame,flat
  angle=35     frames are matched when their page cameras look within this many degrees of each other
  work=name    folder for the saved features (default n<frames>; give a new one when angle changes)

Reads (fair inputs only): frames, K, dist, the page cameras. Writes cams_refined.npz with
  R, t [n,3,3], [n,3]   cameras for every frame of the case (page camera where a frame was not refined)
  status [n]            refined | page (too few features, page camera kept) | features (page camera judged wild,
                        camera from features alone) | unused (frame not in this run, page camera kept)
  keep [n]              false for frames a scan should drop (set by checks.py, true here unless features and page
                        disagree with no way to tell who is right)
  K, dist               the lens used (changed only with lens=...)
  page_gap_px, n_obs, feature_px   per frame: disagreement with the page camera on the sheet, feature rows kept,
                        rms feature miss
"""
import json
import sys
import time
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "bench"))
import ba  # noqa: E402
import feats  # noqa: E402
from case import DATA, load_case  # noqa: E402

cv2.setNumThreads(2)
WORK = DATA / "cams" / "work"
MIN_OBS = 30  # a frame with fewer feature rows than this is not refined
WILD_PX = 8.0  # features and page camera this far apart on the sheet (rms px): one of them is wrong


def resect(X, uv, lens, limit=4.0):
    """Camera from points and their pixels (PnP with RANSAC). Returns R, t, number of inliers, or None."""
    if len(X) < 12:
        return None
    K = np.array([[lens[0], 0, lens[2]], [0, lens[1], lens[3]], [0, 0, 1]])
    ok, rvec, tvec, inl = cv2.solvePnPRansac(X, uv, K, np.r_[lens[4:8], 0], reprojectionError=limit,
                                             iterationsCount=300, flags=cv2.SOLVEPNP_EPNP)
    if not ok or inl is None or len(inl) < 12:
        return None
    inl = inl.ravel()
    rvec, tvec = cv2.solvePnPRefineLM(X[inl], uv[inl], K, np.r_[lens[4:8], 0], rvec, tvec)
    return cv2.Rodrigues(rvec)[0], tvec.ravel(), len(inl)


def refine(case, R_page, t_page, idx=None, sigma=3.5, mode="prior", free_lens=(), work=None, redo=False, log=print,
           angle=35.0, features=3000, min_len=3, feat=("flat",), max_rows=60000):
    """The step. R_page, t_page: page cameras of all frames. idx: frames to use. Returns a dict (see the top)."""
    idx = np.arange(case.n) if idx is None else np.asarray(idx)
    clock = [time.time()]
    work = WORK / case.name / f"n{len(idx)}" if work is None else Path(work)
    kp, matches, feat_seconds = [[] for _ in idx], [], np.zeros(2)
    for kind in ("frame", "flat"):  # features of the frames as they are, and of the frames flattened onto the table
        if kind not in feat:
            continue
        k2, m2, s2 = feats.matches(case, idx.tolist(), Path(str(work) + ("_flat" if kind == "flat" else "")), R_page[idx],
                                   features, angle, redo=redo, flat=kind == "flat", t=t_page[idx])
        shift = [sum(len(x) for x in k) for k in kp]
        matches += [(a, b, m + [shift[a], shift[b]]) for a, b, m in m2]
        kp = [k + [x] for k, x in zip(kp, k2)]
        feat_seconds = feat_seconds + s2
    kp = [np.concatenate(k) for k in kp]
    clock.append(time.time())
    R0, t0, lens = R_page[idx].copy(), t_page[idx].copy(), ba.lens_of(case.K, case.dist)
    n = len(idx)
    cam, pt, uv = ba.tracks(kp, matches, min_len)
    n_pts = pt.max() + 1
    X, keep = ba.robust_points(R0, t0, lens, cam, pt, uv, n_pts, min_len=min_len)
    log(f"  {len(matches)} pairs, {n_pts} tracks, {len(cam)} rows, {keep.sum()} rows kept after triangulation")

    # A page camera that features contradict: find it before it can pull the adjustment.
    status = np.array(["refined"] * n, dtype="U8")
    seen = np.bincount(cam, minlength=n)
    for i in range(n):
        if np.bincount(cam[keep], minlength=n)[i] >= max(MIN_OBS, 0.3 * seen[i]):
            continue  # its features agree with the page cameras
        others = np.ones(n, bool)
        others[i] = False
        Xo, ko = ba.robust_points(R0, t0, lens, cam, pt, uv, n_pts, min_len=min_len - 1, use=others)
        mine = (cam == i) & np.isfinite(Xo[pt]).all(1) & (np.bincount(pt[ko], minlength=n_pts)[pt] >= 2)
        got = resect(Xo[pt[mine]], uv[mine], lens)
        if got is None or got[2] < MIN_OBS:
            status[i] = "page"
            log(f"  frame {idx[i]}: {seen[i]} feature rows, too few agree with any camera: page camera kept")
            continue
        gap = ba.page_gap(got[0][None], got[1][None], R0[i][None], t0[i][None], lens)[0]
        if gap > WILD_PX:
            status[i] = "features"
            R0[i], t0[i] = got[0], got[1]
            log(f"  frame {idx[i]}: page camera is {gap:.0f} px off what {got[2]} features say: camera from features")
    if (status == "features").any():
        X, keep = ba.robust_points(R0, t0, lens, cam, pt, uv, n_pts, min_len=min_len)
    if keep.sum() > max_rows:  # more than the adjustment needs: keep a random share of the tracks
        chosen = np.random.default_rng(0).random(n_pts) < max_rows / keep.sum()
        keep &= chosen[pt]
    clock.append(time.time())

    fixed = status == "page"
    prior = None
    if mode == "prior":
        pc, pX, puv = ba.page_prior(R_page[idx], t_page[idx], lens, case.width, case.height)
        on = (status == "refined")[pc]  # no prior from a page camera judged wild
        prior = (pc[on], pX[on], puv[on])

    def squeeze(keep):
        """Rows and points renumbered to those kept."""
        used, p2 = np.unique(pt[keep], return_inverse=True)
        return cam[keep], p2, uv[keep], used

    R, t = R0, t0
    for limit in (None, 3.0):  # adjust, drop rows that still miss by 3 px, adjust again
        if limit is not None:
            xy, depth = ba.project(R[cam], t[cam], X[pt], lens)
            miss = np.linalg.norm(xy - uv, axis=1)
            keep = keep & (miss < limit) & (depth > 0)
            keep &= np.bincount(pt[keep], minlength=n_pts)[pt] >= min_len
        c2, p2, uv2, used = squeeze(keep)
        R, t, X2, lens, res = ba.adjust(R, t, X[used], lens, c2, p2, uv2, prior, sigma, free_lens=free_lens,
                                        fixed=fixed if mode == "prior" else None)
        X = np.full((n_pts, 3), np.nan)
        X[used] = X2
        log(f"  adjusted: {len(c2)} rows, {len(used)} points, feature rms {np.sqrt((res ** 2).mean()):.2f} px")
    if mode == "align":
        R, t, X = ba.align_to_page(R, t, X, R_page[idx], t_page[idx])
    clock.append(time.time())

    n_obs = np.bincount(c2, minlength=n)
    few = (n_obs < MIN_OBS) & (status != "page")
    R[few], t[few] = R_page[idx][few], t_page[idx][few]  # too little to go on: the page camera stands
    keep_frame = ~(few & (status == "features"))  # page camera wild and too few features left: nothing to trust
    status[few & (status == "refined")] = "page"
    feature_px = np.sqrt(np.bincount(c2, res ** 2, minlength=n) / np.maximum(n_obs, 1))
    gap = ba.page_gap(R, t, R_page[idx], t_page[idx], lens)

    out = dict(R=case_wide(R_page, idx, R), t=case_wide(t_page, idx, t),
               status=case_wide(np.array(["unused"] * case.n, dtype="U8"), idx, status),
               keep=case_wide(np.ones(case.n, bool), idx, keep_frame),
               page_gap_px=case_wide(np.zeros(case.n), idx, gap), n_obs=case_wide(np.zeros(case.n, int), idx, n_obs),
               feature_px=case_wide(np.zeros(case.n), idx, feature_px),
               K=np.array([[lens[0], 0, lens[2]], [0, lens[1], lens[3]], [0, 0, 1]]), dist=np.r_[lens[4:8], 0],
               points=X[np.isfinite(X).all(1)], used=idx,
               seconds=np.r_[feat_seconds, np.diff(clock)[1:]])  # features, matching, tracks and checks, adjustment
    return out


def case_wide(full, idx, part):
    out = np.array(full)
    out[idx] = part
    return out


def page_cameras(case, source):
    if source == "noisy":
        return case.R_noisy, case.t_noisy
    z = np.load(case.dir / f"cams_{source}.npz")
    return z["R"], z["t"]


if __name__ == "__main__":
    o = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    every, tag = int(o.get("every", 1)), o.get("tag", "")
    for name in [a for a in sys.argv[1:] if "=" not in a]:
        c = load_case(name)
        Rp, tp = page_cameras(c, o.get("source", "noisy"))
        print(name, flush=True)
        out = refine(c, Rp, tp, np.arange(0, c.n, every), float(o.get("sigma", 3.5)), o.get("mode", "prior"),
                     tuple(x for x in o.get("lens", "").split(",") if x), redo=bool(o.get("redo")),
                     angle=float(o.get("angle", 35)), feat=tuple(o.get("feat", "flat").split(",")), work=WORK / name / o["work"] if "work" in o else None)
        np.savez_compressed(c.dir / f"cams_refined{'_' + tag if tag else ''}.npz", **out)
        s = out["status"]
        print(f"  refined {(s == 'refined').sum()}, page kept {(s == 'page').sum()}, from features {(s == 'features').sum()}, "
              f"to drop {(~out['keep']).sum()}, seconds {np.round(out['seconds'], 1)} (features, matching, tracks, adjust)",
              flush=True)
