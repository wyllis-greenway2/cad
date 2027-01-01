# Fixes, group `view` (in_4151)
Working copy: /tmp/claude-0/s/782312896254/scratchpad/fix. Scripts and screenshots: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/view/. Checks run: `npm run typecheck` (clean), `python3 tools/check_i18n.py` (OK), `python3 tools/check_words.py` (OK); no test was run. No text a person reads was added or changed.

## view-03: fixed
- What was wrong: A sign such as `;` or `!` pressed while a number was being typed (5;5) was dropped without a word, so the box held 55 and Enter moved 55 mm.
- What was changed: The key never reached the number box: `keyIntents` (`app/src/interaction/input/keys.ts`) made nothing of a key that is neither a digit, a sum sign, a letter nor an action's key, so the verifier's one-line patch in `typedOrRefused` alone would not have worked. Now such a key, pressed while a number is being typed (no Ctrl, no Alt, not bound to an action), is told on as typed, and `typedOrRefused` (`app/src/interaction/control/modal.ts`) refuses in words any single sign the open box does not take (the sentence that a letter already gets; no new text). A sign a box does take (`'`, `=`, `_`, the sum signs) is untouched.
- How it was checked: Page, port 5174 (`v3.mjs`): `5;5` and `5!5`: after the sign the bar says "That key is not allowed in a number box (digits, + - * /, brackets, a unit)", box stays 5. (The next digit still makes 55, as `1e9` makes 19: the refusal is now in view, which is what `dec_typed_numbers_are_read` asks.) Neighbours: `1+2` moves 3 mm (bbox x -17..23), `2cm` moves 20 mm (x 0..40), no message.
- Tests added or updated (not run): `app/test/preferences.test.ts`: new test of `keyIntents` (`;` typed only while a number is typed, not with Ctrl, an action's key still the action's). `app/test/gizmo.test.ts`: new test, second half (`;` into an open Move box: the sentence, the number as it was). Not run.
- Left for the owner: `keys.ts` is shared by every key press: worth a testing session. The sentence stays on the bar after the next good digit (as it did for a refused letter).
- Diff:
```diff
# app/src/interaction/input/keys.ts
@@ -31 +31 @@ export function keyIntents(e: Key, I: typeof settings.input, typingNow = false):
-  if (!a) return [];
+  if (!a) return typingNow && !e.mods.ctrl && !e.mods.alt && e.key.length === 1 && e.key !== " " ? [{ type: "typed", key: e.key, shift: e.mods.shift }] : []; // (any other sign pressed into a number being typed is told on, so the box can refuse it in words: `5;5` was 55 with no word, `view-03`, `in_4151`)
```
```diff
# app/src/interaction/control/modal.ts
@@ -690 +690 @@ function typedOrRefused(s: AppState, key: string): AppState {
-  if (!/^[A-Za-z"]$/.test(key) && !(boxOpen && /^[.,+*/()]$/.test(key))) return typedKey(s, key);
+  if (!/^[A-Za-z"]$/.test(key) && !(boxOpen && key.length === 1 && !/^[0-9 \-]$/.test(key))) return typedKey(s, key); // (any other sign the box does not take is said too, not dropped: `5;5` was 55, `view-03`, `in_4151`)
```
```diff
# app/test/gizmo.test.ts
@@ -2484,0 +2485,18 @@ test("[in_2148] a body dragged free on two arrows after the mover was oriented k
+
+test("a round repeat of more than one copy over 0 degrees is refused in words, and a sign the box does not take is said (`view-09`, `view-03`, `in_4151`)", () => {
+  let st = reduce(select(box(), [BODY_OBJECT]), { type: "runAction", id: "op:circular" }, env);
+  st = reduce(st, { type: "entry", field: 0, text: "2" }, env);
+  st = reduce(st, { type: "entry", field: 1, text: "0" }, env);
+  const steps = scene(st.session).steps.length;
+  const refused = reduce(st, { type: "typed", key: "Enter", shift: false }, env);
+  assert.ok(refused.repeat, "the repeat stays open");
+  assert.equal(refused.session.message, "copies 0 apart would lie on each other: give the distance between them");
+  assert.equal(scene(refused.session).steps.length, steps, "no step of nothing is made");
+  const done = reduce(reduce(st, { type: "entry", field: 1, text: "180" }, env), { type: "typed", key: "Enter", shift: false }, env);
+  assert.equal(done.repeat, null, "over 180 degrees it is made");
+  // (a sign typed into an open box that does not take it: said, the number as it was)
+  const move = typeText(reduce(select(box(), [BODY_OBJECT]), { type: "runAction", id: "op:move" }, env), "5");
+  const sign = reduce(move, { type: "typed", key: ";", shift: false }, env);
+  assert.equal(sign.session.message, "that key is not allowed in a number box (digits, + - * /, brackets, a unit)");
+  assert.equal(sign.op, move.op, "the number is as it was");
+});
```
```diff
# app/test/preferences.test.ts
@@ -64,0 +65,8 @@ test("a binding set on the page works as a key: Q starts the rectangle tool; the
+test("a sign that is no key of anything, pressed while a number is typed, is told on as typed, so the box can refuse it in words; with no number typed it is nothing (`view-03`, `in_4151`)", () => {
+  const press = (key: string, typing: boolean, ctrl = false) => keyIntents({ kind: "key", key, down: true, mods: { shift: false, ctrl, alt: false }, t: 0 }, settings.input, typing);
+  assert.deepEqual(press(";", true), [{ type: "typed", key: ";", shift: false }]);
+  assert.deepEqual(press(";", false), []);
+  assert.deepEqual(press(";", true, true), [], "not with Ctrl");
+  assert.deepEqual(press("z", true, true), [{ type: "undo" }], "a key of an action is still the action's");
+});
+
```

## view-08: fixed (the false sentence); presses in the gap are still not pasted: left for the owner
- What was wrong: Ctrl+V pressed again before the copy of the paste before had arrived was answered "what was copied is gone", which was not true.
- What was changed: `app/src/main.ts`: a flag `pasteBusy` while `pasteBodiesFlow` runs; in `dispatch`, a `clipboard:paste` that comes while a body paste is being made, or while the copy it would copy has not arrived (`selectWhenMade` names what the clipboard holds), is not run. Narrower than the verifier's patch: a paste of something else copied meanwhile is not held back.
- How it was checked: Page (`v8.mjs`, 10 presses 80 ms apart and 20 ms apart): 9 of 10 landed both times (11 bodies, volume 176000), the only sentence seen was "Pasted a copy of its own: it does not follow the original"; one more Ctrl+V afterwards makes the 12th. `f3.mjs`: Ctrl+D twice and Ctrl+V each make one body (2, 3, 4), each new copy selected.
- Tests added or updated (not run): None (the code is in `main.ts`, which no unit test reaches).
- Left for the owner: A press in the gap is dropped in silence (before: dropped with a false sentence). Making every press land means holding presses back and running them one after another; a key held down repeats about 30 times a second and each would then be a body, so how many to hold is a choice for the owner. Not done.
- Diff:
```diff
# app/src/main.ts
@@ -3923,0 +3933 @@ let selectWhenMade: { refs: Ref[]; cursor: number } | null = null;
+let pasteBusy = false; // (a body paste is being made: a Ctrl+V meanwhile is not another paste of a body that is not there yet, `view-08`, `in_4151`)
```
```diff
# app/src/main.ts
@@ -4022,0 +4033 @@ function dispatch(i: Intent, again = false) {
+    if (pasteBusy || (selectWhenMade && selectWhenMade.refs.some((r) => state.clipboard?.includes(r)))) return; // (the copy before this one has not arrived: "what was copied is gone" was said of it, and was not true, `view-08`, `in_4151`)
```
```diff
# app/src/main.ts
@@ -4024 +4035 @@ function dispatch(i: Intent, again = false) {
-    if (plan) { void pasteBodiesFlow(plan); return; }
+    if (plan) { pasteBusy = true; void pasteBodiesFlow(plan).finally(() => { pasteBusy = false; }); return; }
```

## view-09: fixed
- What was wrong: Round repeat with more than one copy over 0 degrees added a step that made nothing, with no word.
- What was changed: `doRepeatApply` (`app/src/interaction/control/modal.ts`): the refusal "copies ... would lie on each other" was worked out for Line repeat only; it now holds for a round repeat of more than one copy over 0 degrees too. Existing sentence (`COPIES_FLAT`), no new text.
- How it was checked: Page (`v10.mjs 'Round repeat' '2|0' '4|360'`): 2 over 0: no step, repeat still open, volume 16000, bar says "Copies 0 apart would lie on each other: give the distance between them". 4 over 360: step `pattern circular count 4 angle 360`, 4 bodies, volume 64000. Line repeat 3 x 25: made (volume 36000).
- Tests added or updated (not run): `app/test/gizmo.test.ts`: new test (2 copies over 0 degrees refused, the repeat stays open, no step; over 180 it is made). Not run.
- Left for the owner: The sentence says "distance" for degrees; a sentence of its own is a new text in every language, left for the owner.
- Diff:
```diff
# app/src/interaction/control/modal.ts
@@ -2179 +2186 @@ export function doRepeatApply(s: AppState): AppState {
-  const flat = linear ? [[0, 1], [2, 3], [4, 5]].find(([n, d]) => vals[n!]! > 1 && Math.abs(vals[d!]!) < 1e-9) : undefined;
+  const flat = linear ? [[0, 1], [2, 3], [4, 5]].find(([n, d]) => vals[n!]! > 1 && Math.abs(vals[d!]!) < 1e-9) : vals[0]! > 1 && Math.abs(vals[1] ?? 0) < 1e-9 ? [0, 1] : undefined; // (round: copies spread over 0 degrees lie on each other too, it made a step of nothing, `view-09`, `in_4151`)
```
```diff
# app/test/gizmo.test.ts
@@ -2484,0 +2485,18 @@ test("[in_2148] a body dragged free on two arrows after the mover was oriented k
+
+test("a round repeat of more than one copy over 0 degrees is refused in words, and a sign the box does not take is said (`view-09`, `view-03`, `in_4151`)", () => {
+  let st = reduce(select(box(), [BODY_OBJECT]), { type: "runAction", id: "op:circular" }, env);
+  st = reduce(st, { type: "entry", field: 0, text: "2" }, env);
+  st = reduce(st, { type: "entry", field: 1, text: "0" }, env);
+  const steps = scene(st.session).steps.length;
+  const refused = reduce(st, { type: "typed", key: "Enter", shift: false }, env);
+  assert.ok(refused.repeat, "the repeat stays open");
+  assert.equal(refused.session.message, "copies 0 apart would lie on each other: give the distance between them");
+  assert.equal(scene(refused.session).steps.length, steps, "no step of nothing is made");
+  const done = reduce(reduce(st, { type: "entry", field: 1, text: "180" }, env), { type: "typed", key: "Enter", shift: false }, env);
+  assert.equal(done.repeat, null, "over 180 degrees it is made");
+  // (a sign typed into an open box that does not take it: said, the number as it was)
+  const move = typeText(reduce(select(box(), [BODY_OBJECT]), { type: "runAction", id: "op:move" }, env), "5");
+  const sign = reduce(move, { type: "typed", key: ";", shift: false }, env);
+  assert.equal(sign.session.message, "that key is not allowed in a number box (digits, + - * /, brackets, a unit)");
+  assert.equal(sign.op, move.op, "the number is as it was");
+});
```

## view-10: fixed
- What was wrong: A number box of a bubble went on showing a refused text (1e9, abc) while the app used another number.
- What was changed: `chipHandlers.entry` (`app/src/main.ts`) now answers false when the text was refused and nothing of it was kept (the message is the refusal and nothing else of the state changed); the box (`app/src/ui/chip.ts`, `createChip`) then puts back the last text that was taken. The refusal sentence of `doEntry` got a name, `ENTRY_REFUSED` (`modal.ts`), so the page compares with the same words; the text itself is unchanged.
- How it was checked: Page (`v10.mjs 'Line repeat' '|1e9' 'abc|'`): typing 1e9 the box shows 19 and the step has dx 19 (shown = used; before it showed 1e9 and used 1); abc: a and b do not stay. `f2.mjs` (Move's box, clicked and typed into): `1e9` shows 19 and moves 19 (x -1..39); `2cm` shows 2cm and moves 20; `1+2` moves 3; `x5` (a parameter's name) stays in the box and Enter says "x5 is not a parameter, or has no value".
- Tests added or updated (not run): None (`ui/chip.ts` has no unit test; the reducer's behaviour is unchanged).
- Left for the owner: Seen beside it, not changed: a box of a count keeps a half typed unit letter (`abc` leaves `2c`, applied as 2), because every box lets the letters of a unit through; and the many-sizes window of a variable fillet (`showWin`) has inputs of its own, not touched.
- Diff:
```diff
# app/src/ui/chip.ts
@@ -16 +16 @@ export interface ChipHandlers {
-  entry(field: number, text: string): void;
+  entry(field: number, text: string): boolean | void;
```
```diff
# app/src/ui/chip.ts
@@ -114 +114,2 @@ export function createChip(host: HTMLElement, h: ChipHandlers) {
-          input.addEventListener("focus", () => { input.select(); h.focus?.(true); });
+          let taken = "";
+          input.addEventListener("focus", () => { taken = input.value; input.select(); h.focus?.(true); });
```
```diff
# app/src/ui/chip.ts
@@ -116 +117 @@ export function createChip(host: HTMLElement, h: ChipHandlers) {
-          input.addEventListener("input", () => h.entry(f.index ?? i, input.value));
+          input.addEventListener("input", () => { if (h.entry(f.index ?? i, input.value) === false) input.value = taken; else taken = input.value; }); // (a refused key does not stay in the box: it showed 1e9 and applied 1, `view-10`, `in_4151`)
```
```diff
# app/src/main.ts
@@ -99 +99 @@ import { fillBooleanBoxes } from "./interaction/control/select.ts";
-import { pasteBodiesPlan, armTextTool, doApply, cutGone, doSketchEdit } from "./interaction/control/modal.ts";
+import { pasteBodiesPlan, ENTRY_REFUSED, armTextTool, doApply, cutGone, doSketchEdit } from "./interaction/control/modal.ts";
```
```diff
# app/src/main.ts
@@ -247 +247,5 @@ const chipHandlers = {
-  entry: (field: number, text: string) => dispatch({ type: "entry", field, text }),
+  entry: (field: number, text: string): boolean => { // (false: the text was refused and nothing of it is kept, so the box goes back to what is: it showed 1e9 and applied 1, `view-10`, `in_4151`)
+    const was = state, same = (a: object, b: object, but: string): boolean => Object.keys(a).every((k) => k === but || (a as Record<string, unknown>)[k] === (b as Record<string, unknown>)[k]);
+    dispatch({ type: "entry", field, text });
+    return !(state.session.message === ENTRY_REFUSED && same(state, was, "session") && same(state.session, was.session, "message"));
+  },
```
```diff
# app/src/interaction/control/modal.ts
@@ -854,0 +855 @@ function typedKey(s: AppState, key: string): AppState {
+export const ENTRY_REFUSED = "that key is not allowed in a number box (digits, + - * /, brackets)"; // (the page reads it: a text refused does not stay in the box, `view-10`, `in_4151`)
```
```diff
# app/src/interaction/control/modal.ts
@@ -862 +863 @@ export function doEntry(s: AppState, field: number, text: string): AppState {
-  if (!typingText(withoutUnit(text))) return { ...s, session: { ...s.session, message: "that key is not allowed in a number box (digits, + - * /, brackets)" } };
+  if (!typingText(withoutUnit(text))) return { ...s, session: { ...s.session, message: ENTRY_REFUSED } };
```

## view-12: fixed
- What was wrong: Ctrl+A (Select, All bodies) also took hidden bodies, so Delete removed a body that was not on screen.
- What was changed: `doSelectBodies` (`app/src/interaction/control/select.ts`): hidden bodies are left out (`isBodyHidden`), as `dec_hidden_bodies` point 3 says.
- How it was checked: Page (`v12.mjs`): body 2 hidden, Ctrl+A: selection `[b/x_s_002/o]`, "Selected bodies: 1"; Delete leaves the hidden body (volume 16000, bbox x 30..70); Ctrl+Z brings the other back. `f1.mjs`: with none hidden Ctrl+A selects both.
- Tests added or updated (not run): `app/test/assemblyaids.test.ts`: new test, first part. Not run.
- Left for the owner: Home still frames hidden bodies (the verifier's remark), not touched. With every body hidden the sentence is "no bodies to select: make a body first" (loose, existing text).
- Diff:
```diff
# app/src/interaction/control/select.ts
@@ -13,0 +14 @@ import { nextId } from "../../operation/scene.ts";
+import { isBodyHidden } from "../../operation/commands.ts";
```
```diff
# app/src/interaction/control/select.ts
@@ -79 +80,2 @@ export function doSelectBodies(s: AppState): AppState {
-  const refs = Object.values(sceneOf(s.session).parts).filter((q) => q.kind === "body").map((q) => q.ref);
+  const sc = sceneOf(s.session);
+  const refs = Object.values(sc.parts).filter((q) => q.kind === "body" && !isBodyHidden(sc, q.ref)).map((q) => q.ref); // (a hidden body is not selected, `dec_hidden_bodies` point 3: Ctrl+A and Delete took what was not on screen, `view-12`, `in_4151`)
```
```diff
# app/test/assemblyaids.test.ts
@@ -135,0 +136,16 @@ test("Isolate of a face keeps the face's body; with nothing selected, or no othe
+test("All bodies leaves a hidden body out; Hide body and Isolate from a right click on a body with nothing selected take that body (`view-12`, `view-13`, `in_4151`)", () => {
+  const s = three();
+  const [a, b, c] = bodies(s);
+  const all = reduce(stateOf(run(s, { type: "hideBodies", refs: [c!.ref], hidden: true } as never)), { type: "runAction", id: "select:bodies" }, env);
+  assert.deepEqual([...all.session.click.selection].sort(), [a!.ref, b!.ref].sort(), "the hidden body is not selected (`dec_hidden_bodies` point 3)");
+  assert.equal(all.session.message, "selected bodies: 2");
+  const onB = { ...stateOf(s), menu: { x: 0, y: 0, items: [], plane: null, over: faceOf(s, b!, [0, 0, 1]) } as never };
+  const hid = reduce(onB, { type: "runAction", id: "view:hide" }, env);
+  assert.deepEqual(scene(hid.session).hiddenBodies ?? [], [b!.ref], "the body the right click was on is hidden");
+  const iso = reduce(onB, { type: "runAction", id: ISOLATE_ID }, env);
+  assert.deepEqual([...(scene(iso.session).hiddenBodies ?? [])].sort(), [a!.ref, c!.ref].sort(), "the body the right click was on is the one kept in view");
+  assert.deepEqual(iso.session.click.selection, [], "nothing is left selected");
+  const away = reduce({ ...stateOf(s), menu: { x: 0, y: 0, items: [], plane: null, over: null } as never }, { type: "runAction", id: "view:hide" }, env);
+  assert.equal(scene(away.session).hiddenBodies, undefined, "a right click on nothing still asks for a body");
+});
+
```

## view-13: fixed
- What was wrong: View > Hide body and View > Isolate, chosen from a right click on a body with nothing selected, asked for a selection.
- What was changed: `doRunAction` (`modal.ts`): `view:hide` and Isolate take the body the right click was on when nothing is selected, as Delete and Copy do; after Isolate nothing is left selected. `menuFor` (`app/src/interaction/control/pointer.ts`): the ring's Isolate is not dimmed in that case (it was dimmed, which made the ring wait for a selection: the verifier's patch alone did not reach it).
- How it was checked: Page (`v12.mjs`, `f1.mjs`, screenshot `f1-isolate.png`): right click body 1 > View > Hide body: hidden, "Hidden: the eye in the Bodies list..."; right click body 1 > View > Isolate: "Isolated: 1 other body is hidden...", bar shows Exit Isolation; Exit isolate shows it again. Neighbours: Hide body with body 2 selected hides body 2; from a right click on empty space with nothing selected it still waits for a body.
- Tests added or updated (not run): `app/test/assemblyaids.test.ts`: new test, second part (hide and isolate with the ring opened on a face of a body; a right click on nothing still asks). Not run.
- Left for the owner: nothing
- Diff:
```diff
# app/src/interaction/control/pointer.ts
@@ -305 +305 @@ function menuFor(session: Session, x: number, y: number, repeating = false, over
-    if (r.id === ISOLATE_ID) { const on = !!view.isolated, why = on ? null : whyNoIsolate(sc, sel); return [r.id, { ...base, label: on ? "Exit isolate" : "Isolate", enabled: !why, why }]; }
+    if (r.id === ISOLATE_ID) { const on = !!view.isolated, why = on ? null : whyNoIsolate(sc, !sel.length && over && sc.parts[over]?.origin === "body" ? [over] : sel) /* (nothing selected: the body the right click was on, as the item then takes it, `view-13`, `in_4151`) */; return [r.id, { ...base, label: on ? "Exit isolate" : "Isolate", enabled: !why, why }]; }
```
```diff
# app/src/interaction/control/modal.ts
@@ -1285 +1286,2 @@ export function doRunAction(s0: AppState, id: string, now = 0): AppState {
-    const refs = selectedBodies(sc, selectionOf(s.session));
+    const under = s.menu?.over && !selectionOf(s.session).length && sc.parts[s.menu.over]?.origin === "body" ? [s.menu.over] : []; // (nothing selected: the body the right click was on, as Copy takes it, `view-13`, `in_4151`)
+    const refs = selectedBodies(sc, [...selectionOf(s.session), ...under]);
```
```diff
# app/src/interaction/control/modal.ts
@@ -1379 +1381,6 @@ export function doRunAction(s0: AppState, id: string, now = 0): AppState {
-  if (id === ISOLATE_ID) return doIsolate(closed);
+  if (id === ISOLATE_ID) { // (nothing selected: the body the right click was on is the one kept in view, as Copy takes it, and nothing is left selected, `view-13`, `in_4151`)
+    const over = s.menu?.over;
+    if (!over || selectionOf(s.session).length || isolatedNow(s).length || sceneOf(s.session).parts[over]?.origin !== "body") return doIsolate(closed);
+    const done = doIsolate({ ...closed, session: { ...closed.session, click: { ...closed.session.click, selection: [over] } } });
+    return { ...done, session: { ...done.session, click: { ...done.session.click, selection: [] } } };
+  }
```
```diff
# app/test/assemblyaids.test.ts
@@ -135,0 +136,16 @@ test("Isolate of a face keeps the face's body; with nothing selected, or no othe
+test("All bodies leaves a hidden body out; Hide body and Isolate from a right click on a body with nothing selected take that body (`view-12`, `view-13`, `in_4151`)", () => {
+  const s = three();
+  const [a, b, c] = bodies(s);
+  const all = reduce(stateOf(run(s, { type: "hideBodies", refs: [c!.ref], hidden: true } as never)), { type: "runAction", id: "select:bodies" }, env);
+  assert.deepEqual([...all.session.click.selection].sort(), [a!.ref, b!.ref].sort(), "the hidden body is not selected (`dec_hidden_bodies` point 3)");
+  assert.equal(all.session.message, "selected bodies: 2");
+  const onB = { ...stateOf(s), menu: { x: 0, y: 0, items: [], plane: null, over: faceOf(s, b!, [0, 0, 1]) } as never };
+  const hid = reduce(onB, { type: "runAction", id: "view:hide" }, env);
+  assert.deepEqual(scene(hid.session).hiddenBodies ?? [], [b!.ref], "the body the right click was on is hidden");
+  const iso = reduce(onB, { type: "runAction", id: ISOLATE_ID }, env);
+  assert.deepEqual([...(scene(iso.session).hiddenBodies ?? [])].sort(), [a!.ref, c!.ref].sort(), "the body the right click was on is the one kept in view");
+  assert.deepEqual(iso.session.click.selection, [], "nothing is left selected");
+  const away = reduce({ ...stateOf(s), menu: { x: 0, y: 0, items: [], plane: null, over: null } as never }, { type: "runAction", id: "view:hide" }, env);
+  assert.equal(scene(away.session).hiddenBodies, undefined, "a right click on nothing still asks for a body");
+});
+
```

## view-14: fixed
- What was wrong: Ring > View > "Light and quality" did nothing.
- What was changed: `ringPick` (`app/src/main.ts`): the item opens the page's own window, as its key and the sun button do.
- How it was checked: Page (`v12.mjs`): after the ring item the window "Light and quality" is up (Light angle, Light height, Brightness, Soft light, Quality, Back to default, Close).
- Tests added or updated (not run): None (`main.ts`).
- Left for the owner: nothing
- Diff:
```diff
# app/src/main.ts
@@ -713,0 +722 @@ function ringPick(id: string): void {
+  if (id === "view:light") { closeMenus(); lookMenu.toggle(); return; } // (the page's own window, as its key and the sun button open it: the ring's item did nothing, `view-14`, `in_4151`)
```

## view-16: fixed
- What was wrong: The bottom bar kept the tooltip of the last tool after the tool was put away.
- What was changed: `app/src/ui/toolchip.ts`: the chip's title is cleared when no tool is on.
- How it was checked: Page (`f1.mjs`): title "" at start, "Line: stays on until a right click or the cross" with the Line tool, "" after Esc.
- Tests added or updated (not run): None (nothing tests `toolchip`).
- Left for the owner: nothing
- Diff:
```diff
# app/src/ui/toolchip.ts
@@ -319 +319 @@ export function createToolChip(host: HTMLElement, cancel: () => void, apply: (mo
-        said = "";
+        said = ""; chip.title = ""; // (no tool on: the tip of the last one does not stay on the bar, `view-16`, `in_4151`)
```

## Review
Reviewer's scripts: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/view/review/ (`r1.mjs` to `r6.mjs`), all run at port 5174. Checks after review: `npm run typecheck` clean, `python3 tools/check_i18n.py` OK, `python3 tools/check_words.py` OK. No test was run. The three test changes are new tests only; no existing assertion was changed.

- **view-03: kept.** `keyIntents` sends an unbound one-character key on only while a number is being typed and never with Ctrl or Alt; `typedOrRefused` already refused `. , + * / ( )` the same way, so only the set of signs grew. Seen (`r1.mjs`, `r6.mjs`): `5;5` and `5!` and `5#` say "that key is not allowed in a number box…" (the next digit still makes 55, as a refused letter does). Neighbours unchanged: `1+2` = 3, `2.5`, `-5`, `1 1/2` = 38.1, `2cm` = 20, `1'` = 304.8, `2*3`, `=2*3`, `(1+1)*4` = 8 all moved by the right amount with no message; `;` and `?` with nothing open do nothing; Ctrl+Z while typing is still undo; L after it still starts Line; a rectangle's size `30;` Tab `20` says the sentence and makes the rectangle.
- **view-08: corrected.** The false sentence is gone and nothing sticks: paste, quick undo, paste again still answers (the pre-existing "what was copied is gone", true there since the clipboard holds the copy that was undone); a deleted original still says it; figure paste twice fast makes two; ring Paste works. What I changed: the press that is not made was dropped in silence, where before the fixer's change the same press in the first part of the gap was answered "the model changed meanwhile: paste again". It now says the existing, already translated sentence "the model is still being worked out: try again in a moment" (`app/src/main.ts`, the `clipboard:paste` line in `dispatch`: `return;` became `return say("…")`, comment extended). Seen after the change (`r5.mjs rapid 50`): 10 presses 50 ms apart made 9 bodies, sentences seen were only "Pasted a copy of its own…" and the new one; 700 ms apart all 10 landed. Still for the owner: whether presses in the gap should be held and made.
- **view-09: kept.** Only `linear` and `circular` repeats exist, so the else branch is the round one. Seen (`r2.mjs`): round 2 over 0 refused with no step and the repeat open, then 90 typed and Enter made it (2 bodies, `angle 90`); 1 over 0 still allowed (nothing made, as before); 3 over -90 made; line 2 x 0 still refused and 3 x 25 made. The sentence says "distance" for degrees (left for the owner, as the fixer says).
- **view-10: kept.** The box goes back only when the state is the same but for the refusal message, so any other answer leaves the text as before. Seen (`r2.mjs`, `r3.mjs`): `1e9` shows 19 and applies 19 (repeat and Move); `1e.5` gives 1.5; `10+5` = 15; `3cm` = 30; `1+2` Backspace `3` = 4; `ab4` stays and Enter says it is not a parameter; `2cm` stays. Noted: with the whole number selected, `;` then `7` gives 77 (the refused key no longer replaces the selection), shown and applied alike.
- **view-12: kept.** Agrees with `dec_hidden_bodies` point 3 and with the Bodies list's own "all" (`bodies.ts:39`, which already left hidden bodies out). Seen (`r4.mjs`): one hidden, Ctrl+A selects 1, Delete leaves the hidden one (volume 16000), undo restores; ring Select > All bodies the same; while isolated Ctrl+A takes only the body in view.
- **view-13: kept.** Seen (`r4.mjs`): right click on a body, nothing selected: Hide body hides it, Isolate keeps it and leaves nothing selected; with another body selected the selection wins (the selected one is hidden); with one body Isolate is still answered "there is no other body in view to hide"; from empty space Hide body hides nothing; Isolate with a selection and Exit isolate as before.
- **view-14: kept.** Same call as the key and the sun button (`lookMenu.toggle()`), so choosing it with the window open closes it, as they do. Seen: window opens from empty space and from a body.
- **view-16: kept.** Seen: title empty at start, set for Line, Rectangle, Circle and Move, empty after Esc each time.
