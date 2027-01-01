"""Depth maps by plane sweep: for each frame, the depth at which its neighbours agree with it.

For a reference frame, every neighbour is warped onto it through a plane, for many planes. Two families of
planes: facing the camera (depth steps) and level with the page (height steps), so that flat tops and floors,
which are seen at a slant, also match well. Agreement is normalised cross correlation (NCC) over a small window,
counted only over pixels on the object. Per pixel the best plane between the hull's near and far side wins.
"""
import numpy as np

from common import cv2

WIN = 7  # window, pixels (about 3 mm on the object)
NEIGHBOURS = 6  # nearest frames by viewing direction
BEST = 3  # the score of a plane is the mean of its BEST neighbours (the others may be hidden)
STEP = 1.0  # mm between planes
MIN_STD = 1.5  # grey levels; flatter windows than this carry no match
MARGIN = float(__import__('os').environ.get('MARGIN', 0.15))  # see pick(); 0 = plain best plane
APART = 3  # planes
MIN_LEAD = float(__import__('os').environ.get('MIN_LEAD', 0.0))  # the best plane must beat the far ones by this
PYRAMID_SCORE = 0.5  # a finer size's match below this is replaced by a coarser size's


def neighbours(scan, i, k=NEIGHBOURS):
    look = scan.R[:, 2]  # each camera's viewing direction
    return [j for j in np.argsort(-(look @ look[i])) if j != i][:k]


def box(a):
    return cv2.boxFilter(a, -1, (WIN, WIN), normalize=False, borderType=cv2.BORDER_CONSTANT)


class Ref:
    """The reference frame's crop and its window sums."""

    def __init__(self, scan, i, near, pad=6):
        self.scan, self.i = scan, i
        ys, xs = np.nonzero(np.isfinite(near))
        self.x0, self.y0 = max(xs.min() - pad, 0), max(ys.min() - pad, 0)
        self.x1, self.y1 = min(xs.max() + pad + 1, scan.w), min(ys.max() + pad + 1, scan.h)
        cut = lambda a: a[self.y0:self.y1, self.x0:self.x1]
        self.cut = cut
        self.on = np.isfinite(cut(near)).astype(np.float32)
        self.im = cut(scan.gray[i]) * self.on
        self.count = np.maximum(box(self.on), 1)
        self.mean = box(self.im) / self.count
        self.var = np.maximum(box(self.im * self.im) / self.count - self.mean ** 2, 0)
        self.shape = self.im.shape
        self.shift = np.float64([[1, 0, self.x0], [0, 1, self.y0], [0, 0, 1]])
        u, v = np.meshgrid(np.arange(self.x0, self.x1), np.arange(self.y0, self.y1))
        K = scan.K
        self.ray = np.stack([(u - K[0, 2]) / K[0, 0], (v - K[1, 2]) / K[1, 1], np.ones(u.shape)], -1)  # camera z = 1

    def ncc(self, j, normal, offset):
        """NCC of frame j against the reference, warped through the plane normal . X = offset (reference camera)."""
        s, K = self.scan, self.scan.K
        Rr = s.R[j] @ s.R[self.i].T
        tr = s.t[j] - Rr @ s.t[self.i]
        H = K @ (Rr + np.outer(tr, normal) / offset) @ np.linalg.inv(K) @ self.shift
        other = cv2.warpPerspective(s.gray[j], H, self.shape[::-1], flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP,
                                    borderValue=-1.0)
        other = other * self.on
        mean = box(other) / self.count
        var = np.maximum(box(other * other) / self.count - mean ** 2, 0)
        cov = box(other * self.im) / self.count - mean * self.mean
        return cov / np.sqrt(self.var * var + 1e-3)


def family(ref, others, normal, offsets):
    """Score of each plane at each pixel, [planes, h, w]: the mean of the BEST neighbours."""
    out = np.empty((len(offsets), *ref.shape), np.float32)
    for p, offset in enumerate(offsets):
        each = np.stack([ref.ncc(j, normal, offset) for j in others])
        out[p] = np.partition(each, len(others) - BEST, axis=0)[-BEST:].mean(0)
    return out


def pick(score, depth_of, near, far, slack=1.5):
    """Best plane per pixel inside the hull, with a parabola through the peak. Returns depth and score."""
    depth = np.stack([depth_of(p) for p in range(len(score))])  # depth of each plane at each pixel
    ok = (depth > near - slack) & (depth < far + slack)
    score = np.where(ok, score, -2)
    p = score.argmax(0)
    if MARGIN:
        # Careful choice: walking away from the camera, take the first peak that is within MARGIN of the best one.
        # The first plane inside the hull counts as a peak. So where nothing matches clearly better deeper down
        # (plain or noisy surfaces), the depth stays at the hull and nothing is carved.
        before = np.concatenate([np.full_like(score[:1], -2), score[:-1]])
        after = np.concatenate([score[1:], np.full_like(score[:1], -2)])
        peak = (score >= after) & ((score >= before) | (before == -2))
        p = (peak & (score >= score.max(0) - MARGIN) & ok).argmax(0)
    yy, xx = np.indices(p.shape)
    best = score[p, yy, xx]
    lo, hi = np.maximum(p - 1, 0), np.minimum(p + 1, len(score) - 1)
    a, b = score[lo, yy, xx], score[hi, yy, xx]
    bend = a + b - 2 * best
    inner = (lo < p) & (hi > p) & (a > -2) & (b > -2) & (bend < -1e-6)
    off = np.where(inner, 0.5 * (a - b) / np.where(inner, bend, 1), 0).clip(-0.5, 0.5)
    d = depth[p, yy, xx]
    gap = np.where(off > 0, depth[hi, yy, xx] - d, d - depth[lo, yy, xx])  # mm between planes here
    d = d + off * gap
    # width: how far (mm) from the peak the score has fallen by 0.05, from the parabola. Wide = depth poorly known
    width = np.where(inner, np.abs(gap) * np.sqrt(0.1 / np.maximum(-bend, 1e-6)), 99.0).clip(0, 99)
    # how far the best plane stands above every plane more than APART away: smooth shading matches at any depth
    planes = np.arange(len(score))[:, None, None]
    rest = np.where(np.abs(planes - p) > APART, score, -2).max(0)
    lead = np.where(rest > -2, best - rest, 2.0)  # no other plane in range: the hull leaves no choice
    return np.where(best > -2, d, np.nan).astype(np.float32), best.astype(np.float32), np.stack([lead, width]).astype(np.float32)


def depth_map_pyramid(scan, smalls, i):
    """depth_map at full size, and at each smaller size where the finer ones found no good match.

    smalls: [(factor, scaled scan), ...]. Dark or plain patches have no detail in a 7 pixel window but often do in
    a 14 or 28 pixel one. Returns depth, score and the size each pixel came from (0 = none).
    """
    depth, score, _, _ = depth_map(scan, i)
    extra = depth_map.extra
    size = np.where(score > PYRAMID_SCORE, 1, 0).astype(np.uint8)
    for f, small in smalls:
        d, s, _, _ = depth_map(small, i, min_std=MIN_STD / f ** 0.5, step=STEP * f)
        up = lambda a: cv2.resize(a, (small.w * f, small.h * f), interpolation=cv2.INTER_NEAREST)
        d, s, e = up(d), up(s), np.stack([up(a) for a in depth_map.extra])
        part = np.s_[:d.shape[0], :d.shape[1]]
        take = (size[part] == 0) & (s > PYRAMID_SCORE)
        depth[part][take] = d[take]
        score[part][take] = s[take]
        extra[0][part][take], extra[1][part][take] = e[0][take], e[1][take]
        size[part][take] = f
    depth_map_pyramid.extra = np.stack([extra[0], extra[1], size.astype(np.float32)])  # lead, width, size
    return depth, score, size


def depth_map(scan, i, level=True, min_std=MIN_STD, step=STEP):
    """Depth [h, w] (nan where none) and match score [h, w] of frame i."""
    near, far = scan.hull_range(i)
    ref = Ref(scan, i, near)
    others = neighbours(scan, i)
    cnear, cfar = ref.cut(near), ref.cut(far)
    planes = np.arange(np.nanmin(near) - 1, np.nanmax(far) + 1 + step, step)
    score = family(ref, others, np.float64([0, 0, 1]), planes)
    depth, best, lead = pick(score, lambda p: np.full(ref.shape, planes[p], np.float32), cnear, cfar)
    if level:  # planes level with the page, at height h above it: world z = -h
        top = -scan.hull["verts"][:, 2].min()
        heights = np.arange(0, top + 1 + step, step)[::-1]  # from the top down, so depth grows with the index
        normal = scan.R[i] @ [0, 0, 1.0]
        base = normal @ scan.t[i]
        along = ref.ray @ normal
        score = family(ref, others, normal, base - heights)
        depth2, best2, lead2 = pick(score, lambda p: ((base - heights[p]) / along).astype(np.float32), cnear, cfar)
        take = best2 > best
        depth, best, lead = np.where(take, depth2, depth), np.where(take, best2, best), np.where(take, lead2, lead)
        level_won = take
    flat = np.sqrt(ref.var) < min_std
    best = np.where(flat | (ref.on == 0) | ~np.isfinite(depth) | (lead[0] < MIN_LEAD), -1, best)
    depth_map.lead = lead[0]  # kept for try_lead.py
    extra = np.zeros((2, scan.h, scan.w), np.float32)  # lead and width of the peak, for fuse.py to judge by
    extra[:, ref.y0:ref.y1, ref.x0:ref.x1] = lead
    depth_map.extra = extra
    full_d, full_s = np.full((scan.h, scan.w), np.nan, np.float32), np.full((scan.h, scan.w), -1, np.float32)
    full_d[ref.y0:ref.y1, ref.x0:ref.x1] = np.where(best > -1, depth, np.nan)
    full_s[ref.y0:ref.y1, ref.x0:ref.x1] = best
    return full_d, full_s, near, far
