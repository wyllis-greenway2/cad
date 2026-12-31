import os, glob, math, json, sys, numpy as np
import ezdxf
from ezdxf import path as ep
import parts as PT, bench, lib
H = bench.H
def loops_of(f):
    doc = ezdxf.readfile(f)
    ents = list(doc.modelspace())
    flat = []
    def walk(es):
        for e in es:
            if e.dxftype() == 'INSERT': walk(e.virtual_entities())
            else: flat.append(e)
    walk(ents)
    lines = []
    for e in flat:
        try: p = ep.make_path(e)
        except Exception: continue
        for sp in p.sub_paths() if p.has_sub_paths else [p]:
            pts = np.array([(v.x, v.y) for v in sp.flattening(0.01)], float)
            if len(pts) > 1: lines.append(pts)
    if not lines: return []
    allp = np.vstack(lines); size = (allp.max(0) - allp.min(0)).max(); eps = size * 2e-3
    loops, open_ = [], []
    for l in lines: (loops if np.linalg.norm(l[0] - l[-1]) < eps and len(l) > 3 else open_).append(l)
    while open_:
        cur = open_.pop()
        while np.linalg.norm(cur[0] - cur[-1]) >= eps:
            d = [(min(np.linalg.norm(cur[-1] - o[0]), np.linalg.norm(cur[-1] - o[-1])), i) for i, o in enumerate(open_)]
            if not d or min(d)[0] >= eps: break
            i = min(d)[1]; o = open_.pop(i)
            if np.linalg.norm(cur[-1] - o[-1]) < np.linalg.norm(cur[-1] - o[0]): o = o[::-1]
            cur = np.vstack([cur, o[1:]])
        if np.linalg.norm(cur[0] - cur[-1]) < eps and len(cur) > 3: loops.append(cur)
    return loops
def area(p): return 0.5 * abs(np.dot(p[:, 0], np.roll(p[:, 1], -1)) - np.dot(p[:, 1], np.roll(p[:, 0], -1)))
def inside(pt, poly):
    x, y = pt; a = poly; b = np.roll(poly, -1, 0)
    m = (a[:, 1] > y) != (b[:, 1] > y)
    return np.sum(x < a[m, 0] + (y - a[m, 1]) * (b[m, 0] - a[m, 0]) / (b[m, 1] - a[m, 1])) % 2 == 1
def resample(p, step):
    p = np.vstack([p, p[:1]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    t = np.arange(0, s[-1], step); return np.c_[np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])]
def part_of(f):
    loops = loops_of(f)
    if not loops: return None
    loops.sort(key=area, reverse=True)
    outer = loops[0]; size = (outer.max(0) - outer.min(0)).max()
    holes = []
    for l in loops[1:]:
        if inside(l[0], outer) and not any(inside(l[0], h) for h in holes) and area(l) > (size * 0.008) ** 2: holes.append(l)
    return [outer] + holes
CONDS = ['clean', 'phone', 'tilted', 'wood', 'cork', 'mat']
def build():
    os.makedirs(lib.WORK + '/dxf', exist_ok=True)
    info = {}
    files = sorted(glob.glob(lib.DL + '/dxf80/*'), key=lambda f: int(''.join(c for c in os.path.basename(f) if c.isdigit()) or 0))
    for i, f in enumerate(files):
        try: loops = part_of(f)
        except Exception as e: print(f, e); continue
        if not loops: print('no loop', f); continue
        outer = loops[0]; lo, hi = outer.min(0), outer.max(0); size = (hi - lo).max()
        for j in (0, 1 + i % 5):  # every part straight on, and in one harder way
            cn = CONDS[j]; name = f'g{i:02d}-{cn}'
            PT.loop_points = lambda l, step=0.15: l
            path, truth, tilt = bench.render(name, [resample(l, size / 1500) for l in loops], bench.CONDS[cn], 7000 + i * 7 + j)
            os.replace(path, f'{lib.WORK}/dxf/{name}.src.jpg')
            lib.prep(f'{lib.WORK}/dxf/{name}.src.jpg', name, lib.WORK + '/dxf')
            json.dump(dict(truth=[t.tolist() for t in truth], prims=len(truth), tilt=math.degrees(tilt), file=os.path.basename(f)), open(f'{lib.WORK}/dxf/{name}.truth.json', 'w'))
def run(tag):
    names = sorted(f[:-11] for f in os.listdir(lib.WORK + '/dxf') if f.endswith('.truth.json'))
    bases = [f'{lib.WORK}/dxf/{n}' for n in names]
    lib.trace(bases, "1", jobs=4)
    rows = []
    for n, b in zip(names, bases):
        d = lib.load(b); tj = json.load(open(b + '.truth.json'))
        truth = [np.array(t) for t in tj['truth']]
        lv = d['levels'][0] if d['levels'] else None
        s = bench.score(truth, lv)
        rows.append(dict(case=n, file=tj['file'], tilt=tj['tilt'], ms=d.get('traceMs', 0) + (lv['ms'] if lv else 0), err=d.get('error'), **s))
    json.dump(rows, open(f'{lib.WORK}/dxf-{tag}.json', 'w'))
    g = {}
    for r in rows: g.setdefault(r['case'].split('-')[1], []).append(r)
    print('cond       n  mean% p99.5%  loops-right  (median; and 90th percentile of mean)  s')
    for k, rs in list(g.items()) + [('ALL', rows)]:
        m = [r['mean'] for r in rs]
        print(f"  {k:8s} {len(rs):3d} {np.median(m):6.2f} {np.median([r['p99'] for r in rs]):6.2f}   {sum(r['loops']==r['want'] for r in rs):3d}   {np.percentile(m,90):6.2f}  {np.median([r['ms'] for r in rs])/1000:.1f}/{max(r['ms'] for r in rs)/1000:.1f}")
    bad = sorted(rows, key=lambda r: -(r['mean'] + 0.1 * r['p99'] + 2 * (r['loops'] != r['want'])))[:16]
    for r in bad: print(f"    {r['case']:12s} {r['mean']:.2f} {r['p99']:.2f} loops {r['loops']}/{r['want']} {r['err'] or ''}")
if __name__ == '__main__':
    if '--build' in sys.argv: build()
    run(sys.argv[1])
