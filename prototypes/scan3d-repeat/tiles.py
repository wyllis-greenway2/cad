# Throwaway (dec_scan3d): where the detail is lost. The whole photo read at once, against overlapping close-ups whose fine part is added to it.
# usage: python tiles.py model.onnx out.png photo
import sys, time, numpy as np, onnxruntime as ort
exec(open(__file__.replace("tiles.py", "filters.py")).read().split("FILTERS = [")[0].split("HALF = ")[0])

def raw(crop, long):
    k = long / max(crop.size)
    w, h = (14 * max(2, round(s * k / 14)) for s in crop.size)
    a = (np.asarray(crop.resize((w, h), Image.BICUBIC), np.float32) / 255 - MEAN) / STD
    d = sess.run(None, {sess.get_inputs()[0].name: a.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    return np.asarray(Image.fromarray(d).resize(crop.size, Image.BICUBIC), np.float32)

def smooth(a, r): return box(box(box(a, r), r), r)

def tiled(im, whole, size, long):
    W, H = im.size; step = size // 2
    spots = lambda n: sorted(set(min(k, max(0, n - size)) for k in range(0, max(1, n - step), step)))
    out = np.zeros((H, W), np.float32); weight = np.zeros_like(out); count = 0; r = size // 24
    for y in spots(H):
        for x in spots(W):
            c = im.crop((x, y, min(W, x + size), min(H, y + size))); t = raw(c, long); count += 1
            g = whole[y:y + c.height, x:x + c.width]
            # the close-up set to the whole's scale, then only what is finer than r taken from the difference
            A = np.stack([t.ravel(), np.ones(t.size)], 1); s, o = np.linalg.lstsq(A, g.ravel(), rcond=None)[0]
            diff = s * t + o - g; fine = diff - smooth(diff, r)
            win = np.outer(np.hanning(c.height + 2)[1:-1], np.hanning(c.width + 2)[1:-1]).astype(np.float32) + 1e-4
            out[y:y + c.height, x:x + c.width] += fine * win; weight[y:y + c.height, x:x + c.width] += win
    return out / weight, count

full = Image.open(sys.argv[3]).convert("RGB")
k = min(1, 1100 / max(full.size)); im = full.resize((round(full.width * k), round(full.height * k)), Image.LANCZOS)
t0 = time.time(); whole = raw(im, 770); t1 = time.time() - t0
yy, xx = np.mgrid[0:whole.shape[0], 0:whole.shape[1]]
A = np.stack([xx.ravel(), yy.ravel(), np.ones(whole.size)], 1)
flat = whole - (A @ np.linalg.lstsq(A, whole.ravel(), rcond=None)[0]).reshape(whole.shape)
lo, hi = np.percentile(flat, [1, 99]); span = hi - lo
norm = lambda a: ((a - lo) / span).astype(np.float32)
base = norm(flat)
grid = lambda a, long=640: np.asarray(Image.fromarray(a.astype(np.float32)).resize((round(a.shape[1] * long / a.shape[0]), long), Image.BILINEAR), np.float32)
cols = [("Photo", im), ("As now", shade(grid(base)))]
# the model's own fine part, made deeper: no photo lines, no grain
fine = base - smooth(base, max(im.size) // 100)
cols.append(("Its own detail, deeper", shade(grid(base + 1.5 * fine))))
for label, size, long in (("6 close-ups", 620, 770), ("Many close-ups", 360, 518)):
    t0 = time.time(); add, n = tiled(im, whole, size, long); dt = time.time() - t0
    print(label, n, "reads", round(dt / t1, 1), "x the time of one reading")
    cols.append((label, shade(grid(base + add / span))))
    cols.append((label + ", deeper", shade(grid(base + 2 * add / span))))
font = ImageFont.load_default(size=28)
def sheet(file, window, CW):
    ps = [(n, p.resize(im.size, Image.LANCZOS).crop(window(*im.size))) for n, p in cols]
    CH = round(CW * ps[0][1].height / ps[0][1].width)
    out = Image.new("RGB", ((CW + 8) * 4, (CH + 44) * 2), "white"); d = ImageDraw.Draw(out)
    order = [0, 1, 2, None, 3, 4, 5, 6]
    for i, j in enumerate(order):
        if j is None: continue
        n, p = ps[j]; x, y = (i % 4) * (CW + 8), (i // 4) * (CH + 44)
        d.text((x + 6, y + 6), n, fill="black", font=font); out.paste(p.resize((CW, CH), Image.LANCZOS), (x, y + 44))
    out.save(file)
sheet(sys.argv[2], lambda w, h: (0, 0, w, h), 400)
sheet(sys.argv[2].replace(".png", "-close.png"), lambda w, h: (int(w * 0.1), int(h * 0.42), int(w * 0.62), int(h * 0.72)), 470)
