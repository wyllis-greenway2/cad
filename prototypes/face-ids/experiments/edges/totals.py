import json, sys
K = ['right', 'right: gone', 'edge cut/extended: all its pieces', 'SILENT WRONG', 'edge cut/extended: only some of its pieces, silently', 'ambiguous (edge exists)', 'ambiguous (edge removed)', 'edge cut/extended: ambiguous', 'false gone', 'edge cut/extended: gone']
for mode in ['one size changed', 'all sizes random']:
    print("\n" + mode)
    cols = [f"{w}_seed{s}" for w in ['base', 'fixed', 'loose'] for s in [1, 7]]
    data = []
    for c in cols:
        t = open(f"out_sweep_{c}.txt").read(); d, _ = json.JSONDecoder().raw_decode(t[t.index("{"):]); data.append(d[mode])
    print(f"{'':55}" + " ".join(f"{c:>12}" for c in cols))
    for k in K + ['(variant: edge count changed)', '(variant: same edge count)']:
        print(f"{k:55}" + " ".join(f"{d.get(k, 0):>12}" for d in data))
    print(f"{'resolutions':55}" + " ".join(f"{sum(d.get(k, 0) for k in K):>12}" for d in data))
