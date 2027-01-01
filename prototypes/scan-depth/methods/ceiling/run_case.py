"""Cameras and dense depth from a folder of frames alone (no page), by a feed-forward multi-view model, on CPU.
usage: run_case.py CASE_DIR [--model da3-base|da3-large|vggt] [--res 504] [--max 24] [--threads 2] [--out FILE.npz]

CASE_DIR/frames/000.jpg ... (any names, sorted; if CASE_DIR has no frames/ the pictures in CASE_DIR itself are used).
Writes CASE_DIR/ceiling_<model>.npz:
  K (N,3,3)      lens of each frame, in pixels of the depth map
  R (N,3,3), t (N,3)   x_cam = R @ x_world + t  (world = the model's own frame; scale is arbitrary)
  depth (N,h,w)  z depth along the camera axis, same unit as t
  conf (N,h,w)   the model's own confidence (higher = surer; not comparable between models)
  points (M,3), point_frame (M,), point_rgb (M,3)   the depth maps lifted into the world, confident pixels only
  names, size_in (w,h of the input pictures), model, seconds, peak_rss_mb

Research only: VGGT-1B and DA3-Large weights are CC BY-NC 4.0 (see NOTES.md). DA3-Base is Apache-2.0.
Code and weights are looked for under $CEILING_HOME (default: the session scratchpad), never in the repository.
"""
import argparse
import glob
import os
import resource
import sys
import time

import numpy as np

HOME = os.environ.get("CEILING_HOME", "/tmp/claude-0/s/895284824290/scratchpad/ceiling")

ap = argparse.ArgumentParser()
ap.add_argument("case")
ap.add_argument("--model", default="da3-base")
ap.add_argument("--res", type=int, default=0, help="long side in pixels (multiple of 14); 0 = the model's usual")
ap.add_argument("--max", type=int, default=24, help="use at most this many frames, evenly spread")
ap.add_argument("--threads", type=int, default=2)
ap.add_argument("--keep", type=float, default=0.8, help="share of pixels (by confidence) lifted into the point cloud")
ap.add_argument("--out", default="")
a = ap.parse_args()

os.environ.setdefault("OMP_NUM_THREADS", str(a.threads))
import torch  # noqa: E402
from PIL import Image  # noqa: E402

torch.set_num_threads(a.threads)
torch.set_grad_enabled(False)
if not hasattr(torch.jit, "script"):  # gone from recent torch; the model code only decorates helpers with it
    torch.jit.script = lambda f=None, *a, **k: f

folder = a.case + "/frames" if os.path.isdir(a.case + "/frames") else a.case
names = sorted(f for f in glob.glob(folder + "/*") if f.lower().endswith((".jpg", ".jpeg", ".png")))
if len(names) > a.max:
    names = [names[i] for i in np.linspace(0, len(names) - 1, a.max).round().astype(int)]
assert names, "no frames in " + folder
res = a.res or (518 if a.model == "vggt" else 504)

pics = [Image.open(n).convert("RGB") for n in names]
W0, H0 = pics[0].size
s = res / max(W0, H0)
w, h = max(14, round(W0 * s / 14) * 14), max(14, round(H0 * s / 14) * 14)
small = np.stack([np.asarray(p.resize((w, h), Image.BICUBIC)) for p in pics])  # N,h,w,3 uint8
x = torch.from_numpy(small).permute(0, 3, 1, 2).float() / 255
print(f"{len(names)} frames {W0}x{H0} -> {w}x{h}, model {a.model}, {a.threads} threads", flush=True)

t0 = time.time()
if a.model.startswith("da3"):
    sys.path.insert(0, HOME + "/src/da3/src")
    from depth_anything_3.cfg import create_object, load_config
    from depth_anything_3.registry import MODEL_REGISTRY
    from safetensors.torch import load_file

    net = create_object(load_config(MODEL_REGISTRY[a.model])).eval()
    sd = {k[len("model."):] if k.startswith("model.") else k: v for k, v in load_file(f"{HOME}/w/{a.model}.safetensors").items()}
    missing, extra = net.load_state_dict(sd, strict=False)
    missing = [m for m in missing if "output_conv2_aux" not in m]  # layers the released weights leave out, as upstream
    assert not missing, missing[:5]
    t_load = time.time() - t0
    mean = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
    std = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)
    out = net(((x - mean) / std)[None])
    depth = out["depth"][0].reshape(len(names), h, w).float().numpy()
    conf = out["depth_conf"][0].reshape(len(names), h, w).float().numpy()
    ext = out["extrinsics"][0].float().numpy()  # world to camera
    K = out["intrinsics"][0].float().numpy()
elif a.model == "vggt":
    sys.path.insert(0, HOME + "/src/vggt")
    from safetensors.torch import load_file
    from vggt.models.vggt import VGGT
    from vggt.utils.pose_enc import pose_encoding_to_extri_intri

    net = VGGT().eval()
    net.load_state_dict(load_file(f"{HOME}/w/vggt-1b.safetensors"))
    t_load = time.time() - t0
    out = net(x[None])
    e, k = pose_encoding_to_extri_intri(out["pose_enc"], (h, w))
    ext, K = e[0].float().numpy(), k[0].float().numpy()
    depth = out["depth"][0].reshape(len(names), h, w).float().numpy()
    conf = out["depth_conf"][0].reshape(len(names), h, w).float().numpy()
else:
    sys.exit("unknown model " + a.model)
seconds = time.time() - t0 - t_load
R, t = ext[:, :3, :3].astype(np.float64), ext[:, :3, 3].astype(np.float64)

# lift the confident pixels into the world
v, u = np.mgrid[:h, :w]
pts, frm, rgb = [], [], []
for i in range(len(names)):
    ok = (conf[i] >= np.quantile(conf[i], 1 - a.keep)) & (depth[i] > 0)
    z = depth[i][ok]
    cam = np.c_[(u[ok] + 0.5 - K[i, 0, 2]) / K[i, 0, 0] * z, (v[ok] + 0.5 - K[i, 1, 2]) / K[i, 1, 1] * z, z]
    pts.append((cam - t[i]) @ R[i])
    frm.append(np.full(len(z), i))
    rgb.append(small[i][ok])
rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
out_file = a.out or f"{a.case}/ceiling_{a.model}.npz"
np.savez_compressed(
    out_file, K=K, R=R, t=t, depth=depth.astype(np.float32), conf=conf.astype(np.float32),
    points=np.concatenate(pts).astype(np.float32), point_frame=np.concatenate(frm).astype(np.int16),
    point_rgb=np.concatenate(rgb), names=[os.path.basename(n) for n in names], size_in=[W0, H0],
    model=a.model, seconds=seconds, peak_rss_mb=rss)
print(f"load {t_load:.0f} s, forward {seconds:.0f} s ({seconds / len(names):.1f} s a frame), peak memory {rss:.0f} MB")
print("focal px (at depth-map size), first frame:", np.round(K[0, 0, 0], 1), np.round(K[0, 1, 1], 1), "->", out_file)
