// What only the kernel knows about where a hole of the Fastener tool sits (`dec_fastener_holes_follow_face`): the point a turn or a scale kept from the middle of its body was really made about, and where a face
// known by its lasting name stands as the hole's step sees it. Asked with the model's own graph and read from its answer; kept by the steps that come before, so that a lagging kernel (its answer comes later)
// is not asked for two graphs in turn for ever.
import type { Scene } from "../operation/scene.ts";
import { holeOfStep, screwOfStep } from "../operation/fasteners.ts";
import { hostsOf, factKey, asksKernel } from "../operation/holehost.ts";
import type { HostFacts, FaceFact } from "../operation/holehost.ts";
import type { KernelGraph, KernelResult } from "./kernel/adapter.ts";
import type { Vec3 } from "../math/vec.ts";

/** A model with no hole of the tool asks nothing. */
export const wantsFacts = (s: Scene): boolean => s.steps.some((st) => st.params.host !== undefined || st.params.into !== undefined || !!holeOfStep(st));

interface Wanted { pivot: { step: string; op: string }[]; face: { key: string; op: string; name: string; side?: string; cuts?: string[]; n?: [number, number, number] }[] }
function wanted(s: Scene, g: KernelGraph): Wanted {
  const at = new Map(g.ops.map((o) => [o.id, o]));
  const out: Wanted = { pivot: [], face: [] };
  for (const st of s.steps) {
    const op = at.get(`x_${st.id}`);
    if (!op) continue;
    if ((st.type === "rotate" || st.type === "scale") && st.params.rx !== undefined) out.pivot.push({ step: st.id, op: op.id });
    for (const h of hostsOf(st)) if (asksKernel(h) && typeof op.target === "string") out.face.push({ key: factKey(st.id, h), op: op.target, name: h.face!, ...(h.side && h.f ? { side: h.side, cuts: h.cuts ?? [], n: [h.f.n[0], h.f.n[1], h.f.n[2]] as [number, number, number] } : {}) });
  }
  return out;
}
export const probesOf = (s: Scene, g: KernelGraph): NonNullable<KernelGraph["probes"]> => wanted(s, g).face.map(({ key: _k, ...q }) => q);

/** The graph up to an op, without what the Fastener tool put in (which moves no face a hole is on): what a fact about that op depends on. */
function prefixes(s: Scene, g: KernelGraph): (op: string) => string {
  const tool = new Set(s.steps.filter((st) => st.params.host !== undefined || !!holeOfStep(st) || !!screwOfStep(st)).map((st) => `x_${st.id}`));
  const texts = new Map<string, string>();
  return (op) => {
    let t = texts.get(op);
    if (t === undefined) { const i = g.ops.findIndex((o) => o.id === op); texts.set(op, (t = JSON.stringify([g.params, g.ops.slice(0, i + 1).filter((o) => !tool.has(o.id))]))); }
    return t;
  };
}

const kept = new Map<string, Vec3 | FaceFact>();
const keep = (k: string, v: Vec3 | FaceFact): void => { kept.delete(k); kept.set(k, v); if (kept.size > 200) kept.delete(kept.keys().next().value!); };

/** What earlier answers said of the same steps. */
export function factsKept(s: Scene, g: KernelGraph): HostFacts {
  const w = wanted(s, g), text = prefixes(s, g);
  const pivots: Record<string, Vec3> = {}, faces: Record<string, FaceFact> = {};
  for (const q of w.pivot) { const v = kept.get(`p${text(q.op)}`); if (v) pivots[q.step] = v as Vec3; }
  for (const q of w.face) { const v = kept.get(`f${q.name}\u001f${q.side ?? ""}\u001f${text(q.op)}`); if (v) faces[q.key] = v as FaceFact; }
  return { pivots, faces };
}

/** What this answer says (the graph it is the answer to asked with `probesOf`). */
export function factsRead(s: Scene, g: KernelGraph, r: KernelResult): HostFacts {
  const w = wanted(s, g), text = prefixes(s, g);
  const pivots: Record<string, Vec3> = {}, faces: Record<string, FaceFact> = {};
  for (const q of w.pivot) {
    const p = r.ops.find((o) => o.id === q.op)?.pivot;
    if (p) keep(`p${text(q.op)}`, (pivots[q.step] = [p[0]!, p[1]!, p[2]!]));
  }
  for (const q of w.face) {
    const i = (g.probes ?? []).findIndex((x) => x.op === q.op && x.name === q.name && x.side === q.side), f = i < 0 ? null : r.probes?.[i];
    if (f) keep(`f${q.name}\u001f${q.side ?? ""}\u001f${text(q.op)}`, (faces[q.key] = f));
  }
  return { pivots, faces };
}
