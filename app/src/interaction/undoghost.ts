// What an undo or a redo changed, so it can be seen and said (`in_2670`): undo and redo always walk the history, and some steps change nothing that is drawn (a sketch's plane, a figure hidden by its body). The
// parts an undo took away are drawn once more, red, fading out (as the bubbles of a deleted constraint are); the message says what was undone. Pure: scenes in, words and polylines out.
import { t } from "../shared/i18n.ts";
import type { Scene, Step } from "../operation/scene.ts";
import type { Part } from "../operation/part.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Ref } from "../shared/ref.ts";
import { add, scale, cross, normalize, sub } from "../math/vec.ts";

const ring = (c: Vec3, r: number, n: Vec3): Vec3[] => {
  const nn = normalize(n);
  const a = Math.abs(nn[0]) < 0.9 ? ([1, 0, 0] as Vec3) : ([0, 1, 0] as Vec3);
  const u = normalize(cross(nn, a)), v = cross(nn, u);
  return Array.from({ length: 49 }, (_, i) => { const t = (i / 48) * 2 * Math.PI; return add(c, add(scale(u, r * Math.cos(t)), scale(v, r * Math.sin(t)))) as Vec3; });
};

/** The polylines that stand for the parts `before` has and `after` has not: lines and arcs as straight ends, circles, the outline of a plane, the box of a body, a corner as a small cross. */
export function goneLines(before: Scene, after: Scene): Vec3[][] {
  const out: Vec3[][] = [];
  const at = (r: string | undefined): Vec3 | null => { const q = r ? before.parts[r as never] : undefined; return q?.kind === "corner" ? q.at : null; };
  for (const p of Object.values(before.parts) as Part[]) {
    if (p.ref in after.parts || out.length > 400) continue;
    if (p.kind === "line" && p.origin === "drawn" && !p.derived) { const [a, b] = [at(p.a), at(p.b)]; if (a && b) out.push([a, b]); }
    else if (p.kind === "circle" && p.origin === "drawn" && !p.derived) {
      const c = at(p.center), pl = p.plane ? before.parts[p.plane] : undefined;
      if (c && pl?.kind === "plane") out.push(ring(c, p.radius, cross(pl.u, pl.v)));
    } else if (p.kind === "plane" && p.origin === "drawn") {
      if (carried(p.ref, before, after)) continue;
      const e = p.extent ?? 20, [u, v] = [scale(p.u, e), scale(p.v, e)];
      out.push([p.at, add(p.at, u), add(add(p.at, u), v), add(p.at, v), p.at] as Vec3[]);
    }
    else if (p.kind === "corner" && p.origin === "drawn" && !p.derived && !Object.values(before.parts).some((q) => q.kind === "line" && (q.a === p.ref || q.b === p.ref))) {
      const d = 0.8; out.push([sub(p.at, [d, 0, 0]) as Vec3, add(p.at, [d, 0, 0]) as Vec3], [sub(p.at, [0, d, 0]) as Vec3, add(p.at, [0, d, 0]) as Vec3]);
    }
  }
  return out;
}

/** A plane made only to carry a moved figure (a move on a shared plane gives the figure a new one): some drawn part on it is in the other scene too, on another plane (`in_2854`: undoing a move read "1 plane" and flashed a red plane box). */
function carried(ref: string, a: Scene, b: Scene): boolean {
  return (Object.values(a.parts) as Part[]).some((q) => q.origin === "drawn" && (q as { plane?: string }).plane === ref && !!b.parts[q.ref] && (b.parts[q.ref] as { plane?: string }).plane !== ref);
}
/** The bodies `before` has and `after` has not, by their ids (a lone body is named apart from one of several, so the refs of the same body differ: it is not gone): drawn as themselves, red and fading, not as a box (`in_2855`). */
export function goneBodies(before: Scene, after: Scene): string[] {
  const idOf = (p: Part): string => (p as { id?: string }).id ?? p.ref;
  const ids = new Set((Object.values(after.parts) as Part[]).filter((q) => q.kind === "body").map(idOf));
  return (Object.values(before.parts) as Part[]).filter((p) => p.kind === "body" && !ids.has(idOf(p))).map((p) => p.ref);
}

type Thing = "step" | "line" | "circle" | "plane" | "point" | "mate" | "dimension" | "constraint";
/** A count of things, each thing's one and many a text of its own (a language does not form its plural by adding a letter). */
const plural = (n: number, w: Thing): string => {
  switch (w) {
    case "step": return n === 1 ? t("1 step") : t("{0} steps", n);
    case "line": return n === 1 ? t("1 line") : t("{0} lines", n);
    case "circle": return n === 1 ? t("1 circle") : t("{0} circles", n);
    case "plane": return n === 1 ? t("1 plane") : t("{0} planes", n);
    case "point": return n === 1 ? t("1 point") : t("{0} points", n);
    case "mate": return n === 1 ? t("1 mate") : t("{0} mates", n);
    case "dimension": return n === 1 ? t("1 dimension") : t("{0} dimensions", n);
    case "constraint": return n === 1 ? t("1 constraint") : t("{0} constraints", n);
  }
};
/** What changed, in words: the steps that were taken away or put back by their names, else the drawn things. */
export function changeWords(before: Scene, after: Scene, label: (st: Step) => string, undoing: boolean): string {
  const [gone, came] = undoing ? [before, after] : [after, before]; // (gone: the scene that has more)
  const ids = new Set(came.steps.map((s) => s.id));
  const steps = gone.steps.filter((s) => !ids.has(s.id));
  if (steps.length) return steps.length <= 3 ? [...new Set(steps.map(label))].join(", ") : `${plural(steps.length, "step")}`; // (the steps of one alignment share a name: said once, `in_2689`, `multi-refusal-and-undo-wording`)
  // the steps a delete took out, put back by its undo (or taken out again by its redo): a body deleted with its copies read "a change" (same finding)
  const gids = new Set(gone.steps.map((s) => s.id)),
    backSteps = came.steps.filter((s) => !gids.has(s.id));
  if (backSteps.length) return `deleting ${backSteps.length <= 3 ? [...new Set(backSteps.map(label))].join(", ") : plural(backSteps.length, "step")}`;
  // a sketch or a gear put on another face (Pick again, `toFace`): it was said as "a move"
  const faceOf = (sc: Scene, p: Part): string | undefined => { const pl = p.plane ? (sc.parts[p.plane] ?? sc.parts[sc.planeAlias?.[p.plane] ?? ("" as Ref)]) : undefined; return pl?.kind === "plane" && pl.face ? JSON.stringify([pl.face, pl.faceCuts ?? null]) : undefined; };
  if ((Object.values(gone.parts) as Part[]).some((p) => { const q = came.parts[p.ref]; if (p.origin !== "drawn" || p.kind !== "corner" || !q || q.kind !== "corner") return false; const a = faceOf(gone, p), b = faceOf(came, q); return !!a && !!b && a !== b; })) return "choosing a face";
  const kinds = new Map<Thing, number>();
  for (const p of Object.values(gone.parts) as Part[]) {
    if (p.ref in came.parts || p.origin !== "drawn" || (p.kind === "plane" && carried(p.ref, gone, came)) || (p.kind !== "line" && p.kind !== "circle" && p.kind !== "plane" && p.kind !== "corner") || (p as { derived?: boolean }).derived) continue;
    const w: Thing = p.kind === "plane" ? "plane" : p.kind === "corner" ? "point" : (p.kind as "line" | "circle");
    kinds.set(w, (kinds.get(w) ?? 0) + 1);
  }
  if (kinds.size) return [...kinds].map(([w, n]) => plural(n, w)).join(", ");
  // what changes nothing that is drawn is named too (`in_2689`, `change-undo-words-and-empty-undos`: a locked dimension, a number set, a rename, a parameter all read "a change", a third of the undos of a part)
  const words = (ws: readonly Thing[]): string => { const m = new Map<Thing, number>(); for (const w of ws) m.set(w, (m.get(w) ?? 0) + 1); return [...m].map(([w, n]) => plural(n, w)).join(", "); };
  const back = (Object.values(came.parts) as Part[]).filter((p) => !(p.ref in gone.parts) && p.origin === "drawn" && !(p.kind === "plane" && carried(p.ref, came, gone)) && (p.kind === "line" || p.kind === "circle" || p.kind === "plane" || p.kind === "corner") && !(p as { derived?: boolean }).derived);
  if (back.length) return `deleting ${words(back.map((p): Thing => (p.kind === "plane" ? "plane" : p.kind === "corner" ? "point" : (p.kind as "line" | "circle"))))}`; // (a delete taken back, or done again)
  const relWord = (r: Scene["relations"][number]): Thing => (r.kind === "mate" ? "mate" : r.value !== undefined ? "dimension" : "constraint");
  const [has, had] = [new Map(gone.relations.map((r) => [r.id, r])), new Map(came.relations.map((r) => [r.id, r]))];
  const more = gone.relations.filter((r) => !had.has(r.id)), less = came.relations.filter((r) => !has.has(r.id));
  if (more.length) return words(more.map(relWord));
  if (less.length) return `deleting ${words(less.map(relWord))}`;
  const set = gone.relations.filter((r) => { const q = had.get(r.id); return !!q && q !== r && (q.value !== r.value || q.locked !== r.locked); });
  if (set.length) return set.some((r) => had.get(r.id)!.value !== r.value) ? (set.length === 1 ? "the number of a dimension" : `the numbers of ${set.length} dimensions`) : set.length === 1 ? "the lock of a dimension" : `the locks of ${set.length} dimensions`;
  const changed = gone.steps.filter((s) => { const q = came.steps.find((x) => x.id === s.id); return !!q && q !== s && JSON.stringify([q.params, q.links ?? null]) !== JSON.stringify([s.params, s.links ?? null]); });
  if (changed.length) return changed.length <= 3 ? changed.map((s) => `a change to ${label(s)}`).join(", ") : `changes to ${changed.length} steps`;
  const text = (x: unknown): string => { const t = JSON.stringify(x ?? null); return t === "{}" || t === "[]" ? "null" : t; }; // (none and empty are the same)
  const differ = (a: unknown, b: unknown): boolean => a !== b && text(a) !== text(b);
  if (differ(gone.names, came.names)) return "a rename";
  if (differ(gone.kept, came.kept)) return "keeping a choice";
  if (differ(gone.parameters, came.parameters)) return "a change to a parameter";
  if (differ(gone.hiddenBodies, came.hiddenBodies) || differ(gone.sketchEyes, came.sketchEyes)) return "showing or hiding";
  if ((Object.values(gone.parts) as Part[]).some((p) => { const q = came.parts[p.ref]; return !!q && q !== p && p.origin === "drawn" && p.kind === "corner" && q.kind === "corner" && differ(p.at, q.at); })) return "a move";
  if ((Object.values(gone.parts) as Part[]).some((p) => { const q = came.parts[p.ref]; return !!q && q !== p && p.origin === "drawn" && ((p.kind === "corner" && q.kind === "corner" && differ(p.at, q.at)) || (p.kind === "circle" && q.kind === "circle" && p.radius !== q.radius)); })) return "a change to the drawing";
  return "a change";
}
