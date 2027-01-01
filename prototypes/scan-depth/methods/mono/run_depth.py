"""Run the depth network on every frame of the given cases (cached under DATA/mono/<case>/).
usage: run_depth.py CASE... [margin=1.15]"""
import sys
import time
import mono

margin = float(dict(a.split("=") for a in sys.argv[1:] if "=" in a).get("margin", 1.15))
for name in [a for a in sys.argv[1:] if "=" not in a]:
    start = time.time()
    mono.depth_maps(mono.load_case(name), margin)
    print(name, f"{time.time() - start:.0f} s", flush=True)
