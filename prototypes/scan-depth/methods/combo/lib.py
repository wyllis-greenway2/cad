"""Shared bits of the combo track: its own data world, other tracks' modules, cameras and outline hulls.

The world is a copy of a case (links to frames and truth) whose "page finder" cameras are the cameras combo chose
(refined ones when the refinement reports success), so round 1 modules run unchanged with their "noisy" option and
keep their saved files under DATA/combo/world/ and not under other tracks' folders.
"""
import importlib
import json
import os
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = Path(os.environ.get("COMBO_SOURCE", "/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data"))  # the bench
WORLD = Path(os.environ.get("COMBO_WORLD", ROOT / "combo" / "world"))
os.environ["SCAN_DEPTH_DATA"] = str(WORLD)  # before any bench import: every track then saves under the world
os.environ.setdefault("OMP_NUM_THREADS", "2")
sys.path.insert(0, str(HERE.parents[1] / "bench"))

import cv2  # noqa: E402
import numpy as np  # noqa: E402

cv2.setNumThreads(2)
import baseline  # noqa: E402
import case as case_mod  # noqa: E402
from score import row, score  # noqa: E402


def track(folder, *names):
    """Modules of another track, imported from its folder. Tracks reuse file names (common, fuse, refine, shadow),
    so the names are taken off sys.modules again afterwards; the modules keep working."""
    path = str(HERE.parent / folder)
    before = set(sys.modules)
    sys.path.insert(0, path)
    try:
        got = [importlib.import_module(n) for n in names]
    finally:
        sys.path.remove(path)
        for k in set(sys.modules) - before:
            if str(getattr(sys.modules[k], "__file__", "") or "").startswith(path):
                del sys.modules[k]
    return got if len(got) > 1 else got[0]


def refined_cameras(name, log=print, lens=""):
    """Cameras for the case: R, t, keep, a word on where they came from. Fair inputs only (frames, lens, page cameras).

    Order: a refinement saved by combo, one saved by track cams in the case folder (same step, same inputs), else the
    step is run now (methods/cams/refine.py). It counts as a success when at least 90% of the frames were refined and
    their features miss by under 1.5 px (rms, median over frames). Otherwise the page cameras are used as given.
    lens: lens numbers the refinement may change, e.g. "f,k1,k2" (for a found lens); then K and dist come back changed.
    Returns R, t, keep, word, K, dist.
    """
    src = ROOT / "cases" / name
    mine = ROOT / "combo" / "cams" / f"{name}{'_' + lens.replace(',', '') if lens else ''}.npz"
    z = None
    for f in (mine,) if lens else (mine, src / "cams_refined.npz"):
        if f.exists():
            z = dict(np.load(f))
            break
    if z is None:
        real = case_mod.load_case(src)
        refine = track("cams", "refine")
        start = time.time()
        z = refine.refine(real, real.R_noisy, real.t_noisy, work=ROOT / "combo" / "cams_work" / name, log=log,
                          free_lens=tuple(x for x in lens.split(",") if x))
        mine.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(mine, **z)
        log(f"  cameras refined in {time.time() - start:.0f} s", flush=True)
    done = np.isin(z["status"], ("refined", "features")) & z["keep"]
    ok = done.mean() >= 0.9 and np.median(z["feature_px"][done]) < 1.5
    cams = np.load(src / "cams.npz")
    if not ok:
        return cams["R_noisy"], cams["t_noisy"], np.ones(len(cams["R"]), bool), "page", cams["K"], cams["dist"]
    return z["R"], z["t"], z["keep"], "refined", z["K"], z["dist"]


def make_world(name, cameras="refined", log=print, lens=""):
    """The case in combo's world. cameras: refined (with the fallback above) or page. Returns its folder and the word."""
    src, dst = ROOT / "cases" / name, WORLD / "cases" / name
    cams = dict(np.load(src / "cams.npz"))
    n = len(cams["R"])
    R, t, keep, word, K, dist = (cams["R_noisy"], cams["t_noisy"], np.ones(n, bool), "page", cams["K"], cams["dist"]) \
        if cameras == "page" else refined_cameras(name, log, lens)
    old = dst / "cams.npz"
    if old.exists():
        o = np.load(old)
        if o["R_noisy"].shape == R[keep].shape and np.allclose(o["R_noisy"], R[keep]) and np.allclose(o["t_noisy"], t[keep]):
            return dst, word
        import shutil
        shutil.rmtree(dst)
        for sub in ("stereo", "mono"):
            shutil.rmtree(WORLD / sub / name, ignore_errors=True)
    (dst / "frames").mkdir(parents=True)
    idx = np.nonzero(keep)[0]
    for k, i in enumerate(idx):
        os.symlink(src / "frames" / f"{i:03d}.jpg", dst / "frames" / f"{k:03d}.jpg")
    np.savez(dst / "cams.npz", K=K, dist=dist, R=cams["R"][idx], t=cams["t"][idx], R_noisy=R[idx],
             t_noisy=t[idx])
    for f in ("truth.npz", "scoregrid.npz"):  # for scoring only
        os.symlink(src / f, dst / f)
    if len(idx) == n:
        for f in ("masks_true.npz", "depth_true.npz"):
            os.symlink(src / f, dst / f)
    else:
        np.savez_compressed(dst / "masks_true.npz", masks=np.load(src / "masks_true.npz")["masks"][idx])
    meta = json.loads((src / "meta.json").read_text())
    meta["frames"], meta["from_frames"], meta["cameras"] = len(idx), idx.tolist(), word
    (dst / "meta.json").write_text(json.dumps(meta, indent=1))
    inv = ROOT / "mono" / name / "inv_m1.15.npz"  # round 1's saved network output for the same frames
    if inv.exists() and len(idx) == n:
        (WORLD / "mono" / name).mkdir(parents=True, exist_ok=True)
        os.symlink(inv, WORLD / "mono" / name / "inv_m1.15.npz")
    return dst, word


def hulls(c, tolerance, grow=0, thick=0, log=print, outlines="true"):
    """Two outline carves with the world's cameras, saved where round 1 modules look for them:
    hull_noisy.npz (8% of views may disagree: the outer bound stereo searches in) and hull_noisy_strict.npz (the
    start: `tolerance` of the views may disagree, outlines grown by `grow` px first). Returns the start hull as a dict.
    thick > 0: the start is the 8% carve, and the stricter carve counts only where it removes a layer that is
    thick (it survives being worn down by `thick` grid points): caps over flat tops go, a skin of a fraction of a
    millimetre, which is camera and pixel error, stays.
    The outlines are the bench's TRUE ones (masks_true) unless outlines="real":
    the outlines scan-fresh found (track real's masks_real.npz of the parent case; the case must be one of that
    track's variant folders, whose meta.json says which frames of the parent it holds)."""
    from scipy import ndimage
    tag = dict(tolerance=tolerance, grow=grow, **(dict(thick=thick) if thick else {}),
               **(dict(outlines=outlines) if outlines != "true" else {}))
    start_file, wide_file = c.dir / "hull_noisy_strict.npz", c.dir / "hull_noisy.npz"
    if start_file.exists() and wide_file.exists() and json.loads(str(np.load(start_file)["tag"])) == tag:
        z = np.load(start_file)
        return dict(verts=z["verts"], tris=z["tris"], field=z["field"], axes=[z["x"], z["y"], z["z"]])
    start = time.time()
    lo, hi = baseline.rough_box(c, baseline.views(c, True))
    axes = [np.arange(lo[0], hi[0], 1.0), np.arange(lo[1], hi[1], 1.0), np.arange(lo[2], 2.0, 1.0)]
    given = c.masks
    if outlines == "real":
        parent = ROOT / "cases" / c.meta["of"]
        given = np.load(parent / "masks_real.npz")["masks"][np.array(c.meta["frames_of_parent"])[c.meta["from_frames"]]]
    masks = given
    if grow:
        k = np.ones((2 * grow + 1, 2 * grow + 1), np.uint8)
        masks = np.stack([cv2.dilate(m.astype(np.uint8), k) > 0 for m in given])
    wide = baseline.outline_field(c, axes, True, 0.08, given)
    field = baseline.outline_field(c, axes, True, tolerance, masks) if (tolerance != 0.08 or grow) else wide
    if thick:
        gone = (wide > 0) & (field <= 0)
        core = ndimage.binary_opening(gone, iterations=thick)
        take = ndimage.binary_dilation(ndimage.binary_dilation(core, iterations=thick + 1) & gone)
        field = np.where(take, field, wide)
    out = None
    for file, f in ((wide_file, wide), (start_file, field)):
        verts, tris = baseline.mesh_of(f, axes)
        np.savez_compressed(file, verts=verts.astype(np.float32), tris=tris.astype(np.int32), field=f, x=axes[0],
                            y=axes[1], z=axes[2], tag=json.dumps(tag))
        out = dict(verts=verts, tris=tris, field=f, axes=axes)
    log(f"  outline hulls in {time.time() - start:.0f} s", flush=True)
    return out
