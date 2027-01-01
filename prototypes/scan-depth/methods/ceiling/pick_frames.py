"""Pick N sharp, well spread frames from the scan pipeline's padded video, and save the page cameras for them.
usage: pick_frames.py WORKDIR(of scan-fresh/fit/run.py) OUT_CASE_DIR N
Writes OUT/frames/000.jpg ... (the 810x1440 picture, padding cropped off) and OUT/page_cameras.npz
(K, dist, R, t with x_cam = R x_world + t, world in metres on the page, frame numbers).
Frames hold the page under the object: keep OUT outside the repository.
"""
import os, sys
import cv2, numpy as np

W, OUT, N = sys.argv[1], sys.argv[2], int(sys.argv[3])
p = np.load(W + "/poses_tracked.npz")
sel = p["video"] == 1
frames, rvec, tvec, K = p["frame"][sel], p["rvec"][sel], p["tvec"][sel], p["K"][sel][0]
w, h = int(round(2 * K[0, 2])), int(round(2 * K[1, 2]))
want = set(int(f) for f in frames)
cap = cv2.VideoCapture(W + "/v1.mp4")
sharp, pics, i = {}, {}, 0
while True:
    ok, im = cap.read()
    if not ok:
        break
    if i in want:
        g = cv2.cvtColor(im[:h, :w], cv2.COLOR_BGR2GRAY)
        sharp[i] = cv2.Laplacian(g, cv2.CV_64F).var()
        pics[i] = im[:h, :w].copy()
    i += 1
# N equal stretches of the located frames in time; the sharpest frame of each
order = np.array_split(np.arange(len(frames)), N)
os.makedirs(OUT + "/frames", exist_ok=True)
keep = []
for n, idx in enumerate(order):
    best = max(idx, key=lambda j: sharp.get(int(frames[j]), -1))
    keep.append(best)
    cv2.imwrite(f"{OUT}/frames/{n:03d}.jpg", pics[int(frames[best])], [cv2.IMWRITE_JPEG_QUALITY, 95])
keep = np.array(keep)
R = np.array([cv2.Rodrigues(r)[0] for r in rvec[keep]])
np.savez(OUT + "/page_cameras.npz", K=K, dist=p["dist"], R=R, t=tvec[keep], frame=frames[keep], size=[w, h])
C = -np.einsum("nji,nj->ni", R, tvec[keep])
print("frames", frames[keep].tolist())
print("camera centres (m):", np.round(C, 3).tolist())
