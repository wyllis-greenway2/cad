// The guided flow's logic (throwaway): a measured trace, what the evidence rule found, and what the person said, made into one drawing.
// The person's word is kept by place on the photo, so it holds when the picture is traced again.
import * as T from "../../app/src/compiler/phototrace.mjs";
import { judge } from "../scan-judge/judge.mjs";

const hyp = Math.hypot;
const copy = (v) => JSON.parse(JSON.stringify(v));

export function trace(photo, click) {
  const traced = T.run({ planes: T.blur(photo.data, photo.w, photo.h), w: photo.w, h: photo.h, widthMm: 100, click });
  if (!traced) return null;
  // the way back from the drawing (mm) to the photo (pixels)
  const o = traced.toSketch([0, 0]), x = traced.toSketch([1, 0]), y = traced.toSketch([0, 1]);
  const a = x[0] - o[0], b = y[0] - o[0], c = x[1] - o[1], d = y[1] - o[1], det = a * d - b * c;
  traced.onPhoto = ([px, py]) => [(d * (px - o[0]) - b * (py - o[1])) / det, (a * (py - o[1]) - c * (px - o[0])) / det];
  traced.features = new Map();
  traced.shapes.forEach((f, l) => (f.circle ? [f.circle] : f.prims).forEach((pr, i) => {
    const at = pr.k === "circle" ? pr.c : pr.pts[pr.pts.length >> 1];
    traced.features.set(`${l}:${i}`, { id: `${l}:${i}`, l, i, kind: pr.k === "line" ? "line" : "round", whole: pr.k === "circle", pr, place: traced.onPhoto(at) });
  }));
  return traced;
}

/** The feature of this trace at a place the person pointed at before. */
export function featureAt(traced, spot) {
  let best = null, far = 14;
  for (const f of traced.features.values()) {
    if (f.kind !== spot.kind) continue;
    const d = hyp(f.place[0] - spot.at[0], f.place[1] - spot.at[1]);
    if (d < far) { far = d; best = f.id; }
  }
  return best;
}
export const spotOf = (traced, id) => ({ kind: traced.features.get(id).kind, at: traced.features.get(id).place });

const keyOf = (kind, ids) => `${kind}|${[...ids].sort().join(",")}`;

function merged(groups) { // groups of ids that share a member are one group
  let out = [];
  for (const g of groups) {
    const set = new Set(g);
    out = out.filter((other) => {
      if (![...other].some((id) => set.has(id))) return true;
      for (const id of other) set.add(id);
      return false;
    });
    out.push(set);
  }
  return out;
}

/**
 * `level`: 0 nothing applied, 2.5 careful, 4 bold. `said`: {type, spots, value?, what?} in the order said.
 * Types: same (what: radius|column|row), square, straight, circle, keep, size (value: diameter, mm of the 100 mm trace),
 * drop (what: kind), no (what: kind, a question refused).
 */
export function solve(traced, level, said) {
  const { shapes, tol, features } = traced;
  const idsOf = (s) => s.spots.map((spot) => featureAt(traced, spot)).filter(Boolean);
  const kept = new Set(said.filter((s) => s.type === "keep").flatMap(idsOf));
  const dropped = said.filter((s) => s.type === "drop").map((s) => ({ what: s.what, ids: new Set(idsOf(s)) }));
  const refused = new Set(said.filter((s) => s.type === "no").map((s) => keyOf(s.what, idsOf(s))));
  const look = (k) => { const found = []; if (k) judge(shapes, tol, k, found); return found; };
  const trim = (list) => list.map((f) => ({ ...f, ids: f.ids.filter((id) => !kept.has(id)), parts: f.parts?.filter((p) => !kept.has(p.id)) }))
    .filter((f) => f.ids.length && (f.kind === "square" || f.kind === "inset" || f.ids.length > 1))
    .filter((f) => !dropped.some((d) => d.what === f.kind && f.ids.filter((id) => d.ids.has(id)).length >= (f.kind === "square" || f.kind === "inset" ? 1 : 2)));
  const sure = trim(look(level));
  const forced = said.flatMap((s) => (s.type === "same" ? [{ kind: s.what, ids: idsOf(s), mine: true }]
    : s.type === "square" ? idsOf(s).map((id) => ({ kind: "square", ids: [id], mine: true }))
      : s.type === "yes-inset" ? [{ kind: "inset", ids: idsOf(s), parts: s.parts.map((p) => ({ ...p, id: featureAt(traced, p.spot) })).filter((p) => p.id), value: s.value, mine: true }] : []));
  const active = [...sure, ...forced];

  const S = copy(shapes);
  const prim = (id) => { const [l, i] = id.split(":").map(Number); return S[l].circle ?? S[l].prims[i]; };
  const round = (id) => features.get(id)?.kind === "round";
  const sizes = new Map(said.filter((s) => s.type === "size").flatMap((s) => idsOf(s).map((id) => [id, s.value])));
  const radiused = new Set();
  const groups = [];

  for (const set of merged(active.filter((f) => f.kind === "radius").map((f) => f.ids.filter(round)).filter((g) => g.length > 1))) {
    const ids = [...set], typed = ids.map((id) => sizes.get(id)).filter((v) => v !== undefined);
    const weight = ids.map((id) => Math.abs(prim(id).sweep));
    const r = typed.length ? typed[typed.length - 1] / 2 : ids.reduce((t, id, n) => t + prim(id).r * weight[n], 0) / weight.reduce((a, b) => a + b, 0);
    for (const id of ids) { Object.assign(prim(id), { r, set: true }); radiused.add(id); }
    groups.push({ kind: "radius", ids, r });
  }
  for (const [id, d] of sizes) if (round(id) && !radiused.has(id)) { Object.assign(prim(id), { r: d / 2, set: true }); radiused.add(id); }
  for (const [kind, axis] of [["column", 0], ["row", 1]]) {
    for (const set of merged(active.filter((f) => f.kind === kind).map((f) => f.ids.filter(round)).filter((g) => g.length > 1))) {
      const ids = [...set], v = ids.reduce((t, id) => t + prim(id).c[axis], 0) / ids.length;
      for (const id of ids) { const p = prim(id); p.c = [...p.c]; p.c[axis] = v; p.set = true; }
      groups.push({ kind, ids });
    }
  }
  for (const f of active.filter((f) => f.kind === "inset" && f.parts?.length)) {
    for (const part of f.parts) { const p = prim(part.id), axis = part.axis === "x" ? 0 : 1; p.c = [...p.c]; p.c[axis] = part.near + part.sign * f.value; p.set = true; }
    groups.push({ kind: "inset", ids: f.ids, value: f.value });
  }
  const square = [...new Set(active.filter((f) => f.kind === "square").flatMap((f) => f.ids))].filter((id) => features.get(id)?.kind === "line");
  if (square.length) groups.push({ kind: "square", ids: square });

  const ops = [];
  if (square.length) ops.push({ type: "square", ids: square });
  for (const s of said) if (s.type === "straight" || s.type === "circle") ops.push({ type: s.type, ids: idsOf(s).filter((id) => s.type === "straight" || round(id)) });
  const pairs = [];
  for (const id of radiused) { // a join is kept smooth only where the trace already nearly is
    const { l, i, whole } = features.get(id), list = shapes[l].prims;
    if (whole) continue;
    const pr = list[i];
    for (const [j, end] of [[(i - 1 + list.length) % list.length, 0], [(i + 1) % list.length, 1]]) {
      if (list[j].k !== "line") continue;
      const join = pr.pts[end ? pr.pts.length - 1 : 0], out = [join[0] - pr.c[0], join[1] - pr.c[1]];
      if (Math.abs(out[0] * list[j].dir[0] + out[1] * list[j].dir[1]) / (hyp(...out) || 1) < 0.35) pairs.push(end ? [id, `${l}:${j}`] : [`${l}:${j}`, id]);
    }
  }
  if (pairs.length) ops.push({ type: "tangent", ids: [...radiused], pairs });
  const pieces = T.build(S, ops, tol);

  // Questions: what a bolder look would add that is not already so.
  const already = (f) => (f.kind === "inset" ? groups.some((g) => g.kind === "inset" && f.ids.every((id) => g.ids.includes(id)))
    : groups.some((g) => g.kind === f.kind && f.ids.every((id) => g.ids.includes(id))));
  const seen = new Set();
  const questions = trim(look(level === 0 ? 2.5 : level < 4 ? 4 : 6)).filter((f) => {
    const key = keyOf(f.kind, f.ids);
    if (already(f) || refused.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // the longest distance across the drawing: what the typed length is matched to (the trace is turned, so "width" would not do)
  const around = pieces.filter((p) => p.k !== "seg").flatMap((p) => T.sample(p, 64)).concat(pieces.flatMap((p) => (p.k === "circle" ? [] : [p.p, p.q])));
  let span = 0;
  for (const a of around) for (const b of around) span = Math.max(span, hyp(a[0] - b[0], a[1] - b[1]));
  return { pieces, groups, questions, span, sample: T.sample };
}
