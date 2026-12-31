# the worst distance of each drawn piece from the traced edge, photo pixels
import sys, lib, numpy as np
from scipy.spatial import cKDTree
def dense(l):
    l = np.array(l, float); out = []
    for a, b in zip(l, np.roll(l, -1, 0)):
        n = int(np.linalg.norm(b - a)) + 1; out.append(a + (b - a) * np.linspace(0, 1, n, endpoint=False)[:, None])
    return np.vstack(out)
def stray(base, level):
    d = lib.load(base); lv = next(l for l in d['levels'] if l['level'] == level)
    T = cKDTree(np.vstack([dense(l) for l in d['loops']]))
    out = []
    for p, line in zip(lv['pieces'], lv['lines']):
        q = dense(line) if p['k'] == 'circle' else dense(line + line[::-1])
        out.append((round(float(T.query(q)[0].max()), 1), p['k'], p['ids'], [int(v) for v in line[0]], [int(v) for v in line[-1]]))
    return sorted(out, reverse=True)
if __name__ == '__main__':
    import glob, os
    for base in sys.argv[1:]:
        for lv in (0, 1):
            s = stray(base, lv); print(os.path.basename(base), 'L', lv, 'pieces over 5 px:', sum(x[0] > 5 for x in s), s[:4])
