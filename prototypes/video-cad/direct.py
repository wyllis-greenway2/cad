"""The direct path: a CAD recipe straight from what the cameras saw, no mesh in between.

usage: direct.py OUT [NAME...]      (OUT as rig.py made it: OUT/NAME/work is the scanner's own folder)
  writes OUT/NAME/direct.json   a Recipe of app/src/meshcad/compiler/types.ts (kind "revolve" or "prism") in the
                                frame of work/model.stl, from the scanner's own cutouts and cameras; with how it fits
         OUT/NAME/direct.stl    that recipe as a mesh (model.stl frame), for scoring
         OUT/NAME/direct_true.json, direct_true.stl   the same from the TRUE outlines and cameras (the ceiling)
         OUT/direct_scores.json and a table: every run against the truth, with score.py's measure
env: RUNS = which runs, of pipe (cutouts + tracked cameras), true (true outlines + true cameras), fixed (pipe with
     the two corrections of README.md), poses (true outlines + tracked cameras), masks (cutouts + true cameras);
     default "pipe,fixed,true". JOBS = parts worked at once (default 3).

For each part both families are fitted (revolve.py, prism.py, settled by gn.py) and the one whose outlines agree
best with the pictures is kept; when neither agrees, the answer is "free" and no recipe is given.
"""
import json
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gn  # noqa: E402
import lib  # noqa: E402
import pagescale  # noqa: E402
import prism  # noqa: E402
import revolve  # noqa: E402

# How far the scanner's cutouts reach beyond the true outline above the part's foot, pixels of the 720 frame:
# measured on the twelve rendered parts (bias.py, middle value 0.43). A number of this rig, not of real videos.
CUTOUT_GROWTH = 0.4

BUDGET = float(os.environ.get("BUDGET", 90))  # seconds the pulled family may take on one part before it stops trying

RUNS = {  # name: (outlines, cameras, corrected)
    "pipe": ("pipe", "tracked", False),
    "fixed": ("pipe", "tracked", True),
    "true": ("true", "true", False),
    "poses": ("true", "tracked", False),
    "masks": ("pipe", "true", False),
}


def fit_turned(views, F, axes, box, floor, tol, log):
    c, wander, roundness = revolve.axis_from_hull(F, axes)
    log(f"  turned: axis at {c.round(2)}, level cuts' middles wander {wander:.2f} mm, roundness {roundness:.3f}")
    rmax = max(box[1] - box[0], box[3] - box[2]) / 2 + 5
    hs, med, cams = revolve.dense_profile(views, c[0], c[1], box[4], rmax, floor)
    pts, hard, guessed = revolve.clean(hs, med, cams, rmax, tol, log)
    if len(pts) < 3 or pts[:, 0].max() < 1:
        return None
    corners, sides = revolve.chain_of(pts, hard, tol)
    if len(corners) > 40:
        return None  # a profile that is all small pieces is not a turned part read well
    m = revolve.Turned(corners, sides, c[0], c[1])
    th, st = gn.refine(m, m.theta0, views, floor, rounds=6)
    c2, s2 = revolve.tidy(m.corners(th), [(b, k) for b, (_, k) in zip(m.bulges(th), sides)], 0.4 * tol)
    m = revolve.Turned(c2, s2, th[0], th[1])
    th, st = gn.refine(m, m.theta0, views, floor, rounds=3)
    fit = gn.misfit(m, th, views, floor)
    log(f"  turned: {len(c2)} corners, left over {st['rms']:.3f} mm, outlines {fit}")
    return {"model": m, "theta": th, "fit": fit, "rms": st["rms"], "guessed": guessed,
            "hints": {"wander": wander, "roundness": roundness}}


def fit_pulled(views, hulls, axes, floor, tol, log, fits):
    gx, gy = np.meshgrid(axes[0], axes[1], indexing="ij")
    inside = (hulls[-1] > 0).any(2)
    origin = np.array([gx[inside].mean(), gy[inside].mean()])
    worst = lambda f: max(f["model_to_seen"], f["seen_to_model"])

    def settle(raw, rounds, passes=1):
        m = prism.Pulled(raw, origin, tol=tol if rounds > 4 else 0.15)
        if len(m.theta0) > 120:
            return None  # an outline that is all small pieces is not a pulled part read well
        th, st = gn.refine(m, m.theta0, views, floor, rounds=rounds)
        for _ in range(passes):
            raw = prism.tidy(m.raw(th), tol / 2)
            if not raw:
                return None
            m = prism.Pulled(raw, origin, tol=0.15)
            th, st = gn.refine(m, m.theta0, views, floor, rounds=4)
        return m, th, st, gn.misfit(m, th, views, floor)

    # two readings of the hull: the stretches of height where its cut stays the same, and (when that gives no
    # part that fits) a base and a top
    best = None
    began = time.time()
    late = lambda: time.time() - began > BUDGET  # a part that is not pulled can cost many tries: they stop here
    for F in hulls:
        for read in (prism.start, prism.peel):
            if late():
                break
            slabs = read(F, axes, floor, tol, log)
            if slabs is None or len(slabs) > 6:
                continue  # no slab at all, or a shape that changes all the way up
            got = pulled_from(slabs, settle, worst, log, late)
            if got is not None and (best is None or worst(got[3]) < worst(best[3])):
                best = got
            if best is not None and fits(best[3]):
                break
        if best is not None and fits(best[3]):
            break
    if best is None:
        return None
    m, th, st, fit = best
    log(f"  pulled: {len(m.slabs)} slabs, {len(th)} numbers, left over {st['rms']:.3f} mm, outlines {fit}")
    return {"model": m, "theta": th, "fit": fit, "rms": st["rms"], "guessed": []}


def pulled_from(slabs, settle, worst, log, late):
    best = settle(slabs, 6, 2)
    if best is None:
        return None
    # The hull's flat walls bulge, and a bulge can be read as a shallow arc. The plain part is tried: every arc
    # under 3 mm high made straight; kept when the outlines agree as well.
    raw = best[0].raw(best[1])
    low = lambda c, b, k: b[k] != 0 and abs(b[k]) * np.linalg.norm(c[(k + 1) % len(c)] - c[k]) < 3.0
    if any(l[0] == "poly" and any(low(l[1], l[2], k) for k in range(len(l[1]))) for _, _, loops in raw for l in loops):
        straight = [(z0, z1, [l if l[0] == "ring" else ("poly", l[1], [0.0 if low(l[1], l[2], k) else l[2][k] for k in range(len(l[1]))], l[3])
                              for l in loops]) for z0, z1, loops in raw]
        got = settle(straight, 4)
        if got is not None and worst(got[3]) <= worst(best[3]) + 0.03:
            log(f"    shallow arcs made straight: outlines {worst(best[3]):.3f} -> {worst(got[3]):.3f} mm")
            best = got
    # Between two slabs the hull holds a fill no outline can see through, and a stretch of it can pass for a slab
    # of its own. So for each pair of neighbours the plainer part is tried: one slab through both heights, with
    # the upper one's outline (or the lower one's); it is kept when the outlines agree as well as before.
    again = True
    while again and len(best[0].slabs) > 1 and not late():
        again = False
        raw = best[0].raw(best[1])
        for i in range(len(raw) - 1):
            for keep in (i + 1, i):
                got = settle(raw[:i] + [(raw[i][0], raw[i + 1][1], raw[keep][2])] + raw[i + 2:], 4)
                if got is not None and worst(got[3]) <= worst(best[3]) + 0.03:
                    log(f"    slabs {i} and {i + 1} made one (outline of {keep}): outlines {worst(best[3]):.3f} -> {worst(got[3]):.3f} mm")
                    best, again = got, True
                    break
            if again:
                break
    return best


def fit_part(d, outlines, poses, corrected, log):
    info = lib.load_part(d)
    fix = {}
    if corrected:
        page = pagescale.estimate(d)
        fix = {"scale": page["scale"] if page else 1.0, "shrink": CUTOUT_GROWTH}
        log(f"  corrections: page scale {fix['scale']:.4f} (read from the sheet's edges), cutouts taken in by {CUTOUT_GROWTH} pixels")
    views = lib.load_views(d, outlines, poses, **fix)
    noisy = outlines == "pipe"
    # the scanner's cutouts lose the foot of the part (2 to 5 pixels of it, README.md): below `floor` they have no say
    floor = 5.0 if noisy else 0.0
    tol = 0.6 if noisy else 0.3
    box = lib.hull_box(views)
    if box is None:
        return {"family": "free", "recipe": None, "why": "nothing"}, info
    axes = [np.arange(box[0], box[1], 1.0), np.arange(box[2], box[3], 1.0), np.arange(floor + 0.5, box[4], 1.0)]
    # No vote at all: a wall or a web is cut by the few cameras that look along it, and a vote outvotes just those.
    # But one bad cutout then cuts a piece off; so the hull that forgives each point one view is kept beside it.
    F, F1 = lib.hull_field(views, axes, worst=1, every=True)
    log(f"  hull {F.shape}, box {np.round(box, 1)}")
    found = {}
    # A family fits when its outlines lie on the seen ones both ways. On perfect outlines the mean distance reads
    # about 0.2 mm when it does (a quarter pixel) and 0.45 is asked. The scanner's cutouts have local faults of many
    # pixels (filled inner corners, a lost foot), which a mean cannot tell from a missing feature; there the middle
    # distance must be small and no more than a seventh of either outline may lie far (5 pixels) from the other.
    # These limits are set on the twelve parts of this rig.
    limit = 0.95 if noisy else 0.45
    worst = lambda r: max(r["fit"]["model_to_seen"], r["fit"]["seen_to_model"])
    if noisy:
        fits = lambda f: f["middle"] <= 0.8 and f["model_far"] <= 0.14 and f["seen_far"] <= 0.14
    else:
        fits = lambda f: max(f["model_to_seen"], f["seen_to_model"]) <= limit
    for name, run in (("revolve", lambda: fit_turned(views, F1 if noisy else F, axes, box, floor, tol, log)),
                      ("prism", lambda: fit_pulled(views, [F, F1] if noisy else [F], axes, floor, tol, log, fits))):
        # (a six-sided nut's cuts read 0.992 round, a disc's 0.999 and more)
        if name == "prism" and found["revolve"] is not None and fits(found["revolve"]["fit"]) \
                and found["revolve"]["hints"]["roundness"] > 0.996:
            log("  prism: not tried (round level cuts and the turned reading fits well)")
            found[name] = None
            continue
        try:
            began = time.time()
            found[name] = run()
            log(f"  {name}: {time.time() - began:.1f} s")
        except Exception as e:  # noqa: BLE001  a family that cannot be built is a family that does not fit
            log(f"  {name}: failed ({type(e).__name__}: {e})")
            found[name] = None
    # a family fits when its outlines lie on the seen ones both ways; the measure itself reads about 0.2 mm on
    # perfect outlines (a quarter pixel) and about 0.5 mm on the scanner's
    ok = {k: r for k, r in found.items() if r is not None and fits(r["fit"])}
    out = {"fits": {k: (None if r is None else {**r["fit"], "left_over_mm": r["rms"]}) for k, r in found.items()},
           "limit_mm": limit, "outlines": outlines, "cameras": poses, "corrections": fix}
    if not ok:
        # no recipe is given; the nearest reading is kept apart, for whoever wants to see how near it was
        near = min((r for r in found.values() if r is not None), key=worst, default=None)
        out.update({"family": "free", "recipe": None,
                    "nearest": None if near is None else near["model"].recipe(near["theta"], np.array(info["scan_middle"]))})
        return out, info
    # a turned part is also a stack of round slabs: the turned reading is kept unless the pulled one is clearly better
    pick = "revolve" if "revolve" in ok and ("prism" not in ok or worst(ok["revolve"]) <= worst(ok["prism"]) + 0.05) else "prism"
    r = ok[pick]
    out.update({"family": pick, "recipe": r["model"].recipe(r["theta"], np.array(info["scan_middle"])),
                "guessed": r["guessed"],
                "notes": ["inside-guessed"] + (["ends-flat"] if any(g[2] == "flat" for g in r["guessed"]) else [])})
    return out, info


def run_part(args):
    out_dir, name, runs = args
    d = os.path.join(out_dir, name)
    lines, scores = [], {}

    def log(s):
        lines.append(s)
        if os.environ.get("LOUD"):
            print(s, flush=True)

    for run in runs:
        outlines, poses, corrected = RUNS[run]
        start = time.time()
        log(f"{name} [{run}]")
        res, info = fit_part(d, outlines, poses, corrected, log)
        res["seconds"] = round(time.time() - start, 1)
        tag = {"pipe": "direct", "true": "direct_true"}.get(run, "direct_" + run)
        if res["recipe"] is not None:
            verts, tris = lib.recipe_mesh(res["recipe"], info["scan_middle"])
            faces = lib.write_stl_model(os.path.join(d, tag + ".stl"), verts, tris, info["scan_middle"])
            res["score"] = lib.score_faces(faces, info)
        elif res.get("nearest") is not None:
            verts, tris = lib.recipe_mesh(res["nearest"], info["scan_middle"])
            faces = lib.write_stl_model(os.path.join(d, tag + "_nearest.stl"), verts, tris, info["scan_middle"])
            res["nearest_score"] = lib.score_faces(faces, info)
            res["nearest_family"] = res["nearest"]["kind"]
        with open(os.path.join(d, tag + ".json"), "w") as f:
            json.dump(res, f, indent=1)
        scores[run] = {k: res.get(k) for k in ("family", "score", "fits", "seconds", "guessed", "nearest_family", "nearest_score")}
        s = res.get("score")
        log(f"{name} [{run}] {res['family']} in {res['seconds']} s" + (
            f": to truth {s['model_to_truth']['mean']:.2f}/{s['model_to_truth']['p95']:.2f}, from truth "
            f"{s['truth_to_model']['mean']:.2f}/{s['truth_to_model']['p95']:.2f}, size {s['size_error']}, volume {s['volume_ratio']:.3f}"
            if s else ""))
    with open(os.path.join(d, "direct.log"), "w") as f:
        f.write("\n".join(lines) + "\n")
    return name, scores, lines[-len(runs):] if not os.environ.get("LOUD") else []


def table(out_dir, scores, runs):
    scan = {}
    path = os.path.join(out_dir, "scores.json")
    if os.path.exists(path):
        scan = json.load(open(path))
    def cell(s):
        fit = s.get("after_rigid_fit")
        shape = f"{(fit['model_to_truth']['mean'] + fit['truth_to_model']['mean']) / 2:5.2f}" if fit else "     "
        return (f"{s['model_to_truth']['mean']:5.2f}/{s['model_to_truth']['p95']:5.2f} {s['truth_to_model']['mean']:5.2f}/{s['truth_to_model']['p95']:5.2f} "
                f"{s['size_error'][0]:+5.1f}{s['size_error'][1]:+5.1f}{s['size_error'][2]:+5.1f} {s['volume_ratio']:4.2f} {shape}")
    width = len(cell({"model_to_truth": {"mean": 0, "p95": 0}, "truth_to_model": {"mean": 0, "p95": 0}, "size_error": [0, 0, 0], "volume_ratio": 1}))
    print("mm: model to truth mean/p95, truth to model mean/p95, size error x y z, volume ratio, shape alone (mean both ways after a best rigid move)")
    print("a family in brackets: the answer was free (no recipe); the numbers are those of the nearest reading, kept apart")
    print(f"{'part':8s} {'truth':7s}| {'scanner model.stl':{width}s} | " + " | ".join(f"{'direct, ' + r:{width + 8}s}" for r in runs))
    for name, by_run in scores.items():
        row = f"{name:8s} {scan.get(name, {}).get('family', ''):7s}| "
        row += (cell(scan[name]) if name in scan and not scan[name].get("failed") else " " * width) + " | "
        cells = []
        for r in runs:
            s = by_run.get(r)
            if s is None:
                cells.append(" " * (width + 8))
            elif s["score"] is None and s.get("nearest_score"):
                cells.append(f"{'(' + s['nearest_family'][:5] + ')':8s}{cell(s['nearest_score'])}")
            elif s["score"] is None:
                cells.append(f"{'free':8s}{'(no recipe)':{width}s}")
            else:
                cells.append(f"{s['family']:8s}{cell(s['score'])}")
        print(row + " | ".join(cells))


def main(out_dir, names):
    runs = [r for r in os.environ.get("RUNS", "pipe,fixed,true").split(",") if r in RUNS]
    names = names or sorted(n for n in os.listdir(out_dir) if os.path.exists(os.path.join(out_dir, n, "work", "model.stl")))
    jobs = int(os.environ.get("JOBS", 3))
    path = os.path.join(out_dir, "direct_scores.json")
    scores = json.load(open(path)) if os.path.exists(path) else {}
    work = [(out_dir, n, runs) for n in names] if not os.environ.get("TABLE") else []  # TABLE=1: only print what was kept
    if jobs > 1 and len(work) > 1:
        from multiprocessing import Pool
        with Pool(jobs) as pool:
            results = pool.imap(run_part, work)
            results = list(results)
    else:
        results = [run_part(w) for w in work]
    for name, s, lines in results:
        scores.setdefault(name, {}).update(s)
        for line in lines:
            print(line)
    with open(path, "w") as f:
        json.dump(scores, f, indent=1)
    table(out_dir, {n: scores[n] for n in names}, runs)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
