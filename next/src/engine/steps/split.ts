// Split (`dec_split_step`): a copy of a body cut into pieces by flat planes, standing beside the body it copies, which is left as it is. The step holds the list of cuts and only builds what
// the list says (`dec_splitter_auto_and_manual`): choosing where to cut is never done here. Every piece is a body of its own; its faces are named from the face of the source they are a part
// of and the number of the piece, and a face a cut made from the cut and the number of the piece. Pieces are numbered the plus side of a cut first, then by size.
import type { RV3 } from "../../geometry/vec.ts";
import { type Id, mint, piece, idKey } from "../kernel/id.ts";
import * as K from "../kernel/kernel.ts";
import { Body, type BodyRec, type FaceRec, bodyOf } from "../kernel/lineage.ts";
import { recombine, viewOf } from "./scope.ts";
import { checked, kinds, meta, needBody, num } from "./steps.ts";

/** one cut: a flat plane, by a point on it and its normal; `id` names the faces it makes */
export interface Cut {
  id: string;
  point: RV3;
  normal: RV3;
}
export interface SplitParams {
  body?: Id;
  cuts: Cut[];
  /** the room between the pieces, and between them and the body they copy (mm) */ gap: number;
}

/** a piece while it is being cut: its solid, the faces of it that come from the source (the others are cuts'), and where it will be put */
interface Part {
  solid: K.Solid;
  from: { h: K.FaceH; id: Id }[];
  made: { h: K.FaceH; cut: string }[];
  away: RV3;
}

/** the parts one side of a cut made of a part: each solid on it, the biggest first, with the names of the faces it has */
function sideOf(of: Part, m: K.Made, cut: string, away: RV3): Part[] {
  const solids = K.solidsOf(m.solid)
    .map((solid) => ({ solid, volume: K.volume(solid) }))
    .sort((a, b) => b.volume - a.volume);
  return solids.map(({ solid }) => {
    const faces = solid.faces(),
      taken = new Set<K.FaceH>(),
      carry = <T extends { h: K.FaceH }>(list: readonly T[]): T[] =>
        list.flatMap((r) => {
          if (m.report.deleted(r.h)) return [];
          const mods = m.report.modified(r.h);
          return (mods.length ? mods : [r.h]).flatMap((h) => {
            const f = faces.find((x) => !taken.has(x) && K.sameFace(x, h));
            if (!f) return [];
            taken.add(f);
            return [{ ...r, h: f }];
          });
        });
    const from = carry(of.from),
      made = carry(of.made);
    for (const h of faces) if (!taken.has(h)) made.push({ h, cut });
    return { solid, from, made, away };
  });
}

/** every part a plane crosses becomes the parts on its two sides, moved apart along the normal; a part the plane misses stays */
function cutParts(parts: Part[], c: Cut, gap: number): { parts: Part[]; crossed: number } {
  const len = Math.hypot(...c.normal);
  if (!(len > 0)) throw new Error("a cut needs a plane: its normal has no length");
  const n = c.normal.map((v) => v / len) as unknown as RV3,
    by = (at: RV3, d: number): RV3 => [at[0] + n[0] * d, at[1] + n[1] * d, at[2] + n[2] * d];
  let crossed = 0;
  const out = parts.flatMap((part) => {
    const { plus, minus } = K.slice(part.solid, c.point, n),
      a = sideOf(part, plus, c.id, by(part.away, gap / 2)),
      b = sideOf(part, minus, c.id, by(part.away, -gap / 2));
    plus.solid.release();
    minus.solid.release();
    if (!a.length || !b.length) {
      for (const x of [...a, ...b]) x.solid.release();
      return [part];
    }
    crossed++;
    return [...a, ...b];
  });
  return { parts: out, crossed };
}

/** how far to the side the copy stands: along X or Y (whichever the first cut is least along), by the body's length that way and the gap */
function beside(rec: BodyRec, cuts: readonly Cut[], gap: number): RV3 {
  const n = cuts[0]!.normal,
    axis = Math.abs(n[0]) <= Math.abs(n[1]) ? 0 : 1,
    facts = rec.faces.map((f) => K.facts(f.h)),
    size = Math.max(...facts.map((f) => f.hi[axis]!)) - Math.min(...facts.map((f) => f.lo[axis]!)),
    out: [number, number, number] = [0, 0, 0];
  out[axis] = size + gap;
  return out;
}

/** the names of a piece's faces: two faces that would have one name (a face cut into two on one piece) are told apart */
function named(part: Part, step: string, n: number): { faces: Omit<FaceRec, "h">[]; handles: K.FaceH[] } {
  const seen = new Map<string, number>(),
    once = (id: Id): Id => {
      const k = seen.get(idKey(id)) ?? 0;
      seen.set(idKey(id), k + 1);
      return k ? piece(id, k) : id;
    },
    byPlace = (a: { h: K.FaceH }, b: { h: K.FaceH }) => {
      const p = K.facts(a.h).ce,
        q = K.facts(b.h).ce;
      return p[0] - q[0] || p[1] - q[1] || p[2] - q[2];
    },
    all = [
      ...[...part.from].sort(byPlace).map((f) => ({ h: f.h, id: once(mint(step, "piece", f.id, n)) })),
      ...[...part.made].sort(byPlace).map((f) => ({ h: f.h, id: once(mint(step, "cutface", f.cut, n)) })),
    ];
  return { faces: all.map((f) => ({ id: f.id, alias: [], defect: false })), handles: all.map((f) => f.h) };
}

kinds["split"] = {
  outputs: "body",
  run: (inputs, ctx) => {
    const scene = needBody(inputs[0]),
      p = ctx.step.params as unknown as SplitParams,
      gap = num(ctx.step.params, "gap");
    if (!Array.isArray(p.cuts) || !p.cuts.length) throw new Error("a split needs a cut");
    if (!p.body && scene.bodies.length !== 1)
      throw new Error(`there are ${scene.bodies.length} bodies: say which one to split`);
    const rec = p.body ? bodyOf(scene, p.body) : scene.bodies[0]!,
      view = viewOf(scene, [rec]);
    let parts: Part[] = [
      { solid: view.solid, from: rec.faces.map((f) => ({ h: f.h, id: f.id })), made: [], away: [0, 0, 0] },
    ];
    for (const c of p.cuts) {
      const r = cutParts(parts, c, gap);
      if (!r.crossed) throw new Error("the cut does not cross the body: it splits nothing");
      for (const old of parts) if (old.solid !== view.solid && !r.parts.includes(old)) old.solid.release();
      parts = r.parts;
    }
    const aside = beside(rec, p.cuts, gap),
      recs: FaceRec[] = [],
      bodies: BodyRec[] = [],
      solids: K.Solid[] = [];
    parts.forEach((part, n) => {
      const by: RV3 = [aside[0] + part.away[0], aside[1] + part.away[1], aside[2] + part.away[2]],
        moved = K.move(part.solid, by),
        names = named(part, ctx.step.id, n),
        faces: FaceRec[] = names.faces.map((f, i) => {
          const mods = moved.report.modified(names.handles[i]!);
          if (mods.length !== 1) throw new Error(`a face of piece ${n + 1} was lost when it was set beside the body`);
          return { ...f, h: mods[0]! };
        });
      solids.push(moved.solid);
      recs.push(...faces);
      bodies.push({ id: mint(ctx.step.id, "body", rec.id, n), alias: [], faces });
    });
    const copies = new Body(K.compoundOf(solids), recs, [], new Set(), bodies),
      out = recombine(
        copies,
        scene.bodies.map((r) => ({ scene, rec: r })),
      );
    copies.release();
    for (const x of solids) x.release();
    for (const x of parts) x.solid.release();
    view.solid.release();
    return checked(out, "the split");
  },
};
meta("split", { scope: (p) => p.body ?? null });
