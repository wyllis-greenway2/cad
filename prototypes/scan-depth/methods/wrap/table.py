"""Tables from the runs' metrics.json.  usage: table.py block|cup [RUN...]"""
import json
import sys

import wrap

kind = sys.argv[1]
runs = sys.argv[2:] or sorted(p.name for p in (wrap.WORK / kind).iterdir() if (p / "metrics.json").exists())
M = {r: json.loads((wrap.WORK / kind / r / "metrics.json").read_text()) for r in runs}
d3 = lambda s: f"{s['median']:.2f} / {s['p95']:.2f} / {s['p99']:.2f}"
if kind == "block":
    routes = ("depth", "depth_median", "impression", "shade_all", "shade", "ps", "ps_true_lamp", "depth_sized_by_ps")
    print("| run | face | route | correlation with truth | recovered / true size | groove off, mm | left after best scale, mm (truth rms) |\n|---|---|---|---|---|---|---|")
    for r, m in M.items():
        for face in ("top", "top_skin", "side-b", "side-b_skin"):
            for route in routes:
                x = m["faces"].get(face, {}).get(route)
                if x:
                    print(f"| {r} | {face} | {route} | {x['corr']:+.2f} | {'' if x['amp'] is None else format(x['amp'], '.2f')} | "
                          f"{' , '.join(format(g, '+.1f') for g in x['groove_shift_mm'])} (match {' , '.join(format(g, '.2f') for g in x['groove_corr'])}) | {x['left_mm']:.2f} ({x['true_rms']:.2f}) |")
    print("\n| run | what | volume overlap | to truth mm (median / 95% / 99%) | from truth mm | slider | height error on relief faces, rms mm | on the three plain faces |\n|---|---|---|---|---|---|---|---|")
    for r, m in M.items():
        for what, s in m["score"].items():
            loc = m["height_error_rms_mm"].get(what.replace("pressed ", "") if what.startswith("pressed") else "none", {})
            print(f"| {r} | {what} | {s['volume_overlap']:.3f} | {d3(s['to_truth_mm'])} | {d3(s['from_truth_mm'])} | {format(s['slider'], '.3g') if 'slider' in s else ''} | {loc.get('relief_faces', '')} | {loc.get('plain_faces', '')} |")
    print("\n| run | notes |\n|---|---|")
    for r, m in M.items():
        print(f"| {r} | {json.dumps(m['notes'])} |")
else:
    f = lambda v, n=3: "" if v is None else format(v, f".{n}f")
    print("| run | wall: inside the carve's skin, mm (radius before / after / true) | lamp: compass off truth, degrees | frames kept for ps |\n|---|---|---|---|")
    for r, m in M.items():
        lamp = m.get("lamp", {})
        print(f"| {r} | {m.get('sweep_mm_inside_skin', '')} ({' / '.join(str(x) for x in m.get('radius_before_after_true', []))}) | {f(lamp.get('compass_degrees_off_truth_median'), 1)} | {m.get('frames_kept_for_ps', '')} |")
    print("\n| run | route | slider | invented relief on the smooth wall, rms mm (99%) | belt: correlation | belt: recovered / true size | rms in belt / off belt (own units) | off belt at the slider, mm |\n|---|---|---|---|---|---|---|---|")
    for r, m in M.items():
        for route, x in m["routes"].items():
            belt = "belt_corr" in x
            print(f"| {r} | {route} | {'' if x['slider'] is None else format(x['slider'], '.3g')} | "
                  + (f"{f(x.get('invented_rms_mm'))} ({f(x.get('invented_p99_mm'))})" if not belt and x.get("invented_rms_mm") is not None else "") + " | "
                  + (f"{x['belt_corr']:+.2f} | {f(x['belt_amp'], 2)} | {x['rms_in_belt']:.3g} / {x['rms_off_belt']:.3g} | {f(x.get('off_belt_rms_mm'))}" if belt else " | | |") + " |")
    print("\n| run | what | volume overlap | to truth mm (median / 95% / 99%) | from truth mm |\n|---|---|---|---|---|")
    for r, m in M.items():
        for what, s in m["score"].items():
            print(f"| {r} | {what} | {s['volume_overlap']:.3f} | {d3(s['to_truth_mm'])} | {d3(s['from_truth_mm'])} |")
