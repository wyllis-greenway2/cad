"""Second pass of cutouts, looking only where the object stands.
usage: focus.py MODEL.onnx POSES.npz FIRST_MASKS.npz OUT.npz VIDEO...

The first cutouts sometimes take the sheet or a hand. Where most of them agree there is something above the
mat is found by a coarse carve; each frame is then cropped to that region and cut out again. Assumes nothing
about the object's shape.
"""
import sys

import cv2
import numpy as np
import onnxruntime

import carve
import fit
from cutouts import MEAN, STD

COARSE, AGREE = 4.0, 0.3  # mm; share of views a point may fall outside and still count


def region(views, K, dist):
    carve.VOXEL = COARSE
    axes, pts = carve.grid()
    above = pts[:, 2] < -6  # leave the sheet itself out
    value = carve.carve(pts[above], views, K, dist, AGREE)
    field = np.full(len(pts), -5.0, np.float32)
    field[above] = value
    verts, _ = carve.largest_part(*carve.surface(field.reshape([len(a) for a in axes]), axes))
    base = verts.copy()
    base[:, 2] = 0  # down to the mat
    return np.vstack([verts, base])


def main(model, poses, masks, out, videos):
    views, K, dist = fit.load(poses, masks)
    p, index = np.load(poses), np.load(masks)["index"]
    where = region(views, K, dist)
    print("region size mm", np.ptp(where, axis=0).round())
    net = onnxruntime.InferenceSession(model)
    name = net.get_inputs()[0].name
    result = np.zeros((len(views), 720, 720), np.uint8)
    for v in range(1, len(videos)):
        wanted = {int(p["frame"][n]): (k, n) for k, n in enumerate(index) if p["video"][n] == v}
        cap, i = cv2.VideoCapture(videos[v]), -1
        while wanted:
            ok, im = cap.read()
            if not ok:
                break
            i += 1
            if i not in wanted:
                continue
            k, n = wanted.pop(i)
            xy = fit.project(where, views[k], K, dist) * (1440 / fit.SIZE)
            hull = cv2.convexHull(xy.astype(np.float32)).astype(np.int32)
            x, y, w, h = cv2.boundingRect(hull)
            side = int(max(w, h) * 1.3)
            x, y = x + w // 2 - side // 2, y + h // 2 - side // 2
            move = np.float32([[1, 0, -x], [0, 1, -y]])
            crop = cv2.warpAffine(im, move, (side, side), borderMode=cv2.BORDER_REPLICATE)
            inp = cv2.resize(cv2.cvtColor(crop, cv2.COLOR_BGR2RGB), (1024, 1024)).astype(np.float32) / 255
            inp = ((inp - MEAN) / STD).transpose(2, 0, 1)[None].astype(np.float32)
            prob = 1 / (1 + np.exp(-net.run(None, {name: inp})[0][0, 0]))
            full = cv2.warpAffine(cv2.resize(prob, (side, side)), np.float32([[1, 0, x], [0, 1, y]]), (1440, 1440))
            near = cv2.dilate(cv2.fillConvexPoly(np.zeros((1440, 1440), np.uint8), hull, 1), np.ones((61, 61)))
            mask = ((full > 0.5) & (near > 0)).astype(np.uint8)
            mask = cv2.resize(mask, (720, 720), interpolation=cv2.INTER_NEAREST)
            count, parts, stats, _ = cv2.connectedComponentsWithStats(mask)
            if count > 1:
                result[k] = parts == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
    np.savez_compressed(out, masks=result, index=index)
    print(len(result), "focused cutouts")


if __name__ == "__main__":
    main(*sys.argv[1:5], sys.argv[5:])
