# scan-judge (throwaway, `q_photo_to_cad`)

**Meant to learn:** can snapping by evidence invent fewer equalities than the Cleanup dial's distance rule, without missing more?

**The rule** (`judge.mjs`): each radius, centre, side and inset is measured with an error (from how rough the edge is and how much of it
there is; neighbouring pixels count as one reading). Values are made one only when each is measured well enough to matter and they differ
by no more than `k` errors. A radius counts only on a whole round or an arc between two straight sides. `k` is the dial.

```bash
node prototypes/scan-testset/run.mjs --judge --levels 2.5,4
```

**Learned, 2026-12-26** (invented / missed relations):

| | Working set (189) | Held-back set (231) |
|---|---|---|
| Old, Tidy | 69 / 595 | 76 / 1366 |
| Old, Designed | 203 / 570 | 275 / 1249 |
| New, k 2.5 | 10 / 831 | 8 / 1001 |
| New, k 4 | 27 / 655 | 27 / 738 |

- Far fewer invented. On the working set it misses more than the old rule; on the held-back set it misses fewer.
- **What k 4 adds over k 2.5** (held back): 263 true and 19 false. That band is what to ask the person about.
- Most misses are under tilt and shadow. No snapping rule mends a tilted picture.
- The quad's near-square sides are the main mistake at k 4.
- A first try forced a notch cut by glare to run smoothly into its neighbours and wrecked the outline; a join is now smoothed only where it
  already nearly is.

**Not a replacement yet:** it does not straighten flat arcs or join arcs into one circle, has no symmetry or repeats, and its three
error constants were picked once, on made-up pictures. The held-back set has now been run once; nothing was changed afterwards.
