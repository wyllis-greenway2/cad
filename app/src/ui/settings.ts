// The settings page (`dec_settings_page`, `in_661`): a page over the whole window, opened from the ⋯ list. Numbers (inch or mm), the view, the mouse and trackpad, and the keyboard with every key binding
// shown and the person able to set their own. It shows what `read()` says and reports each change through `change`; it keeps nothing of its own.
import { KEY_ACTIONS, KEY_GROUPS, KEY_GROUP_NOTES, AUTO_KINDS, chordOf, specText, rebind, unbind, sharedWith } from "../interaction/preferences.ts";
import type { Keys, Auto } from "../interaction/preferences.ts";
import type { NumberSystem } from "../shared/units.ts";
import { DECIMAL_CHOICES, decimalsToText, decimalsFromText } from "../shared/numbers.ts";
import { PRESETS } from "../interaction/presets.ts";
import { BUILT_IN_FAMILIES, CUSTOM_LABEL, currentFamily, familyLabel, familySettingsChanges, familyNameProblem, nextFamilyName, type SavedFamily } from "../interaction/families.ts";
import { settings } from "../shared/settings.ts";
import { textButton, guardOpenClicks, WINDOW, COARSE, TOUCH_MIN } from "./look.ts";
import { C, LAYER, RADIUS, SPACE, TEXT_SIZE, WEIGHT, fontOf, lineOf } from "../shared/style.ts";
import { plainField } from "./plainfield.ts";

export interface Prefs { /** the kernel's answers are kept between sessions (`dec_description_cache`): the Cache section has a button to forget them */ canClearCache: boolean; units: NumberSystem; /** how many decimal places a length or an angle is shown with; null is Standard (`dec_feature_tolerances_decimals`) */ decimals: number | null; outlines: boolean; /** the detailed display (`dec_detailed_display`): off unless the person switched it on */ detailed: boolean; scrollMode: "auto" | "pan" | "zoom"; panScale: number; /** what a drag with the middle button does, and whether the wheel zooms the other way (`in_2691` question 26) */ middleButton: "pan" | "orbit"; wheelReversed: boolean; /** how Space begins and ends game mode (`dec_game_mode_hold_space`) */ spaceFly: "hold" | "toggle"; keys: Keys; usualKeys: Keys; /** the key binding families the person saved, and the family last taken or saved (`dec_key_binding_families`, `in_2707`): which family is the current one is read off the keys */ families: SavedFamily[]; family: string | null; keepHistory: boolean; /** usage statistics (`dec_feedback_and_friction`): on unless switched off; `usageLines` are the last events as they would be sent */ usage: boolean; usageLines: () => string[]; snapSketch: boolean; /** which kinds of constraint a snap makes by itself (`dec_auto_constraint_toggles`): all off unless the person switched one on */ autoConstraints: Auto }
export type Change =
  | { what: "parameters" } | { what: "clearCache" } | { what: "units"; value: NumberSystem } | { what: "decimals"; value: number | null } | { what: "outlines"; value: boolean } | { what: "detailed"; value: boolean } | { what: "snapSketch"; value: boolean } | { what: "autoConstraint"; kind: keyof Auto; value: boolean } | { what: "keepHistory"; value: boolean } | { what: "usage"; value: boolean } | { what: "scrollMode"; value: Prefs["scrollMode"] } | { what: "panScale"; value: number } | { what: "middleButton"; value: Prefs["middleButton"] } | { what: "wheelReversed"; value: boolean } | { what: "spaceFly"; value: Prefs["spaceFly"] } | { what: "keys"; value: Keys } 
  // the key binding families (`dec_key_binding_families`, `in_2707`): a family is taken (the keys are set and nothing else), the other settings that go with a family of the app's own are set (only
  // by the button that offers them, `dec_first_setup_presets`), the keys as they are now are saved as a family under a name, a saved family is renamed, or deleted
  | { what: "family"; id: string } | { what: "familySettings"; id: string } | { what: "familySave"; name: string } | { what: "familyRename"; id: string; name: string } | { what: "familyDelete"; id: string };

/** The question asked before keys that match no family are replaced (`in_2707`: "say save your current settings first?"). */
export const SAVE_FIRST_TITLE = "Save your current settings first?";
/** What the chooser says under its buttons, about what a family sets. */
export const FAMILY_HINT = "A family is a whole set of keys, and taking one changes the keys only. Default is the app's own. A CAD program's family sets the keys close to that program; it is not the same as that program, and each key can be changed afterwards. The other settings that go with a program are offered when its family is taken, and are changed only if you press their button.";
/** The button that sets the other settings of a family of the app's own, under the list of what it changes. */
export const FAMILY_SETTINGS_BUTTON = "Change these settings too";

/** The words under the Decimals choice. */
/** The words under the usage statistics choice (`dec_feedback_and_friction`, `in_2784`). */
export const USAGE_HINT = "Which tools and keys are used, keys that do nothing, errors, and the kind of computer, browser and graphics card this runs on, so problems can be found and fixed. It is anonymous: it names no one, and holds no model, size, file name or typed text. It is tied to you only if you send a help request. Off stops it at once and forgets what was held.";

export const DECIMALS_HINT = "How many decimal places lengths and angles are shown with. Standard: up to 2 in millimetres, 4 in inches, 2 for an angle. Zeros at the end are not written. It changes only what is shown: the model keeps every size exactly, and a number you type is kept as typed.";

const PAN = [{ v: 0.15, t: "Low" }, { v: 0.3, t: "Medium" }, { v: 0.5, t: "High" }, { v: 1, t: "Follows the fingers" }]; // (the last is the default: the view moves as far as the fingers do, as in other CAD programs and maps; the slower ones are kept, `in_2691` question 29)

export function createSettings(host: HTMLElement, read: () => Prefs, change: (c: Change) => void, /** whether the finger is the device now (`in_2809` item 5): the default is the screen's own kind; main.ts passes the last device used, so a laptop with a touch screen that was last used with the mouse keeps every section */ touch: () => boolean = () => COARSE) {
  const page = document.createElement("div");
  page.style.cssText = `position:fixed;inset:0;display:none;background:${C.fillPage};z-index:${LAYER.page};overflow-y:auto;font:${fontOf("page")};color:${C.ink}`;
  host.appendChild(page);
  const armed = guardOpenClicks(page); // (the press that opened the page must not click on it, `in_674`)
  let capturing: { action: string; index: number } | null = null;
  let note = "";
  let showSent = false; // (the list of what would be sent, shown under the usage choice)
  let showOther = false; // (on a touch screen: the mouse and keyboard sections are shown only after the one control at the end of the page is pressed, `in_2808`, `in_2809` item 5)
  let familyTaken: string | null = null; // (the family of the app's own just taken on this page: what it could not set is said under the chooser until the page is closed)
  // the question open over the page (`in_2707`): save the keys first (`then` is what was asked for: a family, or every key put back), save them as a family, rename a saved family, delete one
  type Asking = { kind: "saveFirst"; then: string | "usualKeys" } | { kind: "save" } | { kind: "rename"; id: string } | { kind: "delete"; id: string };
  let asking: Asking | null = null;
  let askName = "", askWhy = "", askFresh = false;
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
    // the named numbers of the model and the kept answers have a section each (`in_2779`): they were rows of a list under Settings in the ⋯ menu
    body.append(section("Parameters", el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:0 0 8px`, "The named numbers of the model, which sizes can use. The list opens beside the model and this page closes."), textButton("Open the list of parameters", { click: () => { close(); change({ what: "parameters" }); } })));
    body.append(section("Cache", el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:0 0 8px`, p.canClearCache ? "The answers the kernel worked out are kept between visits so a model opens faster. Clearing them is safe: they are made again when needed." : "No answers are kept in this page."), ...(p.canClearCache ? [textButton("Clear cache", { click: () => { change({ what: "clearCache" }); draw(); } })] : [])));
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
    body.append(section("Usage statistics", choice("Help improve the app", [{ v: "on", t: "On" }, { v: "off", t: "Off" }], p.usage ? "on" : "off", (v) => { change({ what: "usage", value: v === "on" }); draw(); }, USAGE_HINT),
      ...(p.usage ? [el("div", `padding:6px 0 2px;border-top:${lineOf(C.rule)}`)] : []),
    ));
    if (p.usage) {
      const box = body.lastElementChild!;
      const lines = showSent ? p.usageLines() : [];
      box.lastElementChild!.append(textButton(showSent ? "Hide what would be sent" : "Show what would be sent", { on: showSent, click: () => { showSent = !showSent; draw(); } }));
      if (showSent) box.append(el("pre", `font:${fontOf("page")};font-size:${TEXT_SIZE.note};color:${C.textHint};white-space:pre-wrap;margin:8px 0 0;max-height:240px;overflow:auto`, lines.length ? lines.join("\n") : "Nothing yet."));
    }
    const other: HTMLElement[] = []; // (the sections that make no sense for a finger: scroll wheel, trackpad, middle button, the keys and Space)
    other.push(section("Mouse and trackpad",
      el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:0 0 6px`, "A left drag on an empty spot rotates the view. To select with a box, hold the left button still for a moment, then drag: left to right takes what is wholly inside it, right to left also what it touches."), // (the hold is kept and taught, `in_2691` question 28, `sw-box-select-needs-hold`)
      choice("Scrolling", [{ v: "auto", t: "Automatic" }, { v: "pan", t: "Pans" }, { v: "zoom", t: "Zooms" }], p.scrollMode, (v) => { change({ what: "scrollMode", value: v as Prefs["scrollMode"] }); draw(); }, "Automatic: a trackpad's two-finger scroll pans and a wheel zooms. A pinch always zooms."),
      choice("Trackpad pan speed", PAN.map((x) => ({ v: String(x.v), t: x.t })), String(PAN.reduce((a, x) => (Math.abs(x.v - p.panScale) < Math.abs(a.v - p.panScale) ? x : a)).v), (v) => { change({ what: "panScale", value: Number(v) }); draw(); }, "How much of a two-finger scroll the view moves by. Follows the fingers: the view moves as far as they do."),
      // the habits of other CAD programs (`in_2691` question 26, `in_2689`, `sw-view-habits-do-nothing-or-something-else`)
      choice("Middle button drag", [{ v: "pan", t: "Pans" }, { v: "orbit", t: "Rotates" }], p.middleButton, (v) => { change({ what: "middleButton", value: v as Prefs["middleButton"] }); draw(); }, "Rotates: as in SolidWorks; Ctrl or Shift with the middle button then pans. Clicking the middle button twice zooms to fit either way."),
      choice("Wheel forward", [{ v: "in", t: "Zooms in" }, { v: "out", t: "Zooms out" }], p.wheelReversed ? "out" : "in", (v) => { change({ what: "wheelReversed", value: v === "out" }); draw(); }, "Zooms out: as in SolidWorks and Fusion 360."),
    ));
    const keys = el("div", "");
    const k = section("Keyboard", ...familyRows(p), el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:0 0 6px`, "Click a key to change it, × to take it away, or add one. Ctrl also means Cmd. Every tool and command is listed; most have no key until you set one, or take a family above. A key that another action has moves to the one you set it on. A Game mode key can be another action's key as well: it flies only while game mode is on, and is the other action's while it is off (D is Fly right and Dimension)."));
    // game mode by Space, held or switched (`dec_game_mode_hold_space` point 4, `in_2696`, `in_2698`)
    k.append(choice("Space (game mode)", [{ v: "hold", t: "Hold" }, { v: "toggle", t: "Toggle" }], p.spaceFly, (v) => { change({ what: "spaceFly", value: v as Prefs["spaceFly"] }); draw(); }, "Hold: the view flies while Space is held down; let it go and the pointer, the buttons and the letter keys are as usual again. Toggle: Space switches flying on, and Space again switches it off. While flying, the Game mode keys below move the view, and the mouse or the arrow keys look around."));
    if (note) k.append(el("div", `padding:8px 10px;margin:6px 0;border-radius:${RADIUS.box};background:${C.warnFill};color:${C.warnInk}`, note));
    for (const g of KEY_GROUPS) { k.append(el("div", `font-size:${TEXT_SIZE.note};font-weight:${WEIGHT.strong};color:${C.textDim};margin:12px 0 2px`, g)); const said = KEY_GROUP_NOTES[g]; if (said) k.append(el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:0 0 4px`, said)); /* (the Game mode keys, `in_2702`; the standard views and the browser's own Ctrl with a digit, `in_2705`) */ for (const a of KEY_ACTIONS.filter((x) => x.group === g)) k.append(keyRow(a, p.keys)); }
    k.append(el("div", "height:10px"), textButton("Put every key back", { click: () => { if (currentFamily(p.keys, p.usualKeys, p.families, p.family) === null) ask({ kind: "saveFirst", then: "usualKeys" }, nextFamilyName(p.families)); else usualKeys(); } })); // (keys that match no family are not replaced without the question, `in_2707`)
    keys.append(k);
    other.push(keys);
    if (!touch()) body.append(...other); // (a mouse or a keyboard: the page is as it was)
    else {
      // one full width, finger sized row at the end opens the rest, so nothing is out of reach
      const count = 5 + KEY_ACTIONS.length;
      const more = el("button", `display:flex;align-items:center;justify-content:space-between;width:100%;box-sizing:border-box;min-height:${TOUCH_MIN}px;padding:10px 18px;margin:0 0 16px;border:${lineOf(C.lineSection)};border-radius:${RADIUS.chip};background:${C.paper};color:${C.ink};font:inherit;cursor:pointer;touch-action:manipulation`);
      more.append(el("span", "", "Keyboard and mouse settings"), el("span", `color:${C.textHint}`, `${count} ${showOther ? "▾" : "▸"}`));
      more.setAttribute("aria-expanded", String(showOther));
      more.addEventListener("click", () => { showOther = !showOther; draw(); });
      body.append(more);
      if (showOther) body.append(...other);
    }
    const top = page.scrollTop;
    const q = question(p);
    page.replaceChildren(body, ...(q ? [q] : []));
    page.scrollTop = top;
    const box = q?.querySelector("input");
    if (box) { box.focus(); if (askFresh) box.select(); } // (the name is there to be typed over, or kept as it is)
    askFresh = false;
  };

  // ---- key binding families (`dec_key_binding_families`, `in_2707`) ----
  const ask = (a: Asking, name = ""): void => { asking = a; askName = name; askWhy = ""; askFresh = true; capturing = null; note = ""; draw(); };
  const unask = (): void => { asking = null; askWhy = ""; draw(); };
  const usualKeys = (): void => { const p = read(); change({ what: "keys", value: Object.fromEntries(Object.entries(p.usualKeys).map(([a, l]) => [a, [...l]])) }); capturing = null; note = ""; familyTaken = null; draw(); };
  /** The family is taken, with nothing asked. */
  const take = (id: string): void => { change({ what: "family", id }); familyTaken = BUILT_IN_FAMILIES.some((f) => f.id === id) ? id : null; capturing = null; note = ""; draw(); };
  /** A family is chosen: keys that match no family (custom, not saved) are first offered to be saved, and nothing is replaced until that is answered. */
  const choose = (id: string): void => { const p = read(); if (currentFamily(p.keys, p.usualKeys, p.families, p.family) === null) ask({ kind: "saveFirst", then: id }, nextFamilyName(p.families)); else take(id); };
  const goOn = (then: string): void => { asking = null; askWhy = ""; if (then === "usualKeys") usualKeys(); else take(then); };
  /** The question's main button, and Enter. A name that cannot be used is said in the question, which stays open. */
  const answer = (): void => {
    const a = asking, p = read();
    if (!a) return;
    if (a.kind === "delete") { change({ what: "familyDelete", id: a.id }); unask(); return; }
    const why = familyNameProblem(askName, p.families, a.kind === "rename" ? a.id : null);
    if (why) { askWhy = why; draw(); return; }
    if (a.kind === "rename") { change({ what: "familyRename", id: a.id, name: askName }); unask(); return; }
    change({ what: "familySave", name: askName });
    if (a.kind === "saveFirst") goOn(a.then); else unask();
  };
  const familyRows = (p: Prefs): HTMLElement[] => {
    const now = currentFamily(p.keys, p.usualKeys, p.families, p.family);
    const rows: HTMLElement[] = [el("div", `font-size:${TEXT_SIZE.note};font-weight:${WEIGHT.strong};color:${C.textDim};margin:0 0 2px`, "Key binding family")];
    const pickers = el("div", `display:flex;gap:${SPACE.close};flex-wrap:wrap;padding:6px 0`);
    for (const f of [...BUILT_IN_FAMILIES.map((b) => ({ id: b.id, label: b.label })), ...p.families.map((o) => ({ id: o.id, label: o.name }))]) pickers.append(textButton(f.label, { on: f.id === now, click: () => choose(f.id) }));
    rows.push(pickers);
    const state = el("div", `display:flex;align-items:center;gap:${SPACE.setting};padding:4px 0 8px;flex-wrap:wrap`);
    state.append(el("div", "flex:1;min-width:180px", `Current family: ${now === null ? CUSTOM_LABEL : familyLabel(now, p.families) ?? CUSTOM_LABEL}`));
    if (now === null) state.append(textButton("Save as a family", { click: () => ask({ kind: "save" }, nextFamilyName(p.families)) })); // (offered only while there is something that is not saved)
    rows.push(state);
    // the person's own families: each can be renamed and deleted without being taken
    for (const o of p.families) {
      const r = el("div", `display:flex;align-items:center;gap:${SPACE.row};padding:6px 0;border-top:${lineOf(C.rule)};flex-wrap:wrap`);
      r.append(el("div", "flex:1;min-width:150px;overflow-wrap:anywhere", o.name), textButton("Rename", { click: () => ask({ kind: "rename", id: o.id }, o.name) }), textButton("Delete", { click: () => ask({ kind: "delete", id: o.id }) }));
      rows.push(r);
    }
    const taken = BUILT_IN_FAMILIES.find((f) => f.id === familyTaken && f.id === now), preset = PRESETS.find((x) => x.id === taken?.preset);
    if (taken && preset) {
      rows.push(el("div", `padding:8px 10px;margin:6px 0;border-radius:${RADIUS.box};background:${C.presetFill};color:${C.presetInk}`, preset.id === "none" ? "The keys are the app's own again." : `The keys are now close to ${taken.label}.${preset.notSet.length ? " Not set, or different here:" : ""}`), ...preset.notSet.map((t) => el("div", `font-size:${TEXT_SIZE.note};color:${C.textDim};padding:2px 10px`, `• ${t}`)));
      // the other settings that go with the family are OFFERED, never taken with it (after review; `in_2707` asks for a key binding family, and the owner's "offer, never do automatically"): each
      // row of this page that would change is named first, and nothing is offered when they are the family's already
      const changes = familySettingsChanges(taken.id, { autoConstraints: p.autoConstraints, detailed: p.detailed, middleButton: p.middleButton, wheelReversed: p.wheelReversed });
      if (changes.length) {
        const offer = el("div", `padding:8px 0;margin:6px 0 0;border-top:${lineOf(C.rule)}`);
        offer.append(el("div", "", preset.id === "none" ? "Your other settings were not changed. The app's own are different in these:" : `Your other settings were not changed. ${taken.label} is different in these:`), ...changes.map((t) => el("div", `font-size:${TEXT_SIZE.note};color:${C.textDim};padding:2px 10px`, `• ${t}`)),
          el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:4px 0 8px`, "The button replaces what you chose for the settings listed, and nothing else. Each can be changed back in its own row of this page."),
          textButton(FAMILY_SETTINGS_BUTTON, { click: () => { change({ what: "familySettings", id: taken.id }); draw(); } }));
        rows.push(offer);
      }
    }
    rows.push(el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:4px 0 10px;padding-bottom:10px;border-bottom:${lineOf(C.rule)}`, FAMILY_HINT));
    return rows;
  };
  /** The question over the page, in the look of the app's windows: what is asked, a name to type where one is wanted, and its buttons (Cancel first, what goes on last). */
  const question = (p: Prefs): HTMLElement | null => {
    const a = asking;
    if (!a) return null;
    const called = (id: string): string => familyLabel(id, p.families) ?? "";
    const veil = el("div", `position:fixed;inset:0;z-index:${LAYER.pageQuestion};background:${C.shade25};display:flex;align-items:center;justify-content:center;padding:${SPACE.setting}`);
    // A press outside the card is Cancel, taken on the CLICK that ends it and not on the press (after review): taking the veil away on the press left the click that ends a tap on a touch screen to
    // land on whatever control of the page then stood under the finger (the hazard `guardOpenClicks` is for). The press must have begun on the veil too, so a drag that selects the name and ends
    // outside the card cancels nothing; and the page lets no click through for a moment after, so a second tap does not change a setting either.
    let pressedOutside = false;
    veil.addEventListener("pointerdown", (e) => { pressedOutside = e.target === veil; });
    veil.addEventListener("click", (e) => { const outside = pressedOutside && e.target === veil; pressedOutside = false; if (outside) { armed(); unask(); } });
    const card = el("div", `${WINDOW};padding:${SPACE.setting} 18px;width:420px;max-width:100%;box-sizing:border-box`);
    card.setAttribute("role", "dialog");
    const title = a.kind === "saveFirst" ? SAVE_FIRST_TITLE : a.kind === "save" ? "Save as a family" : a.kind === "rename" ? "Rename the family" : `Delete the family "${called(a.id)}"?`;
    const words = a.kind === "saveFirst" ? `Your keys match no saved family. ${a.then === "usualKeys" ? "Putting every key back" : `Taking ${called(a.then)}`} replaces them. Save them as a family to keep them; Cancel changes nothing.`
      : a.kind === "save" ? "The keys as they are now are kept under this name, and can be taken again from the list of families."
      : a.kind === "rename" ? "" : "The family is taken off the list. The keys you have now stay as they are.";
    card.append(el("div", `font-size:${TEXT_SIZE.heading};font-weight:${WEIGHT.strong};margin:0 0 6px`, title));
    if (words) card.append(el("div", `font-size:${TEXT_SIZE.note};color:${C.textHint};margin:0 0 10px`, words));
    if (a.kind !== "delete") {
      const label = el("label", `display:flex;align-items:center;gap:${SPACE.row};margin:0 0 6px`);
      const box = document.createElement("input");
      box.type = "text"; box.value = askName; box.maxLength = settings.input.familyNameMax; plainField(box, "name"); // (a plain keyboard, `in_2811`)
      box.style.cssText = `flex:1;min-width:0;padding:9px 10px;border:${lineOf(C.line)};border-radius:${RADIUS.box};font:inherit;color:${C.ink};background:${C.paper};min-height:40px;box-sizing:border-box`;
      box.addEventListener("input", () => { askName = box.value; });
      label.append(el("span", "", "Name"), box);
      card.append(label);
    }
    if (askWhy) card.append(el("div", `padding:8px 10px;margin:6px 0;border-radius:${RADIUS.box};background:${C.warnFill};color:${C.warnInk}`, askWhy));
    const bar = el("div", `display:flex;gap:${SPACE.row};justify-content:flex-end;flex-wrap:wrap;margin-top:10px`);
    bar.append(textButton("Cancel", { click: unask }));
    if (a.kind === "saveFirst") bar.append(textButton("Don't save", { click: () => goOn(a.then) })); // (the AI's choice, not the owner's words: the way to take the other family and let the changed keys go, without a family to delete afterwards)
    bar.append(textButton(a.kind === "rename" ? "Rename" : a.kind === "delete" ? "Delete" : "Save", { tone: "primary", click: answer }));
    card.append(bar);
    veil.append(card);
    return veil;
  };

  const onKey = (e: KeyboardEvent): void => {
    if (page.style.display === "none") return;
    e.stopPropagation();
    if (e.type === "keyup") return;
    if (asking) { // (a question is open: Escape is Cancel, Enter is its main button unless a button has the focus, and every other key is the name's)
      if (e.key === "Escape") { e.preventDefault(); unask(); }
      else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); if (!e.repeat) answer(); }
      return;
    }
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
  const close = (): void => { page.style.display = "none"; capturing = null; note = ""; familyTaken = null; asking = null; askWhy = ""; showOther = false; window.removeEventListener("keydown", onKey, true); window.removeEventListener("keyup", onKey, true); };
  for (const t of ["pointerdown", "pointerup", "wheel", "contextmenu"]) page.addEventListener(t, (e) => { e.stopPropagation(); if (t === "contextmenu") e.preventDefault(); });
  return {
    open(): void { capturing = null; note = ""; asking = null; armed(); draw(); page.style.display = "block"; window.addEventListener("keydown", onKey, true); window.addEventListener("keyup", onKey, true); },
    close,
    get isOpen() { return page.style.display !== "none"; },
    element: page,
  };
}
