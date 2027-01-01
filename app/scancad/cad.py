"""Up to two CAD recipes for a scanned part, read from the video's cutouts and cameras (`dec_video_to_cad`).

usage: cad.py WORK        WORK: a scan's work folder after run.py ended well. Writes WORK/cad.json, whole or not at all.

The recipes are `Recipe` of app/src/meshcad/compiler/types.ts, kind "revolve" (turned) or "prism" (pulled), in the
frame of WORK/model.stl and in real millimetres. README.md says what is read and written.
"""
import json
import os
import signal
import sys
import time

import numpy as np

import fit
import pulled
import sheet
import turned
import views as pictures

# ---------- limits. Each was set on twelve rendered parts, not on real videos. ----------
FLOOR = 5.0  # mm: the cutouts lose the foot of the part; below this height they have no say
TOL = 0.6  # mm: how far a straight line or arc may stand from the points it is read from
SHRINK = 0.0  # pixels taken off every cutout; off until real scans are measured
FITS_MIDDLE = 0.85  # mm: a reading fits when the middle distance between its outlines and the seen ones is at most this
FITS_FAR = 0.14  # ... and at most this share of either outline lies far (5 pixels) from the other
ROUND = 0.996  # level cuts this round (a disc: 1; a six-sided nut: 0.992) with a turned reading that fits: pulled is not tried
TURNED_FIRST = 0.05  # mm: a turned part is also a stack of round slabs, so the turned reading leads unless the pulled one is this much nearer
FAMILY_SECONDS = 120  # the time one family may take
TOTAL_SECONDS = 180  # the time the whole program may take


class OutOfTime(Exception):
    pass


def log(text):
    print(text, flush=True)


def alarm_after(seconds):
    """Ends what is running after `seconds` by raising OutOfTime (not on Windows, which has no such alarm)."""
    if not hasattr(signal, "SIGALRM"):
        return

    def ring(*_):
        raise OutOfTime()

    signal.signal(signal.SIGALRM, ring)
    signal.setitimer(signal.ITIMER_REAL, max(seconds, 0.01) if seconds is not None else 0)


def alarm_off():
    if hasattr(signal, "SIGALRM"):
        signal.setitimer(signal.ITIMER_REAL, 0)


def worst(f):
    return max(f["model_to_seen"], f["seen_to_model"])


def fits(f):
    return f["middle"] <= FITS_MIDDLE and f["model_far"] <= FITS_FAR and f["seen_far"] <= FITS_FAR


def fit_turned(views, hull, axes, box):
    centre, wander, roundness = turned.axis_from_hull(hull, axes)
    log(f"  turned: axis at {centre.round(2)}, level cuts' middles wander {wander:.2f} mm, roundness {roundness:.3f}")
    rmax = max(box[1] - box[0], box[3] - box[2]) / 2 + 5
    hs, med, cams = turned.dense_profile(views, centre[0], centre[1], box[4], rmax, FLOOR)
    pts, hard, guessed = turned.clean(hs, med, cams, rmax, TOL, log)
    if len(pts) < 3 or pts[:, 0].max() < 1:
        return None
    corners, sides = turned.chain_of(pts, hard, TOL)
    if len(corners) > 40:
        return None  # a profile that is all small pieces is not a turned part read well
    m = turned.Turned(corners, sides, centre[0], centre[1])
    th, _ = fit.refine(m, m.theta0, views, FLOOR, rounds=6)
    c2, s2 = turned.tidy(m.corners(th), [(b, k) for b, (_, k) in zip(m.bulges(th), sides)], 0.4 * TOL)
    m = turned.Turned(c2, s2, th[0], th[1])
    th, _ = fit.refine(m, m.theta0, views, FLOOR, rounds=3)
    return {"model": m, "theta": th, "fit": fit.misfit(m, th, views, FLOOR), "guessed": guessed, "roundness": roundness}


def fit_pulled(views, hulls, axes, deadline):
    gx, gy = np.meshgrid(axes[0], axes[1], indexing="ij")
    inside = (hulls[-1] > 0).any(2)
    origin = np.array([gx[inside].mean(), gy[inside].mean()])
    late = lambda: time.time() > deadline  # a part that is not pulled can cost many tries: they stop here

    def settle(raw, rounds, passes=1):
        m = pulled.Pulled(raw, origin, tol=TOL if rounds > 4 else 0.15)
        if len(m.theta0) > 120:
            return None  # an outline that is all small pieces is not a pulled part read well
        th, _ = fit.refine(m, m.theta0, views, FLOOR, rounds=rounds)
        for _ in range(passes):
            raw = pulled.tidy(m.raw(th), TOL / 2)
            if not raw:
                return None
            m = pulled.Pulled(raw, origin, tol=0.15)
            th, _ = fit.refine(m, m.theta0, views, FLOOR, rounds=4)
        return m, th, fit.misfit(m, th, views, FLOOR)

    # two readings of the hull: the stretches of height where its cut stays the same, and (when that gives no
    # part that fits) a base and a top
    best = None
    for hull in hulls:
        for read in (pulled.start, pulled.peel):
            if late():
                break
            slabs = read(hull, axes, FLOOR, TOL, None)
            if slabs is None or len(slabs) > 6:
                continue  # no slab at all, or a shape that changes all the way up
            got = plainer(slabs, settle, late)
            if got is not None and (best is None or worst(got[2]) < worst(best[2])):
                best = got
            if best is not None and fits(best[2]):
                break
        if best is not None and fits(best[2]):
            break
    if best is None:
        return None
    return {"model": best[0], "theta": best[1], "fit": best[2], "guessed": []}


def plainer(slabs, settle, late):
    """The slabs settled, then the plainer readings tried: each is kept when the outlines agree as well as before."""
    best = settle(slabs, 6, 2)
    if best is None:
        return None
    # The hull's flat walls bulge, and a bulge can be read as a shallow arc: every arc under 3 mm high made straight.
    raw = best[0].raw(best[1])
    low = lambda c, b, k: b[k] != 0 and abs(b[k]) * np.linalg.norm(c[(k + 1) % len(c)] - c[k]) < 3.0
    if any(l[0] == "poly" and any(low(l[1], l[2], k) for k in range(len(l[1]))) for _, _, loops in raw for l in loops):
        straight = [(z0, z1, [l if l[0] == "ring" else ("poly", l[1], [0.0 if low(l[1], l[2], k) else l[2][k] for k in range(len(l[1]))], l[3])
                              for l in loops]) for z0, z1, loops in raw]
        got = settle(straight, 4)
        if got is not None and worst(got[2]) <= worst(best[2]) + 0.03:
            best = got
    # Between two slabs the hull holds a fill no outline can see through, and a stretch of it can pass for a slab
    # of its own: one slab through both heights is tried, with the upper one's outline or the lower one's.
    again = True
    while again and len(best[0].slabs) > 1 and not late():
        again = False
        raw = best[0].raw(best[1])
        for i in range(len(raw) - 1):
            for keep in (i + 1, i):
                got = settle(raw[:i] + [(raw[i][0], raw[i + 1][1], raw[keep][2])] + raw[i + 2:], 4)
                if got is not None and worst(got[2]) <= worst(best[2]) + 0.03:
                    best, again = got, True
                    break
            if again:
                break
    return best


def scanned_middle(work, scale, page_middle):
    """Where the middle of model.stl stands on the page, in real mm. model.stl is centred on the box of the scanner's
    mesh (carve.py), which mesh_world.npz holds in page coordinates."""
    v = np.load(os.path.join(work, "model", "mesh_world.npz"))["verts"]
    middle = ((v.max(0) + v.min(0)) / 2)[:2]
    return np.array(page_middle) + scale * (middle - np.array(page_middle))


def plan_of(family, got, middle):
    recipe = got["model"].recipe(got["theta"], middle)
    flat = any(g[2] == "flat" for g in got["guessed"])
    plan = {"family": family, "recipe": recipe,
            "misfit": {k: round(got["fit"][k], 4) for k in ("model_to_seen", "seen_to_model", "middle", "model_far", "seen_far")},
            "fits": bool(fits(got["fit"])), "guessed": got["guessed"],
            "notes": ["inside-guessed"] + (["ends-flat"] if flat else [])}
    json.dumps(plan, allow_nan=False)  # a reading with a number that is none is not a plan
    return plan


def read(work, out, began):
    """Fills `out` with the scale and the plans; returns the word for why there is no plan."""
    end = began + TOTAL_SECONDS
    needed = ("poses_tracked.npz", "v0.mp4", os.path.join("edges", "masks.npz"), os.path.join("model", "mesh_world.npz"))
    # (a scan where a late step found nothing is handed a rougher model, without some of these)
    if not all(os.path.exists(os.path.join(work, name)) for name in needed):
        return "nothing"
    alarm_after(end - time.time())
    long = sheet.long_side(work)
    page_middle = (sheet.WIDE / 2, long / 2)
    scale = sheet.estimate(work) or 1.0
    out["scale"] = round(scale, 5)
    log(f"page scale {scale:.4f}, sheet {sheet.WIDE:.0f} x {long:.0f}")
    views = pictures.load_views(work, scale, SHRINK, page_middle)
    box = pictures.hull_box(views)
    if box is None:
        return "nothing"
    axes = [np.arange(box[0], box[1], 1.0), np.arange(box[2], box[3], 1.0), np.arange(FLOOR + 0.5, box[4], 1.0)]
    # No vote at all: a wall or a web is cut by the few cameras that look along it, and a vote outvotes just those.
    # But one bad cutout then cuts a piece off; so the hull that forgives each point one view is kept beside it.
    hull, forgiving = pictures.hull_field(views, axes, worst=1, every=True)
    log(f"  hull {hull.shape}, box {np.round(box, 1)}")
    middle = scanned_middle(work, scale, page_middle)
    found, plans, short, broke = {}, {}, False, False
    for family in ("revolve", "prism"):
        alarm_off()
        start = time.time()
        if start >= end:
            short = True
            break
        turn = found.get("revolve")
        if family == "prism" and turn and fits(turn["fit"]) and turn["roundness"] > ROUND:
            log("  prism: not tried (round level cuts and the turned reading fits well)")
            continue
        # it stops trying a little before it is ended, so that what it has is kept
        deadline = min(start + FAMILY_SECONDS, end - 10)
        try:
            alarm_after(min(deadline + 10, end) - start)
            if family == "revolve":
                got = fit_turned(views, forgiving, axes, box)
            else:
                got = fit_pulled(views, [hull, forgiving], axes, deadline)
            if got is not None:
                found[family] = got
                plans[family] = plan_of(family, got, middle)
            log(f"  {family}: {time.time() - start:.1f} s, {'read' if family in plans else 'no reading'}")
        except OutOfTime:
            short = True
            log(f"  {family}: out of time")
        except Exception as e:  # noqa: BLE001  a family that cannot be built is left out
            broke = True
            log(f"  {family}: failed ({type(e).__name__}: {e})")
    alarm_off()
    order = sorted(plans.values(), key=lambda p: worst(p["misfit"]))
    if len(order) == 2 and worst(plans["revolve"]["misfit"]) <= worst(plans["prism"]["misfit"]) + TURNED_FIRST:
        order = [plans["revolve"], plans["prism"]]
    out["plans"] = order
    return "" if order else "time" if short else "failed" if broke else "nothing"


def main(work):
    began = time.time()
    target = os.path.join(work, "cad.json")
    if os.path.exists(target):
        os.remove(target)  # (an earlier run's answer is not this one's)
    out = {"version": 1, "scale": 1.0, "shrink": SHRINK, "seconds": 0.0, "plans": [], "why": ""}
    try:
        out["why"] = read(work, out, began)
    except OutOfTime:
        out["why"] = "time"
    except Exception as e:  # noqa: BLE001  the answer is written whatever happens
        log(f"failed ({type(e).__name__}: {e})")
        out["why"] = "failed"
    finally:
        alarm_off()
    out["seconds"] = round(time.time() - began, 1)
    with open(target + ".tmp", "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1, allow_nan=False)
    os.replace(target + ".tmp", target)
    log(f"{len(out['plans'])} plans in {out['seconds']} s{' (' + out['why'] + ')' if out['why'] else ''}")


if __name__ == "__main__":
    if len(sys.argv) != 2 or not os.path.isdir(sys.argv[1]):
        sys.exit("usage: cad.py WORK")
    main(sys.argv[1])
