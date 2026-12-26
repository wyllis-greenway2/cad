"""Camera lens and per-frame position from the mat.  usage: poses.py OUT.npz VIDEO..."""
import sys

import cv2
import numpy as np

from make_mat import board

STEP = 3  # use every third frame


def main(out, videos):
    b = board()
    # The default bit reading rejects sharp markers filmed off a screen; these accept them.
    params = cv2.aruco.DetectorParameters()
    params.validBitIdThreshold = 0.95
    params.perspectiveRemovePixelPerCell = 10
    params.cornerRefinementMethod = cv2.aruco.CORNER_REFINE_SUBPIX
    detector = cv2.aruco.ArucoDetector(b.getDictionary(), params)
    found, size = [], None
    for v, path in enumerate(videos):
        cap = cv2.VideoCapture(path)
        i = -1
        while True:
            ok, im = cap.read()
            if not ok:
                break
            i += 1
            if i % STEP:
                continue
            grey = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
            size = grey.shape[::-1]
            corners, ids, _ = detector.detectMarkers(grey)
            if ids is not None and len(ids) >= 3:
                pts = b.getObjPoints()  # marker corners, in the order of their ids
                pairs = [(pts[n], c) for n, c in zip(ids.ravel(), corners) if n < len(pts)]
                obj = np.float32([p for p, _ in pairs])
                img = np.float32([c for _, c in pairs])
                obj, img = obj.reshape(-1, 3), img.reshape(-1, 2)
                if len(obj) < 12:
                    continue
                # Drop misread markers: the mat is flat, so one homography must explain the rest.
                _, good = cv2.findHomography(obj[:, :2], img, cv2.RANSAC, 6.0)
                if good is not None and good.sum() >= 12:
                    found.append((v, i, obj[good.ravel() > 0], img[good.ravel() > 0]))
        print(path[-19:], sum(f[0] == v for f in found), "of", (i + 1) // STEP, "frames usable")

    # The empty mat (first video) has no misreads or hidden markers, so it calibrates the lens.
    sharp = [f for f in found if f[0] == 0 and len(f[2]) >= 40]
    sharp = sharp[:: max(1, len(sharp) // 80)]
    rms, K, dist, _, _ = cv2.calibrateCamera(
        [f[2] for f in sharp], [f[3] for f in sharp], size, None, None, flags=cv2.CALIB_FIX_K3)
    print("lens fit error px", round(rms, 2), "focal", K[0, 0].round(), K[1, 1].round())

    keep = []
    for v, i, obj, img in found:
        ok, rv, tv, good = cv2.solvePnPRansac(obj, img, K, dist, reprojectionError=4.0)
        if not ok or good is None or len(good) < 12:
            continue
        obj, img = obj[good.ravel()], img[good.ravel()]
        rv, tv = cv2.solvePnPRefineLM(obj, img, K, dist, rv, tv)
        proj = cv2.projectPoints(obj, rv, tv, K, dist)[0].reshape(-1, 2)
        err = float(np.median(np.linalg.norm(proj - img, axis=1)))
        if err < 2.5:
            keep.append((v, i, rv.ravel(), tv.ravel(), err))
    print(len(keep), "poses, median error px", round(float(np.median([k[4] for k in keep])), 2))
    np.savez(out, K=K, dist=dist, video=[k[0] for k in keep], frame=[k[1] for k in keep],
             rvec=[k[2] for k in keep], tvec=[k[3] for k in keep])


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
