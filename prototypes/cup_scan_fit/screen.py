"""Which Objectron videos go all the way round?  usage: screen.py SCHEMA_DIR CATEGORY HOW_MANY  (reads annotations only)"""
import sys
import urllib.request

import numpy as np

BASE = "https://storage.googleapis.com/objectron"


def get(url):
    return urllib.request.urlopen(url, timeout=60).read()


def main(schema, category, many):
    sys.path.insert(0, schema)
    import annotation_data_pb2

    for ident in get(f"{BASE}/v1/index/{category}_annotations_test").decode().split()[: int(many)]:
        seq = annotation_data_pb2.Sequence()
        try:
            seq.ParseFromString(get(f"{BASE}/annotations/{ident}.pbdata"))
        except OSError:
            continue
        centre = np.array(seq.objects[0].translation)
        views = [np.array(f.camera.view_matrix).reshape(4, 4) for f in seq.frame_annotations]
        rel = np.array([-v[:3, :3].T @ v[:3, 3] for v in views]) - centre  # up is y
        angle = np.sort(np.degrees(np.arctan2(rel[:, 2], rel[:, 0])))
        down = np.degrees(np.arctan2(rel[:, 1], np.hypot(rel[:, 0], rel[:, 2])))
        round_it = 360 - np.diff(np.r_[angle, angle[0] + 360]).max()
        print(f"{ident} round {round_it:.0f} down {down.min():.0f}..{down.max():.0f} size {np.round(np.array(seq.objects[0].scale) * 100)} cm"
              f" objects {len(seq.objects)}", flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:4])
