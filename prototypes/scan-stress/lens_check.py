# Does fit/lens.py read the lens right? Films the bare page with lenses of several lengths, as the app's users film it
# now (from about one place) and with the phone moved about. python lens_check.py <work folder>
import os
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FIT = os.path.join(HERE, "../scan-fresh/fit")
sys.path[:0] = [HERE, FIT, os.path.join(FIT, "classic")]
import film  # noqa: E402
import lens  # noqa: E402
import parts  # noqa: E402
from pages_fast import page_corners, square  # noqa: E402

out = os.path.abspath(sys.argv[1])
moved = [(a, d) for a, d in zip(np.linspace(55, 125, 60), 62 + 13 * np.sin(np.linspace(0, 2 * np.pi, 60)))]
made = parts.made("cylinder", 300, "speckled")
frames = made[0]
for name, bare in (("from one place", None), ("moved about", moved)):
    for true in (500, 700, 1000, 1400, 2000):  # the focal length in the scanner's 1440 px square
        d = os.path.join(out, f"{name.split()[0]}_{true}")
        os.makedirs(d, exist_ok=True)
        film.film(d, frames, dict(focal=true / 0.75, distance=0.42 * true - 50, frames=2, bare=bare, seed=true))
        cap, quads, n, centre = cv2.VideoCapture(os.path.join(d, "empty.mp4")), [], 0, None
        while True:
            ok, im = cap.read()
            if not ok:
                break
            n += 1
            if n % 3:
                continue
            quad = page_corners(square(im))
            if quad is not None:
                centre = np.array([im.shape[1], im.shape[0]]) * 720 / max(im.shape[:2])
                quads.append(cv2.getPerspectiveTransform(np.float32([[0, 0], [1, 0], [1, 1], [0, 1]]), quad))
        focal, sure = lens.measure(quads, centre)
        print(f"{name:16s} true {true:5d}  sheet found in {len(quads):2d}  measured {focal:5.0f} "
              f"{'sure' if sure else 'unsure':6s}  worked with {lens.choose(focal, sure):5.0f}", flush=True)
