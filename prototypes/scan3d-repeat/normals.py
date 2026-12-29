# Throwaway (dec_scan3d): a model that says which way each point of the surface faces (Metric3D v2 small; licence for sale NOT settled),
# its facings added up into heights. Compared with the depth model and close-ups.
# usage: python normals.py depth.onnx metric3d.onnx out.png photo
import sys, time, numpy as np, onnxruntime as ort
depth_path, normal_path, out_path, photo = sys.argv[1:5]
sys.argv = [sys.argv[0], depth_path, out_path, photo]
me = __file__; __file__ = me.replace("normals.py", "tiles.py")
exec(open(__file__).read().split("full = Image.open")[0])
m3 = ort.InferenceSession(normal_path, providers=["CPUExecutionProvider"])

def facing(crop, long):
    k = long / max(crop.size)
    w, h = (14 * max(2, round(s * k / 14)) for s in crop.size)
    a = np.asarray(crop.resize((w, h), Image.BICUBIC), np.float32).transpose(2, 0, 1)[None]
    n = m3.run(["predicted_normal"], {"pixel_values": a})[0][0]
    n = np.stack([np.asarray(Image.fromarray(c).resize(crop.size, Image.BICUBIC), np.float32) for c in n])
    return n / (np.linalg.norm(n, axis=0, keepdims=True) + 1e-9)

def facing_tiled(im, size, long, whole):
    W, H = im.size; step = size // 2
    spots = lambda n: sorted(set(min(k, max(0, n - size)) for k in range(0, max(1, n - step), step)))
    acc = np.zeros((3, H, W), np.float32); wt = np.zeros((H, W), np.float32)
    for y in spots(H):
        for x in spots(W):
            c = im.crop((x, y, min(W, x + size), min(H, y + size))); n = facing(c, long)
            win = np.outer(np.hanning(c.height + 2)[1:-1], np.hanning(c.width + 2)[1:-1]).astype(np.float32) + 1e-4
            acc[:, y:y + c.height, x:x + c.width] += n * win; wt[y:y + c.height, x:x + c.width] += win
    n = acc / wt
    return n / (np.linalg.norm(n, axis=0, keepdims=True) + 1e-9)

def heights(n, sx, sy):   # the slopes added up (Frankot and Chellappa), mirrored so the edges do not wrap
    nz = np.maximum(np.abs(n[2]), 0.15)
    p = np.clip(sx * n[0] / nz, -4, 4); q = np.clip(sy * n[1] / nz, -4, 4)
    P = np.block([[p, -p[:, ::-1]], [p[::-1], -p[::-1, ::-1]]]); Q = np.block([[q, q[:, ::-1]], [-q[::-1], -q[::-1, ::-1]]])
    u = 2 * np.pi * np.fft.fftfreq(P.shape[1]); v = 2 * np.pi * np.fft.fftfreq(P.shape[0]); U, V = np.meshgrid(u, v)
    den = U * U + V * V; den[0, 0] = 1
    Z = (-1j * U * np.fft.fft2(P) - 1j * V * np.fft.fft2(Q)) / den; Z[0, 0] = 0
    return np.real(np.fft.ifft2(Z))[:p.shape[0], :p.shape[1]].astype(np.float32)

full = Image.open(photo).convert("RGB")
k = min(1, 1100 / max(full.size)); im = full.resize((round(full.width * k), round(full.height * k)), Image.LANCZOS)
t0 = time.time(); whole = raw(im, 770); t1 = time.time() - t0
yy, xx = np.mgrid[0:whole.shape[0], 0:whole.shape[1]]
A = np.stack([xx.ravel(), yy.ravel(), np.ones(whole.size)], 1)
flat = whole - (A @ np.linalg.lstsq(A, whole.ravel(), rcond=None)[0]).reshape(whole.shape)
lo, hi = np.percentile(flat, [1, 99]); span = hi - lo
base = ((flat - lo) / span).astype(np.float32)
close = base + tiled(im, whole, 360, 518)[0] / span
r = max(im.size) // 30
band = lambda a: a - smooth(a, r)
def joined(n):
    # which way round the model's x and y point is taken from how well each agrees with the depth model
    best = max(((sx, sy, heights(n, sx, sy)) for sx in (1, -1) for sy in (1, -1)), key=lambda t: np.corrcoef(band(t[2]).ravel(), band(base).ravel())[0, 1])
    hb, bb = band(best[2]), band(base)
    print("signs", best[:2], "agreement", round(float(np.corrcoef(hb.ravel(), bb.ravel())[0, 1]), 2))
    return float((hb * bb).sum() / (hb * hb).sum()), hb
grid = lambda a, long=640: np.asarray(Image.fromarray(a.astype(np.float32)).resize((round(a.shape[1] * long / a.shape[0]), long), Image.BILINEAR), np.float32)
cols = [("Photo", im), ("Depth with close-ups, deeper", shade(grid(base + 2 * (close - base))))]
t0 = time.time(); n1 = facing(im, 1064); print("facing, one reading", round((time.time() - t0) / t1, 1), "x the depth reading")
t0 = time.time(); n2 = facing_tiled(im, 450, 616, n1); print("facing, close-ups", round((time.time() - t0) / t1, 1), "x")
for label, n in (("Facing, one reading", n1), ("Facing, close-ups", n2)):
    k_, hb = joined(n)
    np.save(out_path + label.split()[-1] + ".npy", n)
    cols.append((label, shade(grid(smooth(base, r) + 1.3 * k_ * hb))))
    cols.append((label + ", deeper", shade(grid(smooth(base, r) + 2.5 * k_ * hb))))
pic = lambda n: Image.fromarray((127.5 + 127.5 * n.transpose(1, 2, 0)).clip(0, 255).astype(np.uint8))
cols.append(("What it sees", pic(n2)))
font = ImageFont.load_default(size=28)
def sheet(file, window, CW):
    ps = [(n, p.resize(im.size, Image.LANCZOS).crop(window(*im.size))) for n, p in cols]
    CH = round(CW * ps[0][1].height / ps[0][1].width)
    out = Image.new("RGB", ((CW + 8) * 4, (CH + 44) * 2), "white"); d = ImageDraw.Draw(out)
    for i, (n, p) in enumerate(ps):
        x, y = (i % 4) * (CW + 8), (i // 4) * (CH + 44)
        d.text((x + 6, y + 6), n, fill="black", font=font); out.paste(p.resize((CW, CH), Image.LANCZOS), (x, y + 44))
    out.save(file)
sheet(out_path, lambda w, h: (0, 0, w, h), 430)
sheet(out_path.replace(".png", "-close.png"), lambda w, h: (int(w * 0.1), int(h * 0.42), int(w * 0.62), int(h * 0.72)), 500)
