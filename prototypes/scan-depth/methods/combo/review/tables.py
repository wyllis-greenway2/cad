"""The review's tables from saved scores.  usage: tables.py TAG CASE...   (TAG: rev, revreal ...)

Per case: the outline carve (bench/baseline.py's strict and 8%, page cameras; for __RRR cases track real's found
outlines and cameras), stereo alone and mono alone (round 1 code, page cameras, as those tracks run them), combo's
start hull and combo. Cells: volume overlap / cavity recall / false carve / result-to-truth 95% mm / truth-to-result 95% mm.
Verdict: combo's overlap minus the better outline carve, and minus the better of stereo and mono (where run).
Second table: what the gate did.
"""
import json
import sys
from pathlib import Path

DATA = Path("/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data")
tag, cases = sys.argv[1], sys.argv[2:]
load = lambda f: json.loads(f.read_text()) if f.exists() else None
cell = lambda s: "not run" if s is None else (f"{s['volume_overlap']:.3f} / {s['cavity_recall']:.2f} / {s['false_carve']:.3f} / "
                                              f"{s['to_truth_mm']['p95']:.2f} / {s['from_truth_mm']['p95']:.2f}")
print("| case | outline strict | outline 8% | stereo alone | mono alone | combo's start hull | combo | combo - best outline | combo - best single |")
print("|---|---|---|---|---|---|---|---|---|")
gate = []
for name in cases:
    src = DATA / "cases" / name
    base = load(src / "baseline.json") or {}
    stereo = load(src / "result_stereo_noisy.json")
    mono = load(DATA / "mono" / name / "score_mono_noisy_drop.json") or load(DATA / "mono" / name / "score_mono_noisy.json")
    mine = load(DATA / "combo" / "results" / f"{name}_{tag}.json")
    a = b = ""
    if mine:
        outline = max(base[k]["volume_overlap"] for k in ("hull_noisy_strict", "hull_noisy"))
        a = f"{mine['volume_overlap'] - outline:+.3f}"
        single = [s["volume_overlap"] for s in (stereo, mono) if s]
        b = f"{mine['volume_overlap'] - max(single):+.3f}" + ("" if len(single) == 2 else " (one only)") if single else ""
        gate.append(f"| {name} | {mine['cameras']} | {mine.get('full_size_match_share')} | {mine.get('gated_share')} | "
                    f"{mine.get('judged_share')} | {mine.get('mono_frames')} | {mine.get('dug_cm3')} | {mine.get('cavity_volume_cm3')} | {mine['total_seconds']} |")
    print(f"| {name.replace('__', ' ')} | {cell(base.get('hull_noisy_strict'))} | {cell(base.get('hull_noisy'))} | {cell(stereo)} | "
          f"{cell(mono)} | {cell(mine and mine['start_hull'])} | {cell(mine)} | {a} | {b} |")
print("\n| case | cameras | full-size match share | kept by gate | grid judged by stereo | mono frames | mono dug cm3 | cavity cm3 (truth) | seconds |")
print("|---|---|---|---|---|---|---|---|---|")
print("\n".join(gate))
