"""Cup silhouette for every posed cup frame.  usage: cutouts.py MODEL.onnx POSES.npz OUT.npz VIDEO...

MODEL is BiRefNet (general, swin-v1-tiny) from the rembg releases.
"""
import sys

import cv2
import numpy as np
import onnxruntime

MEAN, STD = np.float32([0.485, 0.456, 0.406]), np.float32([0.229, 0.224, 0.225])


def main(model, poses, out, videos):
    net = onnxruntime.InferenceSession(model)
    name = net.get_inputs()[0].name
    p = np.load(poses)
    masks, index = [], []
    for v in (1, 2):  # video 0 is the empty mat
        wanted = {int(f): n for n, (vv, f) in enumerate(zip(p["video"], p["frame"])) if vv == v}
        cap = cv2.VideoCapture(videos[v])
        i = -1
        while True:
            ok, im = cap.read()
            if not ok:
                break
            i += 1
            if i not in wanted:
                continue
            x = cv2.resize(cv2.cvtColor(im, cv2.COLOR_BGR2RGB), (1024, 1024)).astype(np.float32) / 255
            x = ((x - MEAN) / STD).transpose(2, 0, 1)[None]
            y = net.run(None, {name: x})[0][0, 0]
            y = 1 / (1 + np.exp(-y))
            m = (cv2.resize(y, (720, 720)) > 0.5).astype(np.uint8)
            n, lab, stats, _ = cv2.connectedComponentsWithStats(m)
            if n < 2:
                continue
            m = (lab == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
            masks.append(m)
            index.append(wanted[i])
    np.savez_compressed(out, masks=np.array(masks), index=index)
    print(len(masks), "cutouts")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:])
