"""A phone case whose video the real page follower can track.  usage: make_dense.py SHAPE LOOK [VIEWS_PER_RING=144] [KEEP=6]

The bench's phone cases hold 72 frames 15 degrees apart. scan-fresh's track.py follows the page by optical flow from
frame to frame and needs close frames (BENCH.md says so, and run.py on a 72 frame case stops at "find the object").
This renders the same three rings with VIEWS_PER_RING frames each into object.mp4 and keeps every KEEP-th frame
as the bench case (frames/, cams, masks_true, depth_true, score grid). With 144 and 6 the case holds 72 frames, 24 a
ring, like the default set. meta.json's "video_frame" says which video frame each kept frame is.

It is bench/render.py's make_case with that one change (its film() is a nested function, so it is repeated here);
nothing in bench/ is edited. Case name: SHAPE__LOOK__phone__v144.
"""
import json
import os
import sys
import zlib
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "bench"))
import fresh  # noqa: E402
import render as r  # noqa: E402
import shapes  # noqa: E402
from case import CASES  # noqa: E402


def make(shape, look, views=144, keep=6, log=print):
    model = r.Model(shape)
    name = f"{shape}__{look}__phone__v{views}"
    out = CASES / name
    (out / "frames").mkdir(parents=True, exist_ok=True)
    W, H, K, dist = r.W, r.H, r.K, r.DIST
    rng = np.random.default_rng(zlib.crc32(name.encode()))
    dirs, dirs1 = r.pixel_dirs(dist, r.SS), r.pixel_dirs(dist, 1)
    model.mips = r.table_picture(model)
    yy, xx = np.mgrid[0:H, 0:W]
    vignette = 1.04 - 0.3 * (((xx - W / 2) ** 2 + (yy - H / 2) ** 2) / (H / 2) ** 2)
    scale = W / fresh.render.W

    def film(file, path, thing, mips):
        video = cv2.VideoWriter(str(out / f"{file}.mp4"), cv2.VideoWriter_fourcc(*"mp4v"), 30, (W, H))
        shake, last, kept = np.zeros(3), None, []
        for n, (angle, down, far) in enumerate(path):
            aim = model.aim if thing else np.float64([shapes.CX, shapes.CY, -25])
            shake = 0.85 * shake + rng.normal(0, 1.6, 3)
            R, t = fresh.render.camera(angle + shake[0] * 0.15, down + shake[1] * 0.15, far + shake[2], aim + shake)
            R, t = r.roll(R, t, 1.5 * np.sin(n / 9 + 1) + 0.4 * shake[1])
            im, mask, depth = r.draw(mips, thing, look, R, t, dirs, dirs1, dist)
            here = cv2.projectPoints(aim[None], cv2.Rodrigues(R)[0], t, K, dist)[0].ravel() + 8 * scale * np.sin([n / 7, n / 11])
            moved = np.zeros(2) if last is None else here - last + rng.normal(0, 3 * scale, 2)
            last = here
            moved *= min(1, 20 / (np.linalg.norm(moved) + 1e-9))
            glare = 1 + 0.25 * np.exp(-((xx - W * (0.5 + 0.4 * np.sin(n / 40))) ** 2 + (yy - H * 0.55) ** 2) / (180 * scale) ** 2)
            im = r.hand_and_sensor(im, moved, rng, (vignette * glare)[..., None])
            video.write(im)
            if thing and n % keep == 0:
                cv2.imwrite(str(out / "frames" / f"{len(kept):03d}.jpg"), im, [cv2.IMWRITE_JPEG_QUALITY, 92])
                kept.append((R, t, mask, depth, *r.disturb(R, t, dist, mask, rng), n))
            if thing and n % 72 == 71:
                log(f"  {n + 1}/{len(path)} frames", flush=True)
        video.release()
        return kept

    film("empty", [(a, 68, 520) for a in np.linspace(80, 100, 60)], None, r.table_picture())
    kept = film("object", r.shots(views), model, model.mips)
    R, t, masks, depth, Rn, tn, frame = (np.array(a) for a in zip(*kept))
    np.savez(out / "cams.npz", K=K, dist=dist, R=R, t=t, R_noisy=Rn, t_noisy=tn)
    np.savez_compressed(out / "masks_true.npz", masks=masks)
    np.savez_compressed(out / "depth_true.npz", depth=depth)
    np.savez_compressed(out / "scoregrid.npz", **r.outline_hull(model, list(zip(R, t)), masks, dist))
    if (out / "truth.npz").exists():
        (out / "truth.npz").unlink()
    os.link(model.truth_file, out / "truth.npz")
    where = np.linalg.norm(np.einsum("nji,nj->ni", R, t) - np.einsum("nji,nj->ni", Rn, tn), axis=1)
    turn = np.degrees(np.arccos(np.clip((np.einsum("nij,nij->n", R, Rn) - 1) / 2, -1, 1)))
    meta = dict(shape=shape, look=look, capture="phone", frames=len(R), views_per_ring=views // keep, width=W, height=H,
                video_frames=3 * views, video_frame=frame.tolist(),
                rings_down_degrees=[x[0] for x in r.RINGS], rings_distance_mm=[x[1] for x in r.RINGS],
                light_towards=r.LIGHT.tolist(), aim=model.aim.tolist(), size_mm=(model.hi - model.lo).tolist(),
                noisy_camera_mark_error_px=r.NOISY_PX,
                noisy_camera_position_error_mm=dict(median=float(np.median(where)), max=float(where.max())),
                noisy_camera_turn_error_degrees=dict(median=float(np.median(turn)), max=float(turn.max())),
                units="mm, page coordinates, up is -z", page_seed=r.PAGE_SEED)
    (out / "meta.json").write_text(json.dumps(meta, indent=1))
    log(f"{name}: {3 * views} video frames, {len(R)} kept")
    return out


if __name__ == "__main__":
    make(sys.argv[1], sys.argv[2], *(int(a) for a in sys.argv[3:5]))
