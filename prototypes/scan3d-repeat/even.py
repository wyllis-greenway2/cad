# Throwaway (dec_scan3d): the depth scale evened so high points meet one top and low points one floor, the carving kept.
# usage: python even.py model.onnx outdir name:photo:x0,y0,x1,y1 ...
import sys, numpy as np
exec(open(__file__.replace("even.py", "filters.py")).read().split("FILTERS = [")[0].split("HALF = ")[0])

def even(d, side, part=12, most=3.0):
    # a smooth surface over the high points and one under the low points; (max then mean of the same radius never cuts under a point)
    r = max(6, side // part)
    lo = box(extreme(d, r, np.min), r); hi = box(extreme(d, r, np.max), r)
    span = np.maximum(hi - lo, 1e-4)
    # between the two, each point keeps its place, so nothing is flattened: only the scale changes, slowly from place to place.
    # No area is stretched more than `most` times (a plain board would otherwise turn its grain into carving).
    gain = np.minimum(1 / span, most)
    floor = np.clip((lo + hi) / 2, 0, 1) * np.maximum(0, 1 - span * gain)
    return floor + (d - lo) * gain

VERSIONS = [("Wide areas, half", 10, 0.5), ("Wide areas", 10, 1), ("Small areas, half", 24, 0.5), ("Small areas", 24, 1)]
rows = []
for spec in sys.argv[3:]:
    name, path, cut = spec.split(":")
    im = Image.open(path).convert("RGB").crop(tuple(map(int, cut.split(","))))
    k = min(1, 900 / max(im.size)); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    d = depth(im); side = max(im.size)
    rows.append((name, [im, shade(d)] + [shade(d + a * (even(d, side, part) - d)) for _, part, a in VERSIONS]))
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
for part in range((len(sized) + 3) // 4): sheet(sized[part * 4:part * 4 + 4], "even%d.png" % (part + 1), labels)
close = []
for name, ps in rows[:3]:
    W, H = ps[0].size; t = int(min(W, H) * (0.9 if W > 2 * H else 0.45)); x0, y0 = (W - t) // 2, (H - t) // 2
    close.append((name, [p.crop((x0, y0, x0 + t, y0 + t)).resize((CW, CW), Image.LANCZOS) for p in ps]))
sheet(close, "even-close.png", labels)
