// The settings page (`dec_settings_page`, `in_661`): a page over the whole window, opened from the ⋯ list. Numbers (inch or mm), the view, the mouse and trackpad, and the keyboard with every key binding
// shown and the person able to set their own. It shows what `read()` says and reports each change through `change`; it keeps nothing of its own.
import { KEY_ACTIONS, KEY_GROUPS, KEY_GROUP_NOTES, AUTO_KINDS, chordOf, specText, rebind, unbind, sharedWith } from "../interaction/preferences.ts";
import type { Keys, Auto } from "../interaction/preferences.ts";
import type { NumberSystem } from "../shared/units.ts";
import { DECIMAL_CHOICES, decimalsToText, decimalsFromText } from "../shared/numbers.ts";
import { PRESETS, type PresetId } from "../interaction/presets.ts";
import { textButton, guardOpenClicks } from "./look.ts";
import { C, LAYER, RADIUS, SPACE, TEXT_SIZE, WEIGHT, fontOf, lineOf } from "../shared/style.ts";

export interface Prefs { units: NumberSystem; /** how many decimal places a length or an angle is shown with; null is Standard (`dec_feature_tolerances_decimals`) */ decimals: number | null; outlines: boolean; /** the detailed display (`dec_detailed_display`): off unless the person switched it on */ detailed: boolean; scrollMode: "auto" | "pan" | "zoom"; panScale: number; /** what a drag with the middle button does, and whether the wheel zooms the other way (`in_2691` question 26) */ middleButton: "pan" | "orbit"; wheelReversed: boolean; /** how Space begins and ends game mode (`dec_game_mode_hold_space`) */ spaceFly: "hold" | "toggle"; keys: Keys; usualKeys: Keys; keepHistory: boolean; snapSketch: boolean; /** which kinds of constraint a snap makes by itself (`dec_auto_constraint_toggles`): all off unless the person switched one on */ autoConstraints: Auto }
export type Change =
  | { what: "units"; value: NumberSystem } | { what: "decimals"; value: number | null } | { what: "outlines"; value: boolean } | { what: "detailed"; value: boolean } | { what: "snapSketch"; value: boolean } | { what: "autoConstraint"; kind: keyof Auto; value: boolean } | { what: "keepHistory"; value: boolean } | { what: "scrollMode"; value: Prefs["scrollMode"] } | { what: "panScale"; value: number } | { what: "middleButton"; value: Prefs["middleButton"] } | { what: "wheelReversed"; value: boolean } | { what: "spaceFly"; value: Prefs["spaceFly"] } | { what: "keys"; value: Keys } | { /** "Start from a preset" (`dec_first_setup_presets`): the settings the preset names are set, each as its own row would set it */ what: "preset"; value: PresetId };

/** The words under the Decimals choice. */
export const DECIMALS_HINT = "How many decimal places lengths and angles are shown with. Standard: up to 2 in millimetres, 4 in inches, 2 for an angle. Zeros at the end are not written. It changes only what is shown: the model keeps every size exactly, and a number you type is kept as typed.";

const PAN = [{ v: 0.15, t: "Low" }, { v: 0.3, t: "Medium" }, { v: 0.5, t: "High" }, { v: 1, t: "Follows the fingers" }]; // (the last is the default: the view moves as far as the fingers do, as in other CAD programs and maps; the slower ones are kept, `in_2691` question 29)

export function createSettings(host: HTMLElement, read: () => Prefs, change: (c: Change) => void) {
  const page = document.createElement("div");
  page.style.cssText = `position:fixed;inset:0;display:none;background:${C.fillPage};z-index:${LAYER.page};overflow-y:auto;font:${fontOf("page")};color:${C.ink}`;
  host.appendChild(page);
  const armed = guardOpenClicks(page); // (the press that opened the page must not click on it, `in_674`)
  let capturing: { action: string; index: number } | null = null;
  let note = "";
  let presetTaken: PresetId | null = null; // (the preset just taken on this page: what it could not set is said under its buttons until the page is closed)
  const el = (tag: string, css = "", text = ""): HTMLElement => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text) e.textContent = text; return e; };
  const section = (title: string, ...rows: HTMLElement[]): HTMLElement => {
    const s = el("div", `background:${C.paper};border:${lineOf(C.lineSection)};border-radius:${RADIUS.chip};padding:6px 18px 12px;margin:0 0 16px`);
    s.append(el("h2", `font-size:${TEXT_SIZE.heading};margin:14px 0 6px`, title), ...rows);
    return s;
  };
  const choice = (label: string, options: { v: string; t: string }[], current: string, pick: (v: string) => void, hint = ""): HTMLElement => {
    const r = el("div", `display:flex;align-items:center;gap:${SPACE.setting};padding:9px 0;border-top:${lineOf(C.rule)};flex-wrap:wrap`);
    const l = el("div", "flex:1;min-width:180px");
    l.append(el("div", "", label)); if (hint) l.append(el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin-top:2px`, hint));
    const g = el("div", `display:flex;gap:${SPACE.close}`);
    for (const o of options) {
      g.append(textButton(o.t, { on: o.v === current, click: () => pick(o.v) }));
    }
    r.append(l, g);
    return r;
  };
  const chip = (text: string, css: string, click: () => void): HTMLElement => { const b = el("button", `padding:6px 10px;border-radius:${RADIUS.row};font:inherit;cursor:pointer;min-height:32px;${css}`, text); b.addEventListener("click", click); return b; };

  const keyRow = (a: { id: string; label: string }, keys: Keys): HTMLElement => {
    const r = el("div", `display:flex;align-items:center;gap:${SPACE.row};padding:6px 0;border-top:${lineOf(C.rule)};flex-wrap:wrap`);
    r.append(el("div", "flex:1;min-width:150px", a.label));
    const list = keys[a.id] ?? [];
    for (const [i, spec] of list.entries()) {
      const on = capturing?.action === a.id && capturing.index === i;
      const g = el("div", "display:flex");
      g.append(
        chip(on ? "Press a key…" : specText(spec), `border:${lineOf(on ? C.teal : C.line)};background:${on ? C.tealWash : C.paper};border-radius:${RADIUS.row} 0 0 ${RADIUS.row};min-width:70px`, () => { capturing = on ? null : { action: a.id, index: i }; note = ""; draw(); }),
        chip("×", `border:${lineOf(C.line)};border-left:0;background:${C.paper};border-radius:0 ${RADIUS.row} ${RADIUS.row} 0;color:${C.danger}`, () => { change({ what: "keys", value: unbind(keys, a.id, i) }); capturing = null; note = ""; draw(); }),
      );
      g.children[1]!.setAttribute("title", "Take this key away");
      r.append(g);
    }
    const adding = capturing?.action === a.id && capturing.index >= list.length;
    r.append(chip(adding ? "Press a key…" : list.length ? "+" : "Set a key", `border:${lineOf(adding ? C.teal : C.lineDashed, "hair", "dashed")};background:${adding ? C.tealWash : C.paper}`, () => { capturing = adding ? null : { action: a.id, index: list.length }; note = ""; draw(); }));
    return r;
  };

  const draw = (): void => {
    const p = read();
    const head = el("div", `position:sticky;top:0;background:${C.fillPage};padding:14px 0 10px;display:flex;align-items:center;gap:${SPACE.head};z-index:${LAYER.stickyHead}`);
    head.append(el("div", `font-size:${TEXT_SIZE.title};font-weight:${WEIGHT.strong};flex:1`, "Settings"), textButton("Done", { tone: "primary", click: close }));
    const body = el("div", "max-width:720px;margin:0 auto;padding:0 16px 40px");
    body.append(head);
    // the first-setup question, asked again (`dec_first_setup_presets`, `in_2693`, `in_2694`): a preset is a bundle of the ordinary settings below and nothing else, so the words are "close to", not "works like"
    const taken = PRESETS.find((x) => x.id === presetTaken);
    body.append(section("Start from a preset",
      el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:0 0 6px`, "Which CAD program do you know? A preset sets the settings below close to that program: which constraints are made automatically, the detailed display, the middle button, the wheel, and the keys. It is not the same as that program, and each setting can be changed afterwards. It replaces what you chose for those settings, your own keys included."),
      choice("Start with settings close to", PRESETS.map((x) => ({ v: x.id, t: x.label })), presetTaken ?? "", (v) => { change({ what: "preset", value: v as PresetId }); presetTaken = v as PresetId; capturing = null; note = ""; draw(); }, "None or another: the app's own settings, with no constraint made automatically and the simple display."),
      ...(taken ? [el("div", `padding:8px 10px;margin:6px 0;border-radius:${RADIUS.box};background:${C.presetFill};color:${C.presetInk}`, taken.id === "none" ? "Those settings are the app's own again." : `Those settings are now close to ${taken.label}.${taken.notSet.length ? " Not set, or different here:" : ""}`), ...taken.notSet.map((t) => el("div", `font-size:${TEXT_SIZE.note};color:${C.textDim};padding:2px 10px`, `• ${t}`))] : []),
    ));
    body.append(section("Numbers", choice("Number system", [{ v: "mm", t: "Millimetres" }, { v: "in", t: "Inches" }], p.units, (v) => { change({ what: "units", value: v as NumberSystem }); draw(); }, "What lengths are shown and typed in. The model itself is kept exactly, whichever you use."),
      // how many decimal places are shown (`dec_feature_tolerances_decimals`, `in_2703`, `in_2704`): Standard is what the app showed before the choice existed
      choice("Decimals", DECIMAL_CHOICES.map((d) => ({ v: decimalsToText(d), t: d === null ? "Standard" : String(d) })), decimalsToText(p.decimals), (v) => { change({ what: "decimals", value: decimalsFromText(v) }); draw(); }, DECIMALS_HINT),
    ));
    body.append(section("View", choice("Edge lines", [{ v: "on", t: "Show" }, { v: "off", t: "Hide" }], p.outlines ? "on" : "off", (v) => { change({ what: "outlines", value: v === "on" }); draw(); }, "The dark lines along a body's edges. Hidden, a body is drawn by its shading alone."),
      // the one switch of the detailed display (`dec_detailed_display`, `in_2692`, `in_2694`): off unless switched on; it changes what is drawn and nothing that a click, a key or a number does
      choice("Detailed display", [{ v: "on", t: "On" }, { v: "off", t: "Off" }], p.detailed ? "on" : "off", (v) => { change({ what: "detailed", value: v === "on" }); draw(); }, "Off: a sketch shows the dimensions and constraints of what you select. On, as in other CAD programs: an open sketch shows all its dimensions with their witness lines and all its constraints, says beside its name whether it is under-defined or fully defined, and is drawn blue while under-defined; History rows carry their amounts and a cut is named Cut. It changes only what is shown."),
    ));
    body.append(section("Sketching", choice("Snapping", [{ v: "on", t: "On" }, { v: "off", t: "Off" }], p.snapSketch ? "on" : "off", (v) => { change({ what: "snapSketch", value: v === "on" }); draw(); }, "On: while drawing, a point is pulled to corners and edges, and a line to level, upright or parallel. Off: it is where the pointer is. Typed sizes are the same either way.")));
    // a switch for each kind of constraint a snap offers (`dec_auto_constraint_toggles`, `in_2693`, `in_2694`): all off unless the person switches one on, so the default stays an offer, never made unasked (`in_2691`)
    body.append(section("Constraints made automatically",
      el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:0 0 6px`, "Off: a snap only places the point or the line, and its constraint is offered as an amber icon you can click. On: a constraint of that kind is made at once, as in other CAD programs. All are off unless you switch them on here."),
      ...AUTO_KINDS.map((k) => choice(k.label, [{ v: "on", t: "On" }, { v: "off", t: "Off" }], p.autoConstraints[k.id] ? "on" : "off", (v) => { change({ what: "autoConstraint", kind: k.id, value: v === "on" }); draw(); }, k.hint)),
    ));
    body.append(section("Saved files", choice("Include the log of what was done", [{ v: "on", t: "Include" }, { v: "off", t: "Leave out" }], p.keepHistory ? "on" : "off", (v) => { change({ what: "keepHistory", value: v === "on" }); draw(); }, "A saved project always holds the model and its steps. With this on it also holds the last few hundred things done (clicks, typed numbers, menu choices) so a problem can be looked into from the file; it makes the file larger.")));
    body.append(section("Mouse and trackpad",
      el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:0 0 6px`, "A left drag on an empty spot rotates the view. To select with a box, hold the left button still for a moment, then drag: left to right takes what is wholly inside it, right to left also what it touches."), // (the hold is kept and taught, `in_2691` question 28, `sw-box-select-needs-hold`)
      choice("Scrolling", [{ v: "auto", t: "Automatic" }, { v: "pan", t: "Pans" }, { v: "zoom", t: "Zooms" }], p.scrollMode, (v) => { change({ what: "scrollMode", value: v as Prefs["scrollMode"] }); draw(); }, "Automatic: a trackpad's two-finger scroll pans and a wheel zooms. A pinch always zooms."),
      choice("Trackpad pan speed", PAN.map((x) => ({ v: String(x.v), t: x.t })), String(PAN.reduce((a, x) => (Math.abs(x.v - p.panScale) < Math.abs(a.v - p.panScale) ? x : a)).v), (v) => { change({ what: "panScale", value: Number(v) }); draw(); }, "How much of a two-finger scroll the view moves by. Follows the fingers: the view moves as far as they do."),
      // the habits of other CAD programs (`in_2691` question 26, `in_2689`, `sw-view-habits-do-nothing-or-something-else`)
      choice("Middle button drag", [{ v: "pan", t: "Pans" }, { v: "orbit", t: "Rotates" }], p.middleButton, (v) => { change({ what: "middleButton", value: v as Prefs["middleButton"] }); draw(); }, "Rotates: as in SolidWorks; Ctrl or Shift with the middle button then pans. Clicking the middle button twice zooms to fit either way."),
      choice("Wheel forward", [{ v: "in", t: "Zooms in" }, { v: "out", t: "Zooms out" }], p.wheelReversed ? "out" : "in", (v) => { change({ what: "wheelReversed", value: v === "out" }); draw(); }, "Zooms out: as in SolidWorks. The Fusion 360 preset sets it too."),
    ));
    const keys = el("div", "");
    const k = section("Keyboard", el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:0 0 6px`, "Click a key to change it, × to take it away, or add one. Ctrl also means Cmd. Every tool and command is listed; most have no key until you set one, or take a preset above. A key that another action has moves to the one you set it on. A Game mode key can be another action's key as well: it flies only while game mode is on, and is the other action's while it is off (D is Fly right and Dimension)."));
    // game mode by Space, held or switched (`dec_game_mode_hold_space` point 4, `in_2696`, `in_2698`)
    k.append(choice("Space (game mode)", [{ v: "hold", t: "Hold" }, { v: "toggle", t: "Toggle" }], p.spaceFly, (v) => { change({ what: "spaceFly", value: v as Prefs["spaceFly"] }); draw(); }, "Hold: the view flies while Space is held down; let it go and the pointer, the buttons and the letter keys are as usual again. Toggle: Space switches flying on, and Space again switches it off. While flying, the Game mode keys below move the view, and the mouse or the arrow keys look around."));
    if (note) k.append(el("div", `padding:8px 10px;margin:6px 0;border-radius:${RADIUS.box};background:${C.warnFill};color:${C.warnInk}`, note));
    for (const g of KEY_GROUPS) { k.append(el("div", `font-size:${TEXT_SIZE.note};font-weight:${WEIGHT.strong};color:${C.textDim};margin:12px 0 2px`, g)); const said = KEY_GROUP_NOTES[g]; if (said) k.append(el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:0 0 4px`, said)); /* (the Game mode keys, `in_2702`; the standard views and the browser's own Ctrl with a digit, `in_2705`) */ for (const a of KEY_ACTIONS.filter((x) => x.group === g)) k.append(keyRow(a, p.keys)); }
    k.append(el("div", "height:10px"), textButton("Put every key back", { click: () => { change({ what: "keys", value: Object.fromEntries(Object.entries(p.usualKeys).map(([a, l]) => [a, [...l]])) }); capturing = null; note = ""; draw(); } }));
    keys.append(k);
    body.append(keys);
    const top = page.scrollTop;
    page.replaceChildren(body);
    page.scrollTop = top;
  };

  const onKey = (e: KeyboardEvent): void => {
    if (page.style.display === "none") return;
    e.stopPropagation();
    if (e.type === "keyup") return;
    if (capturing) {
      e.preventDefault();
      if (e.key === "Escape") { capturing = null; note = ""; draw(); return; }
      const c = chordOf(e.key, { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey }, e.code);
      if (!c.ok) { note = c.why; draw(); return; }
      const keys = read().keys;
      const { keys: next, tookFrom } = rebind(keys, capturing.action, capturing.index, c.spec);
      change({ what: "keys", value: next });
      // a key taken from an action of the same side is said; a key that is now a Game mode action's and another action's takes from neither (`in_2702`), and the page says only when each has it
      const label = (id: string): string => KEY_ACTIONS.find((a) => a.id === id)?.label ?? id;
      const both = sharedWith(next, c.spec, capturing.action);
      note = tookFrom ? `${specText(c.spec)} was ${label(tookFrom)}'s: it is now ${label(capturing.action)}'s.` : "";
      if (both) { const flies = KEY_ACTIONS.find((a) => a.id === both)?.group === "Game mode" ? both : capturing.action, other = flies === both ? capturing.action : both; note += `${note ? " " : ""}${specText(c.spec)} is ${label(flies)} while game mode is on and ${label(other)} while it is off.`; }
      capturing = null; draw();
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); close(); }
  };
  const close = (): void => { page.style.display = "none"; capturing = null; note = ""; presetTaken = null; window.removeEventListener("keydown", onKey, true); window.removeEventListener("keyup", onKey, true); };
  for (const t of ["pointerdown", "pointerup", "wheel", "contextmenu"]) page.addEventListener(t, (e) => { e.stopPropagation(); if (t === "contextmenu") e.preventDefault(); });
  return {
    open(): void { capturing = null; note = ""; armed(); draw(); page.style.display = "block"; window.addEventListener("keydown", onKey, true); window.addEventListener("keyup", onKey, true); },
    close,
    get isOpen() { return page.style.display !== "none"; },
    element: page,
  };
}
