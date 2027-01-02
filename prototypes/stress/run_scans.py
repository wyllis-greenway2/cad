#!/usr/bin/env python3
"""Runs scans.ts on every STL of a folder. python3 run_scans.py DIR"""
import glob, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

here = os.path.dirname(os.path.abspath(__file__))


def one(path):
    name = os.path.basename(path)[:-4]
    try:
        p = subprocess.run(["node", "scans.ts", os.path.abspath(path)], cwd=here, capture_output=True, text=True, timeout=240)
        rows = [l[4:] for l in p.stdout.splitlines() if l.startswith("ROW ")]
        row = json.loads(rows[-1]) if rows else {"name": name, "verdict": "crashed", "why": p.stderr[-300:]}
    except subprocess.TimeoutExpired:
        row = {"name": name, "verdict": "over-4-minutes"}
    print(json.dumps(row), flush=True)


with ThreadPoolExecutor(max(1, (os.cpu_count() or 2) - 1)) as pool:
    list(pool.map(one, sorted(glob.glob(os.path.join(sys.argv[1], "*.stl")))))
