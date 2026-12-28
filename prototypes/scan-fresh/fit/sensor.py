import sys, json, cv2, numpy as np
W, D = sys.argv[1], sys.argv[2]
p = np.load(W + "/poses.npz")
r = json.load(open(D + "/report.json"))
cap = cv2.VideoCapture(D + "/object.webm"); ms = []
while cap.grab(): ms.append(cap.get(cv2.CAP_PROP_POS_MSEC) / 1000)
ms = np.array(ms)
s = np.array([[x[1], x[3], x[4]] for x in r["sensor"] if x[0] == "object"], float)
b, g = np.radians(s[:, 1]), np.radians(s[:, 2])
down = np.degrees(np.arcsin(np.clip(np.cos(b) * np.cos(g), -1, 1)))
sel = p["video"] == 1
t = ms[p["frame"][sel]]
# tilt of the line of sight below the table plane
seen = np.array([np.degrees(np.arcsin(abs(cv2.Rodrigues(rv)[0][2, 2]))) for rv in p["rvec"][sel]])
print(f"video lasts {ms[-1]:.0f} s, sensor {s[-1,0]:.0f} s, {sel.sum()} located frames of {len(ms)}")
best = min(np.arange(-3, 3.01, 0.1), key=lambda o: np.median(np.abs(np.interp(t + o, s[:, 0], down) - seen)))
for o in (0.0, best):
    d = np.interp(t + o, s[:, 0], down) - seen
    print(f"time shift {o:+.1f} s: median difference {np.median(np.abs(d)):.1f} deg, 90th {np.percentile(np.abs(d), 90):.1f}, mean signed {d.mean():+.1f}")
    for lo, hi in ((0, 30), (30, 52), (52, 90)):
        m = (seen >= lo) & (seen < hi)
        if m.any():
            print(f"    picture says {lo}-{hi}: {m.sum()} frames, median difference {np.median(np.abs(d[m])):.1f}")
print("--- by pass")
d = np.interp(t, s[:, 0], down)
for name, a, b in (("low", 0, 108.3), ("middle", 108.3, 157.6), ("high", 157.6, 200)):
    m = (t >= a) & (t < b)
    allm = (s[:, 0] >= a) & (s[:, 0] < b)
    print(f"{name}: sensor over the whole pass {np.percentile(down[allm], [10,50,90]).round()}; on located frames sensor {np.percentile(d[m],[10,50,90]).round()} picture {np.percentile(seen[m],[10,50,90]).round()}")
    print("   located per 10 s:", [int(((t >= x) & (t < x + 10)).sum()) for x in np.arange(a, min(b, 189), 10)])
