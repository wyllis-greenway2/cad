# Throwaway (dec_scan3d): the depth digitized into levels, one floor and one top for the whole panel, smooth between.
# usage: python levels.py model.onnx outdir name:photo:x0,y0,x1,y1 ...
import sys, numpy as np
exec(open(__file__.replace("levels.py", "filters.py")).read().split("FILTERS = [")[0].split("HALF = ")[0])

def levels(d, side, count=2, slope=0.5):
    # the floor and the top round each point: the lowest and highest near by, smoothed
    r = max(6, side // 24)
    lo = box(box(extreme(d, r, np.min), r), r // 2); hi = box(box(extreme(d, r, np.max), r), r // 2)
    step = hi - lo
    t = np.clip((d - lo) / np.maximum(step, 1e-4), 0, 1)
    # the ends snap flat: below `edge` is a level, and each riser between two levels is eased
    edge = 0.12 + 0.23 * slope  # (a steeper slope snaps more to the flats)
    u = np.clip((t - edge) / (1 - 2 * edge), 0, 1) * (count - 1)
    k = np.minimum(np.floor(u), count - 2); f = np.clip((u - k - 0.5) * (1 + 2 * slope) + 0.5, 0, 1)
    out = (k + f * f * (3 - 2 * f)) / (count - 1)
    # where there is no carving near (a flat board) the point keeps its own height
    on = np.clip((step - 0.08) / 0.12, 0, 1)
    plain = np.clip((d - np.percentile(d, 3)) / max(1e-4, np.percentile(d, 97) - np.percentile(d, 3)), 0, 1)
    return box(on * out + (1 - on) * plain, 1)

VERSIONS = [("Two levels, half", 2, 0.5, 0.5), ("Two levels", 2, 0.5, 1), ("Two, steep walls", 2, 1, 1), ("Three levels", 3, 0.5, 1), ("Four levels", 4, 0.5, 1)]
rows = []
for spec in sys.argv[3:]:
    name, path, cut = spec.split(":")
    im = Image.open(path).convert("RGB").crop(tuple(map(int, cut.split(","))))
    k = min(1, 900 / max(im.size)); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    d = depth(im); side = max(im.size)
    rows.append((name, [im, shade(d)] + [shade(d + a * (levels(d, side, n, s) - d)) for _, n, s, a in VERSIONS]))
    print(name, flush=True)

labels = ["Photo", "As now"] + [v[0] for v in VERSIONS]
font = ImageFont.load_default(size=26)
CW, CH = 420, 500
def fit(p):
    k = min(CW / p.width, CH / p.height)
    return p.resize((max(1, round(p.width * k)), max(1, round(p.height * k))), Image.LANCZOS)
def sheet(group, file, labels, per=4):
    hs = [ps[0].height + 40 for _, ps in group]; lines = (len(labels) + per - 1) // per
    out = Image.new("RGB", ((CW + 8) * per, sum(lines * h + 20 for h in hs)), "white"); d = ImageDraw.Draw(out); y = 0
    for (name, ps), h in zip(group, hs):
        for i, (label, p) in enumerate(zip(labels, ps)):
            x, yy = (i % per) * (CW + 8), y + (i // per) * h
            d.text((x + 6, yy + 6), name if i == 0 else label, fill="black", font=font); out.paste(p, (x, yy + 40))
        y += lines * h + 20
    out.save(sys.argv[2] + "/" + file)
sized = [(n, [fit(p) for p in ps]) for n, ps in rows]
for part in range((len(sized) + 3) // 4): sheet(sized[part * 4:part * 4 + 4], "levels%d.png" % (part + 1), labels)
close = []
for name, ps in rows[:3]:
    W, H = ps[0].size; t = int(min(W, H) * (0.9 if W > 2 * H else 0.45)); x0, y0 = (W - t) // 2, (H - t) // 2
    close.append((name, [p.crop((x0, y0, x0 + t, y0 + t)).resize((CW, CW), Image.LANCZOS) for p in ps]))
sheet(close, "levels-close.png", labels)
