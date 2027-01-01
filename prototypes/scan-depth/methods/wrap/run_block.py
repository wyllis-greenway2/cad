"""The wrap idea on the bench's relief_block (truth known).  usage: run_block.py CASE [start=hull|box] [data=DIR]

start=hull   charts on hull_noisy (carved by the bench from TRUE outlines with the noisy cameras): what a fair
             method has. The top face is also tried as a flat plane whose height is found by a sweep (see sweep()).
start=box    UPPER BOUND: charts on the truth's base shape without its relief (the plain 80 x 60 x 40 block).
Cameras are the noisy ones in both. Frames, K, dist and meta.turntable are read; nothing else of the truth goes in.
Writes WORK/block/<case>__<start>/: charts.npz (pictures, relief maps, truth maps), metrics.json.
"""
import json
import sys
import time

import numpy as np
from scipy import ndimage

import wrap
from wrap import cv2
from case import load_case
from score import score
import shapes

FACES = ("top", "side-b", "side+b", "side-a", "side+a")  # side-b is the face y = -30 with relief, if the box lies as made
BROAD = 6.0  # mm: what is broader than this belongs to the carve, not to the relief


def box_field(axes):
    pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    return shapes.box(pts, (-40, -30, 0), (40, 30, 40)).reshape([len(a) for a in axes]).astype(np.float32)


def sweep(case, field, axes, face, lo=-2.0, hi=12.0, step=0.5):
    """A near-flat face: how far under the model's skin does a plane lie on which the frames agree best?
    (Outlines leave a cap of several mm on a flat top; a picture laid on the cap is smeared.) For each trial plane
    the frames are laid on it at 0.5 mm a cell and the spread of their fine brightness over the frames is measured."""
    o, eu, ev, n, wu, wv = face
    best = []
    for d in np.arange(lo, hi + 1e-6, step):
        ch = wrap.plane_chart(field, axes, o - d * n, eu, ev, n, wu, wv, pitch=0.5, flat=True)
        stack, facing = wrap.gather(case, ch, noisy=True)
        w = wrap.weights(facing, 2.0, 0.55)
        g = np.log(stack.astype(np.float32) @ np.float32([0.114, 0.587, 0.299]) + 8)
        g = g - np.stack([wrap.blur(x, 3) for x in g])
        mean = (w * g).sum(0) / np.maximum(w.sum(0), 1e-9)
        var = (w * (g - mean) ** 2).sum(0) / np.maximum(w.sum(0), 1e-9)
        m = (w > 0).sum(0) >= 4
        m[:6], m[-6:], m[:, :6], m[:, -6:] = False, False, False, False
        best.append((float(var[m].mean() / (np.var(mean[m]) + 1e-9)), float(d)))
    return min(best)[1], [(v, d) for v, d in best]


def groove_shift(rec, true, coord, window, reach=3.0, step=0.1):
    """How far (mm) the recovered map's groove lies from the true one: both maps are averaged along the groove into
    a profile across it (cells binned by `coord`, the world coordinate across the groove), and the recovered
    profile is slid over the true one."""
    if window.sum() < 200:
        return float("nan"), float("nan")
    bins = np.round((coord[window] - coord[window].min()) / step).astype(int)
    count = np.bincount(bins)
    pr, pt = np.bincount(bins, rec[window]) / np.maximum(count, 1), np.bincount(bins, true[window]) / np.maximum(count, 1)
    pr, pt = pr - pr.mean(), pt - pt.mean()
    k = int(reach / step)
    c = np.array([np.sum(pr[max(0, s):len(pr) + min(0, s)] * pt[max(0, -s):len(pt) + min(0, -s)]) for s in range(-k, k + 1)])
    c /= np.sqrt((pr ** 2).sum() * (pt ** 2).sum()) + 1e-12
    b = int(c.argmax())
    return (b - k) * step, float(c[b])


def main(name, start="hull", data=None):
    t0 = time.time()
    case = load_case(name if data is None else f"{data}/cases/{name}")
    out = wrap.WORK / "block" / f"{name}__{start}"
    out.mkdir(parents=True, exist_ok=True)
    z = np.load(case.dir / "hull_noisy.npz")
    axes = [z["x"], z["y"], z["z"]]
    field = z["field"] if start == "hull" else box_field(axes)
    faces, top = wrap.box_faces(field, axes)
    centre = np.float64([105, 148])
    metrics = dict(case=name, start=start, faces={}, notes={})
    charts, pics, stacks, raws, truths, own, masks = {}, {}, {}, {}, {}, {}, {}
    cuts = []
    # hull: each face is first swept for the flat plane the frames agree on; the model is cut to those planes and
    # the charts are laid on the cut model's faces (these are pressed). The two relief faces are also tried on the
    # carve's skin as it is ("_skin").
    todo = [(f, False, faces[f]) for f in FACES]
    field0 = field
    if start == "hull":
        pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
        found = {}
        for f in FACES:
            d, curve = sweep(case, field0, axes, faces[f])
            # a face with nothing on it gives no answer: the least spread then sits at the end of the range
            found[f] = d if curve[0][1] < d < curve[-1][1] else None
            metrics["notes"]["sweep_mm_under_skin " + f] = d if found[f] is not None else f"none found (least at the range's end, {d})"
        good = [found[f] for f in FACES[1:] if found[f] is not None]
        for f in FACES:
            o, eu, ev, n, wu, wv = faces[f]
            d = found[f]
            if d is None:  # a side takes the other sides' middle value (the carve swells evenly); the top stays
                d = float(np.median(good)) if f != "top" and good else 0.0
            cuts.append((o - d * n, n))
            field = np.minimum(field, -((pts - (o - d * n)) @ n)).astype(np.float32)
        flat_faces, _ = wrap.box_faces(field, axes)
        todo = [(f, True, flat_faces[f]) for f in FACES] + [("top", False, faces["top"]), ("side-b", False, faces["side-b"])]
        print("sweeps", metrics["notes"], f"{time.time() - t0:.0f} s", flush=True)
    for fname, flat, (o, eu, ev, n, wu, wv) in todo:
        key = fname + ("_skin" if start == "hull" and not flat else "")
        ch = wrap.plane_chart(field0, axes, o, eu, ev, n, wu, wv, flat=flat, name=key)
        stack, facing = wrap.gather(case, ch, noisy=True)
        shifts, peak = wrap.align(ch, stack, facing)
        stack, facing = wrap.gather(case, ch, noisy=True, shifts=shifts)
        pic, filled = wrap.blend(stack, facing)
        e = int(3 / ch.pitch)
        mine = filled.copy()  # the method's own idea of the face: the chart less 3 mm round its edge
        mine[:e], mine[-e:], mine[:, :e], mine[:, -e:] = False, False, False, False
        truth = wrap.truth_height(case, ch)
        valid = np.isfinite(truth)
        valid &= np.abs(truth - np.median(truth[valid])) < 6
        truth = np.where(valid, truth, np.nan)
        m = mine & (ndimage.binary_erosion(valid, iterations=int(2.5 / ch.pitch)))
        raw = {"depth": wrap.relief_depth(pic, ch, BROAD)[1], "shade": wrap.relief_shade(pic, ch, mine, BROAD),
               "shade_all": wrap.relief_shade(pic, ch, mine, BROAD, gate=False)}
        if fname in ("top", "side-b"):
            raw["depth_median"] = wrap.relief_depth(wrap.blend(stack, facing, "median")[0], ch, BROAD)[1]
        charts[key], pics[key], raws[key], truths[key], own[key], masks[key] = ch, pic, raw, truth, mine, m
        if case.meta.get("turntable"):
            stacks[key] = (stack, facing)
        metrics["faces"][key] = dict(shift_mm_median=round(float(np.median(np.linalg.norm(shifts, axis=1))), 3),
                                     views_median=float(np.median((facing > 0.5).sum(0))))
        print(f"{key}: chart {pic.shape[1]} x {pic.shape[0]}, shift median {metrics['faces'][key]['shift_mm_median']} mm, {time.time() - t0:.0f} s", flush=True)

    # photometric stereo, where the light turns: the lamp is found from the coarse shading of all five faces
    if case.meta.get("turntable"):
        compass = wrap.camera_compass(case, centre)
        samples = []
        for f in FACES:
            samples += wrap.coarse_samples(charts[f], *stacks[f])
        lamp = wrap.fit_lamp(samples, compass, one_paint=True)  # one paint: else the lamp's height cannot be found on a box
        L = wrap.lamp_dirs(compass, lamp["side"], lamp["elevation"])
        Ltrue = np.float64(case.meta["light_towards_by_frame"])
        off = np.degrees(np.arccos(np.clip((L * Ltrue).sum(1), -1, 1)))
        lamp["degrees_off_truth_median"], lamp["degrees_off_truth_max"] = float(np.median(off)), float(off.max())
        metrics["notes"]["lamp"] = lamp
        print("lamp", lamp, flush=True)
        for key in charts:
            st, fa = stacks[key]
            raws[key]["ps"], _, paint, _, _ = wrap.relief_ps(charts[key], st, fa, L, lamp["ambient"], broad_mm=BROAD)
            raws[key]["ps_true_lamp"] = wrap.relief_ps(charts[key], st, fa, Ltrue, 0.44, broad_mm=BROAD)[0]
            pics[key + "/paint"] = paint
        stacks.clear()

    hp = lambda a, mask, ch: wrap.highpass(np.nan_to_num(a), BROAD / ch.pitch, False, mask)
    for key, raw in raws.items():  # the Impression tool's mix: the model's shape plus half the gated fine shade
        raw["impression"] = raw["depth"] / (np.std(hp(raw["depth"], own[key], charts[key])[own[key]]) + 1e-9) + 0.5 * raw["shade"] / (np.std(raw["shade_all"][own[key]]) + 1e-9)
        if "ps" in raw:  # a mix: the depth model's shape at the size photometric stereo measured
            d, p = hp(raw["depth"], own[key], charts[key]), hp(raw["ps"], own[key], charts[key])
            raw["depth_sized_by_ps"] = d * max((d * p)[own[key]].sum() / ((d * d)[own[key]].sum() + 1e-12), 0)
    # numbers per face and route: both maps less their broad part, on the part of the face the truth has
    for key, raw in raws.items():
        ch, m = charts[key], masks[key]
        th = hp(truths[key], m, ch)
        loc = ch.P - [105, 148, 0]
        for route, h in raw.items():
            hm = hp(h, m, ch)
            r = wrap.compare(hm, th, m, metric=route.startswith("ps") or route.endswith("ps"))
            if key.startswith("top") or key.startswith("side-b"):
                coord = loc[..., 1] if key.startswith("top") else -loc[..., 2]
                gs = [groove_shift(hm * np.sign(r["scale"] or 1), th, coord, m & (np.abs(coord - pos) < 4.5) & (np.abs(loc[..., 0]) < 32))
                      for pos in ((-20, 20) if key.startswith("top") else (8, 32))]
                r["groove_shift_mm"], r["groove_corr"] = [round(g[0], 2) for g in gs], [round(g[1], 2) for g in gs]
            metrics["faces"][key][route] = r
    # pressing. One slider per route for the whole object: the scale that fits the two relief faces best (the
    # truth sets it: a person would by eye). Photometric stereo is in mm and is pressed as it comes.
    scored = {}
    import baseline
    v, t = (np.float64(z["verts"]), np.int64(z["tris"])) if start == "hull" else baseline.mesh_of(field, axes)
    scored["start"] = score(case, v, t)
    if cuts:
        v, t, _, _ = wrap.press(field0, axes, [], cuts=cuts)
        scored["faces_cut_flat"] = score(case, v, t)
    local = {}
    for route in ("none", "truth", "depth", "impression", "shade", "shade_all", "ps", "depth_sized_by_ps"):
        if route not in ("none", "truth") and route not in raws["top"]:
            continue
        maps = {k: (0 * truths[k] if route == "none" else hp(truths[k] if route == "truth" else raws[k][route], own[k], charts[k])) for k in FACES}
        tr = {k: hp(truths[k], masks[k], charts[k]) for k in FACES}
        both = ("top", "side-b")
        slider = 1.0
        if route not in ("none", "truth", "ps", "depth_sized_by_ps"):
            slider = max(sum((maps[k] * tr[k])[masks[k]].sum() for k in both) / sum((maps[k] ** 2)[masks[k]].sum() for k in both), 0)
        if route != "none":
            pressed = [(charts[k], slider * np.nan_to_num(maps[k]) * own[k]) for k in FACES]
            v, t, _, _ = wrap.press(field0, axes, pressed, cuts=cuts)
            scored["pressed " + route] = dict(score(case, v, t), slider=float(slider))
            np.savez_compressed(out / f"mesh_{route}.npz", verts=np.float32(v), tris=np.int32(t))
        err = lambda ks: round(float(np.sqrt(np.mean(np.concatenate([(slider * maps[k] - tr[k])[masks[k]] for k in ks]) ** 2))), 3)
        local[route] = dict(relief_faces=err(both), plain_faces=err(("side+b", "side-a", "side+a")))
    metrics["score"] = scored
    metrics["height_error_rms_mm"] = local
    (out / "metrics.json").write_text(json.dumps(metrics, indent=1))
    save = {}
    for key in raws:
        save[key + "/pic"] = np.uint8(np.clip(pics[key], 0, 255))
        save[key + "/truth"] = np.float32(hp(truths[key], masks[key], charts[key]))
        save[key + "/mask"] = masks[key]
        if key + "/paint" in pics:
            save[key + "/paint"] = np.float32(pics[key + "/paint"])
        for route, h in raws[key].items():
            save[f"{key}/{route}"] = np.float32(hp(h, masks[key], charts[key]))
    np.savez_compressed(out / "charts.npz", **save)
    print(f"done in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    opt = dict(a.split("=") for a in sys.argv[2:])
    main(sys.argv[1], opt.get("start", "hull"), opt.get("data"))
