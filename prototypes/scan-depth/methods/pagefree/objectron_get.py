"""Fetch one real Objectron video and its phone AR cameras.  usage: python3 -I objectron_get.py ID [FRAMES=60]

ID like cup/batch-5/39. Writes DATA/pagefree/objectron/<id>/frames/000.jpg... (half size, 720 x 960, evenly
spaced through the video) and ar.npz: K [3,3] (OpenCV, for the half size frames), R [n,3,3], t [n,3] (world to
camera, OpenCV axes, metres), frame numbers, the annotated box (centre, size in metres). The conventions are
those of prototypes/scan-fresh/fit/objectron.py, checked there and here against the annotated box centre.
The dataset is under C-UDA: used for measuring only, nothing of it goes into the repository.
"""
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

DATA = Path("/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/pagefree/objectron")
BASE = "https://storage.googleapis.com/objectron"


def main(ident, count=60):
    sys.path.insert(0, str(DATA / "schema"))
    import annotation_data_pb2

    out = DATA / ident.replace("/", "_")
    (out / "frames").mkdir(parents=True, exist_ok=True)
    for url, name in ((f"{BASE}/videos/{ident}/video.MOV", "video.MOV"), (f"{BASE}/annotations/{ident}.pbdata", "ann")):
        if not (out / name).exists():
            subprocess.run(["curl", "-sSf", "-m", "600", "-o", str(out / name), url], check=True)
    seq = annotation_data_pb2.Sequence()
    seq.ParseFromString((out / "ann").read_bytes())
    fr = seq.frame_annotations
    obj = seq.objects[0]
    keep = np.unique(np.linspace(0, len(fr) - 1, count).round().astype(int))
    turn = np.array([[0, -1, 0], [1, 0, 0], [0, 0, 1]]) @ np.diag([1, -1, -1])  # ARKit landscape to upright OpenCV
    cap = cv2.VideoCapture(str(out / "video.MOV"))
    Rs, ts, Ks, errs, i, n = [], [], [], [], -1, 0
    while True:
        good, im = cap.read()
        i += 1
        if not good or i >= len(fr):
            break
        if i not in keep:
            continue
        view = np.array(fr[i].camera.view_matrix).reshape(4, 4)
        K = np.array(fr[i].camera.intrinsics).reshape(3, 3)
        H = fr[i].camera.image_resolution_height
        Kp = np.array([[K[1, 1], 0, H - K[1, 2]], [0, K[0, 0], K[0, 2]], [0, 0, 1]])
        R, t = turn @ view[:3, :3], turn @ view[:3, 3]
        p = Kp @ (R @ np.array(obj.translation) + t)
        k = fr[i].annotations[0].keypoints[0].point_2d
        errs.append(np.linalg.norm(p[:2] / p[2] - [k.x * im.shape[1], k.y * im.shape[0]]))
        s = 720 / im.shape[1]
        small = cv2.resize(im, (720, round(im.shape[0] * s)), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(out / "frames" / f"{n:03d}.jpg"), small, [cv2.IMWRITE_JPEG_QUALITY, 92])
        Ks.append(np.array([[s * Kp[0, 0], 0, s * (Kp[0, 2] + 0.5) - 0.5], [0, s * Kp[1, 1], s * (Kp[1, 2] + 0.5) - 0.5], [0, 0, 1]]))
        Rs.append(R)
        ts.append(t)
        n += 1
    np.savez(out / "ar.npz", K=np.mean(Ks, 0), K_each=Ks, R=Rs, t=ts, frame=keep[:n], centre=np.array(obj.translation),
             size=np.array(obj.scale), shape=small.shape[:2])
    c = -np.einsum("nji,nj->ni", np.array(Rs), np.array(ts))
    d = c - np.array(obj.translation)
    angle = np.degrees(np.unwrap(np.arctan2(d[:, 2], d[:, 0])))
    print(ident, "frames", n, "of", len(fr), "size", small.shape[:2], "box m", np.array(obj.scale).round(3),
          "camera check px (full size)", round(float(np.median(errs)), 1), "focal spread", np.ptp([k[0, 0] for k in Ks]).round(2),
          "swept degrees", round(float(angle.max() - angle.min())), "distance m", np.linalg.norm(d, axis=1).mean().round(2))


if __name__ == "__main__":
    main(sys.argv[1], *(int(v) for v in sys.argv[2:3]))
