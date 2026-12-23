# Trial of permanent face ids on the saved parts (`dec_trial_permanent_ids`, `in_3199`)

**Meant to learn:** on real saved parts, how often ids carried by the kernel's own record agree with the names the app uses today, how often they do not, and which faces and references ids alone would break.

**Run** (from the repository root; Node 22.18 or later):

    node prototypes/face-ids/trial/run.mjs --check-off --out /tmp/ids.jsonl [name filter ...]

Each saved part in `app/test/fixtures/` is opened in its own process by the app's own path (`openSession`, then the kernel's `compile` of the shown graph) with `PERMID=1`. `--check-off` opens it again with the switch off and compares the face names. `--timeout` is seconds per file (90). The shadow namer is `app/src/compiler/kernel/occt/permid.mjs`.

**The full measurements** (all parts, the unchanged code beside it, two edits, references; about 40 minutes with 4 jobs) are `measure.mjs`, see its head; the results are in `docs/reviews/permanent_id_trial_2026-12-23.md`.

**Counts** of `run.mjs` are faces, summed over every step of the final graph:

| Column | Meaning |
|---|---|
| carried | the face has ids by the kernel's record (or is unchanged) |
| bornRole | new face, id from the role name the app gives it |
| noBirthRule | new face with only a rank name, or named by position with no record |
| merged | holds more than one id |
| shared | holds an id another face also holds (a split, or the halves of a round face) |
| agree / differ | the name is an old one, and the face that had it shares / shares no id with this one |
| nameOnly | the name was kept, but no record carries an id to the face |
| idOnly | ids were carried, but the name is new or unknown to the step's inputs |
| copy | a repeat's copy, carried by face order with an instance key |

`refs` looks up, in each step's input body, the face names the step holds: found as one face by id, as several, holding merged ids, holding an id with no birth rule, or not found. `unstable` lists steps whose ids differ between the first build and a build with the caches cleared.

**Not covered:** sketch attachments and relations to body edges and corners (named by coordinates); edges and vertices as ids; faces rebuilt by sewing (a gear's chamfered body, `combine` along an axis); a pulled or replaced face taking the old face's id; suppressed, failed and undone steps; any edit of a part (the parts are replayed as saved).

**Learned (2026-12-23, 147 parts: 129 with a body, 17 without, 1 does not open with the switch on or off):** of 32442 faces over all steps, 23197 agree with the name, 9 differ (two parts), 1254 keep a name that no record carries an id to (1174 of them one sewing step in `wheel-notch-in_922`; the rest pushed or replaced faces), 2172 new faces have no birth rule. Of 173 face references held by steps, 171 find one face by id, 2 find two, 30 rest on an id with no birth rule. On `hollow-pockets` and `hollow-thin-in_2297` the rank names change with the kernel's memory layout alone, switch off (seen by creating a few unused points before opening), so names and ids there cannot be compared between runs.
