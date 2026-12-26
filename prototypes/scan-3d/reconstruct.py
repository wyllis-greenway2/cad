"""Camera positions and a cloud of points from the frames of one scan (throwaway, `q_photo_to_cad`, step B of `docs/scan_pipeline_plan.md`).

  python reconstruct.py <folder of scans>/<scan>      (run.sh picks the newest)

Writes into <scan>/3d/: COLMAP's database and model, points.ply, view.html (turnable, needs no server) and top.jpg, the table
seen straight from above, which Scan part traces; and solid.stl (`solid.py`), a rough solid of what stands on the table.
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
VIDEO = 40  # more frames than this come from a video, in the order they were taken
POINTS_SHOWN = 30000


def step(text):
    print(f"\n=== {text}  ({time.strftime('%H:%M:%S')})", flush=True)


def table_normal(xyz, towards, thick):
    """The direction straight up from the flat surface that holds the most points (the table and its newspaper)."""
    random = np.random.default_rng(1)
    best = None
    for _ in range(800):
        a, b, c = xyz[random.choice(len(xyz), 3, replace=False)]
        n = np.cross(b - a, c - a)
        length = np.linalg.norm(n)
        if length == 0:
            continue
        on = np.abs((xyz - a) @ (n / length)) < thick
        if best is None or on.sum() > best.sum():
            best = on
    flat = xyz[best]
    n = np.linalg.svd(flat - flat.mean(axis=0), full_matrices=False)[2][2]
    middle = flat.mean(axis=0)
    return (n if np.dot(n, towards - middle) >= 0 else -n), middle


def top_view(scan, out, model, images, up):
    """The most downward frame, turned so that it looks straight down. Only the camera's turning is changed, so any
    face that lies flat (the table's, or a part's top) comes out in its true shape, at a scale that is set later."""
    listed = json.loads((scan / "scan.json").read_text())["frames"] if (scan / "scan.json").exists() else []
    sharp = {f"f{f['n']:03d}.jpg": f["sharp"] for f in listed}
    down = np.array([-np.dot(im.viewing_direction(), up) for im in images])
    image = max((im for im, d in zip(images, down) if d >= down.max() - 0.05), key=lambda im: sharp.get(im.name, 0))
    camera = model.cameras[image.camera_id]
    turn = np.asarray(image.cam_from_world().rotation.matrix())  # world to camera
    z = -up
    x = turn[0] - np.dot(turn[0], z) * z
    x /= np.linalg.norm(x)
    virtual = np.array([x, np.cross(z, x), z])  # world to the straight-down camera

    picture = pycolmap.Bitmap.read(scan / image.name, as_rgb=True).to_array()
    high, wide = picture.shape[:2]
    across, along = np.linspace(0, wide, 50), np.linspace(0, high, 50)
    edge = np.concatenate([np.c_[across, np.zeros(50)], np.c_[across, np.full(50, high)],
                           np.c_[np.zeros(50), along], np.c_[np.full(50, wide), along]])
    rays = np.asarray(camera.cam_from_img(edge))
    rays = np.c_[rays, np.ones(len(rays))] @ turn @ virtual.T  # camera to world to straight-down
    rays = rays[rays[:, 2] > 0.2]
    if len(rays) < 3:
        sys.exit("\nNo frame looks down at the table. End the video looking straight down at the part.")
    flat = np.clip(rays[:, :2] / rays[:, 2:], -2, 2)
    low, size = flat.min(axis=0), np.ptp(flat, axis=0)
    scale = 1600 / size.max()
    w, h = (int(v) for v in np.maximum(8, np.round(size * scale)))
    u, v = np.meshgrid((np.arange(w) + 0.5) / scale + low[0], (np.arange(h) + 0.5) / scale + low[1])
    seen = np.c_[u.ravel(), v.ravel(), np.ones(w * h)] @ virtual @ turn.T
    front = seen[:, 2] > 1e-6
    at = np.full((w * h, 2), -1.0)
    at[front] = np.asarray(camera.img_from_cam(seen[front])) - 0.5
    ax, ay = at[:, 0], at[:, 1]
    inside = (ax >= 0) & (ay >= 0) & (ax < wide - 1) & (ay < high - 1)
    ax, ay = ax[inside], ay[inside]
    ix, iy = ax.astype(int), ay.astype(int)
    fx, fy = (ax - ix)[:, None], (ay - iy)[:, None]
    result = np.full((w * h, 3), 255, dtype=np.uint8)
    result[inside] = ((picture[iy, ix] * (1 - fx) + picture[iy, ix + 1] * fx) * (1 - fy)
                      + (picture[iy + 1, ix] * (1 - fx) + picture[iy + 1, ix + 1] * fx) * fy + 0.5).astype(np.uint8)
    pycolmap.Bitmap.from_array(result.reshape(h, w, 3)).write(out / "top.jpg")
    lean = np.degrees(np.arccos(min(1.0, -np.dot(image.viewing_direction(), up))))
    print(f"Straight-down picture from {image.name}, which looked {lean:.0f} degrees off straight down")


def main(scan):
    pycolmap.logging.minloglevel = 2  # (errors only: the last lines of this are shown on the phone)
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
    extraction.max_image_size = 1920
    extraction.sift.max_num_features = 16384
    # faint detail counts: at COLMAP's usual 0.0067 a mug on a dark table gave 8 of 49 frames; far more at this
    extraction.sift.peak_threshold = 0.002
    # one phone, one video: all frames share one camera, whose lens is worked out with the positions
    pycolmap.extract_features(database, scan, image_names=names, camera_mode=pycolmap.CameraMode.SINGLE,
                              extraction_options=extraction, device=pycolmap.Device.cpu)

    if len(names) > VIDEO:
        # A video: each frame is compared only with the ones near it in time. Comparing all with all lets one side of a thing
        # be taken for another where its pattern repeats round it, and takes far longer.
        step("Matching each frame with its neighbours (the slow part)")
        near = pycolmap.SequentialPairingOptions()
        near.overlap, near.quadratic_overlap = 10, False
        pycolmap.match_sequential(database, pairing_options=near, device=pycolmap.Device.cpu)
    else:
        step("Matching every frame with every other (the slow part)")
        pycolmap.match_exhaustive(database, device=pycolmap.Device.cpu)

    step("Working out where the camera was")
    (out / "model").mkdir()
    options = pycolmap.IncrementalPipelineOptions()
    options.min_num_matches = 10  # (looser than usual, for objects with little surface detail)
    options.mapper.init_min_tri_angle = 8
    options.mapper.init_min_num_inliers = 50
    # a frame is placed on weaker evidence than usual: with the usual limits a phone video of a mug broke into pieces
    options.mapper.abs_pose_min_num_inliers = 12
    options.mapper.abs_pose_min_inlier_ratio = 0.1
    options.mapper.abs_pose_max_error = 18.0
    options.mapper.filter_max_reproj_error = 8.0
    options.triangulation.ignore_two_view_tracks = False
    # the answer differs from try to try and a try is quick next to the matching: the fullest of a few is kept
    models, most = None, 0
    for seed in range(4):
        options.random_seed = seed
        folder = out / "model" / str(seed)
        folder.mkdir()
        tried = pycolmap.incremental_mapping(database, scan, folder, options=options)
        placed = max((m.num_reg_images() for m in tried.values()), default=0)
        print(f"Try {seed + 1}: {placed} of {len(names)} frames placed", flush=True)
        if placed > most:
            models, most = tried, placed
        if most >= 0.9 * len(names):
            break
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

    reach = float(np.median(np.linalg.norm(cameras - focus, axis=1))) or 1.0

    points = [p for p in model.points3D.values() if p.track.length() >= 3 and p.error < 2.0]
    if not points:
        sys.exit("\nThe camera was placed, but no points could be trusted. Film more slowly, with more detail under the object.")
    world = np.array([p.xyz for p in points])
    up, floor = table_normal(world, cameras.mean(axis=0), 0.008 * reach)
    right = np.linalg.svd(cameras - cameras.mean(axis=0))[2][0]
    right = right - np.dot(right, up) * up
    right /= np.linalg.norm(right)
    turn = np.array([right, np.cross(up, right), up])  # rows: x, y, z of the view
    xyz = (world - focus) @ turn.T / reach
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

    step("Making the straight-down picture")
    top_view(scan, out, model, images, up)

    step("Making the solid")
    try:
        from solid import make_solid
        make_solid(scan, out, model, images, up, floor, focus, HERE / ".venv" / "u2netp.onnx")
    except Exception as problem:  # (the picture and the points are still of use)
        print(f"No solid was made: {problem}")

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
