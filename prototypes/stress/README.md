# stress: Mesh to CAD against shapes whose true surface is known

**Meant to learn:** on which kinds of shape does Mesh to CAD give CAD that is right and editable?

Run only when asked (a testing session for it): `python3 run.py OUTDIR [SEEDS]`, 18 families, 6 shapes each, about 15 minutes on 4 cores. Each shape (`shapes.ts`) is meshed, given mild scan noise, taken through the
app's own import, Mesh to CAD's first plan and the kernel, and the built solid is held against the true shape both ways (`score.ts`). **good:** one body, 95 % of it within 0.6 % of the size (0.6 mm at least),
no point more than four times that, not a skin. **rough:** 95 % within 1.8 % (1.5 mm at least). The limits are the AI's own, not reviewed. Synthetic shapes are cleaner than scans: the numbers are an upper bound.

**Learned, first run (2027-01-02):**

```
family                good rough other   what came out
cylinder-steps           6     0                               | 6x revolve
vase                     6     0                               | 6x revolve
block                    5     1                               | 6x prism
plate-with-holes         6     0                               | 6x prism
L-bracket                6     0                               | 6x prism
hex-prism                6     0                               | 6x prism
mug                      2     4                               | 6x revolve+1 sweep
two-handled-pot          5     1                               | 6x revolve+2 sweep
thick-thin-handle        1     3  2 stays-mesh                 | 4x revolve+1 sweep, 2x -
twisted-handle           0     0  6 stays-mesh                 | 6x -
boss-on-side             0     3  3 stays-mesh                 | 3x -, 3x loft
spout                    0     2  3 stays-mesh, 1 wrong        | 3x loft, 3x -
knob                     6     0                               | 6x revolve
block-with-pull          4     0  2 stays-mesh                 | 4x prism, 2x -
block-with-bosses        0     1  5 stays-mesh                 | 5x -, 1x loft
hollow-cup               6     0                               | 6x revolve
soft-pebble              0     6                               | 6x loft
tee-pipe                 0     1  1 wrong, 4 stays-mesh        | 4x -, 1x loft, 1x surfaces

total of 108 {'good': 59, 'rough': 22, 'stays-mesh': 25, 'wrong': 2}
```

Right where the part is one turned or pulled shape, and with handles in one plane. Fails where something joins at one end (boss, spout, tee), where attachments stand on a flat body (bosses), and where a handle
leaves its plane (0 of 6). A smooth pebble comes as a skin, as meant. Found: on several handled bodies the turned outline stops about 0.3 mm short of the axis, leaving a needle hole (worst point 25-33 mm).

**Second run (2027-01-02)**, after the needle hole was closed and pieces joined at one end are read (59 good before, 78 now):

```
family                good rough other   what came out
cylinder-steps           6     0                               | 6x revolve
vase                     6     0                               | 6x revolve
block                    5     1                               | 6x prism
plate-with-holes         6     0                               | 6x prism
L-bracket                6     0                               | 6x prism
hex-prism                6     0                               | 6x prism
mug                      6     0                               | 6x revolve+1 sweep
two-handled-pot          6     0                               | 6x revolve+2 sweep
thick-thin-handle        2     2  2 stays-mesh                 | 4x revolve+1 sweep, 2x -
twisted-handle           0     0  6 stays-mesh                 | 6x -
boss-on-side             6     0                               | 6x revolve+1 turn
spout                    3     2  1 stays-mesh                 | 5x revolve+1 turn, 1x -
knob                     6     0                               | 6x revolve
block-with-pull          4     0  2 stays-mesh                 | 4x prism, 2x -
block-with-bosses        0     1  5 stays-mesh                 | 5x -, 1x loft
hollow-cup               6     0                               | 6x revolve
soft-pebble              0     6                               | 6x loft
tee-pipe                 4     1  1 wrong                      | 4x revolve+1 turn, 1x loft, 1x surfaces

total of 108 {'good': 78, 'rough': 13, 'stays-mesh': 16, 'wrong': 1}
```

Left: handles that leave their plane or bend while joined at one end, attachments on a body that is not turned, and a handle whose thickness changes a lot.

**Third run (2027-01-02)**, with pieces standing proud of flat faces on pulled bodies read (86 good):

```
family                good rough other   what came out
cylinder-steps           6     0                               | 6x revolve
vase                     6     0                               | 6x revolve
block                    5     1                               | 6x prism
plate-with-holes         6     0                               | 6x prism
L-bracket                6     0                               | 6x prism
hex-prism                6     0                               | 6x prism
mug                      6     0                               | 6x revolve+1 sweep
two-handled-pot          6     0                               | 6x revolve+2 sweep
thick-thin-handle        2     2  2 stays-mesh                 | 4x revolve+1 sweep, 2x -
twisted-handle           0     0  6 stays-mesh                 | 6x -
boss-on-side             6     0                               | 6x revolve+1 turn
spout                    3     2  1 stays-mesh                 | 5x revolve+1 turn, 1x -
knob                     6     0                               | 6x revolve
block-with-pull          6     0                               | 4x prism, 2x prism+1 sweep
block-with-bosses        6     0                               | 6x prism+2 turn
hollow-cup               6     0                               | 6x revolve
soft-pebble              0     6                               | 6x loft
tee-pipe                 4     1  1 wrong                      | 4x revolve+1 turn, 1x loft, 1x surfaces

total of 108 {'good': 86, 'rough': 12, 'stays-mesh': 9, 'wrong': 1}
```

**After the readiness pass (2027-01-02).** 87 good:

```
family                good rough other   what came out
cylinder-steps           6     0                               | 6x revolve
vase                     6     0                               | 6x revolve
block                    5     1                               | 6x prism
plate-with-holes         6     0                               | 6x prism
L-bracket                6     0                               | 6x prism
hex-prism                6     0                               | 6x prism
mug                      6     0                               | 6x revolve+1 sweep
two-handled-pot          6     0                               | 6x revolve+2 sweep
thick-thin-handle        2     2  2 stays-mesh                 | 4x revolve+1 sweep, 2x -
twisted-handle           0     0  6 stays-mesh                 | 6x -
boss-on-side             6     0                               | 6x revolve+1 turn
spout                    3     2  1 stays-mesh                 | 5x revolve+1 turn, 1x -
knob                     6     0                               | 6x revolve
block-with-pull          6     0                               | 4x prism, 2x prism+1 sweep
block-with-bosses        6     0                               | 6x prism+2 turn
hollow-cup               6     0                               | 6x revolve
soft-pebble              0     6                               | 6x loft
tee-pipe                 5     1                               | 5x revolve+1 turn, 1x surfaces

total of 108 {'good': 87, 'rough': 12, 'stays-mesh': 9}
```

The same shapes as a poorer scan (`ROUGH=1`: about three times the grain and unevenness), 58 good, none wrong or broken:

```
family                good rough other   what came out
cylinder-steps           6     0                               | 6x revolve
vase                     5     1                               | 6x revolve
block                    5     1                               | 6x prism
plate-with-holes         4     2                               | 6x prism
L-bracket                5     1                               | 6x prism
hex-prism                3     3                               | 6x prism
mug                      5     0  1 stays-mesh                 | 5x revolve+1 sweep, 1x -
two-handled-pot          6     0                               | 6x revolve+2 sweep
thick-thin-handle        1     2  3 stays-mesh                 | 3x -, 3x revolve+1 sweep
twisted-handle           0     0  6 stays-mesh                 | 6x -
boss-on-side             3     2  1 stays-mesh                 | 3x revolve+1 turn, 2x loft, 1x -
spout                    4     0  2 stays-mesh                 | 4x revolve+1 turn, 2x -
knob                     2     4                               | 6x revolve
block-with-pull          1     5                               | 5x prism, 1x prism+1 sweep
block-with-bosses        3     3                               | 5x prism+2 turn, 1x prism
hollow-cup               5     1                               | 6x revolve
soft-pebble              0     6                               | 6x loft
tee-pipe                 0     3  3 stays-mesh                 | 3x -, 2x revolve+1 turn, 1x surfaces

total of 108 {'good': 58, 'rough': 34, 'stays-mesh': 16}
```

`page-check.mjs` takes STL files through the tool in the app itself (the Mesh to CAD button, Make CAD, Undo).

**Hard and damaged scans (2027-01-02), `run_scans.py DIR`** (every STL of a folder through import, Mesh to CAD, the kernel). On 24 harder YCB scans all import; 5 close (within 1% of size at p95), 5 rough (within 3%), 14 stay a mesh (wrench, wood blocks, two clamps, hammer, knife, Lego, padlock, plate, scissors, skillet, spoon, toy plane, glass-cleaner bottle). Damaged copies of the mug: small holes and inside out come out close; noise of 0.5 mm with lumps of 1 mm is refused by the kernel (said); an open bottom is refused at import; in metres it stays a mesh; with a second object only the larger is made (the window says so). No crash, hang or part in several bodies. The 108 made shapes after the same day's changes: 87, 12, 9 as before.
