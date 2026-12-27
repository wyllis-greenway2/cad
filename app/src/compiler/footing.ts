// What a step remembers of how its figures stood on the body when it was made (`footing`), and what is said when a later edit leaves a figure partly over nothing. The kernel says how each figure stands now
// (`footing` in `interpreter.mjs`, where the characters are told); here it is set against the record. Each figure is known by what is drawn, where it lies on its plane: a
// figure drawn anew or moved in its sketch is a new one, recorded as it stands and nothing said.
import type { KernelGraph } from "./kernel/adapter.ts";
import { markOf } from "./keptchoice.ts";

export const PART_OVER_NOTHING = "part of the sketch of this step is over nothing now: check it";
export const ONE_CUTS_NOTHING = "one shape of this step cuts nothing now: check it";
export const COPY_OVER_NOTHING = "a copy of this repeat is partly over nothing now: check it";
export const ADDS_NOTHING = "this step adds nothing to the body now: check it";
export const STARTS_INSIDE = "the sketch of this cut is inside the body now, not on its face: check it";

type Sketch = { id: string; shape?: string; frame?: { origin: number[]; xDir: number[]; normal: number[] }; points?: number[][]; mids?: (number[] | null)[]; at?: number[]; radius?: unknown; w?: unknown; d?: unknown; r?: unknown };
type Figure = { profile: string; holes?: string[]; back?: boolean };
type Op = Sketch & { type?: string; profile?: string; holes?: string[]; also?: Figure[]; sections?: Figure[] };

/** The points of a sketch in the world, with what is along the plane's normal left out (a face pulled or pushed takes its sketch along that way and nothing else changes), as sorted text. */
function drawn(sk: Sketch): string {
  const f = sk.frame;
  if (!f) return JSON.stringify([sk.shape, sk.points, sk.at, sk.radius]);
  const [o, x, n] = [f.origin, f.xDir, f.normal];
  const y = [n[1]! * x[2]! - n[2]! * x[1]!, n[2]! * x[0]! - n[0]! * x[2]!, n[0]! * x[1]! - n[1]! * x[0]!];
  const at = (q: number[]): string => {
    const w = [0, 1, 2].map((i) => o[i]! + q[0]! * x[i]! + q[1]! * y[i]!);
    const off = w[0]! * n[0]! + w[1]! * n[1]! + w[2]! * n[2]!;
    return w.map((v, i) => Math.round((v - off * n[i]!) * 100) / 100 + 0).join(" ");
  };
  const all = [...(sk.points ?? []), ...(sk.mids ?? []).filter((q): q is number[] => !!q), ...(sk.at ? [sk.at] : [])];
  return JSON.stringify([sk.shape, all.map(at).sort(), sk.radius, sk.w, sk.d, sk.r]);
}

/** Entries kept of figures that are not drawn now: undo brings a figure back, and what it was when made with it. */
const KEPT_OLD = 24;

/** The figures of an op in the order the kernel's `footing` says how they stand: of a loft its sections, else the figure and those made with it. */
const figuresOf = (op: Op): Figure[] => op.sections ?? (op.profile ? [{ profile: op.profile, holes: op.holes ?? [] }, ...(op.also ?? []).filter((f) => !f.back)] : []);
// The kernel's characters: `1` on a face of the body, `f` on it and running to its edge; `n`, `g` the same for a cut drawn inside the body, on no face; `0`, `x`, `i`, `e` (`interpreter.mjs`, `footing`).
// The record keeps `s` and `t` for `1` and `f`, so that a cut known to have been on a face is told from one that may have been drawn inside (a record of before says `1` or `f` for both).
const RECORDED: Record<string, string> = { "1": "s", f: "t" };
const WHOLE = new Set(["1", "s", "n"]), ON = new Set(["1", "f", "s", "t", "n", "g"]);

/**
 * What to say of a step (`said`, null for nothing), what it is to remember (`record`), and, when something is said, what "Keep it" writes in its place (`kept`: the figures as they stand now), from how the kernel
 * finds its figures (`made`: each op the step is made by, a repeat's copies each their own, with what the kernel says of it) and what it remembered (`had`, the step's `footing`).
 * `repeat`: for a repeat, its numbers: copies are recorded anew when they change (a copy stands on what the copies before it made).
 */
export function judgeFooting(graph: KernelGraph, made: { id: string; foot: string }[], had: unknown, repeat?: string): { said: string | null; record: string; kept?: string } {
  const ops = graph.ops as unknown as Op[];
  const figs: { fig: Figure; state: string; of: number; loft: boolean; key: string }[] = [];
  for (const m of made) {
    const op = ops.find((o) => o.id === m.id);
    if (!op) continue;
    const all = figuresOf(op);
    // (copies that differ only along the normal, and the sections of a loft of one shape, are drawn alike: each is kept by which copy or section it is)
    all.forEach((fig, i) => figs.push({ fig, state: m.foot[i] ?? "-", of: all.length, loft: !!op.sections, key: `${repeat !== undefined ? repeat + m.id : ""}${op.sections ? `#${i}` : ""}` }));
  }
  if (!figs.length) return { said: null, record: "" };
  const old = new Map(String(had ?? "").split(",").filter(Boolean).map((e) => e.split("=") as [string, string]));
  let said: string | null = null;
  const record: string[] = [], standing: string[] = [], drawnNow = new Set<string>();
  for (const { fig: f, state, of, loft, key } of figs) {
    const sig = markOf([f.profile, ...(f.holes ?? [])].map((s) => { const sk = ops.find((o) => o.id === s); return sk ? drawn(sk) : ""; }).join() + key);
    const was = old.get(sig);
    drawnNow.add(sig);
    const on = was !== undefined && ON.has(was), off = state === "0" || state === "x";
    const buried = (was === "s" || was === "t") && (state === "n" || state === "g"), embedded = !!was && WHOLE.has(was) && state === "e";
    const whole = repeat !== undefined ? COPY_OVER_NOTHING : PART_OVER_NOTHING;
    // (`x` of one figure among several is said of a cut alone: an added figure that meets nothing stands apart, which is said in its own words. A figure drawn partly over nothing that now cuts nothing at all too)
    if (state === "x" && of > 1 && !loft && (on || was === "0")) said = ONE_CUTS_NOTHING;
    else if (was && WHOLE.has(was) && off) said ??= whole;
    else if (embedded) said ??= ADDS_NOTHING;
    else if (buried) said ??= STARTS_INSIDE;
    // (`k`: was on the body and is not, which the person kept: on the body again, it is watched again)
    const back = was === "k" && ON.has(state);
    if (was ?? state !== "-") record.push(`${sig}=${back ? RECORDED[state] ?? state : was ?? RECORDED[state] ?? state}`);
    const lost = (on && off) || (state === "x" && was === "0" && of > 1) || buried || embedded;
    const stands = lost ? "k" : state === "-" || (was === "k" && !back) ? was : RECORDED[state] ?? state;
    if (stands !== undefined) standing.push(`${sig}=${stands}`);
  }
  const others = [...old].filter(([sig]) => !drawnNow.has(sig)).slice(-KEPT_OLD).map(([sig, v]) => `${sig}=${v}`);
  return { said, record: [...others, ...record].join(","), ...(said ? { kept: [...others, ...standing].join(",") } : {}) };
}
