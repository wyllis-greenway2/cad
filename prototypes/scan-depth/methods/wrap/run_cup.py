"""The wrap idea on a body of revolution: the bench's cup (or cylinder), outside wall unrolled.
usage: run_cup.py CASE [start=hull|exact] [data=DIR] [slider_depth=.. slider_impression=.. slider_shade=.. slider_shade_all=..]

The wall is smooth in the truth, so every route should give NOTHING here: what it gives is invented relief.
 - looks "textured", "wood", "logo": paint only. This is the test of paint read as carving.
 - look "ceramic": the render tilts the shading as if a belt were embossed between 45% and 62% of the height (at
   most 0.2 mm, dimples 6 mm apart; bench/render.py band()). It is not in the truth mesh, but its formula is known,
   so the belt's relief can be compared with what a route recovers (the closest the bench has to the real mug).
start=hull: charts on hull_noisy's outer skin. start=exact: UPPER BOUND, the true cylinder of radius 38 mm.
Noisy cameras in both. The depth and shade routes have no scale of their own; slider_* give one (taken from the
relief_block run of the same look, where truth set it). Photometric stereo is in mm.
Writes WORK/cup/<case>__<start>/ charts.npz and metrics.json.
"""
import json
import sys
import time

import numpy as np

import wrap
from wrap import cv2
from case import load_case
from score import score

BROAD = 6.0


def integrate_rows(p, pitch, broad_px):
    """Height from the slope along the rows alone (round the wall): summed along each row, each row's own broad
    part taken out. Blind to anything that runs round the wall unchanged."""
    h = np.cumsum(p - p.mean(1, keepdims=True), 1) * pitch
    from scipy import ndimage
    return h - ndimage.gaussian_filter1d(h, broad_px, axis=1, mode="wrap")


def main(name, start="hull", data=None, sliders=None, assumed_elevation=45.0, tag=""):
    t0 = time.time()
    case = load_case(name if data is None else f"{data}/cases/{name}")
    out = wrap.WORK / "cup" / f"{name}{tag}__{start}"
    out.mkdir(parents=True, exist_ok=True)
    z = np.load(case.dir / "hull_noisy.npz")
    axes = [z["x"], z["y"], z["z"]]
    field = z["field"]
    heights = -axes[2]
    k = int(np.argmin(np.abs(heights - 40)))
    xs, ys = np.nonzero(field[:, :, k] > 0)
    centre = np.float64([axes[0][xs].mean(), axes[1][ys].mean()])
    top = float(case.meta["size_mm"][2]) if start == "exact" else float(heights[(field > 0).any((0, 1))].max())
    h1 = min(top, 0.93 * top) - 2
    ch = wrap.cyl_chart(field, axes, centre if start == "hull" else [105, 148], 4, h1, radius=38.0 if start == "exact" and "cup" in name else (30.0 if start == "exact" else None))
    metrics = dict(case=name, start=start, centre=centre.tolist(), chart=list(ch.P.shape[:2]))
    cut = 0.0
    if start == "hull":  # where does the real wall lie under the carve's skin? (see wrap.sweep_offset)
        cut, curve = wrap.sweep_offset(case, ch, np.arange(-1.5, 1.51, 0.25))
        if not -1.5 < cut < 1.5:
            cut = 0.0
        metrics["sweep_mm_inside_skin"] = round(cut, 3)
        rad = lambda c: float(np.median(np.hypot(c.P[..., 0] - 105, c.P[..., 1] - 148)))
        metrics["radius_before_after_true"] = [round(rad(ch), 2), round(rad(wrap.moved(ch, cut)), 2), 38.0 if "cup" in name else 30.0]
        ch = wrap.moved(ch, cut)
        print("sweep", cut, metrics["radius_before_after_true"], f"{time.time() - t0:.0f} s", flush=True)
    stack, facing = wrap.gather(case, ch, noisy=True)
    shifts, peak = wrap.align(ch, stack, facing)
    stack, facing = wrap.gather(case, ch, noisy=True, shifts=shifts)
    metrics["shift_mm_median"] = round(float(np.median(np.linalg.norm(shifts, axis=1))), 3)
    metrics["views_median"] = float(np.median((facing > 0.5).sum(0)))
    pic, filled = wrap.blend(stack, facing)
    e = int(3 / ch.pitch)
    mine = filled.copy()
    mine[:e], mine[-e:] = False, False
    truth = wrap.truth_height(case, ch)
    valid = np.isfinite(truth) & (np.abs(np.nan_to_num(truth)) < 4)
    m = mine & valid
    print(f"chart {pic.shape[1]} x {pic.shape[0]}, shift {metrics['shift_mm_median']} mm, views {metrics['views_median']}, {time.time() - t0:.0f} s", flush=True)
    hp = lambda a, mask: wrap.highpass(np.nan_to_num(a), BROAD / ch.pitch, True, mask)
    raw = {"depth": wrap.relief_depth(pic, ch, BROAD)[1], "shade": wrap.relief_shade(pic, ch, mine, BROAD),
           "shade_all": wrap.relief_shade(pic, ch, mine, BROAD, gate=False)}
    raw["depth_median"] = wrap.relief_depth(wrap.blend(stack, facing, "median")[0], ch, BROAD)[1]
    raw["depth_tiles"] = sum(wrap.relief_depth_tiles(pic, ch, t, BROAD, 6.0) for t in (32, 40, 50)) / 3
    raw["impression"] = raw["depth"] / (np.std(hp(raw["depth"], mine)[mine]) + 1e-9) + 0.5 * raw["shade"] / (np.std(raw["shade_all"][mine]) + 1e-9)
    paint = None
    if case.meta.get("turntable"):
        compass = wrap.camera_compass(case, centre)
        samples = wrap.coarse_samples(ch, stack, facing)
        Ltrue = np.float64(case.meta["light_towards_by_frame"])
        lamp = wrap.fit_lamp(samples, compass, elevation=np.radians(assumed_elevation))
        L = wrap.lamp_dirs(compass, lamp["side"], lamp["elevation"])
        flat = lambda v: v[:, :2] / np.linalg.norm(v[:, :2], axis=1, keepdims=True)
        lamp["compass_degrees_off_truth_median"] = float(np.median(np.degrees(np.arccos(np.clip((flat(L) * flat(Ltrue)).sum(1), -1, 1)))))
        lamp["true_elevation_degrees"] = float(np.degrees(np.arcsin(-Ltrue[0, 2])))
        metrics["lamp"] = lamp
        print("lamp", lamp, flush=True)
        raw["ps"], (p, q), paint, ok, gain = wrap.relief_ps(ch, stack, facing, L, lamp["ambient"], broad_mm=BROAD)
        metrics["frames_kept_for_ps"] = int((gain >= 0.7 * np.nanmedian(gain)).sum())
        p_only = wrap.relief_ps(ch, stack, facing, L, lamp["ambient"], broad_mm=BROAD, fit_q=False, lit=0.3)[1][0]
        raw["ps_rows"] = integrate_rows(p_only, ch.pitch, BROAD / ch.pitch)
        raw["ps_true_lamp"] = wrap.relief_ps(ch, stack, facing, Ltrue, 0.44, broad_mm=BROAD)[0]
        d, pp = hp(raw["depth_tiles"], mine), hp(raw["ps"], mine)
        raw["tiles_sized_by_ps"] = d * max((d * pp)[mine].sum() / ((d * d)[mine].sum() + 1e-12), 0)
    del stack, facing
    # the ceramic look's belt: its formula, less its own broad part
    belt = None
    if case.meta["look"] == "ceramic":
        import render
        on_truth = ch.P + np.nan_to_num(truth)[..., None] * ch.N  # the pattern is a formula in space: read it ON the true wall
        b = render.band(np.float32(on_truth.reshape(-1, 3)), float(case.meta["size_mm"][2])).reshape(ch.P.shape[:2])
        belt = hp(b, m)
        hh = -ch.P[..., 2] / float(case.meta["size_mm"][2])
        inbelt = m & (hh > 0.46) & (hh < 0.61)
        offbelt = m & ((hh < 0.40) | (hh > 0.67))
    sliders = sliders or {}
    rows = {}
    scored = {"start": score(case, np.float64(z["verts"]), np.int64(z["tris"]))}
    if cut:  # the wall moved in to where the sweep found it (the field grows by about 1 a mm)
        near = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
        _, row, rr = wrap.cell_of(ch, near)
        wall = (row > 0) & (row < ch.P.shape[0] - 1) & (rr > 0.6 * np.median(ch.frame[4]))
        field = np.where(wall, field - cut, field).astype(np.float32)
        ch.frame = ch.frame[:4] + (ch.frame[4] - cut,)
    v, t, _, _ = wrap.press(field, axes, [])
    scored["start_fine" + ("_wall_moved" if cut else "")] = score(case, v, t)
    for route, h in raw.items():
        hm = hp(h, m)
        metric = route.startswith("ps") or route.endswith("ps")
        s = 1.0 if metric else sliders.get(route)
        if s is None and belt is not None:  # no slider given: the one that fits the belt best (truth sets it)
            s = max(wrap.compare(hm, belt, inbelt)["scale"], 0.0)
        r = dict(raw_rms=float(np.std(hm[m])), slider=s)
        if s is not None:
            r["invented_rms_mm"] = round(float(np.std(s * hm[m])), 4)
            r["invented_p99_mm"] = round(float(np.quantile(np.abs(s * hm[m]), 0.99)), 4)
        if belt is not None:
            c = wrap.compare(hm, belt, inbelt, metric)
            r.update(belt_corr=c["corr"], belt_amp=c["amp"], belt_true_rms=round(float(np.std(belt[inbelt])), 4),
                     rms_in_belt=float(np.std(hm[inbelt])), rms_off_belt=float(np.std(hm[offbelt])))
            if s is not None:
                r["off_belt_rms_mm"] = round(float(np.std(s * hm[offbelt])), 4)
        if s is not None and start == "hull" and route in ("depth", "depth_tiles", "impression", "shade_all", "ps", "ps_rows", "tiles_sized_by_ps"):
            v, t, _, _ = wrap.press(field, axes, [(ch, s * hp(h, mine) * mine)])
            scored["pressed " + route] = score(case, v, t)
        rows[route] = r
    metrics["routes"] = rows
    metrics["score"] = {k: dict(volume_overlap=s["volume_overlap"], to_truth_mm=s["to_truth_mm"], from_truth_mm=s["from_truth_mm"]) for k, s in scored.items()}
    (out / "metrics.json").write_text(json.dumps(metrics, indent=1))
    save = {"pic": np.uint8(np.clip(pic, 0, 255)), "mask": m}
    if belt is not None:
        save["belt"] = np.float32(belt)
    if paint is not None:
        save["paint"] = np.float32(paint)
    for route, h in raw.items():
        save[route] = np.float32(hp(h, m))
    np.savez_compressed(out / "charts.npz", **save)
    print(json.dumps(metrics, indent=1))
    print(f"done in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    opt = dict(a.split("=") for a in sys.argv[2:])
    main(sys.argv[1], opt.get("start", "hull"), opt.get("data"),
         {k[7:]: float(v) for k, v in opt.items() if k.startswith("slider_")}, float(opt.get("elevation", 45)), opt.get("tag", ""))
