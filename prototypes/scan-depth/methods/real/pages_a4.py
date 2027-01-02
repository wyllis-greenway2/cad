"""scan-fresh's page finder (pages_fast.py) told that the sheet is A4.  usage: pages_a4.py WORKDIR EMPTY_VIDEO OBJECT_VIDEO

pages_fast.sheet_shape measures the sheet's long side over its short side with a guessed focal length (700 on a 720
frame) and takes A4 only within 0.05 of 1.414. The bench's lens is 14% shorter than that guess (600), the measure
comes out 1.354 to 1.355, and the page is then believed 284 mm long, not 297. This wrapper changes that one answer
and nothing else, so the rest of the pipeline can be measured apart from that fault.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scan-fresh" / "fit"))
import pages_fast  # noqa: E402

pages_fast.sheet_shape = lambda path: (297 / 210, 700.0)  # (and the lens guess it would make itself)
pages_fast.main(sys.argv[1], sys.argv[2:])
