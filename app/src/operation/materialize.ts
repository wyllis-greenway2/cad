// A figure made partly of the body's own edges, copied into the sketch (`dec_body_edge_pieces`, `in_1365`). The pieces a drawing across a body's face is cut into are derived from the lines and the body's edges as they are now; a step made from
// them changes those edges, and every later change to the model lost the step's figure ("a part of this step is gone"). So when the step is made, its figure is drawn as lines and arcs of its own, in the same plane, and the step uses
// those: it no longer depends on the body's edges. The copy is of the figure as it is then: it does not follow a later change of the body's size.
// Pure: a scene and the figures in, the commands that draw the copies and the figures with their new refs out.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { add, sub, scale, dot, cross, length, normalize } from "../math/vec.ts";
import type { Command } from "./commands.ts";
import { apply } from "./commands.ts";
import type { Scene, Figure } from "./scene.ts";
import { lookup, figuresOf, figureParams, joinRefs } from "./scene.ts";
import type { ExactSide } from "./part.ts";
import { normalOfPlane, loopSteps, pointOf } from "./part.ts";
import { exactStored } from "./exactside.ts";
import { loopOf } from "./loops.ts";
import { drawChain, drawCircle } from "./build.ts";
import { planesContaining } from "./edgeplane.ts";

/** Whether a figure's sides are pieces derived from the drawing and the body's edges (named `d/seg@...` or `d/arc@...`), not sides drawn as they are. */
const derivedSides = (scene: Scene, refs: readonly Ref[]): boolean => refs.some((r) => { const p = scene.parts[r]; return p?.kind === "line" && ((p.derived === true && r.includes("@body/")) || p.origin === "body"); });
/** A side that is an edge of the body itself, not a piece (`in_2079`: a region of a face made of nothing but the body's edges is copied into a sketch too). */
const bodyEdge = (scene: Scene, r: Ref): boolean => { const p = scene.parts[r]; return p?.kind === "line" && p.origin === "body"; };
type Step = ReturnType<typeof loopSteps>[number];
/**
 * The steps of a loop with each run of chords that is the whole of one exact curve of the body made one step, and the exact side (in the plane with this normal) of each such step. A run counts when its chords are all the body's
 * pieces of that one curve (`Line.piece`), as many as the curve has, and it starts and ends at the curve's two ends.
 */
function exactRuns(scene: Scene, steps: readonly Step[], normal: Vec3): { steps: Step[]; exacts: (ExactSide | null)[] } {
  const get = lookup(scene);
  const pieceOf = (st: Step): Ref | null => { const l = st.line ? scene.parts[st.line] : undefined; return l?.kind === "line" && l.origin === "body" && l.piece ? l.piece : null; };
  const plain = { steps: [...steps], exacts: steps.map(() => null) };
  const total = new Map<Ref, number>();
  const count = (k: Ref): number => { if (!total.size) for (const p of Object.values(scene.parts)) if (p.kind === "line" && p.origin === "body" && p.piece) total.set(p.piece, (total.get(p.piece) ?? 0) + 1); return total.get(k) ?? 0; };
  const n = steps.length;
  const start = steps.findIndex((st, i) => { const k = pieceOf(st); return !k || pieceOf(steps[(i + n - 1) % n]!) !== k; }); // (a step that begins a run, or is not in one)
  if (start < 0 || !steps.some(pieceOf)) return plain;
  const outSteps: Step[] = [], exacts: (ExactSide | null)[] = [];
  for (let k = 0; k < n; ) {
    const i = (start + k) % n, piece = pieceOf(steps[i]!);
    let len = 1;
    if (piece) while (k + len < n && pieceOf(steps[(start + k + len) % n]!) === piece) len++;
    const curve = piece ? scene.parts[piece] : undefined;
    let exact: ExactSide | null = null;
    if (piece && curve?.kind === "line" && curve.curve && len === count(piece)) {
      const [from, to] = [steps[i]!.at, steps[(i + len) % n]!.at];
      const [pa, pb] = [pointOf(get, curve.a), pointOf(get, curve.b)];
      const same = (p: Vec3 | null, q: Vec3) => !!p && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-6;
      if ((same(pa, from) && same(pb, to)) || (same(pb, from) && same(pa, to))) exact = exactStored(curve.curve, from, to, normal);
    }
    if (exact) { outSteps.push({ ...steps[i]!, mid: null }); exacts.push(exact); k += len; }
    else { outSteps.push(steps[i]!); exacts.push(null); k++; }
  }
  return { steps: outSteps, exacts };
}

/** The drawn curves the pieces of a figure were cut from (a piece's name says: `d/seg@e_005.s0@...` was cut from `d/e_005.s0`). */
const sourcesOf = (scene: Scene, refs: readonly Ref[]): Ref[] => [...new Set(refs.flatMap((r) => r.split("@").filter((t) => /^e_\d+\.[a-z0-9]+$/.test(t)).map((t) => `d/${t}` as Ref)))].filter((r) => { const p = scene.parts[r]; return !!p && p.origin === "drawn"; });

/**
 * The figures with every derived loop drawn again as lines and arcs of the sketch. Null when there is nothing to copy (every figure is of sides that were drawn). Refused figures (a loop that does not close) are left as they are.
 */
export function materializeFigures(scene: Scene, figs: readonly Figure[]): { commands: Command[]; figs: Figure[]; /** the drawn curves the pieces were cut from: still the drawing's, but used up by the step, as they were when it named them */ used: Ref[] } | null {
  const get = lookup(scene);
  let sc = scene;
  const commands: Command[] = [];
  let changed = false;
  const used = new Set<Ref>();
  const copyOf = (refs: readonly Ref[]): Ref[] => {
    if (!derivedSides(sc, refs)) return [...refs];
    const loop = loopOf(get, refs);
    // (the first side that is on a plane: a figure whose first side is an edge of the body itself, which is on none, was not copied, so its step named the body's edges and its sketch was not found, `in_2031`)
    let plane = refs.map((r) => scene.parts[r]).map((p) => (p && "plane" in p ? p.plane : null)).find((pl) => !!pl) ?? null;
    const allBody = refs.every((r) => bodyEdge(scene, r));
    if (!plane && allBody) {
      // (every side is an edge of the body, `in_2079`: the plane of the face that is this region, else a sketch plane or face of the body that all its corners lie in; a side that is a curve through space has no place on a plane, so such a region stays as it is)
      if (refs.some((r) => (scene.parts[r] as { path?: unknown }).path)) return [...refs];
      const pts = refs.flatMap((r) => { const l = scene.parts[r]; return l?.kind === "line" ? [get(l.a), get(l.b)].flatMap((c) => (c?.kind === "corner" ? [c.at] : [])) : []; });
      const key = [...refs].sort().join("|");
      const face = Object.values(scene.parts).find((f) => f.kind === "face" && !!f.plane && [...f.loop].sort().join("|") === key);
      plane = (face && face.kind === "face" ? face.plane : null) ?? planesContaining(scene, pts)[0]?.ref ?? null;
    }
    const pl = plane ? scene.parts[plane] : undefined;
    if (!loop.ok || !plane || !pl || pl.kind !== "plane") return [...refs];
    const steps = loopSteps(get, refs, loop.corners);
    if (steps.length < 2) return [...refs];
    const n = normalize(normalOfPlane(pl));
    // (the copy is of what is exactly in the plane: a corner or a middle off it by more than a hair says the side is not flat, and the region stays as it is, `in_2079`)
    if (allBody && steps.some((st) => [st.at, ...(st.mid ? [st.mid] : [])].some((q) => Math.abs(dot(sub(q, pl.at), n)) > 1e-4))) return [...refs];
    // a run of chords that are pieces of one exact curve of the body and cover it is one side with the curve's own numbers, not its chords (`dec_sketch_exact_curve`, stage 2); a run that does not cover it (a line was drawn across it) stays as chords
    const kept = exactRuns(scene, steps, n);
    const bulges = kept.steps.map((st, i) => {
      if (!st.mid) return 0;
      const [a, b] = [st.at, kept.steps[(i + 1) % kept.steps.length]!.at];
      const chord = sub(b, a);
      const len = length(chord);
      if (len < 1e-9) return 0;
      const perp = cross(n, scale(chord, 1 / len)); // (the way a drawn arc bulges: towards the plane's normal crossed with the chord)
      return dot(sub(st.mid, add(a, scale(chord, 0.5))), perp) / len;
    });
    for (const q of sourcesOf(scene, refs)) used.add(q);
    const drawn = drawChain(sc, plane, kept.steps.map((st): Vec3 => st.at), true, { bulges, exacts: kept.exacts });
    const next = apply(sc, drawn.command);
    if (!next.ok) return [...refs];
    sc = next.value;
    commands.push(...(drawn.command.type === "batch" ? drawn.command.commands : [drawn.command]));
    changed = true;
    return drawn.lines;
  };
  // a hole that is the mouth of a hole in the body (a round edge of the body inside the figure, `in_2088`) is drawn as a circle of the sketch, as if it had been drawn there: the step does not depend on the body's edge
  const holeOf = (h: readonly Ref[]): Ref[] => {
    const c = h.length === 1 ? scene.parts[h[0]!] : undefined;
    if (!c || c.kind !== "circle" || !c.derived || !c.plane) return copyOf(h);
    const centre = get(c.center);
    if (!centre || centre.kind !== "corner") return [...h];
    const drawn = drawCircle(sc, c.plane, centre.at, c.radius);
    const next = apply(sc, drawn.command);
    if (!next.ok) return [...h];
    sc = next.value;
    commands.push(...(drawn.command.type === "batch" ? drawn.command.commands : [drawn.command]));
    changed = true;
    return [drawn.circle];
  };
  const out = figs.map((f): Figure => ({ outer: copyOf(f.outer), holes: f.holes.map((h) => holeOf(h)) }));
  return changed ? { commands, figs: out, used: [...used] } : null;
}

/** The steps that are made from drawn figures: the figures are the step's `parts`, `holes` and `also`. */
const FIGURE_STEPS = new Set(["extrude", "revolve", "loft", "sweep"]);
/**
 * A command made by an operation, with every step made from figures (an extrude, a turn, a loft, a sweep) having the pieces of the body's edges in its figures drawn again as lines and arcs of the sketch first (`dec_body_edge_pieces`),
 * the same for each. The pieces exist only in the scene as it is shown, so a step that names them cannot be made when it is kept (`in_2217`: a turn of a region of a cut face said "select lines to extrude"). A figure of sides that were drawn
 * is left as it is, so doing it twice changes nothing. Several steps are done one after another, each on the scene the one before made, so the lines they add have names of their own.
 */
export function materializedSteps(scene: Scene, c: Command): Command {
  const list = c.type === "batch" ? c.commands : [c];
  let sc = scene;
  const out: Command[] = [];
  let changed = false;
  for (const x of list) {
    let made: Command[] = [x];
    if (x.type === "addStep" && FIGURE_STEPS.has(x.step.type)) {
      const copy = materializeFigures(sc, figuresOf(x.step));
      if (copy) {
        const { holes: _h, also: _a, ...rest } = x.step.params as Record<string, string | number>;
        const used = [...new Set([...String(rest.used ?? "").split(",").filter(Boolean), ...copy.used])];
        made = [...copy.commands, { ...x, step: { ...x.step, parts: copy.figs[0]!.outer, params: { ...rest, ...figureParams(copy.figs), ...(used.length ? { used: joinRefs(used as Ref[]) } : {}) } } }];
        changed = true;
      }
    }
    for (const m of made) { out.push(m); const next = apply(sc, m); if (next.ok) sc = next.value; }
  }
  return changed ? (out.length === 1 ? out[0]! : { type: "batch", commands: out }) : c;
}
