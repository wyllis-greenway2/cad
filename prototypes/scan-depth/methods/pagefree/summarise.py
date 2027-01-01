"""Tables from the reports.  usage: summarise.py [TAG...]   (all tags if none)  prints markdown."""
import json
import sys

sys.path.insert(0, "/home/user/cad/prototypes/scan-depth/bench")
from case import CASES, DATA

RUNS = DATA / "pagefree" / "runs"
ORDER = "block cylinder cup mug bowl bracket plate_hole pocket_box relief_block lump".split()


def sc(s):
    if not s:
        return "- | - | - | - | -"
    a, b = s["to_truth_mm"], s["from_truth_mm"]
    return (f"{s['volume_overlap']:.3f} | {s['cavity_recall']:.2f} | {s['false_carve']:.3f} | "
            f"{a['median']:.2f} / {a['p95']:.2f} | {b['median']:.2f} / {b['p95']:.2f}")


def main(tags):
    tags = tags or sorted(p.name for p in RUNS.iterdir())
    print("## Cameras\n")
    print("| run | case | placed | points | reproj px | position mm (median / 95% / max) | turn deg (median / 95%) | object px (median / 95%) | table: points, tilt deg, height mm | scale error % (typed long side) | height carved / true mm |")
    print("|---|---|---|---|---|---|---|---|---|---|---|")
    reps = []
    for tag in tags:
        found = {p.parent.name: json.loads(p.read_text()) for p in (RUNS / tag).glob("*/report.json")}
        for name in sorted(found, key=lambda n: (ORDER.index(n.split("__")[0]), n)):
            r = found[name]
            reps.append((tag, name, r))
            if "sim" not in r:
                print(f"| {tag} | {name} | {r['placed']} of {r['frames']} | {r['points']} | - | FAILED: {r.get('failed')} | | | | | |")
                continue
            m, se, ty = r["sim"], r.get("self", {}), r.get("typed_size", {})
            table = f"{se['points_on_table']}, {se['table_tilt_deg']:.2f}, {se['table_height_mm']:+.2f}" if "table_tilt_deg" in se else "none"
            if "table_refused" in r:
                table = f"none ({r['table_refused']['points_on_it']} points, refused)"
            if "scale_error_percent" not in se and "gravity" in r:
                se = r["gravity"]
            lens = f" (focal {r['focal_found']} for {r['focal_true']})" if "focal_found" in r else ""
            print(f"| {tag} | {name}{lens} | {r['placed']} of {r['frames']} | {r['points']} | {r['reproj_px']:.2f} | "
                  f"{m['pos_mm'][0]:.2f} / {m['pos_mm'][1]:.2f} / {m['pos_mm'][2]:.2f} | {m['turn_deg'][0]:.3f} / {m['turn_deg'][1]:.3f} | "
                  f"{m['object_px'][0]:.2f} / {m['object_px'][1]:.2f} | {table} | {se.get('scale_error_percent', '-')} | "
                  f"{ty.get('height_carved', '-')} / {ty.get('height_true', '-')} |")
    print("\n## Outline carve with those cameras (true outlines), against the bench baseline\n")
    print("Distances are median / 95% in mm. 'sim': gauge (scale, up, place) from the true cameras. 'self': table "
          "from the points, scale from one typed size.\n")
    print("| case | cameras | frames | volume overlap | cavity recall | false carve | to truth | from truth |")
    print("|---|---|---|---|---|---|---|---|")
    seen = set()
    for tag, name, r in reps:
        shape = name.split("__")[0]
        base = CASES / name / "baseline.json"
        if not base.exists():
            base = CASES / f"{shape}__textured__clean" / "baseline.json"  # same rings, same outlines (clean)
        if (shape, base) not in seen and base.exists():
            seen.add((shape, base))
            b = json.loads(base.read_text())
            for k, label in (("hull", "TRUE"), ("hull_noisy", "page finder imitation, 8% may disagree"), ("hull_noisy_strict", "page finder imitation, strict")):
                print(f"| {base.parent.name} | baseline: {label} | 72 | {sc(b[k])} |")
        if "sim" not in r:
            print(f"| {name} | {tag}: FAILED | {r['placed']} | - | - | - | - | - |")
            continue
        for key in ("sim", "self", "gravity"):
            if r.get(key, {}).get("score"):
                e = f" (scale {r[key]['scale_error_percent']:+.2f}%)" if "scale_error_percent" in r[key] else ""
                print(f"| {name} | {tag} {key}{e} | {r['placed']} | {sc(r[key]['score'])} |")
        if not r.get("self", {}).get("score"):
            print(f"| {name} | {tag} self: {r.get('self', {}).get('failed', 'not run')} | {r['placed']} | - | - | - | - | - |")


if __name__ == "__main__":
    main(sys.argv[1:])
