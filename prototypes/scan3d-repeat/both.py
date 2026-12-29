# Throwaway (dec_scan3d): close-ups from the photo at its full size, and both models' detail together. Same arguments as normals.py.
me = __file__; __file__ = me.replace("both.py", "normals.py")
exec(open(__file__).read().split("grid = lambda")[0].split("t0 = time.time(); n1")[0])
grid = lambda a, long=640: np.asarray(Image.fromarray(a.astype(np.float32)).resize((round(a.shape[1] * long / a.shape[0]), long), Image.BILINEAR), np.float32)
big = lambda a: np.asarray(Image.fromarray(a).resize(full.size, Image.BICUBIC), np.float32)
W, H = full.size; base_, close_ = big(base), big(close)
r = max(full.size) // 30
band = lambda a: a - smooth(a, r)
def joined(n):
    h = heights(n, -1, -1); hb, bb = band(h), band(base_)
    return float((hb * bb).sum() / (hb * hb).sum()) * hb
n_small = facing_tiled(im, 450, 616, None)
small = big(joined_small) if False else None
n_big = facing_tiled(full, 560, 616, None)
r = max(im.size) // 30
h_small = heights(n_small, -1, -1); hb = band(h_small); small = big(float((hb * band(base)).sum() / (hb * hb).sum()) * hb)
r = max(full.size) // 30
fine_big = joined(n_big)
broad = smooth(base_, r)
detail = close_ - base_; detail = detail - smooth(detail, max(full.size) // 100)
cols = [("Photo", full), ("Depth with close-ups, deeper", shade(grid(base_ + 2 * (close_ - base_)))),
        ("Facing, close-ups, deeper", shade(grid(broad + 2.5 * small))),
        ("Facing, full-size close-ups", shade(grid(broad + 2.5 * fine_big))),
        ("Both together", shade(grid(broad + 2.2 * fine_big + 1.5 * detail))),
        ("Both, deeper", shade(grid(broad + 3 * fine_big + 2.5 * detail)))]
im = full
font = ImageFont.load_default(size=28)
def sheet(file, window, CW):
    ps = [(n, p.resize(im.size, Image.LANCZOS).crop(window(*im.size))) for n, p in cols]
    CH = round(CW * ps[0][1].height / ps[0][1].width)
    out = Image.new("RGB", ((CW + 8) * 3, (CH + 44) * 2), "white"); d = ImageDraw.Draw(out)
    for i, (n, p) in enumerate(ps):
        x, y = (i % 3) * (CW + 8), (i // 3) * (CH + 44)
        d.text((x + 6, y + 6), n, fill="black", font=font); out.paste(p.resize((CW, CH), Image.LANCZOS), (x, y + 44))
    out.save(file)
sheet(out_path, lambda w, h: (0, 0, w, h), 520)
sheet(out_path.replace(".png", "-close.png"), lambda w, h: (int(w * 0.1), int(h * 0.42), int(w * 0.62), int(h * 0.72)), 560)
