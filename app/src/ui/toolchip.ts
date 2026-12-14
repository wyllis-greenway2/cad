// THE OPERATION BAR (`in_664`, `dec_ui_unification`): the one place that says what is open, with its options and its apply and cancel. On a mouse it is a pill at the top; on a finger it is at the bottom, with undo and redo in it.
// The sketching tool that is on (`in_193`): a little pill at the top of the page with the tool's icon and a cross; the tool stays on until a right click or this cross puts it away. Once a figure has been made the cross becomes a check (the work is done, the check puts the tool away: it is not a cancel, `in_283`) and it flashes green, fading, at every figure and every operation that opens, to show it is there to press.
import { iconSvg } from "./icons.ts";
import { choiceRow, scrollCue, roundButton, onPress, windowFrame, WINDOW, ICON_AT, COARSE, TOUCH_MIN } from "./look.ts";
import { plainField } from "./plainfield.ts";
import { slot, SLOT } from "./slot.ts";
import { createLongHint } from "./longhint.ts";
import type { Option } from "../interaction/options.ts";
import { C, LAYER, PULSE_ROOM, RADIUS, SPACE, fontOf, halfOf, lineOf } from "../shared/style.ts";

export function createToolChip(host: HTMLElement, cancel: () => void, apply: () => void, pick: (o: Option) => void = () => {}, undo: () => void = () => {}, redo: () => void = () => {}, exitSketch: () => void = () => {}, cutView: () => void = () => {}, offsetPlane: () => void = () => {}, normalTo: () => void = () => {}, act: (id: string) => void = () => {}, renameSketch: (name: string) => void = () => {}) {
  const chip = document.createElement("div");
  chip.style.cssText = `display:none;align-items:center;justify-content:center;flex-wrap:wrap;gap:${SPACE.row};color:${C.ink};user-select:none;-webkit-user-select:none;touch-action:manipulation`; // (the operation bar stands in the full width strip at the bottom, with the words, `in_2125`, `in_2166`)
  const icon = document.createElement("span");
  icon.style.cssText = "display:inline-flex;width:20px;height:20px";
  const x = roundButton({ icon: "cross", size: 28, tone: "light" });
  x.addEventListener("click", (e) => { e.stopPropagation(); if (x.dataset.mode === "exitSketch") exitSketch(); else if (x.dataset.action) act(x.dataset.action); else cancel(); }); // (the cross of an open sketch leaves it in one tap, Esc would first let a selection go; the cross of Isolate or a waiting file runs its own action, `in_2755`)
  const tick = roundButton({ icon: "check", size: 28, tone: "light" });
  tick.addEventListener("click", (e) => { e.stopPropagation(); if (tick.dataset.mode === "done") cancel(); else apply(); });
  const hint = createLongHint(true); // (the instruction wraps, never cut off; on a finger a long one shows its first sentence and a control for the rest, `in_2749` item 3)
  const words = hint.el;
  words.style.display = "none"; words.style.font = fontOf("body", "strong");
  const options = document.createElement("span");
  options.style.cssText = `display:none;gap:${SPACE.close};align-items:center`;
  scrollCue(options); // (the choices run past the screen on a small one: the row scrolls and a fade says so, `in_2748`)
  // undo and redo, for a finger: they are in the bar, which is at the bottom, where a thumb reaches (`in_664`)
  const round = (name: string, title: string, fire: () => void): HTMLElement => { const b = roundButton({ icon: name, size: 36, tone: "light", title }); onPress(b, fire); return b; };
  // Exit sketch (`in_1375`): while the view is cut along the plane being sketched on, this leaves it (the cut goes with the tool)
  const leave = document.createElement("button");
  leave.type = "button";
  leave.textContent = "Exit sketch";
  leave.title = "Exit sketch: the view is whole again";
  leave.style.cssText = `display:none;border:0;border-radius:${COARSE ? halfOf(TOUCH_MIN) : RADIUS.wordButton};padding:5px 12px;${COARSE ? "min-height:44px;" : ""}font:${fontOf("body", "strong")};background:${C.fillPale};color:${C.ink};border:${lineOf(C.line)};cursor:pointer;white-space:nowrap`; // (44 px with a finger, `in_2689`, `laptop-touch-small-targets-remain`)
  leave.addEventListener("click", (e) => { e.stopPropagation(); exitSketch(); });
  // while sketch mode is on the button breathes blue, slowly, so it is plain that a mode is open (`in_2397`); the blue is the selected blue
  const pulse = document.createElement("style");
  pulse.textContent = `@keyframes sketchBreath{0%,100%{box-shadow:0 0 0 0 ${C.tealGlow0};background:${C.fillPale}}50%{box-shadow:0 0 0 4px ${C.tealGlow45};background:${C.tealPressed}}}`;
  document.head.appendChild(pulse);
  leave.style.animation = "sketchBreath 2.6s ease-in-out infinite";
  // (on a finger the name takes the width the buttons leave, inline at their left, at least 72 px: at 320 px the bare bar is 188 px of icon, cross and three 36 px buttons with gaps, so the name has about 100 px; with Exit sketch and a tool's check there is no room and the box wraps to a row of its own, `in_2756`, `in_2759`)
  // the open sketch's name stands first in the bar and is a box that can be typed in, for a new sketch as for an opened one; Enter or leaving it keeps the name, Esc gives the change up (`in_2756`)
  const sketchWords = plainField(document.createElement("input"), "name");
  sketchWords.maxLength = 60; sketchWords.title = "Sketch name: click to rename"; sketchWords.setAttribute("aria-label", "Sketch name");
  sketchWords.style.cssText = `display:none;box-sizing:border-box;order:-1;flex:${COARSE ? "1 1 0" : "0 1 200px"};min-width:${COARSE ? "72px" : "0"};${COARSE ? "min-height:44px;font-size:16px;" : ""}padding:2px 6px;border:1px solid transparent;border-radius:${RADIUS.small};background:transparent;font:${COARSE ? "inherit" : fontOf("body", "strong")};${COARSE ? "font-weight:600;font-size:16px;" : ""}color:${C.tealInk};text-overflow:ellipsis`;
  const sketchState = document.createElement("span");
  sketchState.style.cssText = `display:none;order:-1;white-space:nowrap;font:${fontOf("body")};color:${C.textMuted}`; // (the state of the sketch, beside its name but not part of what is typed, `dec_detailed_display`)
  let nameBegan = "";
  const keepName = () => { const v = sketchWords.value.trim(); if (v !== nameBegan.trim()) renameSketch(v); };
  sketchWords.addEventListener("focus", () => { nameBegan = sketchWords.value; sketchWords.style.borderColor = C.teal; sketchWords.style.background = "#fff"; sketchWords.select(); });
  sketchWords.addEventListener("blur", () => { sketchWords.style.borderColor = "transparent"; sketchWords.style.background = "transparent"; keepName(); nameBegan = sketchWords.value; });
  sketchWords.addEventListener("keydown", (e) => { e.stopPropagation(); /* (no letter, Delete or Ctrl+Z typed here reaches the app's keys) */ if (e.key === "Enter") sketchWords.blur(); else if (e.key === "Escape") { sketchWords.value = nameBegan; sketchWords.blur(); } });
  for (const t of ["click", "pointerdown", "keyup"] as const) sketchWords.addEventListener(t, (e) => e.stopPropagation());
  // the cut view on and off while sketching (`in_1377`): the same cross section as the ring's, here along the sketch plane
  const cutB = round("section", "Cross section", cutView);
  cutB.style.display = "none";
  cutB.dataset.guidePart = "cut";
  // a plane at a distance from the sketch plane, to sketch on instead (`in_2143`): the ring's Offset plane, started from the bar
  const offsetB = round("offsetplane", "Offset plane: sketch on a plane at a distance from this one", offsetPlane);
  offsetB.style.display = "none";
  const ON_ICON = C.tealInk;
  // Normal to (`in_2183`): the one operation that turns the view square to a plane, the same as the circle menu's
  const normalB = round("normalTo", "Normal to: turn the view square to the sketch plane (pressed again: the back)", normalTo);
  normalB.style.display = "none";
  normalB.dataset.guidePart = "normalTo";
  chip.append(sketchWords, sketchState, icon, words, options, tick, x, cutB, offsetB, normalB, leave);
  host.appendChild(chip);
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
  win.style.cssText = `position:fixed;left:${SLOT.left}px;top:${SLOT.top}px;width:${SLOT.width}px;max-width:calc(100vw - ${2 * SLOT.left}px);max-height:${SLOT.maxHeight};box-sizing:border-box;display:none;flex-direction:column;z-index:${LAYER.window};` + WINDOW + ";user-select:none;-webkit-user-select:none";
  host.appendChild(win);
  let inWin = false;
  const toWindow = (on: boolean): void => {
    if (on === inWin) return;
    inWin = on;
    if (on) {
      const { head, body } = windowFrame(win);
      head.style.cssText += `;display:flex;align-items:center;gap:${SPACE.row};min-height:${ICON_AT.size - 2}px;padding:0 4px 6px ${ICON_AT.size + 2}px`;
      words.style.flex = "1";
      head.append(words, tick); body.append(options);
      options.style.flexWrap = "wrap"; options.style.padding = "4px"; options.style.marginBlock = "0"; // (in the window the row does not scroll: its glow room and the margin that took it back go together, `in_2751`)
      win.style.display = "flex"; win.dataset.slotTitle = "Tool"; slot.take("tool", win, cancel);
    } else {
      slot.leave("tool"); win.style.display = "none";
      words.style.flex = "0 1 auto"; options.style.flexWrap = ""; options.style.padding = ""; options.style.paddingBlock = `${PULSE_ROOM}px`; options.style.marginBlock = `-${PULSE_ROOM}px`; // (back to the strip: the glow room of `scrollCue` again)
      chip.append(sketchWords, sketchState, icon, words, options, tick, x, cutB, offsetB, normalB, leave);
    }
  };
  /** more than this many options, or this many letters in them, do not fit a strip: the operation is a window */
  const TOO_BIG = { options: 6, letters: 60 };
  /** the group of the options that are a drawing tool's (`options.ts`) */
  const TOOL_GROUP = "Draw";
  let shown = "";
  let optionsShown = "";
  let madeSeen = 0;
  return {
    /** Tell the page how tall the strip stands, so the status line and the X Y Z row keep above it. */
    publish(): void { document.documentElement.style.setProperty("--bar-h", `${(chip.parentElement ?? chip).offsetHeight}px`); },
    /** The tool that is on (its icon key and the words for the tooltip; `made` figures so far, `drawing` one half drawn), or an operation open that is applied with the check; or null. */
    update(tool: { kind: string; label: string; made?: number; drawing?: boolean; done?: boolean } | null, confirm: { kind: string; label: string; text?: string; done?: true; cancelOnly?: true; leaveAction?: string } | null = null, touch = false, opts: readonly Option[] = [], can: { undo: boolean; redo: boolean } = { undo: false, redo: false }, sketching = false, cutOn = true, sketchName: string | null = null, sketchStateText: string | null = null): boolean {
      const on = confirm ?? tool;
      // an open sketch with no tool in hand has its symbol and its cross in the bar, like every other mode (`in_2755`); with a tool on, the tool's entry is there and the word button leaves the sketch
      const bare = sketching && !on;
      leave.style.display = sketching && !bare ? "inline-block" : "none";
      if (sketching && !bare) leave.dataset.guidePart = "exitSketch"; else delete leave.dataset.guidePart;
      if (bare) x.dataset.guidePart = "exitSketch"; else delete x.dataset.guidePart; // (the guide points at whichever leaves the sketch, `dec_learn_guide`)
      x.dataset.mode = bare ? "exitSketch" : "";
      x.dataset.action = confirm?.leaveAction ?? "";
      sketchWords.style.display = sketching ? "block" : "none";
      if (sketching && document.activeElement !== sketchWords) sketchWords.value = sketchName ?? ""; // (never while it is being typed in: the frame would put the old name back at every redraw)
      sketchState.style.display = sketching && sketchStateText ? "inline" : "none";
      if (sketching) sketchState.textContent = sketchStateText ?? "";
      cutB.style.display = sketching ? "flex" : "none";
      normalB.style.display = sketching ? "flex" : "none";
      offsetB.style.display = sketching ? "flex" : "none";
      cutB.style.color = cutOn ? ON_ICON : "";
      cutB.title = cutOn ? "Cross section along the sketch plane: on (click to see the whole part)" : "Cross section along the sketch plane: off (click to cut the view along it)";
      chip.style.display = on || sketching ? "flex" : "none";
      if (!on) {
        madeSeen = 0; optionsShown = ""; tick.style.display = "none"; options.style.display = "none"; words.style.display = "none"; toWindow(false);
        icon.style.display = x.style.display = bare ? "inline-flex" : "none";
        if (bare && shown !== "bare") { icon.innerHTML = iconSvg("sketch"); x.title = "Exit sketch: the view is whole again"; }
        shown = bare ? "bare" : "";
        return false;
      }
      icon.style.display = "inline-flex";
      const done = !confirm && !!tool?.done; // (the interaction layer says: a figure is made and nothing is half drawn, so the tool can be put away with the check)
      const drawing = !confirm && !!tool?.drawing; // (a figure is half drawn: the spline's points, a line's chain, a polygon's centre: the check finishes it like Enter and the cross gives it up like Esc, so a finger never needs a key, `in_2748`)
      tick.style.display = (confirm && !confirm.cancelOnly) || done || drawing ? "inline-flex" : "none"; // (every operation has its check, on every device: a tap away from it still applies, like a right click, `in_664`)
      tick.dataset.mode = confirm || drawing ? "apply" : "done";
      x.style.display = confirm || !done || drawing ? "inline-flex" : "none"; // (a mode that is done, such as Tape, Drag select or Align, has its cross too, `in_2755`) // (an operation: apply or cancel; a tool: the check once there is something done, the cross while a figure is half drawn or nothing is made yet)
      if (!confirm && tool && (tool.made ?? 0) > madeSeen) flash();
      toWindow(!!confirm && (opts.length > TOO_BIG.options || opts.reduce((n, o) => n + o.label.length, 0) > TOO_BIG.letters));
      if (inWin) x.style.display = "none"; // (the corner's cross cancels)
      madeSeen = tool ? tool.made ?? 0 : 0;
      hint.set(confirm?.text ?? "", COARSE || touch);
      words.style.display = confirm?.text ? "block" : "none";
      // the options of the operation: the choices it has, the one Tab is on outlined
      // (a drawing tool has its switches here too: Construction, `dec_feature_construction_geometry`, `in_2704`)
      const mine = confirm ? opts : tool ? opts.filter((o) => o.group === TOOL_GROUP) : []; // (a tool shows its own switches only, never those of something else that is open behind it)
      const osig = JSON.stringify(mine.map((o) => [o.id, o.on, o.focus, o.label, o.title]));
      if (osig !== optionsShown) {
        optionsShown = osig;
        const list = mine;
        options.style.display = list.length ? "inline-flex" : "none";
        choiceRow(options, list.map((o) => ({ id: o.group + ":" + o.id, text: o.radio || o.action ? o.label : `${o.on ? "✓" : "○"} ${o.label}`, title: o.title, on: o.on, focus: o.focus })), (id) => { const o = list.find((q) => q.group + ":" + q.id === id); if (o) pick(o); }, true);
      }
      const key = `${confirm ? (confirm.done ? "d" : confirm.cancelOnly ? "o" : "c") : "t"}:${on.kind}:${confirm?.text ?? ""}:${done ? "done" : ""}:${drawing ? "drawing" : ""}:${touch ? "touch" : ""}`;
      if (key === shown) return true;
      if (confirm && !touch) flash();
      shown = key;
      icon.innerHTML = iconSvg(on.kind);
      if (confirm?.cancelOnly) {
        chip.title = `${confirm.label}: the cross ${confirm.leaveAction ? "puts it away" : COARSE ? "lets it go" : "(or Esc) lets it go"}`;
        x.title = confirm.leaveAction ? (confirm.kind === "insertfile" ? "Do not insert: nothing is inserted" : "Exit isolate: show the other bodies again") : COARSE ? "Let this plane go: it stays in the part" : "Let this plane go (Esc): it stays in the part";
      } else if (confirm?.done) {
        chip.title = COARSE ? `${confirm.label}: stays on until the check` : `${confirm.label}: stays on until the check or Enter`;
        tick.title = "Done: what is selected stays";
      } else if (confirm) {
        chip.title = `${confirm.label}: Enter or a right click${touch ? " (or a tap away from it)" : ""} applies, Esc cancels${opts.length ? ", Tab steps through its options, Shift+Enter flips a switch" : ""}`;
        tick.title = COARSE ? "Apply" : "Apply (Enter or right click)"; // (a finger has no Enter or right click, `touch-desktop-wording-on-phone`)
        x.title = COARSE ? "Cancel" : "Cancel (Esc)";
      } else if (drawing) {
        chip.title = COARSE ? `${on.label}: the check finishes the figure, the cross gives it up` : `${on.label}: Enter or the check finishes the figure, Esc or the cross gives it up`;
        tick.title = COARSE ? "Finish this figure" : "Finish this figure (Enter)";
        x.title = COARSE ? "Cancel this figure" : "Cancel this figure (Esc)";
      } else if (done) {
        chip.title = COARSE ? `${on.label}: stays on until the check` : `${on.label}: stays on until the check or a right click`;
        tick.title = COARSE ? "Done: put the tool away" : "Done: put the tool away (or right click)"; // (a finger has no right click, `in_2689`, `laptop-touch-bar-says-type-a-number-with-no-field`)
      } else {
        chip.title = COARSE ? `${on.label}: stays on until the cross` : `${on.label}: stays on until a right click or the cross`;
        x.title = tool?.drawing ? (COARSE ? "Cancel this figure" : "Cancel this figure (Esc)") : COARSE ? "Put this tool away: the sketch stays open" : "Put this tool away (or right click): the sketch stays open";
      }
      return true;
    },
  };
}
