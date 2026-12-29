# Throwaway (dec_scan3d): deep cuts taken from the photo, only where it shows a strong dark groove, pressed into the model's depth.
# usage: python cuts.py model.onnx out.png photo
import sys, numpy as np, onnxruntime as ort
exec(open(__file__.replace("cuts.py", "filters.py")).read().split("FILTERS = [")[0].split("HALF = ")[0])

def cuts(grey, side, floor=0.16, full=0.75):
    # the light's logarithm: a groove is a ratio darker than what is round it, however brightly that part is lit. Grain is finer and fainter.
    v = box(box(np.log(grey + 12).astype(np.float32), max(1, side // 900)), max(1, side // 900))
    out = np.zeros_like(v)
    for r in (side // 200, side // 80, side // 36):  # (narrow to broad grooves)
        shut = extreme(extreme(v, r, np.max), r, np.min)
        out = np.maximum(out, shut - v)
    return np.clip((box(out, 1) - floor) / (full - floor), 0, 1) ** 0.8

im = Image.open(sys.argv[3]).convert("RGB")
k = min(1, 1100 / max(im.size)); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
grid = lambda a, long: np.asarray(Image.fromarray(a.astype(np.float32)).resize((round(im.width * long / im.height), long), Image.BILINEAR), np.float32)
grey = np.asarray(im.convert("L"), np.float32)
cut = cuts(grey, max(im.size))
base, big = depth(im, 770), depth(im, 1036)
cols = [("Photo", None), ("As now", shade(grid(base, 480))), ("Model reads finer", shade(grid(big, 480))),
        ("Deep cuts", shade(grid(base - 0.09 * cut, 640))), ("Deep cuts, stronger", shade(grid(base - 0.18 * cut, 640))),
        ("Where it cuts", Image.fromarray((255 * (1 - cut)).astype(np.uint8)).convert("RGB"))]
font = ImageFont.load_default(size=30)
def sheet(file, window, CW):
    ps = [(n, (p or im)) for n, p in cols]
    ps = [(n, p.resize((im.width, im.height), Image.LANCZOS).crop(window(im.width, im.height))) for n, p in ps]
    CH = round(CW * ps[0][1].height / ps[0][1].width)
    out = Image.new("RGB", ((CW + 8) * 3, (CH + 44) * 2), "white"); d = ImageDraw.Draw(out)
    for i, (n, p) in enumerate(ps):
        x, y = (i % 3) * (CW + 8), (i // 3) * (CH + 44)
        d.text((x + 6, y + 6), n, fill="black", font=font); out.paste(p.resize((CW, CH), Image.LANCZOS), (x, y + 44))
    out.save(file)
sheet(sys.argv[2], lambda w, h: (0, 0, w, h), 460)
sheet(sys.argv[2].replace(".png", "-close.png"), lambda w, h: (int(w * 0.1), int(h * 0.42), int(w * 0.62), int(h * 0.72)), 600)
