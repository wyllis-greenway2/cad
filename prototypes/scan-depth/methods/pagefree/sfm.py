"""Camera positions from the frames alone, with pycolmap (BSD): SIFT, matching, incremental mapping. CPU only.

reconstruct(image_dir, work_dir, names, K, dist) -> dict. The result is in its own frame and its own unit:
the caller has to give scale, up and the table (see align.py).
"""
import os
import shutil
import time
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "2")
import numpy as np
import pycolmap

THREADS = 2


def reconstruct(image_dir, work_dir, names, K=None, dist=None, pairs="exhaustive", mask_dir=None, peak=None,
                features=3000, each=None):
    """names: frame files in order. K, dist given: the lens is fixed (OpenCV's K; COLMAP's middle is half a pixel
    on). K None: one SIMPLE_RADIAL lens is found by COLMAP. Returns R [n,3,3], t [n,3] (world to camera, nan
    where a frame was not placed), ok [n], points [m,3], track [m] (views per point), reproj (mean px), focal.
    """
    work = Path(work_dir)
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True)
    db = work / "db.db"
    pycolmap.set_random_seed(0)
    reader = pycolmap.ImageReaderOptions()
    if K is not None:
        d = np.zeros(5) if dist is None else np.asarray(dist, float)
        assert abs(d[4]) < 1e-12, "OPENCV model has no k3"
        reader.camera_model = "OPENCV"
        reader.camera_params = ",".join(f"{v:.8f}" for v in (K[0, 0], K[1, 1], K[0, 2] + 0.5, K[1, 2] + 0.5, *d[:4]))
    else:
        reader.camera_model = "SIMPLE_RADIAL"
    if mask_dir is not None:
        reader.mask_path = str(mask_dir)
    ex = pycolmap.FeatureExtractionOptions()
    ex.num_threads = THREADS
    ex.sift.max_num_features = features  # 8192 is COLMAP's usual; matching time goes with the square
    if peak is not None:
        ex.sift.peak_threshold = peak
    clock = [time.time()]
    pycolmap.extract_features(db, image_dir, image_names=list(names), camera_mode=pycolmap.CameraMode.SINGLE if each is None else pycolmap.CameraMode.PER_IMAGE,
                              reader_options=reader, extraction_options=ex)
    if each is not None:  # a lens per frame, each known (a phone that refocuses): K [n,3,3] in the order of names
        with pycolmap.Database.open(db) as base:
            which = {im.name: im.camera_id for im in base.read_all_images()}
            for cam in base.read_all_cameras():
                k = each[[i for i, nm in enumerate(names) if which[nm] == cam.camera_id][0]]
                cam.params = [k[0, 0], k[1, 1], k[0, 2] + 0.5, k[1, 2] + 0.5, 0, 0, 0, 0]
                base.update_camera(cam)
    clock.append(time.time())
    mo = pycolmap.FeatureMatchingOptions()
    mo.num_threads = THREADS
    if pairs == "exhaustive":
        pycolmap.match_exhaustive(db, matching_options=mo)
    else:  # pairs: a list of (i, j) into names
        (work / "pairs.txt").write_text("".join(f"{names[i]} {names[j]}\n" for i, j in pairs))
        po = pycolmap.ImportedPairingOptions()
        po.match_list_path = str(work / "pairs.txt")
        pycolmap.match_image_pairs(db, matching_options=mo, pairing_options=po)
    clock.append(time.time())
    opt = pycolmap.IncrementalPipelineOptions()
    opt.num_threads = THREADS
    opt.random_seed = 0
    opt.multiple_models = True
    opt.min_model_size = 3
    if K is not None:
        opt.ba_refine_focal_length = opt.ba_refine_extra_params = opt.ba_refine_principal_point = False
        opt.mapper.abs_pose_refine_focal_length = opt.mapper.abs_pose_refine_extra_params = False
    recs = pycolmap.incremental_mapping(db, image_dir, work / "sparse", options=opt)
    clock.append(time.time())
    n = len(names)
    out = dict(R=np.full((n, 3, 3), np.nan), t=np.full((n, 3), np.nan), ok=np.zeros(n, bool), points=np.zeros((0, 3)),
               track=np.zeros(0, int), reproj=float("nan"), focal=float("nan"), models=len(recs), obs=np.zeros(n, int),
               stage_seconds=np.diff(clock))  # features, matching, mapping
    if not recs:
        return out
    rec = max(recs.values(), key=lambda r: r.num_reg_images())  # the largest model
    index = {name: i for i, name in enumerate(names)}
    for im in rec.images.values():
        if not im.has_pose:
            continue
        i = index[im.name]
        m = im.cam_from_world().matrix()
        out["R"][i], out["t"][i], out["ok"][i] = m[:, :3], m[:, 3], True
        out["obs"][i] = im.num_points3D
    pts = list(rec.points3D.values())
    out["points"] = np.array([p.xyz for p in pts]).reshape(-1, 3)
    out["track"] = np.array([p.track.length() for p in pts])
    out["reproj"] = float(rec.compute_mean_reprojection_error())
    cam = next(iter(rec.cameras.values()))
    out["focal"] = float(cam.params[0])
    out["params"] = np.array(cam.params)
    return out


def ring_pairs(rings, views, reach=3, across=20.0):
    """The pairs a video that goes round in rings would give by its order, plus ring to ring where the angle
    round is within 'across' degrees. Frame i of ring k sits at (i / views + k / (3 * views)) * 360 degrees.
    Saves time only (426 pairs for 2556). Exhaustive matching needs no such knowledge; it was run on one case
    (cup, page in view: 72 of 72 placed, 0.38 mm), never on the same case as this list."""
    out = set()
    angle = lambda k, i: (i / views + k / (len(range(rings)) * views)) * 360
    for k in range(rings):
        for i in range(views):
            for step in range(1, reach + 1):
                out.add(tuple(sorted((k * views + i, k * views + (i + step) % views))))
            for k2 in range(k + 1, rings):
                for j in range(views):
                    d = abs((angle(k, i) - angle(k2, j) + 180) % 360 - 180)
                    if d <= across:
                        out.add((k * views + i, k2 * views + j))
    return sorted(out)


def video_pairs(n, reach=6):
    """Each frame against the next few, for frames in video order."""
    return [(i, j) for i in range(n) for j in range(i + 1, min(n, i + reach + 1))]
