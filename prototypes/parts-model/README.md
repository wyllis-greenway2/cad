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
