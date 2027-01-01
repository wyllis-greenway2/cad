"""The windowed depth route (depth_tiles: the one that reads the real mug's emboss) against truth, from the flat
pictures run_block.py and run_cup.py saved.  usage: tiles_check.py BLOCK_RUN [CUP_RUN ...]

On the block: correlation with the true relief on the two relief faces, the slider that fits truth best (one for
the model), the height error left, and what the same slider invents on the three plain faces. Saved maps of the
other routes go through the same sums, so the lines compare like with like. On each cup named after it: what the
block's slider makes of the smooth wall, in mm. Writes tiles.json and adds top/side maps to the block's folder."""
import json
import sys
from types import SimpleNamespace

import numpy as np

import wrap

BROAD, PITCH = 6.0, 0.2
RELIEF, PLAIN = ("top", "side-b"), ("side+b", "side-a", "side+a")


def tiles(pic, wrapped):
    ch = SimpleNamespace(pitch=PITCH, wrap=wrapped)
    return sum(wrap.relief_depth_tiles(np.float32(pic), ch, t, BROAD, 6.0) for t in (32, 40, 50)) / 3


block = wrap.WORK / "block" / sys.argv[1]
z = np.load(block / "charts.npz")
maps = {"depth_tiles": {}}
for f in RELIEF + PLAIN:
    m = z[f + "/mask"]
    maps["depth_tiles"][f] = wrap.highpass(tiles(z[f + "/pic"], False), BROAD / PITCH, False, m)
for route in ("depth", "impression", "shade_all", "shade"):
    maps[route] = {f: z[f"{f}/{route}"] for f in RELIEF + PLAIN}
np.savez_compressed(block / "tiles.npz", **{f: np.float32(h) for f, h in maps["depth_tiles"].items()})
out = {}
print(f"| {sys.argv[1]}: route | top: correlation | side-b: correlation | slider | height error on relief faces, rms mm (none: "
      f"{np.sqrt(np.mean(np.concatenate([np.nan_to_num(z[f + '/truth'])[z[f + '/mask']] for f in RELIEF]) ** 2)):.3f}) | invented on the three plain faces, rms mm |\n|---|---|---|---|---|---|")
for route, mp in maps.items():
    tr = {f: np.nan_to_num(z[f + "/truth"]) for f in RELIEF}
    mk = {f: z[f + "/mask"] for f in RELIEF + PLAIN}
    slider = max(sum((mp[f] * tr[f])[mk[f]].sum() for f in RELIEF) / sum((mp[f] ** 2)[mk[f]].sum() for f in RELIEF), 0)
    err = np.sqrt(np.mean(np.concatenate([(slider * mp[f] - tr[f])[mk[f]] for f in RELIEF]) ** 2))
    inv = np.sqrt(np.mean(np.concatenate([(slider * mp[f])[mk[f]] for f in PLAIN]) ** 2))
    c = [wrap.compare(mp[f], tr[f], mk[f], metric=False)["corr"] for f in RELIEF]
    out[route] = dict(corr_top=c[0], corr_side=c[1], slider=float(slider), error_mm=float(err), invented_mm=float(inv))
    print(f"| {route} | {c[0]:+.2f} | {c[1]:+.2f} | {slider:.3g} | {err:.3f} | {inv:.3f} |")
(block / "tiles.json").write_text(json.dumps(out, indent=1))

if len(sys.argv) > 2:
    print("\n| cup run | route | slider (from the block above) | invented on the smooth wall, rms mm | 99% |\n|---|---|---|---|---|")
for name in sys.argv[2:]:
    c = np.load(wrap.WORK / "cup" / name / "charts.npz")
    m = c["mask"]
    for route in ("depth_tiles", "depth", "shade_all"):
        h = out[route]["slider"] * c[route][m]
        print(f"| {name} | {route} | {out[route]['slider']:.3g} | {np.std(h):.3f} | {np.quantile(np.abs(h), 0.99):.3f} |")
