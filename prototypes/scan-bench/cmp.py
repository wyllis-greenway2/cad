import json, sys, lib
def S(tag):
    return {r['case']: (r.get('1') or r.get(1)) for r in json.load(open(f'{lib.WORK}/scores-{tag}.json'))}
a, b = S(sys.argv[1]), S(sys.argv[2])
for c in a:
    x, y = a[c], b[c]
    if 'metalgray' in c: continue
    if y['mean'] > x['mean'] * 1.5 + 0.05 or y['mean'] < x['mean'] * 0.6 - 0.05 or (x['loops']==x['want']) != (y['loops']==y['want']):
        print(f"{c:22s} {x['mean']:.2f}->{y['mean']:.2f}  loops {x['loops']}/{x['want']} -> {y['loops']}/{y['want']}")
