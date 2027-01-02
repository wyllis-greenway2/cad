"""The track's tables from saved files.  usage: table.py cams [TAG] | table.py scores WORLD [PAGE_WORLD]
cams: camera error before and after, every case that has cams_refined[_TAG].npz (uses truth: scoring only).
scores: outline carve, stereo and mono with page cameras against the same with the cameras of WORLD.
PAGE_WORLD: where the page-camera runs are (default: the bench's own case folders, round 1's files)."""
import json
import sys
from pathlib import Path

import numpy as np

import measure
from case import CASES, DATA, load_case

WORLDS = DATA / "cams" / "worlds"


def cams(tag=""):
    print("| case | frames refined / page kept / from features / dropped | position mm, page | refined | turn degrees, page "
          "| refined | object px, page | refined | seconds: features + matching + adjust |")
    print("|---|---|---|---|---|---|---|---|---|")
    rows = []
    for d in sorted(CASES.iterdir()):
        f = d / f"cams_refined{'_' + tag if tag else ''}.npz"
        if not f.exists():
            continue
        c, z = load_case(d), np.load(f)
        fr, s = z["used"], z["status"]
        a = measure.errors(c, c.R_noisy, c.t_noisy, frames=fr)
        b = measure.errors(c, z["R"], z["t"], z["K"], z["dist"], frames=fr)
        q = lambda v: f"{np.median(v):.2f} / {np.percentile(v, 95):.2f} / {v.max():.2f}"
        sec = z["seconds"]
        print(f"| {d.name} | {(s == 'refined').sum()} / {(s == 'page').sum()} / {(s == 'features').sum()} / {(~z['keep']).sum()} "
              f"| {q(a['pos'])} | {q(b['pos'])} | {q(a['rot'])} | {q(b['rot'])} | {q(a['px'])} | {q(b['px'])} "
              f"| {sec[0]:.0f} + {sec[1]:.0f} + {sec[2] + sec[3]:.0f} |")
        rows.append([np.median(a["pos"]), np.median(b["pos"]), np.median(a["px"]), np.median(b["px"]), sec.sum()])
    r = np.array(rows)
    print(f"\n{len(r)} cases. Median position error: page {r[:, 0].min():.2f} to {r[:, 0].max():.2f} mm, refined "
          f"{r[:, 1].min():.2f} to {r[:, 1].max():.2f} mm. Object px: page {r[:, 2].min():.2f} to {r[:, 2].max():.2f}, "
          f"refined {r[:, 3].min():.2f} to {r[:, 3].max():.2f}. Time {r[:, 4].min():.0f} to {r[:, 4].max():.0f} s.")


def cell(s):
    if s is None:
        return "not run"
    return f"{s['volume_overlap']:.3f} / {s['cavity_recall']:.2f} / {s['false_carve']:.3f} / {s['to_truth_mm']['p95']:.2f}"


def read(path, key=None):
    if not Path(path).exists():
        return None
    s = json.loads(Path(path).read_text())
    return s[key] if key else s


def scores(world, page_world=None):
    page = CASES.parent if page_world is None else WORLDS / page_world
    ref = WORLDS / world
    print(f"Cells: volume overlap / cavity recall / false carve / result-to-truth 95% mm. Outlines are the TRUE ones.")
    print("| case | method | page cameras | refined cameras | change in overlap | true cameras (ceiling) |")
    print("|---|---|---|---|---|---|")
    for d in sorted((ref / "cases").iterdir()):
        n = d.name
        true = CASES.parent if page_world is None else None
        rows = [("outline, strict", read(page / "cases" / n / "baseline.json", "hull_noisy_strict"), read(d / "baseline.json", "hull_noisy_strict"),
                 read(d / "baseline.json", "hull")),
                ("outline, 8%", read(page / "cases" / n / "baseline.json", "hull_noisy"), read(d / "baseline.json", "hull_noisy"), None),
                ("stereo (from 8%)", read(page / "cases" / n / "result_stereo_noisy.json"), read(d / "result_stereo_noisy.json"),
                 read(CASES / n / "result_stereo_true.json") if true else None),
                ("mono (from strict)", read(page / "mono" / n / "score_mono_noisy.json"), read(ref / "mono" / n / "score_mono_noisy.json"),
                 read(CASES.parent / "mono" / n / "score_mono.json") if true else None)]
        for label, a, b, t in rows:
            if a is None and b is None:
                continue
            gain = f"{b['volume_overlap'] - a['volume_overlap']:+.3f}" if a and b else ""
            print(f"| {n} | {label} | {cell(a)} | {cell(b)} | {gain} | {cell(t) if t else ''} |")


if __name__ == "__main__":
    {"cams": cams, "scores": scores}[sys.argv[1]](*sys.argv[2:])
