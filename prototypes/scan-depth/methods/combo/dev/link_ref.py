"""Development only: reuse track cams' stereo depth maps (same refined cameras, same 8% hull) in combo's world."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import lib
ref = lib.ROOT / "cams" / "worlds" / "ref" / "stereo"
for name in sorted(os.listdir(ref)):
    src = ref / name / "depth_noisy_p_m.npz"
    if not src.exists():
        continue
    lib.make_world(name)
    dst = lib.WORLD / "stereo" / name
    dst.mkdir(parents=True, exist_ok=True)
    if not (dst / src.name).exists():
        os.symlink(src, dst / src.name)
    print(name)
