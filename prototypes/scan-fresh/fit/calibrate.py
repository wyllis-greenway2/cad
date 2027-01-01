"""Calibrate the lens from many close matches between the frames and the bare page, then redo the known positions.
usage: calibrate.py WORKDIR VIDEO_NUMBER        (keeps the old file as poses_uncalibrated.npz)

The page finder's focal length came from a coarse search and can be far off; that skews every camera position.
"""
import shutil
import sys

import cv2
import numpy as np

exec(open(__file__.replace("calibrate.py", "track.py")).read().split("anchors = {")[0])
FRAMES = 60

anchors = {int(f): (r, t * 1000) for v, f, r, t in zip(p["video"], p["frame"], p["rvec"], p["tvec"]) if v == V}
keys = sorted(anchors)
objs, imgs = [], []
for f in keys[::max(1, len(keys) // FRAMES)]:
    H = homography(*anchors[f])
    for turn in range(2):
        to_img = H @ np.diag([1 / PAGE_PX, 1 / PAGE_PX, 1])
        warped = cv2.warpPerspective(ref, to_img, (720, 720))
        inside = cv2.warpPerspective(np.full(ref.shape, 255, np.uint8), to_img, (720, 720))
        pts = cv2.goodFeaturesToTrack(warped, 500, 0.005, 5, mask=cv2.erode(inside, np.ones((5, 5))))
        nxt, good = flow(local(warped), even[f], pts, pts)
        obj = cv2.perspectiveTransform(pts[good], np.linalg.inv(H)).reshape(-1, 2)
        img = nxt[good].reshape(-1, 2)
        H, inl = cv2.findHomography(obj, img, cv2.RANSAC, 1.5)
    inl = inl.ravel() > 0
    if inl.sum() < 60:
        continue
    # back to the distorted picture, where calibration has to work
    rays = np.c_[img[inl], np.ones(inl.sum())] @ np.linalg.inv(Kh).T
    bent = cv2.projectPoints(rays, np.zeros(3), np.zeros(3), Kh, dist)[0].reshape(-1, 2)
    objs.append(np.c_[obj[inl], np.zeros(inl.sum())].astype(np.float32))
    imgs.append(bent.astype(np.float32))

if not objs:  # no frame matched closely enough to measure the lens from: the page finder's stands
    sys.exit(0)

flags = (cv2.CALIB_USE_INTRINSIC_GUESS | cv2.CALIB_FIX_PRINCIPAL_POINT | cv2.CALIB_FIX_ASPECT_RATIO
         | cv2.CALIB_ZERO_TANGENT_DIST | cv2.CALIB_FIX_K3)
use = list(range(len(objs)))
for turn in range(2):  # drop the worst frames once, then fit again
    rms, Kn, dn, rvs, tvs = cv2.calibrateCamera([objs[i] for i in use], [imgs[i] for i in use], (720, 720),
                                               Kh.copy(), dist.copy(), flags=flags)
    errs = [np.median(np.linalg.norm(cv2.projectPoints(objs[i], r, t, Kn, dn)[0].reshape(-1, 2) - imgs[i], axis=1))
            for i, r, t in zip(use, rvs, tvs)]
    print(f"{len(use)} frames: focal {Kn[0, 0] / HALF:.0f} (was {Kh[0, 0] / HALF:.0f}), bend {dn.ravel()[:2].round(3)} "
          f"(was {dist.ravel()[:2].round(3)}), median error px {np.median(errs) / HALF:.2f}")
    use = [i for i, e in zip(use, errs) if e < np.percentile(errs, 80)]

shutil.copy(W + "/poses.npz", W + "/poses_uncalibrated.npz")
new = dict(p)
new["dist"] = dn.ravel()
grid = np.float64([[x, y, 0] for x in range(0, 211, 30) for y in range(0, 298, 33)])
for n in range(len(p["video"])):
    Kv = p["K"][n].copy()
    seen = cv2.projectPoints(grid, p["rvec"][n], p["tvec"][n] * 1000, Kv, dist)[0].reshape(-1, 2)
    Kv[0, 0] = Kv[1, 1] = Kn[0, 0] / HALF
    ok, rv, tv = cv2.solvePnP(grid, seen, Kv, dn, flags=cv2.SOLVEPNP_IPPE)
    rv, tv = cv2.solvePnPRefineLM(grid, seen, Kv, dn, rv, tv)
    new["K"][n], new["rvec"][n], new["tvec"][n] = Kv, rv.ravel(), tv.ravel() / 1000
np.savez(W + "/poses.npz", **new)
