# Runs many cases, some at a time: python batch.py <work> <tag> <work|held|all|ids…> [--jobs 2] [--fit DIR] [--app DIR]
import argparse
import json
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
p = argparse.ArgumentParser()
p.add_argument("work"); p.add_argument("tag"); p.add_argument("which", nargs="+")
p.add_argument("--jobs", type=int, default=2); p.add_argument("--fit"); p.add_argument("--app"); p.add_argument("--again", action="store_true")
a = p.parse_args()
cases = json.load(open(a.work + "/cases.json"))
if a.which[0] in ("work", "held", "all"):
    ids = [c["id"] for c in cases if a.which[0] in ("all", c["set"])]
else:
    ids = [int(x) for x in a.which]
if not a.again:
    ids = [i for i in ids if not os.path.exists(f"{a.work}/results/{a.tag}/{i}.json")]
env = {**os.environ, "OMP_NUM_THREADS": "2", "OPENBLAS_NUM_THREADS": "2", "NUMBA_NUM_THREADS": "1", "PYTHONDONTWRITEBYTECODE": "1"}
start = time.time()


def one(i):
    extra = []
    if a.fit or a.app:
        extra = [a.fit or os.path.join(HERE, "../scan-fresh/fit"), a.app or os.path.join(HERE, "../../app")]
    try:
        subprocess.run([sys.executable, os.path.join(HERE, "one.py"), a.work, str(i), a.tag, *extra], env=env, timeout=1500, capture_output=True)
        r = json.load(open(f"{a.work}/results/{a.tag}/{i}.json"))
        print(f"{(time.time() - start) / 60:5.1f} min  case {i:3d} {r.get('name', '?')[:38]:38s} raw {r['raw'].get('grade')} f={r['raw'].get('f')}  clean {r.get('clean', {}).get('grade')} f={r.get('clean', {}).get('f')} {r.get('why', '')[:90]}", flush=True)
    except Exception as e:
        print("case", i, "did not answer:", e, flush=True)


with ThreadPoolExecutor(a.jobs) as pool:
    list(pool.map(one, ids))
print("done", len(ids), f"cases in {(time.time() - start) / 60:.0f} min")
