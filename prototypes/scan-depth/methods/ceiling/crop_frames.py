"""Square crops of a case's frames, with the page cameras' lens shifted to match (page_cameras.npz gets one K a frame).
usage: crop_frames.py CASE_DIR OUT_CASE_DIR fixed TOP_ROW          a fixed square, full width, starting at TOP_ROW
       crop_frames.py CASE_DIR OUT_CASE_DIR zoom HULL.npz FACTOR   a square round the object, FACTOR times its size
"zoom" uses the page cameras and the outline model to find the object: it is for the use "page cameras + model depth".
These models were trained on landscape and square pictures; a 9:16 phone frame comes out with fx != fy.
"""
import os, sys
import cv2, numpy as np

CASE, OUT, MODE = sys.argv[1:4]
pc = dict(np.load(CASE + "/page_cameras.npz"))
n = len(pc["R"])
K0 = pc["K"] if pc["K"].ndim == 3 else np.repeat(pc["K"][None], n, 0)
os.makedirs(OUT + "/frames", exist_ok=True)
Ks, sides = [], []
for i in range(n):
    im = cv2.imread(f"{CASE}/frames/{i:03d}.jpg")
    h, w = im.shape[:2]
    if MODE == "fixed":
        x0, y0, side = 0, int(sys.argv[4]), w
    else:
        hv = np.load(sys.argv[4])["verts"] / 1000
        p = cv2.projectPoints(hv, cv2.Rodrigues(pc["R"][i])[0], pc["t"][i], K0[i], pc["dist"])[0].reshape(-1, 2)
        c, ext = (p.min(0) + p.max(0)) / 2, (p.max(0) - p.min(0)).max()
        side = int(ext * float(sys.argv[5]))
        x0, y0 = int(c[0] - side / 2), int(c[1] - side / 2)
    pad = cv2.copyMakeBorder(im, side, side, side, side, cv2.BORDER_REPLICATE)
    cv2.imwrite(f"{OUT}/frames/{i:03d}.jpg", pad[y0 + side:y0 + 2 * side, x0 + side:x0 + 2 * side], [cv2.IMWRITE_JPEG_QUALITY, 95])
    K = K0[i].copy(); K[0, 2] -= x0; K[1, 2] -= y0
    Ks.append(K)
    sides.append(side)
pc["K"] = np.array(Ks)
pc["side"] = np.array(sides)  # each crop's side in pixels of the original frame
np.savez(OUT + "/page_cameras.npz", **pc)
