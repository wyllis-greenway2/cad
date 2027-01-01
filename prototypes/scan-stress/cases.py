# The 150 cases, the same every time: python cases.py <work folder>  writes <work>/cases.json (and fetches the real objects).
import json
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

import parts

W = sys.argv[1] if len(sys.argv) > 1 else "."


def typical(rng):
    """An ordinary room, phone and hand: every case a little different."""
    a, e = rng.uniform(0, 6.28), rng.uniform(0.9, 1.35)
    return dict(
        focal=float(rng.uniform(1300, 1700)), dist=[float(rng.uniform(-0.02, 0.1)), float(rng.uniform(-0.18, 0.02))],
        shake=float(rng.uniform(0.8, 2.4)), blur=float(rng.uniform(0.25, 0.7)), noise=float(rng.uniform(1.5, 4.5)),
        light=float(rng.uniform(0.8, 1.12)), lamp=[float(np.cos(a) * np.cos(e)), float(np.sin(a) * np.cos(e)), float(-np.sin(e))],
        glare=float(rng.uniform(0, 0.3)), vignette=float(rng.uniform(0.1, 0.35)), jpeg=int(rng.integers(70, 95)),
        rolling=float(rng.uniform(0, 0.5)), drift=float(rng.uniform(0, 0.06)), warm=float(rng.uniform(-0.06, 0.1)),
        bent=float(rng.uniform(0, 3)))


# one thing made hard at a time, on parts that otherwise go well
FACTORS = {
    "dim": dict(light=0.35, noise=8.0, blur=0.9), "very noisy": dict(noise=14.0), "blurred": dict(blur=1.8, shake=3.5),
    "bent lens": dict(dist=[0.22, -0.45]), "rolling shutter": dict(rolling=2.0, shake=3.0), "focus hunting": dict(focus=3.5),
    "heavy compression": dict(jpeg=28), "strong glare": dict(glare=0.9), "flicker": dict(flicker=0.18, drift=0.15),
    "page curled": dict(bent=22.0), "corner torn": dict(torn=True, bent=6.0), "hand in view": dict(hand=True),
    "clutter": dict(clutter=True), "checked cloth": dict(table="cloth"), "white table": dict(table="white"),
    "dark table": dict(table="dark"), "faint print": dict(marks=0.25), "squared paper": dict(print="grid"),
    "few marks": dict(print="sparse"), "paper turned": dict(turntable=True), "low views only": dict(heights=[32, 22, 15]),
    "high views only": dict(heights=[75, 62, 50]), "half way round": dict(sweep=180), "one height": dict(heights=[40], frames=300),
    "quick filming": dict(frames=40), "lamp low": dict(lamp=[0.8, 0.4, -0.3]),
}

HARD = [("hair", 1), ("hair", 2), ("hair", 3), ("hair", 4), ("fuzz", 5), ("fuzz", 6), ("fuzz", 7), ("soft", 2), ("soft", 5), ("soft", 10),
        ("wire", 1), ("wire", 2), ("mirror", "mug"), ("mirror", "cylinder"), ("mirror", "lbracket"), ("glass", "cup"), ("glass", "vase"),
        ("black", "lbracket"), ("black", "figure"), ("white", "block"), ("white", "mug"), ("plain", "cylinder"), ("plain", "steps"), ("plain", "torus")]


def real_names(count):
    names = parts.gso_names(W + "/gso")
    order = np.random.default_rng(11).permutation(sorted(names))
    good = []

    def check(name):
        try:
            v = parts.gso_load(W + "/gso", name)[0]
        except Exception:
            return None
        size = np.ptp(v, axis=0)
        return str(name) if parts.fits(size) else None

    with ThreadPoolExecutor(6) as pool:
        for i in range(0, len(order), 24):
            good += [n for n in pool.map(check, order[i:i + 24]) if n]
            if len(good) >= count:
                break
    return good[:count]


def main():
    import os
    os.makedirs(W + "/gso", exist_ok=True)
    rng = np.random.default_rng(5)
    cases = []

    def add(what, how, group):
        cases.append(dict(what=what, how={**how, "seed": len(cases) + 1}, group=group))

    for name in real_names(66):
        add(["real", name], typical(rng), "real object")
    for i in range(34):
        add(["made", parts.MADE[i % len(parts.MADE)], 100 + i, "speckled"], typical(rng), "made shape")
    for kind, which in HARD:
        how = typical(rng)
        add(["hard", kind, which], how, "hard object")
    bases = [["made", "lbracket", 900, "speckled"], ["made", "mug", 901, "speckled"]]
    for k, (name, change) in enumerate(FACTORS.items()):
        add(bases[k % 2], {**typical(np.random.default_rng(77)), **change, "factor": name}, "hard filming")
    # three in every five are held back; every kind of case is on both sides
    for i, c in enumerate(cases):
        c["id"] = i
        c["set"] = "work" if i % 5 in (0, 2) or i == 66 else "held"  # (66 was looked at while fixing)
    for c in cases:  # held-back films are a little shorter, so that both the old and the new scan fit in a night
        if c["set"] == "held":
            c["how"].setdefault("frames", 100)
    json.dump(cases, open(W + "/cases.json", "w"), indent=0)
    print(len(cases), "cases;", sum(c["set"] == "work" for c in cases), "to work on")


main()
