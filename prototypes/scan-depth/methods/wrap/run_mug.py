"""The wrap idea on the owner's real mug: the outside wall unrolled, relief by every route, half A against half B.
usage: run_mug.py [elevation=45] [pitch=0.2]
Needs the mug track's cases (methods/mug/adapt.py): R2/cases/mug_A and mug_B, disjoint halves of the video, each
with 72 frames and the page pipeline's cameras. There is NO truth. What stands in for it:
 - the two halves share no frame; a real pattern must come out the same from both (correlation of the two maps);
 - the lower part of the wall is embossed, the upper part is plain glaze: relief there is invented
   (the table printed here splits at half height, which is too low; mug_table.py has the zones right and is the
   table in NOTES.md);
 - the pictures (the mug's own wall unrolled, and relief drawn lit; never the page).
The chart (axis, base skin) is half A's outline model for both halves, so that the two maps lie on one grid.
PRIVACY: everything is written under WORK/mug/; only pictures of the wall and of relief go to the repo.
"""
import json
import sys
import time

sys.path.insert(0, __import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "..", "mug"))
import mugc  # noqa: E402  (points the bench's data folder at R2)
import numpy as np  # noqa: E402

import wrap  # noqa: E402
from wrap import cv2  # noqa: E402
from case import load_case  # noqa: E402
from measure import frame_of  # noqa: E402
from run_cup import integrate_rows  # noqa: E402

BROAD = 6.0
opt = dict(a.split("=") for a in sys.argv[1:])
ELEV = float(opt.get("elevation", 45))
PITCH = float(opt.get("pitch", 0.2))
out = wrap.WORK / "mug"
out.mkdir(parents=True, exist_ok=True)
t0 = time.time()
hf, haxes, hv, ht = mugc.load_field(mugc.CASES / "mug_A" / "hull_noisy.npz")
centre, top, handle, radius = frame_of(hf, haxes)
ch = wrap.cyl_chart(hf, haxes, centre, 12, 0.9 * top, pitch=PITCH)
H, W = ch.P.shape[:2]
az = ch.frame[3]
hh = -ch.P[..., 2]
off = np.abs(np.angle(np.exp(1j * (az[None, :] - handle)))) * np.ones((H, 1))
body = off > np.radians(45)
lower, upper = body & (hh > 16) & (hh < 0.45 * top), body & (hh > 0.55 * top) & (hh < 0.85 * top)
caseA = load_case(str(mugc.CASES / "mug_A"))
cut, curve = wrap.sweep_offset(caseA, ch, np.arange(-1.5, 1.51, 0.25), occluder=(hv, ht))
cut = cut if -1.5 < cut < 1.5 else 0.0
ch = wrap.moved(ch, cut)  # where the frames of half A agree best (see wrap.sweep_offset)
print(f"axis {centre}, top {top:.1f} mm, radius {radius:.1f}, chart {W} x {H}; the wall lies {cut:.2f} mm inside the outline model's skin", np.round(curve, 2), flush=True)
hp = lambda a, m: wrap.highpass(np.nan_to_num(a), BROAD / ch.pitch, True, m)
maps, info = {}, {}
for half in "AB":
    case = load_case(str(mugc.CASES / f"mug_{half}"))
    v, t = mugc.load_field(mugc.CASES / f"mug_{half}" / "hull_noisy.npz")[2:]
    stack, facing = wrap.gather(case, ch, noisy=True, occluder=(v, t))
    shifts, peak = wrap.align(ch, stack, facing)
    stack, facing = wrap.gather(case, ch, noisy=True, occluder=(v, t), shifts=shifts)
    pic, filled = wrap.blend(stack, facing)
    m = filled & body
    m[:10], m[-10:] = False, False
    info[half] = dict(shift_mm_median=round(float(np.median(np.linalg.norm(shifts, axis=1))), 3), views_median=float(np.median((facing > 0.5).sum(0)[body])))
    print(half, info[half], f"{time.time() - t0:.0f} s", flush=True)
    pic = wrap.whole(pic, filled)
    raw = {"depth": wrap.relief_depth(pic, ch, BROAD)[1], "shade": wrap.relief_shade(pic, ch, m, BROAD),
           "shade_all": wrap.relief_shade(pic, ch, m, BROAD, gate=False)}
    raw["depth_boost6"] = wrap.relief_depth(pic, ch, BROAD, boost=6)[1]
    for tile in (32, 40, 50):
        raw[f"tiles{tile}"] = wrap.relief_depth_tiles(pic, ch, tile, BROAD, 6.0)
    raw["depth_tiles"] = (raw["tiles32"] + raw["tiles40"] + raw["tiles50"]) / 3
    raw["tiles_no_boost"] = wrap.relief_depth_tiles(pic, ch, 40, BROAD, 1.0)
    raw["depth_median"] = wrap.relief_depth(wrap.whole(wrap.blend(stack, facing, "median")[0], filled), ch, BROAD)[1]
    raw["impression"] = raw["depth"] / (np.std(hp(raw["depth"], m)[m]) + 1e-9) + 0.5 * raw["shade"] / (np.std(raw["shade_all"][m]) + 1e-9)
    compass = wrap.camera_compass(case, centre)
    lamp = wrap.fit_lamp(wrap.coarse_samples(ch, stack, facing), compass, elevation=np.radians(ELEV))
    info[half]["lamp"] = {k: round(float(x), 4) for k, x in lamp.items()}
    print(half, "lamp", lamp, flush=True)
    L = wrap.lamp_dirs(compass, lamp["side"], lamp["elevation"])
    raw["ps"], (p, q), paint, ok, gain = wrap.relief_ps(ch, stack, facing, L, lamp["ambient"], broad_mm=BROAD)
    info[half]["frames_kept_for_ps"] = int((gain >= 0.7 * np.nanmedian(gain)).sum())
    p_only = wrap.relief_ps(ch, stack, facing, L, lamp["ambient"], broad_mm=BROAD, fit_q=False, lit=0.3)[1][0]
    raw["ps_rows"] = integrate_rows(p_only, ch.pitch, BROAD / ch.pitch)
    del stack, facing
    maps[half] = {k: hp(x, m) for k, x in raw.items()}
    maps[half]["mask"], maps[half]["pic"], maps[half]["paint"] = m, np.uint8(np.clip(pic, 0, 255)), paint
    np.savez_compressed(out / f"charts_{half}.npz", **maps[half])

both = maps["A"]["mask"] & maps["B"]["mask"]
rows = {}
for route in ("depth", "depth_boost6", "tiles_no_boost", "tiles32", "tiles40", "tiles50", "depth_tiles", "depth_median", "impression", "shade", "shade_all", "ps", "ps_rows"):
    a, b = maps["A"][route], maps["B"][route]
    r = {}
    for band, mk in (("lower", lower & both), ("upper", upper & both)):
        x, y = a[mk] - a[mk].mean(), b[mk] - b[mk].mean()
        r[band] = dict(corr=round(float((x * y).sum() / np.sqrt((x * x).sum() * (y * y).sum())), 3), rms_A=float(x.std()), rms_B=float(y.std()),
                       shared=float(np.sqrt(max((x * y).mean(), 0))))
    rows[route] = r
# the depth model's map sized by photometric stereo (which is in mm), per half, on the embossed band
for half in "AB":
    d, p = maps[half]["depth_tiles"], maps[half]["ps"]
    mk = lower & maps[half]["mask"]
    info[half]["tiles_slider_from_ps"] = float((d * p)[mk].sum() / (d * d)[mk].sum())
    info[half]["corr_depth_ps_lower"] = float(np.corrcoef(d[mk], p[mk])[0, 1])
    info[half]["corr_shade_ps_lower"] = float(np.corrcoef(maps[half]["shade_all"][mk], p[mk])[0, 1])
    info[half]["corr_depth_shade_lower"] = float(np.corrcoef(d[mk], maps[half]["shade_all"][mk])[0, 1])
(out / "metrics.json").write_text(json.dumps(dict(info=info, routes=rows, top=top, radius=radius, handle=handle, chart=[H, W], elevation=ELEV, wall_inside_skin_mm=cut), indent=1))
print("| route | lower (embossed): A to B correlation | rms A / B | shared rms | upper (plain): correlation | rms A / B | shared rms | upper / lower rms |\n|---|---|---|---|---|---|---|---|")
for route, r in rows.items():
    lo, up = r["lower"], r["upper"]
    unit = " mm" if route.startswith("ps") else ""
    print(f"| {route} | {lo['corr']:+.2f} | {lo['rms_A']:.3g} / {lo['rms_B']:.3g}{unit} | {lo['shared']:.3g}{unit} | {up['corr']:+.2f} | {up['rms_A']:.3g} / {up['rms_B']:.3g}{unit} | {up['shared']:.3g}{unit} | {up['rms_A'] / lo['rms_A']:.2f} |")
print(json.dumps(info, indent=1))
print(f"done in {time.time() - t0:.0f} s")
