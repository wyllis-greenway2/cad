# Area `first`: second tester's verification

Scripts, logs and screenshots: `/tmp/claude-0/s/782312896254/scratchpad/t/first/verify/` (fresh page each, 1280x800, headless Chromium).
Nothing in the repository was edited; no test suite was run. Proposed repairs are NOT applied.

| id | verdict | class | severity |
|---|---|---|---|
| first-01 | confirmed | fix-obvious | broken |
| first-02 (a) Home on an empty model | confirmed | fix-obvious | broken |
| first-02 (b) game mode flies into a void | not-reproduced (1 try) | - | - |
| first-03 | confirmed ((a) re-run; (b),(c) by the code) | fix-obvious (wording a product choice) | broken |
| first-04 | not-retested | larger-work | confusing |
| first-05 | not-retested | owner-decision | confusing |
| first-06 | confirmed | owner-decision | confusing |
| first-07 | confirmed | fix-obvious | confusing |
| first-08 | not-retested (outside-tutorial half seen) | owner-decision | confusing |
| first-09 | not-retested | larger-work | confusing |
| first-10 | not-retested | larger-work | confusing |
| first-11 | not-retested | fix-obvious (text; needs locales) | cosmetic |
| first-12 | not-retested | owner-decision | confusing |
| first-13 | not-retested (first tester's picture is plain) | fix-obvious | cosmetic |
| first-14 | confirmed (flag) | owner-decision | confusing |
| first-15 | not-retested | owner-decision | confusing |
| first-16 | confirmed, and worse than written | fix-obvious ("abc"); wording needs locales | wrong-result (unread input) / confusing |
| first-17 | not-retested | owner-decision | confusing |
| first-18 | not-retested (first half seen in v1) | owner-decision | cosmetic |
| first-19 | not-retested | mixed, small | cosmetic |

---

## first-01  A press on the progress mark changes what is learned. CONFIRMED, fix-obvious
Run: `verify/v1.mjs undo` (log `v1-undo.log`, pictures `v1-undo-a.png`, `v1-undo-b.png`). I pressed and released the mark with NO movement at all.
- Before: `learned=orbit,pan,zoom,plane,undo,redo`, card "Draw a circle, step 4", tip under the mark "Next: Make it a solid".
- After: `learned=orbit,pan,zoom,game,plane,circle`, card "Turn the view into 3D" (the solid lesson). Undo and redo un-learned, game and circle marked learned though never finished.
- It does not need Ctrl+Z: any lesson learned out of course order does it (in my run `plane` was learned while `game` was not).

Cause: `app/src/learn.ts:1062` places the mark at `learnedCount(progress, lessons)` (how many are learned, `interaction/guide/progress.ts:50`), but `ui/guide.ts:329-332` (`markAt`) reads the pressed x back as an index and `learn.ts:364-366` calls `setMark(progress, list(), k)`, which makes "the first k in course order" the learned set (`progress.ts:95-101`). `did()` (`progress.ts:54`) learns a lesson out of order on purpose, so count and prefix disagree and a press where the mark stands rewrites the record.

Intent: `dec_learn_guide` rule 5 ("its fill the ones learned. Dragged to a mark, the lessons before it are learned and the rest are not") and `in_2626` (pressing the bar sets the lesson's model up again). Neither asks that a press where the mark stands changes what is learned; the two sentences of rule 5 simply disagree when the learned set is not a prefix.

Proposed repair (`app/src/learn.ts`, the `mark` handler at :364):
```diff
       mark: (k) => {
         resetRun();
-        progress = setMark(progress, list(), k);
-        const rq = list()[Math.round(k)];
+        // pressed where the mark stands: nothing is learned or forgotten (the mark is a count, and lessons are learned out of order); the lesson on show is set up again
+        const same = Math.round(k) === learnedCount(progress, list());
+        if (!same) progress = setMark(progress, list(), k);
+        const rq = same ? list().find((q) => !progress.learned.includes(q.id) && !progress.skipped.includes(q.id)) : list()[Math.round(k)];
```
Left for the owner: a real drag still means "the first k in course order", so one notch left of a mark that counts out-of-order lessons still swaps lessons, and the tip at the mark still names `names[count]`. Making the line honest (for example the mark at the first unlearned lesson) is a design choice.
Tests: `app/test/guidegame.test.ts` imports `progress.ts` (`did`, `enter`, `fresh`, `isLearned`, `pick`) but not `setMark`; nothing tests `learn.ts`'s `mark`. No assertion changes.

## first-02  Home does nothing on an empty model. (a) CONFIRMED, fix-obvious. (b) not reproduced
(a) `verify/v3.mjs`, `v3b.mjs`: four middle drags put `camera.target` at [-129.56, 245.00, -149.42]; the page is white. Home: target unchanged. The XYZ buttons (opened in `v3b`) offer Look along X/Y/Z, Undo, Redo, Light: no reset. Z shows a grid, target still [-129.56, 245.00, -149.42].
Cause: `app/src/interaction/control/viewing.ts:177-180` `doFitAll` returns the state untouched when `fitBounds` is null (an empty model, `interaction/lastseen.ts:49`), and the Home key is bound to `fitAll` only (`shared/settings.ts:97`); the `home` intent has no key. The Reset camera button is offered only when there are things and none is in view (`lastseen.ts:97-100`; pinned by `test/resetview.test.ts:55` "an empty model offers no reset").
Intent: `in_2691` question 25 made Home "zoom to fit"; nothing says it should do nothing with nothing to fit. The tutorial itself says "Press Home".
Proposed repair (`viewing.ts`):
```diff
 export function doFitAll(s: AppState, env: Env): AppState {
   const b = fitBounds(sceneOf(s.session));
-  return b ? animateTo(s, frame(s.cam, b.centre, b.radius), env.now) : s;
+  return b ? animateTo(s, frame(s.cam, b.centre, b.radius), env.now) : doHome(s, env); // (nothing to fit: the origin and its planes come back)
 }
```
(`doHome` is the const on the next line; it is only called at run time, as `doResetView` already does.) The double middle click is `fitAll` too, so it gains the same way back.
Tests: `test/resetview.test.ts` (resetView only), `test/presets.test.ts:126,145` and `test/preferences.test.ts:183,187` (key maps only). No assertion reads `fitAll` on an empty model: nothing to change.

(b) `verify/v2b.mjs`: Space held, arrows, W A S D 0.6 s each: the lesson went Fly -> "Let go of Space"; on release the camera was back exactly where it was before game mode (target [-0.2454,-3.9552,-1.48] before and after), `game` learned, card "Choose a plane", origin on screen. No void. The first tester saw the void once; with the same key timings game mode sometimes does not even register on this loaded machine ("Game mode ended. Hold Space down", my `v1` run), so I read (b) as a timing artefact of the harness until someone sees it by hand. With the repair of (a) Home would be the way back in any case.

## first-03  "Bring the part into view" with the part in full view. CONFIRMED, fix-obvious (better words are the owner's)
(a) `verify/v2.mjs overlap` (game lesson put away with its X): rectangle (600,380)-(690,440), circle centre (700,450) rim (760,450), Exit: card "Bring the part into view ... Press Home", circle and rectangle in the middle of the window (`verify/v2-overlap-home.png`); Home changes nothing on the card. Snapshot: `hist 2`, learned `orbit,pan,zoom,plane,circle`.
Cause: the step "Pick the circle" points at `{ region: true }`, which `app/src/learn.ts:671-682` resolves only for a drawn face that is a whole disc (`q.disk`); a circle cut by a rectangle has none, so `canShow` (`learn.ts:555`) is false and `pick` finds nothing. `interaction/guide/notice.ts:38-44` then says "hidden"/"hiddenEmpty" whenever a step's `when` holds, without knowing whether the target is off screen or does not exist. (b) and (c) of the finding are the same two lines (not re-run).
Intent: `dec_guide_never_silent` (`in_3028`): the notice "says what is wrong and the way back, from the facts only". A false reason contradicts it.
Proposed repair (no new text; two files):
`app/src/interaction/guide/notice.ts`
```diff
-export function noticeFor(f: Facts, env: Env, left: readonly Sequence[], order: readonly string[]): Lesson | null {
+export function noticeFor(f: Facts, env: Env, left: readonly Sequence[], order: readonly string[], there: (l: Lesson) => boolean = () => true): Lesson | null {
   const next = ...
+  const away = next.steps.some((s) => s.when(f) && there(s)); // (the step's part exists and is only out of sight; a part that is not there at all is not "bring it into view")
 ...
-  if (next.steps.some((s) => s.when(f)) && f.bodies === 0 && f.circles === 0)
+  if (away && f.bodies === 0 && f.circles === 0)
     return make("hiddenEmpty", ...
-  if (next.steps.some((s) => s.when(f)))
+  if (away)
     return make("hidden", ...
```
`app/src/learn.ts:1134`: pass a fifth argument `(l) => !l.target?.length || l.target.some((t) => resolveRaw(t).length > 0)` (the target before the in-view filter of `resolve`, :788).
Then (a) and (c) fall to "This lesson cannot go on from here: take back a step with Ctrl + Z, or drag the mark of the bar" (true), (b) to "Click Sketches" and then "The sketch is gone from this list" (true). Whether the lesson should rather accept a cut circle, or say "this lesson needs one plain circle", is a wording and design choice with new text in every locale.
Tests: nothing in `app/test` calls `noticeFor` (grep); no assertion changes.

## first-06  After a reload the page opens empty. CONFIRMED, owner-decision
`verify/v6.mjs`: Box 20 (volume 8000), 8 s, reload: `history.count` 0 and no message at 2, 6 and 15 s; Open > Recents lists "Project 2027-01-01 05:14, 1 step, 1 min ago". Nothing lost.
As decided: `dec_save_on_every_edit` (accepted, `in_2574`/`in_2575`) item 3 and `in_2730` (`app/src/main.ts:4241-4254`: the kept copy "is let go with no question" when the project store has it; `projectsHint` speaks only of projects older than 3 days not saved to a file). Whether a reload should reopen the last project, or say one line about where it is, is the owner's choice; I agree with the first tester that it reads as data loss.

## first-07  Sketch of a linked body deleted: the message names ways out that do not exist. CONFIRMED, fix-obvious
`verify/v7.mjs` (outside the tutorial): circle, E, 10, Enter (volume 1009.99), "Link to sketch", History > Sketches, delete twice. Second delete: message "Extrude 10 mm has lost a line of its sketch: open the sketch and draw it again there, Unlink the body, or undo"; list "No sketches", Bodies "No bodies", `kernel.volume` null, `errors {"s_002":"a part of this step is gone"}`. Ctrl+Z brings all back (volume 1009.99).
Cause: `app/src/interaction/session.ts:481-483`: `lostALine` is true as soon as any line of a linked extrusion's figure is lost, and the sentence is fixed; it does not tell one line lost (the sketch is still there: the advice is right, `relinkline.ts`) from the whole figure deleted with its sketch.
Intent: no decision asks for this sentence here (`dec_sketch_body_link` gives the link its words, not this one).
Proposed repair (`session.ts:483`):
```diff
-... const lost = lostRefs(scene); return figureRefs(st).some((r) => lost.has(r)); };
+... const lost = lostRefs(scene), refs = figureRefs(st); return refs.some((r) => lost.has(r)) && !refs.every((r) => lost.has(r)); }; // (the whole figure gone: there is no sketch to draw the line again in, so the plain sentence with undo is said)
```
The whole-figure case then says "Extrude 10 mm cannot be made any more: a part of this step is gone; undo takes the change back" (existing text). Side effect to weigh: a lone circle deleted inside a sketch that still exists also gets the plain sentence.
Tests: `app/test/relinkline.test.ts:49` asserts `/has lost a line of its sketch/` after ONE of four lines is dropped: still true. No change.

## first-14  Usage notice. CONFIRMED (flag), owner-decision
`verify/v6.mjs`: `localStorage cad.usageNoticed` is "1" at first load with nothing touched, notice on screen. On by default with a first-run notice is `dec_feedback_and_friction` (accepted; "On by default, with a switch in Settings; a first-run notice says it is on"; its wording is listed as open there, and the terms are on `q_legal_review_before_launch`). When the notice counts as read is a detail for the owner.

## first-16  Ready-made solids: unread input taken silently; "above 0" is false. CONFIRMED, fix-obvious for the unread input
`verify/v16.mjs`, Box, Width | Depth | Height typed, Create:
- `abc | 10 | 10`: no message, a box is made: volume 2000, bbox 20 x 10 x 10 (the 20 is the start size). CONFIRMED: unread text becomes 20 mm silently.
- `-5 | 10 | 10`: +500 (5 x 10 x 10), no message (the sign is dropped).
- `0.0001`, `0.001` and also `0.01 | 10 | 10`: refused with "every size must be above 0". 0.01 mm is above 0: the real limit is 0.05 mm.
Cause: `app/src/interaction/control/solids.ts:28-33` (`typed` returns null for text that does not read, and `?? reached(...)`/`?? START` puts the start size in its place; `Math.abs` drops the sign); `app/src/operation/solidshapes.ts:32` refuses under 0.05 with the words "above 0".
Intent: none found for either; the size bubbles refuse unread text where it is typed (`ui/bubbles.ts:324`, `in_2578`).
Proposed repair for the unread input (`solids.ts`, `makeSolid`, before `sizesOf`; the sentence is the one `bubbles.ts:324` already uses, so it is registered in the locales; `typedLength` is already imported there):
```diff
   if (!pl) return s;
+  const st = t.solid!, unread = st.typed.some((text, i) => { if (!text) return false; const role = SOLIDS[st.shape].fields[i]!.role, n = role === "sides" || role === "detail" ? Number(text) : typedLength(text); return n === null || !Number.isFinite(n); });
+  if (unread) return { ...s, session: { ...s.session, message: "not a number: use digits, a point or comma, + - * / and brackets, and mm cm m in" } };
   const sizes = sizesOf(pl, t), why = solidProblem(t.solid!.shape, sizes);
```
The false "above 0" needs a new sentence ("every size must be at least 0.05 mm") in `en.ts:7196` and every locale, so it is a text change for the owner's wording pass, not part of the contained repair. Negative sizes, empty fields with no default shown, 1e9 and two solids on one spot are product choices.
Tests: nothing in `app/test` imports `control/solids.ts` or `solidshapes.ts` or asserts "every size must be above 0" (grep). No assertion changes.

## Not re-run
- first-04 (ghost pointer over its target): larger-work; the ghost goes to the target's exact place by design (`dec_learn_guide`: "always with an exact place to go to"), an offset needs design.
- first-05 (empty page says nothing; ring without words): owner-decision (`in_2106` for the ring).
- first-08 (tutorial body linked, own first body not): owner-decision. "default not linked" and both sentences are the owner's own (`dec_sketch_body_link`, `in_2862`); outside the tutorial I saw "independent" + [Link to sketch] as decided (`v7`). Why the practice part is linked is worth one question to the owner.
- first-09 (eye shown only on hover), first-10 (ghost on the body for "an empty spot"; seen once): larger-work, small.
- first-11 (words): text fixes, each needs the locales; "Click a pane" (`en.ts:558`) is a plain typo.
- first-12 (game mode fourth), first-17 (history lesson 20 steps): owner-decision (course design).
- first-13 (language card's title under the Tutorial chip): the first tester's `b4.png` shows it plainly. Cause: the card is centred at `top:36%` (`ui/guide.ts:373`) and with the language list is about 540 px high, so at 800 px its head is at about 17 px, under the chip (z 1003 against 16); the rule that keeps it below the bar applies only to `(max-height:700px)` (`guide.ts:275`). Repair: raise that query's limit to `(max-height:900px)` in `guide.ts:275` (one token; to be looked at in a page at 800 and 900 px).
- first-15 (Support): attachments on by default is decided (`dec_feedback_and_friction` point 5: "each a visible choice, on by default"); no address is known work. The third row cut off is a small layout defect.
- first-18: undo and redo learned by the first Ctrl+Z / Ctrl+Y is as written (`progress.ts:53` "the person knows it, so it never comes"); seen in my `v1` run. Owner-decision.
- first-19: small cosmetics, not re-run.

## Summary
Confirmed and repairable in a few lines each: first-01, first-02(a), first-03, first-07, first-16 (unread input). All five repairs touch code with no unit-test assertion on the changed behaviour. first-02(b) was not reproduced. first-06 and first-14 are real but as decided.
