# Each held-back case with the new code and then the old, in pairs, so that a run cut short still compares like with like:
# python held.py <work> <new scan folder> <old scan folder> <old app folder> [--jobs 3]
import json
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
work, new, old, old_app = sys.argv[1:5]
jobs = 3
cases = [c for c in json.load(open(work + "/cases.json")) if c["set"] == "held"]
# a mix of every kind from the start, whenever it is stopped
cases.sort(key=lambda c: (c["id"] * 37) % 150)
env = {**os.environ, "OMP_NUM_THREADS": "2", "OPENBLAS_NUM_THREADS": "2", "NUMBA_NUM_THREADS": "1", "PYTHONDONTWRITEBYTECODE": "1"}
start = time.time()


def one(c):
    line = []
    for tag, fit, app in (("new", new, os.path.join(HERE, "../../app")), ("old", old, old_app)):
        path = f"{work}/results/{tag}/{c['id']}.json"
        if not os.path.exists(path):
            try:
                subprocess.run([sys.executable, os.path.join(HERE, "one.py"), work, str(c["id"]), tag, fit, app], env=env, timeout=1500, capture_output=True)
            except Exception as e:
                print("case", c["id"], tag, "did not answer:", e, flush=True)
        try:
            r = json.load(open(path))
            line.append(f"{tag} {r['raw'].get('grade')} {r['raw'].get('f')}")
        except Exception:
            line.append(f"{tag} nothing")
    print(f"{(time.time() - start) / 60:5.1f} min  case {c['id']:3d}  {'  |  '.join(line)}", flush=True)


with ThreadPoolExecutor(jobs) as pool:
    list(pool.map(one, cases))
print("done")
