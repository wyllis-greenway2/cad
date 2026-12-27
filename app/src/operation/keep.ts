// What "Keep it" records (`compiler/keptchoice.ts`): the marks of the answered doubts, and the flags of a guess by likeness (a projected curve, an anchor of a constraint) taken off what is as it was answered.
import type { Scene } from "./scene.ts";
import type { Command } from "./commands.ts";
import { curveNames } from "./projection.ts";
import { redescribed } from "./anchors.ts";

/** A curve, or an anchor without its flag, as text (its numbers to a hundred-thousandth: a replay may differ in the last places). */
export const asKept = (x: unknown): string => JSON.stringify(x, (k, v) => (k === "guessed" ? undefined : typeof v === "number" ? Math.round(v * 1e5) / 1e5 + 0 : v));

export function keepChoice(s: Scene, c: Extract<Command, { type: "keepChoice" }>): Scene {
  let out: Scene = Object.keys(c.marks).length ? { ...s, kept: { ...s.kept, ...c.marks } } : s;
  if (c.footing) out = { ...out, steps: out.steps.map((st) => (c.footing![st.id] === undefined ? st : { ...st, params: { ...st.params, footing: c.footing![st.id]! } })) };
  if (c.curves?.length && out.projections) {
    out = { ...out, projections: out.projections.map((r) => {
      const names = curveNames(r);
      const unsure = (r.unsure ?? []).filter((n) => !c.curves!.some((q) => q.id === r.id && q.name === n && q.was === asKept(r.curves[names.indexOf(n)])));
      if (unsure.length === (r.unsure ?? []).length) return r;
      const { unsure: _was, ...rest } = r;
      return unsure.length ? { ...rest, unsure } : rest;
    }) };
  }
  if (c.picks?.length && out.projections) out = { ...out, projections: out.projections.map((r) => (c.picks!.some((q) => q.id === r.id && q.guess === r.guess) ? { ...r, agreed: r.guess! } : r)) };
  if (c.anchors?.length) {
    out = { ...out, relations: out.relations.map((rel) => {
      let anchors = rel.anchors;
      for (const q of c.anchors!) {
        const a = anchors?.[q.ref];
        if (q.id !== rel.id || !a?.guessed || q.was !== asKept(a)) continue;
        const { guessed: _was, ...rest } = a;
        anchors = { ...anchors, [q.ref]: redescribed(s, q.ref, rest) };
      }
      return anchors === rel.anchors ? rel : { ...rel, anchors: anchors! };
    }) };
  }
  return out;
}
