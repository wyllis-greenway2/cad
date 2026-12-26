"""Camera lens and per-frame position from the mat.  usage: poses.py OUT.npz VIDEO..."""
import sys

import cv2
import numpy as np

from make_mat import board

STEP = 3  # use every third frame


def square_corners(grey, H, b):
    """The points where four squares meet: screen glare widens white areas but leaves these in place."""
    obj = b.getChessboardCorners().astype(np.float32)
    guess = cv2.perspectiveTransform(obj[None, :, :2], H)[0].astype(np.float32)
    h, w = grey.shape
    inside = np.all((guess > 16) & (guess < [w - 17, h - 17]), axis=1)
    obj, guess = obj[inside], guess[inside]
    if len(obj) < 8:
        return None
    img = cv2.cornerSubPix(grey, guess.reshape(-1, 1, 2).copy(), (7, 7), (-1, -1),
                           (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.01)).reshape(-1, 2)
    keep = np.linalg.norm(img - guess, axis=1) < 6  # hidden corners wander off
    return (obj[keep], img[keep]) if keep.sum() >= 8 else None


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
                # Markers only say roughly where the mat is (and some are misread).
                H, good = cv2.findHomography(obj[:, :2], img, cv2.RANSAC, 6.0)
                if good is None or good.sum() < 12:
                    continue
                found_corners = square_corners(grey, H, b)
                if found_corners is not None:
                    found.append((v, i) + found_corners)
        print(path[-19:], sum(f[0] == v for f in found), "of", (i + 1) // STEP, "frames usable")

    # The empty mat (first video) has no misreads or hidden markers, so it calibrates the lens.
    sharp = [f for f in found if f[0] == 0 and len(f[2]) >= 20]
    sharp = sharp[:: max(1, len(sharp) // 80)]
    rms, K, dist, _, _ = cv2.calibrateCamera(
        [f[2] for f in sharp], [f[3] for f in sharp], size, None, None, flags=cv2.CALIB_FIX_K3)
    print("lens fit error px", round(rms, 2), "focal", K[0, 0].round(), K[1, 1].round())

    # Each video gets its own lens: stabilisation and focus move it between recordings.
    lens = {0: (K, dist)}
    for v in range(1, len(videos)):
        own = [f for f in found if f[0] == v and len(f[2]) >= 15][::2]
        _, Kv, dv, _, _ = cv2.calibrateCamera(
            [f[2] for f in own], [f[3] for f in own], size, K.copy(), dist.copy(),
            flags=cv2.CALIB_USE_INTRINSIC_GUESS | cv2.CALIB_FIX_K3)
        lens[v] = (Kv, dv)

    keep = []
    for v, i, obj, img in found:
        pose = solve(obj, img, *lens[v])
        if pose is not None and pose[2] < 2.0:
            keep.append((v, i) + pose)
    print(len(keep), "poses, median error px", round(float(np.median([k[4] for k in keep])), 2),
          "| per video", [sum(k[0] == v for k in keep) for v in range(len(videos))])
    np.savez(out, K=[lens[k[0]][0] for k in keep], dist=dist, video=[k[0] for k in keep],
             frame=[k[1] for k in keep], rvec=[k[2] for k in keep], tvec=[k[3] for k in keep])


def solve(obj, img, K, dist):
    """Camera position from mat points. The mat is flat, so misread points are found with a homography."""
    flat = cv2.undistortPoints(img.reshape(-1, 1, 2), K, dist, P=K).reshape(-1, 2)
    _, good = cv2.findHomography(obj[:, :2], flat, cv2.RANSAC, 3.0)
    if good is None or good.sum() < 8:
        return None
    obj, img = obj[good.ravel() > 0], img[good.ravel() > 0]
    n, rvs, tvs, _ = cv2.solvePnPGeneric(obj, img, K, dist, flags=cv2.SOLVEPNP_IPPE)
    best = None
    for rv, tv in zip(rvs[:n], tvs[:n]):
        rv, tv = cv2.solvePnPRefineLM(obj, img, K, dist, rv, tv)
        err = float(np.median(np.linalg.norm(cv2.projectPoints(obj, rv, tv, K, dist)[0].reshape(-1, 2) - img, axis=1)))
        if best is None or err < best[2]:
            best = (rv.ravel(), tv.ravel(), err)
    return best


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
