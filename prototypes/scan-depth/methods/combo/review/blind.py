"""Truth-leak test: run combo on a world from which everything a real scan lacks has been taken away.

usage: blind.py CASE [combo key=value ...]
The world (DATA/combo/review/blind_world) gets: frames, K, dist, the cameras combo chose in the "noisy" slot.
Taken away: true cameras (replaced by nonsense), depth_true, truth, scoregrid, every meta key but the frame
count and size (and the variant's frame lists). masks_true stays when outlines=true (the declared input) and is
REPLACED by the found outlines when outlines=real. The score is switched off. The result is saved as CASE_blind
and compared by hand (compare.py) with the normal run CASE_rev.
"""
import json
import os
import sys
from pathlib import Path

DATA = Path("/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data")
os.environ["COMBO_WORLD"] = str(DATA / "combo" / "review" / "blind_world")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np  # noqa: E402
import lib  # noqa: E402
import combo  # noqa: E402

name = [a for a in sys.argv[1:] if "=" not in a][0]
opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
folder, word = lib.make_world(name, opts.get("cameras", "refined"), print, opts.get("lens", ""))
cams = dict(np.load(folder / "cams.npz"))
n = len(cams["R_noisy"])
cams["R"] = np.tile(np.eye(3), (n, 1, 1))
cams["t"] = np.tile([0.0, 0.0, 1000.0], (n, 1))
os.remove(folder / "cams.npz")
np.savez(folder / "cams.npz", **cams)
for f in ("depth_true.npz", "truth.npz", "scoregrid.npz"):
    (folder / f).unlink(missing_ok=True)
meta = json.loads((folder / "meta.json").read_text())
keep = {k: meta[k] for k in ("frames", "width", "height", "of", "frames_of_parent", "from_frames") if k in meta}
(folder / "meta.json").write_text(json.dumps(keep))
if opts.get("outlines") == "real":
    found = np.load(lib.ROOT / "cases" / meta["of"] / "masks_real.npz")["masks"][np.array(meta["frames_of_parent"])[meta["from_frames"]]]
    (folder / "masks_true.npz").unlink()
    np.savez_compressed(folder / "masks_true.npz", masks=found)
stub = dict(volume_overlap=0, cavity_recall=0, false_carve=0, extra=0, closed=True, to_truth_mm=dict(median=0, p95=0, p99=0),
            from_truth_mm=dict(median=0, p95=0, p99=0))
lib.score = lambda *a, **k: dict(stub)
lib.row = lambda s: "no score (blind)"
combo.run(name, tag="blind", **opts)
