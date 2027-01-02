#!/usr/bin/env python3
"""Runs the whole stress test (every family, SEEDS shapes of each) and prints the scorecard. python3 run.py OUTDIR [SEEDS]"""
import collections, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

here = os.path.dirname(os.path.abspath(__file__))
out = os.path.abspath(sys.argv[1])
seeds = int(sys.argv[2]) if len(sys.argv) > 2 else 6
os.makedirs(out, exist_ok=True)
families = re.findall(r'"([^"]+)"', re.search(r"FAMILIES = \[(.*?)\]", open(os.path.join(here, "shapes.ts")).read(), re.S).group(1))


def one(job):
    family, seed = job
    try:
        p = subprocess.run(["node", "score.ts", family, str(seed)], cwd=here, env={**os.environ, "OUT": out}, capture_output=True, text=True, timeout=300)
        row = json.loads(p.stdout.strip().splitlines()[-1])
    except subprocess.TimeoutExpired:
        row = {"family": family, "seed": seed, "verdict": "over-5-minutes"}
    except Exception:
        row = {"family": family, "seed": seed, "verdict": "crashed", "why": p.stderr[-600:]}
    print(json.dumps(row), flush=True)
    return row


with ThreadPoolExecutor(max(1, (os.cpu_count() or 2) - 1)) as pool:
    rows = list(pool.map(one, [(f, s) for f in families for s in range(1, seeds + 1)]))
json.dump(rows, open(os.path.join(out, "results.json"), "w"), indent=1)
total = collections.Counter(r["verdict"] for r in rows)
print("\nfamily                good rough other   what came out")
for f in families:
    mine = [r for r in rows if r["family"] == f]
    c = collections.Counter(r["verdict"] for r in mine)
    rest = ", ".join(f"{n} {v}" for v, n in c.items() if v not in ("good", "rough"))
    kinds = ", ".join(f"{n}x {k}" for k, n in collections.Counter(r.get("kind", "-") for r in mine).most_common())
    print(f"{f:22}{c['good']:4} {c['rough']:5}  {rest:28} | {kinds}")
print("\ntotal of", len(rows), dict(total))
