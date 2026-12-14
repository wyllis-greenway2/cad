// THE OPERATION BAR (`in_664`, `dec_ui_unification`): the one place that says what is open, with its options and its apply and cancel. On a mouse it is a pill at the top; on a finger it is at the bottom, with undo and redo in it.
// The sketching tool that is on (`in_193`): a little pill at the top of the page with the tool's icon and a cross; the tool stays on until a right click or this cross puts it away. Once a figure has been made the cross becomes a check (the work is done, the check puts the tool away: it is not a cancel, `in_283`) and it flashes green, fading, at every figure and every operation that opens, to show it is there to press.
import { iconSvg } from "./icons.ts";
import { choiceRow, roundButton, onPress, windowFrame, WINDOW, ICON_AT, COARSE, BAR_BTN } from "./look.ts";
import { slot, SLOT, collapseToggle } from "./slot.ts";
import type { Option } from "../interaction/options.ts";
import { C, LAYER, RADIUS, SPACE, fontOf, halfOf, lineOf } from "../shared/style.ts";

export function createToolChip(host: HTMLElement, cancel: () => void, apply: () => void, pick: (o: Option) => void = () => {}, undo: () => void = () => {}, redo: () => void = () => {}, exitSketch: () => void = () => {}, cutView: () => void = () => {}, offsetPlane: () => void = () => {}, normalTo: () => void = () => {}, renameSel: (id: string, name: string) => void = () => {}) {
  const chip = document.createElement("div");
  chip.style.cssText = `display:none;align-items:center;justify-content:safe center;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;gap:${SPACE.row};color:${C.ink};user-select:none;-webkit-user-select:none;touch-action:manipulation`; // (the operation bar stands in the full width strip at the bottom, with the words, `in_2125`, `in_2166`)
  const icon = document.createElement("span");
  icon.style.cssText = `display:inline-flex;align-items:center;justify-content:center;flex:none;width:${BAR_BTN}px;height:${BAR_BTN}px`; // (the same size as every control of the bar, `in_2770`)
  const x = roundButton({ icon: "cross", size: BAR_BTN, tone: "light" });
  x.addEventListener("click", (e) => { e.stopPropagation(); cancel(); });
  const tick = roundButton({ icon: "check", size: BAR_BTN, tone: "light" });
  tick.addEventListener("click", (e) => { e.stopPropagation(); if (tick.dataset.mode === "done") cancel(); else apply(); });
  const words = document.createElement("span");
  words.style.cssText = `display:none;flex:none;font:${fontOf("body", "strong")};white-space:nowrap`;
  const options = document.createElement("span");
  options.style.cssText = `display:none;flex:none;gap:${SPACE.close};align-items:center`;
  // undo and redo, for a finger: they are in the bar, which is at the bottom, where a thumb reaches (`in_664`)
  const round = (name: string, title: string, fire: () => void): HTMLElement => { const b = roundButton({ icon: name, size: BAR_BTN, tone: "light", title }); onPress(b, fire); return b; };
  // Exit sketch (`in_1375`): while the view is cut along the plane being sketched on, this leaves it (the cut goes with the tool)
  const leave = document.createElement("button");
  leave.type = "button";
  leave.textContent = "Exit sketch";
  leave.title = "Exit sketch: the view is whole again";
  leave.dataset.guidePart = "exitSketch"; // (the guide points at it, `dec_learn_guide`)
  leave.style.cssText = `display:none;box-sizing:border-box;height:${BAR_BTN}px;min-width:112px;text-align:center;border:0;border-radius:${halfOf(BAR_BTN)};padding:0 20px;font:${fontOf("body", "strong")};background:${C.fillPale};color:${C.ink};border:${lineOf(C.line)};cursor:pointer;white-space:nowrap`; // (44 px with a finger, `in_2689`, `laptop-touch-small-targets-remain`)
  leave.addEventListener("click", (e) => { e.stopPropagation(); exitSketch(); });
  // while sketch mode is on the button breathes blue, slowly, so it is plain that a mode is open (`in_2397`); the blue is the selected blue
  const pulse = document.createElement("style");
  pulse.textContent = `@keyframes sketchBreath{0%,100%{box-shadow:0 0 0 0 ${C.tealGlow0};background:${C.fillPale}}50%{box-shadow:0 0 0 4px ${C.tealGlow45};background:${C.tealPressed}}}`;
  document.head.appendChild(pulse);
  leave.style.animation = "sketchBreath 2.6s ease-in-out infinite";
  const sketchWords = document.createElement("span");
  sketchWords.style.cssText = `display:none;flex:none;font:${fontOf("body", "strong")};white-space:nowrap;color:${C.tealInk}`;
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
  chip.append(icon, tick, x, words, options, cutB, offsetB, normalB, sketchWords, leave);
  host.appendChild(chip);
  // the name of the sketch or body that is selected: at the lower left of the bar, where the buttons stand, and typed over when pressed (`in_2770`)
  const nameBox = document.createElement("div");
  nameBox.style.cssText = `position:absolute;left:16px;bottom:6px;height:${BAR_BTN}px;display:none;align-items:center;max-width:30vw;font:${fontOf("body", "strong")};color:${C.ink};user-select:none;-webkit-user-select:none`;
  host.appendChild(nameBox);
  let named: { id: string; name: string } | null = null, editing = false;
  const showName = (): void => {
    editing = false;
    nameBox.replaceChildren();
    if (!named) { nameBox.style.display = "none"; return; }
    nameBox.style.display = "flex";
    const w = document.createElement("span");
    w.textContent = named.name; w.title = "Press to rename";
    w.style.cssText = `cursor:text;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 10px;height:${BAR_BTN}px;line-height:${BAR_BTN}px;border-radius:${halfOf(BAR_BTN)};border:${lineOf("transparent")}`;
    w.addEventListener("pointerenter", () => { w.style.borderColor = C.teal; });
    w.addEventListener("pointerleave", () => { w.style.borderColor = "transparent"; });
    w.addEventListener("pointerdown", (e) => e.stopPropagation());
    w.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!named) return;
      const target = named, input = document.createElement("input");
      input.type = "text"; input.value = target.name; editing = true;
      input.style.cssText = `box-sizing:border-box;height:${BAR_BTN}px;width:180px;padding:0 10px;border:${lineOf(C.teal, "bold")};border-radius:${halfOf(BAR_BTN)};background:${C.paper};color:${C.ink};font:inherit`;
      let done = false;
      const finish = (keep: boolean): void => { if (done) return; done = true; const v = input.value.trim(); if (keep && v && v !== target.name) renameSel(target.id, v); showName(); };
      input.addEventListener("keydown", (k) => { k.stopPropagation(); if (k.key === "Enter") finish(true); else if (k.key === "Escape") finish(false); });
      input.addEventListener("pointerdown", (k) => k.stopPropagation());
      input.addEventListener("blur", () => finish(true));
      nameBox.replaceChildren(input);
      input.focus(); input.select();
    });
    nameBox.append(w);
  };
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
      words.style.whiteSpace = "normal"; words.style.flex = "1";
      head.append(tick, words, fold); body.append(options);
      options.style.flexWrap = "wrap"; options.style.padding = "4px";
      win.style.display = "flex"; win.dataset.slotTitle = "Tool"; slot.take("tool", win, cancel);
    } else {
      slot.leave("tool"); win.style.display = "none";
      words.style.whiteSpace = "nowrap"; words.style.flex = "none"; options.style.flexWrap = ""; options.style.padding = "";
      chip.append(icon, tick, x, words, options, cutB, offsetB, normalB, sketchWords, leave);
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
    /** The sketch or body that is selected, by its id and name (null: none), named at the left of the bar; a name being typed is left alone. */
    name(v: { id: string; name: string } | null): void {
      if (editing && v && named && v.id === named.id) return;
      if (JSON.stringify(v) === JSON.stringify(named) && !editing) return;
      named = v; showName();
    },
    /** Tell the page how tall the strip stands, so the status line and the X Y Z row keep above it. */
    publish(): void { document.documentElement.style.setProperty("--bar-h", `${(chip.parentElement ?? chip).offsetHeight}px`); },
    /** The tool that is on (its icon key and the words for the tooltip; `made` figures so far, `drawing` one half drawn), or an operation open that is applied with the check; or null. */
    update(tool: { kind: string; label: string; made?: number; drawing?: boolean; done?: boolean; /** the tool of rest (a sheet's Measure): shown, with nothing to put away */ rest?: boolean } | null, confirm: { kind: string; label: string; text?: string } | null = null, touch = false, opts: readonly Option[] = [], can: { undo: boolean; redo: boolean } = { undo: false, redo: false }, sketching = false, cutOn = true, sketchName: string | null = null): boolean {
      const on = confirm ?? tool;
      leave.style.display = sketching ? "inline-block" : "none";
      sketchWords.style.display = sketching ? "inline" : "none";
      if (sketching) sketchWords.textContent = sketchName ?? "";
      cutB.style.display = sketching ? "flex" : "none";
      normalB.style.display = sketching ? "flex" : "none";
      offsetB.style.display = sketching ? "flex" : "none";
      cutB.style.color = cutOn ? ON_ICON : "";
      cutB.title = cutOn ? "Cross section along the sketch plane: on (click to see the whole part)" : "Cross section along the sketch plane: off (click to cut the view along it)";
      chip.style.display = on || sketching ? "flex" : "none";
      if (!on) { madeSeen = 0; shown = ""; optionsShown = ""; icon.style.display = "none"; tick.style.display = x.style.display = "none"; options.style.display = "none"; words.style.display = "none"; toWindow(false); return false; }
      icon.style.display = "inline-flex";
      const done = !confirm && !!tool?.done; // (the interaction layer says: a figure is made and nothing is half drawn, so the tool can be put away with the check)
      const rest = !confirm && !!tool?.rest; // (a sheet's Measure when nothing else is in hand: the icon says what a click does, there is no cross to press, `in_2741`)
      tick.style.display = confirm || done ? "inline-flex" : "none"; // (every operation has its check, on every device: a tap away from it still applies, like a right click, `in_664`)
      tick.dataset.mode = confirm ? "apply" : "done";
      x.style.display = !rest && (confirm || !done) ? "inline-flex" : "none"; // (an operation: apply or cancel; a tool: the check once there is something done, else the cross)
      if (!confirm && tool && (tool.made ?? 0) > madeSeen) flash();
      toWindow(!!confirm && (opts.length > TOO_BIG.options || opts.reduce((n, o) => n + o.label.length, 0) > TOO_BIG.letters));
      if (inWin) x.style.display = "none"; // (the corner's cross cancels)
      madeSeen = tool ? tool.made ?? 0 : 0;
      words.textContent = confirm?.text ?? "";
      words.style.display = confirm?.text ? "inline" : "none";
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
      const key = `${confirm ? "c" : "t"}:${on.kind}:${confirm?.text ?? ""}:${done ? "done" : ""}:${touch ? "touch" : ""}`;
      if (key === shown) return true;
      if (confirm && !touch) flash();
      shown = key;
      icon.innerHTML = iconSvg(on.kind);
      icon.querySelector("svg")?.setAttribute("width", "22"); icon.querySelector("svg")?.setAttribute("height", "22");
      if (confirm) {
        chip.title = `${confirm.label}: Enter or a right click${touch ? " (or a tap away from it)" : ""} applies, Esc cancels${opts.length ? ", Tab steps through its options, Shift+Enter flips a switch" : ""}`;
        tick.title = COARSE ? "Apply" : "Apply (Enter or right click)"; // (a finger has no Enter or right click, `touch-desktop-wording-on-phone`)
        x.title = COARSE ? "Cancel" : "Cancel (Esc)";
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
}
