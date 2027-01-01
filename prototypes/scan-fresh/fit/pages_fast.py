"""Camera positions from any marked-up sheet of paper.  usage: pages.py WORKDIR EMPTY_VIDEO CUP_VIDEO...

The first video shows the bare page. One frame of it, flattened, is the reference; every other frame is
located by matching the page's own marks. Writes WORKDIR/v<N>.mp4 (frames padded to 1440 square, which the
later steps expect) and WORKDIR/poses.npz. The object may be turned together with the page.
"""
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np

from poses import solve

PAGE_W, PAGE_H = 210.0, 297.0  # mm; the height is set from the sheet's shape, measured from the empty video (sheet_shape)
PX = 5.0  # reference picture pixels per mm
STEP = 6


def square(im):
    s = 1440 / max(im.shape[:2])
    im = cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return cv2.copyMakeBorder(im, 0, 1440 - im.shape[0], 0, 1440 - im.shape[1], 0)


def paper_masks(soft):
    """What may be the sheet: neutral once the lamp's tint is taken out, then neutral as it comes, then simply the
    bright against the dull. (A warm bulb makes white paper orange: one fixed rule missed it.)"""
    b, g, r = cv2.split(soft)
    value = cv2.max(cv2.max(b, g), r)
    few = soft[::6, ::6].reshape(-1, 3)  # (the levels are read from a thirty-sixth of the pixels: the same, far sooner)
    level = few.max(1)
    few, level = few[level > 8], level[level > 8]
    if not level.size:
        return  # a black frame
    top = np.percentile(level, 98)
    bright = level >= max(90, top * 0.85)
    tint = np.median(few[bright], 0) if bright.sum() > 15 else np.float32([1, 1, 1])
    gain = tint.mean() / np.maximum(tint, 1)
    floor = min(90, max(40, top * 0.45))
    eb, eg, er = b * float(gain[0]), g * float(gain[1]), r * float(gain[2])
    high = cv2.max(cv2.max(eb, eg), er)
    chroma = (high - cv2.min(cv2.min(eb, eg), er)) / cv2.max(high, 1)
    yield (chroma < 0.16) & (value > floor)
    yield (soft[..., 0] - soft[..., 2] > -15) & (value > 90)
    dull = cv2.cvtColor(np.clip(soft, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV)
    score = np.clip(dull[..., 2].astype(int) - dull[..., 1].astype(int), 0, 255).astype(np.uint8)
    cut = cv2.threshold(score[value > 8].reshape(-1, 1), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[0]
    yield score > cut


def four_corners(im, mask):
    mask = mask.astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((15, 15)))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((25, 25)))
    found = cv2.findContours(mask, 0, 2)[0]
    if not found:
        return None
    sheet = max(found, key=cv2.contourArea)
    hull = cv2.convexHull(sheet)
    shown = cv2.reduce(im, 0, cv2.REDUCE_MAX).max(-1)[0] > 8, cv2.reduce(im, 1, cv2.REDUCE_MAX).max(-1)[:, 0] > 8  # the picture inside its black padding
    cols, rows = np.nonzero(shown[0])[0], np.nonzero(shown[1])[0]
    inside = (cols.max() - cols.min()) * (rows.max() - rows.min())
    if cv2.contourArea(sheet) < 0.96 * cv2.contourArea(hull) or not 0.02 * inside < cv2.contourArea(sheet) < 0.85 * inside:
        return None  # not a clean four-sided shape, a speck, or the whole table
    for eps in np.linspace(0.005, 0.08, 40):
        quad = cv2.approxPolyDP(hull, eps * cv2.arcLength(hull, True), True).reshape(-1, 2)
        if len(quad) == 4:
            break
    else:
        return None
    if np.any(quad < 8) or np.any(quad > [cols.max() - 8, rows.max() - 8]):
        return None  # a corner is out of frame
    quad = quad[np.argsort(np.arctan2(*(quad - quad.mean(0)).T[::-1]))]
    return np.roll(quad, -int(np.argmin(quad.sum(1))), axis=0).astype(np.float32)


def page_corners(im):
    """Corners of the bright sheet, clockwise from top left as seen in the picture."""
    soft = cv2.GaussianBlur(im, (5, 5), 0).astype(np.float32)
    quads = (four_corners(im, mask) for mask in paper_masks(soft))
    first = next(quads, None)  # the tint taken out
    plain = next(quads, None)
    if first is not None and plain is not None and lies_within(plain, first) and edged(soft, plain):
        return plain  # a sheet on a pale board: with the tint taken out, the board passes for paper too
    for quad in (first, plain):
        if quad is not None:
            return quad
    return next((q for q in quads if q is not None), None)


def lies_within(inner, outer):
    return cv2.contourArea(inner) < 0.9 * cv2.contourArea(outer) and all(
        cv2.pointPolygonTest(outer, (float(x), float(y)), True) > -12 for x, y in inner)


def edged(soft, quad):
    """Whether every side of the outline is a sharp step in the picture. A sheet's sides are; where only a part of a
    sheet was picked out (warm light), some side runs across bare paper."""
    for a, b in zip(quad, np.roll(quad, -1, axis=0)):
        along = a + np.linspace(0.1, 0.9, 40)[:, None] * (b - a)
        across = np.array([b[1] - a[1], a[0] - b[0]]) / max(np.linalg.norm(b - a), 1) * 12
        x, y = np.clip(np.stack([along - across, along + across]), 0, 1439).astype(int).transpose(2, 0, 1)
        if np.median(np.abs(soft[y[0], x[0]] - soft[y[1], x[1]]).max(-1)) < 14:
            return False
    return True


def features(sift, page):
    """Marks on the page as seen flat and from low angles, all placed back on the flat page."""
    grey = cv2.cvtColor(page, cv2.COLOR_BGR2GRAY)
    def seen(tilt_turn):
        tilt, turn = tilt_turn
        h, w = grey.shape
        R = cv2.getRotationMatrix2D((w / 2, h / 2), turn, 1)
        c, s = abs(R[0, 0]), abs(R[0, 1])
        size = (int(h * s + w * c), int(h * c + w * s))
        R[:, 2] += [size[0] / 2 - w / 2, size[1] / 2 - h / 2]
        view = cv2.warpAffine(grey, R, size)
        view = cv2.resize(cv2.GaussianBlur(view, (1, 9), 0.01, sigmaY=0.8 * np.sqrt(1 / tilt ** 2 - 1) + 0.01),
                          None, fx=1, fy=tilt)
        kp, d = sift.detectAndCompute(view, None)
        if d is None:
            return None
        back = np.array([k.pt for k in kp]) / [1, tilt]
        return cv2.transform(back[None], cv2.invertAffineTransform(R))[0], d

    with ThreadPoolExecutor(os.cpu_count()) as pool:  # the views do not depend on one another
        found = [f for f in pool.map(seen, [(1.0, 0)] + [(t, a) for t in (0.5, 0.28) for a in range(0, 360, 45)]) if f]
    pts, desc = [f[0] for f in found], [f[1] for f in found]
    return np.float32(np.concatenate(pts)), np.concatenate(desc)


def sheet_shape(path):
    """Long side over short side of the sheet, and the lens's focal length in the 1440 px square, both read from how
    the sheet's right angles look, so that nobody has to say what paper or phone it is. The usual two sheets are taken
    exactly. (A fixed guess of the lens read an A4 sheet as 1.36, and every camera position came out 25 mm off.)"""
    cap, quads, n, centre = cv2.VideoCapture(path), [], 0, None
    while len(quads) < 60:
        ok, im = cap.read()
        if not ok:
            break
        n += 1
        if n % 3:
            continue
        quad = page_corners(square(im))
        if quad is not None:
            quads.append(cv2.getPerspectiveTransform(np.float32([[0, 0], [1, 0], [1, 1], [0, 1]]), quad))
            centre = np.array([im.shape[1], im.shape[0]]) * 720 / max(im.shape[:2])
    if not quads:
        return 297 / 210, 1100.0
    best = None
    lenses = [float(os.environ["FOCAL"])] if os.environ.get("FOCAL") else np.geomspace(700, 2200, 80)
    for f in lenses:  # a sheet's two sides are square to one another: which lens makes them so?
        K = np.float64([[f, 0, centre[0]], [0, f, centre[1]], [0, 0, 1]])
        M = np.linalg.inv(K) @ np.array(quads)
        a, b = np.linalg.norm(M[:, :, 0], axis=1), np.linalg.norm(M[:, :, 1], axis=1)
        skew = np.abs((M[:, :, 0] * M[:, :, 1]).sum(1)) / a / b
        cost = float(np.mean(np.minimum(skew, np.percentile(skew, 80)))) + 0.001 * np.log(f / 1100) ** 2
        if best is None or cost < best[0]:
            best = (cost, float(f), float(np.median(np.maximum(a, b) / np.minimum(a, b))))
    _, focal, ratio = best
    for usual in (297 / 210, 11 / 8.5):
        if abs(ratio - usual) < 0.04:
            return usual, focal
    return ratio, focal


def best_reference(path):
    cap, best, picture = cv2.VideoCapture(path), 0, None
    w, h = int(PAGE_W * PX), int(PAGE_H * PX)
    while True:
        ok, im = cap.read()
        if not ok:
            return picture
        im = square(im)
        quad = page_corners(im)
        if quad is None:
            continue
        H = cv2.getPerspectiveTransform(quad, np.float32([[0, 0], [w, 0], [w, h], [0, h]]))
        flat = cv2.warpPerspective(im, H, (w, h))
        score = cv2.Laplacian(im, cv2.CV_32F)[cv2.fillConvexPoly(np.zeros(im.shape[:2], np.uint8), quad.astype(int), 1) > 0].var()
        score *= np.sqrt(cv2.contourArea(quad))
        if score > best:
            best, picture = score, flat


def follow(video, reference, located):
    """Frames where the marks are too foreshortened to recognise: follow the page from its neighbours.

    Motion from the last known frame predicts where the page is; the flat reference, warped to that
    prediction, is then aligned with the frame, so errors do not pile up along the way.
    """
    cap, greys = cv2.VideoCapture(video), []
    while True:
        ok, im = cap.read()
        if not ok:
            break
        greys.append(cv2.cvtColor(square(im), cv2.COLOR_BGR2GRAY))
    flat = cv2.cvtColor(reference, cv2.COLOR_BGR2GRAY)
    lk = dict(winSize=(31, 31), maxLevel=4)
    h, w = flat.shape
    outline = np.float32([[0, 0], [w, 0], [w, h], [0, h]]) / PX

    def flow(a, b, pts):
        nxt, ok, _ = cv2.calcOpticalFlowPyrLK(a, b, pts, None, **lk)
        back, ok2, _ = cv2.calcOpticalFlowPyrLK(b, a, nxt, None, **lk)
        good = (ok.ravel() == 1) & (ok2.ravel() == 1) & (np.linalg.norm((back - pts).reshape(-1, 2), axis=1) < 1.0)
        return nxt.reshape(-1, 2), good

    def step(prev, i, H):
        on_page = np.zeros(prev.shape, np.uint8)
        cv2.fillConvexPoly(on_page, cv2.perspectiveTransform(outline[None], H)[0].astype(np.int32), 255)
        pts = cv2.goodFeaturesToTrack(prev, 600, 0.005, 6, mask=on_page)
        if pts is None or len(pts) < 20:
            return None
        nxt, good = flow(prev, greys[i], pts)
        if good.sum() < 20:
            return None
        move, _ = cv2.findHomography(pts.reshape(-1, 2)[good], nxt[good], cv2.RANSAC, 2.0)
        if move is None:
            return None
        guess = move @ H  # page mm to this frame
        warped = cv2.warpPerspective(flat, guess @ np.diag([1 / PX, 1 / PX, 1]), greys[i].shape[::-1])
        pts = cv2.goodFeaturesToTrack(warped, 900, 0.005, 6)
        if pts is None:
            return None
        nxt, good = flow(warped, greys[i], pts)
        if good.sum() < 25:
            return None
        obj = cv2.perspectiveTransform(pts[good].reshape(1, -1, 2), np.linalg.inv(guess))[0]
        H, inl = cv2.findHomography(obj, nxt[good], cv2.RANSAC, 2.5)
        if H is None or inl.sum() < 25:
            return None
        return H, obj[inl.ravel() > 0], nxt[good][inl.ravel() > 0]

    new = {}
    for direction in (1, -1):
        for start in sorted(located)[::direction]:
            H, i = located[start], start
            while 0 <= i + direction < len(greys) and i + direction not in located and i + direction not in new:
                result = step(greys[i], i + direction, H)
                if result is None:
                    break
                i += direction
                H = result[0]
                new[i] = result
    return new


def by_corners(im, flat):
    """Where the page is, from its four corners, for a frame whose print is too small or noisy to be recognised: the
    print still says which way round the sheet lies. None unless one way fits clearly better than the other three."""
    quad = page_corners(im)
    if quad is None:
        return None

    def print_of(g):  # the print and the marks, whatever the light
        g = cv2.GaussianBlur(g.astype(np.float32), (0, 0), 1.2)
        return g - cv2.GaussianBlur(g, (0, 0), 7)

    h, w = flat.shape
    at = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    seen = print_of(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY))
    inside = cv2.erode(cv2.fillConvexPoly(np.zeros(seen.shape, np.uint8), quad.astype(np.int32), 1), np.ones((9, 9), np.uint8)) > 0
    if inside.sum() < 5000:
        return None
    fits = []
    for turn in range(4):
        H = cv2.getPerspectiveTransform(at, np.roll(quad, -turn, axis=0))
        drawn = print_of(cv2.warpPerspective(cv2.GaussianBlur(flat, (0, 0), 2), H, seen.shape[::-1]))
        a, b = seen[inside], drawn[inside]
        fits.append((float(a @ b / np.sqrt((a @ a) * (b @ b) + 1e-9)), turn, H))
    fits.sort(key=lambda x: -x[0])
    return fits[0][2] if fits[0][0] > 0.15 and fits[0][0] - fits[1][0] > 0.05 else None


def main(work, videos):
    sift = cv2.SIFT_create(6000, contrastThreshold=0.02)
    global PAGE_H
    ratio, focal = sheet_shape(videos[0])
    PAGE_H = PAGE_W * ratio
    print("sheet shape", round(ratio, 3), "lens about", round(focal))
    reference = best_reference(videos[0])
    if reference is None:
        sys.exit("The sheet of paper was not found in the film of the bare page: put it on a plain darker table, with all four corners in view")
    cv2.imwrite(f"{work}/reference.png", reference)
    ref_pts, ref_d = features(sift, reference)
    found, sizes = [], []
    for v, path in enumerate(videos):
        cap = cv2.VideoCapture(path)
        out = cv2.VideoWriter(f"{work}/v{v}.mp4", cv2.VideoWriter_fourcc(*"mp4v"), 30, (1440, 1440))
        i, located = -1, {}
        while True:
            ok, im = cap.read()
            if not ok:
                break
            i += 1
            if not i:
                sizes.append((im.shape[1], im.shape[0]))  # (a video arriving down a pipe cannot be opened again)
            im = square(im)
            out.write(im)
            if i % (STEP if v == 0 else 3 * STEP):
                continue
            if v:
                print(f"seen {i + 1} {len(located)}", flush=True)  # (for the phone, while it films: frames read, frames with the page)
            kp, desc = sift.detectAndCompute(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), None)
            pairs = cv2.FlannBasedMatcher({"algorithm": 1, "trees": 5}, {"checks": 64}).knnMatch(desc, ref_d, k=2)
            good = [a for a, b in pairs if a.distance < 0.8 * b.distance]
            if len(good) < 20:
                continue
            src = np.float32([ref_pts[m.trainIdx] for m in good])
            dst = np.float32([kp[m.queryIdx].pt for m in good])
            H, inl = cv2.findHomography(src, dst, cv2.RANSAC, 3.0)
            if H is None or inl.sum() < 25:
                continue
            obj = np.c_[src[inl.ravel() > 0] / PX, np.zeros(int(inl.sum()))].astype(np.float32)
            found.append((v, i, obj, dst[inl.ravel() > 0]))
            located[i] = H @ np.diag([PX, PX, 1])  # page mm to frame
        out.release()
        for i, (_, obj, img) in []:
            if i % 3 == 0:
                found.append((v, i, np.c_[obj, np.zeros(len(obj))].astype(np.float32), img.astype(np.float32)))
        if sum(f[0] == v for f in found) < 6:  # too few to work from: ask the sheet's corners
            again, i = cv2.VideoCapture(f"{work}/v{v}.mp4"), -1
            flat = cv2.cvtColor(reference, cv2.COLOR_BGR2GRAY)
            xs, ys = np.meshgrid(np.linspace(8, PAGE_W - 8, 8), np.linspace(8, PAGE_H - 8, 10))
            grid = np.c_[xs.ravel(), ys.ravel()].astype(np.float32)
            while True:
                ok, im = again.read()
                if not ok:
                    break
                i += 1
                if i % (2 * STEP) or i in located:
                    continue
                H = by_corners(im, flat)
                if H is None:
                    continue
                img = cv2.perspectiveTransform((grid * PX)[None], H)[0]
                found.append((v, i, np.c_[grid, np.zeros(len(grid))].astype(np.float32), img.astype(np.float32)))
                located[i] = H @ np.diag([PX, PX, 1])
        print(f"video {v}: {sum(f[0] == v for f in found)} frames located")
        if not any(f[0] == v for f in found):  # say what is wrong, rather than fall over two steps later
            sys.exit("The sheet's print was not recognised in the film of " + ("the object: the object hides too much of it. Use a smaller object or a larger sheet"
                     if v else "the bare page: film a printed page in good light, with all of it in view"))

    centres = [np.float32([w, h]) * 720 / max(w, h) for w, h in sizes]
    # One phone, one lens: fit it over all videos, each measured from its own picture centre.
    views = [f for f in found if len(f[2]) >= 50]
    views = views[:: max(1, len(views) // 90)]
    def misfit(f, k1):
        K = np.float64([[f, 0, 720], [0, f, 720], [0, 0, 1]])
        d = np.float64([k1, 0, 0, 0, 0])
        errs = []
        for v, _, obj, img in views:
            x = (img - centres[v] + 720).astype(np.float64)
            o = obj.astype(np.float64)
            ok, rv, tv = cv2.solvePnP(o, x, K, d, flags=cv2.SOLVEPNP_IPPE)
            rv, tv = cv2.solvePnPRefineLM(o, x, K, d, rv, tv)
            errs.append(np.median(np.linalg.norm(cv2.projectPoints(o, rv, tv, K, d)[0].reshape(-1, 2) - x, axis=1)))
        return float(np.mean(np.minimum(errs, 6)))

    f, k1 = focal, 0.04  # calibrate.py then measures the lens closely
    K = np.float64([[f, 0, 720], [0, f, 720], [0, 0, 1]])
    dist = np.float64([k1, 0, 0, 0, 0])
    print("lens", f, "k1", k1, "mean misfit px", round(misfit(f, k1), 2))

    keep = []
    for v, i, obj, img in found:
        Kv = K.copy()
        Kv[:2, 2] = centres[v]
        pose = solve(obj.astype(np.float64), img.astype(np.float64), Kv, dist)
        if pose is None:
            continue
        rv, tv, err = pose
        if err < 4.0:
            keep.append((v, i, rv.ravel(), tv.ravel(), Kv, err))
    for v in range(len(videos)):  # (frames were matched, but no camera position could be had from any)
        if not any(k[0] == v for k in keep):
            sys.exit("The camera's position could not be worked out in the film of " + ("the object" if v else "the bare page")
                     + ": film more slowly, in good light, with the whole sheet in view")
    print(len(keep), "positions, median error px", round(float(np.median([k[5] for k in keep])), 2),
          "| per video", [sum(k[0] == v for k in keep) for v in range(len(videos))])
    np.savez(f"{work}/poses.npz", K=[k[4] for k in keep], dist=dist.ravel(), video=[k[0] for k in keep],
             frame=[k[1] for k in keep], rvec=[k[2] for k in keep], tvec=[k[3] / 1000 for k in keep])  # metres, as for the mat


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
