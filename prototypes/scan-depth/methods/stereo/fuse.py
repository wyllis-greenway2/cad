"""From depth maps to a solid: drop depths the neighbours do not confirm, then let the views vote on a grid.

A grid point that a view sees in front of its measured surface is "free" for that view. Of the signed distances
(positive behind the surface, cut off at +-TRUNC) of the views that have a say, the middle one is taken. Where
enough views have a say the result is the smaller of the hull's field and that value, so stereo can only remove
material from the outline hull, never add any.
"""
import numpy as np
from scipy import ndimage

from common import cv2
from sweep import neighbours

TRUNC = 3.0  # mm
MIN_SCORE = 0.5  # NCC a depth needs
AGREE_MM = 1.5  # two views agree on a point when their depths differ less than this
MIN_AGREE = 2  # neighbours that must confirm a depth
MIN_VIEWS = 3  # views that must have a say on a grid point
REACH = 6.0  # mm behind the hull's surface on which a pixel without a depth still speaks for the hull; 0 = off
HULL_WEIGHT = 0.3  # what the hull's word counts against a measured depth's 1
FILL = True  # close unjudged parts of a hollow with a smooth skin (relax)


def sample(im, xy):
    """Nearest pixel of im at xy [m,2]; nan outside."""
    x, y = np.round(xy[:, 0]).astype(int), np.round(xy[:, 1]).astype(int)
    ok = (x >= 0) & (x < im.shape[1]) & (y >= 0) & (y < im.shape[0])
    out = np.full(len(xy), np.nan, np.float32)
    out[ok] = im[y[ok], x[ok]]
    return out


def confirm(scan, depths, scores, min_score=MIN_SCORE, k=8):
    """Keep a depth only if MIN_AGREE neighbours measured the same point. Returns new depth maps (nan = dropped)."""
    good = [np.where(s > min_score, d, np.nan) for d, s in zip(depths, scores)]
    out = []
    Kinv = np.linalg.inv(scan.K)
    for i in range(scan.n):
        ys, xs = np.nonzero(np.isfinite(good[i]))
        d = good[i][ys, xs]
        world = ((np.c_[xs, ys, np.ones(len(xs))] @ Kinv.T) * d[:, None] - scan.t[i]) @ scan.R[i]
        votes = np.zeros(len(xs), int)
        for j in neighbours(scan, i, k):
            xy, z = scan.project(world, j)
            votes += np.abs(sample(good[j], xy) - z) < AGREE_MM
        keep = np.full(good[i].shape, np.nan, np.float32)
        keep[ys[votes >= MIN_AGREE], xs[votes >= MIN_AGREE]] = d[votes >= MIN_AGREE]
        out.append(keep)
    return out


def vote(scan, depths, trunc=TRUNC, how="median", reach=REACH, hull_weight=HULL_WEIGHT):
    """Middle (or mean) cut-off signed distance on the hull's grid, and how many views had a say. [nx,ny,nz] each.

    The median matters: a depth that is wrongly too deep says "free" at full strength, while one that is wrongly
    too near says nothing (the point is hidden behind it), so a mean leans towards cutting material away.
    """
    axes, hull = scan.hull["axes"], scan.hull["field"]
    idx = np.nonzero(hull.ravel() > -2.0)[0]
    pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)[idx]
    says = np.full((scan.n, len(idx)), np.nan, np.float16)
    guess = np.zeros((scan.n, len(idx)), bool)  # True where the say is the hull's word, not a measured depth
    for i in range(scan.n):
        xy, z = scan.project(pts, i)
        if reach:
            # A pixel on the hull with no trusted depth speaks for the hull: "as far as I know the surface is where
            # the outline put it". It has a say on points up to `reach` behind the hull's surface. So material near
            # the hull's surface goes only when most of the views that look at it measured something deeper.
            s = z - sample(scan.hull_range(i)[0], xy)
            say = s < reach
            says[i, say] = np.clip(s[say], -trunc, trunc)
            guess[i, say] = True
        if not np.isfinite(depths[i]).any():
            continue
        s = z - sample(depths[i], xy)  # positive: behind the seen surface
        known = np.isfinite(s)
        says[i, known] = np.nan  # a measured depth replaces the hull's word, also where it says "hidden"
        guess[i, known] = False
        say = s < trunc  # far behind: hidden, no say
        says[i, say] = np.clip(s[say], -trunc, trunc)
    count = (np.isfinite(says) & ~guess).sum(0)  # views with a measured say
    value = np.full(len(idx), np.nan, np.float32)
    with np.errstate(all="ignore"):
        for part in np.array_split(np.nonzero(np.isfinite(says).any(0))[0], 20):  # in parts, to save memory
            v = says[:, part].astype(np.float32)
            if how == "mean":
                value[part] = np.nanmean(v, axis=0)
                continue
            # weighted middle value: a measured say counts 1, the hull's word hull_weight
            w = np.where(np.isfinite(v), np.where(guess[:, part], hull_weight, 1.0), 0.0).astype(np.float32)
            order = np.argsort(v, axis=0)  # nan last
            v, w = np.take_along_axis(v, order, 0), np.take_along_axis(w, order, 0)
            run = np.cumsum(w, axis=0)
            half, col = 0.5 * run[-1], np.arange(len(part))
            low, high = (run >= half - 1e-4).argmax(0), (run > half + 1e-4).argmax(0)  # the two differ on a tie
            value[part] = 0.5 * (v[low, col] + v[high, col])
    mean = np.full(hull.shape, np.nan, np.float32)
    n = np.zeros(hull.shape, np.float32)
    mean.ravel()[idx] = value
    n.ravel()[idx] = count
    return mean, n


def relax(field, loose, trunc=TRUNC, rounds=300):
    """Smooth guess for grid points nobody could judge (loose): each becomes the mean of its six neighbours, over
    and over, with all other points held. A part of a hollow that no camera sees (the middle of a deep cup's
    floor) is then closed by a smooth skin between the carved space and the solid round it, not left as a lump."""
    v = np.clip(field, -trunc, trunc)
    idx = np.nonzero(loose)
    if not len(idx[0]):
        return field
    lo = [max(i.min() - 1, 0) for i in idx]
    hi = [min(i.max() + 2, n) for i, n in zip(idx, field.shape)]
    box = tuple(slice(a, b) for a, b in zip(lo, hi))
    v, m = v[box].copy(), loose[box]
    for _ in range(rounds):
        p = np.pad(v, 1, mode="edge")
        mean = (p[2:, 1:-1, 1:-1] + p[:-2, 1:-1, 1:-1] + p[1:-1, 2:, 1:-1] + p[1:-1, :-2, 1:-1]
                + p[1:-1, 1:-1, 2:] + p[1:-1, 1:-1, :-2]) / 6
        v[m] = mean[m]
    out = field.copy()
    out[box][m] = v[m]
    return out


def solid(scan, depths, min_views=MIN_VIEWS, smooth=0.0, how="median", trunc=TRUNC, fill=FILL, reach=REACH,
          hull_weight=HULL_WEIGHT):
    """The final field on the hull's grid (mm, positive inside)."""
    mean, n = vote(scan, depths, trunc, how, reach, hull_weight)
    hull = scan.hull["field"]
    field = np.where(n >= min_views, np.minimum(hull, np.nan_to_num(mean, nan=99)), hull)
    if fill:  # points deep inside the hull that too few views could judge
        field = relax(field, (n < min_views) & (hull >= trunc), trunc)
    if smooth:
        field = ndimage.gaussian_filter(field, smooth)
    return np.minimum(field, -np.meshgrid(*scan.hull["axes"], indexing="ij")[2]).astype(np.float32)
