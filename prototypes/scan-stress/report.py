# The run's numbers: python report.py <work> new old   (held-back parts scored by both, in pairs)
import json
import sys
from collections import Counter
from pathlib import Path

W, tags = sys.argv[1], sys.argv[2:]
cases = {c["id"]: c for c in json.load(open(W + "/cases.json"))}


def read(tag):
    return {int(p.stem): json.load(open(p)) for p in Path(f"{W}/results/{tag}").glob("*.json")}


def grade(r, key="raw"):
    g = r.get(key, {}).get("grade", "failed")
    return "failed" if g in ("no model", "failed", "harness error") else g


results = {t: read(t) for t in tags}
both = sorted(set.intersection(*(set(r) for r in results.values())))
both = [i for i in both if cases[i]["set"] == "held"]
print(len(both), "held-back parts scored by", " and ".join(tags))
groups = ["real object", "made shape", "hard object", "hard filming"]
for group in groups + [None]:
    ids = [i for i in both if group is None or cases[i]["group"] == group]
    if not ids:
        continue
    print(f"\n{group or 'ALL'} ({len(ids)})")
    for t in tags:
        rs = [results[t][i] for i in ids]
        c = Counter(grade(r) for r in rs)
        fs = [r["raw"].get("f", 0) or 0 for r in rs]
        print(f"  {t:5s} good {c['good']:3d}  fair {c['fair']:3d}  bad {c['bad']:3d}  no model {c['failed']:3d}   mean score {sum(fs) / len(fs):.3f}"
              f"   median {sorted(fs)[len(fs) // 2]:.3f}")
if len(tags) == 2:
    a, b = tags
    score = lambda t, i: results[t][i]["raw"].get("f", 0) or 0
    better = [i for i in both if score(a, i) > score(b, i) + 0.03]
    worse = [i for i in both if score(a, i) < score(b, i) - 0.03]
    print(f"\n{a} better on {len(better)}, worse on {len(worse)}, within 0.03 on {len(both) - len(better) - len(worse)}")
    for i in worse:
        print(f"  worse: {i} {results[a][i].get('name')} [{cases[i]['how'].get('factor')}] {score(b, i)} -> {score(a, i)}")
    scan = {t: sorted(results[t][i].get("scan_s", 0) for i in both if grade(results[t][i]) != "failed" and grade(results[b][i]) != "failed") for t in tags}
    for t, s in scan.items():
        if s:
            print(f"{t} scan time, median where both made a model: {s[len(s) // 2]} s")
    d = [(results[a][i]["raw"]["f"], results[a][i]["clean"]["f"]) for i in both if "f" in results[a][i].get("raw", {}) and "f" in results[a][i].get("clean", {})]
    if d:
        print(f"cleanup on {a}: mean score {sum(x for x, _ in d) / len(d):.3f} before, {sum(y for _, y in d) / len(d):.3f} after")
print("\nevery part scored:")
for i in both:
    print(f"  {i:3d} {cases[i]['group'][:11]:11s} {str(results[tags[0]][i].get('name'))[:44]:44s} {str(cases[i]['how'].get('factor') or ''):16s}", "  ".join(f"{t} {grade(results[t][i]):6s} {results[t][i]['raw'].get('f')}" for t in tags))
