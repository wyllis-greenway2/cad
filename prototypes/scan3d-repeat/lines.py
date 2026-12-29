# Throwaway (dec_scan3d): dark lines found in the photo, as thin curves, each pressed in by the same amount on the model's smooth surface.
# usage: python lines.py model.onnx out.png photo
import sys, numpy as np, onnxruntime as ort
exec(open(__file__.replace("lines.py", "filters.py")).read().split("FILTERS = [")[0].split("HALF = ")[0])

def smooth(a, r):
    return box(box(box(a, r), r), r) if r else a

def lines(grey, detect):
    h, w = grey.shape; side = max(h, w)
    light = np.log(grey + 12).astype(np.float32)
    best = np.zeros_like(light); ux = np.zeros_like(light); uy = np.zeros_like(light)
    for r in (max(1, round(side / 800)), max(2, round(side / 300))):   # narrow and broad grooves
        g = smooth(light, r); p = np.pad(g, 1, mode="edge")
        xx = p[1:-1, 2:] - 2 * g + p[1:-1, :-2]; yy = p[2:, 1:-1] - 2 * g + p[:-2, 1:-1]
        xy = (p[2:, 2:] - p[2:, :-2] - p[:-2, 2:] + p[:-2, :-2]) / 4
        mean, part = (xx + yy) / 2, np.hypot((xx - yy) / 2, xy)
        top, low = mean + part, mean - part
        # how much darker than its sides across the line (in the light's logarithm), and only where it bends more across than along
        s = np.where(top > np.abs(low) * 1.2, top * r * (r + 1), 0)
        vx = np.where(np.abs(xy) > 1e-9, top - yy, (np.abs(xx) >= np.abs(yy)).astype(np.float32))
        vy = np.where(np.abs(xy) > 1e-9, xy, (np.abs(xx) < np.abs(yy)).astype(np.float32))
        n = np.hypot(vx, vy) + 1e-12
        take = s > best
        best = np.where(take, s, best); ux = np.where(take, vx / n, ux); uy = np.where(take, vy / n, uy)
    ys, xs = np.mgrid[0:h, 0:w]
    near = lambda sign: best[np.clip(np.rint(ys + sign * uy), 0, h - 1).astype(int), np.clip(np.rint(xs + sign * ux), 0, w - 1).astype(int)]
    crest = (best > 0) & (best >= near(1)) & (best >= near(-1))
    strong = 0.3 * (0.04 / 0.3) ** detect
    weak = strong * 0.45
    out = np.zeros((h, w), bool); seen = np.zeros((h, w), bool); least = max(12, side // 40)
    cand = crest & (best >= weak)
    for y0, x0 in zip(*np.nonzero(crest & (best >= strong))):
        if seen[y0, x0]: continue
        run = [(y0, x0)]; seen[y0, x0] = True
        for y, x in run:
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    a, b = y + dy, x + dx
                    if 0 <= a < h and 0 <= b < w and cand[a, b] and not seen[a, b]: seen[a, b] = True; run.append((a, b))
        ry, rx = zip(*run)
        if max(max(ry) - min(ry), max(rx) - min(rx)) >= least:
            out[list(ry), list(rx)] = True
    return out

def pressed(mask, side):
    R = max(2, round(side / 260)); acc = np.zeros(mask.shape, np.float32)
    p = np.pad(mask, 2 * R)
    for dy in range(-2 * R, 2 * R + 1):
        for dx in range(-2 * R, 2 * R + 1):
            v = np.exp(-(dx * dx + dy * dy) / (R * R))
            acc = np.maximum(acc, v * p[2 * R + dy:2 * R + dy + mask.shape[0], 2 * R + dx:2 * R + dx + mask.shape[1]])
    return acc

im = Image.open(sys.argv[3]).convert("RGB")
k = min(1, 1100 / max(im.size)); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
grey = np.asarray(im.convert("L"), np.float32)
grid = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((round(im.width * 640 / im.height), 640), Image.BILINEAR), np.float32)
base = grid(depth(im, 770))
cols = [("Photo", im), ("Model alone", shade(base))]
for label, detect in (("fewer", 0.25), ("middle", 0.5), ("more", 0.75)):
    m = lines(grey, detect)
    cols.append(("Lines, " + label, Image.fromarray((255 - 255 * m).astype(np.uint8)).convert("RGB")))
    cols.append(("Cut, " + label, shade(base - 0.07 * grid(pressed(m, max(grey.shape))))))
    if label == "middle": mid = m
cols.append(("Raised, middle", shade(base + 0.07 * grid(pressed(mid, max(grey.shape))))))
font = ImageFont.load_default(size=28)
def sheet(file, window, CW):
    ps = [(n, p.resize((im.width, im.height), Image.LANCZOS).crop(window(im.width, im.height))) for n, p in cols]
    CH = round(CW * ps[0][1].height / ps[0][1].width)
    out = Image.new("RGB", ((CW + 8) * 3, (CH + 44) * 3), "white"); d = ImageDraw.Draw(out)
    for i, (n, p) in enumerate(ps):
        x, y = (i % 3) * (CW + 8), (i // 3) * (CH + 44)
        d.text((x + 6, y + 6), n, fill="black", font=font); out.paste(p.resize((CW, CH), Image.LANCZOS), (x, y + 44))
    out.save(file)
sheet(sys.argv[2], lambda w, h: (0, 0, w, h), 420)
sheet(sys.argv[2].replace(".png", "-close.png"), lambda w, h: (int(w * 0.1), int(h * 0.42), int(w * 0.62), int(h * 0.72)), 560)
