# Second tester: area `view` (verification of FINDINGS.md)

All re-runs: fresh page each, 1280x800, headless Chromium, http://localhost:5173/?demo=box unless said. My scripts and screenshots: `/tmp/claude-0/s/782312896254/scratchpad/t/view/verify/` (v1, v3, v6, v8, v10, v11, v12, v15, v19 `.mjs`). Nothing in the repository was changed; no test was run.

Summary: 19 findings. Re-run 15: confirmed 14 (two of them only in part), not reproduced 1 (view-19). Not re-run 4 (cosmetic / idea / naming).
Classes: fix-obvious 8 (03 in part, 08, 09, 10, 12, 13, 14, and 16 which was not re-run), larger-work 3 (04, 06, 11), owner-decision 7 (01, 02, 05, 07, 15, 17, 18), not-a-bug 1 (19).

A note for every repair that adds a sentence: `tools/check_i18n.py` wants each new text in `app/src/locales/en.ts` and all 22 language files, so the repairs below reuse sentences that exist wherever they can.

---

## view-01  Typed Rotate angle is absolute, typed Move is relative
- Verdict: **confirmed** (v1.mjs `90,360,30,30,1rad`). 90 -> step rotate 90 (bbox 20x40). 360 -> step rotate -90 (back to 40x20). 30 -> step 30. 30 again -> no step, no message. The box opens empty each time.
- Cause: `app/src/interaction/operations.ts:1393-1402` (`opCommand`): a typed body turn is `stepsBetween(bodyTurn(scene, part), rotTarget(...))`, i.e. the turn from how the body stands now to the angle typed; `if (!steps.length) return null` is the silent nothing. The comment says so on purpose: "angles typed in the bubble: the body is turned to exactly those". `turnAngles` (`:1241`) is "the three angles of the body's turn ... what the bubble shows and sets".
- Intent: written as intended in the code; no decision entry states it for the rotate box. The owner's words for the mover (`docs/human-input.md:1150`): "its position should be relative based off the the starting point, but absolute within the move operation". Rotate is absolute across operations, which that sentence does not ask for.
- Class: **owner-decision**. Choice: (a) typed angle is relative to the start of this Rotate, as Move is; or (b) keep absolute and open the box showing the angle the body is at, and say something when the typed angle is the one it already has.

## view-02  "1rad" in the Rotate box turns 1 degree
- Verdict: **confirmed in numbers, "no word" refuted** (v3.mjs with ROT=1). Each of r, a, d is refused and the bar says at once "That key is not allowed in a number box (digits, + - * /, brackets, a unit)"; the box keeps "1"; Enter sets 1 degree. The first tester read the message only after Enter, when it is gone.
- Cause: `app/src/interaction/control/modal.ts:687-695` (`typedOrRefused`): a letter that the box does not take leaves the number as it is and sets that message.
- Intent: `dec_typed_numbers_are_read` (accepted): "A typed number is read, or refused in view; never changed without saying". This is the refusal in view.
- Class: **owner-decision** (as decided). Small remark only: the message offers "a unit" in a box of degrees that takes none.

## view-03  "1e9" moves 19 mm, "1e-9" -8 mm, "5;5" 55 mm
- Verdict: **confirmed in part** (v3.mjs; screenshot `verify/v3-1e9.png`). `1e9`: the `e` is refused with the same message in the bar while the box shows 19 (seen on screen), so it is not silent: as decided (`dec_typed_numbers_are_read`). `5;5`: the `;` is dropped with **no message** (msg null after each key), Enter moves 55 mm (bbox x 35..75). That part contradicts the same decision ("never changed without saying").
- Cause: `app/src/interaction/control/modal.ts:689`: only letters and `"` (and, with a box open, `. , + * / ( )`) go through the path that says a key was refused; any other character (`; = : ! ? # & _ %` ...) goes straight to `typedKey`, which drops it quietly.
- Class: **fix-obvious** (for the punctuation; severity lowered to confusing).
- Fix (`app/src/interaction/control/modal.ts`, `typedOrRefused`, one line):
  ```diff
  -  if (!/^[A-Za-z"]$/.test(key) && !(boxOpen && /^[.,+*/()]$/.test(key))) return typedKey(s, key);
  +  if (!/^[A-Za-z"]$/.test(key) && !(boxOpen && key.length === 1 && !/^[0-9 \-]$/.test(key))) return typedKey(s, key); // (any other sign the box does not take is said too, not dropped: `5;5` was 55, `view-03`)
  ```
  The lines after it already say the message only when the key changed neither the texts nor the message, so a sign a box does take (`=`, `_`, `'` where a formula or a foot mark is read) is untouched. Uses the existing sentence (no locale change).
- Tests: no test in `app/test` names `typedOrRefused` or sends a punctuation key as `{type:"typed"}` (grep). `lockedbox.test.ts`, `pencilnumber.test.ts`, `gear.test.ts` type into boxes with digits and letters only; no assertion should change.

## view-04  99999999999999999999 mm Move is accepted: volume 0, bbox min = max = 1e20
- Verdict: **confirmed** (v3.mjs): step move 1e20, kernel volume 0, bbox x 1e20..1e20, "Nothing in view: Reset camera".
- Cause: `app/src/interaction/control/modal.ts:450-468` (`commitOp`) refuses only what `nothingLeft` (`operations.ts:1003`) names: a scale out of range and a push of 0. No length has an upper bound anywhere (no limit constant exists in `shared/settings.ts`), so the kernel gets 1e20 and double precision swallows the 40 mm body.
- Intent: `in_2670` item 4: "The input is supposed to cap the limit of the number the user can input and flash red ... 'Limit of [x] before invalid geometry'" (built for gears, fasteners and the number of copies only).
- Class: **larger-work** (small in code, but not contained): it needs a number the owner has not given (the largest length the app takes), the same bound for every length box (move, extrude, sketch sizes, repeat distance) and for a dragged arrow, and a sentence in 23 locale files. Decision wanted: the limit (for instance 100 m).

## view-05  Wording: "10/0 is not a number yet...", "Abc is not a parameter"
- Verdict: not-retested. Class: **owner-decision** (wording; a truer sentence for a division by 0 is a new text in every language; the bar capitalises every message's first letter by design).

## view-06  Typed Move along the normal of a flush mate becomes a sideways move
- Verdict: **confirmed, and worse than reported** (v6.mjs; 4 runs). After Mate: flush faces, body 2 selected, M, 0 Tab 0 Tab N Enter:
  - N = 0.5 and N = 3: refused as designed: "the mates of this body leave it nowhere to go that way ... or press "Move the mated bodies with it"".
  - N = 30: step `move vx 0.044878 vy 0 vz 0`, no message (bbox max x 70 -> 70.044878).
  - N = 300: step moves the body **4.9 mm in X** (bbox max x 70 -> 74.908549), nothing in Z, no message.
  The leftover grows with the square of the distance asked.
- Cause: `app/src/operation/matesolve.ts:188-190` (`solveDriven`): the pose is found by least squares with the mate weighted 1000 against the pull toward the pose asked, then put "onto the mates exactly, by the smallest step"; for a move the mate forbids, the first stage tilts the body a little and the second stage takes the tilt out about another point, which leaves a sideways shift of second order. `app/src/interaction/mate.ts:400` (`heldCommand`) calls anything under 0.01 mm "nowhere to go"; 0.045 mm and 4.9 mm are over it, so the leftover is made as a step (`poseCommands`, `mate.ts:369`) and the refusal of `runop.ts:109-125` never runs.
- Intent: contradicts `dec_body_mates` (accepted), "A release makes only the held pose (`in_340`)": "When the mates leave it nowhere to go that way nothing is made and the message says so."
- Class: **larger-work** (the solver). A guard that would catch this exact case, not applied and not proven for a slanted move: in `heldCommand`, when `asked` is a plain move with no `grab`, drop a held pose whose shift has under 0.01 mm along the direction asked. A move partly along the normal would still carry the sideways leftover, so the solver itself wants the repair (for a plain move the pull could be projected onto the mates' free directions instead of minimised against them).
- Tests: a grep of `app/test` for `heldCommand`, `constrainedMotion` and `solveDriven` named no file.

## view-07  "Flush" turns a body over (other CAD: flush = level, same way)
- Verdict: not-retested as a finding (the flip itself was seen in v6: two rotate steps of 180, body 1 at z 20..40). Class: **owner-decision**: `dec_body_mates` and the owner's `in_338` use "flush" for face on face at a gap of 0; a rename or a preview is a product choice.

## view-08  Quick Ctrl+V loses pastes and says "what was copied is gone"
- Verdict: **confirmed** (v8.mjs). 10 presses 80 ms apart: 9 landed (11 bodies, not 12) and the message "what was copied is gone" was seen in passing; at 1500 ms apart all 10 landed and the message never came. Flaky in count (first tester: 7 of 10), steady in kind.
- Cause: `app/src/main.ts:3924-3937` (`pasteBodiesFlow`): after a paste the clipboard is the copy's name-to-be (`r.expected`), and the copy is in the scene only when the kernel's thread has answered (`selectWhenMade`, `:4287`). A Ctrl+V in that gap finds no such part: `pasteBodiesPlan` (`modal.ts:2053`) gives null, the key falls through to `doPaste` and `modal.ts:2070` says "what was copied is gone". A press while the copy is still being made is dropped by `movedOn` ("the model changed meanwhile: paste again").
- Intent: none asks for it; the message is false.
- Class: **fix-obvious**.
- Fix (`app/src/main.ts`, two places; the press that comes while the paste before it is still being made or has not arrived is held back, not answered with a false sentence):
  ```diff
   let selectWhenMade: { refs: Ref[]; cursor: number } | null = null;
  +let pasteBusy = false; // (a body paste is being made: a Ctrl+V meanwhile is not another paste of a body that is not there yet, `view-08`)
  ```
  ```diff
     if (i.type === "runAction" && i.id === "clipboard:paste") { // (a body pasted stands alone: ...)
  +    if (pasteBusy || selectWhenMade) return; // (the copy before this one has not arrived: "what was copied is gone" was said of it, and was not true)
       const plan = pasteBodiesPlan(state);
  -    if (plan) { void pasteBodiesFlow(plan); return; }
  +    if (plan) { pasteBusy = true; void pasteBodiesFlow(plan).finally(() => { pasteBusy = false; }); return; }
     }
  ```
  (Dropping the extra presses is the smaller of the two repairs the first tester named; queueing them so every press lands is the other and is a little more code.)
- Tests: `app/test/paste.test.ts`, `independent.test.ts`, `menutips.test.ts`, `tools.test.ts`, `gizmo.test.ts`, `arcs.test.ts`, `awaiting.test.ts` send `clipboard:paste` to the reducer; none goes through `main.ts`, no assertion changes.

## view-09  Round repeat takes 0 degrees and adds a step that makes nothing
- Verdict: **confirmed** (v10.mjs 'Round repeat' `2|0`): step `pattern circular count 2 angle 0`, volume 16000, one body, no message.
- Cause: `app/src/interaction/control/modal.ts:2179` (`doRepeatApply`): the "would lie on each other" refusal is computed only for `linear` (`const flat = linear ? ... : undefined`).
- Intent: the same case of Line repeat is refused (`view-03` of the earlier round, `in_2670`); nothing asks for a dead step.
- Class: **fix-obvious**.
- Fix (`app/src/interaction/control/modal.ts`, `doRepeatApply`):
  ```diff
  -  const flat = linear ? [[0, 1], [2, 3], [4, 5]].find(([n, d]) => vals[n!]! > 1 && Math.abs(vals[d!]!) < 1e-9) : undefined;
  +  const flat = linear ? [[0, 1], [2, 3], [4, 5]].find(([n, d]) => vals[n!]! > 1 && Math.abs(vals[d!]!) < 1e-9) : vals[0]! > 1 && Math.abs(vals[1] ?? 0) < 1e-9 ? [0, 1] : undefined; // (round: copies spread over 0 degrees lie on each other too, `view-09`)
  ```
  It reuses `COPIES_FLAT` ("copies 0 apart would lie on each other: give the distance between them"); "distance" is loose for degrees, a sentence of its own would be a new text in every language. (`patternValues` for a round repeat is `[count, degrees]`: the two boxes in that order.)
- Tests: `featurerepeat.test.ts`, `independent.test.ts`, `gizmo.test.ts`, `copynames.test.ts` and others apply round repeats; an assertion would change only if one applies a round repeat of more than one copy over 0 degrees, and grep shows none asking for that.

## view-10  Repeat boxes show "1e9" / "abc" but apply 1 / 2
- Verdict: **confirmed** (v10.mjs 'Line repeat' `|1e9`, `abc|`). Box reads "1e9", step has dx 1 (volume 16400, bbox x -20..21); box reads "abc", 2 copies made. One correction: the message "that key is not allowed in a number box (digits, + - * /, brackets)" is up **before** Enter, not only afterwards; what is wrong is that the box keeps showing the refused text.
- Cause: `app/src/ui/chip.ts:117` + `:159`: the box is a real text input; each keystroke sends the whole text (`h.entry`), `doEntry` (`modal.ts:862`) refuses a text that is not a number and keeps the last good one, and the chip never writes the kept text back while the box has the focus ("what is being typed in the bubble is left alone").
- Intent: contradicts `dec_typed_numbers_are_read` (what is shown is not what is used).
- Class: **fix-obvious** (two files).
- Fix: the page tells the chip whether the text was taken, and the chip puts the last taken text back when it was not.
  `app/src/main.ts:247`:
  ```diff
  -  entry: (field: number, text: string) => dispatch({ type: "entry", field, text }),
  +  entry: (field: number, text: string): boolean => { const was = state; dispatch({ type: "entry", field, text }); return !(state.session.message === "that key is not allowed in a number box (digits, + - * /, brackets)" && state.op === was.op && state.repeat === was.repeat && state.tool === was.tool); }, // (false: the text was refused and nothing of it is kept, so the box goes back to what is, `view-10`)
  ```
  `app/src/ui/chip.ts`:
  ```diff
  -  entry(field: number, text: string): void;
  +  entry(field: number, text: string): boolean | void;
  ```
  ```diff
  -          input.addEventListener("focus", () => { input.select(); h.focus?.(true); });
  +          let taken = "";
  +          input.addEventListener("focus", () => { taken = input.value; input.select(); h.focus?.(true); });
             input.addEventListener("blur", () => h.focus?.(false));
  -          input.addEventListener("input", () => h.entry(f.index ?? i, input.value));
  +          input.addEventListener("input", () => { if (h.entry(f.index ?? i, input.value) === false) input.value = taken; else taken = input.value; }); // (a refused key does not stay in the box: it showed 1e9 and applied 1, `view-10`)
  ```
  It errs on the safe side: anything that changed the operation counts as taken. To be looked at when applied: that `dispatch` is synchronous for `entry` (it is for the other chip handlers), and the second chip for many fields (`showWin`, `chip.ts:55-65`) has its own inputs.
- Tests: `lockedbox.test.ts`, `keeplinks.test.ts`, `pushwhole.test.ts` call `doEntry` in the reducer; the reducer is not changed, no assertion changes. Nothing tests `ui/chip.ts`.

## view-11  A model over about 4 m cannot be seen whole
- Verdict: **confirmed** (v11.mjs; `verify/v11-out.png`): body 6000 x 4000 x 2500 (volume 6e10), Home gives distance 5000 at target (2987, 2000, 1250); 40 notches out: still 5000; one face fills the screen.
- Cause: `app/src/shared/settings.ts:46` `maxDistance: 5000`, applied in `interaction/camera.ts:88` (zoom), `:156` (`frame`, what Home uses), `:200-208`, `:227` and `interaction/control/viewing.ts:95, :165`. The cap is a constant, so a fit that needs more is cut to it.
- Intent: no decision asks for 5 m; the cap was made firm for `camera-06` / `view-02` (the target ran off to millions of mm). `dec_scope_real_cad` argues the other way.
- Class: **larger-work**: the cap should follow the size of the model (eight uses in two files, and the far clipping, the grid's fade and the depth precision go with the distance).

## view-12  Select all takes hidden bodies; Delete removes what is not on screen
- Verdict: **confirmed** (v12.mjs). Body 2 hidden with the eye; Ctrl+A: selection `[b/x_s_002/o, b/x_s_003/o]`, "Selected bodies: 2"; Delete: kernel volume 0, no bodies; Ctrl+Z brings both back.
- Cause: `app/src/interaction/control/select.ts:79` (`doSelectBodies`): every part of kind body is taken, with no look at `hiddenBodies`.
- Intent: contradicts `dec_hidden_bodies` (accepted), point 3: "A hidden body, and its faces, edges and corners, cannot be hovered, selected, boxed, snapped to or sketched on".
- Class: **fix-obvious**.
- Fix (`app/src/interaction/control/select.ts`):
  ```diff
  +import { isBodyHidden } from "../../operation/commands.ts";
  ...
   export function doSelectBodies(s: AppState): AppState {
  -  const refs = Object.values(sceneOf(s.session).parts).filter((q) => q.kind === "body").map((q) => q.ref);
  +  const sc = sceneOf(s.session);
  +  const refs = Object.values(sc.parts).filter((q) => q.kind === "body" && !isBodyHidden(sc, q.ref)).map((q) => q.ref); // (a hidden body is not selected, `dec_hidden_bodies` point 3: Ctrl+A and Delete took what was not on screen, `view-12`)
  ```
  (`isBodyHidden` is exported at `operation/commands.ts:324`. With every body hidden the existing sentence "no bodies to select: make a body first" comes; loose, but no new text.) Not part of this repair: Home also frames hidden bodies.
- Tests: `app/test/menutips.test.ts:73-84` ("Select has All bodies") has no hidden body; its assertions stand.

## view-13  Hide body / Isolate from a right-click on a body ask for a selection
- Verdict: **confirmed** (v12.mjs, second half): right-click body 1's top > View > Hide body: nothing hidden, bar says "Select a body to hide (Esc to leave)".
- Cause: `app/src/interaction/control/modal.ts:1283-1287` (`view:hide`) and `:1379` (`ISOLATE_ID` -> `doIsolate(closed)`) read the selection only; the part the ring was opened on (`s.menu?.over`) is used by Delete (`:1096`), Copy (`:1416`) and the operations (`:1420`) but not here.
- Intent: the same case was accepted as a defect and repaired for Repeat > Copy (`view-08` of the earlier round, comment at `modal.ts:2041`). Nothing asks for the difference.
- Class: **fix-obvious**.
- Fix (`app/src/interaction/control/modal.ts`):
  ```diff
     if (id === "view:hide") { // the selected bodies are hidden (the eye of a body is in the View menu, `in_697`)
       const sc = sceneOf(s.session);
  -    const refs = selectedBodies(sc, selectionOf(s.session));
  +    const under = s.menu?.over && !selectionOf(s.session).length && sc.parts[s.menu.over]?.origin === "body" ? [s.menu.over] : []; // (nothing selected: the body the right click was on, as Copy takes it, `view-13`)
  +    const refs = selectedBodies(sc, [...selectionOf(s.session), ...under]);
  ```
  ```diff
  -  if (id === ISOLATE_ID) return doIsolate(closed);
  +  if (id === ISOLATE_ID) { const over = s.menu?.over; return doIsolate(over && !selectionOf(s.session).length && !isolatedNow(s).length && sceneOf(s.session).parts[over]?.origin === "body" ? { ...closed, session: { ...closed.session, click: { ...closed.session.click, selection: [over] } } } : closed); } // (`view-13`)
  ```
  (`isolatedNow` is already imported, `modal.ts:39`. To check when applied: that `origin === "body"` is what a body's own row has as well as its faces, as `doCopyCapture` assumes.)
- Tests: `app/test/assemblyaids.test.ts:109-127` runs Isolate with a selection and with none, without a menu: unchanged. `presets.test.ts` / `tools.test.ts` only list `view:hide`.

## view-14  Ring > View > "Light and quality" does nothing
- Verdict: **confirmed** (v12.mjs, end): panel null, no message, nothing on screen.
- Cause: `app/src/interaction/control/pointer.ts:381` puts `view:light` in the ring; `app/src/main.ts:676-714` (`ringPick`) has no case for it and dispatches `runAction view:light`, which the reducer does not know. Only the key's path opens the window (`main.ts:737`, `runFromKey`) and the sun button (`:1145`).
- Class: **fix-obvious**.
- Fix (`app/src/main.ts`, `ringPick`, before the last line):
  ```diff
     if (id === INSERT_ID) { void importDialogFlow(undefined, "click"); return; }
  +  if (id === "view:light") { closeMenus(); lookMenu.toggle(); return; } // (the page's own window, as its key and the sun button open it: the ring's item did nothing, `view-14`)
     dispatch({ type: "runAction", id });
  ```
- Tests: none reach `ringPick` (it is in `main.ts`); no test names `view:light`.

## view-15  Short orbit drag in a straight view is swallowed; Home stays straight
- Verdict: **confirmed** (v15.mjs): after X, a 64 px drag (fast and slow) leaves azimuth 0, elevation 0, straight true; 144 px turns it (-0.362, -0.242); X then Home: still straight, distance 93.
- Cause: `app/src/shared/settings.ts:49` `leaveStraightPx: 60`, used at `interaction/control/viewing.ts:40`.
- Intent: the owner's own words, `in_193`: "lets make it so that it is a little bit hard to exit orthographic view ... you need to rotate a bit into 3d before it snaps out of ortho".
- Class: **owner-decision** (as asked). Whether Home should also go back to the 3D home view is a product choice.

## view-16  The bottom bar keeps the tooltip of the last tool
- Verdict: not-retested (cosmetic). Cause read: `app/src/ui/toolchip.ts:318-324`: when no tool is on, the chip's parts are hidden but `chip.title` (set at `:357-375`) is never cleared.
- Class: **fix-obvious**. Fix: in that `if (!on) {` block add `chip.title = "";`. No test names `toolchip`.

## view-17  Measure between two parallel edges gives only "Middle to middle"
- Verdict: not-retested (idea). Class: **owner-decision** (a new number in the Measure panel).

## view-18  Cross section stays on with no word on screen
- Verdict: **confirmed for "no word"** (v15.mjs, `verify/v18-esc.png`): after View > Cross section and Esc the bodies are drawn cut and hatched, the screen has no text saying a section is on, and the bar holds one eye button. In my run (the view had been turned) the plane lay level at z = 10 and cut both bodies, so "one body vanishes whole" depends on where the plane is offered; not re-tried at the first tester's view.
- Intent: `dec_cross_section`: a view, not a cut, a plane of the model; it does not speak of a label.
- Class: **owner-decision** (a "Section on: Exit" chip, as Isolate and Exploded have, is new design).

## view-19  Seen once: Line repeat with defaults and Enter made nothing
- Verdict: **not-reproduced**: 6 of 6 fresh pages made the 2 bodies (v19.mjs; Enter 0, 50, 200, 1000, 0, 50 ms after the ring item), on top of the first tester's 5 of 6. The repeat is open in state (`repeat: true`) before Enter even at 0 ms.
- Class: **not-a-bug** (most likely a click of the harness that missed the ring item on the shared machine).
