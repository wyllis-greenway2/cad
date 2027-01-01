"""The bench's render with the printed page taken away.  usage: render_nopage.py GROUND SHAPE LOOK CAPTURE [VIEWS]

GROUND: plain   one flat colour everywhere, no table edge in sight (the worst case: nothing on the ground but
                the object's shadow)
        grain   scan-fresh's wood table (faint streaks), its edge against grey in view
        speckle a fine mottle in every direction, like stone or laminate; edge in view
        faint   the same mottle at a third of the strength
Cases go to DATA/pagefree/cases_<GROUND>/<shape>__<look>__<capture>, same files as a bench case. Cameras, masks
and truth are the bench's own (same rings, same seed by name). Nothing in bench/ is edited: the table picture is
swapped in this process only.
"""
import sys

sys.path.insert(0, "/home/user/cad/prototypes/scan-depth/bench")
import cv2
import numpy as np

import render  # the bench's
from case import DATA

TABLE_COLOUR = np.float32([60, 105, 160])  # scan-fresh's wood, BGR


def ground(kind):
    def scene(rng):
        n = int(render.TABLE * render.PX)
        if kind == "plain":
            return np.broadcast_to(TABLE_COLOUR.astype(np.uint8), (n, n, 3)).copy()
        if kind == "grain":  # exactly scan-fresh's table without its page
            g = cv2.resize(rng.normal(0, 1, (n // 3, 24)).astype(np.float32), (n, n))
            return np.clip(TABLE_COLOUR + g[..., None] * [9, 14, 18], 0, 255).astype(np.uint8)
        if kind in ("speckle", "faint"):  # mottles of 1 mm and 6 mm, about +-5% in brightness; faint: a third of it
            fine = cv2.GaussianBlur(rng.normal(0, 1, (n, n)).astype(np.float32), (0, 0), 0.5 * render.PX)
            wide = cv2.GaussianBlur(rng.normal(0, 1, (n // 4, n // 4)).astype(np.float32), (0, 0), 0.75 * render.PX)
            g = fine / fine.std() * 0.6 + cv2.resize(wide, (n, n)) / wide.std() * 0.6
            g = g / 3 if kind == "faint" else g
            return np.clip(TABLE_COLOUR + g[..., None] * [5, 8, 10], 0, 255).astype(np.uint8)
        raise ValueError(kind)
    return scene


def make(kind, shape, look, capture, views=24):
    render.fresh.render.scene = ground(kind)
    if kind == "plain":
        render.GREY = tuple(int(v) for v in TABLE_COLOUR)  # no table edge
    render.CASES = DATA / "pagefree" / f"cases_{kind}"
    return render.make_case(shape, look, capture, views)


if __name__ == "__main__":
    make(*sys.argv[1:5], *(int(v) for v in sys.argv[5:6]))
