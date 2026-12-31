# A model put together from parts, each shaped by both pictures

**To learn:** is it better than carving one block (the app's Cross Impression) to make the model of parts (head, legs, paws, base), each given its
outline in the side picture and its width from the front picture, then each picture's detail laid on; and the face's surface taken from the
front picture's Impression, its depth set by two points marked in both pictures (nose tip, ear)?

**Learned (2026-12-31, a sphinx and a seated statue):** yes, by a wide margin: legs and hands stand free and round, paws have toes, the faces
have eyes, noses and lips. **The catch:** every part outline and mark here was placed by hand (by the AI, reading gridded pictures), about twenty
a model, with numbers then tuned by eye. Nothing finds the parts by itself. In the app the person would have to mark them, or a part finder be
made. Rough still: the chin's edge, the backs no picture shows, the thin ledges at joins. The two sphinx pictures also do not agree in height
(one crops the base), which marked points put right and the app's whole-height matching does not.

`python sphinx.py` (numpy, opencv, scipy, scikit-image), run beside `sphinx.job.json`: the app's job for its worker, typed arrays as `{t, d}`.
The pictures and jobs are not kept here.

**Also tried: the face found by the machine** (`edges.py`, then `face.py`): between the front picture's inner edges, the app's front cut was
replaced by the front Impression, never deeper than the side picture's first inner edge. It finds the face's sides without marking. Learned: the
cheeks come out a little fuller (head width at cheek height 35 to 39 mm), the face stays far softer than the parts version, and smoothing is not
the reason. The rows the face spans ran on into the chest.

## Two whole Impressions, fitted (`pieces.py`, `fit.py`; the human's idea, 2026-12-31)

Each picture's Impression is made alone as a whole surface, its depth placed row by row on the other picture's outline (smoothly, or it
stripes). Then one solid: inside both outlines, the front piece cutting the front, the side piece cutting the flanks behind it.
**Learned:** the best result yet with **nothing marked by hand**: the face is near the flat Impression's quality, paws, ribs, tail and the
base's carving are kept. Cutting each picture's whole depth at once, at full picture resolution, is what the app's carving loses.
**Open:** the mm per step of each reading (110 front, 70 side) and the joining margins were set by eye on this one sphinx; a thin ridge where
the pieces meet; legs are not free of the body; the back, which no picture shows, is plain.

**Lining the pictures up** (`align.py`): the two sphinx pictures show different totals of height (the front one crops the base), so matching
by total height is wrong. Matching their level edges finds the side scale 0.932 where marks give 0.954, but the match is weak (0.48, others
0.47): good enough to suggest, not to apply unasked.
