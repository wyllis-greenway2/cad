"""Pictures for looking at.  usage: look.py OUT.png CASE:FRAME [CASE:FRAME ...] [marks]

Each frame is cut round the object and enlarged; they are put side by side. With "marks" the sheet's outline
(yellow), the world axes from the object's foot (x red, y green, up blue, 40 mm each) and the truth mesh's outline
(thin cyan) are drawn in with this folder's own projection.
"""
import sys

import cv2
import numpy as np

from common import load_case, project

args = [a for a in sys.argv[2:] if ":" in a]
marks = "marks" in sys.argv
tiles = []
for a in args:
    name, i = a.rsplit(":", 1)
    c, i = load_case(name), int(i)
    im = c.frame(i)
    P = lambda p: project(np.float64(p), c.R[i], c.t[i], c.K, c.dist)[0]
    if marks:
        sheet = np.float64([[0, 0, 0], [210, 0, 0], [210, 297, 0], [0, 297, 0]])
        for k in range(4):
            line = P(np.linspace(sheet[k], sheet[(k + 1) % 4], 50)).astype(np.int32)
            cv2.polylines(im, [line], False, (0, 255, 255), 1)
        o = np.float64([105, 148, 0])
        for axis, colour in (([40, 0, 0], (0, 0, 255)), ([0, 40, 0], (0, 255, 0)), ([0, 0, -40], (255, 0, 0))):
            q = P([o, o + axis]).astype(int)
            cv2.arrowedLine(im, tuple(q[0]), tuple(q[1]), colour, 1, cv2.LINE_AA)
        edge = c.masks[i] ^ (cv2.erode(c.masks[i].astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)
        im[edge] = (255, 255, 0)
    v, u = np.nonzero(c.masks[i])
    cy, cx = (v.min() + v.max()) // 2, (u.min() + u.max()) // 2
    half = 150
    y0, x0 = np.clip(cy - half, 0, c.height - 2 * half), np.clip(cx - half, 0, c.width - 2 * half)
    tile = cv2.resize(im[y0:y0 + 2 * half, x0:x0 + 2 * half], None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    cv2.putText(tile, f"{name.replace('__', ' ')} {i}", (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 2)
    cv2.putText(tile, f"{name.replace('__', ' ')} {i}", (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 0), 1)
    tiles.append(tile)
rows = [np.hstack(tiles[k:k + 2]) for k in range(0, len(tiles), 2)]
cv2.imwrite(sys.argv[1], np.vstack(rows))
