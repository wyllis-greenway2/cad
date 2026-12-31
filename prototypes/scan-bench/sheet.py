# Parts of known size on an A4 or US Letter sheet on a table, photographed at a slant: is the sheet found, and is the size right?
import json, math, os, subprocess, sys, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
import lib, parts as PT, bench

SIZES = {'a4': (297, 210), 'letter': (279.4, 215.9)}
# table, sheet colour, part colour, most tilt (degrees), shadow strength
CONDS = {
    'wood': ('wood', (236, 234, 228), 'black', 12, .3), 'wood-steep': ('wood', (236, 234, 228), 'blue', 30, .3),
    'dark': ('dark', (240, 240, 240), 'black', 25, .25), 'mat': ('mat', (232, 232, 230), 'red', 20, .3),
    'gray': ('gray', (245, 245, 245), 'metal', 15, .3), 'colour-sheet': ('dark', (60, 110, 180), 'white', 15, .3),
    'speckle': ('speckle', (250, 250, 248), 'cork', 20, .3),
}

def render(name, loops, cond, sheet, seed, thick=0):
    rng = np.random.default_rng(seed)
    table, paper, colour, most, shade = CONDS[cond]
    W, H = 1600, 1200
    sw, sh = SIZES[sheet]
    if rng.random() < .3: sw, sh = sh, sw  # the sheet may lie either way
    outline = PT.loop_points(loops[0]); lo, hi = outline.min(0), outline.max(0); mid = (lo + hi) / 2
    # the part laid on the sheet: turned, and made smaller only if it would not fit
    turn = rng.uniform(-math.pi, math.pi)
    R = np.array([[math.cos(turn), -math.sin(turn)], [math.sin(turn), math.cos(turn)]])
    r = (outline - mid) @ R.T; ext = r.max(0) - r.min(0)
    k = min(1, (sw - 30) / ext[0], (sh - 30) / ext[1])
    centre = np.array([sw, sh]) / 2 - (r.max(0) + r.min(0)) / 2 * k
    on_sheet = [(PT.loop_points(l) - mid) @ R.T * k * [1, -1] + centre * [1, 1] for l in loops]
    on_sheet = [p + [0, 0] for p in on_sheet]
    # flip y about the sheet's middle so the part stays on it
    on_sheet = [np.c_[(PT.loop_points(l) - mid) @ R.T * k] * [1, -1] + [sw / 2, sh / 2] + (r.max(0) + r.min(0)) / 2 * k * [-1, 1] for l in loops]
    tilt = math.radians(rng.uniform(3, most))
    go = bench.homography(tilt, rng.uniform(0, 2 * math.pi), rng.uniform(-.35, .35), W)
    unit = lambda p: (p - np.array([sw, sh]) / 2) / max(sw, sh)
    corners = go(unit(np.array([[0, 0], [sw, 0], [sw, sh], [0, sh]], float)))
    a, b = corners.min(0), corners.max(0)
    f = min(W * .9 / (b - a)[0], H * .9 / (b - a)[1]); off = np.array([W, H]) / 2 - (a + b) / 2 * f
    place = lambda p: go(unit(p)) * f + off
    S = 3
    def mask(polys, shift=(0, 0), holes=True):
        m = Image.new('L', (W * S, H * S), 0); d = ImageDraw.Draw(m)
        for i, p in enumerate(polys): d.polygon([tuple(v) for v in (p + shift) * S], fill=255 if i == 0 or not holes else 0)
        return np.asarray(m.resize((W, H), Image.BOX), float) / 255
    img = bench.background(table, rng, W, H)
    paper_m = mask([place(np.array([[0, 0], [sw, 0], [sw, sh], [0, sh]], float))])
    img = img * (1 - .25 * gaussian_filter(mask([corners * f + off], (6, 8)), 5)[..., None])  # the sheet's own shadow
    img = img * (1 - paper_m[..., None]) + (np.array(paper, float) + bench.noise(rng, H, W, 1)[..., None] * 2) * paper_m[..., None]
    pts = [place(p) for p in on_sheet]
    m = mask(pts)
    ang = rng.uniform(0, 2 * math.pi)
    img = img * (1 - shade * gaussian_filter(mask(pts, (math.cos(ang) * 9, math.sin(ang) * 9)), 6)[..., None] * (1 - m[..., None]))
    col = np.array(bench.COLOURS[colour], float) + bench.noise(rng, H, W, 1)[..., None] * (14 if colour == 'cork' else 2.5)
    img = img * (1 - m[..., None]) + col * m[..., None]
    yy, xx = np.mgrid[0:H, 0:W]; t = ((xx - W / 2) * math.cos(ang + 1) + (yy - H / 2) * math.sin(ang + 1)) / W
    img = img * (1 + .25 * t[..., None])
    img = gaussian_filter(img, (.8, .8, 0)) + rng.standard_normal(img.shape) * 3
    path = f"{lib.WORK}/sheet/{name}.src.jpg"
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(path, quality=88)
    lib.prep(path, name, lib.WORK + "/sheet")
    all_ = on_sheet[0]; long = max(np.linalg.norm(all_ - p, axis=1).max() for p in all_[::3])
    truth = [(p * [1, -1]).tolist() for p in on_sheet]
    json.dump(dict(truth=truth, length=float(long), sheet=sheet, tilt=math.degrees(tilt), corners=(corners * f + off).tolist()), open(f"{lib.WORK}/sheet/{name}.truth.json", "w"))

def build():
    os.makedirs(lib.WORK + "/sheet", exist_ok=True)
    cases = []
    for i, (pn, loops) in enumerate(PT.parts().items()):
        for j, cn in enumerate(CONDS):
            name = f"{pn}-{cn}"; render(name, loops, cn, 'a4' if (i + j) % 2 else 'letter', 7000 + 100 * i + j); cases.append(name)
    return cases

def run():
    cases = sorted(f[:-11] for f in os.listdir(lib.WORK + "/sheet") if f.endswith(".truth.json"))
    bases = [f"{lib.WORK}/sheet/{c}" for c in cases]
    for b in bases: open(b + ".sheet", "w").write(json.load(open(b + ".truth.json"))['sheet'])
    lib.trace(bases, "1")
    rows = []
    for c, b in zip(cases, bases):
        d = lib.load(b); t = json.load(open(b + ".truth.json"))
        lv = d['levels'][0] if d.get('levels') else None
        s = bench.score([np.array(x) / t['length'] for x in t['truth']], lv) if lv and lv['pieces'] else None
        length = lv.get('length') if lv else None
        rows.append(dict(case=c, found=bool(length), size=100 * (length - t['length']) / t['length'] if length else None, score=s, err=d.get('error'), tilt=t['tilt']))
    g = {}
    for r in rows: g.setdefault(r['case'].split('-', 1)[1], []).append(r)
    print("cond          found   size error %: median  worst   shape mean%  p99.5%  loops-right")
    for k, rs in list(g.items()) + [('ALL', rows)]:
        f = [r for r in rs if r['found']]
        e = [abs(r['size']) for r in f] or [99]
        ss = [r['score'] for r in f if r['score']]
        print(f"  {k:12s} {len(f):3d}/{len(rs):<3d} {np.median(e):8.2f} {max(e):8.2f}   {np.median([s['mean'] for s in ss]) if ss else 99:8.2f} {np.median([s['p99'] for s in ss]) if ss else 99:8.2f}   {sum(s['loops']==s['want'] for s in ss):3d}/{len(f)}")
    for r in rows:
        if not r['found'] or abs(r['size']) > 1 or r['score']['loops'] != r['score']['want']:
            print("   ", r['case'], r['found'], r['size'] and round(r['size'], 2), r['score'] and (r['score']['loops'], r['score']['want']), (r['err'] or '')[:80])

if __name__ == "__main__":
    if "--build" in sys.argv or not os.path.exists(lib.WORK + "/sheet"): build()
    run()
