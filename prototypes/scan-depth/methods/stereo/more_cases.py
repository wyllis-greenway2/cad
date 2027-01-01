"""Build extra bench cases (render + outline baseline) on one thread.  usage: more_cases.py SHAPE__LOOK__CAPTURE ...
Uses the bench's own render.py and baseline.py unchanged; skips what exists. Does not touch baseline_table.md."""
import sys

import common  # noqa: F401  (paths, thread cap)
import fresh

fresh.THREADS = common.THREADS
import baseline  # noqa: E402
import render  # noqa: E402
from case import CASES  # noqa: E402

render.THREADS = common.THREADS
for name in sys.argv[1:]:
    shape, look, capture = name.split("__")
    if not (CASES / name / "meta.json").exists():
        render.make_case(shape, look, capture, 24, render.Model(shape))
    if not (CASES / name / "baseline.json").exists():
        baseline.run(name)
