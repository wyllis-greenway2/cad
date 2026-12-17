// A body's edge and the sketch part behind it (`in_207`, `in_209`): the body is made from sketches that were hidden when they were used, and an edge of the body that lies where one of their curves or
// lines was says what that sketch part says (its radius, its centre, the constraints it carries) and can be changed through it. Found by where things are, nothing is stored.
import type { Vec3 } from "../math/vec.ts";
import { sub, dot, scale } from "../math/vec.ts";
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "./scene.ts";
import { figureRefs, usesFigures } from "./scene.ts";
import { normalOfPlane } from "./part.ts";
import { NONE, applyPoint, applyDir, inverse, laterMotion, motionOf, compose } from "./frames.ts";
import type { Rigid } from "./frames.ts";
import type { Line } from "./part.ts";

export interface EdgeSource {
  /** the sketch part: a drawn line, an arc or a circle */
  ref: Ref;
  /** how far the edge is from the sketch part (along the way it was extruded), where the sketch is */
  shift: Vec3;
  /** a point of the sketch part to where the edge has it: out along the extrusion, then through the moves the body has had since (`dec_normal_cad_sketches` stage 3). What the sketch part's annotations are moved by. */
  place: (q: Vec3) => Vec3;
  /** the body has been moved, turned or scaled since the sketch made it: the sketch is not under the edge */
  moved: boolean;
  /** the middle of the curve, where the edge is (a curved edge only) */
  centre: Vec3 | null;
  /** the sketch's own middle point (a corner), for a curved edge */
  centreRef: Ref | null;
}

const near = (a: number, b: number, t = 2e-3) => Math.abs(a - b) <= t;

/**
 * What takes the sketch of a step to where its body is now (`dec_normal_cad_sketches` stage 3, `in_1961`): the moves, turns and scales of the body that came after the step. A sketch stays where it was drawn, so an edge
 * or a face of a moved body is compared with its sketch through this, worked out each time and kept nowhere. `NONE` (the very object) when there were none, and for a sketch drawn on a face of the body, which is carried.
 */
function sketchToBody(scene: Scene, st: Scene["steps"][number]): Rigid {
  const first = figureRefs(st).map((r) => scene.parts[r]).find((p) => p?.plane);
  const pl = first?.plane ? scene.parts[first.plane] : undefined;
  if (pl?.kind === "plane" && pl.onBody === true) {
    // tied to a face: it has gone with every move of that face's body (and of every body at once); only the moves of the step's own body alone, when that is another body, have left it behind
    let m: Rigid = NONE;
    for (let i = scene.steps.indexOf(st) + 1; i < scene.steps.length; i++) {
      const later = scene.steps[i]!, b = later.params.body;
      if (!b || b !== `x_${st.id}` || b === pl.body || Number(later.params.follow) !== 1) continue;
      const r = motionOf(later);
      if (r) m = compose(m, r);
    }
    return m;
  }
  // (the body the step made, when it made one of its own: a step of the whole model that leaves that body as it is, `leftAlone`, has not moved it, so the sketch is under it still, `in_3017` row 11)
  const own = `x_${st.id}`;
  return laterMotion(scene.steps, scene.steps.indexOf(st), undefined, true, bodyNames(scene).has(own) ? own : undefined);
}
const namesMemo = new WeakMap<Scene, Set<string>>();
/** The names of the bodies of the model, each as the step that made it names it (`x_<step>`; a piece `x_<step>.2` under its step's name too). */
function bodyNames(scene: Scene): Set<string> {
  let names = namesMemo.get(scene);
  if (!names) { names = new Set(); for (const p of Object.values(scene.parts)) if (p.kind === "body" && typeof p.id === "string") { names.add(p.id); names.add(p.id.split(".")[0]!); } namesMemo.set(scene, names); }
  return names;
}
/** The other way: a place on the body to where the sketch of the step has it. */
export function bodyToSketch(scene: Scene, st: Scene["steps"][number]): Rigid {
  const m = sketchToBody(scene, st);
  return m === NONE ? NONE : inverse(m);
}

/** The centre of a circular body edge (the circle the kernel says it is part of); an edge that is any other curve has none (`in_375`). */
export function edgeCentre(scene: Scene, l: Line): Vec3 | null {
  return l.circle ? l.circle.exact?.center ?? l.circle.center : null; // (as the kernel has it, `in_2243`)
}

/** The sketch part (one an extrusion used) that lies where this edge of the body is, or null. */
export function sketchOfEdge(scene: Scene, edge: Ref): EdgeSource | null {
  const l = scene.parts[edge];
  if (l?.kind !== "line" || l.origin !== "body") return null;
  const [a, b] = [scene.parts[l.a], scene.parts[l.b]];
  if (a?.kind !== "corner" || b?.kind !== "corner") return null;
  const centre0 = edgeCentre(scene, l);
  for (const st of scene.steps) {
    if (!usesFigures(st)) continue;
    // the edge as the step's sketch has it: taken back through the moves the body has had since
    const to = sketchToBody(scene, st), back = to === NONE ? NONE : inverse(to);
    const at = (q: Vec3): Vec3 => (back === NONE ? q : applyPoint(back, q));
    const [ea, eb] = [at(a.at), at(b.at)];
    const centre = centre0 ? at(centre0) : null;
    const edgeN = l.circle ? (back === NONE ? l.circle.normal : applyDir(back, l.circle.normal)) : null;
    const used = new Set<Ref>();
    for (const r of figureRefs(st)) { const p = scene.parts[r]; used.add(p?.kind === "line" && p.derived ? (`d/${r.split("@")[1] ?? ""}` as Ref) : r); }
    const found = (ref: Ref, shift: Vec3, centreRef: Ref | null): EdgeSource => ({ ref, shift, centre: centre0, centreRef, moved: to !== NONE, place: (q) => { const p: Vec3 = [q[0] + shift[0], q[1] + shift[1], q[2] + shift[2]]; return to === NONE ? p : applyPoint(to, p); } });
    for (const ref of used) {
      const s = scene.parts[ref];
      if (!s || s.origin !== "drawn" || !s.plane) continue;
      const pl = scene.parts[s.plane];
      if (pl?.kind !== "plane") continue;
      const n = normalOfPlane(pl);
      if (centre && (s.kind === "circle" || (s.kind === "line" && s.center))) {
        const cs = scene.parts[s.center!];
        if (cs?.kind !== "corner") continue;
        const radius = s.kind === "circle" ? s.radius : Math.hypot(...sub((scene.parts[s.a] as { at: Vec3 }).at, cs.at));
        const edgeR = Math.hypot(...sub(ea, centre)); // (measured in the sketch's own space, so a scale of the body is taken back too)
        const off = sub(centre, cs.at);
        const along = dot(off, n);
        if (near(edgeR, radius) && Math.hypot(...sub(off, scale(n, along))) < 2e-3 && Math.abs(dot(edgeN ?? n, n)) > 1 - 1e-5) return found(ref, scale(n, along), s.center!);
      } else if (!centre && s.kind === "line" && !s.center) {
        const [sa, sb] = [scene.parts[s.a], scene.parts[s.b]];
        if (sa?.kind !== "corner" || sb?.kind !== "corner") continue;
        const d = sub(sb.at, sa.at);
        const len = Math.hypot(...d);
        if (len < 1e-9) continue;
        const u = scale(d, 1 / len);
        const flat = (p: Vec3): { t: number; off: Vec3 } => { const q = sub(p, sa.at); const q2 = sub(q, scale(n, dot(q, n))); const t = dot(q2, u); return { t, off: sub(q2, scale(u, t)) }; };
        const [fa, fb] = [flat(ea), flat(eb)];
        if (Math.hypot(...fa.off) > 2e-3 || Math.hypot(...fb.off) > 2e-3 || Math.abs(dot(sub(eb, ea), n)) > 1e-3 || Math.hypot(...sub(eb, ea)) < 1e-6) continue;
        if (Math.min(fa.t, fb.t) < -2e-3 || Math.max(fa.t, fb.t) > len + 2e-3) continue; // (a whole side or a piece of it)
        return found(ref, scale(n, dot(sub(ea, sa.at), n)), null);
      }
    }
  }
  return null;
}
