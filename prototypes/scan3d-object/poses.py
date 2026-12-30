# usage: poses.py <dir with f1.jpg .. fN.jpg, upright> : where each photo was taken from, found by matching spots between them (COLMAP).
import sys, os, glob, shutil, numpy as np, pycolmap
from PIL import Image
d = sys.argv[1]
names = sorted(os.path.basename(p) for p in glob.glob(f"{d}/f*.jpg"))
for x in ("db.db", "sparse"):
    if os.path.isdir(f"{d}/{x}"): shutil.rmtree(f"{d}/{x}")
    elif os.path.exists(f"{d}/{x}"): os.remove(f"{d}/{x}")
for i, n in enumerate(names):                                     # one lens, known from the photo: 26 mm equivalent
    w, h = Image.open(f"{d}/{n}").size
    f = 26 / 43.27 * np.hypot(w, h)
    reader = pycolmap.ImageReaderOptions(camera_model="SIMPLE_RADIAL", camera_params=f"{f},{w / 2},{h / 2},0")
    sift = pycolmap.FeatureExtractionOptions()
    sift.max_image_size = 3200
    sift.sift.max_num_features = 20000
    sift.sift.estimate_affine_shape = True                        # (the floor is seen from very different angles)
    sift.sift.domain_size_pooling = True
    pycolmap.extract_features(f"{d}/db.db", d, image_names=[n], reader_options=reader, extraction_options=sift)
pycolmap.match_exhaustive(f"{d}/db.db")
os.makedirs(f"{d}/sparse")
o = pycolmap.IncrementalPipelineOptions()
o.min_model_size = 3; o.mapper.init_min_tri_angle = 4; o.mapper.abs_pose_min_num_inliers = 15; o.mapper.init_min_num_inliers = 40
maps = pycolmap.incremental_mapping(f"{d}/db.db", d, f"{d}/sparse", options=o)
for k, m in maps.items():
    print("model", k, "- photos placed:", sorted(i.name for i in m.images.values() if i.has_pose), "points:", m.num_points3D(), "miss px:", round(m.compute_mean_reprojection_error(), 2))
import sqlite3
db = sqlite3.connect(f"{d}/db.db")
ids = dict(db.execute("select image_id,name from images"))
for pair, rows in db.execute("select pair_id, rows from two_view_geometries"):
    b = pair % 2147483647; a = (pair - b) // 2147483647
    if rows: print(f"  {ids[a]} with {ids[b]}: {rows} spots agree")
