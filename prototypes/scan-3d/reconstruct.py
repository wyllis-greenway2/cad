"""Camera positions and a cloud of points from the frames of one scan (throwaway, `q_photo_to_cad`, step B of `docs/scan_pipeline_plan.md`).

  python reconstruct.py <folder of scans>/<scan>      (run.sh picks the newest)

Writes into <scan>/3d/: COLMAP's database and model, points.ply, and view.html (turnable, needs no server).
"""
import json
import shutil
import sys
import time
import webbrowser
from pathlib import Path

import numpy as np
import pycolmap

HERE = Path(__file__).resolve().parent
POINTS_SHOWN = 30000


def step(text):
    print(f"\n=== {text}  ({time.strftime('%H:%M:%S')})", flush=True)


def main(scan):
    names = sorted(p.name for p in scan.glob("f*.jpg"))
    if len(names) < 8:
        sys.exit(f"{scan} has {len(names)} frames: too few. Save the video again.")
    out = scan / "3d"
    if out.exists():
        shutil.rmtree(out)  # (only what an earlier run of this wrote)
    out.mkdir()
    database = out / "database.db"

    step(f"Finding details in {len(names)} frames")
    extraction = pycolmap.FeatureExtractionOptions()
    extraction.max_image_size = 1600
    extraction.sift.max_num_features = 4096
    # one phone, one video: all frames share one camera, whose lens is worked out with the positions
    pycolmap.extract_features(database, scan, image_names=names, camera_mode=pycolmap.CameraMode.SINGLE,
                              extraction_options=extraction, device=pycolmap.Device.cpu)

    step("Matching every frame with every other (the slow part)")
    pycolmap.match_exhaustive(database, device=pycolmap.Device.cpu)

    step("Working out where the camera was")
    (out / "model").mkdir()
    models = pycolmap.incremental_mapping(database, scan, out / "model")
    if not models:
        sys.exit("\nNo camera positions could be worked out. Usually the object or table has too little surface detail,\n"
                 "or the video is blurred: put newspaper under the object and film slowly.")
    model = max(models.values(), key=lambda m: m.num_reg_images())

    images = sorted((model.images[i] for i in model.reg_image_ids()), key=lambda im: im.name)
    cameras = np.array([im.projection_center() for im in images])
    views = np.array([im.viewing_direction() for im in images])

    # what the cameras were looking at: the point nearest to all their lines of sight
    a, b = np.zeros((3, 3)), np.zeros(3)
    for centre, view in zip(cameras, views):
        across = np.eye(3) - np.outer(view, view)
        a += across
        b += across @ centre
    focus = np.linalg.lstsq(a, b, rcond=None)[0]

    # up: across the plane the camera moved in, towards the cameras
    _, _, axes = np.linalg.svd(cameras - cameras.mean(axis=0))
    up = axes[2] if np.dot(axes[2], cameras.mean(axis=0) - focus) >= 0 else -axes[2]
    right = axes[0]
    turn = np.array([right, np.cross(up, right), up])  # rows: x, y, z of the view
    reach = float(np.median(np.linalg.norm(cameras - focus, axis=1))) or 1.0

    points = [p for p in model.points3D.values() if p.track.length() >= 3 and p.error < 2.0]
    if not points:
        sys.exit("\nThe camera was placed, but no points could be trusted. Film more slowly, with more detail under the object.")
    xyz = (np.array([p.xyz for p in points]) - focus) @ turn.T / reach
    colour = np.array([p.color for p in points], dtype=int)
    near = np.linalg.norm(xyz, axis=1) < 2.5  # (stray points far behind would shrink the picture)
    xyz, colour = xyz[near], colour[near]

    with open(out / "points.ply", "w") as f:
        f.write(f"ply\nformat ascii 1.0\nelement vertex {len(xyz)}\nproperty float x\nproperty float y\nproperty float z\n"
                "property uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n")
        for p, c in zip(xyz, colour):
            f.write(f"{p[0]:.5f} {p[1]:.5f} {p[2]:.5f} {c[0]} {c[1]} {c[2]}\n")

    shown = slice(None, None, max(1, len(xyz) // POINTS_SHOWN + 1)) if len(xyz) > POINTS_SHOWN else slice(None)
    summary = (f"{len(images)} of {len(names)} frames placed, {len(xyz)} points, "
               f"fit error {model.compute_mean_reprojection_error():.2f} pixels")
    data = {
        "summary": summary,
        "points": [[round(float(v), 4) for v in p] + [int(k) for k in c] for p, c in zip(xyz[shown], colour[shown])],
        "cameras": [[round(float(v), 4) for v in (c - focus) @ turn.T / reach] for c in cameras],
    }
    page = (HERE / "view.html").read_text().replace("/*DATA*/null", json.dumps(data))
    (out / "view.html").write_text(page)

    step("Done")
    print(summary)
    if len(images) < len(names) / 2:
        print("Less than half of the frames could be placed: film slower, and put newspaper under the object.")
    print(f"View: {out / 'view.html'}")
    webbrowser.open((out / "view.html").as_uri())


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]).resolve())
