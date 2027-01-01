"""Blank out what does not turn with the object, for scans where a hand turns the page and the room stands still.
usage: mask_frames.py CASE_DIR WORKDIR HULL_mesh_world.npz OUT_CASE_DIR page|object [GROW_PX]
"page" keeps the sheet and the object, "object" keeps the object alone (hull outline grown by GROW_PX). The rest is grey.
Uses the page cameras to draw the mask, so this is a ceiling test, not a page-free pipeline: a real one would need a
cutout model to do the same job.
"""
import os, shutil, sys
import cv2, numpy as np

CASE, W, HULL, OUT, WHAT = sys.argv[1:6]
GROW = int(sys.argv[6]) if len(sys.argv) > 6 else 25
pc = np.load(CASE + "/page_cameras.npz")
hv = np.load(HULL)["verts"] / 1000
ref = cv2.imread(W + "/reference.png")
pw, ph = ref.shape[1] / 5000, ref.shape[0] / 5000  # the reference is 5 px a mm
sheet = np.float64([[0, 0, 0], [pw, 0, 0], [pw, ph, 0], [0, ph, 0]])
os.makedirs(OUT + "/frames", exist_ok=True)
shutil.copy(CASE + "/page_cameras.npz", OUT + "/page_cameras.npz")
for i in range(len(pc["R"])):
    im = cv2.imread(f"{CASE}/frames/{i:03d}.jpg")
    rv = cv2.Rodrigues(pc["R"][i])[0]
    proj = lambda P: cv2.projectPoints(P, rv, pc["t"][i], pc["K"], pc["dist"])[0].reshape(-1, 2)
    mask = np.zeros(im.shape[:2], np.uint8)
    cv2.fillConvexPoly(mask, cv2.convexHull(proj(hv).astype(np.int32)), 255)
    mask = cv2.dilate(mask, np.ones((2 * GROW + 1, 2 * GROW + 1), np.uint8))
    if WHAT == "page":
        cv2.fillConvexPoly(mask, proj(sheet).astype(np.int32), 255)
    im[mask == 0] = 127
    cv2.imwrite(f"{OUT}/frames/{i:03d}.jpg", im, [cv2.IMWRITE_JPEG_QUALITY, 95])
