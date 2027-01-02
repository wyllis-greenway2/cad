"""combo.py, unchanged, on the owner's real mug through track mug's adapter. No truth, so no score.

usage: mug_run.py mug_A|mug_B [tag=name] [combo key=value ...]
Everything stays under R2 (the page in the frames is a personal document): source case R2/combo_src/cases/,
combo's world and results R2/combo_src/combo/, and a copy of the result as R2/results/<case>/combo[_tag].npz so
that track mug's measure.py can read it.
What differs from a bench run, all outside combo.py:
  - the start hull is not carved here: the adapter's hulls are used (carved by bench/baseline.py from the pipeline's
    90 outlines of that half with their page cameras). tolerance 0 -> its strict hull, otherwise its 8% hull.
    (The 72 frames of the case are not the frames the outlines belong to, so combo's own carve cannot run.)
  - lens=f,k1,k2 by default: the lens is a found one.
  - bench/score.py is switched off.
"""
import json
import os
import shutil
import sys
from pathlib import Path

R2 = Path("/tmp/claude-0/s/895284824290/scratchpad/mug-upload/r2")
SRC = R2 / "combo_src"
os.environ["COMBO_SOURCE"] = str(SRC)
sys.modules["openvino_telemetry"] = None
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np  # noqa: E402
import lib  # noqa: E402
import combo  # noqa: E402

name = [a for a in sys.argv[1:] if "=" not in a][0]
opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
tag = opts.pop("tag", "")
opts.setdefault("lens", "f,k1,k2")
given = R2 / "cases" / name
src = SRC / "cases" / name
if not src.exists():
    src.mkdir(parents=True)
    os.symlink(given / "frames", src / "frames")
    shutil.copy(given / "cams.npz", src / "cams.npz")
    shutil.copy(given / "meta.json", src / "meta.json")
    meta = json.loads((src / "meta.json").read_text())
    np.savez_compressed(src / "masks_true.npz", masks=np.zeros((meta["frames"], meta["height"], meta["width"]), bool))  # never read


def hulls(c, tolerance, grow=0, thick=0, log=print, outlines="true"):
    shutil.copy(given / "hull_noisy.npz", c.dir / "hull_noisy.npz")
    shutil.copy(given / ("hull_noisy_strict.npz" if tolerance == 0 else "hull_noisy.npz"), c.dir / "hull_noisy_strict.npz")
    z = np.load(c.dir / "hull_noisy_strict.npz")
    log(f"  start hull: the adapter's {'strict' if tolerance == 0 else '8%'} hull, {(z['field'] > 0).sum() / 1000:.0f} cm3", flush=True)
    return dict(verts=z["verts"], tris=z["tris"], field=z["field"], axes=[z["x"], z["y"], z["z"]])


stub = dict(volume_overlap=0, cavity_recall=0, false_carve=0, extra=0, closed=True, to_truth_mm=dict(median=0, p95=0, p99=0),
            from_truth_mm=dict(median=0, p95=0, p99=0))
lib.hulls = hulls
lib.score = lambda *a, **k: dict(stub)
lib.row = lambda s: "no truth"
combo.run(name, tag=tag, **opts)
out = lib.ROOT / "combo" / "results" / f"{name}{'_' + tag if tag else ''}"
shutil.copy(f"{out}.npz", R2 / "results" / name / f"combo{'_' + tag if tag else ''}.npz")
s = json.loads(open(f"{out}.json").read())
print({k: s[k] for k in s if k not in stub and k not in ("settings", "start_hull")}, flush=True)
