"""SIFT features and verified matches between frames, with pycolmap (BSD). CPU, 2 threads.

matches(case, idx, work, R, t) -> keypoints per frame (OpenCV pixels) and a list of (i, j, pairs [m,2]).
The pair list comes from the page cameras: frames whose view directions are within 'angle' degrees.
"""
import os
import shutil
import time
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "2")
import numpy as np
import pycolmap

THREADS = 2
pycolmap.logging.minloglevel = 2  # errors only


def near_pairs(R, angle=35.0, video=2):
    """Frame pairs whose cameras look along directions within 'angle' degrees of each other, plus each frame with
    the next 'video' frames in order (a video's neighbours are close whatever the page finder says, so a frame
    with a wild page camera still gets matches)."""
    z = R[:, 2, :]  # the view direction of each camera, in the world
    cos = np.clip(z @ z.T, -1, 1)
    i, j = np.where(np.triu(np.degrees(np.arccos(cos)) < angle, 1))
    out = set(zip(i.tolist(), j.tolist()))
    out |= {(a, a + s) for s in range(1, video + 1) for a in range(len(R) - s)}
    return sorted(out)


FLAT_MM = 0.4  # the flattened picture: mm of table a pixel
FLAT_BOX = (-50.0, -50.0, 260.0, 347.0)  # the piece of table it shows: the sheet and 50 mm round it


def flat_grid():
    x0, y0, x1, y1 = FLAT_BOX
    return np.meshgrid(np.arange(x0, x1, FLAT_MM), np.arange(y0, y1, FLAT_MM))


def flat_to_frame(ab, R, t, K, dist):
    """Pixel of the flattened picture -> pixel of the frame it was made from (the same mapping both ways, so a
    page camera that is a little off moves nothing: it only decides how the picture is stretched)."""
    import cv2
    p = np.c_[FLAT_BOX[0] + ab[:, 0] * FLAT_MM, FLAT_BOX[1] + ab[:, 1] * FLAT_MM, np.zeros(len(ab))]
    return cv2.projectPoints(p.reshape(-1, 1, 3), cv2.Rodrigues(R)[0], t, K, dist)[0].reshape(-1, 2)


def flatten(case, i, R, t):
    """Frame i drawn as if looked at from straight above the table, using its page camera. Returns the picture
    and where it holds real frame pixels. Print on the sheet then looks the same from every side."""
    import cv2
    gx, gy = flat_grid()
    ab = np.c_[np.arange(gx.size) % gx.shape[1], np.arange(gx.size) // gx.shape[1]].astype(float)
    xy = flat_to_frame(ab, R, t, case.K, case.dist).reshape(*gx.shape, 2).astype(np.float32)
    front = (np.c_[gx.ravel(), gy.ravel(), np.zeros(gx.size)] @ R[2] + t[2] > 1).reshape(gx.shape)
    ok = front & (xy[..., 0] > 2) & (xy[..., 0] < case.width - 3) & (xy[..., 1] > 2) & (xy[..., 1] < case.height - 3)
    # a low camera squeezes the far table into few frame pixels: INTER_AREA is not in remap, so blur first is
    # skipped; the near views are stretched instead, which SIFT's scales take care of
    im = cv2.remap(case.frame(i), xy[..., 0], xy[..., 1], cv2.INTER_LINEAR, borderValue=0)
    im[~ok] = 0
    return im, ok


def matches(case, idx, work, R, features=3000, angle=35.0, pairs=None, redo=False, flat=False, t=None):
    """idx: the frames to use (numbers into the case). R: their page cameras [len(idx),3,3], for the pair list.
    flat: take the features from flattened pictures (needs t as well); their pixels are mapped back to the frame.
    Returns kp (list of [k,2] float arrays, OpenCV pixels), matches (list of (a, b, [m,2] int), a and b index
    idx), seconds (features, matching). Kept in work/feats.npz."""
    work = Path(work)
    file = work / "feats.npz"
    if file.exists() and not redo:
        z = np.load(file, allow_pickle=True)
        return list(z["kp"]), list(z["matches"]), z["seconds"]
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True)
    db = work / "db.db"
    names = [f"{i:03d}.jpg" for i in idx]
    pycolmap.set_random_seed(0)
    reader = pycolmap.ImageReaderOptions()
    K, d = case.K, case.dist
    clock = [time.time()]
    image_dir, valid = case.dir / "frames", []
    if flat:
        import cv2
        image_dir = work / "flat"
        image_dir.mkdir()
        for k, i in enumerate(idx):
            im, ok = flatten(case, i, R[k], t[k])
            cv2.imwrite(str(image_dir / names[k]), im, [cv2.IMWRITE_JPEG_QUALITY, 95])
            valid.append(cv2.erode(ok.astype(np.uint8), np.ones((17, 17), np.uint8)) > 0)
        reader.camera_model = "SIMPLE_PINHOLE"
        reader.camera_params = "1000,400,500"
    else:
        reader.camera_model = "OPENCV"
        reader.camera_params = ",".join(f"{v:.8f}" for v in (K[0, 0], K[1, 1], K[0, 2] + 0.5, K[1, 2] + 0.5, *d[:4]))
    ex = pycolmap.FeatureExtractionOptions()
    ex.num_threads = THREADS
    ex.sift.max_num_features = features
    pycolmap.extract_features(db, image_dir, image_names=names, camera_mode=pycolmap.CameraMode.SINGLE,
                              reader_options=reader, extraction_options=ex)
    clock.append(time.time())
    pairs = near_pairs(R, angle) if pairs is None else pairs
    (work / "pairs.txt").write_text("".join(f"{names[a]} {names[b]}\n" for a, b in pairs))
    mo = pycolmap.FeatureMatchingOptions()
    mo.num_threads = THREADS
    po = pycolmap.ImportedPairingOptions()
    po.match_list_path = str(work / "pairs.txt")
    pycolmap.match_image_pairs(db, matching_options=mo, pairing_options=po)
    clock.append(time.time())
    kp, out = [None] * len(idx), []
    with pycolmap.Database.open(db) as base:
        ids = {im.image_id: names.index(im.name) for im in base.read_all_images()}
        for image_id, k in ids.items():
            kp[k] = np.asarray(base.read_keypoints(image_id))[:, :2] - 0.5  # COLMAP's pixel middles are at .5
        pair_ids, geoms = base.read_two_view_geometries()
        for pid, g in zip(pair_ids, geoms):
            a, b = pycolmap.pair_id_to_image_pair(pid)
            m = np.asarray(g.inlier_matches)
            if len(m):
                out.append((ids[a], ids[b], m.astype(np.int32)))
    os.remove(db)
    if flat:  # features on the picture's black border go; the rest get their frame pixels
        shutil.rmtree(image_dir)
        for k in range(len(idx)):
            q = np.clip(np.round(kp[k]).astype(int), 0, np.array(valid[k].shape)[::-1] - 1)
            good = valid[k][q[:, 1], q[:, 0]]
            renumber = np.cumsum(good) - 1
            kp[k] = flat_to_frame(kp[k][good], R[k], t[k], K, d)
            for n_, (a_, b_, m) in enumerate(out):
                for side, who in ((0, a_), (1, b_)):
                    if who == k:
                        m = m[good[m[:, side]]]
                        m[:, side] = renumber[m[:, side]]
                out[n_] = (a_, b_, m)
        out = [x for x in out if len(x[2])]
    seconds = np.diff(clock)
    np.savez_compressed(file, kp=np.array(kp, dtype=object), matches=np.array(out, dtype=object), seconds=seconds)
    return kp, out, seconds
