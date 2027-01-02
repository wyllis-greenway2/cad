"""Scan to Impression's surface detail (`dec_scan3d`): a surface-direction model (Marigold Normals) reads the panel's picture in overlapping pieces,
and its slopes are added up into heights that keep the depth model's broad shape. Run by `app/scandetailserver.ts`, which keeps it running.

usage: detail.py           answers requests on its input until it closes
       detail.py --fetch   fetches the model (about 2.5 GB), once. Nothing else here uses the network.

in:  a line of JSON {"w", "h", "rise"}, then w*h*3 bytes (red, green, blue), then w*h float32 (the depth, near is high). `rise` is the relief's depth over the panel's width.
out: first a line {"ready", "device", "why"}; then per request a line {"ok", "why"} and, when ok, w*h float32: the depth with the detail in it.
"""
import json
import os
import sys

MODEL = "prs-eth/marigold-normals-v1-1"
FETCH = "--fetch" in sys.argv
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
os.environ["HF_HUB_DISABLE_XET"] = "1"
if not FETCH:
    os.environ["HF_HUB_OFFLINE"] = "1"

PIECE, LAP, READ = 512, 128, 768  # a piece's side in the picture's points, what two share, and the size it is read at
WAVE = 12  # heights broader than a twelfth of the panel are the depth model's, finer ones the slopes'

# (the answers go out here; whatever the libraries print goes to the log)
out = os.fdopen(os.dup(1), "wb")
os.dup2(2, 1)


def say(head, data=b""):
    out.write((json.dumps(head) + "\n").encode() + data)
    out.flush()


def device_of(torch):
    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) is not None and torch.backends.mps.is_available():
        return "mps"
    return "cpu" if os.environ.get("SCAN_DETAIL_CPU") == "1" else None


def load():
    import torch
    import diffusers
    device = device_of(torch)
    if not device:
        raise RuntimeError("no graphics card (SCAN_DETAIL_CPU=1 runs it on the processor, some 15 minutes a panel)")
    kind = torch.float16 if device == "cuda" else torch.float32
    pipe = diffusers.MarigoldNormalsPipeline.from_pretrained(MODEL, variant="fp16", torch_dtype=kind).to(device)
    pipe.set_progress_bar_config(disable=True)
    return torch, pipe, device


def starts(length):
    import numpy as np
    count = max(1, int(np.ceil((length - LAP) / (PIECE - LAP))))
    return [round(i * (length - PIECE) / max(1, count - 1)) for i in range(count)]


def normals(torch, pipe, picture):
    """The direction each point of `picture` (h, w, 3) faces: x right, y up, z to the viewer."""
    import numpy as np
    from PIL import Image
    h, w = picture.shape[:2]
    # (a side shorter than a piece is carried on by its mirror image)
    full = np.pad(picture, ((0, max(0, PIECE - h)), (0, max(0, PIECE - w)), (0, 0)), mode="symmetric")
    fh, fw = full.shape[:2]
    ramp = np.clip((np.minimum(np.arange(PIECE), np.arange(PIECE)[::-1]) + 0.5) / LAP, 0.001, 1)
    weight = (ramp[:, None] * ramp[None, :])[..., None]
    total, share = np.zeros((fh, fw, 3)), np.zeros((fh, fw, 1))
    for y in starts(fh):
        for x in starts(fw):
            piece = Image.fromarray(full[y:y + PIECE, x:x + PIECE])
            got = pipe(piece, num_inference_steps=4, ensemble_size=1, processing_resolution=READ, generator=torch.Generator().manual_seed(1))
            total[y:y + PIECE, x:x + PIECE] += got.prediction[0] * weight
            share[y:y + PIECE, x:x + PIECE] += weight
    n = (total / share)[:h, :w]
    return n / np.maximum(1e-6, np.linalg.norm(n, axis=2, keepdims=True))


def joined(n, depth, rise):
    """The surface whose slopes are as `n` says and whose broad shape is `depth`'s, in the depth's own units."""
    import numpy as np
    h, w = depth.shape
    # the depth with its overall slant taken out, its range made the relief's in the picture's points
    ys, xs = np.mgrid[0:h, 0:w]
    step = max(1, max(w, h) // 256)
    at = np.stack([xs[::step, ::step].ravel(), ys[::step, ::step].ravel(), np.ones(xs[::step, ::step].size)], 1)
    a, b, c = np.linalg.lstsq(at, depth[::step, ::step].ravel(), rcond=None)[0]
    plane = a * xs + b * ys + c
    flat = depth - plane
    low, high = np.percentile(flat, [0.1, 99.9])
    tall = rise * w
    scale = tall / max(1e-9, high - low)
    z0 = (flat - low) * scale
    nz = np.maximum(n[..., 2], 0.25)
    p, q = -n[..., 0] / nz, n[..., 1] / nz
    # least squares in the frequencies; mirrored, so that opposite edges do not run into one another
    P = np.block([[p, -p[:, ::-1]], [p[::-1, :], -p[::-1, ::-1]]])
    Q = np.block([[q, q[:, ::-1]], [-q[::-1, :], -q[::-1, ::-1]]])
    Z0 = np.block([[z0, z0[:, ::-1]], [z0[::-1, :], z0[::-1, ::-1]]])
    wy = 2 * np.pi * np.fft.fftfreq(2 * h)[:, None]
    wx = 2 * np.pi * np.fft.fftfreq(2 * w)[None, :]
    held = (2 * np.pi * WAVE / max(w, h)) ** 2
    Z = (-1j * wx * np.fft.fft2(P) - 1j * wy * np.fft.fft2(Q) + held * np.fft.fft2(Z0)) / (wx ** 2 + wy ** 2 + held)
    z = np.real(np.fft.ifft2(Z))[:h, :w]
    return (z / scale + low + plane).astype(np.float32)


def read(size):
    got = sys.stdin.buffer.read(size)
    if len(got) != size:
        raise SystemExit(0)
    return got


def main():
    if FETCH:
        import diffusers
        diffusers.MarigoldNormalsPipeline.download(MODEL, variant="fp16")
        print("fetched", file=sys.stderr)
        return
    try:
        torch, pipe, device = load()
        import numpy as np
    except Exception as error:  # noqa: BLE001 (whatever is missing, the app goes on without it)
        say({"ready": False, "device": "", "why": str(error)})
        return
    say({"ready": True, "device": device, "why": ""})
    while True:
        line = sys.stdin.buffer.readline()
        if not line:
            return
        head = json.loads(line)
        w, h = head["w"], head["h"]
        picture = np.frombuffer(read(3 * w * h), np.uint8).reshape(h, w, 3)
        depth = np.frombuffer(read(4 * w * h), np.float32).reshape(h, w)
        try:
            made = joined(normals(torch, pipe, picture), depth, head["rise"])
            if not np.isfinite(made).all():
                raise RuntimeError("the model gave numbers that are none")
            say({"ok": True, "why": ""}, made.tobytes())
        except Exception as error:  # noqa: BLE001
            say({"ok": False, "why": str(error)})


main()
