# Throwaway (dec_scan3d): Fine detail (the photo's own light and shade) without its spikes. Seen from above and from a low side angle.
# usage: python spikes.py depth.onnx out.png photo
import sys, numpy as np, onnxruntime as ort
me = __file__; __file__ = me.replace("spikes.py", "filters.py")
exec(open(__file__).read().split("FILTERS = [")[0].split("HALF = ")[0])

def median(a, r=2):
    p = np.pad(a, r, mode="edge"); w = 2 * r + 1
    return np.median(np.lib.stride_tricks.sliding_window_view(p, (w, w)), axis=(2, 3)).astype(np.float32)

def sample(a, y, x):
    y = np.clip(y, 0, a.shape[0] - 1.001); x = np.clip(x, 0, a.shape[1] - 1.001)
    y0, x0 = y.astype(int), x.astype(int); fy, fx = y - y0, x - x0
    return (a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy) + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy

def along(f, reach=6, turns=2):
    # smoothed along the way each ridge or groove runs (the structure tensor's), never across it: tops even out, edges stay
    g = box(f, 1); gy, gx = np.gradient(g); r = max(3, max(f.shape) // 120)
    xx, yy, xy = (box(box(v, r), r) for v in (gx * gx, gy * gy, gx * gy))
    angle = 0.5 * np.arctan2(2 * xy, xx - yy) + np.pi / 2
    dx, dy = np.cos(angle), np.sin(angle); ys, xs = np.mgrid[0:f.shape[0], 0:f.shape[1]].astype(np.float32)
    for _ in range(turns):
        acc = f.copy(); total = 1.0
        for sign in (1, -1):
            px, py, vx, vy = xs.copy(), ys.copy(), sign * dx, sign * dy
            for k in range(1, reach + 1):
                px += vx; py += vy
                nx, ny = sample(dx, py, px), sample(dy, py, px)   # follow the curve
                flip = np.sign(nx * vx + ny * vy); flip[flip == 0] = 1; vx, vy = nx * flip, ny * flip
                w = np.exp(-(k / (0.6 * reach)) ** 2); acc += w * sample(f, py, px)
                if sign == 1: total += 2 * w
        f = (acc / total).astype(np.float32)
    return f

def cleaned(f, gain=1.25, hush=45):
    f = along(median(f, 1), 5, 2)
    a = np.abs(f); quiet, top = np.percentile(a, hush), np.percentile(a, 88)
    f = np.sign(f) * np.maximum(a - quiet, 0)                        # faint grain to nothing: faces smooth
    c = max(top - quiet, 1e-6); return box((c * np.tanh(f / c)).astype(np.float32), 1) * gain   # tops levelled off

im = Image.open(sys.argv[3]).convert("RGB")
k = min(1, 1100 / max(im.size)); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
long = 640; gw, gh = round(im.width * long / max(im.size)), round(im.height * long / max(im.size))
grid = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((gw, gh), Image.BILINEAR), np.float32)
grey = grid(np.asarray(im.convert("L"), np.float32) / 255)
side = max(gw, gh)
near = box(grey, max(1, round(side / 160))); wide = box(grey, round(side / 12))
light = near - 0.5 * wide + 0.45 * (grey - near)                     # as relief.ts, Smooth all at 10%
lo, hi = np.percentile(light, [2, 98]); light = np.clip((light - lo) / (hi - lo), 0, 1).astype(np.float32)
fine = light - box(light, max(1, round(side / 100)))
model = grid(depth(im, 770))

def side_view(h, scale):
    up = 3; H = np.asarray(Image.fromarray(h.astype(np.float32)).resize((gw * up, gh * up), Image.BILINEAR), np.float32)
    lit = np.asarray(shade(np.asarray(Image.fromarray(h.astype(np.float32)).resize((gw, gh), Image.BILINEAR), np.float32)).resize((gw * up, gh * up), Image.BILINEAR).convert("L"))
    a = np.radians(68); Z = (H - H.min()) * scale * up * np.sin(a); Y = np.arange(gh * up)[:, None] * np.cos(a)
    top = int(Z.max()) + 2; out = np.full((int(gh * up * np.cos(a)) + top + 2, gw * up), 255, np.uint8)
    sy = (Y - Z + top).astype(int); floor = (Y + top).astype(int)
    for row in range(gh * up):                                        # far to near, each column filled down to its floor
        for col in range(gw * up):
            out[sy[row, col]:floor[row, 0] + 1, col] = lit[row, col]
    return Image.fromarray(out).convert("RGB")

def shadows(grey, lo=0.08, hi=0.3):   # 1 where the photo is darker than round about (a ratio, so lit and unlit parts alike), 0 on open faces
    v = np.log(grey + 0.05).astype(np.float32); side = max(grey.shape)
    d = box(box(v, side // 40), side // 40) - box(v, 1)
    m = np.clip((d - lo) / (hi - lo), 0, 1)
    p = np.pad(m, 3, mode="edge"); m = np.lib.stride_tricks.sliding_window_view(p, (7, 7)).max(axis=(2, 3))   # and the lips beside them
    return box(box(m.astype(np.float32), 2), 2)

scale = 0.067 * gw                                                    # 20 mm of depth on 300 mm of width
mask = shadows(grey); c = cleaned(fine, 1.7, 35)
cols = [("Model alone", model), ("Cleaned (as now)", model + 0.5 * c), ("Shadows only", model + 0.5 * c * mask), ("Shadows only, 200%", model + c * mask)]
font = ImageFont.load_default(size=26)
def sheet(file, pictures, CW):
    CH = max(round(CW * p.height / p.width) for _, p in pictures)
    out = Image.new("RGB", ((CW + 10) * len(pictures), CH + 40), "white"); d = ImageDraw.Draw(out)
    for i, (n, p) in enumerate(pictures):
        d.text((i * (CW + 10) + 6, 6), n, fill="black", font=font)
        out.paste(p.resize((CW, round(CW * p.height / p.width)), Image.LANCZOS), (i * (CW + 10), 40))
    out.save(file)
sheet(sys.argv[2], [("Photo", im)] + [(n, shade(h)) for n, h in cols] + [("Where it works", Image.fromarray((255 * (1 - mask)).astype(np.uint8)).convert("RGB"))], 420)
sheet(sys.argv[2].replace(".png", "-side.png"), [(n, side_view(h, scale)) for n, h in cols], 640)
