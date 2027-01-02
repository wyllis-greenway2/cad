"""The track's tables, from the files adapt.py, measure.py and results.py wrote.  usage: table.py [CASE...]

Default: every DATA/cases/*__phone__v144 that has real_measure.json. Prints markdown.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "bench"))
from case import CASES, DATA  # noqa: E402

names = sys.argv[1:] or sorted(p.parent.name for p in CASES.glob("*__phone__v144/real_measure.json"))
short = lambda n: n.replace("__phone__v144", "").replace("__", " ")
load = lambda p: json.loads(Path(p).read_text())
mp = lambda d, k="median": f"{d[k]:.2f}"

print("### A. Cameras and lens found by the real pipeline (sheet known to be A4), against truth\n")
print("Located: frames the page finder recognised by SIFT, of the 24 it tries (every 18th of 432). Followed: positions "
      "track.py ended with, of 144 (every 3rd frame). Object px: truth mesh corners through the found camera and "
      "found lens against the true ones, median / 95%. 'After placing': the same once one rigid move of the whole "
      "scene is taken out. Imitation: the bench's noisy cameras on the same 72 frames.\n")
print("| case | located | followed | focal off | bend k1, k2 (true 0.06, -0.12) | position mm med / 95% | turn deg med / 95% "
      "| object px med / 95% | scene offset mm | after placing px med / 95% | imitation: mm med | px med / 95% | after placing |")
print("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
for n in names:
    m = load(CASES / n / "real_measure.json")
    log = (DATA / "real" / "work" / f"{n}.log").read_text()
    located = re.findall(r"per video \[(\d+), (\d+)\]", log)
    followed = re.findall(r"(\d+) positions \(was (\d+)\)", log)
    c, i, pl, pn = m["cameras_real"], m["cameras_noisy"], m["placement"], m["placement_noisy"]
    off = sum(x * x for x in pl["object_moved_mm"]) ** 0.5
    print(f"| {short(n)} | {located[0][1] if located else '?'} | {followed[0][0] if followed else '?'} | {m['lens']['focal_off_percent']:+.1f}% "
          f"| {m['lens']['dist'][0]:.3f}, {m['lens']['dist'][1]:.3f} | {mp(c['position_mm'])} / {mp(c['position_mm'], 'p95')} "
          f"| {mp(c['turn_deg'])} / {mp(c['turn_deg'], 'p95')} | {mp(c['object_px'])} / {mp(c['object_px'], 'p95')} "
          f"| {off:.2f} | {mp(pl['object_px_after'])} / {mp(pl['object_px_after'], 'p95')} "
          f"| {mp(i['position_mm'])} | {mp(i['object_px'])} / {mp(i['object_px'], 'p95')} "
          f"| {mp(pn['object_px_after'])} / {mp(pn['object_px_after'], 'p95')} |")

print("\n### B. Outlines found by the real pipeline against masks_true (72 frames a case, 720 x 1280)\n")
print("Too big / too small: found-only and true-only pixels as a share of the true outline's area, mean over frames. "
      "Edge: mean distance of the found edge from the true edge in px, minus = inside. 'Far out' is found-only area "
      "more than 2.5 px outside the true edge, and how much of that lies on the page in the object's own shadow. "
      "'Deep in' is true area missed more than 2.5 px inside the edge.\n")
print("| case | overlap (IoU) median / worst | frames under 0.90 | too big | too small | edge px mean | edge px by ring: low / middle / high "
      "| far out | of it in shadow | deep in |")
print("|---|---|---|---|---|---|---|---|---|---|")
pc = lambda x: f"{100 * x:.1f}%"
for n in names:
    o = load(CASES / n / "real_measure.json")["outlines"]
    ring = " / ".join(f"{o['ring_' + r]['edge_px_mean']:+.1f}" for r in ("low", "middle", "high"))
    print(f"| {short(n)} | {o['iou_median']:.3f} / {o['iou_min']:.3f} | {o['iou_under_090']} | {pc(o['too_big_mean'])} | {pc(o['too_small_mean'])} "
          f"| {o['edge_px_mean']:+.2f} | {ring} | {pc(o['far_extra_mean'])} | {pc(o['far_extra_in_shadow_mean'])} | {pc(o['deep_missing_mean'])} |")
for n in names:
    o = load(CASES / n / "real_measure.json")["outlines"]
    if "handle" in o:
        h = o["handle"]
        print(f"\n{short(n)}, handle: in the {h['frames_with_handle']} frames that show over 150 px of it, {pc(h['handle_missed_mean'])} of the handle's "
              f"pixels are missed (body: {pc(h['body_missed_mean'])}); more than half of it is missed in {h['frames_over_half_missed']} frames.")
print("\nThe first outlines (depth network on 60 frames, before GrabCut), same measures:\n")
print("| case | frames measured | overlap median / worst | too big | too small | edge px mean |")
print("|---|---|---|---|---|---|")
for n in names:
    o = load(CASES / n / "real_measure.json")["outlines_first"]
    print(f"| {short(n)} | {o['frames']} | {o['iou_median']:.3f} / {o['iou_min']:.3f} | {pc(o['too_big_mean'])} | {pc(o['too_small_mean'])} | {o['edge_px_mean']:+.2f} |")

row = lambda s: (f"{s['volume_overlap']:.3f} | {s['cavity_recall']:.2f} | {s['false_carve']:.3f} | {s['extra']:.3f} | "
                 f"{s['to_truth_mm']['median']:.2f} / {s['to_truth_mm']['p95']:.2f}")
print("\n### C. Outline models: all true, all found, and the pipeline's own\n")
print("Columns: overlap | cavity recall | false carve | extra | to truth median / 95% mm. 'Placed' = after the one rigid move.\n")
print("| case | model | overlap | cavity recall | false carve | extra | to truth med / 95% | placed: overlap | cavity recall | false carve | extra | to truth |")
print("|---|---|---|---|---|---|---|---|---|---|---|---|")
for n in names:
    b = load(CASES / n / "baseline.json")
    print(f"| {short(n)} | true outlines, true cameras, strict (bench hull) | {row(b['hull'])} | | | | | |")
    print(f"| {short(n)} | true outlines, imitated cameras, 8% (bench hull_noisy) | {row(b['hull_noisy'])} | | | | | |")
    f = CASES / f"{n}__RRR" / "results.json"
    if f.exists():
        r = load(f)
        for label, text in (("outline 8%", "found outlines, cameras, lens, 8% (hull_real)"),
                            ("outline strict", "the same, strict (hull_real_strict)"),
                            ("pipeline's own model", "the pipeline's own model (144 views, trimmed, smoothed)")):
            if label in r:
                print(f"| {short(n)} | {text} | {row(r[label]['raw'])} | {row(r[label]['placed'])} |")

print("\n### D. Round 1's methods started from what the pipeline found, and the swaps\n")
print("Code = cameras, lens, outlines: R found, T true, N the bench's imitated cameras. RT and TR: see variants.py.\n")
print("| case | code | result | overlap | cavity recall | false carve | extra | to truth med / 95% | placed: overlap | cavity recall | false carve | extra | to truth | match share |")
print("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
order = ["TTT", "NTT", "RRT", "TTR", "RTR", "TRR", "RRR"]
for n in names:
    for code in order:
        f = CASES / f"{n}__{code}" / "results.json"
        if not f.exists():
            continue
        r = load(f)
        for label in ("outline 8%", "outline strict", "stereo", "mono", "mono careful"):
            if label in r:
                share = r.get("match_share", "") if label == "stereo" else ""
                print(f"| {short(n)} | {code} | {label} | {row(r[label]['raw'])} | {row(r[label]['placed'])} | {share} |")
