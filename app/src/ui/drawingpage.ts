// THE DRAWINGS PAGE (`dec_drawings`): the sheet of the drawing on the whole window, with a bar of what can be done to it. It shows the picture the interaction layer makes (`interaction/drawings.ts`) and reports what the person
// does as plain actions; it knows nothing of what a view or a scale means. A press on a view selects it, a drag moves a view that stands by itself (the views projected from it go with it), the wheel zooms and a drag
// on the paper moves the sheet.
import type { Drawing, DrawingView, ViewDir, ViewPieces } from "../interaction/drawings.ts";
import type { DrawingAction } from "../interaction/drawings.ts";
import { C, LAYER, RADIUS, TEXT_SIZE, fontOf, lineOf } from "../shared/style.ts";
import { textButton } from "./look.ts";

export interface DrawingPageIO {
  drawings(): readonly Drawing[];
  /** the lines of every view of a drawing, asked of the kernel (answers later) */
  lines(d: Drawing): Promise<{ pieces: Record<string, ViewPieces>; error: string | null }>;
  /** the sheet as an SVG's text; `selected`: the view framed */
  picture(d: Drawing, lines: Record<string, ViewPieces>, o: { selected: string | null; sheetNo: [number, number]; asking: boolean }): string;
  sheetSize(d: Drawing): [number, number];
  /** do one thing to a drawing: the message when it cannot be done, and the view to select after it */
  act(id: string, a: DrawingAction): { error: string | null; select: string | null };
  newDrawing(): Promise<string | null>;
  properties(id: string): Promise<void>;
  remove(id: string): void;
  save(d: Drawing, lines: Record<string, ViewPieces>, sheetNo: [number, number]): void;
  undo(): void;
  redo(): void;
  dirs(d: Drawing, from: string | null): ViewDir[];
  dirName(dir: ViewDir): string;
  scales(current: number): { value: number; label: string }[];
  say(message: string): void;
  /** a question is open over the page */
  dialogOpen(): boolean;
  /** the page is left */
  closed(): void;
}

export function createDrawingPage(host: HTMLElement, io: DrawingPageIO) {
  const root = document.createElement("div");
  root.style.cssText = `position:fixed;inset:0;display:none;flex-direction:column;background:${C.fillPage};z-index:${LAYER.drawings};font:${fontOf("page")};color:${C.ink}`;
  const bar = document.createElement("div");
  bar.style.cssText = `display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 12px;background:${C.paper};border-bottom:${lineOf(C.line)}`;
  const stage = document.createElement("div");
  stage.style.cssText = "flex:1;min-height:0;position:relative;overflow:hidden;touch-action:none";
  const empty = document.createElement("div");
  empty.style.cssText = `position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;gap:14px;color:${C.textMuted}`;
  stage.appendChild(empty);
  root.append(bar, stage);
  host.appendChild(root);

  let current: string | null = null;
  let selected: string | null = null;
  let lines: Record<string, ViewPieces> = {};
  let asking = false, error: string | null = null, token = 0;
  let svg: SVGSVGElement | null = null;
  let box = null as { x: number; y: number; w: number; h: number } | null; // (what the page shows of the sheet, in the sheet's own millimetres, y down)
  let fitFor = "";

  const drawing = (): Drawing | null => io.drawings().find((d) => d.id === current) ?? null;
  const sheetNo = (): [number, number] => { const all = io.drawings(); return [Math.max(1, all.findIndex((d) => d.id === current) + 1), Math.max(1, all.length)]; };

  const control = <T extends HTMLElement>(el: T): T => { el.style.cssText += `;font:inherit;padding:7px 10px;border-radius:${RADIUS.box};border:${lineOf(C.line)};background:${C.paper};color:${C.inkDeep};min-height:36px`; return el; };
  const gap = (): HTMLSpanElement => { const s = document.createElement("span"); s.style.cssText = `width:1px;align-self:stretch;background:${C.line};margin:0 4px`; return s; };
  const small = (t: string, click: () => void, off = false): HTMLButtonElement => { const b = textButton(t, { click }); b.style.padding = "7px 12px"; b.style.minHeight = "36px"; if (off) { b.disabled = true; b.style.opacity = "0.45"; b.style.cursor = "default"; } return b; };

  // ---- the bar ----
  function drawBar(): void {
    const d = drawing();
    const kids: HTMLElement[] = [small("‹ Model", () => close())];
    const all = io.drawings();
    if (all.length) {
      const pick = control(document.createElement("select"));
      for (const x of all) { const o = document.createElement("option"); o.value = x.id; o.textContent = x.name; o.selected = x.id === current; pick.appendChild(o); }
      pick.addEventListener("change", () => { current = pick.value; selected = null; refresh(true); });
      kids.push(pick);
    }
    kids.push(small("New…", () => void io.newDrawing().then((id) => { if (id) { current = id; selected = null; refresh(true); } })));
    if (d) {
      const view = d.views.find((v) => v.id === selected) ?? null;
      kids.push(small("Sheet…", () => void io.properties(d.id).then(() => refresh(true))), small("Delete", () => { io.remove(d.id); current = null; selected = null; refresh(true); }), gap());
      // add a view: projected from the selected one, or a view of its own
      const add = control(document.createElement("select"));
      const first = document.createElement("option"); first.value = ""; first.textContent = view ? `Add view from ${io.dirName(view.dir)}…` : "Add view…"; add.appendChild(first);
      for (const dir of io.dirs(d, view?.id ?? null)) { const o = document.createElement("option"); o.value = dir; o.textContent = io.dirName(dir); add.appendChild(o); }
      add.addEventListener("change", () => { const dir = add.value as ViewDir; if (dir) act({ kind: "addView", dir, from: view && dir !== "iso" ? view.id : null }); });
      kids.push(add);
      const scale = control(document.createElement("select"));
      scale.disabled = !view;
      scale.title = "The scale of the selected view (and the views projected from it)";
      if (view) for (const s of io.scales(view.scale)) { const o = document.createElement("option"); o.value = String(s.value); o.textContent = `Scale ${s.label}`; o.selected = s.value === view.scale; scale.appendChild(o); }
      else { const o = document.createElement("option"); o.textContent = "Scale"; scale.appendChild(o); }
      scale.addEventListener("change", () => view && act({ kind: "scale", view: view.id, scale: Number(scale.value) }));
      kids.push(scale, small("Delete view", () => view && act({ kind: "deleteView", view: view.id }), !view), small("Fit scale", () => act({ kind: "refit" }), !d.views.length));
      const hid = control(document.createElement("label"));
      hid.style.display = "flex"; hid.style.gap = "6px"; hid.style.alignItems = "center";
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = d.views.length > 0 && d.views.every((v) => v.hidden);
      cb.addEventListener("change", () => act({ kind: "hidden", on: cb.checked }));
      hid.append(cb, document.createTextNode("Hidden lines"));
      kids.push(hid, gap(), small("Zoom to sheet", () => { fit(); }), small("Save SVG", () => io.save(d, lines, sheetNo()), !d.views.length));
    }
    const status = document.createElement("span");
    status.style.cssText = `margin-left:auto;font-size:${TEXT_SIZE.small};color:${error ? C.dangerInk : C.textMuted}`;
    status.textContent = error ?? (asking ? "making the views…" : "");
    kids.push(status);
    bar.replaceChildren(...kids);
  }

  // ---- the sheet ----
  function fit(): void {
    const d = drawing();
    if (!d) return;
    const [w, h] = io.sheetSize(d);
    const pad = Math.max(w, h) * 0.03;
    box = { x: -pad, y: -pad, w: w + 2 * pad, h: h + 2 * pad };
    applyBox();
  }
  function applyBox(): void { if (svg && box) svg.setAttribute("viewBox", `${box.x} ${box.y} ${box.w} ${box.h}`); }
  function drawStage(): void {
    const d = drawing();
    empty.style.display = d ? "none" : "flex";
    stage.querySelectorAll("svg").forEach((e) => e.remove());
    svg = null;
    if (!d) {
      empty.replaceChildren(Object.assign(document.createElement("div"), { textContent: io.drawings().length ? "Choose a drawing." : "No drawings yet: a drawing is a sheet of views of the model." }), small("New drawing…", () => void io.newDrawing().then((id) => { if (id) { current = id; refresh(true); } })));
      return;
    }
    const holder = document.createElement("div");
    holder.innerHTML = io.picture(d, lines, { selected, sheetNo: sheetNo(), asking });
    svg = holder.querySelector("svg");
    if (!svg) return;
    svg.removeAttribute("width"); svg.removeAttribute("height");
    svg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 2px 8px rgba(0,0,0,.25))";
    stage.appendChild(svg);
    const key = `${d.id}|${d.size}|${d.portrait}`;
    if (key !== fitFor || !box) { fitFor = key; fit(); } else applyBox();
  }
  function redraw(): void { drawBar(); drawStage(); }

  // ---- doing things ----
  function act(a: DrawingAction): void {
    const d = drawing();
    if (!d) return;
    const r = io.act(d.id, a);
    if (r.error) { io.say(r.error); error = r.error; redraw(); return; }
    error = null;
    selected = r.select;
    refresh(false);
  }
  /** Draw what is known, then ask the kernel for the lines (once for each model and view) and draw again. */
  function refresh(refit: boolean): void {
    const all = io.drawings();
    if (!all.some((d) => d.id === current)) current = all[0]?.id ?? null;
    const d = drawing();
    if (selected && !d?.views.some((v) => v.id === selected)) selected = null;
    if (refit) fitFor = "";
    if (!d) { lines = {}; asking = false; error = null; redraw(); return; }
    const mine = ++token;
    asking = true;
    redraw();
    void io.lines(d).then((r) => { if (mine !== token || !open) return; lines = r.pieces; error = r.error; asking = false; redraw(); });
  }

  // ---- the pointer ----
  /** A pointer position as a point of the sheet (millimetres, y up). */
  function sheetPoint(e: PointerEvent): [number, number] | null {
    const d = drawing();
    if (!svg || !d) return null;
    const m = svg.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [p.x, io.sheetSize(d)[1] - p.y];
  }
  let drag: { kind: "pan"; x: number; y: number; box: NonNullable<typeof box> } | { kind: "view"; view: DrawingView; from: [number, number]; group: SVGGElement; moved: boolean } | null = null;
  stage.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    const d = drawing();
    if (!d || e.button > 1) return;
    const hit = (e.target as Element).closest("[data-view]");
    const view = hit ? d.views.find((v) => v.id === hit.getAttribute("data-view")) : undefined;
    stage.setPointerCapture(e.pointerId);
    if (view) {
      if (selected !== view.id) { selected = view.id; redraw(); }
      const p = sheetPoint(e);
      const group = svg?.querySelector<SVGGElement>(`[data-view="${view.id}"]`);
      // a view projected from another stands where the alignment puts it: a drag of it moves the view it stands by
      const root = rootOf(d, view);
      const g = svg?.querySelector<SVGGElement>(`[data-view="${root.id}"]`) ?? group;
      if (p && g) drag = { kind: "view", view: root, from: p, group: g, moved: false };
    } else if (box) {
      if (selected) { selected = null; redraw(); }
      drag = { kind: "pan", x: e.clientX, y: e.clientY, box: { ...box } };
    }
  });
  stage.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (drag.kind === "pan") {
      const r = stage.getBoundingClientRect();
      const k = Math.max(drag.box.w / r.width, drag.box.h / r.height);
      box = { ...drag.box, x: drag.box.x - (e.clientX - drag.x) * k, y: drag.box.y - (e.clientY - drag.y) * k };
      applyBox();
      return;
    }
    const p = sheetPoint(e);
    if (!p) return;
    const [dx, dy] = [p[0] - drag.from[0], p[1] - drag.from[1]];
    if (!drag.moved && Math.hypot(dx, dy) < 1) return;
    drag.moved = true;
    // the picture of the view and of what is projected from it moves with the pointer; the move is made when it is let go
    drag.group.setAttribute("transform", `translate(${dx} ${-dy})`);
    for (const k of familyIds(drag.view)) svg?.querySelector(`[data-view="${k}"]`)?.setAttribute("transform", `translate(${dx} ${-dy})`);
  });
  const end = (e: PointerEvent): void => {
    const was = drag;
    drag = null;
    if (!was || was.kind !== "view" || !was.moved) return;
    const p = sheetPoint(e);
    if (!p) return redraw();
    act({ kind: "move", view: was.view.id, at: [was.view.at[0] + p[0] - was.from[0], was.view.at[1] + p[1] - was.from[1]] });
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", () => { drag = null; redraw(); });
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!box || !svg) return;
    const m = svg.getScreenCTM();
    if (!m) return;
    const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const k = Math.exp(e.deltaY * 0.0015);
    box = { x: at.x - (at.x - box.x) * k, y: at.y - (at.y - box.y) * k, w: box.w * k, h: box.h * k };
    applyBox();
  }, { passive: false });
  for (const t of ["pointerdown", "pointerup", "contextmenu", "click", "wheel"]) bar.addEventListener(t, (e) => e.stopPropagation());
  root.addEventListener("contextmenu", (e) => e.preventDefault());

  const rootOf = (d: Drawing, v: DrawingView): DrawingView => { let r = v; for (let i = 0; r.from && i < 8; i++) r = d.views.find((x) => x.id === r.from) ?? r; return r; };
  const familyIds = (v: DrawingView): string[] => { const d = drawing(); if (!d) return []; const out = [v.id]; for (let i = 0; i < out.length; i++) for (const x of d.views) if (x.from === out[i] && !out.includes(x.id)) out.push(x.id); return out.filter((k) => k !== v.id); };

  // ---- the keys ----
  let open = false;
  const onKey = (e: KeyboardEvent): void => {
    if (!open) return;
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
    if (io.dialogOpen()) return; // (a question is open on top of the page: it has its own keys)
    if (e.type === "keydown") {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
      if ((e.ctrlKey || e.metaKey) && !typing && e.key.toLowerCase() === "z") { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) io.redo(); else io.undo(); refresh(false); return; }
      if ((e.ctrlKey || e.metaKey) && !typing && e.key.toLowerCase() === "y") { e.preventDefault(); e.stopPropagation(); io.redo(); refresh(false); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && !typing && selected) { e.preventDefault(); e.stopPropagation(); act({ kind: "deleteView", view: selected }); return; }
    }
    if (!typing) e.stopPropagation(); // (the model's shortcuts are not for this page)
  };
  const close = (): void => { if (!open) return; open = false; root.style.display = "none"; window.removeEventListener("keydown", onKey, true); window.removeEventListener("keyup", onKey, true); token++; io.closed(); };

  return {
    /** Show the page, on `id` when it is given (the drawing just made, or the first). */
    open(id?: string | null): void {
      if (open) { if (id) current = id; refresh(true); return; }
      open = true;
      if (id) current = id;
      selected = null;
      error = null;
      root.style.display = "flex";
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("keyup", onKey, true);
      refresh(true);
    },
    close,
    /** The model or the drawings changed under it (an undo, an open): draw again. */
    refresh(): void { if (open) refresh(false); },
    get isOpen(): boolean { return open; },
  };
}
