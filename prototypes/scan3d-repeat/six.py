# Throwaway (dec_scan3d): photos through app.ts and the depth model, each mesh drawn from the front and from low down beside its photo.
# usage: python six.py depth.onnx outdir photo...
import sys, os, subprocess, time, numpy as np, onnxruntime as ort
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.abspath(__file__))
model, out, photos = sys.argv[1], sys.argv[2], sys.argv[3:]
sess = ort.InferenceSession(model, providers=["CPUExecutionProvider"])

def run(step, name, *more): subprocess.run(["node", "--experimental-strip-types", "--no-warnings", f"{here}/app.ts", step, out, name, *more], check=True)

def draw(name, tilt, wide):
    # as the app shades a mesh: corners smoothed across edges flatter than 30 degrees, a depth buffer
    p = np.fromfile(f"{out}/{name}.pos", np.float32).reshape(-1, 3).astype(float)
    t = np.fromfile(f"{out}/{name}.tri", np.uint32).reshape(-1, 3)
    face = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    unit = face / np.maximum(np.linalg.norm(face, axis=1), 1e-9)[:, None]
    near = [[] for _ in p]
    for k, tri in enumerate(t.tolist()):
        for v in tri: near[v].append(k)
    normals = np.zeros((len(t), 3, 3))
    for k, tri in enumerate(t.tolist()):
        for j, v in enumerate(tri):
            ids = near[v]; ids_ = np.array(ids); keep = ids_[unit[ids_] @ unit[k] > 0.866]
            n = face[keep].sum(0); normals[k, j] = n / max(np.linalg.norm(n), 1e-9)
    c, s = np.cos(tilt), np.sin(tilt)
    turn = np.array([[1, 0, 0], [0, c, s], [0, -s, c]])
    q = p @ turn.T; normals = normals @ turn.T; unit = unit @ turn.T
    light = np.array([-0.45, 0.6, 0.65]); light /= np.linalg.norm(light)
    ss = 2; k_ = wide * ss / (q[:, 0].max() - q[:, 0].min())
    x, y, z = (q[:, 0] - q[:, 0].min()) * k_, (q[:, 1].max() - q[:, 1]) * k_, q[:, 2]
    H, W = int(y.max()) + 2, wide * ss + 2
    buf = np.full((H, W), -1e18); img = np.full((H, W), 255.0)
    for i in np.nonzero(unit[:, 2] > 0)[0]:
        a, b, c_ = t[i]
        x0, x1 = int(min(x[a], x[b], x[c_])), int(max(x[a], x[b], x[c_])) + 1
        y0, y1 = int(min(y[a], y[b], y[c_])), int(max(y[a], y[b], y[c_])) + 1
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        det = (y[b] - y[c_]) * (x[a] - x[c_]) + (x[c_] - x[b]) * (y[a] - y[c_])
        if abs(det) < 1e-9: continue
        u = ((y[b] - y[c_]) * (gx - x[c_]) + (x[c_] - x[b]) * (gy - y[c_])) / det
        v = ((y[c_] - y[a]) * (gx - x[c_]) + (x[a] - x[c_]) * (gy - y[c_])) / det
        w3 = 1 - u - v
        inside = (u >= -1e-6) & (v >= -1e-6) & (w3 >= -1e-6)
        if not inside.any(): continue
        zz = u * z[a] + v * z[b] + w3 * z[c_]
        sub = buf[y0:y1 + 1, x0:x1 + 1]; win = inside[:sub.shape[0], :sub.shape[1]] & (zz[:sub.shape[0], :sub.shape[1]] > sub)
        if not win.any(): continue
        nn = u[..., None] * normals[i, 0] + v[..., None] * normals[i, 1] + w3[..., None] * normals[i, 2]
        nn = nn[:sub.shape[0], :sub.shape[1]]
        g = 55 + 185 * np.clip(nn @ light / np.maximum(np.linalg.norm(nn, axis=2), 1e-9), 0, 1)
        sub[win] = zz[:sub.shape[0], :sub.shape[1]][win]; img[y0:y1 + 1, x0:x1 + 1][win] = g[win]
    im = Image.fromarray(img.astype(np.uint8))
    return im.resize((wide, H // ss), Image.LANCZOS).convert("RGB")

for i, path in enumerate(photos):
    name = f"p{i + 1}"
    im = Image.open(path).convert("RGBA")
    open(f"{out}/{name}.rgba", "wb").write(im.tobytes()); open(f"{out}/{name}.size", "w").write(f"{im.width} {im.height}")
    run("ask", name)
    w, h = map(int, open(f"{out}/{name}.asksize").read().split())
    t = time.time()
    d = sess.run(None, {sess.get_inputs()[0].name: np.fromfile(f"{out}/{name}.ask", np.float32).reshape(1, 3, h, w)})[0]
    print(name, "reading", round(time.time() - t, 1), "s")
    np.asarray(d, np.float32).reshape(h, w).tofile(f"{out}/{name}.depth")
    run("make", name)
    bx, by, bw, bh = map(int, open(f"{out}/{name}.box").read().split())
    photo = im.convert("RGB").crop((bx, by, bx + bw, by + bh))
    wide = 1400 if bw > bh else 640
    front, low = draw(name, 0, wide), draw(name, 0.9, wide)
    photo = photo.resize((wide, round(wide * bh / bw)), Image.LANCZOS)
    parts = [photo, front, low]
    if bw > bh:
        page = Image.new("RGB", (wide, sum(p.height + 8 for p in parts)), "red"); y = 0
        for p in parts: page.paste(p, (0, y)); y += p.height + 8
    else:
        page = Image.new("RGB", (sum(p.width + 8 for p in parts), max(p.height for p in parts)), "red"); x = 0
        for p in parts: page.paste(p, (x, 0)); x += p.width + 8
    page.save(f"{out}/{name}.png")
