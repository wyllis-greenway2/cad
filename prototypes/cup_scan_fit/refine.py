"""Redo each cutout with GrabCut, guided by the first fit.  usage: refine.py POSES MASKS DIR OUT.npz VIDEO..."""
import sys

import cv2
import numpy as np

import fit


def main(poses, masks, outdir, out, videos):
    views, K, dist = fit.load(poses, masks)
    f, p, m = np.load(outdir + "/fit.npz"), np.load(poses), np.load(masks)
    cv2.setRNGSeed(1)
    refined = []
    for view, n in zip(views, m["index"]):
        cap = cv2.VideoCapture(videos[p["video"][n]])
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(p["frame"][n]))
        im = cv2.resize(cap.read()[1], (fit.SIZE, fit.SIZE))
        model = np.zeros((fit.SIZE, fit.SIZE), np.uint8)
        fit.draw(fit.body_rings(f["b"]), view, K, dist, model)
        fit.draw(fit.handle_sections(f["b"], f["h"]), view, K, dist, model)
        tri = np.full(model.shape, cv2.GC_BGD, np.uint8)
        tri[cv2.dilate(model, np.ones((21, 21))) > 0] = cv2.GC_PR_BGD
        tri[model > 0] = cv2.GC_PR_FGD
        tri[cv2.erode(model, np.ones((15, 15))) > 0] = cv2.GC_FGD
        cv2.grabCut(im, tri, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
        refined.append(((tri == cv2.GC_FGD) | (tri == cv2.GC_PR_FGD)).astype(np.uint8))
    np.savez_compressed(out, masks=np.array(refined), index=m["index"])


if __name__ == "__main__":
    main(*sys.argv[1:5], sys.argv[5:])
