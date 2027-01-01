// The settings page (`dec_settings_page`, `in_661`): a page over the whole window, opened from the ⋯ list. Numbers (inch or mm), the view, the mouse and trackpad, and the keyboard with every key binding
// shown and the person able to set their own. It shows what `read()` says and reports each change through `change`; it keeps nothing of its own.
import { KEY_ACTIONS, KEY_GROUPS, KEY_GROUP_NOTES, AUTO_KINDS, chordOf, specText, rebind, unbind, sharedWith } from "../interaction/preferences.ts";
import type { Keys, Auto } from "../interaction/preferences.ts";
import type { NumberSystem, NumberKind, Denominator } from "../shared/units.ts";
import { DENOMINATORS } from "../shared/units.ts";
import { DECIMAL_CHOICES, decimalsToText, decimalsFromText, fxn } from "../shared/numbers.ts";
import { BUILT_IN_FAMILIES, currentFamily, familyLabel, familyNameProblem, nextFamilyName, type SavedFamily } from "../interaction/families.ts";
import { PAN_CHOICES, currentProfile, rowsOf, targetOf, type Row, type SettingsValues } from "../interaction/profiles.ts";
import { settings } from "../shared/settings.ts";
import { textButton, pillShape, squareButton, squareCss, guardOpenClicks, badge, cardCss, fieldCss, ruledRowCss, WINDOW, COARSE, TOUCH_MIN, BAR_BTN } from "./look.ts";
import { C, LAYER, PAD, RADIUS, SPACE, SPACE_PX, TEXT_SIZE, WEIGHT, fontOf, lineOf } from "../shared/style.ts";
import { SHEET_SIZES, INK_TEXT_DEFAULT, POINTS, type DrawingDefaults } from "../interaction/api.ts";
import { LANGUAGES, t, type LanguageCode } from "../shared/i18n.ts";
import { plainField } from "./plainfield.ts";
import { choiceSelect, fillSelect } from "./panelkit.ts";
import { iconSvg } from "./icons.ts";

/** The picture at the head of each section of the page (`in_3073`). */
const SECTION_ICONS: Record<string, string[]> = { "Saved presets": ["person"], Language: ["translate", "speak"], Keyboard: ["keyboard"], Cache: ["database"], "Constraints made automatically": ["constraint"], "Mouse and trackpad": ["mouse"], "New drawings": ["insertfile"], Numbers: ["dimension"], Performance: ["gauge"], "Saved files": ["save"], Sketching: ["pencil"], "Usage statistics": ["bars"], View: ["eye"] };

export interface Prefs { /** the language the page and the texts that are translated are shown in (`q_languages`) */ language: LanguageCode; /** the settings of `dec_settings_more` (`in_3034`): angles shown in decimals or degrees, minutes and seconds; the theme; lighter graphics; zooming toward the pointer; the grid spacing and the arrow key step in millimetres (null: usual); what a new drawing starts with */ angle: "decimal" | "dms"; /** the decimal mark shown (`dec_number_marks`, `in_3063`) */ mark: "auto" | "point" | "comma"; theme: "light" | "dark" | "system"; light: boolean; plain: boolean; /** help is offered when drawing is slow (`dec_speed_check`): on unless switched off */ speedCheck: boolean; zoomToCursor: boolean; gridStep: number | null; step: number | null; drawing: DrawingDefaults; /** how lengths are written: decimal, fractional inches or feet and inches, and the smallest fraction (`dec_length_formats`) */ format: { kind: NumberKind; denom: Denominator }; /** the kernel's answers are kept between sessions (`dec_description_cache`): the Cache section has a button to forget them */ canClearCache: boolean; units: NumberSystem; /** how many decimal places a length or an angle is shown with; null is Standard (`dec_feature_tolerances_decimals`) */ decimals: number | null; meshOutlines: boolean; outlines: boolean; /** the tools of the cuts are drawn as ghosts */ cuts: boolean; /** a new project shows the axes and planes */ axes: boolean; /** the detailed display (`dec_detailed_display`): off unless the person switched it on */ detailed: boolean; scrollMode: "auto" | "pan" | "zoom"; panScale: number; /** what a drag with the middle button does, and whether the wheel zooms the other way (`in_2691` question 26) */ middleButton: "pan" | "orbit"; wheelReversed: boolean; /** how Space begins and ends game mode (`dec_game_mode_hold_space`) */ spaceFly: "hold" | "toggle"; keys: Keys; usualKeys: Keys; /** the key binding families the person saved, and the family last taken or saved (`dec_key_binding_families`, `in_2707`): which family is the current one is read off the keys */ families: SavedFamily[]; family: string | null; keepHistory: boolean; /** usage statistics (`dec_feedback_and_friction`): on unless switched off; `usageLines` are the last events as they would be sent */ usage: boolean; usageLines: () => string[]; snapSketch: boolean; /** which kinds of constraint a snap makes by itself (`dec_auto_constraint_toggles`): all off unless the person switched one on */ autoConstraints: Auto }
export type Change =
  | { what: "clearCache" } | { what: "units"; value: NumberSystem } | { what: "decimals"; value: number | null } | { what: "outlines"; value: boolean } | { what: "meshOutlines"; value: boolean } | { what: "cuts"; value: boolean } | { what: "axes"; value: boolean } | { what: "detailed"; value: boolean } | { what: "snapSketch"; value: boolean } | { what: "autoConstraint"; kind: keyof Auto; value: boolean } | { what: "keepHistory"; value: boolean } | { what: "usage"; value: boolean } | { what: "scrollMode"; value: Prefs["scrollMode"] } | { what: "panScale"; value: number } | { what: "middleButton"; value: Prefs["middleButton"] } | { what: "wheelReversed"; value: boolean } | { what: "spaceFly"; value: Prefs["spaceFly"] } | { what: "angle"; value: Prefs["angle"] } | { what: "mark"; value: Prefs["mark"] } | { what: "theme"; value: Prefs["theme"] } | { what: "language"; value: LanguageCode } | { what: "light"; value: boolean } | { what: "plain"; value: boolean } | { what: "performanceUsual" } | { what: "speedCheck"; value: boolean } | { what: "zoomToCursor"; value: boolean } | { what: "gridStep"; value: number | null } | { what: "step"; value: number | null } | { what: "drawing"; value: DrawingDefaults } | { what: "keys"; value: Keys } 
  // the profiles (`dec_settings_profiles`, `dec_key_binding_families`): a profile is taken with the rows the person left out of the preview kept as they are (`keysOnly`: from the chooser in Keyboard, only its
  // keys), the settings as they are now are saved as a profile under a name, a saved profile is renamed, or deleted
  | { what: "profile"; id: string; skip: string[]; keysOnly: boolean } | { what: "format"; kind: NumberKind; denom: Denominator } | { what: "familySave"; name: string } | { what: "familyRename"; id: string; name: string } | { what: "familyDelete"; id: string };

/** The question asked before keys that match no family are replaced (`in_2707`: "say save your current settings first?"). */
const SAVE_FIRST_TITLE = "Save your current settings first?";
/** The card that lists what taking a profile would change (`in_3022`: "a preview which shows everything changed and allows you to cancel individual changes"). */
const PREVIEW_WORDS = "These settings would change. Untick any you want to keep as they are; nothing else is touched.";
/** What the profile chooser says under its buttons. */
const PROFILE_HINT = "A preset keeps every setting on this page under a name. Choosing one shows what would change first. Default puts every one back as the app comes. A CAD program's preset sets only what that program has habits for.";
/** What the chooser in Keyboard says: the same sets, keys only. */
/** The words under the length format choice. */
const FORMAT_HINT = "Decimal: as the number system says. Fractional inches and Feet and inches show lengths as 1 3/8\" and 5'-3 1/2\", rounded to the smallest fraction chosen; they are in inches. Only what is shown changes: the model keeps every size exactly. You can type 1 3/8, 1+3/8 or 5'-3 1/2\" into any length box.";

/** The words under the Decimals choice. */
/** The words under the usage statistics choice (`dec_feedback_and_friction`, `in_2784`). */
const USAGE_HINT = "Which tools and keys are used, keys that do nothing, errors, and the kind of computer, browser and graphics card this runs on, so problems can be found and fixed. It is anonymous: it names no one, and holds no model, size, file name or typed text. It is tied to you only if you send a help request. Off stops it at once and forgets what was held.";

const DECIMALS_HINT = "How many decimal places lengths (in a decimal format) and angles are shown with. Standard: up to 2 in millimetres, 4 in inches, 2 for an angle. Zeros at the end are not written. It changes only what is shown: the model keeps every size exactly, and a number you type is kept as typed.";

const PAN = PAN_CHOICES;
/** Everything of the page a profile can hold, as it is now. */
const valuesOf = (p: Prefs): SettingsValues => ({ units: p.units, decimals: p.decimals, kind: p.format.kind, denom: p.format.denom, outlines: p.outlines, meshOutlines: p.meshOutlines, detailed: p.detailed, snapSketch: p.snapSketch, autoConstraints: p.autoConstraints, scrollMode: p.scrollMode, panScale: p.panScale, middleButton: p.middleButton, wheelReversed: p.wheelReversed, spaceFly: p.spaceFly, angle: p.angle, mark: p.mark, theme: p.theme, light: p.light, plain: p.plain, zoomToCursor: p.zoomToCursor, gridStep: p.gridStep, step: p.step, drawing: p.drawing, cuts: p.cuts, axes: p.axes, speedCheck: p.speedCheck, keys: p.keys });

export function createSettings(host: HTMLElement, read: () => Prefs, change: (c: Change) => void, /** whether the finger is the device now (`in_2809` item 5): the default is the screen's own kind; main.ts passes the last device used, so a laptop with a touch screen that was last used with the mouse keeps every section */ touch: () => boolean = () => COARSE) {
  const page = document.createElement("div");
  page.style.cssText = `position:fixed;inset:0;display:none;background:${C.page};z-index:${LAYER.page};overflow-y:auto;font:${fontOf("page")};color:${C.ink}`;
  host.appendChild(page);
  // the "?" of a description: with a mouse it shows while the pointer is on its row; on a touch screen always, and on one not told as such from the first touch
  const quiet = document.createElement("style");
  quiet.textContent = "@media (hover:hover){[data-settings]:not([data-touch]) .why{opacity:0}[data-settings] .whyrow:hover .why,[data-settings] .why:focus-visible,[data-settings] .why[aria-expanded=true]{opacity:1}}";
  document.head.appendChild(quiet);
  page.dataset.settings = "1";
  page.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") page.dataset.touch = "1"; }, true);
  const armed = guardOpenClicks(page); // (the press that opened the page must not click on it, `in_674`)
  let capturing: { action: string; index: number } | null = null;
  let note = "";
  let noteAt = ""; // (the action whose key the note is about: it is said in that action's row, `in_4148`)
  let showSent = false; // (the list of what would be sent, shown under the usage choice)
  let showOther = false; // (on a touch screen: the mouse and keyboard sections are shown only after the one control at the end of the page is pressed, `in_2808`, `in_2809` item 5)
  // the question open over the page (`in_2707`): save the settings first (`then` is what was asked for: a profile, or every key put back), save them as a profile, rename a saved profile, delete one, or the preview
  // of what taking a profile would change (`in_3028`), whose rows the person may untick (`skipped`)
  type Asking = { kind: "saveFirst"; then: string | "usualKeys"; keysOnly: boolean } | { kind: "save" } | { kind: "rename"; id: string } | { kind: "delete"; id: string } | { kind: "preview"; id: string; keysOnly: boolean };
  let asking: Asking | null = null;
  let skipped = new Set<string>();
  let askName = "", askWhy = "", askFresh = false;
  const el = (tag: string, css = "", text = ""): HTMLElement => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text) e.textContent = text; return e; };
  /** A warning of the page: its words in the ink beside the amber warning badge (`dec_control_styles`). */
  const warnNote = (text: string): HTMLElement => { const d = el("div", `padding:${PAD.field};margin:${SPACE.close} 0;border-radius:${RADIUS.box};background:${C.amberSelected};color:${C.ink}`, text); d.prepend(badge("amber", { icon: "warn", css: `vertical-align:text-bottom;margin-right:${SPACE.close}` })); return d; };
  const section = (title: string, ...rows: HTMLElement[]): HTMLElement => {
    const s = el("div", cardCss(`margin:0 0 ${SPACE.wide}`));
    const h = el("h2", `font-size:${TEXT_SIZE.heading};margin:${SPACE.row} 0 ${SPACE.close};display:flex;align-items:center;gap:${SPACE.row}`);
    for (const k of SECTION_ICONS[title] ?? []) { const i = el("span", `display:inline-flex;color:${C.faded}`); i.innerHTML = iconSvg(k); i.querySelector("svg")?.setAttribute("width", "20"); i.querySelector("svg")?.setAttribute("height", "20"); h.append(i); } // (a picture first: a person who cannot read the page can still find the section, `in_3073`)
    h.append(el("span", "", t(title)));
    h.className = "whyrow";
    s.append(h, ...rows);
    s.dataset.section = "1";
    return s;
  };
  const opened = new Set<string>(); // (the descriptions shown: a change draws the page again, and they stay open)
  /** A "?" after a name: pressed, `text` is shown in `box`, and again it goes. */
  const why = (text: string, css: string): { mark: HTMLElement; box: HTMLElement } => {
    const mark = el("button", pillShape({ circle: true, height: 20, ink: C.faded }, `display:inline-flex;font-size:${TEXT_SIZE.note};cursor:pointer`), "?") as HTMLButtonElement;
    const box = el("div", `font-size:${TEXT_SIZE.note};font-weight:normal;color:${C.faded};${css}`, text);
    const show = (): void => { const on = opened.has(text); box.style.display = on ? "block" : "none"; mark.setAttribute("aria-expanded", String(on)); };
    (mark as HTMLButtonElement).type = "button";
    mark.className = "why";
    mark.title = "What this does";
    mark.addEventListener("click", () => { if (!opened.delete(text)) opened.add(text); show(); });
    show();
    return { mark, box };
  };
  /** A section with its description behind a "?" beside its heading. */
  const about = (s: HTMLElement, text: string): HTMLElement => {
    const h = s.firstElementChild!, { mark, box } = why(text, `margin:0 0 ${SPACE.row}`);
    h.append(mark);
    box.dataset.about = "1";
    h.after(box);
    return s;
  };
  /** One choice of several (`dec_control_styles`: squarer in Settings): filled when it is the one, pale when not. */
  const toggle = (label: string, on: boolean, click: () => void): HTMLButtonElement => {
    const b = squareButton(document.createElement("button"), { state: on ? "chosen" : "pale", size: "body", strong: true, height: BAR_BTN });
    b.type = "button";
    b.textContent = t(label); // (in the language chosen, `q_languages`)
    b.setAttribute("aria-pressed", String(on)); // (which one is chosen is said, not only shown, `in_4148`)
    b.addEventListener("click", click);
    return b;
  };
  /** The languages as a grid of buttons, each in its own name: a person who cannot read the page still finds theirs (`in_3073`). */
  const languageRow = (current: string, pick: (v: string) => void): HTMLElement => {
    const r = el("div", ruledRowCss());
    const grid = el("div", `display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:${SPACE.close}`);
    for (const l of LANGUAGES) { const b = toggle(l.name, l.code === current, () => pick(l.code)); b.lang = l.code; b.setAttribute("translate", "no"); b.style.width = "100%"; grid.append(b); }
    r.append(grid);
    return r;
  };
  const choice = (label: string, options: { v: string; t: string }[], current: string, pick: (v: string) => void, hint = ""): HTMLElement => {
    const r = el("div", ruledRowCss(`display:flex;align-items:center;gap:${SPACE.loose};flex-wrap:wrap`));
    r.className = "whyrow";
    const l = el("div", "flex:1;min-width:180px");
    const name = el("div", `display:flex;align-items:center;gap:${SPACE.row}`);
    name.append(el("span", "", t(label)));
    l.append(name);
    if (hint) { const { mark, box } = why(hint, `margin-top:${SPACE.hair}`); name.append(mark); l.append(box); }
    const g = el("div", `display:flex;gap:${SPACE.close};flex-wrap:wrap;justify-content:flex-end;max-width:100%`);
    // many choices, or long ones in the language chosen, are a dropdown: a row of buttons would run off the page to the right
    const many = options.length > 4 || options.reduce((n, o) => n + t(o.t).length, 0) > 34;
    if (many) {
      const sel = choiceSelect(() => pick(sel.value));
      sel.style.width = "auto"; sel.style.maxWidth = "100%";
      fillSelect(sel, options.map((o) => ({ id: o.v, label: t(o.t) })), current);
      g.append(sel);
    } else for (const o of options) {
      g.append(toggle(o.t, o.v === current, () => pick(o.v)));
    }
    r.append(l, g);
    return r;
  };
  /** One of the two presses inside a key's button: no look of its own. */
  const keyPart = (text: string, css: string, click: () => void): HTMLElement => { const b = el("button", `align-self:stretch;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:${RADIUS.box};background:transparent;color:inherit;font:inherit;cursor:pointer;touch-action:manipulation;${css}`, text); (b as HTMLButtonElement).type = "button"; b.addEventListener("click", click); return b; };

  const keyRow = (a: { id: string; label: string }, keys: Keys): HTMLElement => {
    const r = el("div", ruledRowCss(`display:flex;align-items:center;gap:${SPACE.row};flex-wrap:wrap`, true));
    r.append(el("div", "flex:1;min-width:150px", a.label));
    // its keys stand together at the right, and stay there when the row is too narrow for one line (`in_3319`)
    const all = el("div", `display:flex;gap:${SPACE.row};flex-wrap:wrap;justify-content:flex-end;margin-left:auto;max-width:100%`);
    r.append(all);
    const list = keys[a.id] ?? [];
    for (const [i, spec] of list.entries()) {
      const on = capturing?.action === a.id && capturing.index === i;
      // one squarer button with the × inside: two presses side by side, neither inside the other (`dec_control_styles`, `in_3319`)
      const g = el("div", squareCss({ state: on ? "lit" : "pale", size: "body", height: BAR_BTN, pad: 0, min: 0 }, "gap:0;cursor:default"));
      g.append(
        keyPart(on ? "Press a key…" : specText(spec), `min-width:60px;padding:0 ${SPACE.close} 0 ${SPACE.loose}`, () => { capturing = on ? null : { action: a.id, index: i }; note = ""; draw(); }),
        keyPart("×", `padding:0 ${COARSE ? SPACE.wide : SPACE.loose} 0 ${COARSE ? SPACE.loose : SPACE.close};color:${C.red}`, () => { change({ what: "keys", value: unbind(keys, a.id, i) }); capturing = null; note = ""; draw(); }),
      );
      g.children[1]!.setAttribute("title", "Take this key away");
      all.append(g);
    }
    const adding = capturing?.action === a.id && capturing.index >= list.length;
    const add = squareButton(el("button"), { state: adding ? "lit" : "pale", size: "body", height: BAR_BTN, min: BAR_BTN }, `color:${adding ? C.ink : C.faded}`);
    add.textContent = adding ? "Press a key…" : list.length ? "+" : "Set a key";
    (add as HTMLButtonElement).type = "button";
    add.addEventListener("click", () => { capturing = adding ? null : { action: a.id, index: list.length }; note = ""; draw(); });
    all.append(add);
    if (note && noteAt === a.id) { const w = warnNote(note); w.style.flex = "1 0 100%"; w.style.boxSizing = "border-box"; r.append(w); } // (under the key it is about: at the top of the list it was out of view, and a refused key seemed to do nothing, `in_4148`)
    return r;
  };

  // the search (`in_3240`): one box kept through every redraw, so typing is not interrupted; it hides what does not match, and draws nothing again
  const search = document.createElement("input");
  search.type = "search"; search.placeholder = "Search settings"; search.setAttribute("aria-label", "Search settings"); // (in English, for the page to put into the language as it does every text: said once in the language of the start, it stayed in it, `in_4148`)
  plainField(search, "name");
  search.style.cssText = `flex:1;width:100%;min-width:0;border:0;padding:0;margin:0;outline:none;background:transparent;font:inherit;color:${C.ink};-webkit-appearance:none;appearance:none`;
  // the box it stands in is the pill the Done button is (`in_3320`), with a looking glass at its left; a label, so a press anywhere on it types; its edge is teal while it is typed in
  const searchBox = el("label", pillShape({}, `flex:1 1 0;min-width:0;justify-content:flex-start;cursor:text`));
  searchBox.innerHTML = iconSvg("search");
  (searchBox.firstElementChild as SVGElement).style.cssText = `flex:none;color:${C.faded}`;
  searchBox.append(search);
  const searchEdge = searchBox.style.borderColor;
  search.addEventListener("focus", () => { searchBox.style.borderColor = C.teal; });
  search.addEventListener("blur", () => { searchBox.style.borderColor = searchEdge; });
  search.addEventListener("input", () => filter());
  const none = el("div", `display:none;padding:${SPACE.row} ${SPACE.hair};color:${C.ink}`, "No settings match");
  /** Hides a row, or gives it back as it was: its own `display` (a row is a flex line, a shut description is `none`) is kept, not cleared (`in_3319`). */
  const showIf = (e: HTMLElement, on: boolean): void => {
    if (!on) { e.dataset.was ??= e.style.display; e.style.display = "none"; }
    else if (e.dataset.was !== undefined) { e.style.display = e.dataset.was; delete e.dataset.was; }
  };
  /** Only what has the words typed: a section whose name or description has them is shown whole, else its rows that have them (a row's hidden description counts). With nothing typed all is as drawn. */
  const filter = (): void => {
    const q = search.value.trim().toLocaleLowerCase();
    const hit = (e: Element): boolean => (e.textContent ?? "").toLocaleLowerCase().includes(q);
    let any = false;
    for (const s of Array.from(page.querySelectorAll<HTMLElement>("[data-section]"))) {
      const rows = Array.from(s.children).slice(1) as HTMLElement[];
      const whole = !q || hit(s.firstElementChild!) || rows.some((r) => r.dataset.about !== undefined && hit(r));
      let shown = whole, head: HTMLElement | null = null, headHit = false;
      for (const r of rows) {
        if (r.dataset.about !== undefined) continue;
        if (r.dataset.group !== undefined) { head = r; headHit = !whole && hit(r); showIf(r, whole || headHit); if (headHit) shown = true; continue; }
        const on = whole || headHit || (r.dataset.extra === undefined && hit(r));
        showIf(r, on);
        if (on) { shown = true; if (head) showIf(head, true); }
      }
      s.style.display = shown && !(s.dataset.other !== undefined && !q && touch() && !showOther) ? "" : "none";
      if (shown) any = true;
    }
    const more = page.querySelector<HTMLElement>("[data-more]");
    if (more) more.style.display = q ? "none" : "flex";
    none.style.display = q && !any ? "block" : "none";
  };

  const draw = (): void => {
    const p = read();
    const head = el("div", `position:sticky;top:0;background:${C.page};padding:${SPACE.loose} 0 ${SPACE.row};display:flex;align-items:center;gap:${SPACE.loose};z-index:${LAYER.stickyHead}`);
    const gear = el("span", "display:inline-flex;flex:none"); // (a gear in place of the word "Settings")
    gear.innerHTML = iconSvg("cog");
    gear.querySelector("svg")?.setAttribute("width", "28"); gear.querySelector("svg")?.setAttribute("height", "28");
    gear.setAttribute("role", "img"); gear.setAttribute("aria-label", t("Settings")); gear.title = t("Settings");
    head.append(gear, searchBox, textButton("Done", { tone: "primary", click: close }));
    const body = el("div", `max-width:720px;margin:0 auto;padding:0 ${SPACE.wide} calc(${SPACE.section} + ${SPACE.wide})`);
    body.append(head);
    body.append(profileSection(p));
    body.append(about(section("Language", languageRow(p.language, (v) => { change({ what: "language", value: v as LanguageCode }); draw(); })), "The page, tooltips and messages are shown in this language; a text that is not translated yet stays in English."));
    // the kept answers have a section (`in_2779`); the named numbers are the Params tab of the History list now (`in_3024`)
    body.append(about(section("Cache", ...(p.canClearCache ? [textButton("Clear cache", { click: () => { change({ what: "clearCache" }); draw(); } })] : [])), p.canClearCache ? "The answers the kernel worked out are kept between visits so a model opens faster. Clearing them is safe: they are made again when needed." : "No answers are kept in this page."));
    body.append(section("Numbers", choice("Number system", [{ v: "mm", t: "Millimetres" }, { v: "in", t: "Inches" }], p.units, (v) => { change({ what: "units", value: v as NumberSystem }); draw(); }, "What lengths are shown and typed in. The model itself is kept exactly, whichever you use."),
      // how a length is written (`dec_length_formats`, `in_3028`): in decimals, fractional inches or feet and inches; the two with fractions are inch formats, and round to the smallest fraction chosen
      choice("Length format", [{ v: "decimal", t: "Decimal" }, { v: "fractional", t: "Fractional inches" }, { v: "feet", t: "Feet and inches" }], p.units === "in" ? p.format.kind : "decimal", (v) => { change({ what: "format", kind: v as NumberKind, denom: p.format.denom }); draw(); }, FORMAT_HINT),
      ...(p.units === "in" && p.format.kind !== "decimal" ? [choice("Smallest fraction", DENOMINATORS.map((n) => ({ v: String(n), t: `1/${n}` })), String(p.format.denom), (v) => { change({ what: "format", kind: p.format.kind, denom: Number(v) as Denominator }); draw(); }, "Lengths are rounded to the nearest one of these. 1/16 is the usual for a shop drawing, 1/32 and 1/64 for finer work.")] : []),
      choice("Angle format", [{ v: "decimal", t: "Decimal degrees" }, { v: "dms", t: "Degrees, minutes, seconds" }], p.angle, (v) => { change({ what: "angle", value: v as Prefs["angle"] }); draw(); }, "How an angle is shown: 30.25° or 30°15'. Typing an angle is always in decimal degrees."),
      choice("Decimal mark", [{ v: "auto", t: "Same as the language" }, { v: "point", t: "Point (12.5)" }, { v: "comma", t: "Comma (12,5)" }], p.mark, (v) => { change({ what: "mark", value: v as Prefs["mark"] }); draw(); }, "The mark between the whole part and the decimals of a number that is shown. Typing reads both. Saved files and exports always use a point."),
      // how many decimal places are shown (`dec_feature_tolerances_decimals`, `in_2703`, `in_2704`): Standard is what the app showed before the choice existed
      choice("Decimals", DECIMAL_CHOICES.map((d) => ({ v: decimalsToText(d), t: d === null ? "Standard" : String(d) })), decimalsToText(p.decimals), (v) => { change({ what: "decimals", value: decimalsFromText(v) }); draw(); }, DECIMALS_HINT),
    ));
    body.append(section("View", choice("Theme", [{ v: "light", t: "Light" }, { v: "dark", t: "Dark" }, { v: "system", t: "Same as the computer" }], p.theme, (v) => { change({ what: "theme", value: v as Prefs["theme"] }); draw(); }, "The colours of the page and the 3D view. A drawing's paper stays white, as it prints."),
choice("Edge lines", [{ v: "on", t: "Show" }, { v: "off", t: "Hide" }], p.outlines ? "on" : "off", (v) => { change({ what: "outlines", value: v === "on" }); draw(); }, "The dark lines along a body's edges. Hidden, a body is drawn by its shading alone."),
      choice("Mesh edge lines", [{ v: "on", t: "Show" }, { v: "off", t: "Hide" }], p.meshOutlines ? "on" : "off", (v) => { change({ what: "meshOutlines", value: v === "on" }); draw(); }, "The dark lines on mesh bodies, where their triangles turn sharply. Hidden, a mesh is drawn by its shading alone."),
      choice("Show cuts", [{ v: "on", t: "On" }, { v: "off", t: "Off" }], p.cuts ? "on" : "off", (v) => { change({ what: "cuts", value: v === "on" }); draw(); }, "On: what each cut took away is drawn faintly. Off: only for the cut you select."),
      choice("Axes and planes", [{ v: "on", t: "Show" }, { v: "off", t: "Hide" }], p.axes ? "on" : "off", (v) => { change({ what: "axes", value: v === "on" }); draw(); }, "How a new or opened project starts. The dot at the origin shows or hides them."),
      // the one switch of the detailed display (`dec_detailed_display`, `in_2692`, `in_2694`): off unless switched on; it changes what is drawn and nothing that a click, a key or a number does
      choice("Detailed display", [{ v: "on", t: "On" }, { v: "off", t: "Off" }], p.detailed ? "on" : "off", (v) => { change({ what: "detailed", value: v === "on" }); draw(); }, "Off: a sketch shows the dimensions and constraints of what you select. On, as in other CAD programs: an open sketch shows all its dimensions with their witness lines and all its constraints, says beside its name whether it is under-defined or fully defined, and is drawn teal while under-defined; History rows carry their amounts and a cut is named Cut. It changes only what is shown."),
    ));
    const inch = p.units === "in";
    const tag = (text: string): string => t("{0} (default)", text); // the value the app starts with is in the list with its own number, and says so (`in_3076`)
    const STEP_DEFAULT_MM = 0.1;
    const mmText = (m: number): string => `${fxn(m, 2)} mm`; // (with the decimal mark chosen, as every other number of the page)
    const stepChoices = (first: string | null, mms: number[], texts: string[], tagged = true): { v: string; t: string }[] => [...(first === null ? [] : [{ v: "usual", t: first }]), ...mms.map((m, i) => ({ v: String(m), t: tagged && m === STEP_DEFAULT_MM ? tag(texts[i]!) : texts[i]! }))]; // (`tagged` off for the grid: its default is "Automatic", not 0.1 mm, `dec_settings_more`, `in_4148`)
    const stepPick = (mm: number | null, list: { v: string }[]): string => (mm === null ? (list.some((x) => x.v === "usual") ? "usual" : String(STEP_DEFAULT_MM)) : list.reduce((a, x) => (Math.abs(Number(x.v) - mm) < Math.abs(Number(a.v) - mm) || a.v === "usual" ? x : a)).v);
    const gridList = inch ? stepChoices(t("Automatic"), [1.5875, 3.175, 6.35, 12.7, 25.4], ['1/16"', '1/8"', '1/4"', '1/2"', '1"']) : stepChoices(t("Automatic"), [0.1, 0.5, 1, 5, 10], [0.1, 0.5, 1, 5, 10].map(mmText), false);
    const stepList = inch ? stepChoices(tag(`${fxn(STEP_DEFAULT_MM, 1)} mm`), [0.0254, 0.254, 0.79375, 1.5875, 3.175], ['0.001"', '0.01"', '1/32"', '1/16"', '1/8"']) : stepChoices(null, [0.01, 0.1, 0.5, 1, 5], [0.01, 0.1, 0.5, 1, 5].map(mmText));
    const dd = p.drawing, set = (d: Partial<DrawingDefaults>): void => { change({ what: "drawing", value: { ...dd, ...d } }); draw(); };
    const autoSize = inch ? "ANSI B" : "A3", autoAngle = inch ? "third" : "first";
    const autoStyle = p.units === "mm" ? "mm" : p.format.kind === "decimal" ? "in" : p.format.kind; // what the Numbers section gives a drawing that has chosen nothing
    const styleKey = dd.style === null ? autoStyle : dd.style.system === "mm" ? "mm" : dd.style.kind === "decimal" ? "in" : dd.style.kind;
    const pointList = (auto: number, xs: number[]): { v: string; t: string }[] => xs.map((x) => ({ v: String(x), t: x === auto ? tag(`${fxn(x, 1)} pt`) : `${fxn(x, 1)} pt` }));
    const pointPick = (x: number | null, auto: number): string => String(x ?? auto);
    const pointSet = (x: string, auto: number): number | null => (Number(x) === auto ? null : Number(x));
    const AUTO_TEXT = +(INK_TEXT_DEFAULT * POINTS.text).toFixed(1), AUTO_LINE = +POINTS.line.toFixed(1);
    // for a computer with little power (`dec_settings_more`, `in_3036`): off is how the app is; the button puts them all back
    const lowPower = p.light || p.plain;
    const usualRow = el("div", `padding:${SPACE.row} 0 ${SPACE.hair};display:flex;align-items:center;gap:${SPACE.loose}`);
    usualRow.append(textButton("Back to default", { click: () => { change({ what: "performanceUsual" }); draw(); } }), el("span", `font-size:${TEXT_SIZE.note};color:${C.faded}`, lowPower ? "Some of these are on." : "As the app is."));
    body.append(about(section("Performance",
      
      choice("Light graphics", [{ v: "off", t: "Off" }, { v: "on", t: "On" }], p.light ? "on" : "off", (v) => { change({ what: "light", value: v === "on" }); draw(); }, "The picture is drawn at one pixel to a screen pixel, never more. The biggest saving on a sharp screen; lines and text are a little softer."),
      choice("Plain surfaces", [{ v: "off", t: "Off" }, { v: "on", t: "On" }], p.plain ? "on" : "off", (v) => { change({ what: "plain", value: v === "on" }); draw(); }, "A body is drawn without its glossy coat and the reflection of the studio. A little flatter, and lighter to draw."),
      usualRow,
      choice("Speed check", [{ v: "on", t: "On" }, { v: "off", t: "Off" }], p.speedCheck ? "on" : "off", (v) => { change({ what: "speedCheck", value: v === "on" }); draw(); }, "On: if drawing is slow, help is offered. Nothing is sent."),
    ), "For a computer with little memory or power. Quality settings start off, as the app is. Edge lines (View) and Detailed display also cost a little when on."));
    body.append(about(section("New drawings",
      
      choice("Paper size", SHEET_SIZES.map((s) => ({ v: s, t: s === autoSize ? tag(s) : s })), dd.size ?? autoSize, (v) => set({ size: v === autoSize ? null : (v as DrawingDefaults["size"]) }), "The default follows the number system: A3 in millimetres, ANSI B in inches."),
      choice("Projection", [{ v: "first", t: autoAngle === "first" ? tag(t("First angle")) : "First angle" }, { v: "third", t: autoAngle === "third" ? tag(t("Third angle")) : "Third angle" }], dd.angle ?? autoAngle, (v) => set({ angle: v === autoAngle ? null : (v as DrawingDefaults["angle"]) }), "First angle is the usual in Europe and Asia; third angle in the USA."),
      choice("Text size", pointList(AUTO_TEXT, [8, 10, 12, AUTO_TEXT, 18]), pointPick(dd.textPt, AUTO_TEXT), (v) => set({ textPt: pointSet(v, AUTO_TEXT) }), "The size of the text on the sheet."),
      choice("Line weight", pointList(AUTO_LINE, [0.7, 1, AUTO_LINE, 2]), pointPick(dd.linePt, AUTO_LINE), (v) => set({ linePt: pointSet(v, AUTO_LINE) }), "The weight of the lines on the sheet."),
      choice("Dimension format", [["mm", "Millimetres"], ["in", "Decimal inches"], ["fractional", "Fractional inches"], ["feet", "Feet and inches"]].map(([v, w]) => ({ v: v!, t: v === autoStyle ? tag(t(w!)) : w! })), styleKey, (v) => set({ style: v === autoStyle ? null : { system: v === "mm" ? "mm" : "in", kind: v === "fractional" || v === "feet" ? v : "decimal", denom: dd.style?.denom ?? 16 } }), "How the dimensions of a new drawing are written. The default is how the Numbers section shows lengths."),
      ...(dd.style && dd.style.kind !== "decimal" ? [choice("Smallest fraction", DENOMINATORS.map((n) => ({ v: String(n), t: `1/${n}` })), String(dd.style.denom), (v) => set({ style: { ...dd.style!, denom: Number(v) as Denominator } }), "Lengths are rounded to the nearest one of these.")] : []),
    ), "What a drawing starts with when you make one. A drawing you have already made keeps its own, and each sheet can still be changed in the Drawings window."));
    body.append(section("Sketching", choice("Grid spacing", gridList, stepPick(p.gridStep, gridList), (v) => { change({ what: "gridStep", value: v === "usual" ? null : Number(v) }); draw(); }, "Automatic: a round spacing that fits what is in view, and finer as you zoom in. A chosen spacing is kept, and only made coarser when it would be too close to see."),
      choice("Arrow key step", stepList, stepPick(p.step, stepList), (v) => { change({ what: "step", value: v === "usual" || Number(v) === STEP_DEFAULT_MM ? null : Number(v) }); draw(); }, "How far an arrow key, or a drag on an arrow, changes a distance. The default is 0.1 mm."),
      choice("Snapping", [{ v: "on", t: "On" }, { v: "off", t: "Off" }], p.snapSketch ? "on" : "off", (v) => { change({ what: "snapSketch", value: v === "on" }); draw(); }, "On: while drawing, a point is pulled to corners and edges, and a line to level, upright or parallel. Off: it is where the pointer is. Typed sizes are the same either way.")));
    // a switch for each kind of constraint a snap offers (`dec_auto_constraint_toggles`, `in_2693`, `in_2694`): all off unless the person switches one on, so the default stays an offer, never made unasked (`in_2691`)
    body.append(about(section("Constraints made automatically",
      
      ...AUTO_KINDS.map((k) => choice(k.label, [{ v: "on", t: "On" }, { v: "off", t: "Off" }], p.autoConstraints[k.id] ? "on" : "off", (v) => { change({ what: "autoConstraint", kind: k.id, value: v === "on" }); draw(); }, k.hint)),
    ), "Off: a snap only places the point or the line, and its constraint is offered as an amber icon you can click. On: a constraint of that kind is made at once, as in other CAD programs. All are off unless you switch them on here."));
    body.append(section("Saved files", choice("Include the log of what was done", [{ v: "on", t: "Include" }, { v: "off", t: "Leave out" }], p.keepHistory ? "on" : "off", (v) => { change({ what: "keepHistory", value: v === "on" }); draw(); }, "A saved project always holds the model and its steps. With this on it also holds the last few hundred things done (clicks, typed numbers, menu choices) so a problem can be looked into from the file; it makes the file larger.")));
    body.append(section("Usage statistics", choice("Help improve the app", [{ v: "on", t: "On" }, { v: "off", t: "Off" }], p.usage ? "on" : "off", (v) => { change({ what: "usage", value: v === "on" }); draw(); }, USAGE_HINT),
      ...(p.usage ? [el("div", ruledRowCss(`padding-bottom:${SPACE.hair}`, true))] : []),
    ));
    if (p.usage) {
      const box = body.lastElementChild!;
      const lines = showSent ? p.usageLines() : [];
      box.lastElementChild!.append(textButton(showSent ? "Hide what would be sent" : "Show what would be sent", { on: showSent, click: () => { showSent = !showSent; draw(); } }));
      if (showSent) box.append(el("pre", `font:${fontOf("page")};font-size:${TEXT_SIZE.note};color:${C.faded};white-space:pre-wrap;margin:${SPACE.row} 0 0;max-height:240px;overflow:auto`, lines.length ? lines.join("\n") : "Nothing yet."));
    }
    const other: HTMLElement[] = []; // (the sections that make no sense for a finger: scroll wheel, trackpad, middle button, the keys and Space)
    other.push(about(section("Mouse and trackpad",
       // (the hold is kept and taught, `in_2691` question 28, `sw-box-select-needs-hold`)
      choice("Scrolling", [{ v: "auto", t: "Automatic" }, { v: "pan", t: "Pans" }, { v: "zoom", t: "Zooms" }], p.scrollMode, (v) => { change({ what: "scrollMode", value: v as Prefs["scrollMode"] }); draw(); }, "Automatic: a trackpad's two-finger scroll pans and a wheel zooms. A pinch always zooms."),
      choice("Trackpad pan speed", PAN.map((x) => ({ v: String(x.v), t: x.t })), String(PAN.reduce((a, x) => (Math.abs(x.v - p.panScale) < Math.abs(a.v - p.panScale) ? x : a)).v), (v) => { change({ what: "panScale", value: Number(v) }); draw(); }, "How much of a two-finger scroll the view moves by. Follows the fingers: the view moves as far as they do."),
      // the habits of other CAD programs (`in_2691` question 26, `in_2689`, `sw-view-habits-do-nothing-or-something-else`)
      choice("Middle button drag", [{ v: "pan", t: "Pans" }, { v: "orbit", t: "Rotates" }], p.middleButton, (v) => { change({ what: "middleButton", value: v as Prefs["middleButton"] }); draw(); }, "Rotates: as in SolidWorks; Shift with the middle button then pans. Clicking the middle button twice zooms to fit either way."),
      choice("Zoom toward the pointer", [{ v: "on", t: "On" }, { v: "off", t: "Off" }], p.zoomToCursor ? "on" : "off", (v) => { change({ what: "zoomToCursor", value: v === "on" }); draw(); }, "On: the wheel zooms in and out at the point under the pointer. Off: toward the middle of the view."),
      choice("Wheel forward", [{ v: "in", t: "Zooms in" }, { v: "out", t: "Zooms out" }], p.wheelReversed ? "out" : "in", (v) => { change({ what: "wheelReversed", value: v === "out" }); draw(); }, "Zooms out: as in SolidWorks and Fusion 360."),
    ), "A left drag on an empty spot rotates the view. To select with a box, hold the left button still for a moment, then drag: left to right takes what is wholly inside it, right to left also what it touches."));
    const k = about(section("Keyboard"), "Click a key to change it, × to take it away, or add one. Ctrl also means Cmd. Every tool and command is listed; most have no key until you set one, or take a family above. A key that another action has moves to the one you set it on. A Game mode key can be another action's key as well: it flies only while game mode is on, and is the other action's while it is off (D is Fly right and Dimension).");
    // game mode by Space, held or switched (`dec_game_mode_hold_space` point 4, `in_2696`, `in_2698`)
    k.append(choice("Space (game mode)", [{ v: "hold", t: "Hold" }, { v: "toggle", t: "Toggle" }], p.spaceFly, (v) => { change({ what: "spaceFly", value: v as Prefs["spaceFly"] }); draw(); }, "Hold: the view flies while Space is held down; let it go and the pointer, the buttons and the letter keys are as usual again. Toggle: Space switches flying on, and Space again switches it off. While flying, the Game mode keys below move the view, and the mouse or the arrow keys look around."));
    for (const g of KEY_GROUPS) { const gh = el("div", `display:flex;align-items:center;gap:${SPACE.row};font-size:${TEXT_SIZE.heading};font-weight:${WEIGHT.heavy};color:${C.ink};background:${C.line};padding:${PAD.field};margin:${SPACE.wide} -${SPACE.wide} 0`); /* a title bar the width of the card, so each group reads as a section */ gh.className = "whyrow"; gh.dataset.group = "1"; gh.append(el("span", "", g)); k.append(gh); const said = KEY_GROUP_NOTES[g]; if (said) { const { mark, box } = why(said, `margin:0 0 ${SPACE.tight}`); gh.append(mark); box.dataset.extra = "1"; k.append(box); } /* (the Game mode keys, `in_2702`; the standard views and the browser's own Ctrl with a digit, `in_2705`) */ for (const a of KEY_ACTIONS.filter((x) => x.group === g)) k.append(keyRow(a, p.keys)); }
    const spacer = el("div", `height:${SPACE.loose}`);
    spacer.dataset.extra = "1";
    const back = textButton("Put every key back", { click: () => { if (currentFamily(p.keys, p.usualKeys, p.families, p.family) === null) ask({ kind: "saveFirst", then: "usualKeys", keysOnly: true }, nextFamilyName(p.families)); else usualKeys(); } });
    back.dataset.extra = "1";
    k.append(spacer, back); // (keys that match no family are not replaced without the question, `in_2707`)
    other.push(k);
    for (const s of other) s.dataset.other = "1";
    if (!touch()) body.append(...other); // (a mouse or a keyboard: the page is as it was)
    else {
      // one full width, finger sized row at the end opens the rest, so nothing is out of reach
      const count = 5 + KEY_ACTIONS.length;
      const more = el("button", cardCss(`display:flex;align-items:center;justify-content:space-between;width:100%;min-height:${TOUCH_MIN}px;margin:0 0 ${SPACE.wide};font:inherit;cursor:pointer;touch-action:manipulation`));
      more.append(el("span", "", "Keyboard and mouse settings"), el("span", `color:${C.faded}`, `${count} ${showOther ? "▾" : "▸"}`));
      more.setAttribute("aria-expanded", String(showOther));
      more.addEventListener("click", () => { showOther = !showOther; draw(); });
      more.dataset.more = "1";
      body.append(more, ...other); // (hidden by the filter until asked for, or searched)
    }
    body.append(none);
    const top = page.scrollTop;
    const q = question(p);
    page.replaceChildren(body, ...(q ? [q] : []));
    filter();
    if (search.value) setTimeout(filter); // (again once the new rows are translated)
    page.scrollTop = top;
    const box = q?.querySelector("input");
    if (box) { box.focus(); if (askFresh) box.select(); } // (the name is there to be typed over, or kept as it is)
    askFresh = false;
  };

  // ---- profiles (`dec_settings_profiles`, `in_3028`) and key binding families (`dec_key_binding_families`, `in_2707`) ----
  const ask = (a: Asking, name = ""): void => { asking = a; askName = name; askWhy = ""; askFresh = true; capturing = null; note = ""; draw(); };
  const unask = (): void => { asking = null; askWhy = ""; draw(); };
  const usualKeys = (): void => { const p = read(); change({ what: "keys", value: Object.fromEntries(Object.entries(p.usualKeys).map(([a, l]) => [a, [...l]])) }); capturing = null; note = ""; draw(); };
  /** A profile (or, from Keyboard, only its keys) is to be taken: what would change is shown first, each row to be left out; with nothing to change it is only marked as the one taken. */
  const take = (id: string, keysOnly: boolean): void => {
    const p = read(), t = targetOf(id, p.usualKeys, p.families);
    if (!t) return;
    if (rowsOf(t, valuesOf(p), keysOnly).length === 0) { change({ what: "profile", id, skip: [], keysOnly }); capturing = null; note = ""; draw(); return; }
    skipped = new Set();
    ask({ kind: "preview", id, keysOnly });
  };
  /** A profile is chosen: settings that match no profile (custom, not saved) are first offered to be saved, and nothing is replaced until that is answered. */
  const choose = (id: string, keysOnly: boolean): void => {
    const p = read();
    const custom = keysOnly ? currentFamily(p.keys, p.usualKeys, p.families, p.family) === null : currentProfile(valuesOf(p), p.usualKeys, p.families, p.family) === null;
    if (custom) ask({ kind: "saveFirst", then: id, keysOnly }, nextFamilyName(p.families)); else take(id, keysOnly);
  };
  const goOn = (a: Extract<Asking, { kind: "saveFirst" }>): void => { asking = null; askWhy = ""; if (a.then === "usualKeys") usualKeys(); else take(a.then, a.keysOnly); };
  /** The question's main button, and Enter. A name that cannot be used is said in the question, which stays open. */
  const answer = (): void => {
    const a = asking, p = read();
    if (!a) return;
    if (a.kind === "delete") { change({ what: "familyDelete", id: a.id }); unask(); return; }
    if (a.kind === "preview") { change({ what: "profile", id: a.id, skip: [...skipped], keysOnly: a.keysOnly }); asking = null; capturing = null; note = ""; draw(); return; }
    const why = familyNameProblem(askName, p.families, a.kind === "rename" ? a.id : null);
    if (why) { askWhy = why; draw(); return; }
    if (a.kind === "rename") { change({ what: "familyRename", id: a.id, name: askName }); unask(); return; }
    change({ what: "familySave", name: askName });
    if (a.kind === "saveFirst") goOn(a); else unask();
  };
  /** The chooser at the top of the page: Default, each CAD program, the person's own (with its trash and pencil on the button); the one the settings are now is lit. */
  const profileSection = (p: Prefs): HTMLElement => {
    const now = currentProfile(valuesOf(p), p.usualKeys, p.families, p.family);
    const pickers = el("div", `display:flex;gap:${SPACE.close};flex-wrap:wrap;padding:${PAD.row}`);
    for (const f of BUILT_IN_FAMILIES) pickers.append(toggle(f.label, f.id === now, () => choose(f.id, false)));
    for (const o of p.families) {
      const on = o.id === now, pill = el("span", squareCss({ state: on ? "chosen" : "pale", size: "body", strong: true, height: BAR_BTN, pad: SPACE_PX.tight }, "gap:0;max-width:100%;cursor:default")); // (a choice too, with its trash and pencil inside)
      const part = (css: string, title: string, go: () => void): HTMLButtonElement => { const b = el("button", `display:inline-flex;align-items:center;justify-content:center;height:100%;border:0;background:none;color:inherit;font:inherit;cursor:pointer;${css}`) as HTMLButtonElement; b.type = "button"; b.title = title; b.addEventListener("click", go); return b; };
      const bin = part("min-width:30px;padding:0", "Delete", () => ask({ kind: "delete", id: o.id }));
      bin.innerHTML = iconSvg("trash");
      const name = part(`padding:0 ${SPACE.close};min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap`, o.rest ? o.name : `${o.name} (keys only)`, () => choose(o.id, false));
      name.textContent = o.name; name.setAttribute("aria-pressed", String(on)); name.setAttribute("translate", "no");
      const pen = part("min-width:30px;padding:0", "Rename", () => ask({ kind: "rename", id: o.id }, o.name));
      pen.innerHTML = iconSvg("pencil");
      pill.append(bin, name, pen);
      pickers.append(pill);
    }
    const add = toggle("", false, () => ask({ kind: "save" }, nextFamilyName(p.families)));
    add.innerHTML = iconSvg("plus"); add.title = "New preset"; add.setAttribute("aria-label", "New preset"); add.removeAttribute("aria-pressed"); add.style.padding = "0"; add.style.minWidth = `${BAR_BTN}px`;
    pickers.append(add);
    return about(section("Saved presets", pickers), PROFILE_HINT);
  };
  /** The preview of what a profile would change (`in_3022`): each setting with what it is now and what it would be, a box to leave it as it is, and the number that will change. */
  const previewBody = (p: Prefs, a: Extract<Asking, { kind: "preview" }>, card: HTMLElement): void => {
    const t = targetOf(a.id, p.usualKeys, p.families);
    const rows: Row[] = t ? rowsOf(t, valuesOf(p), a.keysOnly) : [];
    const called = familyLabel(a.id, p.families) ?? "";
    const count = (): number => rows.filter((r) => !skipped.has(r.id)).length;
    card.append(el("div", `font-size:${TEXT_SIZE.heading};font-weight:${WEIGHT.strong};margin:0 0 ${SPACE.close}`, a.keysOnly ? `Take the keys of ${called}?` : `Take ${called}?`), el("div", `font-size:${TEXT_SIZE.note};color:${C.faded};margin:0 0 ${SPACE.loose}`, PREVIEW_WORDS));
    const list = el("div", `max-height:min(50vh,420px);overflow-y:auto;border-top:${lineOf(C.pale)}`);
    let group = "";
    const apply = textButton("", { tone: "primary", click: answer });
    const label = (): void => { apply.textContent = count() === 1 ? "Apply 1 change" : `Apply ${count()} changes`; };
    for (const r of rows) {
      if (r.group !== group) { group = r.group; list.append(el("div", `font-size:${TEXT_SIZE.note};font-weight:${WEIGHT.strong};color:${C.faded};margin:${SPACE.loose} 0 ${SPACE.hair}`, group)); }
      const row = document.createElement("label");
      row.style.cssText = ruledRowCss(`display:flex;align-items:flex-start;gap:${SPACE.row};cursor:pointer;min-height:${COARSE ? TOUCH_MIN : 32}px`);
      const box = document.createElement("input");
      box.type = "checkbox"; box.checked = !skipped.has(r.id); box.style.cssText = `margin:${SPACE.tight} 0 0;width:18px;height:18px;flex:none`;
      box.addEventListener("change", () => { if (box.checked) skipped.delete(r.id); else skipped.add(r.id); label(); });
      const words = el("div", "flex:1;min-width:0");
      words.append(el("div", "", r.from ? `${r.label}: ${r.from} → ${r.to}` : `${r.label}: ${r.to} change`));
      for (const d of r.detail) words.append(el("div", `font-size:${TEXT_SIZE.note};color:${C.faded};padding:${SPACE.hair} 0 0 ${SPACE.loose};overflow-wrap:anywhere`, d));
      row.append(box, words);
      list.append(row);
    }
    card.append(list);
    const bar = el("div", `display:flex;gap:${SPACE.row};justify-content:flex-end;flex-wrap:wrap;margin-top:${SPACE.loose}`);
    label();
    bar.append(textButton("Cancel", { click: unask }), apply);
    card.append(bar);
  };
  /** The question over the page, in the look of the app's windows: what is asked, a name to type where one is wanted, and its buttons (Cancel first, what goes on last). */
  const question = (p: Prefs): HTMLElement | null => {
    const a = asking;
    if (!a) return null;
    const called = (id: string): string => familyLabel(id, p.families) ?? "";
    const veil = el("div", `position:fixed;inset:0;z-index:${LAYER.pageQuestion};background:${C.shadeDeep};display:flex;align-items:center;justify-content:center;padding:${SPACE.loose}`);
    // A press outside the card is Cancel, taken on the CLICK that ends it and not on the press (after review): taking the veil away on the press left the click that ends a tap on a touch screen to
    // land on whatever control of the page then stood under the finger (the hazard `guardOpenClicks` is for). The press must have begun on the veil too, so a drag that selects the name and ends
    // outside the card cancels nothing; and the page lets no click through for a moment after, so a second tap does not change a setting either.
    let pressedOutside = false;
    veil.addEventListener("pointerdown", (e) => { pressedOutside = e.target === veil; });
    veil.addEventListener("click", (e) => { const outside = pressedOutside && e.target === veil; pressedOutside = false; if (outside) { armed(); unask(); } });
    const card = el("div", `${WINDOW};padding:${PAD.card};width:${a.kind === "preview" ? 560 : 420}px;max-width:100%;box-sizing:border-box`);
    card.setAttribute("role", "dialog");
    if (a.kind === "preview") { previewBody(p, a, card); veil.append(card); return veil; }
    const title = a.kind === "saveFirst" ? SAVE_FIRST_TITLE : a.kind === "save" ? "New preset" : a.kind === "rename" ? "Rename the preset" : `Delete the preset "${called(a.id)}"?`;
    const words = a.kind === "saveFirst" ? (a.then === "usualKeys"
      ? (a.keysOnly ? "Your keys match no saved preset. Putting every key back replaces them. Save them as a preset to keep them; Cancel changes nothing." : "Your settings match no saved preset. Putting every key back replaces them. Save them as a preset to keep them; Cancel changes nothing.")
      : a.keysOnly ? `Your keys match no saved preset. Taking ${called(a.then)} replaces them. Save them as a preset to keep them; Cancel changes nothing.` : `Your settings match no saved preset. Taking ${called(a.then)} replaces some of them. Save them as a preset to keep them; Cancel changes nothing.`)
      : a.kind === "save" ? "Every setting on this page is saved under this name."
      : a.kind === "rename" ? "" : "The preset is deleted. Your settings stay as they are.";
    card.append(el("div", `font-size:${TEXT_SIZE.heading};font-weight:${WEIGHT.strong};margin:0 0 ${SPACE.close}`, title));
    if (words) card.append(el("div", `font-size:${TEXT_SIZE.note};color:${C.faded};margin:0 0 ${SPACE.loose}`, words));
    if (a.kind !== "delete") {
      const label = el("label", `display:flex;align-items:center;gap:${SPACE.row};margin:0 0 ${SPACE.close}`);
      const box = document.createElement("input");
      box.type = "text"; box.value = askName; box.maxLength = settings.input.familyNameMax; plainField(box, "name"); // (a plain keyboard, `in_2811`)
      box.style.cssText = fieldCss({}, `flex:1;min-width:0;min-height:40px`);
      box.addEventListener("input", () => { askName = box.value; });
      label.append(el("span", "", "Name"), box);
      card.append(label);
    }
    if (askWhy) card.append(warnNote(askWhy));
    const bar = el("div", `display:flex;gap:${SPACE.row};justify-content:flex-end;flex-wrap:wrap;margin-top:${SPACE.loose}`);
    bar.append(textButton("Cancel", { click: unask }));
    if (a.kind === "saveFirst") bar.append(textButton("Don't save", { click: () => goOn(a) })); // (the AI's choice, not the owner's words: the way to take the other profile and let the changed settings go, without a profile to delete afterwards)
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
      if (!c.ok) { note = c.why; noteAt = capturing.action; draw(); return; }
      const keys = read().keys;
      const { keys: next, tookFrom } = rebind(keys, capturing.action, capturing.index, c.spec);
      change({ what: "keys", value: next });
      // a key taken from an action of the same side is said; a key that is now a Game mode action's and another action's takes from neither (`in_2702`), and the page says only when each has it
      const label = (id: string): string => KEY_ACTIONS.find((a) => a.id === id)?.label ?? id;
      const both = sharedWith(next, c.spec, capturing.action);
      noteAt = capturing.action;
      note = tookFrom ? `${specText(c.spec)} was ${label(tookFrom)}'s: it is now ${label(capturing.action)}'s.` : "";
      if (both) { const flies = KEY_ACTIONS.find((a) => a.id === both)?.group === "Game mode" ? both : capturing.action, other = flies === both ? capturing.action : both; note += `${note ? " " : ""}${specText(c.spec)} is ${label(flies)} while game mode is on and ${label(other)} while it is off.`; }
      capturing = null; draw();
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); if (search.value) { search.value = ""; filter(); } else close(); }
  };
  const close = (): void => { page.style.display = "none"; capturing = null; note = ""; asking = null; askWhy = ""; showOther = false; window.removeEventListener("keydown", onKey, true); window.removeEventListener("keyup", onKey, true); };
  for (const t of ["pointerdown", "pointerup", "wheel", "contextmenu"]) page.addEventListener(t, (e) => { e.stopPropagation(); if (t === "contextmenu") e.preventDefault(); });
  return {
    open(): void { search.value = ""; capturing = null; note = ""; asking = null; armed(); draw(); page.style.display = "block"; window.addEventListener("keydown", onKey, true); window.addEventListener("keyup", onKey, true); },
    close,
    get isOpen() { return page.style.display !== "none"; },
    element: page,
  };
}
