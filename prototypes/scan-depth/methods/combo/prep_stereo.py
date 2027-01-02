"""World, hulls and stereo depth maps of a case, so that combo.py finds them saved.  usage: prep_stereo.py CASE..."""
import sys
import time
import combo
import lib

for name in sys.argv[1:]:
    start = time.time()
    folder, word = lib.make_world(name)
    c = lib.case_mod.load_case(folder)
    lib.hulls(c, combo.DEFAULTS["tolerance"] if word == "refined" else combo.DEFAULTS["tolerance_page"], combo.DEFAULTS["grow"], combo.DEFAULTS["thick"])
    scom, srun = lib.track("stereo", "common", "run")
    srun.depth_maps(scom.Scan(name, "noisy"), "noisy")
    print(name, word, f"{time.time() - start:.0f} s", flush=True)
