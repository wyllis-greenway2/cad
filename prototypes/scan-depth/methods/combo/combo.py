"""One method from the cues that held up.  usage: python combo.py CASE [key=value ...] [tag=name]

Steps (see NOTES.md):
 1. cameras   page cameras refined with feature tracks (methods/cams); as given when that step fails
 2. hull      outline carve with those cameras; every later step only removes material from it
 3. stereo    depth between frames (methods/stereo), kept only where the patch round a pixel matched (per region),
              confirmed by neighbours, voted on the grid, and ruling only where it judged most of the grid round
 4. mono      where stereo had no say: one-picture depth (methods/mono) marks hollows, inside bounds (never
              through skin stereo moved, a wall limit, a floor limit, a bold vote only near the hull's skin)
 5. shadow    optional (shadow=1): own-shadow carving (methods/shading/selfshadow.py) adds its proven-empty
              wedge, inside the same bounds
 6. clean     smooth only what mono and shadow dug, one connected solid

Reads: frames, lens, page ("noisy") cameras, and the bench's TRUE outlines (masks_true; a real scan brings its own).
Writes DATA/combo/results/CASE[_tag].npz (verts, tris, field, x, y, z) and .json (score against truth, settings).
Every key of DEFAULTS can be given on the command line.
"""
import json
import sys
import time

import numpy as np
from scipy import ndimage

import lib
from lib import baseline, cv2

# The frozen settings (2027-01-01). See NOTES.md for what each was tried at.
DEFAULTS = dict(
    cameras="refined",   # refined | page
    lens="",             # lens numbers the camera refinement may change, e.g. f,k1,k2 when the lens is a found one
    tolerance=0.0,       # share of views that may disagree in the starting outline carve (refined cameras)
    tolerance_page=0.08,  # the same when the cameras are the page's own (they disagree among themselves)
    thick=0,             # >0: start from the 8% carve and take the stricter one only where it removes a thick layer
    outlines="true",     # true: the bench's masks_true | real: scan-fresh's found outlines (track real's variant cases)
    grow=0,              # px the outlines are grown before the starting carve (for found outlines that run small)
    # stereo
    stereo=1,
    sizes="1",           # match sizes that may carve: 1 = full size only; "1,2" adds half size
    sizes_page="1",      # the same with the page's own cameras ("1,2,4" was tried: it saves textured, breaks plain)
    full_score=0.7,      # score a full-size match needs
    window=21,           # px: the region round a pixel in which the share of full-size matches is counted
    share=0.6,           # a depth counts only where that share is at least this
    on_least=0.75,       # the window counts as at least this much on the object (0 = off)
    share_core=0.8, core_part=0.3,   # and only in connected regions of which this part reaches share_core (0 = off)
    min_views=3,         # measured views a grid point needs before stereo decides it
    region=9,            # grid points: the cube round a grid point in which the share of judged points is counted
    region_share=0.5,    # stereo rules a grid point only where that share is at least this (0 region = off)
    fill=1,              # close what no view could judge deep inside with a smooth skin, only where stereo ruled
    # mono
    mono=1,
    mono_step=1,         # use every n-th frame
    trunc=6.0, margin=1.0, kmin=4, frac=0.65,   # round 1's "careful" vote
    bold_margin=-1.0, bold_frac=0.5, bold_depth=6.0,   # round 1's plain vote, only this near the hull's skin (0 = off)
    moved=0.5,           # mm: stereo "moved" the skin where its field is this much under the start hull's
    wall=3.0,            # mm: mono never digs closer than this to skin that it or stereo confirmed
    floor=3.0,           # mm above the page below which mono never digs
    min_opening=40,      # grid points: smaller patches of "air" on the skin are not openings
    min_dug=300,         # mm3: smaller dug pockets are dropped
    # shadow
    shadow=0,
    dark_margin=0.05,    # selfshadow's dark threshold (0.15 there; 0.05 is the safe one of round 1's review)
    # clean
    open=0,              # 1: what was dug loses parts thinner than 3 grid points
    smooth=0.8,          # grid points (mm): blur of the dug region's edge
)


def stereo_step(name, hull, S, log):
    """Returns the field after stereo, where stereo judged (bool grid), and a few numbers."""
    scom, srun, sfuse = lib.track("stereo", "common", "run", "fuse")
    scan = scom.Scan(name, "noisy")  # depth is searched inside the 8% hull, as in round 1
    depths, scores = srun.depth_maps(scan, "noisy", log=log)
    extra = srun.depth_maps.extra
    sizes = [int(x) for x in str(S["sizes"]).split(",")]
    k = (int(S["window"]),) * 2
    gated, on_px, full_px, kept_px = [], 0, 0, 0
    for i in range(scan.n):
        on = np.isfinite(scan.hull_range(i)[0]).astype(np.float32)
        size = extra[i][2].astype(np.float32)
        full = (np.isin(size, sizes) & (scores[i] > S["full_score"])).astype(np.float32)
        # share of the object's pixels nearby that matched; a window mostly off the object counts as `on_least` on
        # it, or a thin matched edge along the outline would pass as a fully matched region
        local = cv2.blur(full, k) / np.maximum(cv2.blur(on, k), max(S["on_least"], 1e-3))
        region = local >= S["share"]
        if S["core_part"] > 0:
            # A region counts only if a fair part of it matched densely (share_core). A textured face does all
            # over; the patches that pass on a plain object (edges, glare, noise) are thin and do not.
            count, lab = cv2.connectedComponents(region.astype(np.uint8), connectivity=8)
            area = np.bincount(lab.ravel(), minlength=count)
            dense = np.bincount(lab.ravel(), weights=(local >= S["share_core"]).ravel(), minlength=count)
            good = dense >= S["core_part"] * area
            good[0] = False
            region = good[lab]
        keep = region & np.isin(size, sizes) & (scores[i] > S["full_score"])
        gated.append(np.where(keep, depths[i], np.nan))
        on_px, full_px, kept_px = on_px + on.sum(), full_px + full.sum(), kept_px + keep.sum()
    info = dict(full_size_match_share=round(float(full_px / on_px), 3), gated_share=round(float(kept_px / on_px), 3))
    kept = sfuse.confirm(scan, gated, scores)
    info["confirmed_share"] = round(float(sum(np.isfinite(d).sum() for d in kept) / on_px), 3)
    scan.hull = hull  # the vote is on the starting hull's grid
    mean, n = sfuse.vote(scan, kept)
    h = hull["field"]
    judged = n >= S["min_views"]
    if S["region"] > 0:
        # The gate once more, on the grid: stereo rules a grid point only where it judged a fair share of the
        # hull's points round it. Lone islands of matches on a plain surface then carve nothing and stop nothing.
        inside = (h > -2.0).astype(np.float32)
        size = int(S["region"])
        local = ndimage.uniform_filter((judged & (h > -2.0)).astype(np.float32), size) / \
            np.maximum(ndimage.uniform_filter(inside, size), 1e-3)
        info["judged_before_region_gate"] = round(float((judged & (h > 0)).sum() / max((h > 0).sum(), 1)), 3)
        judged &= local >= S["region_share"]
    field = np.where(judged, np.minimum(h, np.nan_to_num(mean, nan=99)), h)
    if S["fill"] and judged.any():  # only near what stereo ruled on: elsewhere mono has the say
        near = ndimage.binary_dilation(judged, iterations=8)
        field = sfuse.relax(field, ~judged & (h >= sfuse.TRUNC) & near)
    field = np.minimum(field, -np.meshgrid(*hull["axes"], indexing="ij")[2]).astype(np.float32)
    info["judged_share"] = round(float((judged & (h > 0)).sum() / max((h > 0).sum(), 1)), 3)
    return field, judged, info


def small_parts_off(mask, least, connect=3):
    """mask without its connected parts smaller than `least` grid points."""
    lab, n = ndimage.label(mask, ndimage.generate_binary_structure(3, connect))
    if n == 0:
        return mask
    return mask & (np.bincount(lab.ravel(), minlength=n + 1) >= least)[lab]


def bounds(field, air, judged, axes, S):
    """Where a guess (mono, shadow) may dig: not where stereo judged, not within `wall` of confirmed skin, not
    within `floor` of the page. air: the grid points the guess calls empty. Returns allowed (bool grid)."""
    solid = field > 0
    skin = solid & ~ndimage.binary_erosion(solid)
    opening = small_parts_off(skin & air & ~judged, S["min_opening"])  # skin the guess would go through
    seed = skin & ~opening
    d_seed = ndimage.distance_transform_edt(~seed)
    d_open = ndimage.distance_transform_edt(~opening) if opening.any() else np.full(field.shape, 1e6)
    # a point belongs to the confirmed skin's wall when that skin is about as near as the opening is
    protected = d_seed <= np.minimum(S["wall"], d_open + 1.0)
    low = (-np.meshgrid(*axes, indexing="ij")[2]) < S["floor"]
    return ~judged & ~protected & ~low, opening


def mono_step(c, field, start, judged, axes, S, log):
    """Grid points mono calls empty (before the bounds), bool grid. start: the starting hull's field.

    Two votes: the careful one counts everywhere; the bold one only within `bold_depth` mm of the starting hull's
    skin (caps over flat tops and shallow dents), where a wrong depth cannot cost more than that."""
    mono, mfuse = lib.track("mono", "mono", "fuse")
    verts, tris = baseline.mesh_of(field, axes)
    h = dict(verts=verts, tris=tris, field=field, x=axes[0], y=axes[1], z=axes[2])
    mono.load_hull = lambda case, noisy: h  # mono starts from the field stereo left, not from a hull file
    import hashlib
    cache = mono.OUT / c.name / f"z_1_{S['mono_step']}_hull_1_8_3-2-1_drop.npz"
    mine = mono.OUT / c.name / f"combo_{hashlib.md5(field.tobytes()).hexdigest()[:12]}_{S['mono_step']}.npz"
    cache.unlink(missing_ok=True)
    if mine.exists():
        mine.rename(cache)
    depths, _ = mfuse.aligned_depths(c, True, int(S["mono_step"]), steady="drop", log=log)
    cache.rename(mine)
    moved = judged & (start - field > S["moved"])  # where stereo put the surface deeper than the hull had it
    if moved.any():
        # Never through what stereo measured: where a view's line of sight first meets skin that stereo moved,
        # mono's depth in that pixel is that skin's depth and no deeper. (Skin that stereo judged but left where
        # the hull had it is no news to mono, which was fitted to the hull; on plain objects such patches are few
        # and stopping mono at them cost the plain cup 0.05.)
        scene = mono.scene(verts, tris)
        known = ndimage.binary_dilation(moved)
        lo, hi, step = np.array([a[0] for a in axes]), np.array(field.shape) - 1, float(axes[0][1] - axes[0][0])
        for i, box, z in depths:
            skin = mono.view_geometry(c, i, box, scene, True)[2]  # depth of the first skin on each pixel's line
            centre, dirs = c.rays(i, mono.crop_pixels(box).reshape(-1, 2), True)
            at = np.clip(np.round((centre + np.nan_to_num(skin.reshape(-1, 1)) * dirs - lo) / step).astype(int), 0, hi)
            stop = np.isfinite(skin) & known[at[:, 0], at[:, 1], at[:, 2]].reshape(skin.shape)
            z[stop] = np.fmin(z[stop], skin[stop])
    votes, idx = mfuse.collect(c, True, depths, h)
    out, _ = mfuse.decide(votes, idx, h, S["trunc"], S["margin"], int(S["kmin"]), S["frac"])
    air = (out < 0) & (field > 0)
    if S["bold_depth"] > 0:
        out, _ = mfuse.decide(votes, idx, h, S["trunc"], S["bold_margin"], int(S["kmin"]), S["bold_frac"])
        air |= (out < 0) & (field > 0) & (start < S["bold_depth"])
    return air, len(depths)


def shadow_step(c, field, axes, S, log):
    """Grid points own-shadow carving proves empty (bool grid). One lamp, fixed to the page, found from the page shadow."""
    cm, selfshadow, shadow = lib.track("shading", "common", "selfshadow", "shadow")
    verts, tris = baseline.mesh_of(field, axes)
    xs, ys, lit = shadow.page_light(c, verts, tris, True)
    L, _ = shadow.light_from_shadow(verts, xs, ys, lit)
    p = dict(selfshadow.P, margin=S["dark_margin"])
    _, removed, info = selfshadow.carve(c, field, axes, L, True, p, log)
    return removed


def finish(field, judged, air, wedge, axes, S):
    """The bounds on what mono (air) and the shadow wedge may dig, and the clean-up. Returns the field and what was dug."""
    allowed, _ = bounds(field, air, judged, axes, S)
    dug = air & allowed
    if wedge is not None and dug.any():  # the proven-empty wedge counts only where mono found a hollow at all
        dug |= wedge & bounds(field, air | wedge, judged, axes, S)[0]
    if dug.any():  # what was dug must reach the outside, and be more than a speck
        outside = ndimage.binary_dilation(field <= 0)
        lab, n = ndimage.label(dug)
        size = np.bincount(lab.ravel(), minlength=n + 1)
        reach = np.zeros(n + 1, bool)
        reach[np.unique(lab[outside & dug])] = True
        dug &= ((size >= S["min_dug"]) & reach)[lab]
        dug = ndimage.binary_opening(dug) if S["open"] and dug.any() else dug  # hairs and single points off
    if dug.any():
        away = ndimage.distance_transform_edt(~dug) - ndimage.distance_transform_edt(dug)  # mm to the dug part
        away = ndimage.gaussian_filter(away, S["smooth"]) if S["smooth"] else away
        field = np.minimum(field, away).astype(np.float32)
    return field, dug


def run(name, log=print, tag="", **over):
    S = dict(DEFAULTS)
    for k, v in over.items():
        S[k] = v if isinstance(DEFAULTS[k], str) else type(DEFAULTS[k])(v)
    start = time.time()
    folder, word = lib.make_world(name, S["cameras"], log, S["lens"])
    c = lib.case_mod.load_case(folder)
    hull = lib.hulls(c, S["tolerance"] if word == "refined" else S["tolerance_page"], int(S["grow"]), int(S["thick"]), log, S["outlines"])
    axes, field = hull["axes"], hull["field"]
    if word != "refined":
        S["sizes"] = S["sizes_page"]
    info = dict(cameras=word, seconds={})
    judged = np.zeros(field.shape, bool)
    t0 = time.time()
    if S["stereo"]:
        field, judged, si = stereo_step(name, hull, S, log)
        info.update(si)
        log(f"  stereo: {si}", flush=True)
    info["seconds"]["stereo"] = round(time.time() - t0)
    after_stereo, dug, t0 = field, np.zeros(field.shape, bool), time.time()
    if S["mono"]:
        air, used = mono_step(c, field, hull["field"], judged, axes, S, log)
        wedge = shadow_step(c, field, axes, S, log) if S["shadow"] and air.any() else None
        field, dug = finish(field, judged, air, wedge, axes, S)
        info.update(mono_frames=used, mono_air_cm3=round(float(air.sum()) / 1000, 1),
                    shadow_cm3=None if wedge is None else round(float(wedge.sum()) / 1000, 1))
    info["seconds"]["mono_shadow_clean"] = round(time.time() - t0)
    info["dug_cm3"] = round(float(dug.sum()) / 1000, 1)
    verts, tris = baseline.mesh_of(field, axes)  # largest piece only
    s = lib.score(c, verts, tris)
    s.update(info, settings=S, total_seconds=round(time.time() - start),
             start_hull=lib.score(c, hull["verts"], hull["tris"]))
    out = lib.ROOT / "combo" / "results"
    out.mkdir(parents=True, exist_ok=True)
    file = out / f"{name}{'_' + tag if tag else ''}"
    np.savez_compressed(f"{file}.npz", verts=verts.astype(np.float32), tris=tris.astype(np.int32), field=field,
                        x=axes[0], y=axes[1], z=axes[2])
    open(f"{file}.json", "w").write(json.dumps(s, indent=1))
    log(f"| {name} | start hull | {lib.row(s['start_hull'])} |")
    log(f"| {name} | combo{' ' + tag if tag else ''} | {lib.row(s)} | closed {s['closed']} | dug {info['dug_cm3']} cm3 | "
        f"{s['total_seconds']} s", flush=True)
    return s


if __name__ == "__main__":
    opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    for case_name in [a for a in sys.argv[1:] if "=" not in a]:
        run(case_name, **opts)
