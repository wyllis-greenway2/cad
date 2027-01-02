# Fixes, group `tutorial` (findings first-01, first-02, first-03, first-11, first-13)

Working copy: `/tmp/claude-0/s/782312896254/scratchpad/fix` (nothing committed). Go-ahead: `in_4151`, cited in a short comment at each repair.
Checks run: `npm run typecheck` (clean, tests included in the compile), `python3 tools/check_i18n.py` (OK; no text a person reads was added or changed, so `check_words` had nothing to read), and targeted looks in the real page at port 5174 (scripts, logs and pictures in `/tmp/claude-0/s/782312896254/scratchpad/t/fixes/tutorial/`). No test suite was run. The whole diff is also in `/tmp/claude-0/s/782312896254/scratchpad/t/fixes/tutorial/tutorial.diff` (lines below are cut at 900 characters).

Files changed: `app/src/learn.ts`, `app/src/interaction/guide/progress.ts`, `app/src/interaction/guide/notice.ts`, `app/src/interaction/control/viewing.ts`, `app/src/ui/guide.ts`, `app/test/guidegame.test.ts`, `app/test/resetview.test.ts`.

## first-01: FIXED
**What was wrong:** pressing the round mark of the tutorial's progress line without moving it could un-learn lessons and mark others as learned (whenever a lesson had been learned out of course order: Ctrl+Z pressed early, or a lesson put away with its X).
**Cause:** the mark is drawn at "how many lessons are learned", but a press was read as "the first k lessons of the course are the learned ones" (`setMark`).
**Changed:** `progress.ts`: new `markStands(p, seqs, k)` (true when k is where the mark stands and the learned lessons are not simply the first k). `learn.ts`, the bar's `mark` handler: when `markStands`, the record of what is learned is left alone and the lesson on show is set up again (what a press on the bar does already, `in_2626`); otherwise exactly as before. A press with lessons learned in order is unchanged.
**Checked (page, `v1.mjs undo`, `v1.log`):** before the press `learned=orbit,pan,zoom,plane,undo,redo`; after press and release with no movement `learned=orbit,pan,zoom,plane,undo,redo` (was `orbit,pan,zoom,game,plane,circle`). The lesson's model is made again (history 1 to 0), as a press on the bar always did. Neighbour (`n1.mjs`): with game mode put away and the circle learned, a press in place keeps `learned=orbit,pan,zoom,plane,circle` and shows the solid lesson from its start.
**Tests (not run):** `app/test/guidegame.test.ts`, "[in_4151] the bar's mark pressed where it stands ...".
**Left for the owner:** a real drag still means "the first k in course order", so one notch left of a mark that counts out-of-order lessons still swaps lessons, and the tip under the mark still names lesson number `count` ("Next: Make it a solid" while the card is on the circle). Making the line itself honest (for example the mark at the first unlearned lesson) is a design choice about `dec_learn_guide` rule 5.

## first-02: (a) FIXED; (b) not reproduced by the second tester, nothing changed for it
**What was wrong:** on an empty model, after panning away, the Home key (and the double middle click) did nothing, so the origin could not be brought back without a reload.
**Changed:** `viewing.ts` `doFitAll`: with nothing to fit it now does what the Home view does (`doHome`: the origin, from the home direction) instead of returning unchanged.
**Checked (page, `v3.mjs`, `n2.mjs`):** empty model, four middle drags: target [-129.56, 245.00, -149.42]; Home: target [0,0,0], az 0.79, el 0.5, dist 120. Double middle click on an empty model after a pan and an orbit: the same home view. With the demo box panned away, Home still fits the box (target [0,0,10], dist 93.2). In the tutorial (`n1.mjs`): view lost on the empty model, Home, the card "Choose a plane" is back.
**Side effects to know:** (1) unlike a fit, this also turns the view to the home direction (there is nothing to keep looking at). (2) `fitAll` is also what the page sends when a file with no view of its own is opened (`main.ts` about :1252): an empty file opened that way now shows the home view instead of keeping the camera where it was. Both read as wanted, but they are changes.
**Tests (not run):** `app/test/resetview.test.ts`, "Home (zoom to fit) with nothing to fit brings the origin back; with a body it still fits the body". The existing "an empty model offers no reset" (the Reset camera button) is untouched and still true.

## first-03: FIXED in part (the false sentence is gone for (a) and, by the code, (b)); the better sentence is left for the owner
**What was wrong:** the tutorial said "Bring the part into view" / "Bring the origin into view" while the part was in plain view; the real reason was that the thing the step points at did not exist (a circle cut by a rectangle is no plain circle; a row of a list that is gone).
**The proposed patch was NOT taken as written:** it asked "does the target resolve to anything before the in-view filter" (`resolveRaw`), but `resolveRaw` itself returns nothing for parts that are only out of the picture (a world pane flown off the screen, `in_3068`; anything behind the eye). With that patch the true "Bring the origin into view" would have been lost and replaced by "This lesson cannot go on from here".
**Changed instead (narrow):** `notice.ts` `noticeFor` takes a fifth, optional argument `there(step)` (default: always true, so other callers and the old behaviour stand) and says "hidden"/"hiddenEmpty" only for a step whose target is there. `learn.ts` passes `there`: a target of the page (a button, a ring item, a row) is there only if it is on the page; the drawn-circle target (`region`) only if a plain disc exists; every other part of the model counts as there, as before.
**Checked (page, `v2.mjs overlap`, `v2.log`):** rectangle (600,380)-(690,440), circle (700,450)-(760,450), Exit: the card is now "This lesson cannot go on from here: Take back a step with Ctrl + Z, or drag the mark of the bar to pick a lesson up again" (was "Bring the part into view ... Press Home"); Home leaves it. Neighbours (`n1.mjs`): a plain circle, Exit: the lesson goes on ("Pull it into a solid"); that circle panned out of the window: "Bring the part into view ... Press Home" still comes, and Home brings the lesson back. (b) and (c) of the finding were not re-run; by the code (b) now falls to "Click Sketches" (the step's row is not on the page); (c) is unchanged if its step points at a part of the body.
**Tests (not run):** `app/test/guidegame.test.ts`, "[in_4151] \"Bring the part into view\" is said only of a part that is there".
**Left for the owner:** (1) what the lesson should do with a circle cut by another figure: accept it, or say "this lesson needs one plain circle" (new text in 21 languages; the first tester notes that clicking inside the cut circle does go on, and then leads to (c)). "This lesson cannot go on from here" is true but not yet helpful. (2) (c), the same false sentence over a notched solid: telling "not there" from "out of sight" for the body's parts needs `resolveRaw` (230 lines) to say which it is; too large for an on-the-spot fix. (3) Seen on the way, not touched: with the world panes panned out of sight on an empty model the tutorial passes over "Choose a plane" and shows "Open the circle menu" (first-02 (b) says the same).

## first-11: LEFT FOR THE OWNER
Words of the lessons. None is an outright error that can be mended without a choice of wording, and each change must be written in all 21 language files:
- "Click a pane by the origin": "pane" is the project's own word for the squares at the origin (`dec_interaction_spec`, `dec_ui_conventions` quoting `in_069`: "any existing pane surface"), so it is not a plain typo; whether a learner should read "plane" here is the owner's.
- "Click Exit sketch" while the button reads "Exit": "Exit sketch" is the name used in some ten other messages; which of the two changes is a choice.
- "Open the circle menu", "Click the History icon again", "Drag a curved arrow", "(D is Dimension ...)", "close the tutorial with the X", the Offset plane picture's order: wording and picture choices.

## first-13: FIXED
**What was wrong:** the first tutorial screen, "Choose your language", opened with the Tutorial button lying over its title (on any window between 701 and about 1080 px high).
**Cause:** the card is centred at 36% of the window and its list of languages may be 45% of the window high, so its head came up under the button (card top 64 px, button bottom 94 px at 1280x800).
**The proposed patch was NOT taken as written** (raise the small-window rule from 700 to 900 px): the overlap goes on up to about 1080 px (measured: card top 78 at 900 px, 94 at 1000 px), and that rule also moves the short cards that follow ("How do you work?") some 165 px down on every laptop.
**Changed:** `ui/guide.ts`: the language list is marked (`data-guide="tongues"`) and one rule in the guide's style sheet keeps it no higher than `72vh - 300px` on windows over 600 px wide and over 700 px high, so the card's head stays under the button. The card's place and the other cards are untouched; the small-window rule is untouched.
**Checked (page, `c13.mjs`, pictures `c13-before-800.png`, `c13-after-800.png`):** card top before / after: 800 px 64 / 106; 900 px 78 / 106; 768 px 60 / 106; 1000 px 94 / 106; 1440x860 72 / 106; 700 px 203 / 203 (other rule, unchanged). Button bottom 94. The second card: 171-405 at 800 px before and after. Title reads in full in the picture.
**Cost to know:** at 800 px the list shows 6 and a half rows instead of 9 before it scrolls (it scrolled already: 11 rows).
**Tests:** none (layout; seen in the page).

## The diff
```diff
diff --git a/app/src/interaction/control/viewing.ts b/app/src/interaction/control/viewing.ts
index 8ac77f5d..0d4e7661 100644
--- a/app/src/interaction/control/viewing.ts
+++ b/app/src/interaction/control/viewing.ts
@@ -176,7 +176,7 @@ export function doResetView(s: AppState, env: Env): AppState {
 /** The camera comes to the whole model, what is drawn beside its bodies too, from the direction it looks from now. */
 export function doFitAll(s: AppState, env: Env): AppState {
   const b = fitBounds(sceneOf(s.session));
-  return b ? animateTo(s, frame(s.cam, b.centre, b.radius), env.now) : s;
+  return b ? animateTo(s, frame(s.cam, b.centre, b.radius), env.now) : doHome(s, env); // (nothing to fit: the origin and its planes come back, so a view lost over an empty model has a way home, `in_4151`)
 }
 export const doHome = (s: AppState, env: Env): AppState => animateTo(s, { ...homeCamera(), target: pivotOf(s.session) ?? [0, 0, 0] }, env.now);
 
diff --git a/app/src/interaction/guide/notice.ts b/app/src/interaction/guide/notice.ts
index ab5a842c..ddc7d239 100644
--- a/app/src/interaction/guide/notice.ts
+++ b/app/src/interaction/guide/notice.ts
@@ -15,9 +15,10 @@ export const isNotice = (l: { id: string }): boolean => l.id.startsWith("notice:
  * What to say now. `left`: the sequences not learned or put away, in the order of teaching. Null only when none is left (the course is over: silence is right then).
  * The first that holds of: a tool or menu in the way; the part the next step points at is out of sight; the solid the next lessons stand on is gone; Redo has nothing to redo; and last, anything else (undo, or the bar).
  */
-export function noticeFor(f: Facts, env: Env, left: readonly Sequence[], order: readonly string[]): Lesson | null {
+export function noticeFor(f: Facts, env: Env, left: readonly Sequence[], order: readonly string[], there: (l: Lesson) => boolean = () => true): Lesson | null {
   const next = left.find((q) => q.after.every((a) => !left.some((r) => r.id === a))) ?? left[0];
   if (!next) return null;
+  const away = next.steps.some((s) => s.when(f) && there(s)); // (`there`: what the step points at exists, so it can be out of sight; a button that is not on the page or a circle that is no plain circle any more is not "bring it into view", `in_4151`)
   const finger = env === "touch",
     buttons = finger || env === "pen", // (the lessons of both say Undo and Redo as buttons)
     undo = buttons ? "the Undo button" : "Ctrl + Z",
@@ -35,9 +36,9 @@ export function noticeFor(f: Facts, env: Env, left: readonly Sequence[], order:
   }
   if (f.tool !== null || f.ring.open)
     return make("away", "Put this away first", finger ? "Put the tool or menu away first (the cross at the bottom, or tap an empty spot); the lesson then continues." : "Press Esc to put the tool or menu away; the lesson then continues.", ["Esc"]);
-  if (next.steps.some((s) => s.when(f)) && f.bodies === 0 && f.circles === 0)
+  if (away && f.bodies === 0 && f.circles === 0)
     return make("hiddenEmpty", "Bring the origin into view", finger ? "The place the lesson points at is out of sight. Tap the Z button at the bottom to look from above." : `The place the lesson points at is out of sight. Press ${(settings.input.keys.lookZ?.[0] ?? "z").toUpperCase()}, or the Z button at the bottom, to look from above.`, []);
-  if (next.steps.some((s) => s.when(f)))
+  if (away)
     return make("hidden", "Bring the part into view", finger // (whole sentences, each translated as one)
       ? f.straight ? "The lesson points at a part you cannot see now. You look straight at it: drag the view up or down a good way to turn out of it (sideways only spins it flat; one of the two ways is shut at the pole), or pinch to zoom, until it is in sight." : "The lesson points at a part you cannot see now. Turn the view with one finger, or pinch to zoom, until it is in sight."
       : f.straight ? "The lesson points at a part you cannot see now. You look straight at it: drag the view up or down a good way to turn out of it (sideways only spins it flat; one of the two ways is shut at the pole), or zoom, until it is in sight." : fit ? `The lesson points at a part you cannot see now. Press ${fit} to fit the model in the window, or turn the view, move it or zoom until it is in sight.` : "The lesson points at a part you cannot see now. Turn the view, move it or zoom until it is in sight.", []);
diff --git a/app/src/interaction/guide/progress.ts b/app/src/interaction/guide/progress.ts
index 2cecc5dc..e57e3d57 100644
--- a/app/src/interaction/guide/progress.ts
+++ b/app/src/interaction/guide/progress.ts
@@ -99,3 +99,8 @@ export function setMark(p: Progress, seqs: readonly Sequence[], k: number): Prog
   const others = p.learned.filter((id) => !seqs.some((q) => q.id === id)); // (a sequence of another way of working keeps its mark)
   return { ...p, learned: [...others, ...before], skipped: p.skipped.filter((id) => !after.has(id) && !before.includes(id)) };
 }
+/** the mark pressed where it stands while lessons were learned out of order (Undo by its key, early): the mark stands at how many are learned, not at "the first k", so that press must not rewrite what is learned (`in_4151`) */
+export function markStands(p: Progress, seqs: readonly Sequence[], k: number): boolean {
+  const at = Math.round(k);
+  return at === learnedCount(p, seqs) && seqs.slice(0, at).some((q) => !isLearned(p, q.id));
+}
diff --git a/app/src/learn.ts b/app/src/learn.ts
index 7a57eb57..18829aec 100644
--- a/app/src/learn.ts
+++ b/app/src/learn.ts
@@ -7,7 +7,7 @@ import type { Intent } from "./shared/input.ts";
 import type { Notice } from "./interaction/notice.ts";
 import { ENVS, ringDemo, leaveFor, LEAVE_SEQ, gameAgain, flyLabels, ARROWS as ARROW_LABELS, letGo, lessonAsSet, type Env, type Lesson, type Sequence, isScreen, type Target } from "./interaction/guide/lessons.ts";
 import { observe, type ActionId, type Facts } from "./interaction/guide/facts.ts";
-import { did as didP, known, learnedCount, load, pick, save, setMark, skip, type PickCtx, type Progress } from "./interaction/guide/progress.ts";
+import { did as didP, known, learnedCount, load, markStands, pick, save, setMark, skip, type PickCtx, type Progress } from "./interaction/guide/progress.ts";
 import { BEGINNER, isCourse, lessonList, modelOf, mustOf, mustSay, sequencesOfCourse, teaches } from "./interaction/guide/courses.ts";
 import { factsOf } from "./interaction/guide/read.ts";
 import { NOTICE_SEQ, isNotice, noticeFor, stuckFor } from "./interaction/guide/notice.ts";
@@ -362,9 +362,10 @@ export function createLearn(p: LearnParts) {
       close: () => shut(),
       lesson: (id) => { if (id !== progress.course || over()) choose(id, false); },
       mark: (k) => {
+        const on = currentSeq, same = markStands(progress, list(), k); // (a press where the mark stands, lessons learned out of order: nothing is learned or forgotten, the lesson on show is set up again, `in_4151`)
         resetRun();
-        progress = setMark(progress, list(), k);
-        const rq = list()[Math.round(k)];
+        if (!same) progress = setMark(progress, list(), k);
+        const rq = same ? list().find((q) => q.id === on?.id) ?? list().find((q) => !progress.learned.includes(q.id) && !progress.skipped.includes(q.id)) : list()[Math.round(k)];
         // the bar says where the person wants to be: the practice part is made again as that lesson begins, so what was drawn, hidden or changed since is gone and is asked for again (`in_3154`)
         if (rq && k < list().length) returned(() => doSetup(rq, true));
         if (progress.paused && k < list().length) progress = { ...progress, paused: false }; // (a mark moved is a wish to learn from there)
@@ -786,6 +787,8 @@ export function createLearn(p: LearnParts) {
     return sh.pts.some((part) => part.some((q) => ok(q[0], q[1])));
   };
   const resolve = (t: Target): Shape[] => (isScreen(t) ? resolveRaw(t) : aimed(resolveRaw(t).filter(inView)));
+  /** what a step points at exists (it may be out of sight): not a part of the page that is not on it, and not the drawn circle once it is no plain disc (another figure cuts it). Every other part of the model counts as there, as before (`in_4151`) */
+  const there = (l: Lesson): boolean => !l.target?.length || l.target.some((t) => (isScreen(t) ? resolveRaw(t).length > 0 : !("region" in t) || Object.values(scene(p.state().session).parts).some((q) => q.kind === "face" && q.origin === "drawn" && !!q.disk)));
 
   // ---- a place for a press that is not aimed at anything ----
   // the ghost pointer must not be seen to click a thing the step does not ask for: the origin, a plane by it, a handle of the orb, a pull arrow, a number bubble, a body, a drawn point. A place is clear when the page
@@ -1131,7 +1134,7 @@ export function createLearn(p: LearnParts) {
       if (found) lostSince = null;
       else if (lostSince === null) lostSince = now;
       // nothing fits what the page shows and it has stayed so for a moment (not the gap between two steps, or a model still being made): the guide says what is wrong and the way back, never nothing (`in_3028`, `notice.ts`)
-      const lone = !found && lostSince !== null && now - lostSince > L.noticeMs && !suspended ? (mini() ? stuckFor(facts, progress.env ?? "mouse") : noticeFor(facts, progress.env ?? "mouse", lessons.filter((q) => !progress.learned.includes(q.id) && !progress.skipped.includes(q.id)), lessons.map((q) => q.id))) : null,
+      const lone = !found && lostSince !== null && now - lostSince > L.noticeMs && !suspended ? (mini() ? stuckFor(facts, progress.env ?? "mouse") : noticeFor(facts, progress.env ?? "mouse", lessons.filter((q) => !progress.learned.includes(q.id) && !progress.skipped.includes(q.id)), lessons.map((q) => q.id), there)) : null,
         got = found ?? (lone ? { seq: NOTICE_SEQ, step: lone } : null),
         want = got?.step ?? null;
       // a step that falls back to an earlier one of its sequence (its part of the page is gone for a moment: a pan, a turn of the view) keeps its place for a little, so a moving view does not throw the lesson back and forth
diff --git a/app/src/ui/guide.ts b/app/src/ui/guide.ts
index 670b99c6..23fbc074 100644
--- a/app/src/ui/guide.ts
+++ b/app/src/ui/guide.ts
@@ -273,7 +273,8 @@ export function createGuide(host: HTMLElement, demoHost: DemoHost, on: GuideHand
   narrow.textContent = `@keyframes cadTutorial { 0% { box-shadow: 0 0 0 0 ${C.tealGlow} } 70% { box-shadow: 0 0 0 10px transparent } 100% { box-shadow: 0 0 0 0 transparent } } @media (prefers-reduced-motion: reduce) { [data-guide="toggle"] { animation: none !important } }` +
     `@container guidebar (max-width: 720px) { [data-guide="env"] > span { display: none } [data-guide="env"] { min-width: ${BAR_BTN}px !important; width: ${BAR_BTN}px !important; padding: 0 !important } }` +
     `@media (max-width:600px),(max-height:700px){[data-guide=env-card]{width:min(340px,calc(100vw - 16px))!important;top:calc(${BAR_H + 52 + 8}px + (100% - ${BAR_H + 52 + 8}px) / 2)!important;max-height:calc(100% - ${BAR_H + 52 + 16}px);overflow-y:auto}}` +
-    `@media (max-width:600px){[data-guide=env-card]{top:calc(${BAR_H + ROW2 + TOP + 52 + 8}px + (100% - ${BAR_H + ROW2 + TOP + 52 + 8}px) / 2)!important;max-height:calc(100% - ${BAR_H + ROW2 + TOP + 52 + 16}px)}}`;
+    `@media (max-width:600px){[data-guide=env-card]{top:calc(${BAR_H + ROW2 + TOP + 52 + 8}px + (100% - ${BAR_H + ROW2 + TOP + 52 + 8}px) / 2)!important;max-height:calc(100% - ${BAR_H + ROW2 + TOP + 52 + 16}px)}}` +
+    `@media (min-width:601px) and (min-height:701px){[data-guide=tongues]{max-height:min(45vh,calc(72vh - 300px))!important}}`; // (the card is centred at 36%: a list this high keeps its head below the Tutorial button, which covered the title on a window under some 1080 px high, `in_4151`)
   document.head.appendChild(narrow);
   stop(bar);
   bar.addEventListener("pointerdown", () => on.barTouched(), true);
@@ -616,6 +617,7 @@ export function createGuide(host: HTMLElement, demoHost: DemoHost, on: GuideHand
       card.replaceChildren();
       const tongues = document.createElement("div");
       tongues.style.cssText = `display:grid;grid-template-columns:1fr 1fr;gap:${SPACE.row};max-height:45vh;overflow-y:auto`;
+      tongues.dataset.guide = "tongues";
       for (const l of LANGUAGES) {
         const b = document.createElement("div");
         b.lang = l.code;
diff --git a/app/test/guidegame.test.ts b/app/test/guidegame.test.ts
index 83cc210c..5deae464 100644
--- a/app/test/guidegame.test.ts
+++ b/app/test/guidegame.test.ts
@@ -7,7 +7,8 @@ import { settings } from "../src/shared/settings.ts";
 import { ACTIONS, observe, type Facts } from "../src/interaction/guide/facts.ts";
 import { GROUNDED, flightDid, flightSet, type Counted, type Flight } from "../src/interaction/guide/flight.ts";
 import { ARROWS, GAME_STEPS, gameAgain, gameKeys, gameSay, letGo, lessonAsSet, lessonsFor, sequencesFor, type GameInput } from "../src/interaction/guide/lessons.ts";
-import { did, enter, fresh, isLearned, pick, type PickCtx } from "../src/interaction/guide/progress.ts";
+import { did, enter, fresh, isLearned, learnedCount, markStands, pick, setMark, type PickCtx } from "../src/interaction/guide/progress.ts";
+import { noticeFor } from "../src/interaction/guide/notice.ts";
 import { needOf } from "../src/interaction/guide/fixtures.ts";
 
 const USUAL: GameInput = { spaceFly: "hold", keys: { dimension: ["d"], flyForward: ["w"], flyBack: ["s"], flyLeft: ["a"], flyRight: ["d"] } };
@@ -286,3 +287,27 @@ test("[in_2707] as the app starts (Space held, W A S D, D for Dimension), the le
     assert.equal(l.world?.kind, "keys", id);
   }
 });
+
+test("[in_4151] the bar's mark pressed where it stands, with lessons learned out of order, is told from a move of the mark", () => {
+  const seqs = sequencesFor("mouse"),
+    p = { ...fresh(), learned: ["orbit", "pan", "zoom", "plane", "undo", "redo"] }, // (game mode not done; Undo and Redo learned by their keys, early)
+    k = learnedCount(p, seqs);
+  assert.equal(k, 6);
+  assert.equal(markStands(p, seqs, k), true, "the mark stands at a count: a press there must not rewrite what is learned");
+  assert.notDeepEqual([...setMark(p, seqs, k).learned].sort(), [...p.learned].sort(), "which setMark would do");
+  assert.equal(markStands(p, seqs, k - 1), false, "a mark moved is a move");
+  const inOrder = { ...fresh(), learned: seqs.slice(0, 4).map((q) => q.id) };
+  assert.equal(markStands(inOrder, seqs, 4), false, "learned in order: the press is the old reset of the lesson there");
+  assert.deepEqual(setMark(inOrder, seqs, 4).learned, inOrder.learned);
+});
+
+test("[in_4151] \"Bring the part into view\" is said only of a part that is there", () => {
+  const seqs = sequencesFor("mouse"),
+    left = seqs.slice(seqs.findIndex((q) => q.id === "solid")),
+    order = seqs.map((q) => q.id),
+    f: Facts = { ...facts(), circles: 1 }; // (a circle drawn, nothing picked: the step "pick the circle" holds)
+  assert.equal(noticeFor(f, "mouse", left, order)?.id, "notice:hidden", "as before when nothing says otherwise");
+  assert.equal(noticeFor(f, "mouse", left, order, () => true)?.id, "notice:hidden", "the part is there and out of sight");
+  const gone = noticeFor(f, "mouse", left, order, () => false);
+  assert.ok(gone && gone.id !== "notice:hidden" && gone.id !== "notice:hiddenEmpty", `a part that is not there is not out of sight: ${gone?.id}`);
+});
diff --git a/app/test/resetview.test.ts b/app/test/resetview.test.ts
index 20db6052..a82877cc 100644
--- a/app/test/resetview.test.ts
+++ b/app/test/resetview.test.ts
@@ -55,3 +55,12 @@ test("it goes to the body that was last in view; when that is gone, the last one
 test("an empty model offers no reset", () => {
   assert.equal(frame({ ...createState(createSession(kernel)), cam: { ...homeCamera(), target: [9999, 0, 0] } }).resetView, false);
 });
+
+test("Home (zoom to fit) with nothing to fit brings the origin back; with a body it still fits the body (`in_4151`)", () => {
+  const lost: AppState = { ...createState(createSession(kernel)), cam: { ...homeCamera(), target: [-130, 245, -150] } };
+  const out = advance(reduce(lost, { type: "fitAll" }, env), 100000);
+  assert.deepEqual(out.cam.target.map((v) => Math.round(v)), [0, 0, 0], `an empty model: ${out.cam.target}`);
+  const st: AppState = { ...createState(box(createSession(kernel), 60)), cam: { ...homeCamera(), target: [-130, 245, -150] } };
+  const fit = advance(reduce(st, { type: "fitAll" }, env), 100000);
+  assert.ok(Math.abs(fit.cam.target[0] - 65) < 1 && Math.abs(fit.cam.target[2] - 5) < 1, `the body: ${fit.cam.target}`);
+});
```

## Review
Reviewer's scripts, logs and pictures: `/tmp/claude-0/s/782312896254/scratchpad/t/fixes/tutorial/review/` (`a01.mjs`, `a02.mjs`, `a03.mjs`, `a13.mjs`, `b03b.mjs` and their `.log` files; `a02-old.log` is the same script against the unrepaired app at port 5173). Read checks run by the reviewer: `npm run typecheck` clean (twice), `python3 tools/check_i18n.py` OK (7557 texts, 21 languages), `python3 tools/check_words.py` OK. No test suite run, nothing committed. **The reviewer changed no file**: every repair is kept as the fixer wrote it.

### first-01: KEPT
- Diagnosis right (`setMark` reads k as "the first k of the course", the mark is drawn at `learnedCount`). `markStands` is true only when k is the mark's own place AND the learned ones are not the first k; in every other case the handler runs exactly the old lines. The only caller of `mark` is the bar's `finish` (`ui/guide.ts`). `dec_learn_guide` rule 5 speaks of the mark "dragged to a mark": a press that moves nothing is not covered by it, so nothing accepted is contradicted.
- Page (`a01.mjs ooo`): learned `orbit,pan,zoom,plane,undo,redo`; press and release on the mark: unchanged (the old app rewrote it to `orbit,pan,zoom,game,plane,circle`); pressed a second time: unchanged; moved 6 px and back: unchanged; dragged to the start: learned empty, card "Rotate the view" (a real drag still resets, as decided).
- Page (`a01.mjs ino`): learned in order (`orbit,pan,zoom`), press in place: unchanged, lesson set up again (old behaviour); game mode put away with its X and the plane learned (`learned=orbit,pan,zoom,plane skipped=game`), press in place: unchanged (the old code would have marked game mode learned and forgotten the plane); dragged two notches right: `orbit,pan,zoom,game,plane,circle`, nothing put away (rule 5, unchanged).
- Tests read: honest (they state the old `setMark` result as a difference, weaken nothing).
- To know (not a fault of the repair): the press in place still makes the practice part again (the circle drawn was gone, history 1 to 0), as every press on the bar did before. When every lesson left is put away with its X and lessons were learned out of order, a press in place now does nothing at all (before it rewrote the record and began lessons again); one notch of a real drag still does.

### first-02 (a): KEPT
- Diagnosis right. Callers of `fitAll` read: Home key, double middle click, the file-open framing (`main.ts` about :1252), the practice-part framing (`main.ts` about :4431, sent only when there are bounds, and `allBounds`/`fitBounds` are null together), Video to 3D's `frame`. Scan pages and drawing sheets take the key before it reaches `doFitAll`. `dec_straight_view_and_framing` rule 3 frames "as soon as there is something to frame": an empty model is outside it. `doResetView` already falls back to `doHome` the same way.
- Page (`a02.mjs`, new against old): empty model panned to target [-129.6,245,-149.4]: Home gives [0,0,0] az 0.79 el 0.5 dist 120 (old: nothing). After an orbit and a pan, double middle click: the same home view (old: nothing). Demo box turned (az 0.14, el 0.72) and panned away: Home fits the box at [0,0,10], dist 93.2, direction kept (same as old). A sketch with one circle in the straight Z view, panned away: Home fits it and stays straight (dist 37.4; same as old). Line tool armed with its first point placed on an empty model, panned away: Home goes to the home view (old: nothing); whether the tool is still in hand after it was not read in the page (by the code `fitAll` passes a tool in hand, `inhand.ts`).
- To know: from a straight view (Z pressed) over an EMPTY model, Home now also leaves the straight view for the home direction (`a02.log` "N Home from straight Z view, empty": el 1.57 straight -> el 0.5). The fixer said so; it is what "home" means and matches Reset camera with nothing to go to. No lesson step is finished by it (the one step that listens for "the view leaves a flat view" needs a drawn circle, and then Home keeps the direction).
- Test read: honest; the old "an empty model offers no reset" is untouched.

### first-03: KEPT (in part, as the fixer says)
- Diagnosis right, and the fixer was right not to take the verifier's patch: `resolveRaw` returns nothing for a world pane flown out of the picture, so the true "Bring the origin into view" would have gone. `there` agrees with how `resolveRaw` finds the drawn circle (a drawn face with a disc). Steps that point at several things count as there if any one is (the touch steps with a tab and an arrow keep the old answer). Page targets tied to the model (the orb's switch icon, constraint offers) were read in the code only, not tried in the page: the icon keeps its box when off the page, and the offer step only holds with a tool in hand, where "Put this away first" is said before; neither changes. `noticeFor`'s default keeps every other caller as before. Texts: none new.
- Page (`a03.mjs overlap`): rectangle then a circle over it, Exit: "This lesson cannot go on from here: Take back a step with Ctrl + Z, or drag the mark of the bar..." (was "Bring the part into view"); Home leaves it; Ctrl+Z as the card says leads to "Draw a circle first" (true).
- Page (`a03.mjs plain`): a plain circle, Exit: "Pull it into a solid" (no notice); panned out of the window: "Bring the part into view ... Press Home" still comes; Home: the lesson is back. Circle picked (arrow standing), panned away: the same true notice, and Home brings "Pick the circle / Click inside the circle" back.
- Page (`a03.mjs empty`): plane lesson, panes panned away: the guide goes to "Open the circle menu" (as the first tester and the fixer saw on the old app; not changed by this repair).
- Page (`b03b.mjs`, case (b), which nobody had run on the repair): history lesson, sketch deleted from its row (twice), Bodies: "Click Sketches: This lesson is about the sketches" (was "Bring the origin into view ... Press Z"); Z leaves it. **But** clicking Sketches then shows step 2 "Show the bodies: Click Bodies", so the two cards send the person back and forth; closing the History window gives the true "Your solid is gone ... Ctrl + Z". The false sentence is gone, the dead end is not: that step's own condition holds with no body and no sketch (lessons.ts), which is a lesson change and left for the owner. The verifier's forecast ("The sketch is gone from this list") does not come.
- Test read: honest (default and `() => true` give the old notice; `() => false` must not say "hidden").

### first-11: LEFT FOR THE OWNER (agreed)
No change was made; "pane" is the project's own word and each of the others is a wording choice in 21 language files.

### first-13: KEPT
- Diagnosis right; the fixer's reason for not taking the 900 px rule holds (the overlap runs to about 1080 px). The rule touches only the new `data-guide="tongues"` list, `min(45vh, ...)` never makes it higher than before, and the small-window rules are disjoint from it (min-width 601 and min-height 701).
- Page (`a13.mjs`, card top / list height, button bottom 94): 1280x800 106 / 276; 1280x701 106 / 205; 1280x720 106 / 218; 1024x768 106 / 253; 1280x900 106 / 348; 1280x1000 106 / 420; 1280x1080 123 / 444 (whole list, no cap); 1280x1200 166 / 444; 1920x1400 238 / 444; 601x800 106 / 276; 700x720 106 / 218. Unchanged by the repair: 1280x700 203 / 315 and 600x800 251 / 360 (their own rules). The card is inside the window at every size. At 800 high the list scrolls by the wheel to its last language (Čeština, fully visible) and a language chosen from it (Deutsch) goes on to the next card, which stands where it did (top 150). Picture `a13-1280x701.png`: title clear of the button.
- To know: at 701 to 720 high only about 5 rows show before the list scrolls (22 languages in 11 rows).

### Final list of changed files (unchanged by the review)
`app/src/learn.ts`, `app/src/interaction/guide/progress.ts`, `app/src/interaction/guide/notice.ts`, `app/src/interaction/control/viewing.ts`, `app/src/ui/guide.ts`, `app/test/guidegame.test.ts`, `app/test/resetview.test.ts`.
