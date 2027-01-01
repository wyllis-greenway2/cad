"""Track "wrap": unwrap the carved model's surface into flat charts, fill them from the frames, read relief off the
flat picture, press it back. Library; the run scripts are run_block.py, run_cup.py, run_mug.py.

A chart is a grid of points on the model's skin with a pitch in mm: P [H,W,3] world, N [H,W,3] outward normal,
eu, ev [H,W,3] unit directions of a step along a row (u) and down a column (v). Relief is a height map h [H,W]
in mm along N (positive stands out).

Three routes to relief from a chart:
  depth    Depth Anything V2 Small on the flat picture (the Impression tool's model), broad shape taken out;
           depth_tiles is the same on 32 to 50 mm windows with the fine contrast raised, for faint relief
  shade    the picture's fine light and shade, cleaned in the spirit of app/src/scan3d/compiler/detail.ts
  ps       photometric stereo: per spot, brightness over the frames against the lamp's direction in each frame
           (needs a capture where the light turns relative to the object: turntable, or the page turned by hand)
"""
import os
import sys
from dataclasses import dataclass
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "2")
sys.modules["openvino_telemetry"] = None  # openvino would phone home; made unimportable it is skipped

import cv2  # noqa: E402
import numpy as np  # noqa: E402
from scipy import ndimage  # noqa: E402

THREADS = int(os.environ.get("WRAP_THREADS", "2"))
cv2.setNumThreads(THREADS)
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "bench"))
WORK = Path(os.environ.get("WRAP_WORK", "/tmp/claude-0/s/895284824290/scratchpad/wrap"))
MODEL = HERE.parents[3] / "app/src/scan3d/model/depth-anything-v2-small.onnx"
PITCH = 0.2  # mm a chart pixel (the frames have about 0.4 mm a pixel)


# ---------------------------------------------------------------- charts
@dataclass
class Chart:
    P: np.ndarray
    N: np.ndarray
    eu: np.ndarray
    ev: np.ndarray
    pitch: float
    wrap: bool = False  # columns go round (a cylinder's unroll)
    name: str = ""
    frame: tuple = ()  # how a world point finds its cell: see cell_of


def sample(field, axes, pts):
    """The field at world points, between the grid's points."""
    idx = [(pts[..., k] - axes[k][0]) / (axes[k][1] - axes[k][0]) for k in range(3)]
    return ndimage.map_coordinates(field, idx, order=1, mode="nearest")


def crossing(field, axes, start, step, count):
    """Walk from `start` [..,3] along `step` [..,3] (mm a step): how many steps until the field turns positive."""
    prev = sample(field, axes, start)
    out = np.full(start.shape[:-1], np.nan)
    for k in range(1, count):
        now = sample(field, axes, start + k * step)
        hit = np.isnan(out) & (prev <= 0) & (now > 0)
        out[hit] = k - 1 + prev[hit] / (prev[hit] - now[hit])
        prev = now
    return out


def fill(a):
    """nan cells take the nearest value."""
    bad = np.isnan(a)
    if not bad.any():
        return a
    i = ndimage.distance_transform_edt(bad, return_distances=False, return_indices=True)
    return a[tuple(i)]


def plane_chart(field, axes, o, eu, ev, n, wu, wv, pitch=PITCH, flat=False, smooth=2.0, name=""):
    """A flat chart: origin o, u along eu (wu mm), v along ev (wv mm), n the outward normal of the plane.
    The base is the model's skin over that plane (a height map, smoothed over `smooth` mm), or with flat=True the
    plane itself."""
    o, eu, ev, n = (np.float64(a) for a in (o, eu, ev, n))
    u, v = np.meshgrid(np.arange(pitch / 2, wu, pitch), np.arange(pitch / 2, wv, pitch))
    flatp = o + u[..., None] * eu + v[..., None] * ev
    if flat:
        B = np.zeros(u.shape)
    else:
        reach = 14.0
        B = reach - 0.25 * crossing(field, axes, flatp + reach * n, -0.25 * n, int(2 * reach / 0.25))
        B = ndimage.gaussian_filter(fill(B), smooth / pitch, mode="nearest")
    P = flatp + B[..., None] * n
    gv, gu = np.gradient(B, pitch)
    N = n - gu[..., None] * eu - gv[..., None] * ev
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    EU = eu + gu[..., None] * n
    EV = ev + gv[..., None] * n
    return Chart(P, N, EU / np.linalg.norm(EU, axis=-1, keepdims=True), EV / np.linalg.norm(EV, axis=-1, keepdims=True),
                 pitch, False, name, ("plane", o, eu, ev, n, wu, wv))


def cyl_chart(field, axes, centre, h0, h1, pitch=PITCH, smooth=2.0, name="wall", rmax=80.0, radius=None):
    """A cylinder unroll round the upright axis through centre (x, y): columns are the direction round the axis,
    rows the height (row 0 is the TOP, so the picture stands upright). The base is the model's outer skin,
    smoothed over `smooth` mm, or with radius given an exact cylinder."""
    hs = np.arange(h1 - pitch / 2, h0, -pitch)
    if radius is None:
        az0 = np.radians(np.arange(0, 360, 1.0))
        a, h = np.meshgrid(az0, hs[::5])
        out = np.stack([np.cos(a), np.sin(a), np.zeros_like(a)], -1)
        start = np.stack([centre[0] + rmax * np.cos(a), centre[1] + rmax * np.sin(a), -h], -1)
        r = rmax - 0.25 * crossing(field, axes, start, -0.25 * out, int(rmax / 0.25))
        rmean = float(np.nanmedian(r))
    else:
        rmean = radius
    na = int(round(2 * np.pi * rmean / pitch))
    az = (np.arange(na) + 0.5) * 2 * np.pi / na
    a, h = np.meshgrid(az, hs)
    out = np.stack([np.cos(a), np.sin(a), np.zeros_like(a)], -1)
    up = np.float64([0, 0, -1])
    if radius is None:
        start = np.stack([centre[0] + rmax * np.cos(a), centre[1] + rmax * np.sin(a), -h], -1)
        r = rmax - 0.25 * crossing(field, axes, start, -0.25 * out, int(rmax / 0.25))
        s = smooth / pitch
        r = ndimage.gaussian_filter(fill(r), (s, s), mode=("nearest", "wrap"))
    else:
        r = np.full(a.shape, float(radius))
    P = np.stack([centre[0] + r * np.cos(a), centre[1] + r * np.sin(a), -h], -1)
    tang = np.stack([-np.sin(a), np.cos(a), np.zeros_like(a)], -1)
    dr_da = (np.roll(r, -1, 1) - np.roll(r, 1, 1)) / (2 * (az[1] - az[0]))
    dr_dh = -np.gradient(r, pitch, axis=0)  # rows go down
    EU = tang * r[..., None] + dr_da[..., None] * out
    EU /= np.linalg.norm(EU, axis=-1, keepdims=True)
    EV = -(up + dr_dh[..., None] * out)  # a step down a column is a step down the wall
    EV /= np.linalg.norm(EV, axis=-1, keepdims=True)
    N = np.cross(EU, -EV)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    N *= np.sign(np.einsum("hwk,hwk->hw", N, out))[..., None]
    return Chart(P, N, EU, EV, pitch, True, name, ("cyl", np.float64(centre), hs, az, r))


def box_faces(field, axes, inset=0.0):
    """Top and four sides of a box-like model, found on the model itself: the smallest rectangle round its footprint
    at half height, and its top. Returns {name: (o, eu, ev, n, wu, wv)} for plane_chart, and the top's height."""
    inside = field > 0
    heights = -axes[2]
    top = float(heights[inside.any((0, 1))].max())
    k = int(np.argmin(np.abs(heights - top / 2)))
    xs, ys = np.nonzero(field[:, :, k] > 0)
    (cx, cy), (w, h), ang = cv2.minAreaRect(np.float32(np.c_[axes[0][xs], axes[1][ys]]))
    ang = np.radians(ang)
    if w < h:
        w, h, ang = h, w, ang + np.pi / 2
    a = np.float64([np.cos(ang), np.sin(ang), 0])  # the long side
    if abs(a[0]) > abs(a[1]) and a[0] < 0 or abs(a[1]) >= abs(a[0]) and a[1] < 0:
        a = -a
    b = np.float64([-a[1], a[0], 0])
    up = np.float64([0, 0, -1])
    c = np.float64([cx, cy, 0])
    w, h = w + 1 - 2 * inset, h + 1 - 2 * inset  # cell middles to the skin, about
    faces = {"top": (c - a * w / 2 - b * h / 2 + up * top, a, b, up, w, h)}
    # sides: u runs so that (eu, ev=down, n) is right-handed enough for a picture seen from outside
    for name, n, along, length in (("side-b", -b, a, w), ("side+b", b, -a, w), ("side-a", -a, -b, h), ("side+a", a, b, h)):
        half = h / 2 if name.startswith("side-b") or name.startswith("side+b") else w / 2
        o = c + n * half - along * length / 2 + up * top
        faces[name] = (o, along, -up, n, length, top)
    return faces, top


def lift(chart, h):
    return chart.P + h[..., None] * chart.N


def moved(chart, d, stride=1):
    """The chart with its base moved d mm INTO the model along its normals (every `stride`-th cell only)."""
    c = lambda a: a[::stride, ::stride]
    return Chart(c(chart.P) - d * c(chart.N), c(chart.N), c(chart.eu), c(chart.ev), chart.pitch * stride, chart.wrap, chart.name, chart.frame)


def sweep_offset(case, chart, offsets, noisy=True, occluder=None, stride=3, floor=0.45):
    """How far inside (+) or outside (-) the chart's base does the real skin lie? The outline carve swells by some
    tenths of a mm to a few mm, and a picture laid on a skin that is off slides with the angle of view. For each
    trial offset every frame is laid on the moved skin and the spread of the frames' fine brightness at a cell is
    measured against the spread of the mean picture: least where the frames agree. Returns the best offset (mm,
    between the trial values by a parabola) and the curve."""
    curve = []
    for d in offsets:
        ch = moved(chart, d, stride)
        stack, facing = gather(case, ch, noisy=noisy, occluder=occluder)
        w = weights(facing, 2.0, floor)
        g = np.log(stack.astype(np.float32) @ np.float32([0.114, 0.587, 0.299]) + 8)
        g = g - np.stack([blur(x, 3.0 / ch.pitch, ch.wrap) for x in g])
        mean = (w * g).sum(0) / np.maximum(w.sum(0), 1e-9)
        var = (w * (g - mean) ** 2).sum(0) / np.maximum(w.sum(0), 1e-9)
        m = (w > 0).sum(0) >= 4
        e = max(2, int(3 / ch.pitch))
        m[:e], m[-e:] = False, False
        if not ch.wrap:
            m[:, :e], m[:, -e:] = False, False
        curve.append(float(var[m].mean() / (np.var(mean[m]) + 1e-12)))
    i = int(np.argmin(curve))
    best = float(offsets[i])
    if 0 < i < len(curve) - 1:
        den = curve[i - 1] - 2 * curve[i] + curve[i + 1]
        if den > 0:
            best += 0.5 * (curve[i - 1] - curve[i + 1]) / den * float(offsets[1] - offsets[0])
    return best, curve


# ---------------------------------------------------------------- filling a chart from the frames
def gather(case, chart, noisy=True, frames=None, occluder=None, shifts=None, min_facing=0.25):
    """Every frame laid onto the chart. Returns stack uint8 [n,H,W,3] (BGR) and facing float16 [n,H,W]: the cosine
    between the spot's normal and the line to the camera, 0 where the frame does not show the spot.
    occluder: (verts, tris) of the model, to leave out spots hidden behind another part (a handle).
    shifts [n,2]: per frame, move the chart's points by that many mm along eu, ev (from align())."""
    frames = range(case.n) if frames is None else frames
    H, W = chart.P.shape[:2]
    stack = np.zeros((len(frames), H, W, 3), np.uint8)
    facing = np.zeros((len(frames), H, W), np.float16)
    scene = None
    if occluder is not None:
        import open3d as o3d
        scene = o3d.t.geometry.RaycastingScene(nthreads=THREADS)
        scene.add_triangles(np.float32(occluder[0]), np.uint32(occluder[1]))
    K = case.K
    for j, i in enumerate(frames):
        im = cv2.undistort(case.frame(i), K, case.dist)
        R, t = case.cam(i, noisy)
        C = case.centre(i, noisy)
        P = chart.P
        if shifts is not None:
            P = P + shifts[j, 0] * chart.eu + shifts[j, 1] * chart.ev
        to = C - P
        dist = np.linalg.norm(to, axis=-1)
        f = np.einsum("hwk,hwk->hw", to, chart.N) / dist
        p = P @ R.T + t
        x = (p[..., 0] / p[..., 2] * K[0, 0] + K[0, 2]).astype(np.float32)
        y = (p[..., 1] / p[..., 2] * K[1, 1] + K[1, 2]).astype(np.float32)
        ok = (f > min_facing) & (x > 2) & (x < case.width - 3) & (y > 2) & (y < case.height - 3)
        if scene is not None and ok.any():
            d = to[ok] / dist[ok][:, None]
            start = P[ok] + 1.5 * chart.N[ok] + 0.5 * d  # start just off the skin, walk to the camera
            hit = scene.cast_rays(np.float32(np.c_[start, d]))["t_hit"].numpy()
            sub = ok[ok]
            sub[hit < dist[ok] - 3] = False
            ok[ok] = sub
        stack[j] = cv2.remap(im, x, y, cv2.INTER_CUBIC)
        facing[j] = np.where(ok, f, 0)
    return stack, facing


def grey(stack):
    """Linear light 0..1 from BGR uint8."""
    g = stack.astype(np.float32) @ np.float32([0.114, 0.587, 0.299]) / 255
    return g ** 2.2


def blur(a, sigma, wrap=False):
    return ndimage.gaussian_filter(a, sigma, mode=("nearest", "wrap") if wrap else "nearest")


def blur_masked(a, w, sigma, wrap=False):
    """Blur of a where w says it counts."""
    return blur(a * w, sigma, wrap) / np.maximum(blur(w.astype(np.float32), sigma, wrap), 1e-4)


def highpass(a, sigma_px, wrap=False, mask=None):
    if mask is None:
        return a - blur(a, sigma_px, wrap)
    return np.where(mask, a - blur_masked(np.where(mask, a, 0), mask.astype(np.float32), sigma_px, wrap), 0)


def weights(facing, power=6.0, floor=0.5):
    """Square views count most: (facing - floor) ** power, so that a spot is filled by the few frames that see it
    most squarely, and the share goes over smoothly from one frame to the next."""
    return np.clip(facing.astype(np.float32) - floor, 0, None) ** power


def blend(stack, facing, mode="square", power=6.0, floor=0.5):
    """One picture from the stack, BGR float 0..255, and the mask of filled cells.
    square: mean weighted towards the squarest views. median: the middle value of the views over `floor`."""
    w = weights(facing, power, floor)
    total = w.sum(0)
    if mode == "median":
        s = np.where(w[..., None] > 0, stack.astype(np.float32), np.nan)
        out = np.nan_to_num(np.nanmedian(s, 0))
    else:
        out = np.einsum("nhw,nhwc->hwc", w, stack.astype(np.float32)) / np.maximum(total, 1e-9)[..., None]
    return out, total > 0


def align(chart, stack, facing, reach_mm=1.6, floor=0.5):
    """Per frame, the shift (mm along eu, ev) that lays its fine brightness best over the blend of all frames.
    The cameras are about half a pixel out per frame and the base shape is off by up to a millimetre; both show
    as a small slide of the frame on the chart."""
    ref, _ = blend(stack, facing)
    fine = lambda im: highpass(np.log(im.astype(np.float32) @ np.float32([0.114, 0.587, 0.299]) + 8), 1.5 / chart.pitch, chart.wrap)
    reffine = fine(ref)
    r = int(round(reach_mm / chart.pitch))
    shifts = np.zeros((len(stack), 2))
    peak = np.zeros(len(stack))
    for j in range(len(stack)):
        m = facing[j] > floor
        if m.sum() < 2000:
            continue
        ys, xs = np.nonzero(m)
        if chart.wrap and xs.min() == 0 and xs.max() == m.shape[1] - 1:  # the patch runs over the seam: turn it
            roll = m.shape[1] // 2
            m, f, ref_j = np.roll(m, roll, 1), np.roll(fine(stack[j]), roll, 1), np.roll(reffine, roll, 1)
            ys, xs = np.nonzero(m)
        else:
            f, ref_j = fine(stack[j]), reffine
        y0, y1, x0, x1 = ys.min() + r, ys.max() - r, xs.min() + r, xs.max() - r
        if y1 - y0 < 20 or x1 - x0 < 20:
            continue
        tpl = np.where(m, f, 0)[y0:y1, x0:x1].astype(np.float32)
        win = ref_j[y0 - r:y1 + r, x0 - r:x1 + r].astype(np.float32)
        res = cv2.matchTemplate(win, tpl, cv2.TM_CCORR_NORMED)
        _, peak[j], _, (bx, by) = cv2.minMaxLoc(res)
        sub = [0.0, 0.0]
        for k, (b, line) in enumerate(((bx, res[by]), (by, res[:, bx]))):
            if 0 < b < len(line) - 1:
                den = line[b - 1] - 2 * line[b] + line[b + 1]
                sub[k] = 0.5 * (line[b - 1] - line[b + 1]) / den if den < 0 else 0.0
        # the frame's cell (x, y) shows what the blend has at (x + dx, y + dy): sample the frame dx, dy further back
        shifts[j] = -(bx - r + sub[0]) * chart.pitch, -(by - r + sub[1]) * chart.pitch
    return shifts, peak


# ---------------------------------------------------------------- route "depth": the Impression tool's model
_engine = {}


def depth_net(rgb01):
    """Depth Anything V2 Small on an RGB float picture [h,w,3] (0..1), sides multiples of 14. Larger = nearer."""
    if "core" not in _engine:
        import openvino
        _engine["core"] = openvino.Core()
    h, w = rgb01.shape[:2]
    if (h, w) not in _engine:
        net = _engine["core"].read_model(str(MODEL))
        net.reshape([1, 3, h, w])
        _engine[h, w] = _engine["core"].compile_model(net, "CPU", {"INFERENCE_PRECISION_HINT": "f32", "INFERENCE_NUM_THREADS": THREADS})
    a = ((rgb01 - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None].astype(np.float32)
    return _engine[h, w](a)[0][0]


def read(rgb01, long):
    """The picture read at `long` points on its longer side (as depth.ts inputOf), answer at the picture's own size."""
    h, w = rgb01.shape[:2]
    side = lambda s: 14 * max(2, round(s * long / max(w, h) / 14))
    d = depth_net(cv2.resize(rgb01, (side(w), side(h)), interpolation=cv2.INTER_AREA if long < max(w, h) else cv2.INTER_CUBIC))
    return cv2.resize(d, (w, h), interpolation=cv2.INTER_LINEAR)


def read_sharp(rgb01, first=518, large=1288, points=610_000, half=0.56):
    """depth.ts readSharp: once whole at `first`, then two larger halves; of each half only what is finer is taken."""
    h, w = rgb01.shape[:2]
    whole = read(rgb01, first)
    total, weight = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
    across = w >= h
    side = int(np.ceil(max(w, h) * half))
    lap = 2 * side - max(w, h)
    for second in (False, True):
        sl = (slice(None), slice(w - side, w) if second else slice(0, side)) if across else (slice(h - side, h) if second else slice(0, side), slice(None))
        piece = rgb01[sl]
        bh, bw = piece.shape[:2]
        near = read(piece, min(large, round(np.sqrt(points * max(bw, bh) / min(bw, bh)))))
        under = whole[sl]
        scale = ((near - near.mean()) * (under - under.mean())).sum() / max(((near - near.mean()) ** 2).sum(), 1e-12)
        apart = under.mean() + scale * (near - near.mean()) - under
        apart = apart - blur(apart, max(bw, bh) / 16 * 1.7)  # three box blurs of r are about a bell of 1.7 r
        along = np.arange(bw if across else bh, dtype=np.float32)
        share = np.clip((along if second else along[::-1]) / lap, 1e-4, 1)
        share = np.broadcast_to(share[None, :] if across else share[:, None], (bh, bw))
        total[sl] += share * apart
        weight[sl] += share
    return whole + total / np.maximum(weight, 1e-9)


def whole(bgr, filled):
    """The picture with its unfilled cells painted over from round about (a black hole reads as the deepest relief)."""
    if filled is None or filled.all():
        return bgr
    return cv2.inpaint(np.uint8(np.clip(bgr, 0, 255)), np.uint8(~filled) * 255, 5, cv2.INPAINT_TELEA).astype(np.float32)


def relief_depth(bgr, chart, broad_mm=6.0, sharp=True, pad_mm=8.0, filled=None, boost=1.0):
    """Relief from the depth model on the flat picture: its reading less its own broad shape (the carve has that).
    No scale: the model's numbers are not millimetres. A cylinder's picture is read with its ends wrapped on.
    boost: the picture's fine contrast (finer than broad_mm) is multiplied by this first; a faint emboss on a
    one-colour wall is a few grey levels, which the model passes over."""
    bgr = whole(bgr, filled)
    if boost != 1.0:
        soft = np.stack([blur(bgr[..., c], broad_mm / chart.pitch, chart.wrap) for c in range(3)], -1)
        bgr = soft + boost * (bgr - soft)
    rgb = np.clip(bgr[..., ::-1] / 255, 0, 1).astype(np.float32)
    pad = int(pad_mm / chart.pitch)
    if chart.wrap:
        rgb = np.concatenate([rgb[:, -pad:], rgb, rgb[:, :pad]], 1)
    d = read_sharp(rgb) if sharp else read(rgb, 518)
    if chart.wrap:
        d = d[:, pad:-pad]
    return highpass(d, broad_mm / chart.pitch, chart.wrap), d


def relief_depth_tiles(bgr, chart, tile_mm=40.0, broad_mm=6.0, boost=6.0, filled=None, side=518, parts=False):
    """The depth model on small overlapping windows of the chart (each blown up to `side` points), for relief too
    faint and too small to be read off the whole chart at once. Each window's reading has its broad part taken out
    and is brought to one spread before the windows are joined, since the model's scale is its own in every window.
    parts=True: also the join without that step (the model's own units) and each window's spread, with its place."""
    bgr = whole(bgr, filled)
    soft = np.stack([blur(bgr[..., c], broad_mm / chart.pitch, chart.wrap) for c in range(3)], -1)
    rgb = np.clip((soft + boost * (bgr - soft))[..., ::-1] / 255, 0, 1).astype(np.float32)
    H, W = rgb.shape[:2]
    t = int(tile_mm / chart.pitch)
    if chart.wrap:
        rgb = np.concatenate([rgb, rgb[:, :t]], 1)
    total, weight = np.zeros(rgb.shape[:2], np.float32), np.zeros(rgb.shape[:2], np.float32)
    plain, spreads = np.zeros(rgb.shape[:2], np.float32), []
    th = min(t, H)
    win = np.outer(np.hanning(th + 2)[1:-1], np.hanning(t + 2)[1:-1]).astype(np.float32) + 1e-3
    ys = sorted(set(list(range(0, H - th, th // 2)) + [H - th]))
    for y in ys:
        for x in range(0, rgb.shape[1] - t + 1, t // 2):
            piece = rgb[y:y + th, x:x + t]
            d = cv2.resize(depth_net(cv2.resize(piece, (side, 14 * round(side * th / t / 14)), interpolation=cv2.INTER_CUBIC)), (t, th))
            d = d - blur(d, broad_mm / chart.pitch)
            total[y:y + th, x:x + t] += win * d / (d.std() + 1e-9)
            plain[y:y + th, x:x + t] += win * d
            spreads.append((y, x % W, float(d.std())))
            weight[y:y + th, x:x + t] += win
    if chart.wrap:
        total[:, :t] += total[:, W:]
        plain[:, :t] += plain[:, W:]
        weight[:, :t] += weight[:, W:]
        total, plain, weight = total[:, :W], plain[:, :W], weight[:, :W]
    if parts:
        return total / np.maximum(weight, 1e-6), plain / np.maximum(weight, 1e-6), spreads
    return total / np.maximum(weight, 1e-6)


# ---------------------------------------------------------------- route "shade": detail.ts in short
def along_lines(f, turns=2, reach=5):
    """f smoothed along its own ridges and grooves (straight steps along the local direction), never across."""
    g = blur(f, 1)
    gy, gx = np.gradient(g)
    r = max(3, max(f.shape) // 120)
    sxx, syy, sxy = blur(gx * gx, r), blur(gy * gy, r), blur(gx * gy, r)
    ang = 0.5 * np.arctan2(2 * sxy, sxx - syy) + np.pi / 2
    dx, dy = np.cos(ang).astype(np.float32), np.sin(ang).astype(np.float32)
    yy, xx = np.mgrid[:f.shape[0], :f.shape[1]].astype(np.float32)
    wts = [np.exp(-(((k + 1) / (0.6 * reach)) ** 2)) for k in range(reach)]
    out = f.astype(np.float32)
    for _ in range(turns):
        total, weight = out.copy(), 1.0
        for sign in (1, -1):
            for k in range(reach):
                total += wts[k] * cv2.remap(out, xx + sign * (k + 1) * dx, yy + sign * (k + 1) * dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
                weight += wts[k]
        out = total / weight
    return out


def cleaned(f, inside, quiet=0.35, full=0.88, gain=1.7):
    """detail.ts cleaned(): specks out, smoothed along lines, what is faint taken to nothing, tops levelled."""
    lined = along_lines(ndimage.median_filter(f, 3))
    sizes = np.abs(lined[inside])
    q = np.quantile(sizes, quiet)
    top = max(1e-6, np.quantile(sizes, full) - q)
    return gain * blur(top * np.tanh(np.sign(lined) * np.maximum(0, np.abs(lined) - q) / top), 1)


def shadows(light, dim=0.08, dark=0.3):
    """detail.ts shadows(): 1 where the picture is darker than round about, and just beside."""
    side = max(light.shape)
    v = np.log(light + 0.05)
    wide = max(1, side // 40)
    d = np.clip((blur(v, wide * 1.2) - blur(v, 1) - dim) / (dark - dim), 0, 1)
    return blur(ndimage.maximum_filter(d, 2 * max(1, round(side / 213)) + 1), max(1, round(side / 320)) * 1.2)


def relief_shade(bgr, chart, inside, broad_mm=6.0, gate=True):
    """Relief from light and shade as the Impression tool's Fine detail does it: bright stands out, dark is cut in;
    cleaned; with gate=True only in and beside the picture's shadows. Worked at 0.4 mm a cell (the frames' own
    sharpness; detail.ts's cleaning is sized in cells). No scale."""
    k = max(1, round(0.4 / chart.pitch))
    small = cv2.resize(bgr.astype(np.float32), None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA)
    ins = cv2.resize(inside.astype(np.uint8), (small.shape[1], small.shape[0]), interpolation=cv2.INTER_NEAREST) > 0
    light = small @ np.float32([0.114, 0.587, 0.299]) / 255
    side = max(light.shape)
    form = blur(light, 1) - 0.5 * blur(light, side / 12)
    fine = cleaned(form - blur(form, broad_mm / (chart.pitch * k)), ins)
    if gate:
        fine = fine * shadows(light)
    return cv2.resize(fine, (bgr.shape[1], bgr.shape[0]), interpolation=cv2.INTER_LINEAR)


# ---------------------------------------------------------------- route "ps": photometric stereo from the turning
def turn(v, angle):
    c, s = np.cos(angle), np.sin(angle)
    return np.stack([c * v[0] - s * v[1], s * v[0] + c * v[1], v[2] + 0 * c], -1)


def camera_compass(case, centre_xy, noisy=True, frames=None):
    """Direction of each camera round the object's axis, in page coordinates (radians)."""
    frames = range(case.n) if frames is None else frames
    C = np.array([case.centre(i, noisy) for i in frames])
    return np.arctan2(C[:, 1] - centre_xy[1], C[:, 0] - centre_xy[0])


def lamp_dirs(compass, side, elevation):
    """The lamp in page coordinates per frame, if camera and lamp stand still and the page turns: it keeps its
    height (`elevation` above the table) and sits `side` radians round from the camera's compass direction."""
    a = compass + side
    return np.stack([np.cos(elevation) * np.cos(a), np.cos(elevation) * np.sin(a), -np.sin(elevation) * np.ones_like(a)], -1)


def fit_lamp(samples, compass, one_paint=False, elevation=None):
    """Find the lamp (side, elevation) and the share of light from all round, from coarse shading alone.
    samples: list of (normal [3], brightness [n] with nan where unseen) for coarse patches of the model's skin.
    Model: brightness = paint * (ambient + max(0, normal . lamp)); paint is free per patch, or with one_paint the
    same everywhere. With paint free per patch a box's top and a wall say nothing of the lamp's height (on a wall
    only ambient / cos(elevation) shows): then give `elevation` (radians) and only side and ambient are found."""
    normals = np.array([s[0] for s in samples])
    I = np.array([s[1] for s in samples])
    seen = np.isfinite(I)
    I0 = np.nan_to_num(I)
    best = (np.inf,)
    elevs = np.radians(np.arange(15, 86, 10)) if elevation is None else [elevation]
    grid = [(s, e, a) for s in np.radians(np.arange(0, 360, 10)) for e in elevs for a in (0.1, 0.25, 0.5, 1.0, 2.0)]
    for rnd in range(2):
        for s, e, a in grid:
            m = (a + np.clip(normals @ lamp_dirs(compass, s, e).T, 0, None)) * seen
            paint = (I0 * m).sum(1) / np.maximum((m * m).sum(1), 1e-9)
            if one_paint:
                paint = np.full(len(I0), (I0 * m).sum() / max((m * m).sum(), 1e-9))
            err = (((I0 - paint[:, None] * m) * seen) ** 2).sum() / (I0 ** 2).sum()
            if err < best[0]:
                best = (err, s, e, a)
        _, s0, e0, a0 = best
        grid = [(s0 + ds, e0 + de, a0 * fa) for ds in np.radians([-6, -3, 0, 3, 6]) for de in (np.radians([-6, -3, 0, 3, 6]) if elevation is None else [0.0]) for fa in (0.7, 0.85, 1, 1.2, 1.4)]
    return dict(residual=float(best[0]), side=float(best[1]), elevation=float(best[2]), ambient=float(best[3]))


def coarse_samples(chart, stack, facing, cell_mm=4.0, floor=0.4):
    """Patches of a chart for fit_lamp: mean normal and mean linear brightness per frame."""
    k = int(round(cell_mm / chart.pitch))
    H, W = facing.shape[1] // k, facing.shape[2] // k
    box = lambda a: a[:H * k, :W * k].reshape(H, k, W, k, *a.shape[2:]).mean((1, 3))
    n = box(chart.N).reshape(-1, 3)
    out = np.full((len(stack), H * W), np.nan, np.float32)
    for j in range(len(stack)):
        ok = box((facing[j] > floor).astype(np.float32)).ravel() > 0.99
        out[j, ok] = box(grey(stack[j])).ravel()[ok]
    keep = np.isfinite(out).sum(0) >= 6
    return [(n[i] / np.linalg.norm(n[i]), out[:, i]) for i in np.nonzero(keep)[0]]


def relief_ps(chart, stack, facing, lamps, ambient, floor=0.35, lit=0.1, broad_mm=6.0, rounds=3, fit_q=True, sharp=0.7):
    """Photometric stereo, small slopes round the base skin. Per frame the fine brightness is
        log(I / its own broad part) = paint + p * a + q * b,   a = -(eu . lamp) / (ambient + N . lamp), b the same with ev
    (the base skin's own shading is the broad part and divides out; so do the phone's exposure and uneven light).
    Per cell, over its frames: least squares for paint, p = dh/du and q = dh/dv. Paint is one number per cell in
    every frame, so it does not leak into p and q as long as a and b change enough over the frames.
    fit_q=False: only paint and p (for a wall under a lamp that keeps its height, where b hardly changes).
    lit: a frame counts for a cell only with the lamp well in front of the base skin (near the edge of the light the
    model is too steep). sharp: a blurred frame shows the same relief at a fraction of the contrast, which would
    read as another lamp; each frame's fine contrast (rms, so the side the lamp stands on does not matter) is
    measured against that of all frames on the same cells, and frames under `sharp` times the middle frame's are left
    out (grazing light also raises contrast, so the best frames are no yardstick).
    Returns relief mm, (p, q), fine paint (log), the cells that had frames enough, and the frames' contrast."""
    n = len(stack)
    s = broad_mm / chart.pitch
    k = 3 if fit_q else 2
    M = np.zeros(facing.shape[1:] + (k, k), np.float32)
    rhs = np.zeros(facing.shape[1:] + (k,), np.float32)
    rows = []
    for j in range(n):
        seen = (facing[j] > 0.25).astype(np.float32)
        base = chart.N @ lamps[j]
        w = np.clip((facing[j].astype(np.float32) - floor) / 0.2, 0, 1) * np.clip((base - lit) / 0.15, 0, 1)
        if not (w > 0).any():
            rows.append(None)
            continue
        I = grey(stack[j]) + 1e-3
        r = np.log(I) - np.log(np.maximum(blur_masked(I * seen, seen, s, chart.wrap), 1e-3))
        den = ambient + np.clip(base, 0.02, None)
        B = [np.ones_like(r), -(chart.eu @ lamps[j]) / den] + ([-(chart.ev @ lamps[j]) / den] if fit_q else [])
        rows.append((w.astype(np.float32), r.astype(np.float32), [b.astype(np.float32) for b in B]))
    live = [row for row in rows if row is not None]
    power = sum(row[0] * row[1] ** 2 for row in live) / np.maximum(sum(row[0] for row in live), 1e-6)  # per cell, all frames
    gain = np.array([np.nan if row is None else float(np.sqrt((row[0] * row[1] ** 2).sum() / max((row[0] * power).sum(), 1e-9))) for row in rows])
    if sharp > 0:
        limit = sharp * np.nanmedian(gain)
        rows = [None if row is None or gain[j] < limit else row for j, row in enumerate(rows)]
    sol = None
    for it in range(rounds):
        M[:], rhs[:] = 0, 0
        for row in rows:
            if row is None:
                continue
            w, r, B = row
            if sol is not None:  # frames far off the fit (a highlight, a cast shadow) count less
                res = r - sum(sol[..., i] * B[i] for i in range(k))
                w = w / (1 + (res / spread) ** 2)
            for a in range(k):
                rhs[..., a] += w * B[a] * r
                for b in range(k):
                    M[..., a, b] += w * B[a] * B[b]
        sol = np.linalg.solve(M + 1e-4 * np.eye(k, dtype=np.float32), rhs[..., None])[..., 0]
        tot, cnt = 0, 0
        for row in rows:
            if row is not None:
                w, r, B = row
                tot = tot + w * (r - sum(sol[..., i] * B[i] for i in range(k))) ** 2
                cnt = cnt + w
        spread = 1.5 * np.sqrt(tot / np.maximum(cnt, 1e-6)) + 0.01
    count = sum((row[0] > 0.2) for row in rows if row is not None)
    ok = count >= (5 if fit_q else 4)
    p = np.clip(np.where(ok, sol[..., 1], 0), -2, 2)
    q = np.clip(np.where(ok, sol[..., 2], 0), -2, 2) if fit_q else np.zeros_like(p)
    p, q = highpass(p, s, chart.wrap, ok), highpass(q, s, chart.wrap, ok)
    return highpass(integrate(p, q, chart.pitch, chart.wrap), s, chart.wrap), (p, q), sol[..., 0], ok, gain


def integrate(p, q, pitch, wrap=False):
    """Height from slopes p = dh/du, q = dh/dv (least squares, Frankot and Chellappa). Mirrored where it does not wrap."""
    H, W = p.shape
    if wrap:
        p2, q2 = np.concatenate([p, p[::-1]], 0), np.concatenate([q, -q[::-1]], 0)
    else:
        p2 = np.block([[p, -p[:, ::-1]], [p[::-1], -p[::-1, ::-1]]])
        q2 = np.block([[q, q[:, ::-1]], [-q[::-1], -q[::-1, ::-1]]])
    fy, fx = np.meshgrid(np.fft.fftfreq(p2.shape[0]), np.fft.fftfreq(p2.shape[1]), indexing="ij")
    wx, wy = 2 * np.pi * fx, 2 * np.pi * fy
    den = wx ** 2 + wy ** 2
    den[0, 0] = 1
    Z = (-1j * wx * np.fft.fft2(p2) - 1j * wy * np.fft.fft2(q2)) / den
    Z[0, 0] = 0
    return np.real(np.fft.ifft2(Z))[:H, :W] * pitch


# ---------------------------------------------------------------- pressing the relief into the model, and truth
def cell_of(chart, pts):
    """Chart cell (column, row, both as fractions) and height over the chart's frame, for world points [..,3]."""
    if chart.frame[0] == "plane":
        _, o, eu, ev, n, wu, wv = chart.frame
        d = pts - o
        return d @ eu / chart.pitch - 0.5, d @ ev / chart.pitch - 0.5, d @ n
    _, centre, hs, az, r = chart.frame
    a = np.arctan2(pts[..., 1] - centre[1], pts[..., 0] - centre[0]) % (2 * np.pi)
    return a / (az[1] - az[0]) - 0.5, (hs[0] + chart.pitch / 2 + pts[..., 2]) / chart.pitch - 0.5, np.hypot(pts[..., 0] - centre[0], pts[..., 1] - centre[1])


def press(field, axes, pressed, voxel=0.5, reach=5.0, edge=2.0, cuts=()):
    """The model's field on a `voxel` grid with each chart's relief added near that chart's skin.
    pressed: list of (chart, h mm). The field grows by about 1 a mm near the skin, so adding h moves the skin by h.
    cuts: planes (point, outward normal) the model may not pass (a flat face found by the sweep).
    Returns verts, tris, and the fine field with its axes."""
    import baseline
    ax = [np.arange(a[0], a[-1] + 1e-6, voxel) for a in axes]
    pts = np.stack(np.meshgrid(*ax, indexing="ij"), -1)
    F = sample(field, axes, pts).astype(np.float32)
    for point, normal in cuts:
        F = np.minimum(F, -((pts - point) @ normal)).astype(np.float32)
    F0 = F.copy()
    for chart, h in pressed:
        H, W = h.shape
        col, row, height = cell_of(chart, pts)
        if chart.frame[0] == "plane":
            base = ((chart.P - chart.frame[1]) @ chart.frame[4])
            inside = np.minimum(np.minimum(col, W - 1 - col), np.minimum(row, H - 1 - row)) * chart.pitch
        else:
            base = chart.frame[4]
            inside = np.minimum(row, H - 1 - row) * chart.pitch
        mode = "wrap" if chart.wrap else "nearest"
        at = lambda a: ndimage.map_coordinates(a, [row, col], order=1, mode="nearest" if not chart.wrap else "grid-wrap")
        near = np.clip(1.5 - np.abs(height - at(base)) / reach * 1.5, 0, 1) * np.clip(inside / edge, 0, 1)
        near *= np.abs(F0) < reach  # only the skin this chart lies on
        F += (near * at(h)).astype(np.float32)
    verts, tris = baseline.mesh_of(F, ax)
    return verts, tris, F, ax


def truth_height(case, chart, reach=12.0):
    """The true surface's height over the chart's base along its normals, mm (nan where a normal misses it)."""
    import open3d as o3d
    t = case.truth
    scene = o3d.t.geometry.RaycastingScene(nthreads=THREADS)
    scene.add_triangles(np.float32(t["verts"]), np.uint32(t["tris"]))
    start = chart.P + reach * chart.N
    hit = scene.cast_rays(np.float32(np.concatenate([start, -chart.N], -1)))["t_hit"].numpy()
    return np.where(np.isfinite(hit), reach - hit, np.nan)


def compare(rec, true, mask, metric=True):
    """Correlation of two height maps on mask, the slope of rec against true (recovered over true amplitude; only
    meaningful when rec is in mm), and the rms of what is left after the best scale."""
    a, b = rec[mask] - rec[mask].mean(), true[mask] - true[mask].mean()
    corr = float((a * b).sum() / np.sqrt((a * a).sum() * (b * b).sum() + 1e-20))
    slope = float((a * b).sum() / ((b * b).sum() + 1e-20))
    scale = float((a * b).sum() / ((a * a).sum() + 1e-20))  # the slider: rec times this is nearest to true
    return dict(corr=round(corr, 3), amp=round(slope, 3) if metric else None, scale=scale,
                left_mm=round(float(np.sqrt(np.mean((scale * a - b) ** 2))), 3), true_rms=round(float(np.sqrt(np.mean(b * b))), 3))


def shaded(h, pitch, gain=1.0, light=(-0.6, -0.6, 0.55)):
    """A height map drawn as a lit surface (grey picture uint8), to judge relief by eye."""
    gy, gx = np.gradient(h * gain, pitch)
    n = np.stack([-gx, -gy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    l = np.float64(light) / np.linalg.norm(light)
    return np.uint8(np.clip(255 * (0.15 + 0.85 * np.clip(n @ l, 0, 1) / l[2] * 0.75), 0, 255))


def save_jpg(path, im, limit=195_000):
    """Write a jpg under the repo's size limit (quality goes down until it fits)."""
    for q in (85, 75, 65, 55, 45, 35):
        ok, buf = cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, q])
        if len(buf) < limit:
            break
    Path(path).write_bytes(buf.tobytes())
