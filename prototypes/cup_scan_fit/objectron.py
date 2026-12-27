"""Run a real Objectron video through the pipeline.  usage: objectron.py SCHEMA_DIR OUTDIR ID   (ID like cup/batch-5/39)

Downloads the video and its annotation (dataset under C-UDA; nothing is committed), and writes OUTDIR/v1.mp4,
OUTDIR/poses.npz and OUTDIR/truth.npz in the form the other steps expect. Camera positions are the phone's own
AR tracking. SCHEMA_DIR holds the dataset's .proto files compiled with protoc.
"""
import subprocess
import sys

import cv2
import numpy as np

from pages import square

BASE = "https://storage.googleapis.com/objectron"
VIEWS = 45  # about forty frames are enough; more only costs time


def main(schema, out, ident):
    sys.path.insert(0, schema)
    import annotation_data_pb2

    for url, name in ((f"{BASE}/videos/{ident}/video.MOV", "video.MOV"), (f"{BASE}/annotations/{ident}.pbdata", "ann")):
        subprocess.run(["curl", "-sSf", "-m", "300", "-o", f"{out}/{name}", url], check=True)
    seq = annotation_data_pb2.Sequence()
    seq.ParseFromString(open(f"{out}/ann", "rb").read())
    frames = seq.frame_annotations
    obj = seq.objects[0]
    centre, size = np.array(obj.translation), np.array(obj.scale)

    views = []
    for f in frames:
        view = np.array(f.camera.view_matrix).reshape(4, 4)
        K = np.array(f.camera.intrinsics).reshape(3, 3)
        H = f.camera.image_resolution_height
        # ARKit: y up, z backwards, sensor landscape. OpenCV, on the upright video: y down, z forwards.
        turn = np.array([[0, -1, 0], [1, 0, 0], [0, 0, 1]]) @ np.diag([1, -1, -1])
        R, t = turn @ view[:3, :3], turn @ view[:3, 3]
        Kp = np.array([[K[1, 1], 0, H - K[1, 2]], [0, K[0, 0], K[0, 2]], [0, 0, 1]])
        views.append((R, t, Kp, np.array(f.plane_center), np.array(view)))

    # The table: its height, from the tracked plane (given in camera coordinates) put into the world.
    ground = np.median([(v[4][:3, :3].T @ (v[3] - v[4][:3, 3]))[1] for v in views])
    B = np.column_stack([[1, 0, 0], [0, 0, 1], [0, -1, 0]])  # the pipeline's axes: height is -z
    origin = np.array([centre[0] - 0.11, ground, centre[2] - 0.15])

    cap = cv2.VideoCapture(f"{out}/video.MOV")
    writer = cv2.VideoWriter(f"{out}/v1.mp4", cv2.VideoWriter_fourcc(*"mp4v"), 30, (1440, 1440))
    i, keep, s = -1, [], None
    while True:
        ok, im = cap.read()
        if not ok or i + 1 >= len(views):
            break
        i += 1
        s = 1440 / max(im.shape[:2])
        writer.write(square(im))
        if i % max(1, len(views) // VIEWS) == 0:
            keep.append(i)
    writer.release()

    Ks = [np.diag([s, s, 1]) @ views[i][2] for i in keep]
    rvecs = [cv2.Rodrigues(views[i][0] @ B)[0].ravel() for i in keep]
    tvecs = [views[i][0] @ origin + views[i][1] for i in keep]
    np.savez(f"{out}/poses.npz", K=Ks, dist=np.zeros(5), video=np.ones(len(keep), int), frame=keep,
             rvec=rvecs, tvec=tvecs)

    Ro = np.array(obj.rotation).reshape(3, 3)
    np.savez(f"{out}/truth.npz", size=size * 1000, rotation=B.T @ Ro, centre=B.T @ (centre - origin) * 1000)
    # A check of the conventions: the box centre must land where the annotators marked it.
    errs = []
    for i in keep:
        R, t, Kp = views[i][:3]
        p = Kp @ (R @ centre + t)
        k = frames[i].annotations[0].keypoints[0].point_2d
        errs.append(np.linalg.norm(p[:2] / p[2] - [k.x * 1440, k.y * 1920]))
    print(ident, "views", len(keep), "box mm", (size * 1000).round(), "camera check px", round(float(np.median(errs)), 1))


if __name__ == "__main__":
    main(*sys.argv[1:4])
