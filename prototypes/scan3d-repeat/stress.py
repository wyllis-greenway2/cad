# Throwaway (dec_scan3d): a folder of photos through stress.ts and the depth model; surfaces shaded from the front, beside their photos.
# usage: python stress.py depth.onnx workdir list-of-photo-paths
import sys, os, subprocess, json, time, numpy as np, onnxruntime as ort
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
here = os.path.dirname(os.path.abspath(__file__))
model, out, listing = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)

def ts(step, name, *more): return subprocess.run(["node", "--experimental-strip-types", "--no-warnings", f"{here}/stress.ts", step, out, name, *more], check=True, capture_output=True, text=True).stdout.strip()

def put(name, im):
    im = im.convert("RGBA"); open(f"{out}/{name}.rgba", "wb").write(im.tobytes()); open(f"{out}/{name}.size", "w").write(f"{im.width} {im.height}")

def prepare(item):
    i, path = item; name = f"n{i:02d}"
    im = Image.open(path).convert("RGB"); put(name, im)
    x, y, w, h = map(int, ts("crop", name).split())
    crop = im.crop((x, y, x + w, y + h)); crop.save(f"{out}/{name}.png"); put(name, crop); ts("ask", name)
    return name, {"photo": im.size, "box": [x, y, w, h]}

if __name__ == "__main__":
    paths = open(listing).read().split("\n")
    with ThreadPoolExecutor(4) as pool: meta = dict(pool.map(prepare, enumerate(paths)))
    sess = ort.InferenceSession(model, providers=["CPUExecutionProvider"])
    run = lambda x: sess.run(None, {sess.get_inputs()[0].name: x})[0].reshape(x.shape[2], x.shape[3]).astype(np.float32)
    took = {"a770": 0, "a1288": 0, "close": 0}
    for name, m in meta.items():
        for line in open(f"{out}/{name}.asks").read().split("\n"):
            key, w, h = line.split(); w, h = int(w), int(h)
            x = np.fromfile(f"{out}/{name}.{key}", np.float32).reshape(1, 3, h, w)
            t = time.time(); d = run(x); took["close" if key[0] == "c" else key] += time.time() - t
            d.tofile(f"{out}/{name}.{key}d")
            if key == "a770":
                flipped = (d + run(x[..., ::-1].copy())[:, ::-1]) / 2; flipped.astype(np.float32).tofile(f"{out}/{name}.{key}d_flip")
                # the input with its local contrast evened (dark wood)
                mean, spread = np.array([0.485, 0.456, 0.406])[:, None, None], np.array([0.229, 0.224, 0.225])[:, None, None]
                rgb = x[0] * spread + mean; grey = rgb.mean(0)
                k = max(8, max(w, h) // 8)
                small = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((max(1, w // k), max(1, h // k)), Image.BOX).resize((w, h), Image.BILINEAR))
                mu = small(grey); sd = np.sqrt(np.maximum(0, small(grey * grey) - mu * mu))
                gain = np.clip(0.22 / (sd + 0.03), 0.8, 2.5)
                ev = np.clip(0.5 + (rgb - mu) * gain, 0, 1)
                run(((ev - mean) / spread)[None].astype(np.float32)).tofile(f"{out}/{name}.{key}d_even")
        m["close_count"] = sum(1 for l in open(f"{out}/{name}.asks").read().split("\n") if l[0] == "c")
    print("reading seconds", {k: round(v, 1) for k, v in took.items()})
    json.dump(meta, open(f"{out}/meta.json", "w"))
