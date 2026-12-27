// What a step remembers of how its figures stood on the body when it was made (`footing`), and what is said when a later edit leaves a figure partly over nothing. The kernel says how each figure stands now
// (`footing` in `interpreter.mjs`, where the characters are told); here it is set against the record. Each figure is known by what is drawn, where it lies on its plane: a
// figure drawn anew or moved in its sketch is a new one, recorded as it stands and nothing said.
import type { KernelGraph } from "./kernel/adapter.ts";
import { markOf } from "./keptchoice.ts";

export const PART_OVER_NOTHING = "part of the sketch of this step is over nothing now: check it";
export const ONE_CUTS_NOTHING = "one shape of this step cuts nothing now: check it";

type Sketch = { id: string; shape?: string; frame?: { origin: number[]; xDir: number[]; normal: number[] }; points?: number[][]; mids?: (number[] | null)[]; at?: number[]; radius?: unknown; w?: unknown; d?: unknown; r?: unknown };
type Figure = { profile: string; holes?: string[]; back?: boolean };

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

/**
 * What to say of a step (`said`, null for nothing), what it is to remember (`record`), and, when something is said, what "Keep it" writes in its place (`kept`: the figures as they stand now), from how the kernel
 * finds its figures (`now`) and what it remembered (`had`, the step's `footing`).
 */
export function judgeFooting(graph: KernelGraph, id: string, now: string, had: unknown): { said: string | null; record: string; kept?: string } {
  const ops = graph.ops as unknown as (Sketch & { profile?: string; holes?: string[]; also?: Figure[] })[];
  const op = ops.find((o) => o.id === id);
  if (!op?.profile) return { said: null, record: "" };
  const figs: Figure[] = [{ profile: op.profile, holes: op.holes ?? [] }, ...(op.also ?? []).filter((f) => !f.back)];
  const old = new Map(String(had ?? "").split(",").filter(Boolean).map((e) => e.split("=") as [string, string]));
  let said: string | null = null;
  const record: string[] = [], standing: string[] = [], drawnNow = new Set<string>();
  figs.forEach((f, i) => {
    const sig = markOf([f.profile, ...(f.holes ?? [])].map((s) => { const sk = ops.find((o) => o.id === s); return sk ? drawn(sk) : ""; }).join());
    const state = now[i] ?? "-", was = old.get(sig);
    drawnNow.add(sig);
    // (`x` of one figure among several is said of a cut alone: an added figure that meets nothing stands apart, which is said in its own words)
    if (state === "x" && figs.length > 1 && (was === "1" || was === "f")) said = ONE_CUTS_NOTHING;
    else if (was === "1" && (state === "0" || state === "x")) said ??= PART_OVER_NOTHING;
    // (`k`: was on the body and is not, which the person kept: on the body again, it is watched again)
    const back = was === "k" && (state === "1" || state === "f");
    if (was ?? state !== "-") record.push(`${sig}=${back ? state : was ?? state}`);
    const lost = (was === "1" || was === "f") && (state === "0" || state === "x");
    const stands = lost ? "k" : state === "-" || (was === "k" && !back) ? was : state;
    if (stands !== undefined) standing.push(`${sig}=${stands}`);
  });
  const others = [...old].filter(([sig]) => !drawnNow.has(sig)).slice(-KEPT_OLD).map(([sig, v]) => `${sig}=${v}`);
  return { said, record: [...others, ...record].join(","), ...(said ? { kept: [...others, ...standing].join(",") } : {}) };
}
