# Throwaway (dec_scan3d): the depth read whole, and again in overlapping pieces, for any picture.
# usage: python pieces.py model.onnx out.png name:photo:x0,y0,x1,y1 ...
import sys, time, numpy as np, onnxruntime as ort
from PIL import Image, ImageDraw, ImageFont

exec(open(__file__.replace("pieces.py", "try.py")).read().split("# 1. the depth")[0].split("sess = ")[0].split("photo, model")[0])
sess = ort.InferenceSession(sys.argv[1], providers=["CPUExecutionProvider"])
src = open(__file__.replace("pieces.py", "try.py")).read()
exec("MEAN, STD" + src.split("\nMEAN, STD")[1].split("# 1. the depth")[0])

def pieces(im, now, frac):
    W, H = im.size
    # tiles about half the long side, never longer than 1.25 times their other side, halfway over each other
    t = int(max(W, H) * frac)
    tw, th = min(W, max(t, int(min(W, H) * 0.5))), min(H, max(t, int(min(W, H) * 0.5)))
    if W > 2 * H: th, tw = H, int(H * 1.25)
    if H > 2 * W: tw, th = W, int(W * 1.25)
    places = lambda full, tile: sorted({round(i * (full - tile) / max(1, int(np.ceil((full - tile) / (tile * 0.5))))) for i in range(int(np.ceil((full - tile) / (tile * 0.5))) + 1)})
    ramp = lambda n: np.clip(np.minimum(np.arange(n) + 1, n - np.arange(n)) / (n * 0.25), 0.02, 1).astype(np.float32)
    acc, wt, count = np.zeros_like(now), np.zeros_like(now), 0
    r = max(6, max(W, H) // 36)
    for y in places(H, th):
        for x in places(W, tw):
            d = depth(im.crop((x, y, x + tw, y + th)), 770); ref = now[y:y + th, x:x + tw]
            a, b = np.polyfit(d.ravel(), ref.ravel(), 1); d = (a * d + b).astype(np.float32)
            d = ref + (d - box(d, r)) - (ref - box(ref, r))
            f = np.outer(ramp(th), ramp(tw)).astype(np.float32)
            acc[y:y + th, x:x + tw] += d * f; wt[y:y + th, x:x + tw] += f; count += 1
    return acc / wt, count

def shade(d, lo, hi):
    a = box((d - lo) / (hi - lo), 1)
    gy, gx = np.gradient(a * 26 * max(d.shape) / 860)
    L = np.array([-0.45, -0.55, 0.7]); L /= np.linalg.norm(L)
    s = (-gx * L[0] - gy * L[1] + L[2]) / np.sqrt(gx * gx + gy * gy + 1)
    return Image.fromarray(np.clip(35 + 205 * s, 0, 255).astype(np.uint8)).convert("RGB")

rows = []
for spec in sys.argv[3:]:
    name, path, box_ = spec.split(":")
    im = Image.open(path).convert("RGB").crop(tuple(map(int, box_.split(","))))
    k = min(1, 900 / max(im.size)); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    now = unplane(depth(im, 770)); lo, hi = np.percentile(now, [1, 99])
    out = [im, shade(now, lo, hi)]
    for frac in (0.5, 0.7):
        fine, count = pieces(im, now, frac); out.append(shade(fine, lo, hi))
    print(name, im.size, flush=True)
    rows.append((name, out))

font = ImageFont.load_default(size=24)
CW, CH = 430, 520
def fit(p):
    k = min(CW / p.width, CH / p.height)
    return p.resize((max(1, round(p.width * k)), max(1, round(p.height * k))), Image.LANCZOS)
for part, group in enumerate((rows[:6], rows[6:])):
    sized = [(n, [fit(p) for p in ps]) for n, ps in group]
    sheet = Image.new("RGB", (CW * 4 + 30, sum(ps[0].height + 40 for _, ps in sized)), "white"); d = ImageDraw.Draw(sheet)
    y = 0
    for name, ps in sized:
        for i, (label, p) in enumerate(zip([name, "A  as now", "B  small pieces", "C  larger pieces"], ps)):
            d.text((i * (CW + 10) + 8, y + 6), label, fill="black", font=font); sheet.paste(p, (i * (CW + 10), y + 40))
        y += ps[0].height + 40
    sheet.save(sys.argv[2].replace(".png", "%d.png" % (part + 1)))
