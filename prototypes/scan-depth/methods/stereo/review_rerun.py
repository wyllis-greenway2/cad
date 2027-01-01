"""Skeptic's re-run: stereo from scratch (own depth map folder, own result tag), nothing reused from the track."""
import sys
sys.path.insert(0, "/home/user/cad/prototypes/scan-depth/methods/stereo")
import run
from common import DATA
run.WORK = DATA / "stereo_review"
cams = sys.argv[1]
for name in sys.argv[2:]:
    try:
        run.run(name, cams, tag="review", redo=True)
    except Exception as e:
        print("FAILED", name, type(e).__name__, e, flush=True)
