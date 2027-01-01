"""Is the embossed pattern on the mug's lower outside wall in the stereo depth, or only in the shading?

usage: emboss.py [tag=]        (after run_stereo.py on mug_A and mug_B)
The outside wall is unrolled: direction round the axis (0.5 degree) against height (0.5 mm), on the outline model's
outer skin. Per half, over that half's own 72 frames:
  shade   the frames' fine brightness (grey minus its 5 px blur, over the blur), mean over the views that see the spot
  relief  radius of stereo's confirmed depth points, minus the same smoothed over 3 mm (what stands out or in)
  detail  one-picture depth (methods/mono, after run_mono.py step=1): the network's own fine detail (its number minus
          an 8 crop px blur), turned to mm with that frame's fitted scale, mean over views, minus its 3 mm average
A real pattern must come out the same from both halves, which share no frame. Numbers per band of the wall (lower =
embossed, upper = plain glaze): agreement A to B (correlation) and size (rms) of each map.
Picture: pictures/emboss.jpg (the mug's own surface only, no page).
"""
import sys

import mugc
import numpy as np
from scipy import ndimage

from mugc import cv2
from case import load_case
from measure import frame_of, polar, RS

tag = dict(a.split("=") for a in sys.argv[1:]).get("tag", "")
hf, haxes, _, _ = mugc.load_field(mugc.CASES / "mug_A" / "hull_noisy.npz")
centre, top, handle, radius = frame_of(hf, haxes)
AZ = np.radians(np.arange(0, 360, 0.5))
HS = np.arange(6, 0.9 * top, 0.5)

import measure
measure.AZ = AZ
P = polar(hf, haxes, centre, HS)  # [height, direction, radius]
r0 = (P.shape[2] - 1 - (P > 0)[:, :, ::-1].argmax(2)) * (RS[1] - RS[0])
r0 = ndimage.gaussian_filter(r0, (4, 8), mode=("nearest", "wrap"))
aa, hh = np.meshgrid(AZ, HS)
normal = np.stack([np.cos(aa), np.sin(aa), np.zeros_like(aa)], -1)
pts = np.stack([centre[0] + r0 * np.cos(aa), centre[1] + r0 * np.sin(aa), -hh], -1)
off = np.abs(np.angle(np.exp(1j * (aa - handle))))
body = off > np.radians(45)
lower, upper = body & (hh > 8) & (hh < 0.45 * top), body & (hh > 0.55 * top) & (hh < 0.85 * top)


def smooth_nan(a, sigma):
    w = np.isfinite(a).astype(np.float32)
    s = ndimage.gaussian_filter(np.where(w > 0, a, 0).astype(np.float32), sigma, mode=("nearest", "wrap"))
    return s / np.maximum(ndimage.gaussian_filter(w, sigma, mode=("nearest", "wrap")), 1e-3)


maps = {}
for half in "AB":
    c = load_case(str(mugc.CASES / f"mug_{half}{mugc.SUFFIX}"))
    kept = np.load(mugc.R2 / "results" / f"mug_{half}{mugc.SUFFIX}" / f"stereo{tag}_kept.npz")["depth"]
    K = c.K
    total, count = np.zeros(aa.shape), np.zeros(aa.shape)
    rsum, rcount = np.zeros(aa.shape), np.zeros(aa.shape)
    for i in range(c.n):
        g = cv2.cvtColor(cv2.undistort(c.frame(i), c.K, c.dist), cv2.COLOR_BGR2GRAY).astype(np.float32)
        blur = cv2.GaussianBlur(g, (0, 0), 5)
        fine = (g - blur) / (blur + 10)
        R, t = c.cam(i, True)
        to = c.centre(i, True) - pts
        facing = np.einsum("hak,hak->ha", to / np.linalg.norm(to, axis=-1, keepdims=True), normal)
        p = pts @ R.T + t
        x, y = (p[..., 0] / p[..., 2] * K[0, 0] + K[0, 2]).astype(np.float32), (p[..., 1] / p[..., 2] * K[1, 1] + K[1, 2]).astype(np.float32)
        got = cv2.remap(fine, x, y, cv2.INTER_LINEAR)
        ok = (facing > 0.5) & body & (x > 2) & (x < c.width - 3) & (y > 2) & (y < c.height - 3)
        total[ok] += got[ok]
        count[ok] += 1
        ys, xs = np.nonzero(np.isfinite(kept[i]))
        w = ((np.c_[xs, ys, np.ones(len(xs))] @ np.linalg.inv(K).T) * kept[i][ys, xs][:, None] - t) @ R
        r, h = np.hypot(w[:, 0] - centre[0], w[:, 1] - centre[1]), -w[:, 2]
        a = np.arctan2(w[:, 1] - centre[1], w[:, 0] - centre[0]) % (2 * np.pi)
        ia, ih = np.round(a / AZ[1]).astype(int) % len(AZ), np.round((h - HS[0]) / 0.5).astype(int)
        good = (ih >= 0) & (ih < len(HS))
        good[good] &= np.abs(r[good] - r0[ih[good], ia[good]]) < 3.0  # the outer wall only
        np.add.at(rsum, (ih[good], ia[good]), r[good])
        np.add.at(rcount, (ih[good], ia[good]), 1)
    # one-picture depth (methods/mono), if run_mono.py step=1 was run: the network's fine detail, in mm
    msum, mcount = np.zeros(aa.shape), np.zeros(aa.shape)
    mdir = mugc.R2 / "mono" / f"mug_{half}{mugc.SUFFIX}"
    if (mdir / "z_1_1_hull_1_8_3-2-1.npz").exists():
        sys.path.insert(0, str(mugc.METHODS / "mono"))
        import mono
        d, inv = np.load(mdir / "z_1_1_hull_1_8_3-2-1.npz"), np.load(mdir / "inv_m1.15.npz")["inv"]
        for i, box, z in zip(d["i"], d["boxes"], d["z"]):
            v, ok = inv[i], np.isfinite(z)
            a = np.linalg.lstsq(np.c_[v[ok], np.ones(ok.sum())], 1000 / z[ok], rcond=None)[0][0]  # 1/z = a * inv + b
            out = (z ** 2) / 1000 * a * (v - cv2.GaussianBlur(v, (0, 0), 8))  # mm towards the camera (8 crop px is 2 mm)
            cen, dirs = c.rays(i, mono.crop_pixels(box).reshape(-1, 2), True)
            w = cen + z.reshape(-1, 1) * dirs
            r, h = np.hypot(w[:, 0] - centre[0], w[:, 1] - centre[1]), -w[:, 2]
            a_ = np.arctan2(w[:, 1] - centre[1], w[:, 0] - centre[0]) % (2 * np.pi)
            ia, ih = np.round(a_ / AZ[1]).astype(int) % len(AZ), np.round((h - HS[0]) / 0.5).astype(int)
            good = ok.ravel() & (ih >= 0) & (ih < len(HS))
            good[good] &= np.abs(r[good] - r0[ih[good], ia[good]]) < 3.0
            to = cen - w[good]
            face = (to[:, 0] * np.cos(a_[good]) + to[:, 1] * np.sin(a_[good])) / np.linalg.norm(to, axis=1)
            good[good] &= face > 0.5
            np.add.at(msum, (ih[good], ia[good]), out.ravel()[good])
            np.add.at(mcount, (ih[good], ia[good]), 1)
    mrelief = np.where(mcount >= 3, msum / np.maximum(mcount, 1), np.nan)
    mrelief = mrelief - smooth_nan(mrelief, (6, 8))  # the same 3 mm high-pass as the stereo map
    shade = np.where(count >= 3, total / np.maximum(count, 1), np.nan)
    rad = np.where(rcount >= 3, rsum / np.maximum(rcount, 1), np.nan)
    relief = rad - smooth_nan(rad, (6, 8))
    maps[half] = shade, relief, mrelief
    print(f"half {half}: views a spot {np.median(count[body]):.0f}; stereo points a cell: lower {np.median(rcount[lower]):.0f}, upper {np.median(rcount[upper]):.0f}; "
          f"stereo skin minus outline model: lower {np.nanmedian((rad - r0)[lower]):+.2f} mm, upper {np.nanmedian((rad - r0)[upper]):+.2f} mm")


def corr(a, b, m):
    ok = m & np.isfinite(a) & np.isfinite(b)
    return float(np.corrcoef(a[ok], b[ok])[0, 1]), float(ok.mean() / max(m.mean(), 1e-9))


print("| band | map | agreement A to B (correlation) | rms of A | what both halves share (rms) | covered |")
print("|---|---|---|---|---|---|")
for band, m in (("lower, embossed", lower), ("upper, plain", upper)):
    for k, (name, unit) in enumerate((("shade", ""), ("relief from stereo", " mm"), ("relief from one-picture depth", " mm"))):
        a, b = maps["A"][k], maps["B"][k]
        ok = m & np.isfinite(a) & np.isfinite(b)
        if ok.sum() < 1000:
            continue
        r, cover = corr(a, b, m)
        if ok.sum() < 1000:
            continue
        rms = float(np.sqrt(np.mean(a[ok] ** 2)))
        shared = float(np.sqrt(max(np.mean(a[ok] * b[ok]), 0)))
        print(f"| {band} | {name} | {r:.2f} | {rms:.3f}{unit} | {shared:.3f}{unit} | {cover:.2f} |")
def best_lag(a, b, m, reach=8):
    """Largest correlation (by size) between a and b moved by up to `reach` cells each way (4 mm)."""
    best = 0.0
    for dh in range(-reach, reach + 1, 2):
        for da in range(-reach, reach + 1, 2):
            moved = np.roll(np.roll(b, dh, 0), da, 1)
            ok = m & np.isfinite(a) & np.isfinite(moved)
            if ok.sum() > 1000:
                c = np.corrcoef(a[ok], moved[ok])[0, 1]
                best = c if abs(c) > abs(best) else best
    return best


print("| half | depth map | band | correlation with the shade map at the best shift (up to 4 mm) |")
print("|---|---|---|---|")
for half in "AB":
    for k, name in ((1, "stereo relief"), (2, "one-picture detail")):
        for band, m in (("lower, embossed", lower), ("upper, plain", upper)):
            if np.isfinite(maps[half][k][m]).sum() > 1000:
                print(f"| {half} | {name} | {band} | {best_lag(maps[half][0], maps[half][k], m):+.2f} |")


import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
fig, ax = plt.subplots(6, 1, figsize=(12, 13), dpi=55)
ext = [0, 360, HS[0], HS[-1]]
for k, (half, which, title, lim) in enumerate((("A", 0, "shade, half A (fine brightness, mean over views)", 0.03), ("B", 0, "shade, half B", 0.03),
                                               ("A", 1, "relief from stereo, half A, mm (radius minus its 3 mm average)", 0.4), ("B", 1, "relief from stereo, half B, mm", 0.4),
                                               ("A", 2, "fine detail of one-picture depth, half A, mm towards the camera (minus its 3 mm average)", 0.1), ("B", 2, "fine detail of one-picture depth, half B, mm", 0.1))):
    im = ax[k].imshow(maps[half][which], origin="lower", extent=ext, aspect="auto", cmap="gray", vmin=-lim, vmax=lim)
    ax[k].set_title(title, fontsize=9)
    ax[k].set_ylabel("height mm", fontsize=8)
    fig.colorbar(im, ax=ax[k], fraction=0.015)
ax[5].set_xlabel("direction round the mug's axis, degrees (the gap is the handle)", fontsize=8)
fig.tight_layout()
fig.savefig(mugc.HERE / "pictures" / f"emboss{tag}.jpg", pil_kwargs=dict(quality=72))  # jpg: the png is over 200 kB
