"""The lens's focal length, measured from how the sheet looks, in the 1440 px square (a phone's main camera: about 700).

A sheet's sides are square to one another and its shape does not change from frame to frame. Only the right lens makes
both true in every view, so all lengths are tried, with none preferred."""
import numpy as np

USUAL = 700.0


def measure(quads, centre):
    """quads: 3x3 maps from the unit square to the sheet's corners, one a frame. Returns (focal, sure): sure is False
    where the views do not tell lenses apart (too few, or all looking at the sheet alike, as from straight above)."""
    if len(quads) < 10:
        return USUAL, False
    H = np.array(quads, float)
    lenses = np.geomspace(350, 3200, 160)
    costs = []
    for f in lenses:
        M = np.linalg.inv([[f, 0, centre[0]], [0, f, centre[1]], [0, 0, 1]]) @ H
        a, b = np.linalg.norm(M[:, :, 0], axis=1), np.linalg.norm(M[:, :, 1], axis=1)
        skew = (M[:, :, 0] * M[:, :, 1]).sum(1) / a / b
        shape = np.log(np.maximum(a, b) / np.minimum(a, b))
        each = skew ** 2 + (shape - np.median(shape)) ** 2
        costs.append(np.sort(each)[: int(0.8 * len(each))].mean())  # (a badly found outline has no say)
    costs = np.array(costs)
    alike = lenses[costs <= 1.5 * costs.min() + 1e-5]
    return float(lenses[costs.argmin()]), bool(alike.max() / alike.min() < 1.5)


def choose(focal, sure):
    """The length to work with. Near the usual one it is left at the usual one, which is known to work and which
    calibrate.py refines; only a clearly different lens that the views are sure of replaces it."""
    return focal if sure and not 0.8 * USUAL <= focal <= 1.25 * USUAL else USUAL
