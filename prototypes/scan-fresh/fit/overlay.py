"""Draw the fitted model (red) and the cutout (green) over frames.  usage: overlay.py POSES MASKS DIR VIDEO..."""
import sys

import cv2
import numpy as np

import fit


def main(poses, masks, outdir, videos):
    views, K, dist = fit.load(poses, masks)
    f, p, m = np.load(outdir + "/fit.npz"), np.load(poses), np.load(masks)
    order = np.argsort(f["scores"])
    tiles = []
    for k in order[np.linspace(0, len(order) - 1, 12).astype(int)]:
        n = m["index"][k]
        cap = cv2.VideoCapture(videos[p["video"][n]])
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(p["frame"][n]))
        im = cv2.resize(cap.read()[1], (fit.SIZE, fit.SIZE))
        model = np.zeros((fit.SIZE, fit.SIZE), np.uint8)
        fit.draw(fit.body_rings(f["b"]), views[k], K, dist, model)
        fit.draw(fit.handle_sections(f["b"], f["h"]), views[k], K, dist, model)
        for mask, colour in ((views[k][2].astype(np.uint8), (0, 255, 0)), (model, (0, 0, 255))):
            cv2.drawContours(im, cv2.findContours(mask, 0, 2)[0], -1, colour, 2)
        cv2.putText(im, f"{f['scores'][k]:.2f}", (8, 24), 0, 0.8, (255, 255, 255), 2)
        tiles.append(cv2.resize(im, (480, 480)))
    cv2.imwrite(outdir + "/overlay.jpg", np.vstack([np.hstack(tiles[i:i + 4]) for i in range(0, 12, 4)]))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:])
