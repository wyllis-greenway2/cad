// A recipe read from a scan's video (`dec_video_to_cad`) made a plan beside the mesh's own: looked over, laid on the mesh, perfected and measured as any other.
// It is read from the pictures, not from the mesh, and may stand millimetres from the mesh where the mesh is the one that is wrong: it is not judged by that distance.
import type { Knobs, Mesh, Outline, Plan, Recipe, Region, V2, V3, VideoFile } from "./types.ts";
import { isRing } from "./types.ts";
import { faultOf, tessellate } from "./tessellate.ts";
import { prepared, fitOf, type Prepared } from "./prepare.ts";
import { resolved } from "./knobs.ts";
import { perfect } from "./perfect.ts";
import { levelOf } from "./convert.ts";

/** Where the mesh of the import stands now. `sheet`: what the scanner's millimetres were multiplied by as it was imported; `move`: where later steps took a point of the imported mesh, `k` their scale. */
export interface Placing { sheet: number; move: (p: V3) => V3; k: number }

/** The most the laid recipe's box may differ from the imported mesh's in any direction, as a share of the mesh's size: more, and the scan was imported with another scale or turned. */
const APART = 0.08;

const boxOf = (v: ArrayLike<number>): number[] => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < v.length; i++) { const c = i % 3, x = v[i]!; if (x < b[c]!) b[c] = x; if (x > b[c + 3]!) b[c + 3] = x; } return b; };

/** Every length of a turned or pulled recipe times `k`, the frame's origin with them. */
function grown(r: Extract<Recipe, { kind: "revolve" | "prism" }>, k: number): Recipe {
  const p = (q: V2): V2 => [q[0] * k, q[1] * k];
  const outline = (o: Outline): Outline => (isRing(o) ? { c: p(o.c), r: o.r * k } : { start: p(o.start), sides: o.sides.map((s) => (s.kind === "curve" ? { ...s, to: p(s.to), through: s.through.map(p) } : { ...s, to: p(s.to) })) });
  const region = (g: Region): Region => ({ outer: outline(g.outer), holes: g.holes.map(outline) });
  const frame = { ...r.frame, o: [r.frame.o[0] * k, r.frame.o[1] * k, r.frame.o[2] * k] as V3 };
  return r.kind === "revolve" ? { kind: "revolve", frame, profile: outline(r.profile) as Extract<Recipe, { kind: "revolve" }>["profile"] }
    : { kind: "prism", frame, slabs: r.slabs.map((s) => ({ z0: s.z0 * k, z1: s.z1 * k, regions: s.regions.map(region) })) };
}

/** The recipe with its frame's directions squared up: they come written to six decimals, which `faultOf` can take for a frame that is none. One further off than that is left as it is, to be refused. */
function squared(r: Recipe): Recipe {
  if (r.kind !== "revolve" && r.kind !== "prism") return r;
  const { x, z } = r.frame, dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const one = (a: V3): V3 => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n]; };
  const w = one(z), lean = dot(x, w), u = one([x[0] - lean * w[0], x[1] - lean * w[1], x[2] - lean * w[2]]), v: V3 = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
  const off = Math.max(...[u, v, w].map((a, i) => { const was = [r.frame.x, r.frame.y, r.frame.z][i]!; return Math.hypot(a[0] - was[0], a[1] - was[1], a[2] - was[2]); }));
  return off < 1e-4 ? { ...r, frame: { o: r.frame.o, x: u, y: v, z: w } } : r;
}

/** The recipe laid where the part is: scaled as the model was, its box's middle (x, y) and bottom put on those of the imported mesh, then moved as the body was. A word for why not, else. */
function laid(given: unknown, imported: Mesh, place: Placing): Recipe | string {
  const raw = squared(given as Recipe);
  const fault = faultOf(raw);
  if (fault) return fault;
  if ((raw.kind !== "revolve" && raw.kind !== "prism") || raw.cuts?.length) return "kind";
  const r = grown(raw, place.sheet) as Extract<Recipe, { kind: "revolve" | "prism" }>;
  const a = boxOf(tessellate(r, 0.2).vertices), b = boxOf(imported.vertices), size = Math.hypot(b[3]! - b[0]!, b[4]! - b[1]!, b[5]! - b[2]!);
  if (![0, 1, 2].every((i) => Math.abs(a[i + 3]! - a[i]! - (b[i + 3]! - b[i]!)) <= APART * size)) return "apart";
  const at: V3 = [r.frame.o[0] + (b[0]! + b[3]! - a[0]! - a[3]!) / 2, r.frame.o[1] + (b[1]! + b[4]! - a[1]! - a[4]!) / 2, r.frame.o[2] + b[2]! - a[2]!];
  const sized = grown({ ...r, frame: { ...r.frame, o: at } }, place.k) as Extract<Recipe, { kind: "revolve" | "prism" }>; // (the lengths as the later steps left them)
  const o = place.move(at), dir = (d: V3): V3 => { const q = place.move([at[0] + d[0], at[1] + d[1], at[2] + d[2]]); return [(q[0] - o[0]) / place.k, (q[1] - o[1]) / place.k, (q[2] - o[2]) / place.k]; };
  return { ...sized, frame: { o, x: dir(r.frame.x), y: dir(r.frame.y), z: dir(r.frame.z) } };
}

/** One of the video's plans as a plan of Make CAD, or a word for why it makes no row. `mesh`: the mesh as Make CAD measures it (where the body stands), made ready; `imported`: as the file had it. */
export function videoPlan(given: VideoFile["plans"][number], imported: Mesh, mesh: Prepared, place: Placing, knobs: Knobs): Plan | string {
  try {
    const recipe = laid(given.recipe, imported, place);
    if (typeof recipe === "string") return recipe;
    // (the recipe's own skin is what its snaps are held to: they may move it at most `within` from what the video gave)
    const own = prepared(tessellate(recipe));
    const within = knobs.within >= 0 ? knobs.within : Math.max(0.3, 0.004 * mesh.size);
    const made = perfect(recipe, own, resolved(own, { ...knobs, within }));
    if (faultOf(made.recipe)) return "perfected";
    const fit = fitOf(mesh, prepared(tessellate(made.recipe)), within);
    return { level: levelOf(made.recipe), recipe: made.recipe, fit, snaps: made.snaps, notes: given.notes.includes("inside-guessed") ? ["inside-guessed"] : [], from: "video", misfit: Math.max(given.misfit.model_to_seen, given.misfit.seen_to_model) };
  } catch { return "failed"; }
}
