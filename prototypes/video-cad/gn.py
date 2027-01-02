"""Make a parametric part's predicted outlines meet the observed ones, in every posed picture at once.

A model gives, for its numbers `theta`: a mesh (to draw its outline), and sample points on its surface, each with
the two outward normals of the faces that meet there (the same one twice on a smooth face). A sample makes outline
in a picture when the camera sees one of its faces and not the other, and it lies on the drawn outline of the
whole model (so nothing of the model hides it). There the observed outline should pass too: the gap between the
two signed distances is the error, and moving the numbers moves the sample across the outline by a known amount.
That is an ordinary least squares step (Gauss-Newton, damped, with big errors counted less).
"""
import numpy as np

import lib

EPS = 0.05  # mm (or what a number's `scale` says): the step for the slopes


def contour_samples(model, theta, view, floor, ss, band=0.8):
    """The samples that make outline in this view: their numbers, pixel places, the model's own signed distance
    picture, the outward direction of the outline there, and mm per pixel."""
    P, N1, N2 = model.samples(theta)
    sdfm = lib.fine_signed(*model.mesh(theta), view, ss)
    xy, depth = view.project(P)
    to_cam = view.C - P
    dist = np.linalg.norm(to_cam, axis=1)
    s1, s2 = np.einsum("ij,ij->i", N1, to_cam) / dist, np.einsum("ij,ij->i", N2, to_cam) / dist
    tol = model.tol
    edge = (np.minimum(s1, s2) <= tol) & (np.maximum(s1, s2) >= -tol)
    ok = edge & (P[:, 2] >= floor) & np.all((xy > 3) & (xy < lib.SIZE - 4), axis=1)
    idx = np.nonzero(ok)[0]
    sm = view.at(xy[idx], sdfm)
    keep = np.abs(sm) < band
    idx, sm = idx[keep], sm[keep]
    p = xy[idx]
    gx = view.at(p + [1, 0], sdfm) - view.at(p - [1, 0], sdfm)
    gy = view.at(p + [0, 1], sdfm) - view.at(p - [0, 1], sdfm)
    g = np.hypot(gx, gy) + 1e-9
    nu = -np.c_[gx, gy] / g[:, None]
    good = g > 1.0  # a clean outline has slope 2 over two pixels; corners and thin slivers have less
    return idx[good], p[good], sm[good], nu[good], (depth[idx] / view.f)[good], P


def refine(model, theta, views, floor=0.0, rounds=6, ss=3, gate=6.0, log=None):
    """Gauss-Newton on `theta`. Returns theta, and what was left: {"rms": mm, "n": samples used,
    "seen": for each number how much the outlines say about it (0: nothing)}."""
    theta = np.array(theta, float)
    free = np.nonzero(model.free)[0]
    seen = np.zeros(len(theta))
    rms = n_used = 0
    for it in range(rounds + 1):
        P0 = model.samples(theta)[0]
        dP = {}
        for k in free:
            t2 = theta.copy()
            t2[k] += EPS
            d = (model.samples(t2)[0] - P0) / EPS
            if np.abs(d).max() > 1e-9:
                dP[k] = d
        ks = sorted(dP)
        col = {k: i for i, k in enumerate(ks)}
        A, b = np.zeros((len(ks), len(ks))), np.zeros(len(ks))
        total = count = 0
        for v in views:
            idx, p, sm, nu, mm, P = contour_samples(model, theta, v, floor, ss)
            if len(idx) == 0:
                continue
            e = v.at(p) - sm  # pixels; positive: the observed outline lies outside the model's there
            use = np.abs(e) < gate
            idx, p, nu, mm, e = idx[use], p[use], nu[use], mm[use], e[use]
            if len(idx) == 0:
                continue
            # how the pixel place moves per mm along x, y, h
            M = np.stack([(v.project(P[idx] + np.eye(3)[a] * 0.5)[0] - p) / 0.5 for a in range(3)], -1)  # n, 2, 3
            across = np.einsum("ni,nij->nj", nu, M)  # n, 3: outline movement per mm of the sample's movement
            J = np.zeros((len(idx), len(ks)))
            for k in ks:
                J[:, col[k]] = np.einsum("nj,nj->n", across, dP[k][idx])
            r = e * mm
            J = J * mm[:, None]
            w = np.minimum(1.0, 1.0 / (np.abs(r) + 1e-9))  # errors over 1 mm count less
            A += (J * w[:, None]).T @ J
            b += (J * w[:, None]).T @ r
            total += float((w * r * r).sum())
            count += len(r)
        rms, n_used = np.sqrt(total / max(count, 1)), count
        seen[:] = 0
        seen[ks] = np.diag(A)
        if log:
            log(f"    round {it}: {count} outline samples, rms {rms:.3f} mm")
        if it == rounds or len(ks) == 0:
            break
        damp = np.diag(A) * 0.05 + 1e-3 * max(count, 1) / 50
        step = np.linalg.solve(A + np.diag(damp), b)
        step = np.clip(step, -model.limit[ks], model.limit[ks])
        theta[ks] += step
        theta = model.keep(theta)
        if np.abs(step).max() < 0.01:
            rounds = it + 1  # one more pass only to measure
    return theta, {"rms": float(rms), "n": int(n_used), "seen": seen}


FAR = 5.0  # pixels: an outline point this far from the other outline belongs to something the other does not have


def misfit(model, theta, views, floor=0.0, ss=2):
    """How well the model's outlines agree with the observed ones, in mm at the part: the mean distance from the
    model's outline to the observed one and back (no point counted as more than 10 pixels), the overlap, the
    `middle` distance (the larger of the two ways' middle values: blind to a local fault), and the shares of the
    model's outline and of the seen one that lie far (FAR) from the other."""
    body = model.mesh(theta)
    a, b, iou, med, far_m, far_s = [], [], [], [], [], []
    for v in views:
        sm = lib.fine_signed(*body, v, ss)
        mm = np.linalg.norm(v.C - [model.middle[0], model.middle[1], 20]) / v.f
        # the strip of the picture below the floor's height has no say (cutouts lose the foot of the part)
        rows = np.ones(sm.shape, bool)
        if floor > 0:
            base = model.footprint(theta)
            xy = v.project(np.c_[base, np.full(len(base), floor)])[0]
            lim = np.full(lib.SIZE, 1e9)
            # for each column the lowest row a point at floor height shows at; below that is the foot
            cols = np.clip(np.round(xy[:, 0]).astype(int), 0, lib.SIZE - 1)
            top = np.full(lib.SIZE, -1e9)
            np.maximum.at(top, cols, xy[:, 1])
            lim = np.where(top > -1e8, top, 1e9)
            rows = np.arange(lib.SIZE)[:, None] <= lim[None, :]
        mo, oo = (np.abs(sm) < 0.5) & rows, (np.abs(v.sdf) < 0.5) & rows
        if mo.sum() and oo.sum():
            da, db = np.abs(v.sdf[mo]), np.abs(sm[oo])
            a.append(np.minimum(da, 10).mean() * mm)
            b.append(np.minimum(db, 10).mean() * mm)
            med.append(max(np.median(da), np.median(db)) * mm)
            far_m.append((da > FAR).mean())
            far_s.append((db > FAR).mean())
        both = ((sm > 0) & (v.sdf > 0) & rows).sum()
        iou.append(both / max((((sm > 0) | (v.sdf > 0)) & rows).sum(), 1))
    return {"model_to_seen": float(np.mean(a)), "seen_to_model": float(np.mean(b)), "overlap": float(np.median(iou)),
            "middle": float(np.mean(med)), "model_far": float(np.mean(far_m)), "seen_far": float(np.mean(far_s))}
