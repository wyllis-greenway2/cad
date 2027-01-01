# scores.json as tables, and the mean over the shapes
import json, sys
S = json.load(open(sys.argv[1] + "/scores.json"))
recipes = ["scan", "auto", "edges", "fit", "magic", "form", "polish", "smooth", "thin", "edges+fit", "edges+fit+thin", "edges+polish", "edges+auto", "auto+edges", "auto+fit", "auto+polish", "auto+thin", "auto+edges+thin", "edges+fit+auto", "polish+edges", "fit+edges", "fit+fit+fit", "polish+polish+polish", "magic+magic+magic", "edges+fit+fit+fit+thin+thin+thin", "auto+thin+thin+thin", "auto+fit+thin+edges"]
for key, title in (("off", "average distance from the true surface, mm"), ("turn", "typical angle of a triangle off the true surface, degrees"), ("edge", "average distance near the true sharp edges, mm"), ("worst", "distance that 98 in 100 are within, mm")):
    print("\n" + title)
    print(f"{'':34s}" + "".join(f"{n[:8]:>9s}" for n in S) + "     mean")
    for r in recipes:
        vals = [S[n].get(r, {}).get(key) for n in S]
        have = [v for v in vals if v is not None]
        print(f"{r:34s}" + "".join(f"{v:9.2f}" if v is not None else f"{'-':>9s}" for v in vals) + f"{sum(have) / len(have):9.3f}")

print("\nmade mug, by part: distance mm / angle degrees")
for r in recipes:
    m = S["mug"].get(r)
    if m: print(f"{r:34s}" + "".join(f"{k:>8s} {m[k]:.2f}/{m[k + '_turn']:.1f}" for k in ("body", "handle", "join")))
