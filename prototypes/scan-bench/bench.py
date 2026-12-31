import json, math, os, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
import lib, parts as PT
H = os.path.dirname(os.path.abspath(__file__))

def noise(rng, h, w, scale):
    n = gaussian_filter(rng.standard_normal((h, w)), scale); return n / (n.std() + 1e-9)

def background(kind, rng, w, h):
    yy, xx = np.mgrid[0:h, 0:w]
    if kind == 'white': base = np.full((h, w, 3), 238.0) + noise(rng, h, w, 1)[..., None] * 2
    elif kind == 'gray': base = np.full((h, w, 3), 150.0) + noise(rng, h, w, 1)[..., None] * 5
    elif kind == 'wood':
        g = np.sin(yy / 7.0 + 3 * noise(rng, h, w, 25) + noise(rng, h, w, 6) * .5) * 14 + noise(rng, h, w, (1, 12)) * 9
        base = np.array([172, 128, 84.0]) + g[..., None] * [1, .9, .7]
    elif kind == 'mat':
        base = np.array([40, 110, 80.0]) + noise(rng, h, w, 1)[..., None] * 4
        base[(xx % 60 < 2) | (yy % 60 < 2)] = [150, 190, 170]
    elif kind == 'dark': base = np.array([42, 40, 44.0]) + noise(rng, h, w, 1.5)[..., None] * 7
    elif kind == 'speckle': base = np.full((h, w, 3), 185.0) + noise(rng, h, w, 1.2)[..., None] * 22
    return base

COLOURS = {'black': (28, 28, 30), 'cork': (160, 112, 70), 'metal': (128, 132, 138), 'red': (170, 45, 40), 'white': (228, 226, 216), 'blue': (40, 80, 150), 'paper': (205, 190, 150)}

def homography(tilt, axis, spin, size, f_over=1.15):
    """the plane (part centred at 0, longest side 1) seen by a pinhole camera tilted by `tilt` about an axis in the plane"""
    f = f_over * size
    c, s = math.cos(spin), math.sin(spin)
    Rz = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    k = np.array([math.cos(axis), math.sin(axis), 0]); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    R = np.eye(3) + math.sin(tilt) * K + (1 - math.cos(tilt)) * K @ K
    R = R @ Rz
    d = f_over / 0.82
    def go(p):  # p in part units (longest = 1), y down
        q = np.c_[p, np.zeros(len(p))] @ R.T
        return f * q[:, :2] / (q[:, 2] + d)[:, None]
    return go

def render(name, loops, cond, seed):
    rng = np.random.default_rng(seed)
    w, h = 1100, 825
    all0 = PT.loop_points(loops[0])
    lo, hi = all0.min(0), all0.max(0); size = (hi - lo).max()
    unit = lambda p: (p - (lo + hi) / 2) / size * [1, -1]
    spin = rng.uniform(-math.pi, math.pi) if cond['spin'] else rng.uniform(-.03, .03)
    tilt = math.radians(rng.uniform(*cond['tilt']))
    go = homography(tilt, rng.uniform(0, 2 * math.pi), spin, w)
    pts = [go(unit(PT.loop_points(l))) for l in loops]
    a, b = pts[0].min(0), pts[0].max(0)
    k = min(w * .84 / (b - a)[0], h * .84 / (b - a)[1]); off = np.array([w, h]) / 2 - (a + b) / 2 * k
    pts = [p * k + off for p in pts]
    S = 4
    def mask(shift=(0, 0)):
        m = Image.new('L', (w * S, h * S), 0); d = ImageDraw.Draw(m)
        for i, p in enumerate(pts): d.polygon([tuple(v) for v in (p + shift) * S], fill=255 if i == 0 else 0)
        return np.asarray(m.resize((w, h), Image.BOX), float) / 255
    bg = background(cond['bg'], rng, w, h)
    m = mask()
    sa = rng.uniform(0, 2 * math.pi); sl = cond['shadow'][0]
    if sl:
        sm = gaussian_filter(mask((math.cos(sa) * sl, math.sin(sa) * sl)), cond['shadow'][1])
        bg = bg * (1 - cond['shadow'][2] * sm[..., None])
    col = np.array(COLOURS[cond['colour']], float)
    tex = noise(rng, h, w, 1.0) * (16 if cond['colour'] == 'cork' else 2.5)
    fg = col + tex[..., None]
    if cond['colour'] == 'metal':
        yy, xx = np.mgrid[0:h, 0:w]; t = (xx * math.cos(sa) + yy * math.sin(sa))
        fg = fg + (np.sin(t / 130) * 30)[..., None]
    img = bg * (1 - m[..., None]) + fg * m[..., None]
    if cond['light']:
        yy, xx = np.mgrid[0:h, 0:w]; ang = rng.uniform(0, 2 * math.pi)
        t = ((xx - w / 2) * math.cos(ang) + (yy - h / 2) * math.sin(ang)) / w
        img = img * (1 + cond['light'] * t[..., None])
    img = gaussian_filter(img, (cond['blur'], cond['blur'], 0)) + rng.standard_normal(img.shape) * cond['noise']
    path = f"{lib.WORK}/bench/{name}.src.jpg"
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(path, quality=88)
    truth = [PT.loop_points(l, size / 1500) / size * [1, 1] for l in loops]
    return path, truth, tilt

def c(**kw):
    d = dict(spin=False, tilt=(0, 0), bg='white', colour='black', shadow=(0, 0, 0), light=0, blur=.6, noise=1.5); d.update(kw); return d
CONDS = {
    'clean': c(),
    'spun': c(spin=True, colour='metal', shadow=(6, 5, .25), light=.25, noise=3),
    'phone': c(spin=True, tilt=(5, 12), colour='black', shadow=(14, 8, .35), light=.35, noise=4, blur=1),
    'tilted': c(spin=True, tilt=(15, 28), colour='blue', shadow=(10, 6, .3), light=.25, noise=3),
    'wood': c(spin=True, tilt=(0, 8), bg='wood', colour='black', shadow=(10, 6, .35), light=.3, noise=3),
    'cork': c(spin=True, tilt=(0, 8), bg='white', colour='cork', shadow=(12, 7, .3), light=.25, noise=3),
    'mat': c(spin=True, tilt=(0, 10), bg='mat', colour='white', shadow=(9, 6, .35), light=.2, noise=3),
    'metalgray': c(spin=True, tilt=(0, 8), bg='gray', colour='metal', shadow=(10, 7, .3), light=.2, noise=3),
    'speckle': c(spin=True, tilt=(0, 8), bg='speckle', colour='red', shadow=(8, 6, .3), light=.2, noise=3),
    'paper': c(spin=True, tilt=(0, 8), bg='dark', colour='paper', shadow=(8, 6, .35), light=.3, noise=4),
    'shadowy': c(spin=True, tilt=(0, 6), colour='black', shadow=(34, 5, .45), light=.5, noise=4),
}

def pieces_points(pieces, lines_unused=None, n=None):
    out = []
    for p in pieces:
        if p['k'] == 'seg':
            out.append(PT.samples(('L', np.array(p['p']), np.array(p['q'])), 0.15))
        elif p['k'] == 'circle':
            out.append(PT.samples(('C', np.array(p['c']), p['r']), 0.15))
        else:
            c_ = np.array(p['c']); a0 = math.atan2(*(np.array(p['p']) - c_)[::-1]); a1 = math.atan2(*(np.array(p['q']) - c_)[::-1])
            sw = (a1 - a0) % (2 * math.pi) if p['ccw'] else -((a0 - a1) % (2 * math.pi))
            out.append(PT.samples(('A', c_, p['r'], a0, sw), 0.15))
    return out

def count_loops(pieces):
    ends = [tuple(np.round(p['p'], 4)) for p in pieces if p['k'] != 'circle']
    n = sum(p['k'] == 'circle' for p in pieces)
    nxt = {tuple(np.round(p['p'], 4)): tuple(np.round(p['q'], 4)) for p in pieces if p['k'] != 'circle'}
    seen = set()
    for s in nxt:
        if s in seen: continue
        n += 1; k = s
        while k in nxt and k not in seen: seen.add(k); k = nxt[k]
    return n

def align(got, truth):
    """best similarity (turn, scale, shift; no mirror) of got onto truth, both N x 2"""
    T = cKDTree(truth)
    tc = (truth.min(0) + truth.max(0)) / 2
    ts = np.sqrt(((truth - truth.mean(0)) ** 2).sum(1).mean())
    gs = np.sqrt(((got - got.mean(0)) ** 2).sum(1).mean())
    sub = got[::max(1, len(got) // 500)]
    best = None
    for deg in range(0, 360, 3):
        a = math.radians(deg); R = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
        q = (sub - got.mean(0)) @ R.T * ts / gs + truth.mean(0)
        e = np.mean(np.minimum(T.query(q)[0], 0.1 * ts))
        if best is None or e < best[0]: best = (e, R, ts / gs, truth.mean(0) - R @ got.mean(0) * ts / gs)
    _, R, s, t = best
    for it in range(60):
        q = got @ R.T * s + t
        d, i = T.query(q)
        d2, j = cKDTree(q).query(truth)
        keep = d < max(np.percentile(d, 90), 1e-9); keep2 = d2 < max(np.percentile(d2, 90), 1e-9)
        A = np.vstack([got[keep], got[j[keep2]]]); B = np.vstack([truth[i[keep]], truth[keep2]])
        ac, bc = A.mean(0), B.mean(0); A0, B0 = A - ac, B - bc
        U, S, Vt = np.linalg.svd(B0.T @ A0)
        D = np.diag([1, np.sign(np.linalg.det(U @ Vt))]); R = U @ D @ Vt
        s = (S * np.diag(D)).sum() / (A0 ** 2).sum(); t = bc - s * R @ ac
    return lambda p: p @ R.T * s + t

def score(truth, lv):
    if not lv or not lv['pieces']: return dict(mean=99, p99=99, loops=0, want=len(truth), pieces=0)
    got = np.vstack(pieces_points(lv['pieces']))
    tr = np.vstack(truth)  # part coordinates are y up, as the sketch is
    g = align(got, tr)(got)
    d = np.r_[cKDTree(tr).query(g)[0], cKDTree(g).query(tr)[0]]
    return dict(mean=100 * d.mean(), p99=100 * np.percentile(d, 99.5), loops=count_loops(lv['pieces']), want=len(truth), pieces=len(lv['pieces']))

def build(conds=None, names=None):
    os.makedirs(lib.WORK + "/bench", exist_ok=True)
    P = PT.parts(); cases = []
    for i, (pn, loops) in enumerate(P.items()):
        for j, (cn, cond) in enumerate(CONDS.items()):
            if (conds and cn not in conds) or (names and pn not in names): continue
            name = f"{pn}-{cn}"
            path, truth, tilt = render(name, loops, cond, 1000 * i + j)
            lib.prep(path, name, lib.WORK + "/bench")
            truth_prims = sum(len(l) for l in loops)
            json.dump(dict(truth=[t.tolist() for t in truth], prims=truth_prims, tilt=math.degrees(tilt)), open(f"{lib.WORK}/bench/{name}.truth.json", "w"))
            cases.append(name)
    return cases

def run(cases, scan=None, levels="0,1", tag="now"):
    bases = [f"{lib.WORK}/bench/{c}" for c in cases]
    lib.trace(bases, levels, scan)
    rows = []
    for c_, b in zip(cases, bases):
        d = lib.load(b); tj = json.load(open(b + ".truth.json"))
        truth = [np.array(t) for t in tj['truth']]
        row = dict(case=c_, prims=tj['prims'], tilt=tj['tilt'], err=d.get('error'))
        for l in d['levels']: row[l['level']] = score(truth, l)
        rows.append(row)
    json.dump(rows, open(f"{lib.WORK}/scores-{tag}.json", "w"))
    return rows

def report(rows, level=1, by='cond'):
    g = {}
    for r in rows:
        k = r['case'].split('-')[1 if by == 'cond' else 0]
        g.setdefault(k, []).append(r)
    print(f"L{level}: {by:10s} mean%  p99.5%  loops-right  pieces/true")
    tot = []
    for k, rs in list(g.items()) + [('ALL', rows)]:
        ss = [r.get(level) or dict(mean=99, p99=99, loops=0, want=1, pieces=0) for r in rs]
        print(f"  {k:12s} {np.median([s['mean'] for s in ss]):6.2f} {np.median([s['p99'] for s in ss]):6.2f}   {sum(s['loops']==s['want'] for s in ss):3d}/{len(ss):<3d}     {np.median([s['pieces']/r['prims'] for s, r in zip(ss, rs)]):.2f}")

if __name__ == "__main__":
    cases = build() if not os.path.exists(lib.WORK + "/bench/plate-clean.truth.json") or "--build" in sys.argv else sorted(f[:-11] for f in os.listdir(lib.WORK + "/bench") if f.endswith(".truth.json"))
    tag = next((a[4:] for a in sys.argv if a.startswith("tag=")), "now")
    scan = next((a[5:] for a in sys.argv if a.startswith("scan=")), None)
    rows = run(cases, scan, tag=tag)
    for lv in (0, 1): report(rows, lv)
    report(rows, 1, 'part')
