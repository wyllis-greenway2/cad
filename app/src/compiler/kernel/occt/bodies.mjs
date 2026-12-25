// Independent bodies (`dec_independent_bodies`, `in_270`): the final shape is a compound of solids; each solid that stands alone is a body, and a body keeps its name through the history. A body is found again after
// each operation by a marker, a point inside it (the middle of its box, kept up to date): the solid that holds a body's marker is that body, a solid with no marker is a new body (named by the operation that made it), and a
// marker with no solid of its own any more (two bodies joined, one cut away) is gone. A marker also says which solid it was given (`lump`, `key`): a step that names a body takes that solid, and where two solids are
// equally near a marker (two bodies in the same place) the body is told by its solid, not by the order of the list (`in_2801`). Pure geometry on plain numbers and replicad shapes; nothing here leaves the kernel folder.
import { getOC } from "replicad";
import { facesOf } from "./topo.mjs";
import { lineageOf } from "./booleans.mjs";

// The exact box of a solid takes a tenth of a second for a loft of a thousand faces: kept by the solid's own identity (the same shape, found again in a later result, has the same box), and by a quick box round it, so that
// another solid with the same identity number is never taken for it (`in_446`)
const boxes = new Map();
/** The key of a solid whose quick box is already known (`solidKey` finds the box itself). */
const keyWith = (s, b) => `${s.hashCode}|${[...b.min, ...b.max].map((v) => Math.round(v * 1e6)).join(",")}`;
/** What tells one solid from another and the same solid found again: its identity number and a quick box (as the exact box is kept below): for what is worked out of a body once and kept (`dec_per_body_checks`). */
export const solidKey = (s) => keyWith(s, quickBox(s));
export const box = (s) => boxKeyed(s, solidKey(s));
/** The box of a solid whose key is already known. */
const boxKeyed = (s, key) => {
  const kept = boxes.get(key);
  if (kept) return { min: [...kept.min], max: [...kept.max] };
  // the exact box of a solid of many faces is far the dearer (a 100 tooth worm wheel: about 3 s, each time one is next to another body; a quick box round it, a little roomier, is a few milliseconds): a body of more than 300 faces is held by the
  // quick box, which is all a marker needs (`in_857`)
  const many = facesOf(s).length > 300;
  const made = many ? quickBox(s) : (() => { const b = s.boundingBox.bounds; return { min: [...b[0]], max: [...b[1]] }; })();
  boxes.set(key, made);
  while (boxes.size > 400) boxes.delete(boxes.keys().next().value);
  return { min: [...made.min], max: [...made.max] };
};
/** A box round a solid that is quick to find (a little roomier than the exact one for freeform faces). */
export function quickBox(s) {
  const oc = getOC();
  const b = new oc.Bnd_Box();
  try { oc.BRepBndLib.Add(s.wrapped, b, false); const [a, z] = [b.CornerMin(), b.CornerMax()]; const out = { min: [a.X(), a.Y(), a.Z()], max: [z.X(), z.Y(), z.Z()] }; a.delete(); z.delete(); return out; } finally { b.delete(); }
}
const centre = (b) => [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2);
// how far outside a box a point may lie and still be held by it, and how much nearer one box's middle must be than another's to be told from it
export const BOX_SLACK = 1e-3;
const inside = (b, p, t = BOX_SLACK) => [0, 1, 2].every((i) => p[i] >= b.min[i] - t && p[i] <= b.max[i] + t);

// What an operation says of the solids it made, for `trackBodies` to read when it is done (`in_2801`): the key of a solid made out of one body alone, and the key of the solid that body was. A cut of several bodies makes
// each anew and lays them out in an order of its own (the untouched ones first, or the order they were chosen in), so of two bodies in the same place only the operation knows which is which. Emptied by `trackBodies`.
const heirs = new Map();
/** What the operation said a solid was made of (`cameFrom`, `heirsByRecord`): the key of the body's solid, or undefined. For tests; the record is emptied by `trackBodies`. */
export const heirOf = (key) => heirs.get(key);
/** `made` (a solid, or a shape of several) is what an operation left of the one body `source`, a solid of the shape it worked on. */
export function cameFrom(made, source) {
  const of = solidKey(source);
  for (const s of made.solids ?? [made]) { const k = solidKey(s); if (k !== of) heirs.set(k, of); }
}

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The index of the box that holds the point, skipping the ones in `claimed`; of several (a body inside the box of another: parts a cut made), the one whose middle is nearest it, as `trackBodies` takes it (`in_298`: the first that held it was the larger body, which moved in place of the smaller). */
const boxHolding = (boxes, p, claimed = new Set()) => {
  let i = -1;
  boxes.forEach((b, k) => { if (!claimed.has(k) && inside(b, p) && (i < 0 || gap(centre(b), p) < gap(centre(boxes[i]), p))) i = k; });
  return i;
};

/** The solids of a shape (a compound of bodies, or a single solid). */
export const lumpsOf = (shape) => shape.solids;

/** Whether a move, turn or scale that says which bodies it was of (`only`: one body's id, or the ids of several, `withoutLater` in the interpreter) was of the body of that id. */
export const onlyHas = (only, id) => (Array.isArray(only) ? only.includes(id) : only === id);
/** Where a marker goes when an operation moves, turns or scales the bodies it names (`only`: one body's id, or the ids of several; else all of them). */
export function moveMarkers(markers, tf) {
  if (tf.mode === "reshape") return markers.map((m) => (tf.only && !onlyHas(tf.only, m.id) ? m : { ...m, at: tf.at, box: undefined, key: undefined })); // (the body's shape changed: it is found by its new middle)
  const go = (p) => {
    if (tf.mode === "move") { if (tf.vec) return [0, 1, 2].map((i) => p[i] + tf.vec[i]); const q = [...p]; q[tf.axis] += tf.v; return q; }
    const d = [0, 1, 2].map((i) => p[i] - tf.pivot[i]);
    if (tf.mode === "scale") return [0, 1, 2].map((i) => tf.pivot[i] + d[i] * tf.v);
    // a turn of v degrees about the axis through the pivot (the right-hand rule)
    const a = (tf.v * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    if (tf.dir) { // about any axis (Rodrigues): the part along the axis stays, the rest turns
      const l = Math.hypot(...tf.dir) || 1, k = tf.dir.map((x) => x / l);
      const kd = k[0] * d[0] + k[1] * d[1] + k[2] * d[2];
      const cr = [k[1] * d[2] - k[2] * d[1], k[2] * d[0] - k[0] * d[2], k[0] * d[1] - k[1] * d[0]];
      return [0, 1, 2].map((m) => tf.pivot[m] + d[m] * c + cr[m] * s + k[m] * kd * (1 - c));
    }
    const [i, j] = tf.axis === 0 ? [1, 2] : tf.axis === 1 ? [2, 0] : [0, 1];
    const e = [...d];
    e[i] = d[i] * c - d[j] * s;
    e[j] = d[i] * s + d[j] * c;
    return [0, 1, 2].map((k) => tf.pivot[k] + e[k]);
  };
  return markers.map((m) => (tf.only && !onlyHas(tf.only, m.id) ? m : { ...m, at: go(m.at), box: undefined, key: undefined })); // (the box it had is not where it is now, nor is it the solid it was)
}

/**
 * The bodies of `shape` after an operation made it: `prev` are the markers of what it was made from (already moved, for a move). Returns the markers of this shape in creation order, each with `lump`, the
 * index of its solid in `lumpsOf(shape)`, and `key`, what that very solid is known by (`solidKey`).
 *
 * Bodies that stand in the same place (`in_2801`; one slid exactly into another, one inside another with the same middle): their boxes hold each other's markers, and the point alone gave each name to the first solid
 * in the list, so the names changed hands and the next step that named one moved the other. So where several solids are equally near a marker (to within `BOX_SLACK`), and only there, the body is told by its solid
 * (`sameNear`): the very solid that had the name; else a solid the operation says it made of that body (`cameFrom`); never a solid that is another body's by either word; and for bodies moved all together, which have
 * no solid to be known by, the place in the list, which such a move keeps. Where one solid is nearer than the rest the name goes to it, as it always did: a file whose bodies share no middle is named as before.
 */
export function trackBodies(prev, shape, opId, pins = [], from = null) {
  try { if (from) heirsByRecord(prev, from, shape); return tracked(prev, shape, opId, pins); } finally { heirs.clear(); } // (what the operation said is of this shape only)
}
/**
 * Heirs from the kernel's own record (`q_kernel_history_names`, `in_3076`, step 3): where the step has several bodies (before or after), each solid of the result whose faces all came, by the record of the boolean
 * (`lineageOf`) or by being a face the boolean left as it was, from the faces of one solid of `from` (the shape the step was made on) is that solid's heir, which is what `cameFrom` says; one that an operation
 * already said is left as it was said. A face the boolean made says nothing; a solid whose faces came from two bodies, or from none the record knows, says nothing, and is told as before.
 */
export function heirsByRecord(prev, from, shape) {
  try {
    const was = lumpsOf(from), now = lumpsOf(shape);
    if (was.length < 2 && now.length < 2) return;
    const owner = new Map();
    was.forEach((s, i) => facesOf(s).forEach((f) => owner.set(f.hashCode, i)));
    for (const s of now) {
      const key = solidKey(s);
      if (heirs.has(key)) continue;
      const from_ = new Set();
      for (const f of facesOf(s)) {
        const parents = lineageOf(f.hashCode) ?? [f.hashCode];
        const found = parents.map((h) => owner.get(h)).filter((i) => i !== undefined);
        if (!found.length) continue; // (a face the boolean made, as the walls of a cut: it says nothing of whose it is)
        found.forEach((i) => from_.add(i));
      }
      if (from_.size !== 1) continue;
      const [i] = [...from_];
      const m = prev.find((p) => p.lump === i && p.key);
      if (m && m.key !== key) heirs.set(key, m.key);
    }
  } catch { /* (no record: the bodies are told as before) */ }
}
/**
 * The one body left of several carries the first body's name, whichever it is (`tracked`, below: so it has been since the bodies had names, and files are written with that name). When it is plainly another
 * of them, that is said beside the name (`is` on the marker; `in_2997`, after review): a cut took the first block away whole and the second stayed, and a Move that named the second, made while both stood,
 * was refused as naming a body that is gone (`bodyGone` in the interpreter) though it was the one body there. Plainly another: the solid is the very solid one of the others had, or was made of it by the
 * operation (`cameFrom`); or, where no solid says, its box holds the point of exactly one body and that is not the first. Kept while the body stays alone; among several bodies each has its own name again.
 */
function oneLeft(prev, key, b) {
  if (prev.length < 2) return prev[0]?.is;
  const said = (m) => m.is ?? m.id;
  const solid = prev.filter((m) => m.key && (m.key === key || heirs.get(key) === m.key));
  const one = solid.length === 1 ? solid[0] : solid.length ? null : (() => { const held = prev.filter((m) => inside(b, m.at)); return held.length === 1 ? held[0] : null; })();
  return one && said(one) !== prev[0].id ? said(one) : undefined;
}
function tracked(prev, shape, opId, pins) {
  const lumps = lumpsOf(shape);
  if (!lumps.length) return [];
  if (lumps.length === 1 && !pins.length) { const b = quickBox(lumps[0]), key = keyWith(lumps[0], b), is = oneLeft(prev, key, b); return [{ id: prev[0]?.id ?? opId, at: centre(b), box: b, lump: 0, key, ...(is !== undefined ? { is } : {}) }]; } // (the marker only has to lie in the body's box: a quick box serves, the exact one of a body of freeform faces is far the dearer)
  const keys = lumps.map(solidKey);
  const boxes = lumps.map((l, k) => boxKeyed(l, keys[k]));
  const claimed = new Set();
  const taken = prev.map(() => -1);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // `pins` (`in_2705`): bodies the operation kept whole and says so, each `{ id, key }`, the key that of the very solid (`solidKey`). Such a body is that solid, wherever the markers lie: a body kept beside what a
  // boolean made of it shares its middle with the result more often than not.
  for (const p of pins) {
    const pi = prev.findIndex((m, i) => m.id === p.id && taken[i] < 0);
    const k = lumps.findIndex((l, i) => !claimed.has(i) && solidKey(l) === p.key);
    if (pi >= 0 && k >= 0) { claimed.add(k); taken[pi] = k; }
  }
  // of solids equally near a marker, the one that is this body's; -1 when every one of them is another body's
  const sameNear = (tied, m, pi) => {
    const own = m.key ? tied.find((k) => keys[k] === m.key) : undefined; // (the very solid that had the name: the operation left it as it was)
    if (own !== undefined) return own;
    const made = m.key ? tied.filter((k) => heirs.get(keys[k]) === m.key) : []; // (what the operation made of this body)
    // (a solid that is, or was made of, a body still to be found is that body's: a body moved onto another is not the one that stood there)
    const others = (k) => prev.some((o, oi) => oi !== pi && taken[oi] < 0 && o.key && (o.key === keys[k] || heirs.get(keys[k]) === o.key));
    const free = made.length ? made : tied.filter((k) => !others(k));
    // (a marker with no key was moved, turned or scaled, `moveMarkers`: bodies moved all together keep their order, and the solid in this body's place is this body)
    if (!m.key && free.includes(m.lump)) return m.lump;
    return free.reduce((i, k) => (i < 0 || dist(centre(boxes[k]), m.at) < dist(centre(boxes[i]), m.at) ? k : i), -1);
  };
  prev.forEach((m, pi) => {
    if (taken[pi] >= 0) return;
    // the solid whose box holds the marker; of several (bodies that overlap), the one whose middle is nearest it
    let i = -1;
    boxes.forEach((b, k) => { if (!claimed.has(k) && inside(b, m.at) && (i < 0 || dist(centre(b), m.at) < dist(centre(boxes[i]), m.at))) i = k; });
    if (i >= 0) {
      const d = dist(centre(boxes[i]), m.at);
      const tied = boxes.map((_, k) => k).filter((k) => !claimed.has(k) && inside(boxes[k], m.at) && dist(centre(boxes[k]), m.at) <= d + BOX_SLACK);
      if (tied.length > 1) i = sameNear(tied, m, pi);
    }
    if (i >= 0) { claimed.add(i); taken[pi] = i; }
  });
  // a body that got smaller (or moved) so that its marker, the middle of its old box, is now outside it: the free solid that shares the most of the box it had is that body, and keeps its name (`in_982`: a push or pull of a lid
  // made it a new body, and a mate on it was lost)
  prev.forEach((m, pi) => {
    if (taken[pi] >= 0 || !m.box) return;
    const recorded = m.key ? boxes.findIndex((_, k) => !claimed.has(k) && heirs.get(keys[k]) === m.key) : -1; // (a solid the kernel's record says is made of this body alone: `heirsByRecord`)
    if (recorded >= 0 && boxes.filter((_, k) => !claimed.has(k) && heirs.get(keys[k]) === m.key).length === 1) { claimed.add(recorded); taken[pi] = recorded; return; }
    let best = -1, bv = 0;
    boxes.forEach((b, k) => {
      if (claimed.has(k)) return;
      const v = [0, 1, 2].reduce((a, i) => a * Math.max(0, Math.min(b.max[i], m.box.max[i]) - Math.max(b.min[i], m.box.min[i])), 1);
      if (v > bv + 1e-9) { bv = v; best = k; }
    });
    if (best >= 0) { claimed.add(best); taken[pi] = best; }
  });
  const out = [];
  prev.forEach((m, pi) => { if (taken[pi] >= 0) out.push({ id: m.id, at: centre(boxes[taken[pi]]), box: boxes[taken[pi]], lump: taken[pi], key: keys[taken[pi]] }); });
  let born = 0;
  lumps.forEach((_, k) => { if (!claimed.has(k)) out.push({ id: born++ ? `${opId}.${born - 1}` : opId, at: centre(boxes[k]), box: boxes[k], lump: k, key: keys[k] }); });
  return out;
}

/** The solid of `shape` that holds this point (a face or an edge of a body is in its box), with the others, or null when there is only one body or none holds it. */
/**
 * `fits` (for a step that names a face): when the boxes of several bodies hold the point, the body is told by the face, not by the nearest box middle. `fits(solid)` says how well a solid has what the step names (a
 * number, the smaller the better; null: it has not). A point on the top of a low plate under a cube standing on it is in both boxes and nearer the cube's middle, and the pull of the plate's top was done to the
 * cube (`in_2689`, `print-pushpull-hits-other-body`; `in_270`: a face pull changes its own body alone). None fits, or the point is in one box only: as before.
 *
 * `own` (`in_2803`; the place in `lumpsOf(shape)` of the body the step says its face is on, -1 when it says none): two bodies in the same place have the same face in the same place, and of such equals the first
 * in the list was taken, whichever body the face was picked on. The step's own body is taken in place of the solid found as above when its box holds the point and it answers no worse (to within `BOX_SLACK`):
 * by the fit where the face was asked and found; else by `same` where the step can say whether a solid has what it names (`same(solid)`: a number as `fits`, null when it has not; the lines of a round, the first
 * face of a hollow), a solid that has it being no worse than one that has not; else by how near the middle of its box is. It never takes the step's body over a solid that answers better: a face nearer the point, a nearer box
 * where nothing else can be asked. A step that says no body is exactly as before.
 *
 * `alike` (with `same`, after review): two solids that both have what the step names may not have it in the same way. Two bodies that touch have the line where they meet in common and no face, and a round of
 * it on the one is not the round on the other; `alike(a, b)` says whether what the step would be made on is the same on both (the faces the lines lie between). Where it is not, the solid found as before is
 * kept, so the step's body is taken over another that has the lines only from bodies in the same place there.
 */
export function lumpAt(shape, at, fits, own = -1, same = null, alike = null) {
  const lumps = lumpsOf(shape);
  if (lumps.length < 2) return null;
  const boxes = lumps.map(box);
  let i = boxHolding(boxes, at);
  let fitted = false;
  if (i >= 0 && fits && boxes.filter((b) => inside(b, at)).length > 1) {
    let best = null;
    boxes.forEach((b, k) => { if (!inside(b, at)) return; const v = fits(lumps[k]); if (v !== null && (best === null || v < best.v)) best = { k, v }; });
    if (best) { i = best.k; fitted = true; }
  }
  if (i < 0) return null;
  // (`tie`: several boxes hold the point and what the step names does not single one of them out: the nearest middle is a guess)
  const holders = boxes.map((_, k) => k).filter((k) => inside(boxes[k], at));
  let tie = false;
  if (holders.length > 1) {
    const ask = fits ?? same;
    const got = ask ? holders.map((k) => ask(lumps[k])).filter((v) => v !== null) : [];
    tie = got.filter((v) => v <= Math.min(...got) + BOX_SLACK).length !== 1;
  }
  if (own >= 0 && own !== i && lumps[own] && inside(boxes[own], at)) {
    const ask = fitted ? fits : same;
    const score = (k) => (ask ? ask(lumps[k]) : gap(centre(boxes[k]), at));
    const [mine, found] = [score(own), score(i)];
    if (mine !== null && (found === null || (mine <= found + BOX_SLACK && (ask !== same || !alike || alike(lumps[own], lumps[i]))))) i = own;
  }
  return { lump: lumps[i], index: i, rest: lumps.filter((_, k) => k !== i), ...(tie ? { tie } : {}) }; // (`index`: its place in `lumpsOf(shape)`, as a marker's `lump` has it)
}
/**
 * The place in `lumps` of the solid a marker was given when the bodies of this shape were told apart (`trackBodies`: `lump`, and `key`, the very solid), or -1 when the marker does not say or this is not that shape
 * any more. A body is its solid, not whatever solid holds its point: of two bodies in the same place the point found the first in the list for both names (`in_2801`).
 */
const ownLump = (lumps, m) => (m && m.key && Number.isInteger(m.lump) && lumps[m.lump] && solidKey(lumps[m.lump]) === m.key ? m.lump : -1);
/** Set when a body named by its marker alone was told only by the nearest box middle among several; the step being made says so (`interpreter.mjs`). */
export const bodyTie = { hit: false };
/**
 * For a marker whose own solid is not in this shape, when several boxes hold its point: `i`, the one of them that has the box the body had (-1 unless exactly one has), and `unsure` when none singles it out.
 */
function byBox(boxes, m, claimed = new Set()) {
  const held = boxes.map((_, k) => k).filter((k) => !claimed.has(k) && inside(boxes[k], m.at));
  if (held.length < 2) return { i: -1, unsure: false };
  const same = m.box ? held.filter((k) => ["min", "max"].every((e) => boxes[k][e].every((v, a) => Math.abs(v - m.box[e][a]) <= BOX_SLACK))) : [];
  return same.length === 1 ? { i: same[0], unsure: false } : { i: -1, unsure: true };
}
/** The solid of a body by its name (its marker: the solid it was given, else the one that holds its point), with the others. */
export function lumpOf(shape, markers, id) {
  const m = markers.find((x) => x.id === id);
  if (!m) return null;
  const lumps = lumpsOf(shape);
  if (lumps.length < 2) return null;
  let i = ownLump(lumps, m);
  if (i < 0) {
    const found = byBox(lumps.map(box), m); // (of bodies one inside another, the middle of the box is in both: the box itself tells them apart, `in_3487`)
    i = found.i;
    if (found.unsure) bodyTie.hit = true;
  }
  return i < 0 ? lumpAt(shape, m.at) : { lump: lumps[i], index: i, rest: lumps.filter((_, k) => k !== i) };
}

/**
 * A step that keeps the box its body had (`op.picked`, [min, max]): a piece's name goes to whichever piece holds the middle of the old box (`tracked`), so a cut moved past that middle gives it to the other piece.
 * The markers with the two names exchanged, so that the name stays with the piece that was picked. A place alone says nothing once the body was moved or resized, so it is only taken where the other piece still
 * has an outer side of the picked box that the named one has not, on the outside of the two together, and only while all the bodies together still take up the box they did (`was.whole`): with the bar
 * moved or resized, a side can come to lie where the picked one's was by chance. Else null, and the name is followed.
 */
export function pickedBody(shape, markers, id, was) {
  const at = centre(was);
  const named = lumpOf(shape, markers, id);
  if (!named || inside(box(named.lump), at)) return null;
  const lumps = lumpsOf(shape);
  const same = (a, b) => Math.abs(a - b) <= BOX_SLACK;
  const all = lumps.map(box);
  if (!was.whole || !["min", "max"].every((side) => [0, 1, 2].every((i) => same(Math[side](...all.map((b) => b[side][i])), was.whole[side][i])))) return null;
  const held = lumps.map((l, k) => k).filter((k) => k !== named.index && inside(box(lumps[k]), at));
  if (held.length !== 1) return null;
  const [mine, theirs] = [box(named.lump), box(lumps[held[0]])];
  const kept = ["min", "max"].some((side) => [0, 1, 2].some((i) => same(theirs[side][i], was[side][i]) && !same(mine[side][i], was[side][i]) && same(Math[side](mine[side][i], theirs[side][i]), was[side][i])));
  if (!kept) return null;
  const other = markers.find((m) => m.id !== id && ownLump(lumps, m) === held[0]);
  return other ? markers.map((m) => (m.id === id ? { ...m, id: other.id } : m === other ? { ...m, id } : m)) : null;
}

/** The solids of the bodies named by `ids` (in that order), and the solids of the others; null for a name that is not a body of this shape. */
export function lumpsByName(shape, markers, ids) {
  const lumps = lumpsOf(shape);
  const found = ids.map((id) => markers.find((x) => x.id === id));
  const claimed = new Set();
  // each name's own solid first (a name asked for twice has it once), then, for a marker that does not say, the solid that holds its point
  const at = found.map((m) => { const i = ownLump(lumps, m); if (i < 0 || claimed.has(i)) return -1; claimed.add(i); return i; });
  if (at.some((i) => i < 0)) {
    const boxes = lumps.map(box);
    for (let n = 0; n < ids.length; n++) {
      if (at[n] >= 0) continue;
      const sure = found[n] ? byBox(boxes, found[n], claimed) : null;
      if (sure?.unsure) bodyTie.hit = true;
      const i = !sure ? -1 : sure.i >= 0 ? sure.i : boxHolding(boxes, found[n].at, claimed);
      if (i < 0) return null;
      claimed.add(i);
      at[n] = i;
    }
  }
  return { picked: at.map((i) => lumps[i]), rest: lumps.filter((_, k) => !claimed.has(k)) };
}
