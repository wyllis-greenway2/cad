// THE OPERATION BAR (`in_664`, `dec_ui_unification`): the one place that says what is open, with its options and its apply and cancel. On a mouse it is a pill at the top; on a finger it is at the bottom, with undo and redo in it.
// The sketching tool that is on (`in_193`): a little pill at the top of the page with the tool's icon and a cross; the tool stays on until a right click or this cross puts it away. Once a figure has been made the cross becomes a check (the work is done, the check puts the tool away: it is not a cancel, `in_283`) and it flashes green, fading, at every figure and every operation that opens, to show it is there to press.
import { iconSvg } from "./icons.ts";
import { t as tr } from "../shared/i18n.ts";
import { choiceRow, pillCss, pulsePill, pulseWarn, scrollCue, roundButton, textButton, smallWindow, onPress, windowFrame, WINDOW, ICON_AT, COARSE, BAR_BTN, TOUCH_MIN } from "./look.ts";
import { plainField } from "./plainfield.ts";
import { slot, SLOT, collapseToggle } from "./slot.ts";
import { createLongHint } from "./longhint.ts";
import type { Option } from "../interaction/options.ts";
import { C, LAYER, PULSE_ROOM, RADIUS, SHADOW, SPACE, fontOf, halfOf, lineOf } from "../shared/style.ts";

export function createToolChip(host: HTMLElement, cancel: () => void, apply: (mode: string) => void, pick: (o: Option) => void = () => {}, undo: () => void = () => {}, redo: () => void = () => {}, exitSketch: () => void = () => {}, cutView: () => void = () => {}, offsetPlane: () => void = () => {}, normalTo: () => void = () => {}, act: (id: string) => void = () => {}, renameSketch: (name: string) => void = () => {}, renameSel: (id: string, name: string) => void = () => {}) {
  const chip = document.createElement("div");
  chip.style.cssText = `display:none;align-items:center;flex-wrap:nowrap;overflow:hidden;min-width:0;padding:5px;margin:-5px;gap:${SPACE.row};color:${C.ink};user-select:none;-webkit-user-select:none;touch-action:manipulation`; // (the padding holds the 4px breathing ring of Exit sketch (`sketchBreath`), which the overflow cut at the top and bottom; the negative margin keeps the bar's height) (the operation bar stands in the full width strip at the bottom, with the words, `in_2125`, `in_2166`)
  const icon = document.createElement("span");
  icon.style.cssText = `display:inline-flex;align-items:center;justify-content:center;flex:none;box-sizing:border-box;width:${BAR_BTN}px;height:${BAR_BTN}px;border-radius:${RADIUS.circle};background:${C.paper};border:${lineOf(C.lineSoft)};color:${C.ink}`; // (the same size and look as every control of the bar, `in_2770`, `in_2956`: the operation's own icon, a plain one while there is nothing to apply)
  const x = roundButton({ icon: "cross", size: BAR_BTN, tone: "light" });
  x.addEventListener("click", (e) => { e.stopPropagation(); if (x.dataset.mode === "exitSketch") exitSketch(); else if (x.dataset.action) act(x.dataset.action); else cancel(); }); // (the cross of an open sketch leaves it in one tap, Esc would first let a selection go; the cross of Isolate or a waiting file runs its own action, `in_2815`)
  // THE OPERATION'S BUTTON (`in_2956`): once there is something to apply, the operation's own icon is the button that applies it (it was a check beside the icon): it breathes blue as Exit sketch does, a press applies and puts the tool away as a right click does, and a green check flashes where it was. A cross still cancels.
  const tick = roundButton({ icon: "check", size: BAR_BTN, tone: "light" });
  /** The pulsing button wears the operation's icon, and a check while a mouse or a pen is over it. */
  let tickIcon = "", tickOver = false;
  const drawTick = (): void => {
    const size = tickOver ? "26" : "22";
    tick.innerHTML = iconSvg(tickOver ? "check" : tickIcon);
    tick.querySelector("svg")?.setAttribute("width", size); tick.querySelector("svg")?.setAttribute("height", size);
  };
  tick.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") { tickOver = true; drawTick(); } });
  tick.addEventListener("pointerleave", () => { if (tickOver) { tickOver = false; drawTick(); } });
  /** The green check that flashes where the button was: it takes the button's place in the row, so what is beside it does not slide under it, and fades out there (`in_2967`). */
  let ghostEl: HTMLElement | null = null;
  const ghost = (): void => {
    if (tick.style.display === "none") return;
    const g = document.createElement("div");
    g.innerHTML = iconSvg("check");
    g.style.cssText = `box-sizing:border-box;display:inline-flex;flex:none;align-items:center;justify-content:center;width:${BAR_BTN}px;height:${BAR_BTN}px;border-radius:${RADIUS.circle};background:${C.tickFlash};border:${lineOf(C.teal)};color:${C.ink};margin-left:${tick.style.marginLeft};opacity:1;transition:opacity .7s ease-out .3s;pointer-events:none`;
    ghostEl?.remove(); ghostEl = g; fitSig = ""; fit();
    requestAnimationFrame(() => { g.style.opacity = "0"; });
    setTimeout(() => { if (ghostEl === g) { ghostEl = null; g.remove(); fitSig = ""; fit(); } }, 1100);
  };
  tick.addEventListener("click", (e) => { e.stopPropagation(); tickOver = false; drawTick(); ghost(); apply(tick.dataset.mode ?? ""); });
  const hint = createLongHint(true); // (the instruction wraps, never cut off; on a finger a long one shows its first sentence and a control for the rest, `in_2809` item 3)
  const words = hint.el;
  words.style.display = "none"; words.style.font = fontOf("body", "strong");
  const options = document.createElement("span");
  options.style.cssText = `display:none;gap:${SPACE.close};align-items:center`;
  // undo and redo, for a finger: they are in the bar, which is at the bottom, where a thumb reaches (`in_664`)
  const round = (name: string, title: string, fire: () => void): HTMLElement => { const b = roundButton({ icon: name, size: BAR_BTN, tone: "light", title }); onPress(b, fire); return b; };
  // Exit sketch (`in_1375`): while the view is cut along the plane being sketched on, this leaves it (the cut goes with the tool)
  let sketchNow: string | null = null; // (the name of the open sketch, for the pencil of Exit sketch)
  const leave = document.createElement("div"); // (the sketch's own button, full width on top of the bar: "Exit [name]" and a pencil that renames, `in_2969`)
  leave.setAttribute("role", "button");
  leave.title = "Exit sketch: the view is whole again";
  leave.dataset.guidePart = "exitSketch"; // (the guide points at it, `dec_learn_guide`)
  leave.style.cssText = `${pillCss("light", "bar")};display:none;width:100%;gap:${SPACE.loose};justify-content:space-between`;
  const leaveLabel = document.createElement("span");
  leaveLabel.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0";
  const leavePen = document.createElement("span");
  leavePen.innerHTML = iconSvg("pencil");
  leavePen.title = "Rename this sketch";
  leavePen.setAttribute("role", "button");
  leavePen.style.cssText = `flex:none;display:flex;align-items:center;justify-content:center;width:${BAR_BTN - 8}px;height:${BAR_BTN - 8}px;border-radius:${RADIUS.circle};margin-right:-10px`;
  const leaveX = document.createElement("span"); // (a cross at the left: this leaves)
  leaveX.innerHTML = iconSvg("cross");
  leaveX.style.cssText = `flex:none;display:flex;align-items:center;justify-content:center;width:${BAR_BTN - 8}px;height:${BAR_BTN - 8}px;margin-left:-10px`;
  leaveLabel.style.flex = "1"; leaveLabel.style.textAlign = "center";
  leave.append(leaveX, leaveLabel, leavePen);
  leavePen.addEventListener("click", (e) => { e.stopPropagation(); beginRename({ id: "", name: sketchNow ?? "", sketch: true }, true); });
  leave.addEventListener("click", (e) => { e.stopPropagation(); exitSketch(); });
  // while sketch mode is on the button breathes blue, slowly, so it is plain that a mode is open (`in_2397`); the blue is the selected blue
  pulsePill(leave);
  const leaveBreath = leave.style.animation; // (it breathes only while no apply button does: one pulsing button at a time, `in_2985`)
  pulsePill(tick);
  const tickBreath = tick.style.animation;
  let tickLive = false; // (the apply button breathes only when there is something to apply: an operation open, a figure half drawn or made, a tool with something made; a tool just chosen shows the button still, `in_2987`)
  // the cut view on and off while sketching (`in_1377`): the same cross section as the ring's, here along the sketch plane
  const cutB = round("section", "Cross section", cutView);
  cutB.style.display = "none";
  cutB.dataset.guidePart = "cut";
  // a plane at a distance from the sketch plane, to sketch on instead (`in_2143`): the ring's Offset plane, started from the bar
  const offsetB = round("offsetplane", "Offset plane: sketch on a plane at a distance from this one", offsetPlane);
  offsetB.style.display = "none";
  offsetB.dataset.guidePart = "offsetPlane"; // (the guide points at it)
  const ON_ICON = C.tealInk;
  // Normal to (`in_2183`): the one operation that turns the view square to a plane, the same as the circle menu's
  const normalB = round("normalTo", "Normal to: turn the view square to the sketch plane (pressed again: the back)", normalTo);
  normalB.style.display = "none";
  normalB.dataset.guidePart = "normalTo";
  host.appendChild(chip);
  // the name of the sketch or body that is selected: at the lower left of the bar, where the buttons stand, and typed over when pressed (`in_2770`)
  const nameBox = document.createElement("div");
  nameBox.style.cssText = `flex:none;height:${BAR_BTN}px;display:none;align-items:center;max-width:150px;font:${fontOf("body", "strong")};color:${C.ink};user-select:none;-webkit-user-select:none`;
  // the one name box of the bar, at its left: the name of the open sketch (a new one as an edited one, with its state beside it, `dec_detailed_display`) or, with no sketch open, of what is selected (`in_2816`)
  type Named = { id: string; name: string; sketch?: boolean; state?: string };
  let named: Named | null = null, editing = false, selected: { id: string; name: string } | null = null, openSketch: Named | null = null;
  const wanted = (): Named | null => openSketch ?? (selected ? { ...selected } : null);
  const refresh = (): void => {
    const want = wanted();
    if (editing && want && named && want.id === named.id && !!want.sketch === !!named.sketch) return; // (a name being typed is left alone: the frame would put the old one back at every redraw)
    if (JSON.stringify(want) === JSON.stringify(named) && !editing) return;
    named = want; showName();
  };
  const showName = (): void => {
    editing = false;
    nameBox.replaceChildren();
    if (!named) { nameBox.style.display = "none"; return; }
    nameBox.style.display = "flex";
    const w = document.createElement("span");
    w.textContent = named.name; w.title = named.sketch ? "Sketch name: press to rename" : "Press to rename"; w.setAttribute("aria-label", named.sketch ? "Sketch name" : "Name");
    w.style.cssText = `box-sizing:border-box;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 14px;height:${BAR_BTN}px;line-height:${BAR_BTN - 2}px;border-radius:${halfOf(BAR_BTN)};border:${lineOf(C.lineSoft)};background:${C.paper};touch-action:manipulation`; // (a button like the others of the bar: pressing it opens the name for typing, `in_2959`)
    w.addEventListener("pointerenter", () => { w.style.borderColor = C.teal; w.style.background = C.tealHoverFill; });
    w.addEventListener("pointerleave", () => { w.style.borderColor = C.lineSoft; w.style.background = C.paper; });
    w.addEventListener("pointerdown", (e) => e.stopPropagation());
    w.addEventListener("click", (e) => { e.stopPropagation(); if (named) beginRename(named); });
    nameBox.append(w);
    if (named.state) { const st = document.createElement("span"); st.textContent = named.state; st.style.cssText = `margin-left:6px;white-space:nowrap;font:${fontOf("body")};color:${C.textMuted}`; nameBox.append(st); }
  };
  /** The name typed over where it stands: in the bar for a name of what is selected, floating above the keypad on a finger; the open sketch's name (the pencil of Exit sketch) always floats, for the bar has no box for it (`in_2969`). */
  const beginRename = (target: Named, forceFloat = false): void => {
    {
      const input = plainField(document.createElement("input"), "name");
      input.type = "text"; input.maxLength = 60; input.value = target.name; editing = true;
      // on a finger the box floats above the keypad (the bar is out of sight while the keypad is up, and a box in it would be under the keys; moving the bar's own box lost the focus, `in_2955`)
      const floating = smallWindow() || forceFloat;
      input.style.cssText = floating ? `box-sizing:border-box;height:${BAR_BTN}px;flex:1;min-width:0;padding:0 12px;border:${lineOf(C.teal, "bold")};border-radius:${halfOf(BAR_BTN)};background:${C.paper};color:${C.ink};font:${fontOf("large", "strong")}` : `box-sizing:border-box;height:${BAR_BTN}px;width:150px;padding:0 10px;border:${lineOf(C.teal, "bold")};border-radius:${halfOf(BAR_BTN)};background:${C.paper};color:${C.ink};font:inherit`;
      let editor: HTMLElement | null = null;
      let done = false;
      const finish = (keep: boolean): void => { if (done) return; done = true; editor?.remove(); const v = input.value.trim(); if (keep && v && v !== target.name) { if (target.sketch) renameSketch(v); else renameSel(target.id, v); } showName(); };
      input.addEventListener("keydown", (k) => { k.stopPropagation(); if (k.key === "Enter") finish(true); else if (k.key === "Escape") finish(false); });
      input.addEventListener("pointerdown", (k) => k.stopPropagation());
      input.addEventListener("blur", () => finish(true));
      if (floating) {
        editor = document.createElement("div");
        editor.style.cssText = `position:fixed;left:8px;right:8px;bottom:calc(var(--keypad-h, 0px) + 8px);z-index:${LAYER.topButton};display:flex;align-items:center;gap:${SPACE.row};box-sizing:border-box;padding:6px;border-radius:${halfOf(BAR_BTN + 12)};background:${C.paper};border:${lineOf(C.line)};box-shadow:${SHADOW.control}`;
        editor.append(input);
        document.body.appendChild(editor);
      } else nameBox.replaceChildren(input);
      input.focus(); input.select();
    }
  };
  // THE ROW OF CONTROLS (`in_2968`, `dec_bar_overflow`): no + and no hidden row any more. The white bar holds what the operation has to press, in one row that wraps (in the order of the items), across the full width; the words of
  // the operation are a message of their own above it, under the notices. Shift, Undo, X Y Z, Redo and Delete stand in the view, above the bar, as on a desktop (`ui/controls.ts`).
  const row = document.createElement("div"); // (the operation's controls, in their order)
  row.style.cssText = `display:flex;flex:1 1 0;align-items:center;justify-content:safe center;gap:${SPACE.row};min-width:0`;
  scrollCue(row); // (the middle of the bar: what the mode offers, scrolling between the cross that stays at the left and the apply button that stays at the right, `in_2969`)
  Object.assign(row.style, { paddingInline: `${PULSE_ROOM}px`, marginInline: `-${PULSE_ROOM}px` }); // (and the room at its two ends, where the first and the last button's glow shows)
  // a message folded away (`in_2952`): its round button stands in the row, a dot on it when other words came while it was folded
  const noteB = round("note", "Show the message", () => noteOpen());
  noteB.style.display = "none"; noteB.style.position = "relative"; noteB.dataset.guidePart = "barNote";
  const noteDot = document.createElement("span");
  noteDot.style.cssText = `position:absolute;right:-1px;top:-1px;width:10px;height:10px;box-sizing:border-box;border-radius:${RADIUS.circle};background:${C.teal};border:${lineOf(C.paper, "bold")};display:none`;
  noteB.appendChild(noteDot);
  // Teach me (`dec_mini_lessons`, `in_3149`): the graduation cap, on every operation or tool that a mini lesson teaches
  const teachB = textButton("", {});
  teachB.innerHTML = `${iconSvg("teach")}<span>Teach me</span>`; // i18n:ok markup; "Teach me" is a text node the page translator reads
  teachB.title = "Start the lesson for this operation";
  teachB.dataset.guidePart = "teach";
  teachB.style.cssText += `;display:none;flex:none;height:${BAR_BTN}px;box-sizing:border-box;gap:${SPACE.close};align-items:center;white-space:nowrap`;
  let teacher: { has(kind: string): boolean; run(kind: string): void } | null = null, onKind: string | null = null;
  teachB.addEventListener("click", (e) => { e.stopPropagation(); if (onKind) teacher?.run(onKind); });
  let noteOpen: () => void = () => {}, noteWanted = false;
  let awayNow = false, wantChip = false, chipEmpty = false;
  type Item = { id: string; el: HTMLElement; base: number; /** not on the bar now (it is in the window of the operation) */ away?: () => boolean };
  // the round buttons of the bottom line's status (a selected sketch's pencil and eye) stand in this row with the rest, after the name (`in_2970`)
  const inlineBox = document.createElement("span");
  inlineBox.style.cssText = `display:none;flex:none;align-items:center;gap:${SPACE.row}`;
  let inlineSig = "", inlineRuns: (() => void)[] = [];
  const items: Item[] = [
    { id: "name", el: nameBox, base: 20 }, { id: "inline", el: inlineBox, base: 70 }, { id: "icon", el: icon, base: 1000 }, 
    { id: "options", el: options, base: 80, away: () => inWin }, { id: "cut", el: cutB, base: 60 }, { id: "normalTo", el: normalB, base: 55 },
    { id: "offsetPlane", el: offsetB, base: 50 }, { id: "note", el: noteB, base: 85 }, { id: "teach", el: teachB, base: 40 },
  ];
  // ONE SCROLLING ROW (`in_3243`, `in_3247`, `dec_bar_overflow`): a small window has everything in the row, full screen at its far left and XYZ at its right end (`ui/controls.ts` owns them); the row starts at its
  // right end when the tool or the selection changes, and the message button and the apply button (or Exit) stick to its edges rather than leave it.
  let ends: { full: HTMLElement; xyz: HTMLElement } | null = null, dock: (on: boolean) => void = () => {};
  let sketchingNow = false, context = "", contextWas = "", touchedAt = -1e9, scrolled: () => void = () => {};
  const touched = (): void => { touchedAt = performance.now(); };
  row.addEventListener("pointerdown", touched); row.addEventListener("wheel", touched, { passive: true });
  row.addEventListener("scroll", () => { if (performance.now() - touchedAt < 1500) scrolled(); }, { passive: true }); // (a scroll by the person, not the row being placed)
  /** what the open operation says, for the messages (`main.ts`): it folds as they do; a window has it at its top instead */
  let said = "";
  const extras: HTMLElement[] = []; // (the page's own buttons of the bar, after the operation's: Back to 3D, Group, Isolate, the exits)
  words.style.maxWidth = "none"; // (the words of the operation are a message of the bottom line, `in_3243`; only the window of an operation with many options has them at its top)
  let fitSig = "";
  let small = false;
  const shownNow = (el: HTMLElement): boolean => el.style.display !== "none";
  function fit(): void {
    if (editing) return; // (a name is being typed: nothing is moved, a moved box loses the focus and the keypad closes under the finger, `in_2955`)
    small = smallWindow();
    const live = items.filter((it) => !it.away?.());
    const spoken = (host.querySelector("#status")?.textContent ?? "").trim() !== ""; // (a line of the guide or a message stands above the keypad too: only the tools give way, `in_3082`)
    dock(small);
    // (a small window: Exit gives its place to the apply button while an operation or a half drawn figure waits to be applied)
    if (sketchingNow) leave.style.display = small && shownNow(tick) && (tick.dataset.mode === "apply" || tick.dataset.mode === "drawing") ? "none" : "inline-flex";
    const sig = `${small}|${awayNow}|${spoken}|${wantChip}|${!!ghostEl}|${inWin}|${shownNow(x) ? 1 : 0}${shownNow(tick) ? 1 : 0}${shownNow(leave) ? 1 : 0}|${live.map((it) => (shownNow(it.el) ? 1 : 0)).join("")}|${nameBox.textContent}|${optionsShown}|${shown}|${noteWanted}|${context}`;
    if (sig !== fitSig) {
      fitSig = sig;
      const stay = live.filter((it) => shownNow(it.el));
      for (const el of [x, tick, leave]) el.style.flex = "none";
      const fromEnd = context === contextWas ? row.scrollWidth - row.clientWidth - row.scrollLeft : 0;
      contextWas = context;
      const inline = shownNow(leave);
      leave.style.width = "auto";
      leaveX.style.display = small ? "none" : "flex";
      leaveLabel.textContent = small ? tr("Exit") : tr("Exit {0}").replace("{0}", () => sketchNow ?? tr("sketch"));
      for (const el of [noteB, tick, leave]) Object.assign(el.style, { position: el === noteB ? "relative" : "", left: "", right: "", zIndex: "" });
      if (small) {
        // the order of the row: full screen, what the mode offers, the cross, the messages, the apply button, Exit, XYZ
        const note = shownNow(noteB), last = shownNow(tick) || inline;
        const kept: HTMLElement[] = [...stay.filter((it) => it.id !== "note").map((it) => it.el), ...(!inWin && shownNow(x) ? [x] : []), ...(note ? [noteB] : []), ...(!inWin && shownNow(tick) ? [tick] : []), ...(ghostEl ? [ghostEl] : []), ...(inline ? [leave] : [])];
        row.replaceChildren(...(ends ? [ends.full] : []), ...kept, ...(ends ? [ends.xyz] : []));
        chip.replaceChildren(row);
        row.style.flex = "1 1 0"; chip.style.justifyContent = "";
        row.style.justifyContent = kept.length ? "safe center" : "space-between"; // i18n:ok a CSS value
        const gap = parseFloat(SPACE.row) || 0, wide = (el: HTMLElement): number => el.offsetWidth + gap;
        const stuck = shownNow(tick) && !inWin ? tick : inline ? leave : null;
        if (note) Object.assign(noteB.style, { position: "sticky", left: "0px", right: `${last && stuck ? wide(stuck) : 0}px`, zIndex: "1" });
        if (stuck) Object.assign(stuck.style, { position: "sticky", right: "0px", left: `${note ? wide(noteB) : 0}px`, zIndex: "1" });
        host.toggleAttribute("data-bare", kept.length === 0);
        chipEmpty = false;
      } else {
        row.replaceChildren(...stay.map((it) => it.el));
        row.style.flex = "0 1 auto"; chip.style.justifyContent = "center"; row.style.justifyContent = "safe center"; // i18n:ok a CSS value
        chip.replaceChildren(...(inWin ? [] : [x]), row, ...(inWin ? [] : [tick]), ...(inline ? [leave] : []), ...(ghostEl ? [ghostEl] : [])); // (the cross stays at the left and the apply button at the right; the green flash stands where the apply button was, `in_2967`, `in_2969`)
        host.removeAttribute("data-bare");
        chipEmpty = !ghostEl && !inline && stay.length === 0 && (inWin || (!shownNow(x) && !shownNow(tick)));
      }
      row.scrollLeft = row.scrollWidth - row.clientWidth - fromEnd;
    }
    chip.style.display = small || ((wantChip || ghostEl || noteWanted || inlineRuns.length || extras.some(shownNow)) && !chipEmpty) ? "flex" : "none";
    const ticking = shownNow(tick) && tickLive;
    tick.style.animation = ticking ? tickBreath : "none";
    leave.style.animation = ticking ? "none" : leaveBreath;
    host.style.display = awayNow && !spoken ? "none" : "";
  }
  const tickBase = tick.style.background;
  /** green, fading out: "this is there to press" (`in_283`) */
  const flash = () => {
    tick.style.transition = "none";
    tick.style.background = C.tickFlash;
    void tick.offsetWidth; // (so the green is painted before it starts to fade)
    tick.style.transition = "background 1.6s ease-out";
    tick.style.background = tickBase;
  };
  // when the options are too many for the strip, the operation is a window of the History kind, as the gear creator is (`in_2125`): the words and the check at its top, the options under, the corner's cross cancels
  const win = document.createElement("div");
  win.style.cssText = `position:fixed;left:${SLOT.left}px;top:${SLOT.top}px;width:${SLOT.width}px;max-width:calc(100vw - ${SLOT.left + SLOT.clear}px);max-height:${SLOT.maxHeight};box-sizing:border-box;display:none;flex-direction:column;z-index:${LAYER.window};` + WINDOW + ";user-select:none;-webkit-user-select:none";
  host.appendChild(win);
  let inWin = false;
  const fold = collapseToggle("left"); // (the window folds to its words and the check without ending the operation, `in_2779`)
  const toWindow = (on: boolean): void => {
    if (on === inWin) return;
    inWin = on;
    if (on) {
      const { head, body } = windowFrame(win);
      head.style.cssText += `;display:flex;align-items:center;gap:${SPACE.row};min-height:${ICON_AT.size - 2}px;padding:0 4px 6px ${ICON_AT.size + 2}px`;
        words.style.flex = "1"; words.style.width = ""; words.style.textAlign = "";
        head.append(tick, words, fold); body.append(options);
      options.style.flexWrap = "wrap"; options.style.padding = "4px"; options.style.marginBlock = "0"; // (in the window the row does not scroll: its glow room and the margin that took it back go together, `in_2811`)
      words.style.maxWidth = "none"; win.style.display = "flex"; win.dataset.slotTitle = "Tool"; slot.take("tool", win, cancel);
    } else {
      slot.leave("tool"); win.style.display = "none"; words.style.maxWidth = "none"; words.style.width = "100%"; words.style.textAlign = "center"; host.insertBefore(words, chip);
      words.style.flex = "0 1 auto"; options.style.flexWrap = ""; options.style.padding = ""; options.style.paddingBlock = `${PULSE_ROOM}px`; options.style.marginBlock = `-${PULSE_ROOM}px`; // (back to the strip: the glow room of `scrollCue` again)
        fitSig = ""; fit();
    }
  };
  /** more than this many options, or this many letters in them, do not fit a strip: the operation is a window */
  const TOO_BIG = { options: 6, letters: 60 };
  /** the group of the options that are a drawing tool's (`options.ts`) */
  const TOOL_GROUP = "Draw";
  let shown = "";
  let optionsShown = "";
  let madeSeen = 0;
  chip.replaceChildren(x, row, tick);
  const api = {
    /** The icon of the tool or operation in the bar (null: none): what the guide reads, and what Teach me teaches. */
    kind: (): string | null => onKind,
    teach(t: { has(kind: string): boolean; run(kind: string): void }): void { teacher = t; },
    /** The Teach me button of what is in the bar, shown while there is a lesson for it (asked each frame: it goes while that lesson runs). */
    offerTeach(): void { const d = onKind && teacher?.has(onKind) ? "inline-flex" : "none"; if (teachB.style.display !== d) { teachB.style.display = d; fitSig = ""; fit(); } },
    /** The sketch or body that is selected, by its id and name (null: none), named at the left of the bar; a name being typed is left alone. */
    name(v: { id: string; name: string } | null): void {
      selected = v; refresh();
    },
    /** What the open operation says, to stand among the messages ("" none). */
    instruction: (): string => said,
    /** Full screen and XYZ, which a small window has in the row; `scroll` is told when the person scrolls it. */
    rowEnds(e: { full: HTMLElement; xyz: HTMLElement }, put: (inRow: boolean) => void, scroll: () => void): void { ends = e; dock = put; scrolled = scroll; fitSig = ""; fit(); },
    /** The round buttons the status line has (pencil, eye): drawn here, in the row of the bar's controls (`in_2970`). */
    inline(list: readonly { icon?: string; label?: string; title: string; pulse?: "warn"; run: () => void }[]): void {
      const sig = JSON.stringify(list.map((a) => [a.icon, a.label, a.title, a.pulse]));
      inlineRuns = list.map((a) => a.run);
      if (sig !== inlineSig) {
        inlineSig = sig;
        inlineBox.replaceChildren(...list.map((a, k) => { const b = a.icon ? roundButton({ icon: a.icon, size: BAR_BTN, tone: "light", title: a.title }) : textButton(a.label ?? "", {}); b.title = a.title; b.style.flex = "none"; b.style.whiteSpace = "nowrap"; onPress(b, () => inlineRuns[k]?.()); if (a.pulse === "warn") pulseWarn(b); return b; }));
        inlineBox.style.display = list.length ? "inline-flex" : "none";
        fitSig = "";
      }
      fit();
    },
    /** A button of the page's that stands in the bar's one row, shown and hidden by its own maker. */
    add(el: HTMLElement): void { extras.push(el); items.push({ id: `extra${extras.length}`, el, base: 90 }); el.remove(); fit(); },
    /** The keypad is up: the bar and the + are gone. */
    away(on: boolean): void { awayNow = on; },
    /** A message folded away stands in the row as a round button (`dot`: other words came meanwhile); pressing it calls `open`. */
    note(on: boolean, dot: boolean, open: () => void, warn = false): void { noteWanted = on; noteOpen = open; noteB.style.display = on ? "flex" : "none"; noteDot.style.display = on && dot ? "block" : "none"; if (warn) pulseWarn(noteB); else noteB.style.animation = ""; },
    /** Tell the page how tall the strip stands, so the status line and the X Y Z row keep above it. */
    publish(): void { document.documentElement.style.setProperty("--bar-h", `${(chip.parentElement ?? chip).offsetHeight}px`); },
    /** The tool that is on (its icon key and the words for the tooltip; `made` figures so far, `drawing` one half drawn), or an operation open that is applied with the check; or null. */
    update(tool: { kind: string; label: string; made?: number; drawing?: boolean; done?: boolean; /** the tool of rest (a sheet's Measure): shown, with nothing to put away */ rest?: boolean; /** what the guide and Teach me call it, when not `kind` */ teach?: string } | null, confirm: { kind: string; label: string; text?: string; done?: true; cancelOnly?: true; leaveAction?: string } | null = null, touch = false, opts: readonly Option[] = [], can: { undo: boolean; redo: boolean } = { undo: false, redo: false }, sketching = false, cutOn = true, sketchName: string | null = null, sketchStateText: string | null = null): boolean {
      const on = confirm ?? tool;
      onKind = confirm?.kind ?? tool?.teach ?? tool?.kind ?? null;
      // an open sketch with no tool in hand has its symbol and its cross in the bar, like every other mode (`in_2815`); with a tool on, the tool's entry is there and the word button leaves the sketch
      const bare = sketching && !on;
      // the word button Exit sketch (it breathes blue) is there the whole time a sketch is open, with a tool in hand or not: it went when the tool was put away, and left the person in a sketch with a bare cross to find (`in_2852`)
      leave.style.display = sketching ? "inline-flex" : "none";
      sketchNow = sketchName;
      { leave.title = `Exit ${sketchName ?? "sketch"}: the pencil renames it`; }
      if (sketching) leave.dataset.guidePart = "exitSketch"; else delete leave.dataset.guidePart; // (the guide points at it, `dec_learn_guide`)
      delete x.dataset.guidePart;
      x.dataset.mode = bare ? "exitSketch" : "";
      x.dataset.action = confirm?.leaveAction ?? "";
      openSketch = null; // (no name box while a sketch is open: it is named by choosing it after Exit sketch, `in_2968`)
      refresh();
      cutB.style.display = sketching ? "flex" : "none";
      normalB.style.display = sketching ? "flex" : "none";
      offsetB.style.display = sketching && confirm?.kind !== "offsetplane" ? "flex" : "none"; // (while the offset is open its apply button carries the same icon: one of the two is enough, `in_3145`)
      cutB.style.color = cutOn ? ON_ICON : "";
      cutB.title = cutOn ? "Cross section along the sketch plane: on (click to see the whole part)" : "Cross section along the sketch plane: off (click to cut the view along it)";
      wantChip = !!(on || sketching || named || noteWanted); chip.style.display = wantChip ? "flex" : "none";
      sketchingNow = sketching;
      context = `${on?.kind ?? ""}|${confirm?.kind ?? ""}|${sketching ? sketchName ?? "" : ""}|${selected?.id ?? ""}`;
      if (!on) {
        said = "";
        madeSeen = 0; optionsShown = ""; tick.style.display = "none"; options.style.display = "none"; words.style.display = "none"; toWindow(false);
        icon.style.display = "none"; x.style.display = "none"; // (an open sketch with no tool: the Exit sketch button alone, pulsing, in place of the pencil's icon and the cross, `in_2815`, `in_2852`, `in_2963`)
        shown = bare ? "bare" : "";
        return false;
      }
      icon.style.display = "inline-flex";
      const done = !confirm && !!tool?.done; // (the interaction layer says: a figure is made and nothing is half drawn, so the tool can be put away with the check)
        const rest = !confirm && !!tool?.rest; // (a sheet's Measure when nothing else is in hand: the icon says what a click does, there is no cross to press, `in_2741`)
        const drawing = !confirm && !!tool?.drawing; // (a figure is half drawn: the spline's points, a line's chain, a polygon's centre: the check finishes it like Enter and the cross gives it up like Esc, so a finger never needs a key)
        tick.style.display = (confirm && !confirm.cancelOnly) || (tool && !rest) || done || drawing ? "inline-flex" : "none"; // (a tool is applied from the moment it is chosen: the button pulses at once, and pressing it with nothing drawn puts the tool away, `in_2971`) // (every operation has its check, on every device: a tap away from it still applies, like a right click, `in_664`)
        tickLive = (!!confirm && !confirm.cancelOnly) || drawing || done || (tool?.made ?? 0) > 0;
        tick.dataset.mode = confirm ? "apply" : drawing ? "drawing" : "done";
        tick.dataset.guidePart = "barCheck"; // (the guide points at it on a finger)
        icon.style.display = tick.style.display === "none" ? "inline-flex" : "none"; // (the operation's icon is the button while there is something to apply)
        x.style.display = !rest || tick.style.display !== "none" ? "inline-flex" : "none"; // (the apply button always has its cross beside it, `in_3003`: it went when a tool had made something, leaving the check pulsing alone; a mode that is done, such as Tape, Drag select or Align, has its cross too, `in_2755`; only a sheet's Measure at rest has neither)
      toWindow(!!confirm && (opts.length > TOO_BIG.options || opts.reduce((n, o) => n + o.label.length, 0) > TOO_BIG.letters));
      if (inWin) x.style.display = "none"; // (the corner's cross cancels)
      madeSeen = tool ? tool.made ?? 0 : 0;
      hint.set(confirm?.text ?? "", COARSE || touch);
      words.style.display = inWin && confirm?.text ? "block" : "none";
      said = inWin ? "" : confirm?.text ?? "";
      // the options of the operation: the choices it has, the one Tab is on outlined
      // (a drawing tool has its switches here too: Construction, `dec_feature_construction_geometry`, `in_2704`)
      const mine = confirm ? opts : tool ? opts.filter((o) => o.group === TOOL_GROUP) : []; // (a tool shows its own switches only, never those of something else that is open behind it)
      const osig = JSON.stringify(mine.map((o) => [o.id, o.on, o.focus, o.label, o.title]));
      if (osig !== optionsShown) {
        optionsShown = osig;
        const list = mine;
        options.style.display = list.length ? "inline-flex" : "none";
        choiceRow(options, list.map((o) => ({ id: o.group + ":" + o.id, text: o.radio || o.action ? o.label : `${o.on ? "✓" : "○"} ${o.label}`, title: o.title, on: o.on, focus: o.focus })), (id) => { const o = list.find((q) => q.group + ":" + q.id === id); if (o) pick(o); }, true);
        for (const b of Array.from(options.children) as HTMLElement[]) { b.style.height = `${BAR_BTN}px`; b.style.boxSizing = "border-box"; b.style.padding = "0 18px"; b.style.minWidth = "72px"; b.style.justifyContent = "center"; b.style.borderRadius = halfOf(BAR_BTN); } // (the same height as every control of the bar, wider, `in_2770`)
      }
      const key = `${confirm ? (confirm.done ? "d" : confirm.cancelOnly ? "o" : "c") : "t"}:${on.kind}:${confirm?.text ?? ""}:${done ? "done" : ""}:${drawing ? "drawing" : ""}:${touch ? "touch" : ""}`;
      if (key === shown) return true;
      shown = key;
      icon.innerHTML = iconSvg(on.kind); icon.querySelector("svg")?.setAttribute("width", "22"); icon.querySelector("svg")?.setAttribute("height", "22");
      tickIcon = on.kind; drawTick(); // (the operation's icon is the button that applies, `in_2967`)
      if (confirm?.cancelOnly) {
        chip.title = `${confirm.label}: ${confirm.leaveAction ? "the cross puts it away" : COARSE ? "the cross lets it go" : "the cross (or Esc) lets it go"}`;
        x.title = confirm.leaveAction ? "Do not insert: nothing is inserted" : COARSE ? "Let this plane go: it stays in the part" : "Let this plane go (Esc): it stays in the part";
      } else if (confirm?.done) {
        chip.title = COARSE ? `${confirm.label}: stays on until the check` : `${confirm.label}: stays on until the pulsing button or Enter`;
        tick.title = "Done: what is selected stays";
      } else if (confirm) {
        chip.title = `${confirm.label}: ${touch ? "Enter or a right click (or a tap away from it) applies, Esc cancels" : "Enter or a right click applies, Esc cancels"}${opts.length ? ", Tab steps through its options, Shift+Enter flips a switch" : ""}`;
        tick.title = COARSE ? "Apply" : "Apply (Enter or right click)"; // (a finger has no Enter or right click, `touch-desktop-wording-on-phone`)
        x.title = COARSE ? "Cancel" : "Cancel (Esc)";
      } else if (drawing) {
        chip.title = COARSE ? `${on.label}: the check finishes the figure, the cross gives it up` : `${on.label}: Enter or the pulsing button finishes the figure, Esc or the cross gives it up`;
        tick.title = COARSE ? "Finish this figure" : "Finish this figure (Enter)";
        x.title = COARSE ? "Cancel this figure" : "Cancel this figure (Esc)";
      } else if (done) {
        chip.title = COARSE ? `${on.label}: stays on until the check` : `${on.label}: stays on until the check or a right click`;
        tick.title = COARSE ? "Done: put the tool away" : "Done: put the tool away (or right click)"; // (a finger has no right click, `in_2689`, `laptop-touch-bar-says-type-a-number-with-no-field`)
      } else {
        if (rest) chip.title = `${on.label}: what a click does while no other tool is in hand`; else
        chip.title = COARSE ? `${on.label}: stays on until the cross` : `${on.label}: stays on until a right click or the cross`;
        x.title = tool?.drawing ? (COARSE ? "Cancel this figure" : "Cancel this figure (Esc)") : COARSE ? "Put this tool away: the sketch stays open" : "Put this tool away (or right click): the sketch stays open";
      }
      return true;
    },
  };
  const raw = api.update;
  api.update = (...a: Parameters<typeof raw>): boolean => { const r = raw(...a); fit(); return r; };
  return api;
}
