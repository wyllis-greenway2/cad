// DRAWINGS (`dec_drawings`, `in_2708`): a sheet of views of the model, made live from it. A drawing is plain data kept in the scene (so that undo, replay, Save and Open carry it with no new mechanism):
// the sheet (its size and the title block), and the *recipe* of each view (which bodies, from where, at what scale, where on the sheet), never its lines. The lines are made again by the kernel when
// the model changes (`compiler/kernel/occt/drawingview.mjs`) and come back as `ViewPieces`. Everything here is pure and in sheet millimetres (a view's scale turns the model's millimetres into them).
import type { Vec3 } from "../math/vec.ts";
import { defaultGrid, gridBox } from "./titlegrid.ts";
import { inContext, t, type Say } from "../shared/i18n.ts";
import type { BlockGrid } from "./titlegrid.ts";
import { cross, dot } from "../math/vec.ts";
import { styleNow, type NumberStyle } from "../shared/units.ts";

/** The standard sheets: the A series of ISO 216 and the ANSI/ASME Y14.1 sizes, landscape (width, height), millimetres. */
const SHEETS = {
  A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841],
  "ANSI A": [279.4, 215.9], "ANSI B": [431.8, 279.4], "ANSI C": [558.8, 431.8], "ANSI D": [863.6, 558.8], "ANSI E": [1117.6, 863.6],
} as const satisfies Record<string, readonly [number, number]>;
export type SheetSize = keyof typeof SHEETS;
export const SHEET_SIZES = Object.keys(SHEETS) as SheetSize[];
export const isSheetSize = (s: unknown): s is SheetSize => typeof s === "string" && s in SHEETS;

/** The seven directions a view looks from. The first six are the faces of the box a part is unfolded from; `iso` is the corner seen from the front, right and top. */
export type ViewDir = "front" | "back" | "top" | "bottom" | "left" | "right" | "iso";
export const VIEW_DIRS: readonly ViewDir[] = ["front", "back", "top", "bottom", "left", "right", "iso"];
export const isViewDir = (s: unknown): s is ViewDir => typeof s === "string" && (VIEW_DIRS as readonly string[]).includes(s);
export const dirLabel = (d: ViewDir): string => ({ front: "Front", back: "Back", top: "Top", bottom: "Bottom", left: "Left", right: "Right", iso: "Isometric" })[d];

/** Third angle puts what is seen from the top above the front view (ANSI); first angle puts it below (ISO). */
export type ProjectionAngle = "first" | "third";

/** The boxes of the title block (ISO 7200 names these: title, owner, author, date, material, revision, sheet and scale). */
export interface TitleBlock { title: string; company: string; drawnBy: string; date: string; material: string; revision: string }
export const EMPTY_BLOCK: TitleBlock = { title: "", company: "", drawnBy: "", date: "", material: "", revision: "" };

/** A view: the bodies it shows (their ids; none listed means every body), the direction, the scale and where it stands. A view with `from` is a projected view of that one and stands where the alignment puts it. */
export interface DrawingView {
  id: string;
  bodies: string[];
  dir: ViewDir;
  /** sheet millimetres to a model millimetre: 0.5 is 1:2, 2 is 2:1 */
  scale: number;
  /** the middle of the view's box on the sheet, from the sheet's lower left corner: used by a view with no `from` */
  at: [number, number];
  /** hidden lines drawn dashed */
  hidden: boolean;
  /** this view shows the bodies drawn apart: how far each is shifted (by body id, model millimetres), as the exploded view had them when it was last taken; absent: assembled */
  apart?: Record<string, Vec3>;
  /** the view this one is projected from (its alignment is kept; it has the parent's scale) */
  from?: string;
  /** a projected view: how far its box stands from its parent's, millimetres (the usual gap when absent); it slides along the one axis the alignment leaves free (`in_2724`) */
  gap?: number;
  /** the words the view is called on the sheet, in place of its direction ("Section A"); absent: the direction (`in_2735`) */
  name?: string;
}
/**
 * What a dimension measures, in the view's own frame (model millimetres, scale 1): a corner, a straight line (its two ends) or a curve (its centre and radius; `full` for a whole circle, a diameter, else an arc, a
 * radius). The kernel gives no lasting names to the lines of a view, so a dimension remembers where the thing was and finds the nearest one like it when the views are made again (`drawingdim.ts`).
 */
export type DimRef = { k: "point"; p: [number, number] } | { k: "line"; a: [number, number]; b: [number, number] } | { k: "curve"; c: [number, number]; r: number; full: boolean };
/** A dimension on a sheet (`in_2717`): one thing measured (a line's length, a curve's radius or diameter) or two (the distance between two corners, a corner and a line, two parallel lines; the angle between two lines that are not), and `at`, the place it was set down at (the view's frame), which gives how far it stands off and where its number is. */
/** `tol`: what the part may differ from the measure by, in millimetres (`dec_dimension_tolerance`): above and below, written beside the dimension; absent: none */
export interface Dimension { id: string; view: string; a: DimRef; b?: DimRef; at: [number, number]; tol?: { plus: number; minus: number }; /** the other things that stood near `a` and near `b` when it was made: one of them found in its place later is said (`drawingdim.ts`) */ others?: { a?: DimRef[]; b?: DimRef[] }; /** where the elbow of its leader was dragged to, from the words, in sheet millimetres; absent: the usual place */ bend?: [number, number] }
/** A note on a sheet (`in_2721`): words with an arrow to a place of a view (`tip`, in the view's frame), the words standing at `at` (the same frame); dragged like a dimension. */
export interface Note { id: string; view: string; tip: [number, number]; at: [number, number]; text: string; /** further places it points at (the view's frame) */ more?: [number, number][]; /** as a dimension's */ bend?: [number, number] }
export interface Drawing {
  id: string;
  name: string;
  size: SheetSize;
  portrait: boolean;
  angle: ProjectionAngle;
  block: TitleBlock;
  /** the title block as rows of cells the person built (`dec_title_block_grid`); absent: the starting set, with the first six boxes read from `block` */
  grid?: BlockGrid;
  views: DrawingView[];
  /** the dimensions on the sheet; absent when there are none */
  dims?: Dimension[];
  /** the notes on the sheet; absent when there are none */
  notes?: Note[];
  /** how big the ink is, as multiples of the usual (`in_2723`): the words, arrows and stand-offs of dimensions and notes (`text`) and the weight of every line (`line`) */
  ink?: { text: number; line: number };
  /** how lengths are written on this sheet (`dec_length_formats`): its own number system and format, whatever Settings has; absent: the Settings' */
  style?: NumberStyle;
  /** the scale chosen for the sheet, or carried from the sheet before; absent: the views are fitted to the paper */
  scale?: number;
  /** the views are still where the app put them, so adding or taking away a view lays them out again; absent once a view is moved or scaled by hand */
  auto?: true;
}

// ---- the sheet ----
/** The sheet's width and height (millimetres), as it lies (portrait turns it on its end). */
export const sheetMm = (d: Pick<Drawing, "size" | "portrait">): [number, number] => { const [w, h] = SHEETS[d.size]; return d.portrait ? [h, w] : [w, h]; };
/** The space between the sheet's edge and its border, and the border's line (ISO 5457: 20 mm on the binding side, 10 mm round the rest; here 10 on all sides for the small sheets and 20 on the left of every sheet). */
export const MARGIN = { left: 20, other: 10 } as const;
export interface Box { x: number; y: number; w: number; h: number }
/** The border: the frame inside the sheet's edge (lower left corner, width, height). */
export const borderBox = (d: Pick<Drawing, "size" | "portrait">): Box => { const [w, h] = sheetMm(d); return { x: MARGIN.left, y: MARGIN.other, w: w - MARGIN.left - MARGIN.other, h: h - 2 * MARGIN.other }; };
/** The title block: the grid's box, by default in the border's lower right corner, 180 wide (or the border's width on a narrower sheet); its height is its rows'. */
export const gridOf = (d: Pick<Drawing, "size" | "portrait" | "block" | "grid">): BlockGrid => d.grid ?? defaultGrid(d.block, borderBox(d).w);
export const blockBox = (d: Pick<Drawing, "size" | "portrait" | "block" | "grid">): Box => gridBox(gridOf(d), borderBox(d));
/** The room the views have: inside the border, clear of the title block, with a 10 mm margin. */
export const viewArea = (d: Pick<Drawing, "size" | "portrait" | "block" | "grid">): Box => { const b = borderBox(d); const t = d.grid?.at ? { h: 0 } : blockBox(d); const m = 10; return { x: b.x + m, y: b.y + t.h + m, w: b.w - 2 * m, h: b.h - t.h - 2 * m }; }; // (a block put elsewhere reserves no room: where the views go is then the person's)

/** The sheet a person gets first: A sizes in millimetres, ANSI in inches (`dec_drawings`, the unit setting decides), third angle for ANSI and first angle for ISO. */
/**
 * What a new drawing starts with, when the person has said (`dec_settings_more`, `in_3034`: Settings, New drawings): the paper, the projection, the size of the words and the weight of the lines in points, and how
 * lengths are written on it. Each is null while it follows the usual: the paper and projection follow the number system, the words and lines the usual ink, the format Settings'.
 */
export interface DrawingDefaults { size: SheetSize | null; angle: ProjectionAngle | null; textPt: number | null; linePt: number | null; style: NumberStyle | null }
export const NO_DRAWING_DEFAULTS: DrawingDefaults = { size: null, angle: null, textPt: null, linePt: null, style: null };
export const drawingDefaults: DrawingDefaults = { ...NO_DRAWING_DEFAULTS };
export const defaultSheet = (inches: boolean): { size: SheetSize; angle: ProjectionAngle } => ({ ...(inches ? { size: "ANSI B", angle: "third" } : { size: "A3", angle: "first" }), ...(drawingDefaults.size ? { size: drawingDefaults.size } : {}), ...(drawingDefaults.angle ? { angle: drawingDefaults.angle } : {}) });
export const newDrawing = (id: string, name: string, inches: boolean, block: Partial<TitleBlock> = {}): Drawing => ({ id, name, ...defaultSheet(inches), portrait: false, block: { ...EMPTY_BLOCK, ...block }, views: [], ...(drawingDefaults.textPt !== null || drawingDefaults.linePt !== null ? { ink: { text: drawingDefaults.textPt === null ? INK_TEXT_DEFAULT : drawingDefaults.textPt / POINTS.text, line: drawingDefaults.linePt === null ? 1 : drawingDefaults.linePt / POINTS.line } } : {}), ...(drawingDefaults.style ? { style: { ...drawingDefaults.style } } : {}) });

// ---- scales ----
/** The scales a drawing offers (ISO 5455: 1:1, the reductions 1:2 1:5 1:10 1:20 1:50 1:100 and the enlargements 2:1 5:1 10:1 20:1 50:1), as sheet mm to model mm. */
export const STANDARD_SCALES: readonly number[] = [1 / 100, 1 / 50, 1 / 20, 1 / 10, 1 / 5, 1 / 2, 1, 2, 5, 10, 20, 50];
export const scaleText = (s: number): string => (s >= 1 ? `${+s.toPrecision(4)}:1` : `1:${+(1 / s).toPrecision(4)}`);

// ---- where a view looks from ----
/** What the kernel is asked for a view: `n` from the body toward the eye and `x` to the right of the view (the up of the view is n × x). */
export interface Frame { n: Vec3; x: Vec3 }
const FRAMES: Record<Exclude<ViewDir, "iso">, Frame> = {
  front: { n: [0, -1, 0], x: [1, 0, 0] },
  back: { n: [0, 1, 0], x: [-1, 0, 0] },
  top: { n: [0, 0, 1], x: [1, 0, 0] },
  bottom: { n: [0, 0, -1], x: [1, 0, 0] },
  right: { n: [1, 0, 0], x: [0, 1, 0] },
  left: { n: [-1, 0, 0], x: [0, -1, 0] },
};
const ISO: Frame = (() => { const s = 1 / Math.sqrt(3), t = 1 / Math.SQRT2; return { n: [s, -s, s], x: [t, t, 0] }; })();
/** The up of a view. */
export const upOf = (f: Frame): Vec3 => cross(f.n, f.x);
const same = (a: Vec3, b: Vec3): number => dot(a, b);

/** The frame of a view looked at straight from `dir` at the model's own axes (Z up). */
export const frameOfDir = (dir: ViewDir): Frame => (dir === "iso" ? ISO : FRAMES[dir]);

/**
 * The frame a view is seen in: a base view by its direction; a projected view as the box a part is unfolded from opens out of its parent. Above or below the parent (what it looks from lies along the parent's
 * up) it keeps the parent's right; to its side it keeps the parent's up. That is what keeps their edges lined up, and it is why the Top view of the Front view and the Top view of the Right one both read as they should.
 */
export function frameOf(d: Drawing, v: DrawingView, depth = 0): Frame {
  const own = frameOfDir(v.dir);
  const parent = v.from && depth < 8 ? d.views.find((p) => p.id === v.from) : undefined;
  if (!parent || v.dir === "iso") return own;
  const pf = frameOf(d, parent, depth + 1);
  const [pUp, pRight] = [upOf(pf), pf.x];
  const n = own.n;
  if (Math.abs(same(n, pUp)) > 0.999) return { n, x: pRight };
  if (Math.abs(same(n, pRight)) > 0.999) { const x = cross(pUp, n); return { n, x }; }
  return own; // (a direction that is the parent's own or its opposite: no alignment to keep; it is seen as its direction says)
}

/** Which side of its parent a projected view stands on: the way its eye lies in the parent's view, turned over for first angle. [1, 0] to the right, [0, 1] above. */
export function sideOfParent(d: Drawing, v: DrawingView): [number, number] | null {
  const parent = v.from ? d.views.find((p) => p.id === v.from) : undefined;
  if (!parent) return null;
  const pf = frameOf(d, parent);
  const n = frameOfDir(v.dir).n;
  const [r, u] = [same(n, pf.x), same(n, upOf(pf))];
  const k = d.angle === "third" ? 1 : -1;
  if (Math.abs(u) > 0.999) return [0, Math.sign(u) * k];
  if (Math.abs(r) > 0.999) return [Math.sign(r) * k, 0];
  return null;
}
/** Whether a direction can be projected from a view (it is not the view's own direction or its opposite, and it is one of the six). */
export const canProject = (d: Drawing, parent: DrawingView, dir: ViewDir): boolean => {
  if (dir === "iso") return false;
  const pf = frameOf(d, parent);
  return Math.abs(same(frameOfDir(dir).n, pf.n)) < 0.999;
};

// ---- what the kernel is asked, and what it answers ----
/** One piece of a drawn view in its own frame (model millimetres, x right, y up). */
export type ViewPiece =
  | { k: "line"; a: [number, number]; b: [number, number] }
  | { k: "arc"; a: [number, number]; b: [number, number]; mid: [number, number] }
  | { k: "circle"; c: [number, number]; r: number }
  | { k: "poly"; pts: [number, number][] };
export interface ViewPieces { id: string; visible: ViewPiece[]; hidden: ViewPiece[]; /** not the view's lines yet: the outlines of its bodies' boxes, while the kernel works */ pending?: true }
export interface ViewRequest { id: string; bodies: string[]; n: Vec3; x: Vec3; apart?: Record<string, Vec3> }
/** The questions the kernel is asked for a drawing: one for each view. */
export const requestsOf = (d: Drawing): ViewRequest[] => d.views.map((v) => { const f = frameOf(d, v); return { id: v.id, bodies: [...v.bodies], n: f.n, x: f.x, ...(v.apart ? { apart: v.apart } : {}) }; });
/** A key for the questions: the same key means the same lines (the page keeps the answers by it, so a drawing is not asked again for what has not changed). */
export const requestKey = (r: ViewRequest): string => `${r.bodies.join(",")}|${r.n.join(",")}|${r.x.join(",")}${r.apart ? `|${JSON.stringify(r.apart)}` : ""}`;

/** What stands for a view until the kernel has answered: the edges of each of its bodies' boxes seen from its direction, so the view has its size and place at once. Null with no box to draw. */
export function boxPieces(r: ViewRequest, bodies: readonly { id: string; min: readonly number[]; max: readonly number[] }[]): ViewPieces | null {
  const up = cross(r.n, r.x);
  const lines = new Map<string, ViewPiece>(); // (seen square on, the edges of a box fall on one another: each is kept once)
  for (const b of bodies) {
    if (r.bodies.length && !r.bodies.includes(b.id)) continue;
    const by = r.apart?.[b.id] ?? [0, 0, 0];
    const at = [0, 1, 2, 3, 4, 5, 6, 7].map((i): [number, number] => { const c: Vec3 = [(i & 1 ? b.max : b.min)[0]! + by[0]!, (i & 2 ? b.max : b.min)[1]! + by[1]!, (i & 4 ? b.max : b.min)[2]! + by[2]!]; return [dot(c, r.x), dot(c, up)]; });
    for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) {
      if (i & bit) continue;
      const p = at[i]!, q = at[i | bit]!;
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6) continue;
      const ends = [p, q].map((e) => `${e[0].toFixed(3)},${e[1].toFixed(3)}`).sort().join(" ");
      lines.set(ends, { k: "line", a: p, b: q });
    }
  }
  return lines.size ? { id: r.id, visible: [...lines.values()], hidden: [], pending: true } : null;
}

/** The box a view's pieces fill, in the view's frame (model mm); null when it has none. */
export function extentOf(p: ViewPieces | undefined, withHidden: boolean): { min: [number, number]; max: [number, number] } | null {
  if (!p) return null;
  let lo: [number, number] = [Infinity, Infinity], hi: [number, number] = [-Infinity, -Infinity];
  const take = (x: number, y: number): void => { if (x < lo[0]) lo = [x, lo[1]]; if (y < lo[1]) lo = [lo[0], y]; if (x > hi[0]) hi = [x, hi[1]]; if (y > hi[1]) hi = [hi[0], y]; };
  const each = (list: ViewPiece[]): void => {
    for (const q of list) {
      if (q.k === "line") { take(...q.a); take(...q.b); }
      else if (q.k === "arc") { take(...q.a); take(...q.b); take(...q.mid); }
      else if (q.k === "circle") { take(q.c[0] - q.r, q.c[1] - q.r); take(q.c[0] + q.r, q.c[1] + q.r); }
      else for (const pt of q.pts) take(...pt);
    }
  };
  each(p.visible);
  if (withHidden) each(p.hidden);
  return Number.isFinite(lo[0]) ? { min: lo, max: hi } : null;
}

// ---- layout ----
export interface Placed { view: DrawingView; /** the middle of the view's box on the sheet */ at: [number, number]; /** the view's box on the sheet (lower left corner, width, height) */ box: Box; /** model point (x, y of the view's frame) that stands at the middle of the box */ centre: [number, number] }
/** The gap between a view and the one projected from it (sheet mm). */
export const VIEW_GAP = 20;

/**
 * Where every view stands on the sheet and the box it fills. A view with no parent stands where its `at` says; a projected view stands beside its parent on the side the projection angle gives, its box lined up
 * with the parent's (so its edges stay in line), a gap away. A view with no lines yet (the kernel has not answered, or the body is gone) has no box and is left out.
 */
export function layout(d: Drawing, pieces: Readonly<Record<string, ViewPieces | undefined>>): Placed[] {
  const out = new Map<string, Placed>();
  const place = (v: DrawingView, depth: number): Placed | null => {
    const hit = out.get(v.id);
    if (hit) return hit;
    const ext = extentOf(pieces[v.id], v.hidden);
    if (!ext) return null;
    const s = v.scale;
    const [w, h] = [(ext.max[0] - ext.min[0]) * s, (ext.max[1] - ext.min[1]) * s];
    const centre: [number, number] = [(ext.min[0] + ext.max[0]) / 2, (ext.min[1] + ext.max[1]) / 2];
    let at = v.at;
    const parentView = v.from && depth < 8 ? d.views.find((p) => p.id === v.from) : undefined;
    const parent = parentView ? place(parentView, depth + 1) : null;
    const side = parent ? sideOfParent(d, v) : null;
    if (parent && side) {
      // beside or above the parent a gap away, and lined up with it along the other axis: the same model coordinate stands at the same place on the sheet (the frames share that axis)
      const along: [number, number] = [centre[0] * s - parent.centre[0] * parent.view.scale, centre[1] * s - parent.centre[1] * parent.view.scale];
      at = side[0] === 0
        ? [parent.at[0] + along[0], parent.at[1] + side[1] * ((parent.box.h + h) / 2 + (v.gap ?? VIEW_GAP))]
        : [parent.at[0] + side[0] * ((parent.box.w + w) / 2 + (v.gap ?? VIEW_GAP)), parent.at[1] + along[1]];
    }
    const p: Placed = { view: v, at, box: { x: at[0] - w / 2, y: at[1] - h / 2, w, h }, centre };
    out.set(v.id, p);
    return p;
  };
  for (const v of d.views) place(v, 0);
  return d.views.flatMap((v) => (out.has(v.id) ? [out.get(v.id)!] : []));
}

/** A model point of a placed view as a point on the sheet (millimetres from the lower left corner). */
export const onSheet = (p: Placed, pt: readonly [number, number]): [number, number] => [p.at[0] + (pt[0] - p.centre[0]) * p.view.scale, p.at[1] + (pt[1] - p.centre[1]) * p.view.scale];

/**
 * The scale and the places for a set of views: the biggest standard scale at which they fit in the room the sheet leaves, the first base view and the views projected from it laid out as the projection puts them,
 * every other base view (an isometric one) beside them, top first, and the whole set in the middle of the room. A projected view's own `at` is not used, so only the base views get one.
 * A sheet with a scale of its own (`scale`) keeps it and is only laid out.
 */
export function arrange(d: Drawing, pieces: Readonly<Record<string, ViewPieces | undefined>>): Drawing {
  const bases = d.views.filter((v) => !v.from);
  const main = bases[0];
  if (!main) return d;
  const room = viewArea(d);
  const mainIds = new Set(familyOf(d, main.id));
  const union = (boxes: Box[]): Box => { const lo = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))], hi = [Math.max(...boxes.map((b) => b.x + b.w)), Math.max(...boxes.map((b) => b.y + b.h))]; return { x: lo[0]!, y: lo[1]!, w: hi[0]! - lo[0]!, h: hi[1]! - lo[1]! }; };
  // the set at one scale, every base view at the origin: the box of the main group, where each other base view goes beside it, and the box of all of it
  const measure = (scale: number): { box: Box; extra: Map<string, [number, number]> } | null => {
    const placed = layout({ ...d, views: d.views.map((v) => ({ ...v, scale, at: [0, 0] as [number, number] })) }, pieces);
    const group = placed.filter((p) => mainIds.has(p.view.id));
    if (!group.length) return null;
    const mainBox = union(group.map((p) => p.box));
    const extra = new Map<string, [number, number]>();
    const boxes = [mainBox];
    let top = mainBox.y + mainBox.h;
    for (const b of bases.slice(1)) {
      const p = placed.find((q) => q.view.id === b.id);
      if (!p) continue;
      const at: [number, number] = [mainBox.x + mainBox.w + VIEW_GAP + p.box.w / 2, top - p.box.h / 2];
      extra.set(b.id, at);
      boxes.push({ x: at[0] - p.box.w / 2, y: at[1] - p.box.h / 2, w: p.box.w, h: p.box.h });
      top -= p.box.h + VIEW_GAP;
    }
    return { box: union(boxes), extra };
  };
  let chosen = d.scale ?? STANDARD_SCALES[0]!;
  if (d.scale === undefined) for (const s of STANDARD_SCALES) { const m = measure(s); if (m && m.box.w <= room.w && m.box.h <= room.h) chosen = s; }
  const m = measure(chosen);
  if (!m) return d;
  const shift: [number, number] = [room.x + room.w / 2 - (m.box.x + m.box.w / 2), room.y + room.h / 2 - (m.box.y + m.box.h / 2)];
  return { ...d, views: d.views.map((v) => ({ ...v, scale: chosen, at: v.id === main.id ? [shift[0], shift[1]] as [number, number] : m.extra.has(v.id) ? [m.extra.get(v.id)![0] + shift[0], m.extra.get(v.id)![1] + shift[1]] as [number, number] : v.at })) };
}

/** The ids of a view and every view projected from it, however far down. */
export function familyOf(d: Drawing, id: string): string[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const v of d.views) if (v.from === out[i] && !out.includes(v.id)) out.push(v.id);
  return out;
}

/** A name that is not used yet: "Drawing 1", "Drawing 2" ... */
export const freeName = (names: readonly string[], base: string): string => { let n = 1; while (names.includes(`${base} ${n}`)) n++; return `${base} ${n}`; };

/** The line a view shows under it: "Front 1:2" (the direction and the scale). */
export const viewCaption = (v: DrawingView, say: Say = t): string => `${shownViewName(v, say)} ${scaleText(v.scale)}`;
/** A view's name as the sheet says it: the person's own as typed, else the direction in the app's language (`in_3324`). */
export const shownViewName = (v: DrawingView, say: Say = t): string => v.name?.trim() || (v.dir === "back" ? inContext("Back", "Back [view]", say) : say(dirLabel(v.dir)));
/** The size of a view's caption in sheet millimetres, and how far under the view it stands (they grow with the text size of the drawing's ink, `in_2735`). */
export const captionSize = (d: Pick<Drawing, "ink">): number => 3.5 * inkOf(d).text;
export const captionDrop = (d: Pick<Drawing, "ink">): number => 2.5 + captionSize(d);

/** How a sheet writes a length: its own style when it has one, else the one Settings has now. */
export const styleOf = (d: Pick<Drawing, "style">): NumberStyle => d.style ?? styleNow();
/** The ink of a drawing: 1.4 (12.6 pt) for the words and 1 for the lines unless set. */
export const inkOf = (d: Pick<Drawing, "ink">): { text: number; line: number } => ({ text: d.ink?.text ?? INK_TEXT_DEFAULT, line: d.ink?.line ?? 1 });
/** The text size is set in points (`in_2741`): the figures of a dimension are 3.2 mm at multiple 1, about 9 pt, so a point is 1/9 of the multiple; the default is what "Large" was (1.4, 12.6 pt). The line weight is in points too: the visible line is 0.5 mm (1.417 pt) at multiple 1. */
export const INK_TEXT_DEFAULT = 1.6;
export const POINTS = { text: 9, line: 0.5 / (25.4 / 72) } as const;
export const textPoints = (d: Pick<Drawing, "ink">): number => Math.round(inkOf(d).text * POINTS.text * 10) / 10;
export const linePoints = (d: Pick<Drawing, "ink">): number => Math.round(inkOf(d).line * POINTS.line * 100) / 100;
