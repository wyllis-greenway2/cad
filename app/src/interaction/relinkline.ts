// A linked step whose sketch line was deleted and drawn again (`dec_sketch_body_link`; item 9 of `docs/naming_field_test.md`): the step names the line by its ref, and a new line gets a new one, so it stayed
// broken. A line drawn exactly where the lost one was is given the lost one's ref, in the command that draws it: the step, and every face and edge named after the line, find it again, and the history holds an
// ordinary `addPart`. Exactly, and only one for one: a line nearly there, on another plane or of another kind, or two that could be meant, stay new lines and the step stays broken (Unlink keeps its body).
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Part, Lookup, Line, Circle } from "../operation/part.ts";
import { loopSteps, anchorsOf } from "../operation/part.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { isLinked, usesFigures, figureRefs, splitRefs } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import type { History } from "../operation/history.ts";
import { diskFaceRef } from "../operation/loops.ts";
import { frozenFigures } from "./engine.ts";
import type { Session } from "./session.ts";

const TOL = 1e-6;
type Figure = Line | Circle;
type Drawn = (r: Ref) => Part | undefined;

/** What a step reads of the drawing: its figures, and a sweep's path. */
const refsOf = (st: Step): Ref[] => [...figureRefs(st), ...(st.type === "sweep" ? (splitRefs(String(st.params.path ?? "")) as Ref[]) : [])];
/** The steps that are made of the sketch as it is now (an unlinked one has its own figures). */
const reading = (s: Scene): Step[] => s.steps.filter((st) => usesFigures(st) && isLinked(st));
/** What a lost line can be given back to: those, and an unlinked extrusion, whose body does not change by it and which can then be linked again. */
const healable = (s: Scene): Step[] => s.steps.filter((st) => usesFigures(st) && (isLinked(st) || st.type === "extrude"));
/** The drawn lines and circles a step names and the drawing no longer has (a piece two curves cut, `@`, is not a line anyone drew). */
const lostOf = (s: Scene, st: Step): Ref[] => refsOf(st).filter((r) => r.startsWith("d/") && !r.includes("@") && !(r in s.parts));
export const lostRefs = (s: Scene): Set<Ref> => new Set(reading(s).flatMap((st) => lostOf(s, st)));

/** The drawing as it was when it last had this part. */
function lastHaving(h: History, ref: Ref): Scene | null {
  for (let i = h.cursor; i >= 0; i--) { const s = h.snapshots[i] ?? h.base; if (ref in s.parts) return s; } // (a lean snapshot lacks only body parts)
  return null;
}

const at = (get: Drawn, r: Ref): Vec3 | null => { const p = get(r); return p?.kind === "corner" ? p.at : null; };
const same = (p: Vec3 | null, q: Vec3 | null): boolean => (p && q ? Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < TOL : p === q);
/** A line's curve from one end: its corners and the middles of the arcs it is made of (a straight line has none). */
const curve = (get: Drawn, l: Line, from: Ref): (Vec3 | null)[] => loopSteps(get as Lookup, [l.ref], [from, from === l.a ? l.b : l.a]).flatMap((s) => [s.at, s.mid]);
const sameCurve = (a: readonly (Vec3 | null)[], b: readonly (Vec3 | null)[]): boolean => a.length === b.length && a.every((p, i) => same(p, b[i]!));
const figure = (p: Part | undefined): p is Figure => (p?.kind === "line" || p?.kind === "circle") && p.origin === "drawn" && !p.construction && !p.reference && !p.derived;

/** Whether the new line or circle is the old one over again: same plane, same kind, same place. */
function again(s: Scene, was: Figure, before: Drawn, now: Figure, after: Drawn): boolean {
  if (!was.plane || !now.plane || was.plane !== (s.planeAlias?.[now.plane] ?? now.plane)) return false;
  if (was.kind === "circle") return now.kind === "circle" && Math.abs(was.radius - now.radius) < TOL && same(at(before, was.center), at(after, now.center));
  if (now.kind !== "line" || !was.center !== !now.center || !was.spline !== !now.spline || !was.exact !== !now.exact) return false;
  if (was.center && !same(at(before, was.center), at(after, now.center!))) return false;
  const old = curve(before, was, was.a);
  return sameCurve(old, curve(after, now, now.a)) || sameCurve(old, curve(after, now, now.b));
}

const added = (c: Command, out: Map<Ref, Part>): Map<Ref, Part> => {
  if (c.type === "batch") for (const x of c.commands) added(x, out);
  else if (c.type === "addPart" && c.part.origin === "drawn") out.set(c.part.ref, c.part);
  return out;
};

/** A value with every ref of `map` replaced; the very value when none is in it. */
function renamed<T>(v: T, map: ReadonlyMap<string, string>): T {
  if (typeof v === "string") return (map.get(v) ?? v) as T;
  if (Array.isArray(v)) { const out = v.map((x) => renamed(x, map)); return (out.some((x, i) => x !== v[i]) ? out : v) as T; }
  if (!v || typeof v !== "object") return v;
  const out = Object.entries(v).map(([k, x]) => [k, renamed(x, map)] as const);
  return out.some(([k, x]) => x !== (v as Record<string, unknown>)[k]) ? (Object.fromEntries(out) as T) : v;
}

/** The command with the new refs given the old ones; a new corner where the old corner still stands is left out, as is a relation that would then tie a thing to itself. */
function rewrite(c: Command, map: ReadonlyMap<Ref, Ref>, dropped: ReadonlySet<Ref>): Command | null {
  if (c.type === "batch") {
    const list = c.commands.flatMap((x) => rewrite(x, map, dropped) ?? []);
    return list.length === c.commands.length && list.every((x, i) => x === c.commands[i]) ? c : { ...c, commands: list };
  }
  if (c.type === "addPart" && dropped.has(c.part.ref)) return null;
  const out = renamed(c, map);
  return out !== c && out.type === "addRelation" && new Set(out.relation.parts).size < out.relation.parts.length ? null : out;
}

/** The command with what it draws again given back its old ref, and the refs that changed (new to old). The command itself when nothing is. */
export function relinkRedrawn(s: Session, c: Command): { command: Command; map: ReadonlyMap<Ref, Ref> } {
  const none = { command: c, map: new Map<Ref, Ref>() };
  const scene = s.history.scene, lost = new Set(healable(scene).flatMap((st) => lostOf(scene, st)));
  if (!lost.size) return none; // (ordinary drawing: nothing more is looked at)
  const fresh = added(c, new Map());
  const after: Drawn = (r) => fresh.get(r) ?? scene.parts[r];
  const found: { now: Figure; was: Figure; before: Drawn }[] = [];
  for (const ref of lost) {
    const old = lastHaving(s.history, ref), was = old?.parts[ref];
    if (!old || !figure(was)) continue;
    const before: Drawn = (r) => old.parts[r];
    // the sketch the sides that are left belong to: what is drawn in another one is not meant (the sketch is given as `inSketch` will give it, `session.ts`)
    const sketches = new Set(healable(scene).filter((st) => refsOf(st).includes(ref)).flatMap((st) => refsOf(st).flatMap((r) => { const p = scene.parts[r]; return (p?.kind === "line" || p?.kind === "circle") && p.sketch ? [p.sketch] : []; })));
    for (const now of fresh.values()) {
      if (!figure(now) || now.ref in scene.parts) continue;
      const sketch = now.sketch ?? s.cutSketch ?? (s.sketchNow?.plane === now.plane ? s.sketchNow?.id : undefined);
      if (sketches.size && !(sketch && sketches.has(sketch))) continue;
      if (again(scene, was, before, now, after)) found.push({ now, was, before });
    }
  }
  const map = new Map<Ref, Ref>(), dropped = new Set<Ref>();
  for (const f of found) {
    if (found.some((g) => g !== f && (g.now.ref === f.now.ref || g.was.ref === f.was.ref))) continue; // (two that could be meant: neither is)
    const corners = new Map<Ref, Ref>(), gone = new Set<Ref>();
    // its ends and centre: the old corner still there must be where it was, and takes the place of a new corner on it
    const stands = anchorsOf(f.was).filter((r) => r !== f.was.ref).every((old) => {
      const where = at(f.before, old), mine = anchorsOf(f.now).find((r) => r !== f.now.ref && same(at(after, r), where));
      if (!mine) return false;
      if (old in scene.parts && !same(at((r) => scene.parts[r], old), where)) return false;
      if (mine === old) return true;
      if (!fresh.has(mine) || mine in scene.parts) return !(old in scene.parts);
      corners.set(mine, old);
      if (old in scene.parts) gone.add(mine);
      return true;
    });
    if (!stands) continue;
    map.set(f.now.ref, f.was.ref);
    for (const [a, b] of corners) map.set(a, b);
    for (const r of gone) dropped.add(r);
  }
  if (!map.size) return none;
  return { command: rewrite(c, map, dropped) ?? c, map };
}

/** A drawing tool's figure (its command and what it selects) with the same refs given back (`relinkRedrawn`). */
export function relinkFigure<F extends { command: Command; select: Ref[] }>(s: Session, fin: F): F {
  const { command, map } = relinkRedrawn(s, fin.command);
  if (!map.size) return fin;
  const disks = new Map([...map].map(([now, was]) => [diskFaceRef(now), diskFaceRef(was)])); // (a circle is selected as its disk)
  return { ...fin, command, select: fin.select.map((r) => map.get(r) ?? disks.get(r) ?? r) };
}

/** The extrusions that had lost a line of their sketch in `before` and are whole and made again in `after`. */
export function rejoined(before: Scene, after: Session): Step[] {
  const broken = new Set(reading(before).filter((st) => st.type === "extrude" && lostOf(before, st).length).map((st) => st.id));
  return reading(after.history.scene).filter((st) => broken.has(st.id) && !lostOf(after.history.scene, st).length && (after.outcome.kernel?.stale || !after.outcome.errors[st.id]) /* (the page: the kernel may not have answered yet) */);
}

/** The figures an extrusion was last made of, from the drawing as it last could be made (for Unlink when it cannot be made now): its lines and their corners as they were then, on the drawing as it is. */
export function lastMadeFigures(h: History, id: string): string | undefined {
  const now = h.scene, st = now.steps.find((x) => x.id === id);
  if (!st) return undefined;
  const refs = refsOf(st).filter((r) => r.startsWith("d/"));
  let tried: Part[] = [];
  for (let i = h.cursor - 1; i >= 0; i--) {
    const old = h.snapshots[i] ?? h.base;
    if (!refs.every((r) => r in old.parts)) continue;
    const parts = refs.flatMap((r) => anchorsOf(old.parts[r]!).flatMap((a) => old.parts[a] ?? [])).concat(refs.map((r) => old.parts[r]!));
    if (parts.length === tried.length && parts.every((p, k) => p === tried[k])) continue; // (nothing of the figures changed: tried already)
    tried = parts;
    const kept = frozenFigures({ ...now, parts: { ...now.parts, ...Object.fromEntries(parts.map((p) => [p.ref, p])) }, relations: [] /* (nothing moves them from where they were) */ }, [id])[id];
    if (kept) return kept;
  }
  return undefined;
}
