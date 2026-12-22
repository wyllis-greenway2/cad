// THE SHEET OF A DRAWING (`dec_drawings`, `in_2711`): the picture of the sheet on the page, with nothing of its own round it: the set-up is the panel on the left and the tools are the ring of the right click, as everywhere
// in the app. It shows the picture the interaction layer makes and reports what the pointer does as plain events: a press on a view (or on the paper), a drag of a view, the right click, the pointer moving over the
// sheet (for what a tool snaps to) and a click for a tool. The wheel zooms and a drag on the paper pans.
import { C, LAYER, RADIUS, SHEET, SHEET_SHADOW, fontOf, lineOf } from "../shared/style.ts";
import { iconSvg } from "./icons.ts";
import { plainField } from "./plainfield.ts";

export interface DrawingStageHandlers {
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
  dragDim(id: string, at: [number, number], elbow: boolean): void;
  dropDim(id: string, at: [number, number], elbow: boolean): void;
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

export function createDrawingStage(host: HTMLElement, h: DrawingStageHandlers) {
  const root = document.createElement("div");
  root.style.cssText = `position:fixed;inset:0;display:none;background:${C.fillPage};z-index:${LAYER.drawings};touch-action:none;user-select:none;-webkit-user-select:none`;
  host.appendChild(root);
  const note = document.createElement("div"); // (said in the middle of the window when there is no sheet to show)
  note.style.cssText = `position:absolute;left:350px;right:0;top:0;bottom:0;display:none;align-items:center;justify-content:center;text-align:center;padding:24px;color:${C.textMuted};pointer-events:none`;
  root.appendChild(note);
  let svg: SVGSVGElement | null = null;
  let box = null as { x: number; y: number; w: number; h: number } | null; // (what is shown of the sheet: its own millimetres, y down)
  let sheetH = 0, sheetW = 0, fitS = 0; // (the sheet's size and the scale of the whole sheet in the window, in pixels to a millimetre: the least the view may zoom out to)
  let fitKey = "";
  let toolOn = false;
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
  let panelOn = false; // (the window of the drawings stands on the left: the sheet is fitted and kept in the room it leaves; closed, the whole window is the sheet's)
  const clamp = (): void => {
    if (!box || !sheetW || !fitS) return;
    const vw = Math.max(1, root.clientWidth), vh = Math.max(1, root.clientHeight);
    const left = vw > 760 && panelOn ? 350 : 0;
    const s = Math.min(Math.max(vw / box.w, fitS * MIN_ZOOM), fitS * MAX_ZOOM);
    const [w, h] = [vw / s, vh / s];
    const m = Math.max(sheetW, sheetH) * 0.15; // (the room to move past the sheet's edge, `in_2744`)
    const axis = (centre: number, size: number, extent: number, extra: number): number => {
      const x = centre - size / 2;
      return size >= extent + 2 * m ? Math.min(-m, Math.max(extent + m - size, x)) : Math.min(extent + m - size, Math.max(-m - extra, x));
    };
    box = { x: axis(box.x + box.w / 2, w, sheetW, left / s), y: axis(box.y + box.h / 2, h, sheetH, 0), w, h };
  };
  const apply = (): void => { clamp(); if (svg && box) svg.setAttribute("viewBox", `${box.x} ${box.y} ${box.w} ${box.h}`); placeNote(); };
  /** The whole sheet in the window, in the part the panel on the left leaves free. */
  const fit = (w: number, hh: number): void => {
    const [vw, vh] = [Math.max(1, root.clientWidth), Math.max(1, root.clientHeight)];
    const left = vw > 760 && panelOn ? 350 : 0; // (the panel stands there: the slot's width and its margin)
    const pad = Math.max(w, hh) * 0.03;
    const s = Math.min((vw - left) / (w + 2 * pad), vh / (hh + 2 * pad)); // (screen pixels to a millimetre of the sheet)
    [sheetW, fitS] = [w, s];
    box = { x: w / 2 - (left + (vw - left) / 2) / s, y: hh / 2 - vh / (2 * s), w: vw / s, h: vh / s };
    apply();
  };
  /** A pointer position as a place on the sheet (millimetres, y up). */
  const at = (e: PointerEvent): [number, number] | null => { const m = svg?.getScreenCTM(); if (!svg || !m) return null; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return [p.x, sheetH - p.y]; };

  /** The box a note's words are typed in, where they will stand: several lines; a click elsewhere or Ctrl+Enter keeps them, Esc does not. */
  let typing: { el: HTMLTextAreaElement; at: [number, number]; right: boolean; size: number; finish(keep: boolean): void } | null = null;
  const placeNote = (): void => {
    const m = svg?.getScreenCTM();
    if (!typing || !svg || !m) return;
    const { el, at: p, right, size } = typing, q = new DOMPoint(p[0], sheetH - p[1]).matrixTransform(m);
    const a = new DOMPoint(0, 0).matrixTransform(m), b = new DOMPoint(sheetW, sheetH).matrixTransform(m); // (the sheet on the screen: the box stays on it)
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
  let drag: { kind: "grid"; handle: string; from: [number, number]; /** pressed on a cell: a click types in it, a drag moves the block */ pending: string | null } | { kind: "dim"; id: string; elbow: boolean; moved: boolean; /** it was the one selected already: a click without a drag types into it (a note) */ again: boolean } | { kind: "scale"; id: string; ids: string[]; centre: [number, number]; screen: [number, number]; d0: number; factor: number } | { kind: "pan"; x: number; y: number; box: NonNullable<typeof box> } | { kind: "view"; id: string; family: string[]; from: [number, number]; moved: boolean; slide?: [number, number]; by: number } | null = null;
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
        if (d0 > 4) drag = { kind: "scale", id, ids: [id], centre: [c.x, c.y], screen, d0, factor: 1 };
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
      drag = { kind: "pan", x: e.clientX, y: e.clientY, box: { ...box } };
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
    if (!drag) { if (toolOn) h.hover(at(e), e.shiftKey); return; }
    if (drag.kind === "grid") { const q = at(e); if (!q) return; if (drag.pending !== null) { if (Math.hypot(q[0] - drag.from[0], q[1] - drag.from[1]) < 1.5) return; drag.pending = null; } h.gridDrag(drag.handle, q[0] - drag.from[0], q[1] - drag.from[1], false); return; }
    if (drag.kind === "dim") { const q = at(e); if (q) { drag.moved = true; h.dragDim(drag.id, q, drag.elbow); } return; }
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
    if (was?.kind === "grid" && was.pending !== null) { const el = root.querySelector(`[data-field="${CSS.escape(was.pending)}"]`); if (el) edit(el); return; }
    if (was?.kind === "grid") { const q = at(e); if (q) h.gridDrag(was.handle, q[0] - was.from[0], q[1] - was.from[1], true); else h.gridDrag(was.handle, 0, 0, true); return; }
    if (was?.kind === "scale") { if (Math.abs(was.factor - 1) > 1e-3) h.scaling(was.id, was.factor, true); else for (const id of was.ids) svg?.querySelectorAll(`[data-view="${CSS.escape(id)}"], [data-dview="${CSS.escape(id)}"]`).forEach((x) => x.removeAttribute("transform")); return; }
    if (was?.kind === "dim") { const q = at(e); if (q && was.moved) h.dropDim(was.id, q, was.elbow); else if (!was.moved && was.again) h.editMark(was.id); return; }
    if (!was || was.kind !== "view" || !was.moved) return;
    if (was.slide) { h.slide(was.id, was.by); return; }
    const p = at(e);
    if (p) h.move(was.id, p[0] - was.from[0], p[1] - was.from[1]);
  });
  root.addEventListener("pointercancel", () => { if (drag?.kind === "scale") for (const id of drag.ids) svg?.querySelectorAll(`[data-view="${CSS.escape(id)}"], [data-dview="${CSS.escape(id)}"]`).forEach((x) => x.removeAttribute("transform")); if (drag?.kind === "view") for (const id of drag.family) svg?.querySelectorAll(`[data-view="${id}"], [data-dview="${id}"]`).forEach((x) => x.removeAttribute("transform")); drag = null; });
  root.addEventListener("dblclick", (e) => {
    if (typing) return;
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
    const hit = (e.target as Element).closest("[data-view]");
    h.menu(e.clientX, e.clientY, hit?.getAttribute("data-view") ?? null);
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

  return {
    get isOpen(): boolean { return root.style.display !== "none"; },
    /**
     * Show the sheet. `picture`: the SVG's text; `size`: the sheet's width and height; `key`: what the sheet is (the picture is fitted to the window when it changes, and left where it was put when it does not);
     * `family`: for a view, the views that stand by it and are dragged with it; `cursor`: the pointer's look while a tool is armed (crosshair), else "".
     */
    show(picture: string | null, size: [number, number], key: string, family: (id: string) => { id: string; family: string[]; slide?: { axis: [number, number]; family: string[] } }, cursor: string, message: string | null = null): void {
      rootOf = family;
      toolOn = true; // (Measure is always on; the sheet's other tool is told apart by the cursor, `in_2741`)
      root.style.display = "block";
      root.style.cursor = cursor;
      note.textContent = message ?? "";
      note.style.display = message ? "flex" : "none";
      if (key !== fitKey) { editor?.finish(false); noteEnd(false); } // (a box being typed in stays while the sheet is drawn again for something else; another sheet puts it away)
      root.querySelectorAll(":scope > svg").forEach((n) => n.remove());
      svg = null;
      sheetH = size[1];
      sheetW = size[0];
      if (!picture) return;
      const holder = document.createElement("div");
      holder.innerHTML = picture;
      svg = holder.querySelector("svg");
      if (!svg) return;
      svg.removeAttribute("width"); svg.removeAttribute("height");
      svg.style.cssText = `position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(${SHEET_SHADOW})`;
      root.appendChild(svg);
      if (key !== fitKey || !box) { fitKey = key; fit(size[0], size[1]); } else apply();
    },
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
    /** Show the whole sheet in the window. */
    fit(size: [number, number]): void { fit(size[0], size[1]); },
    /** The window of the drawings is shown or put away: the room the sheet is fitted in changes (the sheet is fitted again when it is put away or brought back and the view has not been moved). */
    panel(on: boolean): void { panelOn = on; },
    hide(): void { scaleOn = false; bubble.style.display = "none"; noteEnd(false); editor?.finish(false); root.style.display = "none"; root.querySelectorAll(":scope > svg").forEach((n) => n.remove()); svg = null; drag = null; },
  };
}
