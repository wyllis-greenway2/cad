"""The reviewer's own re-run: network again on the used frames, fit, fuse, score. Nothing is read from DATA/mono
except to compare the cached network output with the fresh one.
usage: review.py noisy=0|1 [swap=0] [net=1] CASE...
swap=K: frame i gets the depth picture of frame i+K (a wrong picture). If the score stays, the gain is not depth.
net=0: take the cached network output (only for the swap control, after net=1 showed the cache is right).
Output: DATA/mono_review/<case>/..., one line per setting."""
import json
import sys
import time
import numpy as np
import mono
import baseline
import fuse as F
from score import score

REV = mono.DATA / "mono_review"
o = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
noisy, swap, fresh_net = bool(int(o["noisy"])), int(o.get("swap", 0)), bool(int(o.get("net", 1)))
step = 2
SETS = {"mono": (6, 0, 4, 0.5), "careful": (6, 1, 4, 0.65)}
for name in [a for a in sys.argv[1:] if "=" not in a]:
    start = time.time()
    c = mono.load_case(name)
    out = REV / name
    out.mkdir(parents=True, exist_ok=True)
    old = np.load(mono.DATA / "mono" / name / "inv_m1.15.npz")
    f = out / "inv.npz"
    if not fresh_net:
        inv, boxes, diff = old["inv"].copy(), old["boxes"], -1.0
    elif f.exists():
        z = np.load(f); inv, boxes, diff = z["inv"], z["boxes"], float(z["diff"])
    else:
        verts = mono.load_hull(c, True)["verts"]
        inv, boxes, diff = np.zeros((c.n, mono.N, mono.N), np.float32), np.zeros((c.n, 3)), 0.0
        for i in range(0, c.n, step):
            boxes[i] = mono.crop_box(c, i, verts, True)
            inv[i] = mono.infer(mono.crop_image(c.frame(i), boxes[i]))
            diff = max(diff, float(np.abs(inv[i] - old["inv"][i]).max() / np.abs(inv[i]).max()))
        np.savez(f, inv=inv, boxes=boxes, diff=diff)
    if swap:
        ring = c.n // 3  # stay in the same ring, turn by `swap` frames
        src = [(i // ring) * ring + (i % ring + swap) % ring for i in range(c.n)]
        inv = inv[src]
    mono.depth_maps = lambda case, margin=1.15, log=None: (inv, boxes)
    mono.OUT = REV  # the fit's cache goes to the review folder
    tagz = f"_swap{swap}" if swap else ""
    if swap:  # no cache for the control
        import tempfile, pathlib
        mono.OUT = pathlib.Path(tempfile.mkdtemp(dir=REV)); (mono.OUT / name).mkdir()
    depths, h = F.aligned_depths(c, noisy, step, steady="drop")
    S, idx = F.collect(c, noisy, depths, h)
    axes = [h["x"], h["y"], h["z"]]
    run = mono.hull_file(noisy)[:-4]
    rows = {"base": json.loads((c.dir / "baseline.json").read_text())[run]}
    bv = score(c, h["verts"], h["tris"])  # the baseline scored again here, not read
    rows["base_rescored"] = bv
    for kind, (tr, mg, k, fr) in SETS.items():
        field, info = F.decide(S, idx, h, tr, mg, k, fr)
        v, t = baseline.mesh_of(field, axes)
        rows[kind] = score(c, v, t)
        np.savez_compressed(out / f"result_{kind}{'_noisy' if noisy else ''}{tagz}.npz", verts=v.astype(np.float32),
                            tris=t.astype(np.int32), field=field, x=axes[0], y=axes[1], z=axes[2])
    (out / f"scores{'_noisy' if noisy else ''}{tagz}.json").write_text(json.dumps(rows, indent=1))
    for k, s in rows.items():
        print(f"{name} noisy={int(noisy)} swap={swap} views={len(depths)} netdiff={diff:.1e} {k}: ov {s['volume_overlap']:.3f} "
              f"cav {s['cavity_recall']:.2f} fc {s['false_carve']:.3f} to {s['to_truth_mm']['median']:.2f}/{s['to_truth_mm']['p95']:.2f} "
              f"from {s['from_truth_mm']['median']:.2f}/{s['from_truth_mm']['p95']:.2f} closed {s.get('closed')} {time.time()-start:.0f}s", flush=True)
