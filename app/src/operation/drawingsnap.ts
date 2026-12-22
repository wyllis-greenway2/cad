// SNAPPING OF THE MARKS OF A DRAWING AS THEY ARE DRAGGED (`dec_drawings`): the words of a note or a dimension line up with other words and dimension lines; the elbow of a leader goes home, level, upright or parallel
// with another leader. Pure data in, data out: a place on the sheet (mm, y up) and the guide lines that show why it was taken.
import type { DimItem } from "./drawingdim.ts";
import type { Op, P } from "./sheetops.ts";
import { C } from "../shared/style.ts";

export interface Snapped { at: P; guides: Op[]; /** the elbow is at its usual place: nothing is kept of the drag */ home?: true }
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const mul = (a: P, k: number): P => [a[0] * k, a[1] * k];
const dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1];
const len = (a: P): number => Math.hypot(a[0], a[1]);
const unit = (a: P): P => mul(a, 1 / (len(a) || 1));
const guide = (a: P, b: P): Op => ({ k: "line", a, b, w: 0.2, dash: [1, 1], color: C.teal, layer: "dim" });

/** The nearest target within `reach` of `v`. */
function near<T>(v: number, targets: readonly { v: number; why: T }[], reach: number): { v: number; why: T } | null {
  let best: { v: number; why: T } | null = null;
  for (const t of targets) if (Math.abs(t.v - v) <= reach && (!best || Math.abs(t.v - v) < Math.abs(best.v - v))) best = t;
  return best;
}
/** The level words of a mark as one box: its left and right, and the base lines of its first and last rows. */
function wordsBox(i: DimItem): { x0: number; x1: number; top: number; base: number; size: number } | null {
  let out: { x0: number; x1: number; top: number; base: number; size: number } | null = null;
  for (const o of i.ops) {
    if (o.k !== "text" || o.rot) continue;
    const w = o.text.length * o.size * 0.55, x0 = o.anchor === "start" ? o.at[0] : o.anchor === "end" ? o.at[0] - w : o.at[0] - w / 2;
    out = out ? { x0: Math.min(out.x0, x0), x1: Math.max(out.x1, x0 + w), top: Math.max(out.top, o.at[1]), base: Math.min(out.base, o.at[1]), size: out.size } : { x0, x1: x0 + w, top: o.at[1], base: o.at[1], size: o.size };
  }
  return out;
}

/** The elbow of the leader of `me`, the pointer at `p`: home, else upright or level with an end of the leader, else parallel with another mark's leader. */
function snapElbow(me: DimItem, others: readonly DimItem[], p: P, reach: number): Snapped {
  if (me.home && len(sub(p, me.home)) <= reach * 1.5) return { at: me.home, guides: [{ k: "dot", c: me.home, r: 1, px: 14, color: C.teal, layer: "dim" }], home: true };
  const ends = [...(me.tips ?? []), ...(me.end ? [me.end] : [])];
  const x = near(p[0], ends.map((e) => ({ v: e[0], why: e })), reach), y = near(p[1], ends.map((e) => ({ v: e[1], why: e })), reach);
  if (x || y) {
    const at: P = [x?.v ?? p[0], y?.v ?? p[1]];
    return { at, guides: [...(x ? [guide(x.why, at)] : []), ...(y ? [guide(y.why, at)] : [])] };
  }
  let best: { at: P; guides: Op[]; off: number } | null = null;
  for (const tip of me.tips ?? []) for (const o of others) for (const theirs of o.tips ?? []) {
    if (!o.elbow || len(sub(o.elbow, theirs)) < 2) continue;
    const u = unit(sub(o.elbow, theirs)), at = add(tip, mul(u, dot(sub(p, tip), u))), off = len(sub(at, p));
    if (off <= reach && (!best || off < best.off)) best = { at, off, guides: [guide(tip, at), guide(theirs, o.elbow)] };
  }
  return best ? { at: best.at, guides: best.guides } : { at: p, guides: [] };
}

/**
 * Where a dragged mark goes. `items`: every mark of the sheet, the dragged one drawn as if let go at the pointer `p`; `reach`: how near takes hold, sheet mm.
 * A length between its arrows: its dimension line takes the line of a parallel one, or a row beyond or before it, and its words the middle. Else the words line up: left with left, right with right, on one line, or a row over or under.
 */
export function snapMark(items: readonly DimItem[], id: string, elbow: boolean, p: P, reach: number): Snapped {
  const me = items.find((i) => i.id === id), others = items.filter((i) => i.id !== id && i.id !== "draft");
  if (!me) return { at: p, guides: [] };
  if (elbow) return snapElbow(me, others.filter((o) => o.view === me.view), p, reach);
  if (me.line && !me.elbow) {
    const { a, b } = me.line, u = unit(sub(b, a)), n: P = [-u[1], u[0]], row = 8 * me.line.k;
    const rows = others.flatMap((o) => {
      if (!o.line || Math.abs(u[0] * (o.line.b[1] - o.line.a[1]) - u[1] * (o.line.b[0] - o.line.a[0])) > 0.02 * len(sub(o.line.b, o.line.a))) return [];
      const s = dot(sub(o.line.a, a), n);
      return [0, row, -row].map((d) => ({ v: s + d, why: o.line! }));
    });
    const across = near(0, rows, reach), middle = near(dot(sub(p, a), u), [{ v: len(sub(b, a)) / 2, why: null }], reach);
    let at = p;
    const guides: Op[] = [];
    if (across) { at = add(at, mul(n, across.v)); const from = add(a, mul(n, across.v)); guides.push(guide(across.why.a, from), guide(across.why.b, add(b, mul(n, across.v)))); }
    if (middle) { at = add(at, mul(u, middle.v - dot(sub(p, a), u))); const m = add(a, mul(u, middle.v)); guides.push(guide(add(m, mul(n, (across?.v ?? 0) - 6)), add(m, mul(n, (across?.v ?? 0) + 6)))); }
    return { at, guides };
  }
  const mine = wordsBox(me);
  if (!mine) return { at: p, guides: [] };
  const boxes = others.flatMap((o) => { const b = wordsBox(o); return b ? [b] : []; });
  type B = (typeof boxes)[number];
  const x = near<{ x: number; b: B }>(0, boxes.flatMap((b) => [{ v: b.x0 - mine.x0, why: { x: b.x0, b } }, { v: b.x1 - mine.x1, why: { x: b.x1, b } }]), reach);
  const y = near<{ y: number; b: B }>(0, boxes.flatMap((b) => {
    const row = Math.max(mine.size, b.size) * 1.25; // (the space between two rows of a note)
    return [{ v: b.top - mine.top, why: { y: b.top, b } }, { v: b.base - row - mine.top, why: { y: b.base - row, b } }, { v: b.top + row - mine.base, why: { y: b.top + row, b } }];
  }), reach);
  const dx = x?.v ?? 0, dy = y?.v ?? 0, guides: Op[] = [];
  if (x) guides.push(guide([x.why.x, Math.min(x.why.b.base, mine.base + dy) - 2], [x.why.x, Math.max(x.why.b.top, mine.top + dy) + 5]));
  if (y) guides.push(guide([Math.min(y.why.b.x0, mine.x0 + dx) - 2, y.why.y], [Math.max(y.why.b.x1, mine.x1 + dx) + 2, y.why.y]));
  return { at: [p[0] + dx, p[1] + dy], guides };
}
