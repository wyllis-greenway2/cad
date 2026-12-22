// THE SHEET OF A DRAWING (`dec_drawings`, `in_2711`): the picture of the sheet on the page, with nothing of its own round it: the set-up is the panel on the left and the tools are the ring of the right click, as everywhere
// in the app. It shows the picture the interaction layer makes and reports what the pointer does as plain events: a press on a view (or on the paper), a drag of a view, the right click, the pointer moving over the
// sheet (for what a tool snaps to) and a click for a tool.
//
// EVERY SHEET IS IN ONE WORLD, one under the other, each with its number and a "+" slot in front of it, and a slot for a new one at the end. With no sheet selected the wheel scrolls them and a sheet is dragged past
// the others to reorder them (the mechanics of the page editor the owner gave). A click selects a sheet: then the wheel zooms, the view stays on that sheet and everything above works on it; a click off it lets it go.
import { C, LAYER, RADIUS, SHEET, SHEET_SHADOW, fontOf, lineOf } from "../shared/style.ts";
import { iconSvg } from "./icons.ts";
import { t } from "../shared/i18n.ts";
import { plainField } from "./plainfield.ts";

/** One sheet of the world: its size in millimetres and its picture (an SVG's text in its own millimetres). */
export interface StageSheet { id: string; name: string; w: number; h: number; picture: string }
export interface DrawingStageHandlers {
  /** a sheet was clicked (null: a click off the selected sheet) */
  openSheet(id: string | null): void;
  /** a "+" slot was pressed: a new sheet at this place in the order */
  insertSheet(at: number): void;
  /** a sheet was dragged to this place in the order */
  moveSheet(id: string, to: number): void;
  /** the name at the top of the screen was typed over */
  renameSheet(name: string): void;
  /** a wheel or trackpad scroll, classified the way the model's view does it (`interaction/input/scroll.ts`): a pan (screen pixels the content moves by) or a zoom (the factor the view shrinks by, below 1 closer) */
  scroll(e: Extract<import("../shared/input.ts").RawInput, { kind: "wheel" }>): { pan?: [number, number]; zoom?: number };
  /** a view was pressed (null: the paper) */
  select(view: string | null): void;
  /** a view that stands by itself was dragged by this much (sheet millimetres, y up), and let go */
  move(view: string, dx: number, dy: number): void;
  /** a projected view was dragged along its free axis by this much (millimetres, away from its parent), and let go */
  slide(view: string, by: number): void;
  /** the right click: where, and on which view */
  menu(x: number, y: number, view: string | null): void;
  /** a click while a tool is on: the place on the sheet (millimetres, y up); returns whether the tool took it (then it is not a selection or a drag) */
  tool(at: [number, number], shift: boolean, dim: string | null, /** the second press of a double click */ double: boolean): boolean | "note";
  /** the pointer moved over the sheet while a tool is on */
  hover(at: [number, number] | null, shift: boolean): void;
  /** a dimension was pressed (and let go without moving): it is the one selected; null: none */
  pickDim(id: string | null): void;
  /** a dimension is being dragged to this place on the sheet, and let go there */
  dragDim(id: string, at: [number, number], elbow: boolean, /** Alt held: no snapping */ free: boolean): void;
  dropDim(id: string, at: [number, number], elbow: boolean, free: boolean): void;
  /** shift click while a note is typed: one more arrow; false when it is not taken */
  noteAlso(at: [number, number]): boolean;
  /** a dimension or a note was double clicked */
  editMark(id: string): void;
  /** a tool of the title block was pressed (its trash, plus and the rest, `in_2744`): the words say which */
  act(what: string): void;
  /** the link icon of a field's name box was pressed: the field is linked on every sheet or not (`in_2746`) */
  toggleLink(cell: string): void;
  /** a handle of the title block was dragged by this much (sheet millimetres, y up) from where it was taken; `done`: it was let go */
  gridDrag(handle: string, dx: number, dy: number, done: boolean): void;
  /** a box of the title block was typed in */
  field(id: string, text: string): void;
  /** the name under a view was typed over (the empty name gives the direction back) */
  rename(view: string, name: string): void;
  /** any press: the ring that is open is put away */
  press(): void;
  /** the Scale tool: a view is dragged to this many times its size from when it was taken (`done`: let go); the words of the scale that gives are returned for the bubble */
  scaling(view: string, factor: number, done: boolean): string;
  /** the Scale tool's bubble was typed over and Enter pressed */
  scaleTyped(view: string, text: string): void;
}

const esc = (x: string): string => x.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

export function createDrawingStage(host: HTMLElement, h: DrawingStageHandlers) {
  const root = document.createElement("div");
  root.style.cssText = `position:fixed;inset:0;display:none;background:${C.fillPage};z-index:${LAYER.drawings};touch-action:none;user-select:none;-webkit-user-select:none`;
  host.appendChild(root);
  let svg: SVGSVGElement | null = null;
  let box = null as { x: number; y: number; w: number; h: number } | null; // (what is shown of the sheet: its own millimetres, y down)
  let sheetH = 0, sheetW = 0, fitS = 0; // (the sheet's size and the scale of the whole sheet in the window, in pixels to a millimetre: the least the view may zoom out to)
  let fitKey = "";
  let toolOn = false;
  const GAP = 40, END = 40, HEAD = 16, NAME = 17; // (between two sheets and the slot at the end, sheet mm; the room at the top of the window, screen px; the room a sheet's name takes above it, mm)
  let sheets: StageSheet[] = [], current: string | null = null, active = false; // (`active`: a sheet is selected)
  let spots: { id: string; x: number; y: number; w: number; h: number }[] = []; // (where each sheet lies in the world, mm, y down)
  let org: [number, number] = [0, 0]; // (the upper left corner of the current sheet in the world)
  let worldW = 297, worldH = 210;
  const nodes = new Map<string, { g: SVGGElement; picture: string }>();
  const named = document.createElement("input"); // (the selected sheet's name: a box of the world, directly above its sheet, moved and sized with it)
  named.type = "text"; named.title = "Sheet name"; named.dataset.sheetName = "1"; plainField(named, "name");
  named.style.cssText = `position:fixed;display:none;box-sizing:border-box;margin:0;text-align:center;padding:0 8px;border:${lineOf(C.line)};border-radius:${RADIUS.box};background:${C.paper};color:${C.ink};z-index:${LAYER.drawings}`;
  named.addEventListener("pointerdown", (k) => k.stopPropagation());
  named.addEventListener("keydown", (k) => { k.stopPropagation(); if (k.key === "Enter") named.blur(); else if (k.key === "Escape") { named.value = sheets.find((x) => x.id === current)?.name ?? ""; named.blur(); } });
  named.addEventListener("change", () => h.renameSheet(named.value));
  root.appendChild(named);
  const placeName = (): void => {
    const m = svg?.getScreenCTM(), q = spots.find((x) => x.id === current);
    if (!m || !q || !active || (drag?.kind === "sheet" && drag.on)) { named.style.display = "none"; return; }
    const at = new DOMPoint(q.x + q.w / 2, q.y - 3).matrixTransform(m);
    const high = Math.max(22, 12 * m.a), wide = Math.min(innerWidth - 8, Math.max(160, high * 8));
    Object.assign(named.style, { display: "block", left: `${at.x - wide / 2}px`, top: `${at.y - high}px`, width: `${wide}px`, height: `${high}px`, font: `600 ${Math.max(12, high * 0.55)}px ${SHEET.face}` });
  };
  const foot = (): number => document.getElementById("bottombar")?.offsetHeight ?? 0; // (the bar at the bottom lies over the window)
  const leftRoom = (): number => (root.clientWidth > 760 && panelOn ? 350 : 0); // (the panel stands there: the slot's width and its margin)
  /** Where each sheet lies, for an order; `hole`: a place left open for one being dragged. */
  const stack = (list: readonly StageSheet[], hole?: { at: number; h: number }): { spots: typeof spots; end: number; holeY: number } => {
    let y = 0, holeY = 0;
    const out: typeof spots = [];
    for (let i = 0; i <= list.length; i++) {
      if (hole && hole.at === i) { holeY = y + GAP; y = holeY + hole.h; }
      const x = list[i];
      if (!x) break;
      out.push({ id: x.id, x: -x.w / 2, y: y + GAP, w: x.w, h: x.h });
      y += GAP + x.h;
    }
    return { spots: out, end: y + 8, holeY };
  };
  let scaleOn = false; // (the Scale tool is in hand: a drag on a view scales it, and its number is in a bubble, `in_2768`)
  const bubble = document.createElement("input"); // (the scale of the selected view: shown while the tool is in hand, typed over and Enter sets it)
  bubble.type = "text"; plainField(bubble, "text"); // (the scale: the app's keypad on a finger, `in_2961`)
  bubble.style.cssText = `position:fixed;display:none;width:84px;height:28px;box-sizing:border-box;text-align:center;padding:0 8px;border:${lineOf(C.teal, "bold")};border-radius:${RADIUS.numberBox};background:${SHEET.paper};color:${SHEET.ink};font:${fontOf("body", "strong")};z-index:${LAYER.window}`;
  let bubbleView = "";
  bubble.addEventListener("pointerdown", (k) => k.stopPropagation());
  bubble.addEventListener("keydown", (k) => { k.stopPropagation(); if (k.key === "Enter") { bubble.blur(); h.scaleTyped(bubbleView, bubble.value); } else if (k.key === "Escape") bubble.blur(); });
  bubble.addEventListener("focus", () => bubble.select());
  root.appendChild(bubble);
  /** the bubble stands under the view it is for */
  const placeBubble = (): void => {
    const el = bubbleView ? svg?.querySelector(`[data-view="${CSS.escape(bubbleView)}"]`) : null;
    if (!el) { bubble.style.display = "none"; return; }
    const r = el.getBoundingClientRect();
    bubble.style.left = `${Math.round(r.left + r.width / 2 - 42)}px`;
    bubble.style.top = `${Math.round(Math.min(innerHeight - 40, r.bottom + 10))}px`;
    bubble.style.display = "block";
  };
  let rootOf: (id: string) => { id: string; family: string[]; slide?: { axis: [number, number]; family: string[] } } = (id) => ({ id, family: [] });
  let grabbed: string | null = null; // (a double click on a view: the next drag takes the whole set it belongs to, `in_2724`)

  const MIN_ZOOM = 0.6; // (the whole sheet may be seen at this much of its fitted size: a little room round it, `in_2716`)
  const MAX_ZOOM = 25; // (times the whole sheet: a line is read at this, there is nothing to see beyond)
  /**
   * The guard rails: the view cannot zoom out past the whole sheet, nor in past `MAX_ZOOM` times that, and cannot be moved off the sheet: zoomed out, the sheet stays whole in the window (it may be moved about under
   * the panel but not out of the window); zoomed in, the window stays on the sheet and its margin, and may go as far under the panel as the panel covers. There is no empty room to move to: the sheet is all there is.
   */
  let panelOn = false; // (the window of the drawings stands on the left: the sheets are fitted and kept in the room it leaves; closed, the whole window is theirs)
  /** The scale, in screen pixels to a millimetre, at which the widest sheet fills the window's room. */
  const acrossS = (): number => Math.min(3.2, (Math.max(1, root.clientWidth) - leftRoom()) / (worldW * 1.12));
  const clamp = (): void => {
    if (!box) return;
    const vw = Math.max(1, root.clientWidth), vh = Math.max(1, root.clientHeight), left = leftRoom();
    if (!active) { // (all the sheets: the view stays on the column of them)
      const s0 = acrossS(), s = Math.min(Math.max(vw / box.w, s0 * 0.35), s0 * 6);
      const [w, h] = [vw / s, vh / s];
      const half = worldW / 2 + worldW * 0.06, mid = box.x + box.w / 2, free = (vw - left) / s;
      const x = free >= 2 * half ? -left / s - free / 2 : Math.min(half - w, Math.max(-half - left / s, mid - w / 2));
      const top = -HEAD / s, bottom = worldH + (foot() + 90) / s - h; // (down far enough that the slot at the end is clear of the bar and the buttons over it)
      box = { x, y: bottom <= top ? top : Math.min(bottom, Math.max(top, box.y + box.h / 2 - h / 2)), w, h };
      return;
    }
    if (!sheetW || !fitS) return;
    // THE GUARD RAILS of a selected sheet: not out past the whole sheet, nor in past `MAX_ZOOM` times that, and not off it: zoomed out, it stays whole in the window; zoomed in, the window stays on it and its margin.
    const s = Math.min(Math.max(vw / box.w, fitS * MIN_ZOOM), fitS * MAX_ZOOM);
    const [w, h] = [vw / s, vh / s];
    const m = Math.max(sheetW, sheetH) * 0.15; // (the room to move past the sheet's edge, `in_2744`)
    const axis = (centre: number, size: number, extent: number, extra: number): number => {
      const x = centre - size / 2;
      return size >= extent + 2 * m ? Math.min(-m, Math.max(extent + m - size, x)) : Math.min(extent + m - size, Math.max(-m - extra, x));
    };
    box = { x: org[0] + axis(box.x + box.w / 2 - org[0], w, sheetW, left / s), y: org[1] + axis(box.y + box.h / 2 - org[1], h, sheetH, HEAD / s), w, h };
  };
  const apply = (): void => { clamp(); if (svg && box) svg.setAttribute("viewBox", `${box.x} ${box.y} ${box.w} ${box.h}`); placeNote(); placeName(); };
  /** The selected sheet whole in the window; with none selected, the sheets across it, scrolled to the current one. */
  const fit = (): void => {
    const [vw, vh] = [Math.max(1, root.clientWidth), Math.max(1, root.clientHeight)];
    const left = leftRoom();
    if (!active) {
      const s = acrossS(), at0 = spots.find((x) => x.id === current);
      box = { x: -(left + (vw - left) / 2) / s, y: at0 && spots[0] !== at0 ? at0.y - GAP - HEAD / s : -HEAD / s, w: vw / s, h: vh / s };
      apply();
      return;
    }
    const pad = Math.max(sheetW, sheetH) * 0.03, room = Math.max(100, vh - HEAD - foot());
    const s = Math.min((vw - left) / (sheetW + 2 * pad), room / (sheetH + NAME + 2 * pad)); // (screen pixels to a millimetre of the sheet)
    fitS = s;
    box = { x: org[0] + sheetW / 2 - (left + (vw - left) / 2) / s, y: org[1] + (sheetH - NAME) / 2 - (HEAD + room / 2) / s, w: vw / s, h: vh / s };
    apply();
  };
  /** A pointer position as a place on the sheet (millimetres, y up). */
  const at = (e: PointerEvent): [number, number] | null => { const m = svg?.getScreenCTM(); if (!svg || !m) return null; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return [p.x - org[0], sheetH - (p.y - org[1])]; };

  /** The box a note's words are typed in, where they will stand: several lines; a click elsewhere or Ctrl+Enter keeps them, Esc does not. */
  let typing: { el: HTMLTextAreaElement; at: [number, number]; right: boolean; size: number; finish(keep: boolean): void } | null = null;
  const placeNote = (): void => {
    const m = svg?.getScreenCTM();
    if (!typing || !svg || !m) return;
    const { el, at: p, right, size } = typing, q = new DOMPoint(org[0] + p[0], org[1] + sheetH - p[1]).matrixTransform(m);
    const a = new DOMPoint(org[0], org[1]).matrixTransform(m), b = new DOMPoint(org[0] + sheetW, org[1] + sheetH).matrixTransform(m); // (the sheet on the screen: the box stays on it)
    const px = Math.max(12, size * m.a), rows = el.value.split("\n");
    const w = Math.max(120, Math.max(...rows.map((t) => t.length)) * px * 0.6 + 20), h = rows.length * px * 1.25 + 8;
    const within = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(Math.max(lo, hi), v));
    const left = within(right ? q.x - 5 : q.x - w + 5, Math.max(4, a.x), Math.min(innerWidth - 4, b.x) - w);
    const top = within(q.y - px - 3, Math.max(4, a.y), Math.min(innerHeight - 4, b.y) - h);
    Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px`, fontSize: `${px}px`, textAlign: right ? "left" : "right" });
  };
  const noteEnd = (keep: boolean): void => typing?.finish(keep);
  const noteEdit = (o: { at: [number, number]; right: boolean; size: number; initial: string; selectAll?: boolean; onText(t: string): void; done(text: string | null): void }): void => {
    noteEnd(true);
    const el = document.createElement("textarea");
    el.value = o.initial; el.placeholder = "Note"; el.wrap = "off"; el.spellcheck = false; plainField(el, "name", { keypad: false }); // (the phone's own keyboard: it has a return key)
    el.style.cssText = `position:fixed;box-sizing:border-box;margin:0;padding:2px 4px;resize:none;overflow:hidden;line-height:1.25;border:${lineOf(C.teal, "bold")};border-radius:${RADIUS.numberBox};background:${SHEET.paper};color:${SHEET.ink};font-family:${SHEET.face};z-index:${LAYER.drawings};outline:none`;
    let finished = false;
    const finish = (keep: boolean): void => { if (finished) return; finished = true; typing = null; const v = el.value; el.remove(); o.done(keep ? v : null); };
    el.addEventListener("input", () => { o.onText(el.value); placeNote(); });
    el.addEventListener("keydown", (k) => { k.stopPropagation(); if (k.key === "Escape") { k.preventDefault(); finish(false); } else if (k.key === "Enter" && (k.ctrlKey || k.metaKey)) { k.preventDefault(); finish(true); } });
    el.addEventListener("blur", () => finish(true));
    el.addEventListener("pointerdown", (k) => k.stopPropagation());
    typing = { el, at: o.at, right: o.right, size: o.size, finish };
    root.appendChild(el);
    placeNote();
    el.focus();
    if (o.selectAll) el.select(); else el.setSelectionRange(el.value.length, el.value.length);
  };
  root.addEventListener("mousedown", (e) => { if (typing && e.target !== typing.el) e.preventDefault(); }); // (a click on the sheet leaves the keys with the box; what it does is settled on the press)
  let editor: { finish(keep: boolean): void } | null = null;
  /** A text box where it is wanted, over the sheet: Enter or leaving it keeps what is typed (`done` gets it), Esc leaves it as it was (`done` gets null). */
  const openEditor = (r: { left: number; top: number; width: number; height: number }, initial: string, hint: string, done: (text: string | null) => void, caretAtEnd = false, extras: HTMLElement[] = [], show?: string): void => {
    editor?.finish(false);
    const input = document.createElement("input");
    input.type = "text"; input.value = initial; input.placeholder = hint; plainField(input, "name"); // (the title block's words: the app's keypad too, `in_2961`)
    input.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;box-sizing:border-box;padding:0 ${Math.max(3, r.height * 0.1)}px;border:${lineOf(C.teal, "bold")};border-radius:${RADIUS.numberBox};background:${SHEET.paper};color:${SHEET.ink};font:${Math.max(11, r.height * 0.42)}px ${SHEET.face};z-index:${LAYER.drawings};outline:none`;
    let finished = false;
    const finish = (keep: boolean): void => { if (finished) return; finished = true; editor = null; const v = input.value; input.remove(); extras.forEach((x) => x.remove()); done(keep && v !== initial ? v : null); };
    input.addEventListener("keydown", (k) => { k.stopPropagation(); if (k.key === "Enter") finish(true); else if (k.key === "Escape") finish(false); });
    input.addEventListener("blur", () => finish(true));
    input.addEventListener("pointerdown", (k) => k.stopPropagation());
    root.appendChild(input);
    extras.forEach((x) => root.appendChild(x));
    editor = { finish };
    if (show !== undefined) { input.value = show; caretAtEnd = true; } // (what is shown may differ from what the box is compared with when it is let go: a key already typed in it)
    input.focus(); if (caretAtEnd) input.setSelectionRange(input.value.length, input.value.length); else input.select();
  };
  /** A box of the title block is typed in where it stands (`in_2717`). */
  const edit = (el: Element): void => {
    const id = el.getAttribute("data-field")!;
    const r = el.getBoundingClientRect(), name = id.startsWith("name:"); // (a name is a thin strip: its box is made big enough to type in)
    const box = name ? { left: r.left, top: r.top - 2, width: Math.max(r.width, 140), height: Math.max(r.height, 26) } : r;
    const linked = el.getAttribute("data-linked");
    const extras: HTMLElement[] = [];
    if (name && linked !== null) { // (a field's name has the icon that links it on every sheet, `in_2746`)
      const b = document.createElement("button");
      let on = linked === "1";
      const look = (): void => { b.innerHTML = iconSvg(on ? "link" : "unlink"); b.title = on ? "Linked on every sheet with this field name: press to break the link" : "This sheet's own: press to link every field with this name on every sheet"; b.style.background = on ? C.tealWash : C.paper; b.style.color = on ? C.tealInk : C.ink; };
      b.type = "button";
      b.style.cssText = `position:fixed;left:${box.left + box.width + 6}px;top:${box.top}px;width:${box.height}px;height:${box.height}px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border:${lineOf(C.line)};border-radius:${RADIUS.circle};padding:0;cursor:pointer;z-index:${LAYER.drawings}`;
      look();
      b.addEventListener("mousedown", (k) => k.preventDefault()); // (the box keeps the keys)
      b.addEventListener("pointerdown", (k) => k.stopPropagation());
      b.addEventListener("click", () => { on = !on; look(); h.toggleLink(id.slice(5)); });
      extras.push(b);
    }
    openEditor(box, el.getAttribute("data-raw") ?? "", el.getAttribute("data-hint") ?? "", (text) => { if (text !== null) h.field(id, text); }, false, extras);
  };
  let drag: { kind: "grid"; handle: string; from: [number, number]; /** pressed on a cell: a click types in it, a drag moves the block */ pending: string | null } | { kind: "dim"; id: string; elbow: boolean; moved: boolean; /** it was the one selected already: a click without a drag types into it (a note) */ again: boolean } | { kind: "scale"; id: string; ids: string[]; centre: [number, number]; screen: [number, number]; d0: number; factor: number } | { kind: "pan"; x: number; y: number; box: NonNullable<typeof box>; /** let go without moving: this is done */ tap?: () => void } | { kind: "sheet"; id: string; x: number; y: number; at: { x: number; y: number }; touch: boolean; on: boolean; from: number; to: number; grab: [number, number]; box: NonNullable<typeof box>; hold?: ReturnType<typeof setTimeout>; scroll?: ReturnType<typeof setInterval> } | { kind: "view"; id: string; family: string[]; from: [number, number]; moved: boolean; slide?: [number, number]; by: number } | null = null;
  let pickedDim: string | null = null; // (the mark that was selected by the last press: pressed again without a drag, a note is typed into, `in_2743`)
  let downEl: Element | null = null; // (what the last press was on: a press on the sheet captures the pointer, which makes the double click that follows land on the sheet's root, so its target says nothing, `in_2741`)
  let last = { at: -1e9, x: 0, y: 0 }, tookDouble = false; // (two presses on one spot are a double click, told here: the tool hears the press, not the click)
  root.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    downEl = e.target instanceof Element ? e.target : null;
    h.press();
    if (e.button === 2) return;
    if (e.button > 1) return;
    const p = at(e);
    const dimId = (e.target as Element).closest("[data-dim]")?.getAttribute("data-dim") ?? null;
    if (typing && e.button === 0) { // (shift adds an arrow to the note; any other press only ends the typing)
      if (e.shiftKey && p && h.noteAlso(p)) return;
      pickedDim = null;
      noteEnd(true);
      h.pickDim(null); // (finished is deselected: the next key is not typed into it)
      return;
    }
    if (dimId !== pickedDim) pickedDim = null;
    const under = (e.target as Element).closest("[data-sheet]")?.getAttribute("data-sheet") ?? null;
    const slot = (e.target as Element).closest("[data-insert]")?.getAttribute("data-insert") ?? null;
    if (slot !== null || !active || under !== current) { // (a slot, the sheets with none selected, or off the selected one: nothing of a sheet's own is touched)
      if (!box) return;
      root.setPointerCapture(e.pointerId);
      const pan = { kind: "pan" as const, x: e.clientX, y: e.clientY, box: { ...box } };
      if (e.button !== 0) drag = pan;
      else if (slot !== null) drag = { ...pan, tap: () => h.insertSheet(Number(slot)) };
      else if (!active && under) sheetPress(e, under);
      else drag = { ...pan, ...(under || active ? { tap: () => h.openSheet(under) } : {}) };
      return;
    }
    if (e.button === 0) {
      const double = e.timeStamp - last.at < 400 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 6;
      last = { at: double ? -1e9 : e.timeStamp, x: e.clientX, y: e.clientY };
      tookDouble = false;
      if (toolOn && p) { const took = h.tool(p, e.shiftKey, dimId, double); tookDouble = took === "note"; if (took) return; }
    }
    if (e.button === 0 && dimId) { root.setPointerCapture(e.pointerId); h.pickDim(dimId); drag = { kind: "dim", id: dimId, elbow: !!(e.target as Element).closest("[data-elbow]"), moved: false, again: pickedDim === dimId }; pickedDim = dimId; return; }
    const act = e.button === 0 ? (e.target as Element).closest("[data-act]")?.getAttribute("data-act") : null;
    if (act) { e.preventDefault(); h.act(act); return; }
    const split = e.button === 0 ? (e.target as Element).closest("[data-split], [data-move]") : null;
    if (split && p) { editor?.finish(true); root.setPointerCapture(e.pointerId); drag = { kind: "grid", handle: split.getAttribute("data-split") ?? "move", from: p, pending: null }; return; }
    const field = e.button === 0 ? (e.target as Element).closest("[data-field], [data-blockdrag]") : null;
    if (field && p) { e.preventDefault(); editor?.finish(true); root.setPointerCapture(e.pointerId); drag = { kind: "grid", handle: "move", from: p, pending: field.getAttribute("data-field") }; return; } // (a press on a cell of the title block: let go where it was, it is typed in; moved, the whole block goes with it)
    const hit = (e.target as Element).closest("[data-view]");
    root.setPointerCapture(e.pointerId);
    if (hit && e.button === 0 && scaleOn) { // (the Scale tool: the view is taken, and the pointer's distance from its middle is its size)
      const id = hit.getAttribute("data-view")!, m = svg?.getScreenCTM();
      h.select(id);
      const els = Array.from(svg?.querySelectorAll(`[data-view="${CSS.escape(id)}"]`) ?? []);
      if (m && els.length) {
        const r = els[0]!.getBoundingClientRect(), screen: [number, number] = [r.left + r.width / 2, r.top + r.height / 2];
        const c = new DOMPoint(screen[0], screen[1]).matrixTransform(m.inverse());
        const d0 = Math.hypot(e.clientX - screen[0], e.clientY - screen[1]);
        if (d0 > 4) drag = { kind: "scale", id, ids: [id], centre: [c.x - org[0], c.y - org[1]], screen, d0, factor: 1 };
      }
      return;
    }
    if (hit && e.button === 0) {
      const id = hit.getAttribute("data-view")!;
      const r = rootOf(id);
      const whole = grabbed === r.id; // (a set taken by a double click moves as one; otherwise a projected view slides along its free axis only)
      if (!whole) grabbed = null;
      h.select(whole ? r.id : id);
      if (p) drag = !whole && r.slide ? { kind: "view", id, family: r.slide.family, from: p, moved: false, slide: r.slide.axis, by: 0 } : { kind: "view", id: r.id, family: [r.id, ...r.family], from: p, moved: false, by: 0 };
    } else if (box) {
      if (e.button === 0) { grabbed = null; pickedDim = null; h.select(null); h.pickDim(null); }
      if (e.button === 0 && sheets.length > 1 && current && root.clientWidth / box.w <= fitS * 1.05) sheetPress(e, current); // (its blank paper, the whole of it in view: it is taken to reorder; zoomed in, the drag pans)
      else drag = { kind: "pan", x: e.clientX, y: e.clientY, box: { ...box } };
    }
  });
  let glide: [number, number] | null = null;
  root.addEventListener("pointermove", (e) => {
    // Alt (Option) held, no button down: the sheet follows the finger or the mouse in every direction, as the model's view does (`in_2648`)
    const was = glide; glide = [e.clientX, e.clientY];
    if (!drag && e.altKey && e.buttons === 0 && was && box && svg) {
      const m = svg.getScreenCTM();
      if (m) box = { ...box, x: box.x - (e.clientX - was[0]) / m.a, y: box.y - (e.clientY - was[1]) / m.d };
      apply();
      return;
    }
    if (!drag) { if (toolOn && active) h.hover(at(e), e.shiftKey); return; }
    if (drag.kind === "sheet") { sheetMove(e, drag); return; }
    if (drag.kind === "grid") { const q = at(e); if (!q) return; if (drag.pending !== null) { if (Math.hypot(q[0] - drag.from[0], q[1] - drag.from[1]) < 1.5) return; drag.pending = null; } h.gridDrag(drag.handle, q[0] - drag.from[0], q[1] - drag.from[1], false); return; }
    if (drag.kind === "dim") { const q = at(e); if (q) { drag.moved = true; h.dragDim(drag.id, q, drag.elbow, e.altKey); } return; }
    if (drag.kind === "scale") {
      drag.factor = Math.min(20, Math.max(0.05, Math.hypot(e.clientX - drag.screen[0], e.clientY - drag.screen[1]) / drag.d0));
      const [cx, cy] = drag.centre, f = drag.factor;
      for (const id of drag.ids) svg?.querySelectorAll(`[data-view="${CSS.escape(id)}"], [data-dview="${CSS.escape(id)}"]`).forEach((x) => x.setAttribute("transform", `translate(${cx} ${cy}) scale(${f}) translate(${-cx} ${-cy})`));
      bubble.value = h.scaling(drag.id, f, false);
      return;
    }
    if (drag.kind === "pan") {
      const r = root.getBoundingClientRect(), k = Math.max(drag.box.w / r.width, drag.box.h / r.height);
      box = { ...drag.box, x: drag.box.x - (e.clientX - drag.x) * k, y: drag.box.y - (e.clientY - drag.y) * k };
      apply();
      return;
    }
    const p = at(e);
    if (!p) return;
    let [dx, dy] = [p[0] - drag.from[0], p[1] - drag.from[1]];
    if (!drag.moved && Math.hypot(dx, dy) < 1) return;
    if (drag.slide) { const s = dx * drag.slide[0] + dy * drag.slide[1]; drag.by = s; [dx, dy] = [drag.slide[0] * s, drag.slide[1] * s]; } // (only along the axis the alignment leaves free)
    drag.moved = true;
    svg?.querySelectorAll("[data-extra]").forEach((x) => x.remove()); // (the corner dots stay behind otherwise)
    for (const id of drag.family) svg?.querySelectorAll(`[data-view="${id}"], [data-dview="${id}"]`).forEach((x) => x.setAttribute("transform", `translate(${dx} ${-dy})`)); // (the view and its dimensions and notes move on the picture together; made when it is let go, `in_2723`)
  });
  root.addEventListener("pointerup", (e) => {
    const was = drag;
    drag = null;
    if (was?.kind === "sheet") { sheetDrop(was, false); return; }
    if (was?.kind === "pan" && was.tap && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 6) { was.tap(); return; }
    if (was?.kind === "grid" && was.pending !== null) { const el = root.querySelector(`[data-field="${CSS.escape(was.pending)}"]`); if (el) edit(el); return; }
    if (was?.kind === "grid") { const q = at(e); if (q) h.gridDrag(was.handle, q[0] - was.from[0], q[1] - was.from[1], true); else h.gridDrag(was.handle, 0, 0, true); return; }
    if (was?.kind === "scale") { if (Math.abs(was.factor - 1) > 1e-3) h.scaling(was.id, was.factor, true); else for (const id of was.ids) svg?.querySelectorAll(`[data-view="${CSS.escape(id)}"], [data-dview="${CSS.escape(id)}"]`).forEach((x) => x.removeAttribute("transform")); return; }
    if (was?.kind === "dim") { const q = at(e); if (q && was.moved) h.dropDim(was.id, q, was.elbow, e.altKey); else if (!was.moved && was.again) h.editMark(was.id); return; }
    if (!was || was.kind !== "view" || !was.moved) return;
    if (was.slide) { h.slide(was.id, was.by); return; }
    const p = at(e);
    if (p) h.move(was.id, p[0] - was.from[0], p[1] - was.from[1]);
  });
  root.addEventListener("pointercancel", () => { if (drag?.kind === "sheet") { const was = drag; drag = null; sheetDrop(was, true); return; } if (drag?.kind === "scale") for (const id of drag.ids) svg?.querySelectorAll(`[data-view="${CSS.escape(id)}"], [data-dview="${CSS.escape(id)}"]`).forEach((x) => x.removeAttribute("transform")); if (drag?.kind === "view") for (const id of drag.family) svg?.querySelectorAll(`[data-view="${id}"], [data-dview="${id}"]`).forEach((x) => x.removeAttribute("transform")); drag = null; });
  root.addEventListener("dblclick", (e) => {
    if (typing || !active) return;
    if (downEl && downEl.closest("[data-sheet]")?.getAttribute("data-sheet") !== current) return;
    if (tookDouble) { tookDouble = false; e.stopPropagation(); return; } // (it began a note: the set of views is not taken as well)
    const under = downEl ?? (e.target as Element);
    const cap = under.closest("[data-caption]"); // (the words under a view are typed over where they stand: only the name, the scale stays, `in_2735`)
    if (cap) { e.stopPropagation(); const id = cap.getAttribute("data-caption")!, live = root.querySelector(`[data-caption="${CSS.escape(id)}"]`) ?? cap, r = live.getBoundingClientRect(); /* (the picture is made again at each press, so the node pressed may be gone) */ openEditor({ left: r.left - 8, top: r.top - 4, width: Math.max(150, r.width + 16), height: Math.max(24, r.height + 8) }, cap.getAttribute("data-name") ?? "", "Name", (text) => { if (text !== null) h.rename(id, text); }); return; }
    const id = under.closest("[data-dim]")?.getAttribute("data-dim");
    if (id) { e.stopPropagation(); h.editMark(id); return; }
    const view = under.closest("[data-view]")?.getAttribute("data-view");
    if (view) { e.stopPropagation(); grabbed = rootOf(view).id; h.select(grabbed); } // (the set is taken: it is the one selected, and the next drag moves all of it)
  });
  root.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (drag?.kind === "sheet") return; // (a finger held on a sheet is taking it to reorder, not asking for the ring)
    const hit = (e.target as Element).closest("[data-view]");
    const under = (e.target as Element).closest("[data-sheet]")?.getAttribute("data-sheet") ?? null;
    if (under && (!active || under !== current)) { h.openSheet(under); h.menu(e.clientX, e.clientY, null); return; } // (a right click on a sheet selects it, then its ring)
    h.menu(e.clientX, e.clientY, active ? hit?.getAttribute("data-view") ?? null : null);
  });
  // two fingers on the sheet: they pan and zoom it (the pinch of the model's view, `in_2773`); a drag begun by the first finger is let go
  const touches = new Map<number, [number, number]>();
  let pinch: { d: number; c: [number, number] } | null = null;
  const pinchOf = (): { d: number; c: [number, number] } => { const [a, b] = [...touches.values()]; return { d: Math.max(1, Math.hypot(a![0] - b![0], a![1] - b![1])), c: [(a![0] + b![0]) / 2, (a![1] + b![1]) / 2] }; };
  root.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size < 2) return;
    e.stopPropagation();
    if (drag?.kind === "view" || drag?.kind === "scale") for (const id of drag.kind === "view" ? drag.family : drag.ids) svg?.querySelectorAll(`[data-view="${CSS.escape(id)}"], [data-dview="${CSS.escape(id)}"]`).forEach((x) => x.removeAttribute("transform"));
    if (drag?.kind === "sheet") sheetDrop(drag, true);
    drag = null;
    if (touches.size === 2) pinch = pinchOf();
  }, true);
  root.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch" || !touches.has(e.pointerId)) return;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size !== 2 || !pinch) return;
    e.stopPropagation();
    const now = pinchOf(), m = svg?.getScreenCTM();
    if (!box || !svg || !m) return;
    const k = pinch.d / now.d; // (the fingers coming apart brings the sheet closer: the view shrinks)
    box = { ...box, x: box.x - (now.c[0] - pinch.c[0]) / m.a, y: box.y - (now.c[1] - pinch.c[1]) / m.d };
    const q = new DOMPoint(now.c[0], now.c[1]).matrixTransform(m.inverse());
    box = { x: q.x - (q.x - box.x) * k, y: q.y - (q.y - box.y) * k, w: box.w * k, h: box.h * k };
    pinch = now;
    apply();
  }, true);
  const lift = (e: PointerEvent): void => { if (e.pointerType !== "touch") return; const was = pinch; touches.delete(e.pointerId); if (touches.size < 2) pinch = null; if (was) e.stopPropagation(); };
  root.addEventListener("pointerup", lift, true);
  root.addEventListener("pointercancel", lift, true);
  root.addEventListener("wheel", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const m = svg?.getScreenCTM();
    if (!box || !svg || !m) return;
    if (!active && !e.ctrlKey && !e.metaKey) { // (no sheet selected: the wheel scrolls them; a pinch, which comes with Ctrl, still zooms)
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? root.clientHeight : 1;
      box = { ...box, x: box.x + (e.deltaX * k) / m.a, y: box.y + ((e.shiftKey && !e.deltaY ? 0 : e.deltaY) * k) / m.d };
      apply();
      return;
    }
    const r = h.scroll({ kind: "wheel", x: e.clientX, y: e.clientY, dx: e.deltaX, dy: e.deltaY, unit: e.deltaMode === 1 ? 1 : e.deltaMode === 2 ? 2 : 0, wheelDeltaY: (e as unknown as { wheelDeltaY?: number }).wheelDeltaY ?? null, mods: { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey }, t: performance.now() });
    if (r.pan) { // (a trackpad's two fingers: the sheet follows them)
      box = { ...box, x: box.x - r.pan[0] / m.a, y: box.y - r.pan[1] / m.d };
    } else {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      const k = r.zoom ?? 1;
      box = { x: p.x - (p.x - box.x) * k, y: p.y - (p.y - box.y) * k, w: box.w * k, h: box.h * k };
    }
    apply();
  }, { passive: false });

  const NS = "http://www.w3.org/2000/svg";
  const put = (g: SVGElement, x: number, y: number): void => { g.style.transform = `translate(${x}px, ${y}px)`; };
  /** The labels, slots and the selected sheet's frame, and every sheet at its place. */
  const arrange = (): void => {
    if (!svg) return;
    const laid = stack(sheets);
    spots = laid.spots;
    worldW = Math.max(297, ...sheets.map((x) => x.w));
    worldH = laid.end + END;
    const n = sheets.length, ink = `style="stroke:${C.textMuted};fill:none"`;
    const out: string[] = [];
    spots.forEach((q, i) => {
      put(nodes.get(q.id)!.g, q.x, q.y);
      const y = q.y - GAP + 13;
      out.push(`<g data-insert="${i}" style="cursor:pointer"><title>${esc(t("Add a sheet here"))}</title><rect x="${q.x}" y="${q.y - GAP + 3}" width="${q.w}" height="${GAP - NAME - 3}" style="fill:transparent"/><path d="M${q.x} ${y}H${-9}M9 ${y}H${q.x + q.w}" ${ink} stroke-width="1" opacity=".35"/><circle cx="0" cy="${y}" r="7" ${ink} stroke-width="1"/><path d="M-3.5 ${y}h7M0 ${y - 3.5}v7" ${ink} stroke-width="1.2"/></g>`);
      out.push(`<text x="${q.x}" y="${q.y - 5}" font-size="9" style="fill:${C.textMuted}" pointer-events="none">${i + 1} / ${n}</text>`);
      if (!active || q.id !== current) out.push(`<text x="${q.x + q.w / 2}" y="${q.y - 5}" font-size="9" font-weight="600" text-anchor="middle" style="fill:${C.ink}" data-sheet="${q.id}">${esc(sheets[i]!.name)}</text>`);
      if (active && q.id === current) out.push(`<rect x="${q.x - 2}" y="${q.y - 2}" width="${q.w + 4}" height="${q.h + 4}" style="stroke:${C.teal};fill:none" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/>`);
    });
    const w = spots[n - 1]?.w ?? worldW;
    out.push(`<g data-insert="${n}" style="cursor:pointer"><rect x="${-w / 2}" y="${laid.end}" width="${w}" height="${END}" rx="5" style="stroke:${C.textMuted};fill:transparent" stroke-width="1" stroke-dasharray="5 4"/><text x="0" y="${laid.end + END / 2 + 4}" font-size="12" text-anchor="middle" style="fill:${C.ink}">${esc(`+ ${t("Add sheet")}`)}</text></g>`);
    let over = svg.querySelector(":scope > g[data-over]");
    if (!over) { over = document.createElementNS(NS, "g"); over.setAttribute("data-over", "1"); }
    over.innerHTML = out.join("");
    svg.appendChild(over);
  };
  /** A sheet pressed with none selected: let go it is selected; moved (a finger: held) it is dragged past the others. */
  const sheetPress = (e: PointerEvent, id: string): void => {
    const from = sheets.findIndex((x) => x.id === id);
    const s0: Extract<NonNullable<typeof drag>, { kind: "sheet" }> = { kind: "sheet", id, x: e.clientX, y: e.clientY, at: { x: e.clientX, y: e.clientY }, touch: e.pointerType === "touch", on: false, from, to: from, grab: [0, 0], box: { ...box! } };
    if (s0.touch) s0.hold = setTimeout(() => sheetStart(s0), 350);
    drag = s0;
  };
  const world = (x: number, y: number): [number, number] => { const m = svg!.getScreenCTM()!; const p = new DOMPoint(x, y).matrixTransform(m.inverse()); return [p.x, p.y]; };
  const view = (): void => { if (svg && box) svg.setAttribute("viewBox", `${box.x} ${box.y} ${box.w} ${box.h}`); placeName(); };
  const sheetStart = (d: Extract<NonNullable<typeof drag>, { kind: "sheet" }>): void => {
    const spot = spots.find((x) => x.id === d.id), node = nodes.get(d.id);
    if (drag !== d || d.on || !spot || !node || !svg || !box) return;
    d.on = true;
    const p = world(d.at.x, d.at.y);
    d.grab = [p[0] - spot.x, p[1] - spot.y];
    d.box = { ...box };
    const now = root.clientWidth / box.w, k = now / Math.min(now / 2.5, acrossS() * 0.4); // (drawn much smaller, round the pointer, so more sheets are in reach)
    box = { x: p[0] - (p[0] - box.x) * k, y: p[1] - (p[1] - box.y) * k, w: box.w * k, h: box.h * k };
    view();
    svg.querySelector(":scope > g[data-over]")?.setAttribute("opacity", "0");
    for (const x of nodes.values()) x.g.style.transition = "transform .2s ease-out";
    node.g.style.transition = "none";
    node.g.style.opacity = "0.7";
    svg.appendChild(node.g);
    d.scroll = setInterval(() => { // (near the top or the bottom edge: scroll)
      const hh = root.clientHeight, v = d.at.y < 90 ? -(90 - d.at.y) / 3.5 : d.at.y > hh - 90 ? (d.at.y - (hh - 90)) / 3.5 : 0;
      const m = svg?.getScreenCTM();
      if (!v || !box || !m) return;
      box = { ...box, y: Math.min(worldH, Math.max(-box.h / 2, box.y + Math.max(-28, Math.min(28, v)) / m.d)) };
      view();
      sheetFollow(d);
    }, 16);
    sheetFollow(d);
  };
  const sheetFollow = (d: Extract<NonNullable<typeof drag>, { kind: "sheet" }>): void => {
    const node = nodes.get(d.id), me = sheets[d.from];
    if (!d.on || !node || !me || !svg) return;
    const p = world(d.at.x, d.at.y), others = sheets.filter((x) => x.id !== d.id);
    d.to = stack(others).spots.filter((q) => q.y + q.h / 2 < p[1]).length;
    const laid = stack(others, { at: d.to, h: me.h });
    for (const q of laid.spots) put(nodes.get(q.id)!.g, q.x, q.y);
    let hole = svg.querySelector<SVGGElement>(":scope > g[data-hole]");
    if (!hole) { // (where it would land, with the number it would have: over the sheet in the hand, so it is read through it)
      hole = document.createElementNS(NS, "g"); hole.setAttribute("data-hole", "1"); hole.setAttribute("pointer-events", "none");
      hole.innerHTML = `<rect stroke-width="2.5" stroke-dasharray="7 5" vector-effect="non-scaling-stroke" style="fill:${C.teal};fill-opacity:.12;stroke:${C.teal}"/><text text-anchor="middle" dominant-baseline="central" font-weight="700" style="fill:${C.teal};stroke:${C.paper};stroke-width:3px;paint-order:stroke;font-family:${SHEET.face}"></text>`;
      svg.appendChild(hole);
    }
    const [frame, number] = hole.children as unknown as [SVGRectElement, SVGTextElement];
    for (const [k, v] of Object.entries({ x: -me.w / 2, y: laid.holeY, width: me.w, height: me.h })) frame.setAttribute(k, String(v));
    for (const [k, v] of Object.entries({ x: 0, y: laid.holeY + me.h / 2, "font-size": Math.min(me.w, me.h) * 0.5 })) number.setAttribute(k, String(v));
    number.textContent = String(d.to + 1);
    put(node.g, p[0] - d.grab[0], p[1] - d.grab[1]);
  };
  const sheetMove = (e: PointerEvent, d: Extract<NonNullable<typeof drag>, { kind: "sheet" }>): void => {
    d.at = { x: e.clientX, y: e.clientY };
    if (d.on) { sheetFollow(d); return; }
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    if (d.touch ? moved <= 10 : moved <= 4) return;
    if (d.touch) { clearTimeout(d.hold); drag = { kind: "pan", x: d.x, y: d.y, box: d.box }; } else sheetStart(d); // (a finger that moves before the hold is scrolling)
  };
  const sheetDrop = (d: Extract<NonNullable<typeof drag>, { kind: "sheet" }>, cancel: boolean): void => {
    clearTimeout(d.hold); clearInterval(d.scroll);
    if (!d.on) { if (!cancel && !(active && d.id === current)) h.openSheet(d.id); return; }
    for (const x of nodes.values()) { x.g.style.transition = ""; x.g.style.opacity = ""; }
    svg?.querySelector(":scope > g[data-hole]")?.remove();
    svg?.querySelector(":scope > g[data-over]")?.removeAttribute("opacity");
    const moved = !cancel && d.to !== d.from, me = sheets[d.from];
    box = { ...d.box };
    if (moved && me && !active) { // (all the sheets: scrolled so that it lies where it was let go)
      const others = sheets.filter((x) => x.id !== d.id), spot = stack([...others.slice(0, d.to), me, ...others.slice(d.to)]).spots[d.to]!;
      box = { ...d.box, y: spot.y + d.grab[1] - d.at.y / (root.clientWidth / d.box.w) };
    }
    arrange();
    if (moved) { if (active) fitKey = ""; h.moveSheet(d.id, d.to); } else apply();
  };
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && drag?.kind === "sheet" && drag.on) { e.preventDefault(); e.stopImmediatePropagation(); const was = drag; drag = null; sheetDrop(was, true); } }, true);

  return {
    get isOpen(): boolean { return root.style.display !== "none"; },
    /**
     * Show the sheets, in their order. `current`: the one the app works on; `selected`: it is selected (else all are scrolled through); `family`: for a view of it, the views that stand by it and are dragged with it;
     * `cursor`: the pointer's look while a tool is armed (crosshair), else "". The view is fitted when what is selected changes, and left where it was put when it does not.
     */
    show(list: StageSheet[], currentId: string | null, selected: boolean, family: (id: string) => { id: string; family: string[]; slide?: { axis: [number, number]; family: string[] } }, cursor: string): void {
      if (drag?.kind === "sheet" && drag.on) return; // (a sheet in the hand is not drawn over; the drop draws again)
      rootOf = family;
      sheets = list;
      current = currentId;
      const at0 = sheets.findIndex((x) => x.id === current), me = sheets[at0];
      active = selected && !!me;
      toolOn = true; // (Measure is always on; the sheet's other tool is told apart by the cursor, `in_2741`)
      root.style.display = "block";
      root.style.cursor = cursor;
      const key = active && me ? `${me.id}|${me.w}x${me.h}` : "all";
      if (key !== fitKey) { editor?.finish(false); noteEnd(false); } // (a box being typed in stays while the sheet is drawn again for something else; another sheet puts it away)
      if (!svg) {
        svg = document.createElementNS(NS, "svg");
        svg.style.cssText = `position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(${SHEET_SHADOW})`;
        root.insertBefore(svg, named);
      }
      for (const [id, x] of nodes) if (!sheets.some((q) => q.id === id)) { x.g.remove(); nodes.delete(id); }
      for (const q of sheets) {
        let node = nodes.get(q.id);
        if (!node) { const g = document.createElementNS(NS, "g"); g.setAttribute("data-sheet", q.id); g.setAttribute("font-family", SHEET.face); svg.appendChild(g); nodes.set(q.id, (node = { g, picture: "" })); }
        if (node.picture !== q.picture || q.id === current) { node.picture = q.picture; node.g.innerHTML = q.picture.slice(q.picture.indexOf(">") + 1, q.picture.lastIndexOf("</svg>")); } // (the current one is always made again: a drag may have moved marks on it)
      }
      arrange();
      const spot = spots[at0];
      sheetW = me?.w ?? worldW; sheetH = me?.h ?? 210;
      org = spot ? [spot.x, spot.y] : [0, 0];
      if (active && me && document.activeElement !== named) named.value = me.name;
      if (key !== fitKey || !box) { fitKey = key; fit(); } else apply();
    },
    /** The name at the top is ready to be typed over (a sheet just made). */
    focusName(): void { named.focus(); named.select(); },
    /** The box of a note's words, and it ended (kept or given up). */
    noteEdit,
    noteEnd,
    /** Sheet millimetres to a pixel of the screen, as the sheet is now shown. */
    mmPerPx(): number { const m = svg?.getScreenCTM(); return m && m.a > 0 ? 1 / m.a : 0.3; },
    /** The Scale tool's bubble (null: the tool is not in hand, or no view is picked): the number of the view's scale, typed over to set it. Not while it is being typed in. */
    scaleBubble(v: { view: string; text: string } | null): void {
      bubbleView = v?.view ?? "";
      if (document.activeElement !== bubble) bubble.value = v?.text ?? "";
      placeBubble();
    },
    /** The Scale tool is in hand (a drag on a view scales it) or not. */
    scaleTool(on: boolean): void { scaleOn = on; if (!on) { bubbleView = ""; bubble.style.display = "none"; } },
    /** Show the whole selected sheet in the window, or the sheets across it. */
    fit(): void { fit(); },
    /** The window of the drawings is shown or put away: the room the sheet is fitted in changes (the sheet is fitted again when it is put away or brought back and the view has not been moved). */
    panel(on: boolean): void { panelOn = on; },
    hide(): void { scaleOn = false; bubble.style.display = "none"; noteEnd(false); editor?.finish(false); root.style.display = "none"; svg?.remove(); svg = null; nodes.clear(); fitKey = ""; drag = null; },
  };
}
