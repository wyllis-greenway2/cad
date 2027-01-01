# cleanup-recipe

**Meant to learn** (the person: which cleanup, where, in what order and how much, so that any file cleans well): how the automatic
scan cleanup and the Sculpt brushes compare, alone and in sequence, on parts whose true surface is known.

Run (work files go to a folder outside the repository; needs numpy, scipy, opencv):

    python shapes.py make <dir>
    node run.mjs <dir> mug scan,auto,edges+fit+thin
    python shapes.py score <dir>
    python table.py <dir>

Parts: a made mug with a handle, L-bracket, steps, hexagonal prism, peg on a disc, a figure of balls and rods; made scan noise
(lumps and grain, about 0.37 mm). Brushes are laid by script over the whole surface at 40% strength, once or three times; `edges`
drags Clean edge along the true sharp edges; `thin` is Magic smooth on thin parts only. A script is not a careful hand.

**Learned (2027-01-01):**
- Mean over the six, distance from truth (mm) / typical triangle angle off (degrees): scan 0.37/17.6; automatic cleanup 0.16/1.0;
  best brush-only chain (`edges+fit*3+thin*3`) 0.26/5.1; Polish once 0.27/6.9.
- Brushes after the automatic cleanup change little (within 0.01 mm), except Polish, which makes it worse (0.21).
- Made mug by part: automatic: body 0.06 mm, handle 0.45 (the scan: 0.42), join 0.34. Magic x3 alone: handle 0.32, but run before or
  after the automatic cleanup the gain does not carry through (0.44 to 0.45). So the automatic cleanup needs its own handling of
  thin parts; no order of the existing two gives it.
- The automatic cleanup also raises the figure's worst distances (98 in 100 within 1.40 mm; scan 1.06).
- Clean edge helps where edges are ragged and walls are fair; on a scan lumpy all over it does little by itself (0.37 to 0.36).
- Limits: five of the six shapes are ones the automatic cleanup was tuned on (the mug is new); made noise is not camera noise; one
  real scan, looked at only, with no true surface to score against.
