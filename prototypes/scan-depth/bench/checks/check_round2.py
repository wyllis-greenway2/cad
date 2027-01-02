"""Checks of what round 2 added.  usage: check_round2.py [CASE...]   (default: every case in DATA/cases)

A. Looks. Fine contrast on the object: the frame's grey (blurred 1 px against sensor noise) minus its own 6 px
   blur, as a share of the local brightness, over the true outline shrunk by 6 px. The spread is taken from the
   median (1.48 x median distance), so a few edges or marks do not count: it says how much pattern there is
   everywhere. Median over 6 frames. A tenth of `textured` is expected for `faint`.
B. Turntable cases only:
   1. the lamp stands still for the camera: the lamp's direction in camera coordinates (R @ light) spreads by how
      many degrees inside each ring. A walk-around would show the full turn.
   2. the room stands still: two frames of a ring a quarter turn apart, compared where both see the room (off the
      disc, off the object): mean difference in grey levels. The same on the disc, where the page turned, for scale.
   3. the shadow stays on the same side in the picture: the darkest part of the page near the object's foot, as a
      direction in the picture from the foot, in the same frames.
C. Every case: does a surface point keep its brightness from one frame to the next of a ring (15 degrees on)?
   Object pixels of frame a are put into space with the true depth and drawn into frame b; those that b sees too
   (true depth agrees within 0.5 mm) are compared, both frames blurred by 2 px. Median and 90% of the difference
   as a share of the brightness. Matching between frames and shading both lean on this staying small.
Only this folder's own projection is used (common.py).
"""
import json
import sys

import cv2
import numpy as np

from common import all_cases, bilinear, load_case, pixel_rays, project

CX, CY = 105.0, 148.0


def fine_contrast(c, frames):
    out = []
    for i in frames:
        grey = cv2.GaussianBlur(cv2.cvtColor(c.frame(i), cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 1)
        smooth = cv2.GaussianBlur(grey, (0, 0), 6)
        inside = cv2.erode(c.masks[i].astype(np.uint8), np.ones((13, 13), np.uint8)) > 0
        if inside.sum() > 500:
            fine = (grey - smooth)[inside] / np.maximum(smooth[inside], 20)
            out.append(1.48 * np.median(np.abs(fine - np.median(fine))))
    return float(np.median(out)) if out else float("nan")


def keeps_brightness(c):
    ring, diff = c.n // 3, []
    for a in range(0, c.n, max(ring // 4, 1)):
        b = (a // ring) * ring + (a % ring + 1) % ring
        grey = [cv2.GaussianBlur(cv2.cvtColor(c.frame(k), cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 2) for k in (a, b)]
        centre, d = pixel_rays(c.R[a], c.t[a], c.K, c.dist, c.width, c.height)
        inside = cv2.erode(c.masks[a].astype(np.uint8), np.ones((5, 5), np.uint8)).ravel() > 0
        p = centre + c.depth[a].ravel()[inside, None] * d[inside]
        xy, z = project(p, c.R[b], c.t[b], c.K, c.dist)
        seen = np.abs(bilinear(c.depth[b], xy) - z) < 0.5
        one, two = grey[0].ravel()[inside][seen], bilinear(grey[1], xy[seen])
        diff.append(np.abs(one - two) / np.maximum((one + two) / 2, 10))
    diff = np.concatenate(diff)
    return round(float(np.median(diff)), 3), round(float(np.percentile(diff, 90)), 3)


def page_hit(c, i):
    """Where each pixel's ray meets the page plane (x, y in mm; nan above the horizon)."""
    centre, d = pixel_rays(c.R[i], c.t[i], c.K, c.dist, c.width, c.height)
    with np.errstate(divide="ignore", invalid="ignore"):
        s = np.where(d[:, 2] > 1e-6, -centre[2] / d[:, 2], np.nan)
    return (centre[:2] + s[:, None] * d[:, :2]).reshape(c.height, c.width, 2)


def turntable(c):
    light = np.float64(c.meta["light_towards_by_frame"])
    ring = c.n // 3
    radius = c.meta["turntable_radius_mm"]
    spread, still, turning, side = [], [], [], []
    for r in range(3):
        idx = np.arange(r * ring, (r + 1) * ring)
        in_cam = np.einsum("nij,nj->ni", c.R[idx], light[idx])
        mean = in_cam.mean(0) / np.linalg.norm(in_cam.mean(0))
        spread.append(np.degrees(np.arccos(np.clip(in_cam @ mean, -1, 1))).max())
        a, b = idx[0], idx[ring // 4]
        hits = [page_hit(c, a), page_hit(c, b)]
        off = [~(np.hypot(h[..., 0] - CX, h[..., 1] - CY) < radius + 3) for h in hits]  # nan counts as off the disc
        clear = [cv2.dilate(c.masks[k].astype(np.uint8), np.ones((15, 15), np.uint8)) == 0 for k in (a, b)]
        grey = [cv2.GaussianBlur(cv2.cvtColor(c.frame(k), cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 3) for k in (a, b)]
        room = off[0] & off[1] & clear[0] & clear[1]
        disc = ~off[0] & ~off[1] & clear[0] & clear[1]
        still.append(np.abs(grey[0] - grey[1])[room].mean())
        turning.append(np.abs(grey[0] - grey[1])[disc].mean())
        for k, h in zip((a, b), hits):  # the shadow: darkest smooth part of the white sheet within 60 mm of the foot
            near = (np.hypot(h[..., 0] - CX, h[..., 1] - CY) < 0.5 * max(c.meta["size_mm"][:2]) + 60) & (c.masks[k] == 0)
            near &= (h[..., 0] > 3) & (h[..., 0] < 207) & (h[..., 1] > 3) & (h[..., 1] < 294)
            wide = cv2.GaussianBlur(cv2.cvtColor(c.frame(k), cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 12)
            dark = near & (wide < np.percentile(wide[near], 8))
            v, u = np.nonzero(dark)
            mv, mu = np.nonzero(c.masks[k])
            side.append(np.degrees(np.arctan2(v.mean() - mv.max(), u.mean() - mu.mean())))
    return dict(lamp_spread_degrees=round(float(max(spread)), 2), room_difference=round(float(np.mean(still)), 2),
                disc_difference=round(float(np.mean(turning)), 2), shadow_side_degrees=[round(float(s)) for s in side])


if __name__ == "__main__":
    names = sys.argv[1:] or all_cases()
    for name in names:
        c = load_case(name)
        out = dict(case=name, fine_contrast=round(fine_contrast(c, range(0, c.n, max(c.n // 6, 1))), 4))
        out["brightness_change_median"], out["brightness_change_p90"] = keeps_brightness(c)
        if c.meta.get("turntable"):
            out.update(turntable(c))
        print(json.dumps(out), flush=True)
