"""Work through the runs one at a time (the machine is shared).  usage: jobs.py STAGE...

A job: GROUND (page = the bench's own case, else a page-free ground) SHAPE LOOK CAPTURE [options for run_case].
Missing page-free cases are rendered first. Done jobs (report.json there) are skipped. Log: DATA/pagefree/queue.log
"""
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, "/home/user/cad/prototypes/scan-depth/bench")
from case import CASES, DATA

HERE = Path(__file__).parent
SHAPES = "cup block lump pocket_box mug bowl bracket plate_hole relief_block cylinder".split()
A, B = SHAPES[:4], SHAPES[4:]
STAGES = {
    "page_clean": [("page", s, "textured", "clean") for s in A],
    "page_clean_rest": [("page", s, "textured", "clean") for s in B],
    "plain_textured": [("plain", s, "textured", "clean") for s in A],
    "plain_textured_rest": [("plain", s, "textured", "clean") for s in B],
    "speckle_plain": [("speckle", s, "plain", "clean") for s in A],
    "speckle_plain_rest": [("speckle", s, "plain", "clean") for s in B],
    "plain_plain": [("plain", "cup", "plain", "clean")],
    "faint_plain": [("faint", s, "plain", "clean") for s in A[:2]],
    "faint_low": [("faint", "cup", "plain", "clean", "peak=0.002"), ("plain", "cup", "plain", "clean", "peak=0.002")],
    "grain_plain": [("grain", s, "plain", "clean") for s in A[:2]],
    "page_phone": [("page", s, "plain", "phone") for s in A[:3]],
    "page_phone_rest": [("page", s, "plain", "phone") for s in SHAPES[3:]],
    "speckle_phone": [("speckle", s, "plain", "phone") for s in A[:2]],
    "plain_again": [("plain", s, "textured", "clean") for s in A],
    "free_lens": [("page", "cup", "plain", "phone", "lens=free"), ("speckle", "cup", "plain", "phone", "lens=free")],
    "plain_textured_48": [("plain", s, "textured", "clean", "views=48") for s in A[:1]],
}


def sh(cmd, log):
    for attempt in (1, 2):  # once more if the machine killed it for memory
        with open(log, "a") as f:
            f.write(f"\n$ {' '.join(cmd)}\n")
            f.flush()
            p = subprocess.run(cmd, cwd=HERE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
            f.write("".join(l + "\n" for l in p.stdout.splitlines() if not (l[:1] in "IW" and l[1:5].isdigit())))
        if p.returncode == 0:
            return True
    return False


def main(stages):
    log = DATA / "pagefree" / "queue.log"
    for stage in stages:
        for ground, shape, look, capture, *opts in STAGES[stage]:
            views = next((o.split("=")[1] for o in opts if o.startswith("views=")), None)
            opts = [o for o in opts if not o.startswith("views=")]
            name = f"{shape}__{look}__{capture}" + (f"__{views}" if views else "")
            folder = (CASES if ground == "page" else DATA / "pagefree" / f"cases_{ground}") / name
            tag = ground + "".join("_" + o.replace("=", "") for o in opts)
            if (DATA / "pagefree" / "runs" / tag / name / "report.json").exists():
                continue
            if not (folder / "meta.json").exists():
                sh([sys.executable, "render_nopage.py", ground, shape, look, capture] + ([views] if views else []), log)
            sh([sys.executable, "run_case.py", str(folder), tag] + opts, log)


if __name__ == "__main__":
    main(sys.argv[1:] or list(STAGES))
