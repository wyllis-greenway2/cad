"""Many runs one after another.  usage: batch.py true|noisy CASE... [key=value as run.py]"""
import sys

from run import run

opts = dict(a.split("=") for a in sys.argv[2:] if "=" in a)
for name in [a for a in sys.argv[2:] if "=" not in a]:
    try:
        run(name, sys.argv[1], opts.get("hull"), opts.get("tag", ""), bool(opts.get("redo")), stride=int(opts.get("stride", 1)))
    except Exception as e:  # keep going, but say so
        print(f"| {name} | FAILED {type(e).__name__}: {e}", flush=True)
