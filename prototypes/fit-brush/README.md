# Fit brush (`in_3987`)

A brush that fits a flat, cylinder, ball or curved sheet (a cubic) to what is under it and pulls the points onto it, so bumps go without the
shrinking of averaging. Run from the repository's top folder, then open http://127.0.0.1:8123/prototypes/fit-brush/ and open a scan's
`model.stl` (`prototypes/scan-fresh/capture/captures/<scan>/work/model.stl`):

    python3 -m http.server --bind 127.0.0.1 8123

**Meant to learn:** whether such a brush cleans a scan better than Smooth does; which surfaces and settings are wanted.

**Learned so far (Node only, the page not yet opened):** on 400 noisy points (about 0.3 mm) Auto names a flat, cylinder, ball and saddle
rightly; radii of the short arcs come out low (30 as 28.3, 25 as 22.9). On the second mug scan (24,628 points) 10 mm dabs at strength 0.5
take about 6 ms each and move points at most 1.2 mm; `sheet` was picked most. Whether it looks better is for the person to say.

## Ridge mode (`in_4006`)

Shape **Ridge**: one drag along a ridge or groove, worked on release (`ridge.js`). Each side is fitted as its own sheet, leaving out the crest, and
the spine is where the two cross; **Roundness** makes the meeting a soft one of about that height.

**Meant to learn:** whether a crest of bumps becomes one clean edge; whether the same thing serves smooth joins.

**Learned so far (Node only, the page not opened):** a made-up ridge with a row of spikes: crest height 8.23 ± 0.71 to 8.07 ± 0.05 (true 8).
A quarter of the mug's rim, a sawtooth of triangles, became one crisp edge (887 points, at most 1.3 mm), with a few folded slivers on it.
Roundness above 0, grooves and the handle's join: not tried.

## Smooth form (`in_4013`)

`form.js`: each point is drawn onto a cubic patch fitted to the points round it, pass after pass; a sharp edge is left alone. On the page as
the shape **Smooth form** (under the brush) and as a button for the whole model.

**Meant to learn:** whether a scan can be smoothed all over, or under a brush, without shrinking or losing its edges.

**Learned so far (Node only, the page not opened):** a noisy ball of radius 30: bumps 0.233 mm to 0.093 after one pass, 0.041 after five, radius
30.001; plain averaging (100 rounds) reached 0.062 but shrank it to 28.95. The mug scan, five passes over the whole (about 2.5 s each): the
grain is gone, the rim stays sharp (and ragged, which is Ridge's), volume 560.0 to 560.2 cm3; broad lumps, wider than the 5 mm patch, stay.

## Adaptive range (`in_4016`)

`adaptive.js`: each point takes the widest patch (3 to 13 mm) that still lies close to the surface round it; nothing ends further than **Keep
within** from the scan. On the page: **Adaptive smooth: whole model**.

**Meant to learn:** whether one press gets a freeform scan clean, and whether a person can reach a perfect mug.

**Learned so far (Node only, the page not opened), on the person's mug:** 40 s; median move 0.07 mm, volume 555.9 to 556.4 cm3. Grain and lumps
on the body gone, then Ridge round the rim in six pieces gave a crisp edge. Not perfect: nicks stay along the handle's edges (they are read as
sharp edges and left), a dent under the top join, dark flecks on the rim, and the mug is solid.

## Surface tension (`in_4019`)

`tension.js`: the facings of the triangles are run into one another and the points moved to suit, points slid apart evenly, volume put back each
round. No edge is spared. On the page: the **Surface tension (liquid)** shape, a brush.

**Meant to learn:** whether a flow like a liquid's skin can make the scanned handle clean.

**Learned (Node only, the page not opened):** over the handle and joins, 5 s: the nicks and the dent beside the top join are gone, volume the
same. The handle's section turns rounder: about 16 mm wide became 13.5, 6 mm thick became 6.7. A small pit stays at one side of the top join,
and the join blends more softly.

## Polish (`in_4023`)

`polish.js`: the mean curvature is taken, its waves shorter than a set length (20 mm) are taken out, and the points moved along their facing to
bend that way, at most 0.6 mm. Sharp edges stay and nothing is read across them. On the page: the **Polish** shape, **Polish: whole model**,
and **Zebra stripes**.

**Meant to learn:** whether brushing can bring a scanned part to good zebra stripes.

**Learned (Node only, the page not opened):** on the mug after the other tools, whole model, 2 s: the body's stripes go from wobbling to nearly
straight. Beside the handle joins they still zigzag, at 35 mm and 1 mm too, and that setting moves the body more than wanted.

## Rebuild a join (`in_4026`)

`join.js`: the painted points are thrown away and solved for again from the two rings round them (the same slope carried across), and
`order` 3 carries the bend too. On the page: **Rebuild a join (paint it)**.

**Meant to learn:** whether a lumpy join can be replaced by a clean blend.

**Learned (Node only, the page not opened), both joins of the mug, under 1 s:** seen from the side the kinks in the join's outline are gone and
it sweeps into the body. From the front the stripes are still ragged, much of it from stretched triangles there, and a hollow stays on each
side of the top join in every version tried (the mesh has no stray tunnel). Order 3 moved points up to 4 mm and left creased triangles, so
the page uses order 2. Making the triangles even first is the likely next step, not tried.

## Even triangles (`in_4027`)

`remesh.js`: in the painted area long edges split, short ones merged, diagonals swapped, points spread, to the size of the triangles round it.
The page's **Rebuild a join** now does this and then rebuilds.

**Learned (Node only, the page not opened):** both joins, under 1 s, the mesh still closed, volume the same. Stretched triangles there (longest
side over 2.5 times the shortest) 23 to 0. Even then rebuilt gives the cleanest joins so far, seen from the side and the front. The stripes are
still a little jagged, the body stripes above the top join (outside the area) still zigzag, and the two hollows stay.

## Magic tool (`in_4037`)

`magic.js`, on the page **Magic: whole model**: triangles made even, thin parts run out as by surface tension, long sharp lines found (none on
thin parts) and drawn smooth, thickness of thin parts evened, the skin solved for, then Polish.

**Meant to learn:** whether one press with no choosing can match the five tools.

**Learned (Node only, the page not opened), on the raw scan of the mug, about 10 s:** the body's stripes are close to the five-tool result and
the handle nearly clean; the mesh stays closed. Worse than five tools at the rim near the handle, which is torn, and a few specks are left.
The even-thickness step has **not** been shown to help: the jitter measured did not fall. Dead ends: a solver for the change of bending stopped
long before finishing; sharp lines held on the handle pinned the scan's nicks in place.

**The torn rim (`in_4039`):** making the triangles even rounds a sharp rim into two half-bends, and the 50 degrees asked of a line then found
only about half of the rim. Now 35 degrees, and thin parts are left out before a line's length is asked (so no stubs are held on the handle).
Rim clean all round in renders, stripes on the mug as smooth as after five tools or smoother; a speck by the handle and a slight ridge at its
top remain. Tried on this one mug only.
