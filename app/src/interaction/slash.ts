// The Slash tool (`dec_slash`): a drag across the part makes one History step, a cut straight through along the eye's way that takes off what lies beyond the line drawn.
// The step is an extrude that cuts, both ways, made of a figure it keeps (`math/slash.ts`), so the flat, round or curved face it leaves is exact.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import { bestKind, inside, slashFigure, within, type P2, type P3, type SlashData, type SlashKind } from "../math/slash.ts";

export const SLASH_ID = "tool:slash";
export type { SlashKind };

/** The view a slash was drawn in: the eye's right and up, and the line of sight through a point of the screen. */
export interface SlashView { right: P3; up: P3; forward: P3; ray(x: number, y: number): { o: ArrayLike<number>; d: ArrayLike<number> } }

const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function params(d: SlashData): { frozen: string; depth: number; slash: string } | null {
  const fig = slashFigure(d);
  if (!fig) return null;
  const exacts = fig.curve ? fig.points.map((_, i) => (i === fig.curve!.side ? { kind: "beziers", pieces: fig.curve!.pieces } : null)) : undefined;
  const sketch = { id: "s_slash", type: "sketch", shape: "polygon", points: fig.points, mids: fig.mids, ...(exacts ? { exacts } : {}), sides: fig.points.map(() => ""), plane: "XY", origin: 0, frame: { origin: d.o, xDir: d.x, normal: cross(d.x, d.y) } };
  return { frozen: JSON.stringify({ ops: [sketch], made: [{ profile: sketch.id, holes: [] }] }), depth: Math.ceil(2 * d.r + 10), slash: JSON.stringify(d) };
}

/** Each slash keeps a figure of its own name. */
const named = (p: { frozen: string }, step: string): { frozen: string } => ({ ...p, frozen: p.frozen.split("s_slash").join(`s_${step}`) });

export type Slashed = { ok: true; command: Command } | { ok: false; why: string };

/** The step a drag across the screen makes on the part whose corners are `vertices`. */
export function slashCommand(s: Scene, vertices: ArrayLike<number>, view: SlashView, screen: readonly (readonly [number, number])[]): Slashed {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k]!, vertices[i]!); hi[k] = Math.max(hi[k]!, vertices[i]!); }
  if (!(hi[0]! >= lo[0]!)) return { ok: false, why: "That slash misses the part" };
  const o = [0, 1, 2].map((k) => (lo[k]! + hi[k]!) / 2) as P3;
  const drag: P2[] = [];
  for (const [x, y] of screen) {
    const { o: from, d } = view.ray(x, y), down = dot(d, view.forward);
    if (Math.abs(down) < 1e-6) continue;
    const t = dot([o[0] - from[0]!, o[1] - from[1]!, o[2] - from[2]!], view.forward) / down;
    const p = [0, 1, 2].map((k) => from[k]! + d[k]! * t - o[k]!);
    drag.push([dot(p, view.right), dot(p, view.up)]);
  }
  const r = Math.hypot(...[0, 1, 2].map((k) => hi[k]! - lo[k]!)) / 2 * 1.25 + 2;
  // (the middle of the part as seen: of its box on the screen's plane)
  const seen: P2[] = [];
  for (let i = 0; i < vertices.length; i += 3) { const p = [vertices[i]! - o[0], vertices[i + 1]! - o[1], vertices[i + 2]! - o[2]]; seen.push([dot(p, view.right), dot(p, view.up)]); }
  const c = [0, 1].map((k) => { let a = Infinity, b = -Infinity; for (const p of seen) { a = Math.min(a, p[k]!); b = Math.max(b, p[k]!); } return (a + b) / 2; }) as P2;
  const pts = inside(drag, c, r);
  if (pts.length < 2) return { ok: false, why: "That slash misses the part" };
  const d: SlashData = { o, x: view.right, y: view.up, drag: pts, c, r, kind: bestKind(pts), other: false };
  const made = params(d), fig = slashFigure(d);
  if (!made || !fig) return { ok: false, why: "That slash crosses itself" };
  let off = 0;
  for (const p of seen) if (within(p, fig.ring)) off++;
  if (!off || off === seen.length) return { ok: false, why: "That slash misses the part" };
  const id = nextId(s, "s");
  return { ok: true, command: { type: "addStep", step: { id, type: "extrude", parts: [], params: { ...made, ...named(made, id), linked: 0, both: 1, mode: "cut" } } } };
}

/** The newest step, when it is a slash: what can still be chosen about it. */
export function slashChoice(s: Scene): { step: string; kind: SlashKind } | null {
  const last = s.steps[s.steps.length - 1];
  if (last?.type !== "extrude" || typeof last.params.slash !== "string") return null;
  return { step: last.id, kind: (JSON.parse(last.params.slash) as SlashData).kind };
}

/** A face a slash left, pushed or pulled by `by` (more than 0 out of the part): the slash itself is moved, so a round face stays the arc it was. Null when the face was left by no slash. */
export function slashPull(s: Scene, face: string | undefined, by: number): Command | null {
  const step = s.steps.find((x) => face?.startsWith(`x_${x.id}:`) && x.type === "extrude" && typeof x.params.slash === "string");
  if (!step) return null;
  const d = JSON.parse(String(step.params.slash)) as SlashData;
  const made = params({ ...d, offset: (d.offset ?? 0) + by });
  return made ? { type: "setStepParams", id: step.id, params: { ...made, ...named(made, step.id) } } : { type: "refuse", why: "That is further than the arc can go" };
}

const NEXT: Record<SlashKind, SlashKind> = { flat: "arc", arc: "spline", spline: "flat" };

/** The newest slash fitted as the next kind, or taking the other side. */
export function slashChange(s: Scene, what: "kind" | "side"): Command | null {
  const chosen = slashChoice(s), step = chosen && s.steps[s.steps.length - 1];
  if (!chosen || !step) return null;
  const d = JSON.parse(String(step.params.slash)) as SlashData;
  const next = what === "kind" ? { ...d, kind: NEXT[d.kind] } : { ...d, other: !d.other };
  const made = params(next);
  return made ? { type: "setStepParams", id: chosen.step, params: { ...made, ...named(made, chosen.step) } } : null;
}
