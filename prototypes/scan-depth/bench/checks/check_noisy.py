"""How wrong the noisy cameras are, in pixels on the object, and whether the true ones can leak.
usage: check_noisy.py

Per case: truth mesh corners projected with the true and with the noisy camera of each frame; the distance between
the two in pixels (all corners, hidden ones too). Also: the part of that error that is the same for the whole
object in a frame (a shift), how much one frame's error says about the next frame's, and the error a method gets
on the page marks themselves.
"""
import numpy as np

from common import all_cases, load_case, project

rows = []
for name in all_cases():
    c = load_case(name)
    verts = c.truth["verts"][::7].astype(np.float64)
    page = np.array([[x, y, 0.0] for x in np.arange(15, 200, 20) for y in np.arange(16, 290, 20)])
    err, shift, on_page = [], [], []
    same = np.allclose(c.R, c.R_noisy) and np.allclose(c.t, c.t_noisy)
    for i in range(c.n):
        a, _ = project(verts, c.R[i], c.t[i], c.K, c.dist)
        b, _ = project(verts, c.R_noisy[i], c.t_noisy[i], c.K, c.dist)
        d = b - a
        err.append(np.linalg.norm(d, axis=1)); shift.append(d.mean(0))
        pa, _ = project(page, c.R[i], c.t[i], c.K, c.dist)
        pb, _ = project(page, c.R_noisy[i], c.t_noisy[i], c.K, c.dist)
        on_page.append(np.linalg.norm(pb - pa, axis=1).mean())
    err, shift = np.concatenate(err), np.array(shift)
    follow = np.corrcoef(shift[:-1].ravel(), shift[1:].ravel())[0, 1]
    per_frame = np.linalg.norm(shift, axis=1)
    m = c.meta
    rows.append((np.median(err), np.percentile(err, 95), err.max()))
    print(f"{name:30} noisy == true: {same} | on the object: median {np.median(err):.2f} px, 95% {np.percentile(err, 95):.2f}, worst {err.max():.2f}"
          f" | whole-object shift per frame: median {np.median(per_frame):.2f} px, mean over frames ({shift[:, 0].mean():+.2f}, {shift[:, 1].mean():+.2f})"
          f" | next frame follows this one: {follow:+.2f} | on the page marks: mean {np.mean(on_page):.2f} px"
          f" | meta: {m['noisy_camera_position_error_mm']['median']:.1f} mm, {m['noisy_camera_turn_error_degrees']['median']:.2f} degrees", flush=True)
rows = np.array(rows)
print(f"all cases: median {rows[:, 0].min():.2f} to {rows[:, 0].max():.2f} px, 95% {rows[:, 1].min():.2f} to {rows[:, 1].max():.2f} px, worst {rows[:, 2].max():.2f} px")
