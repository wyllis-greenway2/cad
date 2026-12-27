// "Keep it", beside Pick again: the person says the face, edge or piece a step (a sketch) took is the right one. What it took is recorded (`compiler/keptchoice.ts`), so the "?" goes and stays gone,
// as one command (undo brings it back). A step that could not be made has no "?" and is never touched.
import type { Ref } from "../shared/ref.ts";
import type { Command } from "../operation/commands.ts";
import { asKept } from "../operation/keep.ts";
import { curveNames, projectionsOf } from "../operation/projection.ts";
import { sketchesOfStep } from "../operation/ownership.ts";
import type { Session } from "./session.ts";
import { cutMates, doubtOf, type Panel, type PanelRow } from "./panels.ts";

/** The command that answers the doubt of the row `id` (a step, or `sk:` and a sketch), or null when there is nothing to answer. */
export function keepCommand(s: Session, id: string): Extract<Command, { type: "keepChoice" }> | null {
  const sc = s.history.scene, { doubts = {}, marks: now = {}, errors, skipped = {} } = s.outcome;
  const sketch = id.startsWith("sk:") ? id.slice(3) : null;
  const rows = sketch === null ? cutMates(sc, id) : [];
  if (rows.some((r) => errors[r] !== undefined || skipped[r] !== undefined)) return null; // (broken or left out: there is nothing made to keep)
  const sketches = new Set(sketch === null ? sc.steps.filter((x) => rows.includes(x.id)).flatMap((x) => sketchesOfStep(sc, x)) : [sketch]);
  // (a sketch's own doubt is answered from a step's row only when the row says all of it: never one the person was not shown)
  const all = (k: string): boolean => (doubts[k]?.split(". Also: ") ?? []).every((words) => doubts[id]?.includes(words));
  const keys = new Set([...rows, ...[...sketches].map((k) => `sk:${k}`).filter((k) => sketch !== null || all(k))]);
  // (a sketch's doubt is said on the steps made from it too: they are one question)
  if (sketch !== null) for (const st of sc.steps) if (sketchesOfStep(sc, st).includes(sketch) && doubts[st.id] !== undefined && doubts[st.id] === doubts[id]) keys.add(st.id);
  const marks = Object.fromEntries([...keys].flatMap((k) => (now[k] === undefined ? [] : [[k, now[k]!]])));
  const curves = projectionsOf(sc).flatMap((r) => (r.sketch && sketches.has(r.sketch) ? (r.unsure ?? []).map((n) => ({ id: r.id, name: n, was: asKept(r.curves[curveNames(r).indexOf(n)]) })) : []));
  const anchors = sc.relations.flatMap((rel) => {
    if (!rel.anchors || !rel.parts.some((q) => { const p = sc.parts[q]; return p?.origin === "drawn" && "sketch" in p && !!p.sketch && sketches.has(p.sketch); })) return [];
    return rel.parts.flatMap((q) => (rel.anchors![q]?.guessed ? [{ id: rel.id, ref: q as Ref, was: asKept(rel.anchors![q]) }] : []));
  });
  const picks = projectionsOf(sc).flatMap((r) => (r.sketch && sketches.has(r.sketch) && r.guess && r.guess !== r.agreed ? [{ id: r.id, guess: r.guess }] : []));
  const footing = Object.fromEntries([...keys].flatMap((k) => (s.outcome.footingKept?.[k] === undefined ? [] : [[k, s.outcome.footingKept[k]!]])));
  if (!Object.keys(marks).length && !curves.length && !anchors.length && !picks.length && !Object.keys(footing).length) return null;
  return { type: "keepChoice", marks, ...(Object.keys(footing).length ? { footing } : {}), ...(curves.length ? { curves } : {}), ...(anchors.length ? { anchors } : {}), ...(picks.length ? { picks } : {}) };
}

/** The rows with a "?" get the button. */
export function offerKeep(p: Panel | null, s: Session): Panel | null {
  if (!p || (p.kind !== "history" && p.kind !== "sketches")) return p;
  return { ...p, rows: p.rows.map((r): PanelRow => (r.unsure && doubtOf(s.history.scene, s.outcome.doubts, r.id) && keepCommand(s, r.id) ? { ...r, keep: true } : r)) };
}
