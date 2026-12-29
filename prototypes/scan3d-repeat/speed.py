# Throwaway (dec_scan3d): the time one reading takes at several sizes, on one processor thread as in the browser, and what it looks like.
# usage: python speed.py depth.onnx out.png photo
import sys, time, numpy as np, onnxruntime as ort
me = __file__; __file__ = me.replace("speed.py", "filters.py")
exec(open(__file__).read().split("FILTERS = [")[0].split("HALF = ")[0])
one = ort.SessionOptions(); one.intra_op_num_threads = 1; one.inter_op_num_threads = 1
sess = ort.InferenceSession(sys.argv[1], one, providers=["CPUExecutionProvider"])
im = Image.open(sys.argv[3]).convert("RGB")
k = min(1, 1100 / max(im.size)); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
cols = [("Photo", im)]
for long in (770, 630, 518):
    t = time.time(); d = depth(im, long); t = time.time() - t
    print(long, round(t, 1), "s")
    cols.append((f"Reading at {long}", shade(np.asarray(Image.fromarray(d).resize((round(im.width * 800 / im.height), 800), Image.BILINEAR), np.float32))))
font = ImageFont.load_default(size=26)
CW = 420; CH = round(CW * im.height / im.width)
out = Image.new("RGB", ((CW + 10) * len(cols), CH + 40), "white"); d = ImageDraw.Draw(out)
for i, (n, p) in enumerate(cols):
    d.text((i * (CW + 10) + 6, 6), n, fill="black", font=font); out.paste(p.resize((CW, CH), Image.LANCZOS), (i * (CW + 10), 40))
out.save(sys.argv[2])
