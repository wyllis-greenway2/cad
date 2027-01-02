"""What to tell the person about a scan: how the films were made, and whether the model can be relied on.

usage: notes.py bare EMPTY_PAGE_VIDEO WORKDIR            writes WORKDIR/notes_bare.json (a few seconds: the empty page only)
       notes.py full EMPTY_PAGE_VIDEO OBJECT_VIDEO WORKDIR     writes WORKDIR/notes.json (run.py does this at its end)

Both files are {"notes": ["code", ...]}, most important first. A note never stops or fails a scan: every error here is
printed and ignored. All pictures are measured as the scan sees them (long side 1440 px), so that the thresholds do not
depend on the phone's resolution.
"""
import json
import os
import sys
import traceback

import cv2
import numpy as np

import carve
import fit
import pagelook
import pages_fast

S = 720  # the size outlines are made and compared at


def sample_video(path, want=12, limit=900):
    """Up to 2 * want frames spread over a film whose length is not known beforehand (webm does not say), and the
    (height, width) of the picture inside their black padding."""
    cap, kept, every, i, shown = cv2.VideoCapture(path), [], 1, -1, (1440, 1440)
    while i < limit and cap.grab():
        i += 1
        if i % every:
            continue
        ok, im = cap.retrieve()
        if not ok:
            break
        shown = tuple(round(side * 1440 / max(im.shape[:2])) for side in im.shape[:2])
        kept.append(pages_fast.square(im))
        if len(kept) >= 2 * want:
            kept, every = kept[::2], every * 2
    return kept, shown


def at_edge(grey, level):
    """The share of the picture's rim that is about as bright as paper (`level`)."""
    rim = np.concatenate([grey[:12].ravel(), grey[-12:].ravel(), grey[12:-12, :12].ravel(), grey[12:-12, -12:].ravel()])
    return float((rim > 0.75 * level).mean())


def softness(grey, inside):
    """Width in pixels of the marks' edges (about 2 for a crisp one): each edge's step in brightness over its steepest
    slope. None where there are too few edges to say."""
    g = cv2.GaussianBlur(grey.astype(np.float32), (0, 0), 0.8)
    mag = cv2.magnitude(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)) / 8
    disc = np.ones((9, 9), np.uint8)
    step = cv2.dilate(g, disc) - cv2.erode(g, disc)
    level = np.percentile(g[inside], 80) if inside.any() else 255
    edge = inside & (step > max(0.2 * level, 18)) & (mag >= cv2.dilate(mag, np.ones((5, 5), np.uint8)) - 1e-3) & (mag > 1)
    if edge.sum() < 150:
        return None
    return float(np.median(step[edge] / mag[edge]))


def sheet_in(im, size):
    """What one picture of the bare page says."""
    grey = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    quad = pages_fast.page_corners(im)
    if quad is None:
        shown = grey[:size[0], :size[1]]
        level = float(np.percentile(shown, 98))
        return dict(found=0, level=level, edge=at_edge(shown, level))
    inside = cv2.fillConvexPoly(np.zeros(grey.shape, np.uint8), quad.astype(np.int32), 1)
    inside = cv2.erode(inside, np.ones((15, 15), np.uint8)) > 0
    if inside.sum() < 5000:
        return dict(found=0, level=float(np.percentile(grey, 98)))
    level = float(np.percentile(grey[inside], 80))
    top = im.max(-1)
    # the step across each side of the sheet, against the paper's own brightness
    sides = []
    soft = cv2.GaussianBlur(im, (5, 5), 0).astype(np.float32)
    for a, b in zip(quad, np.roll(quad, -1, axis=0)):
        along = a + np.linspace(0.08, 0.92, 60)[:, None] * (b - a)
        across = np.array([b[1] - a[1], a[0] - b[0]]) / max(np.linalg.norm(b - a), 1) * 12
        x, y = np.clip(np.stack([along - across, along + across]), 0, 1439).astype(int).transpose(2, 0, 1)
        d = np.abs(soft[y[0], x[0]] - soft[y[1], x[1]]).max(-1)
        sides.append(float((d < 20).mean()))  # the share of this side where paper and what is under it look the same
    # the marks, on the page laid flat at 4 px a mm
    H = cv2.getPerspectiveTransform(quad, np.float32([[0, 0], [840, 0], [840, 1188], [0, 1188]]))
    flat = cv2.warpPerspective(grey, H, (840, 1188))[24:-24, 24:-24].astype(np.float32)
    flat = cv2.GaussianBlur(flat, (0, 0), 1)
    paper = cv2.blur(cv2.dilate(flat, np.ones((15, 15), np.uint8)), (31, 31))
    ink = (paper - flat) > 0.25 * np.maximum(paper, 1)
    # how much of the sheet has any mark near it (squares of 2 cm)
    cells = cv2.resize(ink.astype(np.float32), (10, 14), interpolation=cv2.INTER_AREA)
    # grain: how much the bare paper (away from any mark) changes from one pixel to the next
    fine = grey.astype(np.float32) - cv2.medianBlur(grey, 3)
    calm = cv2.GaussianBlur(grey, (0, 0), 3)
    calm = inside & (cv2.dilate(calm, np.ones((9, 9), np.uint8)).astype(int) - cv2.erode(calm, np.ones((9, 9), np.uint8)) < 14) & (top < 250)
    grain = None
    if calm.sum() > 3000:  # (the quietest four fifths: squared or lined paper has lines even where it looks calm)
        values = np.sort(np.abs(fine[calm]))
        grain = float(values[:len(values) * 4 // 5].mean())
    return dict(found=1, grain=grain, level=level, clip=float((top[inside] >= 253).mean()), soft=softness(grey, inside),
                merge=sorted(sides)[-2], ink=float(ink.mean()), marked=float((cells > 0.01).mean()))


def middle(rows, key, default=None):
    values = [r[key] for r in rows if r.get(key) is not None]
    return float(np.median(values)) if values else default


def bare_measures(path):
    frames, size = sample_video(path, 6)
    rows = [sheet_in(im, size) for im in frames]
    if not rows:
        return {}
    found = [r for r in rows if r["found"]]
    out = dict(found=len(found) / len(rows), level=middle(rows, "level"), edge=middle(rows, "edge"))
    for key in ("grain", "clip", "soft", "merge", "ink", "marked"):
        out[key] = middle(found, key)
    return out


def flatness(p, frames, ref):
    """How far (mm) the sheet's own marks stand from one flat sheet: each is placed in space from where several views
    see it. None where too few marks could be followed."""
    marks = cv2.goodFeaturesToTrack(cv2.cvtColor(ref, cv2.COLOR_BGR2GRAY), 500, 0.01, 25)
    if marks is None:
        return None
    X = np.c_[marks.reshape(-1, 2) / 5.0, np.zeros(len(marks))]
    soft = cv2.GaussianBlur(ref, (0, 0), 1.2)
    rows = [[] for _ in X]
    for n, im in frames.items():
        grey = cv2.cvtColor(cv2.resize(im, (S, S), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
        K = p["K"][n].copy()
        K[:2] *= S / 1440
        R, t = cv2.Rodrigues(p["rvec"][n])[0], p["tvec"][n] * 1000
        drawn, page = pagelook.flat_page(soft, K, R, t, p["dist"], S)
        drawn = cv2.GaussianBlur(cv2.cvtColor(drawn, cv2.COLOR_BGR2GRAY), (0, 0), 0.5)
        x = cv2.projectPoints(X, p["rvec"][n], t, K, p["dist"])[0].reshape(-1, 2).astype(np.float32)
        idx = np.nonzero(np.all((x > 12) & (x < S - 12), axis=1) & (X @ R[2] + t[2] > 50))[0]
        idx = idx[page[x[idx, 1].astype(int), x[idx, 0].astype(int)]]
        if len(idx) < 10:
            continue
        a = x[idx][:, None]
        how = dict(winSize=(21, 21), maxLevel=2, flags=cv2.OPTFLOW_USE_INITIAL_FLOW)
        b, ok, _ = cv2.calcOpticalFlowPyrLK(drawn, grey, a, a.copy(), **how)
        back, ok2, _ = cv2.calcOpticalFlowPyrLK(grey, drawn, b, b.copy(), **how)
        good = (ok.ravel() == 1) & (ok2.ravel() == 1) & (np.linalg.norm((back - a).reshape(-1, 2), axis=1) < 0.7) \
            & (np.linalg.norm((b - a).reshape(-1, 2), axis=1) < 15)
        if good.sum() < 10:
            continue
        rays = cv2.undistortPoints(b[good], K, p["dist"]).reshape(-1, 2)
        P = np.c_[R, t]
        for k, (u, v) in zip(idx[good], rays):
            rows[k] += [u * P[2] - P[0], v * P[2] - P[1]]
    points = []
    for seen in rows:
        if len(seen) < 10:  # at least five views
            continue
        M = np.array(seen)
        weight = np.ones(len(M) // 2)
        for _ in range(4):
            w = np.repeat(weight, 2)
            at = np.linalg.lstsq(M[:, :3] * w[:, None], -M[:, 3] * w, rcond=None)[0]
            err = np.linalg.norm((M[:, :3] @ at + M[:, 3]).reshape(-1, 2), axis=1)
            weight = 1 / (1 + (err / (2 * np.median(err) + 1e-9)) ** 4)
        points.append(at)
    if len(points) < 25:
        return None
    points = np.array(points)
    A, z = np.c_[np.ones(len(points)), points[:, :2]], points[:, 2]
    weight = np.ones(len(z))
    for _ in range(6):
        plane = np.linalg.lstsq(A * weight[:, None], z * weight, rcond=None)[0]
        off = np.abs(A @ plane - z)
        weight = 1 / (1 + (off / 2.5) ** 4)
    return float(np.percentile(off, 90))


def outline_picks(index, want=24):
    """Which of the outlined views the model is held against."""
    return np.linspace(0, len(index) - 1, min(len(index), want)).astype(int)


def object_views(p):
    return np.nonzero(p["video"] == 1)[0]


def read_film(work):
    """One pass over the object's film for both kinds of measure: its length, 20 frames as they are (by position in the
    poses) and those with outlines at the size S (by frame number)."""
    p = np.load(os.path.join(work, "poses_tracked.npz"))
    of = object_views(p)
    sharp = {int(p["frame"][n]): n for n in of[np.linspace(0, len(of) - 1, 20).astype(int)]} if len(of) >= 3 else {}
    outlined = set()
    if os.path.exists(os.path.join(work, "edges", "masks.npz")):
        index = np.load(os.path.join(work, "edges", "masks.npz"))["index"]
        outlined = {int(p["frame"][index[k]]) for k in outline_picks(index)}
    cap, total, full, small = cv2.VideoCapture(os.path.join(work, "v1.mp4")), 0, {}, {}
    while cap.grab():
        if total in sharp or total in outlined:
            ok, im = cap.retrieve()
            if ok:
                if total in sharp:
                    full[sharp[total]] = im
                if total in outlined:
                    small[total] = cv2.resize(im, (S, S), interpolation=cv2.INTER_AREA)
        total += 1
    return dict(total=total, full=full, small=small)


def views_measures(work, film):
    """Where the phone was, how much of the film the page was found in, and what the film of the object shows of the page."""
    out = {}
    p = np.load(os.path.join(work, "poses_tracked.npz"))
    of = object_views(p)
    if len(of) < 3:
        return dict(lost=1.0)
    frames = np.sort(p["frame"][of])
    total, picked = film["total"], film["full"]
    soft = []
    for n, im in picked.items():
        R, t, K = cv2.Rodrigues(p["rvec"][n])[0], p["tvec"][n] * 1000, p["K"][n]
        corners = np.float64([[5, 5, 0], [205, 5, 0], [205, 290, 0], [5, 290, 0]])
        if not (corners @ R[2] + t[2] > 50).all():
            continue
        quad = cv2.projectPoints(corners, p["rvec"][n], t, K, p["dist"])[0].reshape(-1, 2)
        if np.abs(quad).max() > 4000:
            continue
        grey = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
        inside = cv2.fillConvexPoly(np.zeros(grey.shape, np.uint8), quad.astype(np.int32), 1) > 0
        w = softness(grey, inside & (cv2.erode((grey > 0).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0))
        if w is not None:
            soft.append(w)
    if soft:
        out["soft_object"] = float(np.median(soft))
    reference = cv2.imread(os.path.join(work, "reference.png"))
    bent = flatness(p, picked, reference)
    if bent is not None:
        out["bent"] = bent
    # the film cut into short stretches: in how many of them was no position found at all
    span = max(12, total // 60)
    stretches = max(1, total // span)
    has = np.zeros(stretches, bool)
    has[np.minimum(frames // span, stretches - 1)] = True
    out["lost"] = float(1 - has.mean())
    eyes = np.array([-cv2.Rodrigues(p["rvec"][n])[0].T @ (p["tvec"][n] * 1000) for n in of])
    rel = eyes - [105, 148.5, 0]
    down = np.degrees(np.arctan2(-rel[:, 2], np.hypot(rel[:, 0], rel[:, 1])))
    out["down_low"], out["down_high"] = float(np.percentile(down, 4)), float(np.percentile(down, 96))
    angle = np.sort(np.degrees(np.arctan2(rel[:, 1], rel[:, 0])))
    out["gap"] = float(np.diff(np.r_[angle, angle[0] + 360]).max())
    return out


def load_mesh(path):
    if not os.path.exists(path):
        return None
    z = np.load(path)
    return (z["verts"], z["tris"]) if len(z["tris"]) else None


def volume(verts, tris):
    a, b, c = (verts[tris[:, i]] - verts.mean(0) for i in range(3))
    return abs(float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum())) / 6


def model_measures(work, film):
    """How well the finished model agrees with what was seen. All are shares of areas, so no size enters."""
    join = lambda *a: os.path.join(work, *a)
    model, rough = load_mesh(join("model", "mesh_world.npz")), load_mesh(join("rough", "mesh_world.npz"))
    out = {}
    if not os.path.exists(join("edges", "masks.npz")):
        return out
    fit.SIZE = S
    views, K, dist = fit.load(join("poses_tracked.npz"), join("edges", "masks.npz"))
    index = np.load(join("edges", "masks.npz"))["index"]
    sizes = []
    for view in views:
        ys, xs = np.nonzero(view[2])
        if len(xs):
            sizes.append(max(np.ptp(xs), np.ptp(ys)) / S)
    if sizes:
        out["big"] = float(np.median(sizes))  # the part's size in the picture, as a share of the picture's long side
    if model is None:
        return out
    verts, tris = model

    def overlap(mesh, view, other):
        shape = carve.silhouette(*mesh, view, K, dist) > 0
        return (shape & other).sum() / max((shape | other).sum(), 1)

    # the views the carve never used (carve.py's `held`)
    held = [overlap(model, views[i], views[i][2]) for i in range(2, len(views), 5)]
    if held:
        out["held"] = float(np.median(held))
    pick = outline_picks(index)
    if rough is not None:
        out["iou_rough"] = float(np.median([overlap(model, views[k], carve.silhouette(*rough, views[k], K, dist) > 0) for k in pick]))
    # how much of each outline looks just like the bare page: then it is a pale part, or there is nothing there
    p = np.load(join("poses_tracked.npz"))
    ref = cv2.GaussianBlur(cv2.imread(join("reference.png")), (0, 0), 1.2)
    faint = []
    for k in pick:
        frame = film["small"].get(int(p["frame"][index[k]]))
        if frame is None:
            continue
        view = views[k]
        flat, page = pagelook.flat_page(ref, view[3], view[0], view[1], dist, S)
        on = view[2] & page
        if on.sum() > 100:
            faint.append((pagelook.look(frame, flat, page)[2][on] < 0.15).mean())
    if faint:
        out["faint"] = float(np.median(faint))
    return out


# ---- what the measures mean
#
# Thresholds were set on the made films of prototypes/scan-stress (150 cases) and on changed copies of their bare-page
# films (blurred, darkened, noisier, at 540 to 1440 px wide); no real phone film was used. They are on the quiet side.
DARK = 125        # brightness of the paper (0-255). Made films: dim room 101, a low lamp (which scans well) 150
GRAIN = 3.5       # pixel noise on blank paper; only made noise reaches it (about 12 grey levels in the film)
BLOWN = 0.92      # share of the sheet at full white. Made films that scanned well had up to 0.7
SOFT = 3.75       # edge width in pixels: made films 2.7 to 3.6, blurred ones 4.0 and more
FEW_MARKS = 0.3   # share of the sheet with print near it: a text page 0.66, a few lines only 0.2
FAINT_MARKS = 0.006  # share of the sheet that is clearly darker than the paper: text 0.14, squared paper 0.01, faint print 0
SAME = 0.35       # share of a side where paper and table look alike, on two sides or more
LOST = 0.3        # share of the film with no camera position: usually 0, curled or squared paper up to 0.28
BENT = 1.8        # mm off a flat sheet: flat made pages up to 0.9, a torn one 3, one curled by 22 mm 4.7
SMALL = 0.115     # the part's size against the picture's long side: 0.19 is usual in the made films
NEAR_LOW, FROM_ABOVE, UNSEEN = 35, 50, 75  # degrees: lowest view, highest view, the widest side never filmed

# the order in which they cost most: a person is told only the first three
ORDER = ("surface", "dark", "blurry", "sides", "lost", "print", "bent", "low_views", "glare", "small", "high_views")
# whether the model can be relied on, from three of its agreements with what was seen (mean, spread, weight):
# with the first coarse shape, with views that were not carved from, and the share of its outlines that look like bare page
TRUST = (("iou_rough", 0.87225, 0.15348, -1.4952), ("held", 0.90382, 0.14511, -1.1697), ("faint", 0.04978, 0.11115, 1.0116))
TRUST_BASE, DOUBT = 1.0139, 0.57


def doubt(model):
    """0 to 1: how likely the model's shape is badly wrong; None where it cannot be judged."""
    if any(model.get(key) is None for key, *_ in TRUST):
        return None
    total = TRUST_BASE + sum(weight * float(np.clip((model[key] - mean) / spread, -3, 3)) for key, mean, spread, weight in TRUST)
    return float(1 / (1 + np.exp(-total)))


def conditions(bare, views=None, model=None):
    """The codes for how it was filmed, the most costly first, three at most."""
    views, model = views or {}, model or {}
    over = lambda values, key, limit: values.get(key) is not None and values[key] > limit
    under = lambda values, key, limit: values.get(key) is not None and values[key] < limit
    dark = under(bare, "level", DARK) or over(bare, "grain", GRAIN)
    found = bare.get("found")
    hidden = found is not None and found < 0.5  # the sheet itself could not be made out
    # not made out, yet something as bright as paper reaches the picture's rim: the page is cut off there, unless that
    # goes nearly all round, as with a pale table, and then it cannot be told which of the two it is
    rim = bare.get("edge") if hidden and not dark else None
    cut = rim is not None and rim >= 0.03
    codes = {
        "dark": dark,
        "glare": over(bare, "clip", BLOWN),
        "blurry": over(bare, "soft", SOFT) or over(views, "soft_object", SOFT),
        "surface": (hidden and not dark and not (cut and rim < 0.9)) or over(bare, "merge", SAME),
        "print": under(bare, "marked", FEW_MARKS) or under(bare, "ink", FAINT_MARKS),
        "lost": cut or over(views, "lost", LOST) or (found is not None and found < 0.8 and (dark or not hidden)),
        "bent": over(views, "bent", BENT),
        "low_views": over(views, "down_low", NEAR_LOW),
        "high_views": under(views, "down_high", FROM_ABOVE),
        "sides": over(views, "gap", UNSEEN),
        "small": under(model, "big", SMALL),
    }
    said = [code for code in ORDER if codes[code]]
    if cut:  # (keeping all of the page in view comes first: it is the likelier cause, and the easier to try)
        said.insert(0, said.pop(said.index("lost")))
    return said[:3]


def attempt(what, measure, *args):
    try:
        return measure(*args)
    except Exception:
        print(f"notes: {what} not measured\n{traceback.format_exc()}", flush=True)
        return {}


def save(path, notes):
    with open(path + ".part", "w") as out:  # (so that the app never reads half a file)
        json.dump({"notes": notes}, out)
    os.replace(path + ".part", path)


def write(path, notes, measures):
    save(path, notes)
    print("notes measured:", json.dumps(measures, default=float), flush=True)  # (kept in the log, to set thresholds by)
    print("notes:", ", ".join(notes) or "none", flush=True)


def bare_notes(video, work):
    bare = attempt("the bare page", bare_measures, video)
    os.makedirs(work, exist_ok=True)
    write(os.path.join(work, "notes_bare.json"), conditions(bare), {"bare": bare})


def full_notes(bare_video, work):
    """From whatever the scan got as far as making."""
    has = lambda *p: os.path.exists(os.path.join(work, *p))
    bare = attempt("the bare page", bare_measures, bare_video)
    views, model = {}, {}
    rougher = ["fallback"] if has("fallback") and has("model.stl") else []
    # (run.py gives this a limited time: what is known already is there if the rest takes too long)
    save(os.path.join(work, "notes.json"), rougher + conditions(bare))
    if has("poses_tracked.npz"):
        film = attempt("the object's film", read_film, work)
        views = attempt("the views", views_measures, work, film)
        model = attempt("the model", model_measures, work, film)
    elif has("reference.png") and has("v1.mp4") and not has("poses.npz"):  # (the sheet was never found beside the object)
        views = {"lost": 1.0}
    first = rougher
    if has("model.stl") and not rougher:
        unsure = doubt(model)
        model["doubt"] = unsure
        if unsure is not None and unsure > DOUBT:
            first = ["rough"]
    write(os.path.join(work, "notes.json"), first + conditions(bare, views, model), {"bare": bare, "views": views, "model": model})


if __name__ == "__main__":
    try:
        if sys.argv[1] == "bare":
            bare_notes(*sys.argv[2:4])
        else:
            full_notes(sys.argv[2], sys.argv[4])  # (the object's film is read as WORKDIR/v1.mp4)
    except Exception:  # (a note is never worth a scan)
        print("no notes:\n" + traceback.format_exc(), flush=True)
