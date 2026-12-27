// Independent bodies (`dec_independent_bodies`, `in_270`): the final shape is a compound of solids; each solid that stands alone is a body, and a body keeps its name through the history. A body is found again after
// each operation by a marker, a point inside it (the middle of its box, kept up to date): the solid that holds a body's marker is that body, a solid with no marker is a new body (named by the operation that made it), and a
// marker with no solid of its own any more (two bodies joined, one cut away) is gone. A marker also says which solid it was given (`lump`, `key`): a step that names a body takes that solid, and where two solids are
// equally near a marker (two bodies in the same place) the body is told by its solid, not by the order of the list (`in_2801`). Pure geometry on plain numbers and replicad shapes; nothing here leaves the kernel folder.
import { handsOf, sameHand, unranked } from "../../../shared/pieceside.mjs";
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
export function trackBodies(prev, shape, opId, pins = [], from = null, told = null) {
  try {
    if (from) heirsByRecord(prev, from, shape);
    const cut = from && told?.names?.size ? piecesNamed(prev, from, shape, opId, told) : null;
    const markers = tracked(cut?.prev ?? prev, shape, opId, cut ? [...pins, ...cut.pins] : pins, cut?.born, cut?.slots);
    if (cut) keepPieces(cut, markers, opId, told);
    return markers;
  } finally { heirs.clear(); } // (what the operation said is of this shape only)
}

/*
 * Which piece of a body cut in two has which name. The middle of the old box (the marker) goes to the other piece when the cut is moved or resized, and name, colour, material, hiding and every step that
 * names the body went with it. So the step that cut keeps, for each piece, what tells it apart (`pieces` in its numbers). First the walls the cut made on it, by the line of the drawing each came from
 * (`told.walls`): a piece is on its side of a line wherever the cut is moved and however the body is resized. Then, for what has no such walls, the faces of the body as it was before the cut that only this piece
 * has. Written after the first answer (`told.out`, the piece the marker chose), and read from then on. A piece trimmed away leaves the others their own names, never the one it had. Where this does not tell, the
 * place of the piece among the others (lowest corner first) is taken, and that is said (`told.unsure`).
 * The record: JSON `[[the body's name, [[slot, place, [faces], [walls], the hands of a look-alike by face (`handAlike`)]]]]`; slot -1 keeps the body's name, slot n is the n-th new name of the step (`opId`, `opId.1`).
 */
const slotId = (opId, n) => (n ? `${opId}.${n}` : opId);
const byPlace = (a, b) => { const p = [...a.min, ...a.max], q = [...b.min, ...b.max]; for (let i = 0; i < 6; i++) if (Math.abs(p[i] - q[i]) > BOX_SLACK) return p[i] - q[i]; return 0; };
function readRecord(text) {
  try { return new Map(text ? JSON.parse(text) : []); } catch { return new Map(); }
}
function piecesNamed(prev, from, shape, opId, told) {
  const was = lumpsOf(from), now = lumpsOf(shape);
  const record = readRecord(told.record);
  if (now.length < 2 && !record.size) return null;
  const owner = new Map();
  was.forEach((s, i) => facesOf(s).forEach((f) => owner.set(f.hashCode, i)));
  const groups = new Map(); // a solid of before -> the solids made of it alone, each with the faces it has of it
  for (const s of now) {
    const src = new Set(), faces = new Set(), made = new Set(), named = new Map(); // (`named`: the name before of each face that has one)
    for (const f of facesOf(s)) {
      // (back through the booleans a step of several made one after the other)
      let old = false;
      for (let todo = [f.hashCode], hop = 0; todo.length && hop < 8; hop++) {
        const next = [];
        for (const h of todo) {
          if (owner.has(h)) { old = true; src.add(owner.get(h)); if (told.names.has(h)) { faces.add(told.names.get(h)); named.set(f.hashCode, told.names.get(h)); } }
          else next.push(...(lineageOf(h) ?? []).filter((x) => x !== h));
        }
        todo = next;
      }
      if (!old) made.add(f.hashCode);
    }
    if (src.size !== 1) continue;
    const [i] = [...src];
    if (!groups.has(i)) groups.set(i, []);
    groups.get(i).push({ solid: s, faces, made, named });
  }
  const gone = new Set(); // (bodies of before whose own piece is not there)
  const out = { prev, pins: [], born: new Map(), slots: new Set(), record, fresh: [], grown: false };
  for (const e of record.values()) for (const [slot] of e) if (slot >= 0) out.slots.add(slot);
  for (const [i, list] of groups) {
    const m = was.length === 1 && prev.length === 1 ? prev[0] : prev.find((p) => p.lump === i);
    if (!m) continue;
    const entries = record.get(m.id);
    if (!entries && list.length < 2) continue;
    for (const p of list) { p.key = solidKey(p.solid); p.box = box(p.solid); p.walls = told.walls?.(p.solid, p.made) ?? new Set(); }
    list.sort((a, b) => byPlace(a.box, b.box));
    handAlike(list, told, opId);
    if (!entries) { out.fresh.push({ from: m.id, list }); continue; }
    const got = matched(entries, list, told);
    let kept = false;
    got.forEach((entry, k) => {
      const p = list[k];
      let slot = entry?.[0];
      if (slot === undefined) { // (a piece the record has not: a new name, recorded when it has something of its own to be known by)
        slot = 0;
        while (out.slots.has(slot)) slot++;
        out.slots.add(slot);
        const known = (w) => entries.some((e) => e[3]?.includes(w));
        if ([...p.walls].some((w) => !known(w)) || !entries.some((e) => e[3]?.length)) { entries.push([slot, k, told_(list, k), [...p.walls].sort(), ...(p.hand ? [p.hand] : [])]); out.grown = true; }
      }
      if (slot < 0) { out.pins.push({ id: m.id, key: p.key }); kept = true; } else out.born.set(p.key, slotId(opId, slot));
    });
    if (!kept) gone.add(m.id);
  }
  if (record.size) out.fresh = out.fresh.filter((f) => !borrowed(f, out, prev, opId));
  if (gone.size) out.prev = prev.filter((m) => !gone.has(m.id)); // (the others stay in their order, which is the order of the bodies)
  return out;
}
/**
 * A cut moved in the History divides a body the step has no record of (it was recorded dividing that body's other shape). The walls are still the cut's own, so what the step remembers of them, for a body that is
 * still there, says which side kept the divided body's name and which got which new one: without it the middle of the old box chose, and a name, a colour or a Move passed to the other piece with no word. True
 * when every piece is told so, one of them keeping the name; else nothing is done and the pieces are named as new ones. Not written into the record: it says the same again each time, and written it would be
 * read for this body after the cut is moved back.
 */
function borrowed({ from, list }, out, prev, opId) {
  const all = [...out.record].filter(([id]) => prev.some((m) => m.id === id)).flatMap(([, entries]) => entries).filter((e) => e[3]?.length);
  const told = list.map((p) => {
    const score = all.map((e) => { const n = e[3].filter((w) => p.walls.has(w)).length; return n ? n / (e[3].length + p.walls.size - n) : 0; });
    const best = Math.max(0, ...score), hit = all.filter((_, i) => best && score[i] === best);
    if (!hit.length || new Set(hit.map((e) => e[0] < 0)).size > 1) return null;
    return { walls: hit[0][3].join(), want: hit.map((e) => e[0]).sort((a, b) => a - b) };
  });
  if (told.some((x) => !x) || new Set(told.map((x) => x.walls)).size < list.length || told.filter((x) => x.want[0] < 0).length !== 1) return false;
  const used = new Set([...out.born.values(), ...prev.map((m) => m.id)]);
  list.forEach((p, k) => {
    if (told[k].want[0] < 0) { out.pins.push({ id: from, key: p.key }); return; }
    let slot = told[k].want.find((n) => !used.has(slotId(opId, n)));
    if (slot === undefined) for (slot = 0; used.has(slotId(opId, slot)) || out.slots.has(slot); slot++);
    used.add(slotId(opId, slot));
    out.slots.add(slot);
    out.born.set(p.key, slotId(opId, slot));
  });
  return true;
}
/**
 * Pieces that lie on the same surfaces (the two halves of a ring cut through by two holes): the ranks and the names of the faces' pieces go by place and pass from one piece to the other, so each also gets its
 * `hand` (`handsOf`), by the flat face it is seen along: one for each flat face they all have, which a body moved, turned or made another size keeps. Each face by itself, since two faces that look opposite ways
 * say opposite hands, and a later cut can take one of them away.
 */
function handAlike(list, told, opId) {
  if (!told.surfaces || list.length < 2) return;
  const seen = list.map((p) => {
    const flat = new Map(), walls = new Map(), on = new Set();
    for (const f of told.surfaces(p.solid)) {
      on.add(surfaceKey(f));
      const was = p.named.get(f.face?.hashCode);
      const line = was === undefined && f.kind === "cyl" && p.made.has(f.face?.hashCode) ? [...(told.walls?.(p.solid, new Set([f.face.hashCode])) ?? [])][0] : undefined;
      const name = was !== undefined ? unranked(was) : line !== undefined ? `${opId}:side:${line}` : undefined;
      if (name === undefined) continue;
      if (f.kind === "cyl") walls.set(name, { o: f.o, axis: f.n, p: f.c });
      else if (f.kind === "plane") flat.set(name, f.n);
    }
    return { flat, walls, on: `${[...on].sort().join()};${[...p.walls].sort().join()}` };
  });
  if (!seen.every((s) => s.on === seen[0].on)) return;
  const hands = list.map(() => ({}));
  for (const ref of [...seen[0].flat.keys()].sort()) {
    if (!seen.every((s) => s.flat.has(ref))) continue;
    const got = seen.map((s) => handsOf(s.flat.get(ref), s.walls));
    if (got.every((h, i) => h && got.every((o, j) => i === j || sameHand(h, o) === false))) got.forEach((h, i) => { hands[i][ref] = h; });
  }
  if (Object.keys(hands[0]).length) list.forEach((p, k) => { p.hand = hands[k]; });
}
/** What surface a face lies on, to 0.001 mm. */
function surfaceKey(f) {
  const r = (v) => Math.round(v * 1000) + 0, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (f.kind === "plane") return `p ${f.n.map(r)} ${r(dot(f.n, f.c))}`;
  if (f.kind !== "cyl") return f.kind;
  const sign = Math.sign(f.n.map(r).find((v) => v) ?? 1), axis = f.n.map((v) => v * sign), along = dot(f.o, axis);
  return `c ${r(f.r)} ${axis.map(r)} ${f.o.map((v, i) => r(v - along * axis[i]))}`;
}
/** Whether two look-alikes are on the same hand, seen along the first face both were seen along; null when there is none. */
function sameLook(was, now) {
  const ref = Object.keys(was).find((k) => now[k] !== undefined);
  return ref === undefined ? null : sameHand(was[ref], now[ref]);
}
/** The faces of before that only the k-th of these pieces has. */
const told_ = (list, k) => [...list[k].faces].filter((f) => list.every((q, j) => j === k || !q.faces.has(f))).sort();
/**
 * For each piece (in the order of their places), the entry of the record it is, or undefined for a piece the record has not. A wall only one entry has says which it is. Without one, the faces of the earliest
 * step of the history that has any to say are asked first: a boss the cut moved past says less than the end of the body.
 */
function matched(entries, list, told) {
  const at = (name) => told.order?.get(name.split(":")[0]) ?? Number.MAX_SAFE_INTEGER;
  const levels = [...new Set(entries.flatMap((e) => e[2].map(at)))].sort((a, b) => a - b);
  const score = (p, e) => levels.map((l) => e[2].filter((f) => at(f) === l && p.faces.has(f)).length);
  const cmp = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
  const any = (v) => v.some(Boolean);
  // (look-alikes, `handAlike`: by the hand each is on alone)
  if (list.length === entries.length && list.every((p) => p.hand) && entries.every((e) => typeof e[4] === "object")) {
    const got = list.map((p) => entries.filter((e) => sameLook(e[4], p.hand) === true));
    if (got.every((g) => g.length === 1) && new Set(got.map((g) => g[0])).size === list.length) return got.map((g) => g[0]);
  }
  const wallsOf = (e) => e[3] ?? [];
  const only = entries.map((e) => wallsOf(e).filter((w) => entries.every((o) => o === e || !wallsOf(o).includes(w))));
  const walled = (p) => entries.map((_, i) => only[i].filter((w) => p.walls.has(w)).length);
  if (list.length === 1) { // one piece is left: it keeps the body's name unless it is plainly another of the pieces, the body's own being cut away
    const p = list[0], own = entries.find((e) => e[0] < 0), hit = entries.filter((_, i) => walled(p)[i]);
    if (hit.includes(own)) return [own];
    if (hit.length > 1) told.unsure = true;
    if (hit.length) return [hit.length === 1 ? hit[0] : own];
    if (p.walls.size || !own?.[2].length) return [own]; // (the cut no longer divides it)
    const by = entries.filter((e) => any(score(p, e)));
    return [by.length === 1 ? by[0] : own];
  }
  const claims = new Map();
  list.forEach((p, k) => {
    const w = walled(p), hits = w.filter(Boolean).length;
    let i, cls, v;
    if (hits === 1) { i = w.findIndex(Boolean); cls = 1; v = [w[i]]; }
    else if (hits > 1) { told.unsure = true; return; }
    else {
      const best = entries.map((e, j) => ({ j, v: score(p, e) })).filter((x) => any(x.v)).sort((a, b) => cmp(b.v, a.v));
      if (!best.length) return;
      if (best.length > 1 && !cmp(best[0].v, best[1].v)) { told.unsure = true; return; }
      i = best[0].j; cls = 0; v = best[0].v;
    }
    const had = claims.get(i);
    if (had) told.unsure = true;
    if (!had || cls > had.cls || (cls === had.cls && cmp(v, had.v) > 0)) claims.set(i, { k, cls, v });
  });
  const got = list.map(() => undefined);
  for (const [i, { k }] of claims) got[k] = entries[i];
  // (what only one piece had, on both sides, is now on several pieces each: the cut runs another way, and the walls alone say which is which, which is said)
  if (entries.filter((e) => e[2].some((f) => list.filter((p) => p.faces.has(f)).length > 1)).length > 1) told.unsure = true;
  // the rest by their places, which is said unless nothing else was left to be: never the name of a piece that had something to be known by when there are fewer pieces than were recorded
  const free = entries.filter((e) => !got.includes(e)).sort((a, b) => a[1] - b[1]);
  const left = got.filter((e) => !e).length, all = list.length === entries.length;
  list.forEach((p, k) => {
    if (got[k]) return;
    const i = free.findIndex((e) => all || (!e[2].length && !wallsOf(e).length));
    if (i < 0) return;
    const [e] = free.splice(i, 1);
    if (!all || left > 1 || wallsOf(e).length) told.unsure = true;
    got[k] = e;
  });
  return got;
}
/** The record of the step with what it now knows (`told.out`), when that is more than it said. */
function keepPieces(cut, markers, opId, told) {
  let grown = cut.grown;
  for (const { from, list } of cut.fresh) {
    const entries = list.map((p, k) => {
      const id = markers.find((m) => m.key === p.key)?.id;
      const slot = id === from ? -1 : id === opId ? 0 : id?.startsWith(`${opId}.`) ? Number(id.slice(opId.length + 1)) : NaN;
      return [slot, k, told_(list, k), [...p.walls].sort(), ...(p.hand ? [p.hand] : [])];
    });
    if (entries.some((e) => Number.isNaN(e[0])) || !entries.some((e) => e[0] < 0)) continue;
    cut.record.set(from, entries);
    grown = true;
  }
  if (grown) told.out = JSON.stringify([...cut.record]);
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
function tracked(prev, shape, opId, pins, named = null, slots = null) {
  const lumps = lumpsOf(shape);
  if (!lumps.length) return [];
  if (lumps.length === 1 && !pins.length) { const b = quickBox(lumps[0]), key = keyWith(lumps[0], b), own = named?.get(key), is = own ? undefined : oneLeft(prev, key, b); return [{ id: own ?? prev[0]?.id ?? opId, at: centre(b), box: b, lump: 0, key, ...(is !== undefined ? { is } : {}) }]; } // (the marker only has to lie in the body's box: a quick box serves, the exact one of a body of freeform faces is far the dearer)
  const keys = lumps.map(solidKey);
  const boxes = lumps.map((l, k) => boxKeyed(l, keys[k]));
  const claimed = new Set();
  const given = new Map(); // (a solid the record of a cut names: no marker takes it)
  keys.forEach((key, k) => { const id = named?.get(key); if (id !== undefined && !claimed.has(k)) { given.set(k, id); claimed.add(k); } });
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
  for (const [k, id] of [...given].sort((a, b) => a[1].localeCompare(b[1], "en", { numeric: true }))) out.push({ id, at: centre(boxes[k]), box: boxes[k], lump: k, key: keys[k] });
  let born = 0;
  lumps.forEach((_, k) => {
    if (claimed.has(k)) return;
    while (slots?.has(born)) born++; // (a name the record keeps for a piece, there or not)
    out.push({ id: slotId(opId, born++), at: centre(boxes[k]), box: boxes[k], lump: k, key: keys[k] });
  });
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
