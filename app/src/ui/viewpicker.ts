// The window that adds views to a drawing (`in_2733`): a picture of each view that could be added, as the side of a box seen from the front; any of them can be chosen together, and they are made lined up with each other (`dec_drawings`). It knows nothing of how a view is made: it draws what `interaction/drawingtools.ts` offers and gives back the directions chosen, or null when it is cancelled.
import type { ViewDir } from "../interaction/drawings.ts";
import type { ViewTile } from "../interaction/drawingtools.ts";
import { guardOpenClicks } from "./look.ts";
import { panelShell, panelTitle, panelButtons } from "./panelkit.ts";
import { C, LAYER, RADIUS, SPACE, TEXT_SIZE, fontOf, lineOf } from "../shared/style.ts";

/** What a view of the model would look like, as the paths of a picture 56 by 48 (`previewPaths`): the tile shows it in place of the box once the model has answered. */
export interface Preview { visible: string; hidden: string }
export interface PickerInput { tiles: ViewTile[]; sets: readonly { id: string; label: string; dirs: ViewDir[] }[]; where: string; /** the lines of each direction, when they come (null: the model cannot say) */ previews?: Promise<Partial<Record<ViewDir, Preview>> | null> }

const SVG = "http://www.w3.org/2000/svg";
// a box seen a little from the front and above: its front face A B C D, the back one behind it and up to the right
const A = [6, 14], B = [26, 14], Cc = [26, 34], D = [6, 34], O: [number, number] = [9, -9];
const back = (p: number[]): number[] => [p[0]! + O[0], p[1]! + O[1]];
const pts = (...ps: number[][]): string => ps.map((p) => p.join(",")).join(" ");
/** The face of the box that a view looks at (the faces are named for the direction one looks from). */
const FACES: Record<Exclude<ViewDir, "iso">, number[][]> = {
  front: [A, B, Cc, D],
  top: [A, B, back(B), back(A)],
  right: [B, Cc, back(Cc), back(B)],
  back: [back(A), back(B), back(Cc), back(D)],
  left: [A, D, back(D), back(A)],
  bottom: [D, Cc, back(Cc), back(D)],
};
function cube(dir: ViewDir, shown?: Preview, lit = false): SVGSVGElement {
  const s = document.createElementNS(SVG, "svg");
  if (shown) { // the model itself, seen from there
    s.setAttribute("viewBox", "0 0 56 48"); s.setAttribute("width", "56"); s.setAttribute("height", "48");
    const path = (d: string, attrs: Record<string, string>): void => { if (!d) return; const e = document.createElementNS(SVG, "path"); e.setAttribute("d", d); e.setAttribute("fill", "none"); for (const k in attrs) e.setAttribute(k, attrs[k]!); s.appendChild(e); };
    path(shown.hidden, { stroke: "currentColor", "stroke-width": "0.7", "stroke-dasharray": "2 1.6", opacity: "0.5" });
    path(shown.visible, { stroke: lit ? C.tealInk : "currentColor", "stroke-width": "1.3", "stroke-linecap": "round", "stroke-linejoin": "round" });
    return s;
  }
  s.setAttribute("viewBox", "0 0 44 48");
  s.setAttribute("width", "44");
  s.setAttribute("height", "48");
  const add = (tag: string, attrs: Record<string, string>): void => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]!); s.appendChild(e); };
  const edge = { fill: "none", stroke: "currentColor", "stroke-width": "1.4", "stroke-linejoin": "round" };
  if (dir === "iso") { // the box seen from a corner: the three faces that show, all lit
    const c: number[] = [22, 24], t: number[] = [22, 6], tr = [38, 15], br = [38, 33], b = [22, 42], bl = [6, 33], tl = [6, 15];
    add("polygon", { points: pts(t, tr, c, tl), fill: C.tealChoiceFill, stroke: "currentColor", "stroke-width": "1.4", "stroke-linejoin": "round" });
    add("polygon", { points: pts(tl, c, b, bl), fill: C.tealChoiceFill, stroke: "currentColor", "stroke-width": "1.4", "stroke-linejoin": "round" });
    add("polygon", { points: pts(c, tr, br, b), fill: C.tealChoiceFill, stroke: "currentColor", "stroke-width": "1.4", "stroke-linejoin": "round" });
    return s;
  }
  // the edges that are behind, dashed, then the box, then the face looked at
  const hidden = [[back(A), back(B)], [back(B), back(Cc)], [back(Cc), back(D)], [back(D), back(A)], [back(A), A], [back(B), B], [back(Cc), Cc], [back(D), D]];
  add("polygon", { points: pts(...FACES[dir]), fill: C.tealChoiceFill, stroke: "none" });
  for (const [p, q] of hidden) add("line", { x1: String(p![0]), y1: String(p![1]), x2: String(q![0]), y2: String(q![1]), stroke: "currentColor", "stroke-width": "1", "stroke-dasharray": "2 2", opacity: "0.5" });
  add("polygon", { points: pts(A, B, Cc, D), ...edge });
  add("polyline", { points: pts(A, back(A), back(B), B), ...edge });
  add("polyline", { points: pts(B, back(B), back(Cc), Cc), ...edge });
  add("polygon", { points: pts(...FACES[dir]), fill: "none", stroke: C.tealInk, "stroke-width": "2", "stroke-linejoin": "round" });
  return s;
}

export function createViewPicker(host: HTMLElement) {
  const veil = document.createElement("div");
  veil.style.cssText = `position:fixed;inset:0;display:none;background:transparent;z-index:${LAYER.dialog};font:${fontOf("page")}`;
  veil.dataset.veil = "1";
  const card = panelShell(veil, "viewpicker", () => close(null), veil);
  card.style.zIndex = LAYER.dialogCard;
  const armed = guardOpenClicks(veil);
  host.appendChild(veil);
  let finish: ((v: ViewDir[] | null) => void) | null = null;
  const chosen = new Set<ViewDir>();
  let input: PickerInput | null = null;
  let seen: Partial<Record<ViewDir, Preview>> = {};

  const draw = (): void => {
    if (!input) return;
    const { tiles, sets, where } = input;
    card.replaceChildren(panelTitle("Add views"));
    const note = document.createElement("div");
    note.textContent = where;
    note.style.cssText = `font:${fontOf("note")};color:${C.textMuted};margin:2px 0 ${SPACE.row}`;
    card.appendChild(note);
    const presets = document.createElement("div");
    presets.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.close};margin-bottom:${SPACE.loose}`;
    for (const s of sets) {
      const fit = s.dirs.filter((d) => tiles.find((t) => t.dir === d)?.enabled); // (a set offers what can still be added of it)
      const ok = fit.length > 0;
      const on = ok && fit.length === chosen.size && fit.every((d) => chosen.has(d));
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = s.label;
      b.disabled = !ok;
      b.style.cssText = `font:${fontOf("note")};padding:${SPACE.bubble} ${SPACE.row};border-radius:${RADIUS.wordButton};border:${lineOf(on ? C.tealDark : C.line)};background:${on ? C.tealChoiceFill : C.paper};color:${ok ? C.ink : C.textOff};cursor:${ok ? "pointer" : "default"}`;
      b.addEventListener("click", () => { chosen.clear(); for (const d of fit) chosen.add(d); draw(); });
      presets.appendChild(b);
    }
    card.appendChild(presets);
    const grid = document.createElement("div");
    grid.style.cssText = `display:grid;grid-template-columns:repeat(3,1fr);gap:${SPACE.row}`;
    for (const t of tiles) {
      const on = chosen.has(t.dir);
      const b = document.createElement("button");
      b.type = "button";
      b.disabled = !t.enabled;
      b.title = t.why ?? "";
      b.setAttribute("aria-pressed", String(on));
      b.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:${SPACE.tight};padding:${SPACE.row} ${SPACE.tight};border-radius:${RADIUS.card};border:${lineOf(on ? C.tealDark : C.line)};background:${on ? C.tealChoiceFill : C.paper};color:${t.enabled ? C.ink : C.textOff};opacity:${t.enabled ? "1" : "0.45"};cursor:${t.enabled ? "pointer" : "default"};font:${fontOf("note", on ? "strong" : "plain")}`;
      b.append(cube(t.dir, seen[t.dir], on), document.createTextNode(t.label));
      b.addEventListener("click", () => { if (on) chosen.delete(t.dir); else chosen.add(t.dir); draw(); });
      grid.appendChild(b);
    }
    card.appendChild(grid);
    const n = chosen.size;
    const bar = panelButtons({ label: "Cancel", click: () => close(null) }, { label: n ? `Add ${n} view${n === 1 ? "" : "s"}` : "Add", click: () => { if (chosen.size) close([...chosen]); } });
    card.appendChild(bar);
  };
  const onKey = (e: KeyboardEvent): void => {
    if (!finish) return;
    e.stopPropagation();
    if (e.type !== "keydown") return;
    if (e.key === "Escape") { e.preventDefault(); close(null); }
    else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement) && chosen.size) { e.preventDefault(); close([...chosen]); }
  };
  const close = (v: ViewDir[] | null): void => { veil.style.display = "none"; window.removeEventListener("keydown", onKey, true); window.removeEventListener("keyup", onKey, true); const f = finish; finish = null; f?.(v); };
  veil.addEventListener("contextmenu", (e) => e.preventDefault());
  veil.addEventListener("pointerdown", (e) => { e.stopPropagation(); if (e.target === veil) close(null); });
  return {
    /** Ask which views to add: the directions chosen, or null. */
    open(i: PickerInput): Promise<ViewDir[] | null> {
      if (finish) close(null);
      input = i;
      seen = {};
      void i.previews?.then((p) => { if (input === i && finish && p) { seen = p; draw(); } }); // (the boxes are drawn at once and give way to the model's own lines as they come)
      chosen.clear();
      const first = i.sets.find((s) => s.dirs.some((d) => i.tiles.find((t) => t.dir === d)?.enabled)); // (what is most often wanted is already chosen: the first set that has something to add)
      if (first) for (const d of first.dirs) if (i.tiles.find((t) => t.dir === d)?.enabled) chosen.add(d);
      armed();
      draw();
      veil.style.display = "block";
      card.style.display = "block";
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("keyup", onKey, true);
      return new Promise((resolve) => { finish = resolve; });
    },
    get isOpen() { return veil.style.display !== "none"; },
  };
}
