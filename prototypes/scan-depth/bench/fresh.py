"""The scan-fresh prototype's modules, imported without copying them (never edit them from here).

fresh.render is scan-fresh's render.py (page picture, phone imitation), fresh.carve its carve.py, fresh.fit its
fit.py. Threads are capped at 2 because other work shares the machine.
"""
import importlib.util
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "2")
import cv2

THREADS = 2
cv2.setNumThreads(THREADS)
FIT = Path(__file__).resolve().parents[2] / "scan-fresh" / "fit"
sys.path.append(str(FIT))  # at the end: this folder's own render.py and score.py win

import carve  # noqa: E402
import fit  # noqa: E402

carve.POOL = ThreadPoolExecutor(THREADS)
_spec = importlib.util.spec_from_file_location("fresh_render", FIT / "render.py")
render = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(render)
