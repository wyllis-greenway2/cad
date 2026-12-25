// What one seed does, written down as data (so that it can be cut down and printed): a part, the picks made on it, and the edits made early in History afterwards.
import type { BoxF, HoleF, Model, Side } from "./model.ts";
import { solidOf, piecesOf, mergedFace, edgeSegs, faceId, SIDES, holesClear } from "./model.ts";

export type Kind = "push" | "fillet" | "chamfer" | "hollow" | "sketch" | "projection" | "constraint" | "mate" | "holemate";
export interface RefSpec { id: string; kind: Kind; face: string; /** edges and corners: the other face; hollow: a second open face */ face2?: string; value: number }
export type Edit =
  | { type: "height"; h: number }
  | { type: "blocksize"; w: number; d: number }
  | { type: "depth"; f: string; h: number }
  | { type: "move"; f: string; dx: number; dy: number }
  | { type: "size"; f: string; w: number; d: number }
  | { type: "hole"; f: string; cx: number; cy: number; r: number }
  | { type: "remove"; f: string }
  | { type: "suppress"; f: string }
  | { type: "insert"; feat: BoxF | HoleF }
  /** the number of a pick's own step changed: a push's distance, a fillet's or chamfer's size */
  | { type: "value"; ref: string; value: number };
export interface Spec { seed: number; base: BoxF; feats: (BoxF | HoleF)[]; refs: RefSpec[]; edits: Edit[] }

export function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: (n: number) => Math.floor(next() * n), between: (l: number, h: number) => l + Math.floor(next() * (h - l + 1)), pick: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!, chance: (p: number) => next() < p };
}
type R = ReturnType<typeof rng>;

/** The model a spec starts as. */
export const startModel = (s: Spec): Model => [{ ...s.base }, ...s.feats.map((f) => ({ ...f }))];

/** What an edit does to the model, or null when it cannot be done there (what it names is gone, or the part would be in two). */
export function editModel(m: Model, e: Edit): Model | null {
  const out = m.map((f) => ({ ...f }));
  const find = (id: string) => out.find((f) => f.id === id);
  if (e.type === "height") (out[0] as BoxF).h = e.h;
  else if (e.type === "blocksize") Object.assign(out[0]!, { w: e.w, d: e.d });
  else if (e.type === "insert") out.splice(1, 0, { ...e.feat });
  else if (e.type === "value") { const p = find(e.ref); if (p?.kind === "push") p.dist = e.value; }
  else {
    const f = find(e.f);
    if (!f || f.kind === "push" || f.kind === "base") return null;
    if (e.type === "depth") { if (f.kind === "hole") return null; f.h = e.h; }
    else if (e.type === "move") { if (f.kind === "hole") return null; f.x += e.dx; f.y += e.dy; }
    else if (e.type === "size") { if (f.kind === "hole") return null; f.w = e.w; f.d = e.d; }
    else if (e.type === "hole") { if (f.kind !== "hole") return null; Object.assign(f, { cx: e.cx, cy: e.cy, r: e.r }); }
    else out.splice(out.indexOf(f), 1); // (remove, suppress)
  }
  const base = out[0] as BoxF;
  // (a blind cut stays blind: whether one that comes out is meant to stay through is not this test's question)
  for (const f of out) if (f.kind === "cut" && f.h !== 30 && f.h > base.h - 1) return null;
  for (const f of out) if (f.kind === "boss" && f.h === base.h) return null;
  return holesClear(out) && whole(out) ? out : null;
}

/** One body: every solid cell reaches every other through a side. */
function whole(m: Model): boolean {
  const s = solidOf(m.filter((f) => f.kind !== "push"));
  const [nx, ny, nz] = s.grid.map((g) => g.length - 1) as [number, number, number];
  const solid: number[] = [];
  s.cells.forEach((v, i) => { if (v) solid.push(i); });
  if (!solid.length) return false;
  const seen = new Set([solid[0]!]), todo = [solid[0]!];
  while (todo.length) {
    const c = todo.pop()!;
    const k = c % nz, j = Math.floor(c / nz) % ny, i = Math.floor(c / (nz * ny));
    for (const [a, b, d] of [[i + 1, j, k], [i - 1, j, k], [i, j + 1, k], [i, j - 1, k], [i, j, k + 1], [i, j, k - 1]]) {
      if (a! < 0 || b! < 0 || d! < 0 || a! >= nx || b! >= ny || d! >= nz) continue;
      const n = (a! * ny + b!) * nz + d!;
      if (s.cells[n] && !seen.has(n)) { seen.add(n); todo.push(n); }
    }
  }
  return seen.size === solid.length;
}

/** Faces that can be told apart and are in one piece, as the part is. */
export function pickableFaces(m: Model): string[] {
  const s = solidOf(m);
  return [...new Set(s.patches.map((p) => p.owner))].filter((o) => o !== "?" && o !== "-" && piecesOf(s, o).length === 1 && !mergedFace(s, o)).sort();
}
export function pickableEdges(m: Model): [string, string][] {
  const faces = pickableFaces(m), s = solidOf(m);
  const out: [string, string][] = [];
  for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
    const segs = edgeSegs(s, faces[i]!, faces[j]!);
    if (segs.length === 1 && segs[0]!.b[segs[0]!.axis] - segs[0]!.a[segs[0]!.axis] > 2.4) out.push([faces[i]!, faces[j]!]);
  }
  return out;
}

export function generate(seed: number): Spec {
  const r: R = rng(seed);
  const base: BoxF = { kind: "base", id: "A", x: 0, y: 0, w: r.between(44, 54), d: r.between(30, 38), h: r.between(9, 13) };
  // (the features stand in their own stretches of x, so that they start apart from each other)
  const slots = [3, 18, 33];
  const feats: (BoxF | HoleF)[] = [];
  const n = r.between(1, 3);
  const free = [...slots];
  for (let i = 0; i < n; i++) {
    const x0 = free.splice(r.int(free.length), 1)[0]!;
    const id = `F${i + 1}`;
    const what = r.pick(["pocket", "pocket", "window", "boss", "hole", "hole", "notch"] as const);
    const w = r.between(6, 10), d = r.between(8, 14), y = r.between(4, base.d - d - 4), x = x0 + r.int(2);
    if (what === "pocket") feats.push({ kind: "cut", id, x, y, w, d, h: r.between(3, base.h - 4) });
    else if (what === "window") feats.push({ kind: "cut", id, x, y, w, d, h: 30 });
    else if (what === "notch") feats.push({ kind: "cut", id, x, y: -3, w, d: r.between(9, 13), h: r.between(3, base.h - 4) }); // (open at a side)
    else if (what === "boss") feats.push({ kind: "boss", id, x, y, w, d, h: base.h + r.between(3, 7) });
    else feats.push({ kind: "hole", id, cx: x + 4, cy: r.between(6, base.d - 6), r: r.pick([1.5, 2, 2.5, 3]) });
  }
  const spec: Spec = { seed, base, feats, refs: [], edits: [] };

  // the picks
  let m = startModel(spec);
  const hollow = r.chance(0.12);
  const count = hollow ? 1 : r.between(2, 4);
  const holes = feats.filter((f) => f.kind === "hole");
  const radii = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
  const used = new Set<string>();
  for (let i = 0; i < count; i++) {
    const id = `R${i + 1}`;
    const kind: Kind = hollow ? "hollow" : r.pick(["push", "push", "fillet", "fillet", "chamfer", "sketch", "projection", "constraint", "mate", "mate", "holemate"] as const);
    const faces = pickableFaces(m);
    if (!faces.length) break;
    if (kind === "push") {
      const face = r.pick(faces);
      if (used.has(face) || (face.startsWith("A:") && r.chance(0.7))) continue; // (the block's own faces are mostly pushed by changing the block)
      used.add(face);
      const dist = r.pick([-2, -1.5, 1.5, 2, 3]);
      spec.refs.push({ id, kind, face, value: dist });
      m = [...m, { kind: "push", id, face, dist }];
    } else if (kind === "fillet" || kind === "chamfer") {
      const edges = pickableEdges(m);
      if (!edges.length || !radii.length) continue;
      const [face, face2] = r.pick(edges);
      spec.refs.push({ id, kind, face, face2, value: radii.splice(r.int(radii.length), 1)[0]! });
    } else if (kind === "hollow") {
      const face = r.pick(faces);
      spec.refs.push({ id, kind, face, ...(r.chance(0.3) ? { face2: r.pick(faces.filter((f) => f !== face)) } : {}), value: 1 });
    } else if (kind === "constraint") {
      if (holes.length && r.chance(0.5)) spec.refs.push({ id, kind, face: faceId(r.pick(holes).id, "z1"), value: 0 }); // (a hole's rim)
      else {
        const vertical = pickableEdges(m).filter(([a, b]) => !a.includes(":z") && !b.includes(":z"));
        if (vertical.length) { const [face, face2] = r.pick(vertical); spec.refs.push({ id, kind, face, face2, value: 0 }); }
      }
    } else if (kind === "holemate") {
      const face = holes.length ? `${r.pick(holes).id}:wall` : "";
      if (face && !used.has(face)) { used.add(face); spec.refs.push({ id, kind, face, value: 0 }); }
    } else {
      // (two cubes on one face would be two bodies in one place, which is its own fault)
      const face = r.pick(faces);
      if (kind === "mate" && used.has(`mate ${face}`)) continue;
      used.add(`${kind} ${face}`);
      spec.refs.push({ id, kind, face, value: 0 });
    }
  }

  // the edits, each one fit for the model as the edits before it leave it
  let now = m;
  const wanted = r.between(1, 4);
  let inserted = 0;
  for (let tries = 0; spec.edits.length < wanted && tries < 60; tries++) {
    const b = now[0] as BoxF;
    const boxes = now.filter((f): f is BoxF => f.kind === "cut" || f.kind === "boss");
    const hs = now.filter((f): f is HoleF => f.kind === "hole");
    const what = r.pick(["height", "blocksize", "depth", "move", "move", "size", "hole", "remove", "suppress", "insert", "insert", "insert"] as const);
    let e: Edit | null = null;
    if (what === "height") e = { type: "height", h: b.h + r.pick([-3, -2, 2, 3, 5]) };
    else if (what === "blocksize") e = { type: "blocksize", w: b.w + r.pick([-4, 0, 5, 8]), d: b.d + r.pick([-4, 0, 5, 8]) };
    else if (what === "depth" && boxes.length) { const f = r.pick(boxes); e = { type: "depth", f: f.id, h: f.kind === "boss" ? b.h + r.between(2, 9) : f.h + r.pick([-2, -1, 1, 2]) }; }
    else if (what === "move" && boxes.length) e = { type: "move", f: r.pick(boxes).id, dx: r.pick([-11, -6, -3, -1, 1, 3, 6, 11]), dy: r.pick([-6, -3, -1, 0, 1, 3, 6]) };
    else if (what === "size" && boxes.length) { const f = r.pick(boxes); e = { type: "size", f: f.id, w: f.w + r.pick([-3, -1, 2, 4, 9]), d: f.d + r.pick([-3, -1, 0, 2, 4]) }; }
    else if (what === "hole" && hs.length) { const f = r.pick(hs); e = { type: "hole", f: f.id, cx: f.cx + r.pick([-6, -2, 0, 2, 6]), cy: f.cy + r.pick([-4, 0, 4]), r: r.pick([1.5, 2, 2.5, 3]) }; }
    else if ((what === "remove" || what === "suppress") && boxes.length + hs.length) e = { type: what, f: r.pick([...boxes, ...hs]).id };
    else if (what === "insert" && inserted < 2) {
      const id = `N${inserted + 1}`;
      const shape = r.pick(["slotx", "sloty", "pocket", "window", "hole"] as const);
      // (less deep than the block is at this place in History, where its height is still the first one: a cut that comes out is kept through, `dec_feature_through_cut`)
      const h = r.between(2, Math.max(2, Math.min(b.h, base.h) - 4));
      if (shape === "slotx") e = { type: "insert", feat: { kind: "cut", id, x: -3, y: r.between(3, b.d - 7), w: b.w + 6, d: r.between(2, 4), h } };
      else if (shape === "sloty") e = { type: "insert", feat: { kind: "cut", id, x: r.between(3, b.w - 7), y: -3, w: r.between(2, 4), d: b.d + 6, h } };
      else if (shape === "pocket") e = { type: "insert", feat: { kind: "cut", id, x: r.between(2, b.w - 12), y: r.between(2, b.d - 12), w: r.between(3, 8), d: r.between(3, 8), h } };
      else if (shape === "window") e = { type: "insert", feat: { kind: "cut", id, x: r.between(2, b.w - 12), y: r.between(2, b.d - 12), w: r.between(3, 6), d: r.between(3, 6), h: 30 } };
      else e = { type: "insert", feat: { kind: "hole", id, cx: r.between(5, b.w - 5), cy: r.between(5, b.d - 5), r: r.pick([1.5, 2]) } };
    }
    if (!e) continue;
    const next = editModel(now, e);
    if (!next) continue;
    if (e.type === "insert") inserted++;
    now = next;
    spec.edits.push(e);
  }

  // one more edit, of the kinds the loop above has not: a boss put in early, or an early pick's own number changed. (From a stream of its own and put last, so that the part, the picks and the edits before it stay what they were.)
  const r2 = rng(seed + 1_000_003);
  const sized = spec.refs.filter((x) => x.kind === "push" || x.kind === "fillet" || x.kind === "chamfer");
  for (let tries = 0; tries < 20; tries++) {
    const b = now[0] as BoxF;
    let e: Edit;
    if (sized.length && r2.chance(0.6)) {
      const x = r2.pick(sized);
      e = { type: "value", ref: x.id, value: x.kind === "push" ? r2.pick([-1, 1, 2.5].filter((v) => v !== x.value)) : r2.pick([0.35, 0.45, 0.55, 0.65, 0.75]) };
    } else e = { type: "insert", feat: { kind: "boss", id: "N9", x: r2.between(2, b.w - 10), y: r2.between(2, b.d - 10), w: r2.between(3, 7), d: r2.between(3, 7), h: base.h + r2.between(2, 7) } };
    const next = editModel(now, e);
    if (!next) continue;
    spec.edits.push(e);
    break;
  }
  return spec;
}

// ---------- in words ----------

const sideWords: Record<string, string> = { x0: "left (-X) side", x1: "right (+X) side", y0: "front (-Y) side", y1: "back (+Y) side", z0: "bottom", z1: "top", wall: "round wall" };
function featWords(f: BoxF | HoleF): string {
  if (f.kind === "hole") return `${f.id}: a hole, centre (${f.cx}, ${f.cy}), radius ${f.r}, cut through`;
  if (f.kind === "base") return `${f.id}: a block ${f.w} x ${f.d}, ${f.h} high, from the origin on XY`;
  return `${f.id}: a ${f.kind === "cut" ? "cut" : "boss (joined)"} ${f.w} x ${f.d} from (${f.x}, ${f.y}) on XY, ${f.h === 30 ? "through" : `${f.h} high/deep`}`;
}
export function faceWords(id: string): string {
  const [f, side] = id.split(":") as [string, Side | "wall"];
  if (f === "A") return `the block's ${sideWords[side]}`;
  if (side === "wall") return `the wall of hole ${f}`;
  return `the ${side === "z1" && f.startsWith("F") ? "end face (floor/ceiling or top)" : sideWords[side]} of ${f}`;
}
function refWords(x: RefSpec): string {
  const two = x.face2 ? `${faceWords(x.face)} and ${faceWords(x.face2)}` : faceWords(x.face);
  switch (x.kind) {
    case "push": return `${x.id}: Push/pull ${faceWords(x.face)} by ${x.value}`;
    case "fillet": return `${x.id}: Fillet ${x.value} on the edge between ${two}`;
    case "chamfer": return `${x.id}: Chamfer ${x.value} on the edge between ${two}`;
    case "hollow": return `${x.id}: Hollow with 1 mm walls, open at ${two}`;
    case "sketch": return `${x.id}: a rectangle sketched on ${faceWords(x.face)}`;
    case "projection": return `${x.id}: ${faceWords(x.face)} projected (reference) onto the world plane parallel to it`;
    case "constraint": return x.face2 ? `${x.id}: a drawn point made coincident with the corner where ${two} meet` : `${x.id}: a drawn circle made concentric with the rim of ${x.face.split(":")[0]}`;
    case "mate": return `${x.id}: a 2 mm cube mated flush onto ${faceWords(x.face)}`;
    case "holemate": return `${x.id}: a pin mated concentric into ${faceWords(x.face)}`;
  }
}
export function editWords(e: Edit): string {
  switch (e.type) {
    case "height": return `change the block's height to ${e.h}`;
    case "blocksize": return `resize the block's sketch to ${e.w} x ${e.d}`;
    case "depth": return `change the depth of ${e.f} to ${e.h}`;
    case "move": return `move the sketch of ${e.f} by (${e.dx}, ${e.dy})`;
    case "size": return `resize the sketch of ${e.f} to ${e.w} x ${e.d}`;
    case "hole": return `change hole ${e.f}: centre (${e.cx}, ${e.cy}), radius ${e.r}`;
    case "remove": return `delete the step of ${e.f}`;
    case "suppress": return `suppress the step of ${e.f}`;
    case "value": return `change the number of the step of ${e.ref} to ${e.value}`;
    case "insert": return `go back to just after the block in History and add ${featWords(e.feat)}`;
  }
}
export function describe(s: Spec): string {
  const lines = ["Make:", `  ${featWords(s.base)}`, ...s.feats.map((f) => `  ${featWords(f)}`), "Then:", ...s.refs.map((x) => `  ${refWords(x)}`), "Then edit:", ...s.edits.map((e, i) => `  ${i + 1}. ${editWords(e)}`)];
  return lines.join("\n");
}
export { SIDES };
