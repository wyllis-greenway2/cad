# A tile out of one photo of a carving (throwaway): depth by Scan to Impression's model, then made to repeat.
# python phototile.py photo model.onnx outdir name mode x0 y0 x1 y1 [pmin pmax]
#   mode: run (cut one repeat along x, join its ends), runv (the same up and down), mirror (left half and its mirror), quad (one quarter mirrored twice), whole
import os, sys, numpy as np, onnxruntime as ort
from PIL import Image
from lib import save_height, seam, shade

MEAN, STD = np.array([.485, .456, .406], np.float32), np.array([.229, .224, .225], np.float32)

def depth(im, model, long=770):
    sess = ort.InferenceSession(model, providers=["CPUExecutionProvider"])
    k = long / max(im.size); w, h = (14 * max(2, round(s * k / 14)) for s in im.size)
    a = (np.asarray(im.resize((w, h), Image.BICUBIC), np.float32) / 255 - MEAN) / STD
    d = sess.run(None, {sess.get_inputs()[0].name: a.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    d = np.asarray(Image.fromarray(d).resize((w, h), Image.BICUBIC), float)
    return d, (w, h)

def level(d):
    """Take off the lean along the run (a photo lit or seen from one side), then 1st to 99th point to 0..1."""
    x = np.arange(d.shape[1]); d = d - np.polyval(np.polyfit(x, d.mean(0), 1), x)
    lo, hi = np.percentile(d, (1, 99))
    return np.clip((d - lo) / (hi - lo), 0, 1)

def period(grey, pmin, pmax):
    """The shift at which the picture's edges best agree with themselves."""
    e = np.abs(np.gradient(grey, axis=1)); e -= e.mean(1, keepdims=True)
    def score(p):
        a, b = e[:, p:], e[:, :-p]
        return (a * b).sum() / np.sqrt((a * a).sum() * (b * b).sum())
    best = max(range(pmin, pmax), key=score)
    return best, score(best)

def join(h, p):
    """One repeat of width p, starting where the two copies agree best; its head fades from what follows it."""
    ov = max(8, p // 8)
    starts = range(0, h.shape[1] - p - ov)
    s = min(starts, key=lambda s: np.abs(h[:, s:s + ov] - h[:, s + p:s + p + ov]).mean())
    tile = h[:, s:s + p].copy()
    w = np.linspace(0, 1, ov); w = w * w * (3 - 2 * w)
    tile[:, :ov] = tile[:, :ov] * w + h[:, s + p:s + p + ov] * (1 - w)
    miss = float(np.abs(h[:, s:s + ov] - h[:, s + p:s + p + ov]).mean())
    return tile, s, miss

def main():
    photo, model, out, name, mode = sys.argv[1:6]
    crop = Image.open(photo).convert("RGB").crop(tuple(map(int, sys.argv[6:10])))
    d, size = depth(crop, model, int(os.environ.get("LONG", 770)))
    grey = np.asarray(crop.resize(size, Image.BICUBIC).convert("L"), float)
    if os.environ.get("BAND"):  # a thin border: the whole object is read, the band cut out after
        x0, y0, x1, y1 = map(int, os.environ["BAND"].split())
        k = size[0] / crop.width
        cut = (slice(int(y0 * k), int(y1 * k)), slice(int(x0 * k), int(x1 * k)))
        d, grey = d[cut], grey[cut]
        crop, size = crop.crop((x0, y0, x1, y1)), d.shape[::-1]
    if mode == "runv":  # the carving runs up and down: read upright, then laid on its side
        d, grey, size, mode = np.rot90(d), np.rot90(grey), size[::-1], "run"
    h = level(d)
    note = ""
    if mode == "run":
        k = size[0] / (crop.height if sys.argv[5] == "runv" else crop.width)
        p, score = period(grey, int(int(sys.argv[10]) * k), min(int(int(sys.argv[11]) * k), int(size[0] * 0.85)))
        before = seam(h[:, :p])
        tile, s, miss = join(h, p)
        note = f"repeat {p / k:.0f}px agreement {score:.2f} copies differ {100 * miss:.1f}% of depth; join {before:.1f} -> {seam(tile):.1f}"
        shown = np.tile(tile, (1, 4))
    elif mode == "mirror":
        half = h[:, :h.shape[1] // 2]; tile = np.hstack([half, half[:, ::-1]]); shown = tile
        note = f"halves differ {100 * np.abs(h[:, :half.shape[1]] - h[:, -half.shape[1]:][:, ::-1]).mean():.1f}% of depth"
    elif mode == "whole":
        tile = shown = h; note = "one panel, not repeated"
    else:
        q = h[:h.shape[0] // 2, :h.shape[1] // 2]; top = np.hstack([q, q[:, ::-1]]); tile = np.vstack([top, top[::-1]])
        shown = np.tile(tile, (2, 2))
        c = h[:tile.shape[0], :tile.shape[1]]
        note = f"quarters differ {100 * np.abs(c - tile).mean():.1f}% of depth; join {seam(tile):.1f} across, {seam(tile, 0):.1f} down"
    save_height(tile, f"{out}/{name}.png"); save_height(h, f"{out}/{name}_whole.png")
    crop.save(f"{out}/{name}_photo.png")
    shade(shown).save(f"{out}/{name}_shaded.png")
    print(name, tile.shape[::-1], note)

main()
