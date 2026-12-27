// The kernel for a model that has mesh bodies (`dec_mesh_bodies`, `docs/mesh_body_plan.md`). The history is the only truth: the exact steps go to the exact kernel unchanged, the mesh bodies are made here from the
// kept file and the recorded steps, and the two answers are put side by side. A tool that cuts or joins a mesh body is made by the exact kernel (the same op, alone) and meshed; nothing goes back from a mesh.
// A graph with no mesh body never comes here (`hasMeshBodies`).
import type { Manifold } from "../../../../vendor/manifold/manifold.js";
import type { ExportQuality, ExportResult, KernelGraph, KernelOp, KernelResult, StepResult, Vec } from "../adapter.ts";
import { mergeAnswers } from "../merge.ts";
import { unpackShells } from "../../meshkeep.ts";
import { splitMesh } from "./split.ts";
import type { ClayMove, Prism } from "../../../math/claymove.ts";
import { clayed } from "./clay.ts";
import { trimmed } from "./molding.ts";
import { deformedBody } from "./deform.ts";
import { detailedBody } from "./detail.ts";
import { carved, carvedBody, offCarving, type SculptedFace } from "./carve.ts";
import { answerOf, boxOf, decrumbed, sealedAir, smoothed, solidFrom, stoodOff, welded, type Plain, type Surfaces } from "./solid.ts";
import { meshLibrary } from "./lib.ts";
import { viewOfMeshes } from "./drawingview.ts";
import type { ViewMesh } from "./drawingview.ts";
import type { ViewPieces, ViewRequest } from "../../../operation/drawing.ts";
import type { ViewsResult } from "../adapter.ts";

export interface ExactKernel {
  evaluate(graph: KernelGraph, tess?: { tolerance: number; angular: number; draft?: boolean; lite?: boolean }): KernelResult;
}

/** Whether a graph has anything made on triangles: a mesh body, or a carving. */
export const hasMeshBodies = (graph: KernelGraph): boolean => graph.ops.some((o) => (o.type === "importMesh" && !!o.asMesh) || o.type === "carve" || o.type === "sculpt" || o.type === "molding" || o.type === "deform" || (o.type as string) === "meshDetail");

interface Body { id: string; solid: Manifold; /** loose pieces smaller than this are taken off after each step (mm3) */ crumbs?: number }
type Report = KernelResult["ops"][number] & { note?: string };
/** Where the model stands after an op: the mesh bodies, the ids of exact bodies that have gone into mesh bodies, the last exact op, and what this op is to say. */
interface State { bodies: Body[]; /** carvings waiting: they are made on the body as all the exact steps leave it */ carves: KernelOp[]; consumed: string[]; prev: string | null; exact: KernelOp[]; report: Partial<Report> & { passed_?: boolean } }

const surfaces: Surfaces = new Map();
const kept = new Map<string, State>(); // (by everything the state was made from: a change late in the history makes only the steps after it again)
const KEPT = 60;
/** How far a tool stands off the faces it was drawn on (mm). */
const STAND_OFF = 0.001;
const EXACT_TESS = { tolerance: 0.01, angular: 0.1 };
const NOT_ON_MESH = "this cannot be done to a mesh body: it keeps its triangles, with no exact faces or edges";

function hash(text: string): string {
  let a = 2166136261, b = 5381;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; }
  return `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}.${text.length}`;
}

function keep(key: string, state: State): void {
  kept.set(key, state);
  if (kept.size <= KEPT) return;
  const [old, gone] = kept.entries().next().value as [string, State];
  kept.delete(old);
  const live = new Set([...kept.values()].flatMap((s) => s.bodies.map((b) => b.solid)));
  for (const b of gone.bodies) if (!live.has(b.solid)) { live.add(b.solid); b.solid.delete(); }
}

/** The exact kernel's answer for some of the ops (the sketches and the steps it was given so far). */
const exactAt = (exact: ExactKernel, graph: KernelGraph, ops: KernelOp[]): KernelResult => exact.evaluate({ params: graph.params, ops, names: graph.names }, { ...EXACT_TESS });

/** One body of an exact answer as triangles, each with the number of its face. */
function plainOf(r: KernelResult, body: number | null): { mesh: Plain; faces: number[] } | null {
  if (!r.mesh) return null;
  const tris: number[] = [], faces: number[] = [];
  (r.faces ?? []).forEach((f, fi) => {
    if (body !== null && (f.body ?? 0) !== body) return;
    for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }])
      for (let i = g.start; i < g.start + g.count; i += 3) { tris.push(r.mesh!.triangles[i]!, r.mesh!.triangles[i + 1]!, r.mesh!.triangles[i + 2]!); faces.push(fi); }
  });
  return tris.length ? { mesh: { vertices: r.mesh.vertices, triangles: tris }, faces } : null;
}

/** An exact body as a mesh body (it is joined or combined with one: anything with a mesh is a mesh). */
function exactBody(r: KernelResult, index: number): Body {
  const p = plainOf(r, r.bodies!.length > 1 ? index : null)!;
  const id = r.bodies![index]!.id;
  return { id, solid: solidFrom(p.mesh, { kind: "tool", op: id }, surfaces, p.faces) };
}

const strings = (v: unknown, into: Set<string>): Set<string> => {
  if (typeof v === "string") into.add(v);
  else if (v && typeof v === "object") for (const x of Object.values(v)) strings(x, into);
  return into;
};

/** The tool an extrude, revolve, loft or sweep makes, alone: the exact kernel makes it as a new body and it is meshed. Null when it cannot be made (the exact kernel says why when the op goes to it). */
function toolOf(exact: ExactKernel, graph: KernelGraph, state: State, op: KernelOp, far: number): Manifold | null {
  const refs = strings(op, new Set());
  const sketches = graph.ops.filter((o) => o.type === "sketch" && refs.has(o.id));
  const onBody = state.prev !== null && sketches.some((s) => !!s.on);
  const longer = (d: unknown): unknown => (typeof d === "number" && d ? Math.sign(d) * (Math.abs(d) + far) : d);
  const through = !!op.through; // (a cut kept through the body goes as far as there is anything)
  const alone: KernelOp = { ...op, target: undefined, mode: "new", through: undefined, walls: undefined, spare: undefined, ...(through ? { distance: longer(op.distance), ...(op.also ? { also: (op.also as Record<string, unknown>[]).map((a) => (a.distance === undefined ? a : { ...a, distance: longer(a.distance) })) } : {}) } : {}) };
  if (onBody) alone.target = state.prev!;
  const ops = [...(onBody ? state.exact : sketches.map((s) => ({ ...s, on: undefined }))), alone];
  const r = exactAt(exact, graph, ops);
  if (r.ops.find((o) => o.id === op.id)?.error || !r.bodies?.length) return null;
  const index = r.bodies.findIndex((b) => b.id === op.id || b.id.startsWith(`${op.id}.`));
  const p = plainOf(r, r.bodies.length > 1 ? Math.max(index, 0) : null);
  if (!p) return null;
  return solidFrom(stoodOff(p.mesh, p.faces, STAND_OFF), { kind: "tool", op: op.id }, surfaces, welded(p.mesh, p.faces).faces);
}

const meets = (a: Manifold, b: Manifold): boolean => { const c = a.intersect(b); const v = c.volume(); c.delete(); return v > 1e-6; };
/** Whether two solids overlap or touch: joined they are fewer pieces than apart. */
function touches(a: Manifold, b: Manifold): boolean {
  const pieces = (m: Manifold): number => { const all = m.decompose(); all.forEach((p) => p.delete()); return all.length; };
  const u = a.add(b);
  const joined = pieces(u) < pieces(a) + pieces(b);
  u.delete();
  return joined;
}

function importedBodies(op: KernelOp): Body[] {
  const shells = unpackShells(String(op.data));
  if (!shells) throw new Error("the mesh this step imported is damaged");
  const volume = (s: Plain): number => {
    let v = 0;
    const p = s.vertices, t = s.triangles;
    for (let i = 0; i < t.length; i += 3) {
      const a = 3 * t[i]!, b = 3 * t[i + 1]!, c = 3 * t[i + 2]!;
      v += p[a]! * (p[b + 1]! * p[c + 2]! - p[b + 2]! * p[c + 1]!) - p[a + 1]! * (p[b]! * p[c + 2]! - p[b + 2]! * p[c]!) + p[a + 2]! * (p[b]! * p[c + 1]! - p[b + 1]! * p[c]!);
    }
    return v / 6;
  };
  const outer = shells.filter((s) => volume(s) > 0), cavities = shells.filter((s) => volume(s) <= 0);
  const passes = Number(op.smooth ?? 0), even = (s: Plain): Plain => (passes > 0 ? smoothed(s, passes) : s);
  const out: Body[] = outer.map((s, i) => ({ id: i ? `${op.id}.${i}` : op.id, solid: solidFrom(even(s), { kind: "mesh", op: op.id }, surfaces), crumbs: Number(op.crumbs ?? 0) }));
  for (const c of cavities) { // (a sealed cavity faces inward: it is taken out of the body round it)
    const flipped = { vertices: c.vertices, triangles: Uint32Array.from(c.triangles) };
    for (let i = 0; i < flipped.triangles.length; i += 3) [flipped.triangles[i + 1], flipped.triangles[i + 2]] = [flipped.triangles[i + 2]!, flipped.triangles[i + 1]!];
    const hole = solidFrom(flipped, { kind: "mesh", op: op.id }, surfaces);
    const around = out.filter((b) => meets(b.solid, hole)).sort((a, b) => a.solid.volume() - b.solid.volume())[0];
    if (around) { const made = around.solid.subtract(hole); around.solid.delete(); around.solid = made; }
    hole.delete();
  }
  return out;
}

/** A move, turn or scale of one solid, as the exact kernel means them. */
function placed(solid: Manifold, mode: string, v: number, axis: number, pivot: Vec, dir: number[] | undefined, vec: number[] | undefined): Manifold {
  if (mode === "move") return solid.translate((vec ?? [0, 1, 2].map((i) => (i === axis ? v : 0))) as Vec);
  if (mode === "scale") {
    if (!(v > 1e-6)) throw new Error("scale must be positive");
    const at = solid.translate([-pivot[0], -pivot[1], -pivot[2]]), grown = at.scale(v);
    const back = grown.translate(pivot);
    at.delete(); grown.delete();
    return back;
  }
  const about = dir ?? [0, 1, 2].map((i) => (i === axis ? 1 : 0));
  const l = Math.hypot(...about) || 1, [x, y, z] = [about[0]! / l, about[1]! / l, about[2]! / l];
  const a = (v * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), C = 1 - c;
  // (the matrix by rows)
  const R = [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]];
  const t = [0, 1, 2].map((i) => pivot[i]! - (R[i]![0]! * pivot[0] + R[i]![1]! * pivot[1] + R[i]![2]! * pivot[2]));
  // (Manifold takes the columns one after another, the move last)
  return solid.transform([R[0]![0]!, R[1]![0]!, R[2]![0]!, 0, R[0]![1]!, R[1]![1]!, R[2]![1]!, 0, R[0]![2]!, R[1]![2]!, R[2]![2]!, 0, t[0]!, t[1]!, t[2]!, 1]);
}

const MAKES = new Set(["extrude", "revolve", "loft", "sweep"]);

/** How a step moves a face, for the clay on it: a flat face pushed or pulled, a round wall resized; and whether that cuts the clay or stretches it (unsaid: a flat face cuts, a round wall stretches). */
function moveOf(op: KernelOp): ClayMove | null {
  const ref = op.ref as { n?: number[]; d?: number; axis?: number; center?: number[]; radius?: number; lo?: number; hi?: number; convex?: boolean } | undefined;
  if (op.type === "extrude" && op.prism) return { cut: true, prism: op.prism as Prism };
  if ((op.type === "faceExtend" || op.type === "faceExtrude") && !op.region && ref?.n && ref.d !== undefined) return { cut: op.clay !== "stretch", flat: { n: ref.n, d: ref.d, by: Number(op.distance) } };
  if (op.type === "cylRadius" && ref?.center && ref.radius && typeof op.delta === "number") {
    const out = ref.convex !== false;
    return { cut: op.clay === "cut", round: { axis: ref.axis!, center: ref.center, radius: ref.radius, to: ref.radius + (out ? op.delta : -op.delta), lo: ref.lo!, hi: ref.hi!, out } };
  }
  return null;
}

/** One op made: what the mesh side does, and what goes on to the exact kernel. */
function step(exact: ExactKernel, graph: KernelGraph, state: State, op: KernelOp, atOp: (id: string) => State | undefined): State {
  let { bodies, carves, consumed, prev, exact: given } = state;
  const report: State["report"] = {};
  const target = typeof op.target === "string" ? op.target : undefined;
  const pass = (o: KernelOp = op): void => {
    const sent = { ...o, ...(target ? { target: prev ?? undefined } : {}) };
    given = [...given, sent];
    if (o.type !== "sketch") prev = o.id;
    report.passed_ = true;
  };
  const meshNamed = (name: unknown): Body | undefined => (typeof name === "string" ? bodies.find((b) => b.id === name) : undefined);
  const spared = new Set((op.spare as string[] | undefined) ?? []);
  const worked = bodies.filter((b) => !spared.has(b.id));
  const replace = (from: Body[], made: Body[]): void => { bodies = [...bodies.filter((b) => !from.includes(b)), ...made]; };

  // a step that works on the triangles of a carved body (a split, a Boolean) turns it into a mesh body first: the carving is made now, on the body as it is
  const clay = op.type === "sculpt" && !op.ref && unpackShells(String(op.data))?.length === 2; // (material added and scraped away, on a body that stays exact underneath)
  if (carves.length && prev && (op.type === "split" || op.type === "deform" || op.type === "combine" || (op.type === "sculpt" && !op.ref && !clay))) {
    const r = exactAt(exact, graph, given);
    for (const [index, b] of (r.bodies ?? []).entries()) {
      const mine = carves.filter((c) => carvedBody(r, c) === b.id);
      const named = op.type === "combine" ? (op.bodies as string[]).includes(b.id) : !op.body || op.body === b.id;
      if (!mine.length || !named) continue;
      bodies = [...bodies, { id: b.id, solid: carved(r, index, mine, surfaces, () => {}) }];
      consumed = [...consumed, b.id];
      carves = carves.filter((c) => !mine.includes(c));
    }
  }

  if ((op.type as string) === "meshDetail") {
    const old = meshNamed(String(op.body));
    if (!old) throw new Error("the mesh body this detail was set on is gone");
    const made = { ...old, solid: detailedBody(old.solid, Number((op as { percent?: unknown }).percent), op.id, surfaces) };
    bodies = bodies.map((b) => (b === old ? made : b));
  } else if (op.type === "deform") {
    // (an exact body becomes a mesh body: it has no exact faces once bent)
    const id = String(op.body), old = meshNamed(id);
    let from = old;
    if (!from) {
      const now = prev && !consumed.includes(id) ? exactAt(exact, graph, given) : null, i = now?.bodies?.findIndex((b) => b.id === id) ?? -1;
      if (!now || i < 0) throw new Error("the body this cage was put round is gone");
      from = exactBody(now, i);
    }
    const made = { ...from, solid: deformedBody(from.solid, op, surfaces) };
    if (old) bodies = bodies.map((b) => (b === old ? made : b));
    else { from.solid.delete(); consumed = [...consumed, id]; bodies = [...bodies, made]; }
  } else if (op.type === "molding") {
    const old = meshNamed(op.body);
    if (old) bodies = bodies.map((b) => (b === old ? { ...old, solid: trimmed(old.solid, op, surfaces) } : b));
    else {
      if (!prev || consumed.includes(String(op.body))) throw new Error("the body this trim was traced on is gone");
      carves = [...carves, op];
    }
  } else if (op.type === "sculpt" && op.ref) { // (one face: the body under it stays exact, like a carving)
    if (!prev) throw new Error("a face is sculpted on an exact body");
    carves = [...carves, op];
  } else if (clay) {
    const id = String(op.body);
    const old = meshNamed(id);
    if (old) {
      const copy = old.solid.translate([0, 0, 0]);
      const made = { ...old, solid: clayed(copy, String(op.data), op.id, surfaces) };
      bodies = bodies.map((b) => (b === old ? made : b));
    } else {
      const now = prev && !consumed.includes(id) ? (exactAt(exact, graph, given).bodies ?? []) : [];
      const b = now.find((x) => x.id === id) ?? (now.length === 1 ? now[0] : undefined);
      if (!b) throw new Error("the body this sculpting was made on is gone");
      carves = [...carves, { ...op, was: { min: b.min, max: b.max } } as KernelOp];
    }
  } else if (op.type === "sculpt") {
    const shell = unpackShells(String(op.data))?.[0];
    if (!shell) throw new Error("the sculpted mesh in this step is damaged");
    const id = String(op.body);
    const old = meshNamed(id);
    if (!old) {
      if (!prev || consumed.includes(id) || !(exactAt(exact, graph, given).bodies ?? []).some((b) => b.id === id)) throw new Error("the body this sculpting was made on is gone");
      consumed = [...consumed, id];
    }
    const made = { id, solid: solidFrom(shell, { kind: "mesh", op: op.id }, surfaces) };
    bodies = old ? bodies.map((b) => (b === old ? made : b)) : [...bodies, made];
  } else if (op.type === "carve") {
    if (!prev) throw new Error("a carving goes on a face of an exact body");
    carves = [...carves, op];
  } else if (op.type === "sketch") pass(prev ? op : { ...op, on: undefined }); // (with no exact body a face it was drawn on is a mesh body's: its own plane is used)
  else if (op.type === "importMesh" && op.asMesh) bodies = [...bodies, ...importedBodies(op)];
  else if (op.type === "clear") { bodies = []; carves = []; consumed = []; if (prev) pass(); }
  else if (MAKES.has(op.type)) {
    const mode = String(op.mode ?? "add");
    const box = boxOf(worked.map((b) => b.solid));
    const far = box ? Math.hypot(...[0, 1, 2].map((i) => box.max[i]! - box.min[i]!)) * 2 + 100 : 0;
    const tool = mode === "new" || !worked.length ? null : toolOf(exact, graph, state, op, far);
    if (!tool) {
      if (mode === "cut" && !prev) throw new Error("the cut does not meet any body");
      pass(!prev && mode !== "new" ? { ...op, mode: "add" } : op);
    } else {
      const solids = prev ? exactAt(exact, graph, given) : null;
      const exactMet = (solids?.bodies ?? []).flatMap((b, i) => {
        if (consumed.includes(b.id) || spared.has(b.id)) return [];
        const p = plainOf(solids!, solids!.bodies!.length > 1 ? i : null);
        if (!p) return [];
        const s = solidFrom(p.mesh, { kind: "tool", op: b.id }, surfaces, p.faces);
        const hit = mode === "cut" ? meets(tool, s) : touches(tool, s);
        const overlap = hit && meets(tool, s);
        s.delete();
        return hit ? [{ index: i, id: b.id, overlap }] : [];
      });
      const cut = worked.filter((b) => meets(b.solid, tool));
      // (what the kernel does for a pull that does not say: a cut as soon as it goes into the body, a new piece while it only touches it or stands apart)
      const cutting = mode === "cut" || (mode === "cutOrAdd" && (cut.length > 0 || exactMet.some((e) => e.overlap)));
      if (cutting) {
        if (cut.length) {
          replace(cut, cut.map((b) => ({ id: b.id, solid: b.solid.subtract(tool) })).filter((b) => !b.solid.isEmpty()));
          report.used = "cut"; report.cutInto = cut.map((b) => b.id);
        }
        if (prev && (exactMet.some((e) => e.overlap) || !cut.length)) pass({ ...op, mode: "cut" });
        else if (!cut.length) throw new Error("the cut does not meet any body");
      } else {
        const joined = worked.filter((b) => touches(b.solid, tool));
        if (joined.length) {
          const others = exactMet.map((e) => exactBody(solids!, e.index));
          let made = tool;
          for (const b of [...joined, ...others]) made = made.add(b.solid);
          consumed = [...consumed, ...others.map((b) => b.id)];
          others.forEach((b) => b.solid.delete());
          replace(joined, [{ id: joined[0]!.id, solid: made }]);
          report.used = "add";
        } else pass(!prev ? { ...op, mode: "add" } : op);
      }
      if (!bodies.some((b) => b.solid === tool)) tool.delete();
    }
    // (a slash takes its shape out of the sculpting on an exact body as well, `dec_slash`)
    const slashed = moveOf(op);
    if (slashed) carves = carves.map((c) => (c.was ? { ...c, moves: [...((c.moves as ClayMove[] | undefined) ?? []), slashed] } as KernelOp : c));
  } else if (op.type === "transform") {
    const one = meshNamed(op.body);
    // (a trim not yet made on an exact body goes where the body goes)
    const place = { mode: String(op.mode), value: Number(op.value ?? 0), axis: Number(op.axis ?? 0), pivot: (op.pivot ?? [0, 0, 0]) as Vec, dir: op.dir, vec: op.vec };
    const moveTrims = (pivot: Vec | undefined): void => { carves = carves.map((c) => (c.type === "molding" && (!op.body || c.body === op.body) ? { ...c, places: [...((c.places as object[] | undefined) ?? []), { ...place, ...(pivot ? { pivot } : {}) }] } as KernelOp : c)); };
    if (op.body && !one) { if (!prev) throw new Error("that body is not there any more"); moveTrims(op.pivot as Vec | undefined); pass(); }
    else {
      const who = one ? [one] : worked;
      let pivot = op.pivot as Vec | undefined;
      if (op.mode !== "move") {
        const from = op.pivotFrom as { op: string; offset: number[] } | undefined;
        const were = from ? atOp(from.op) ?? state : state;
        const boxes = who.map((w) => were.bodies.find((b) => b.id === w.id)?.solid ?? w.solid);
        const ex = !one && were.prev ? exactAt(exact, graph, were.exact).bbox : null;
        const mb = boxOf(boxes);
        const min = [0, 1, 2].map((i) => Math.min(mb?.min[i] ?? Infinity, ex?.min[i] ?? Infinity)), max = [0, 1, 2].map((i) => Math.max(mb?.max[i] ?? -Infinity, ex?.max[i] ?? -Infinity));
        const middle = [0, 1, 2].map((i) => (min[i]! + max[i]!) / 2) as Vec;
        if (from) pivot = middle.map((x, i) => x + Number(from.offset[i] ?? 0)) as Vec;
        pivot ??= middle;
        report.pivot = pivot;
      }
      replace(who, who.map((b) => ({ id: b.id, solid: placed(b.solid, String(op.mode), Number(op.value ?? 0), Number(op.axis ?? 0), (pivot ?? [0, 0, 0]) as Vec, op.dir as number[] | undefined, op.vec as number[] | undefined) })));
      if (!one && prev) { moveTrims(pivot); pass({ ...op, ...(pivot ? { pivot, pivotFrom: undefined } : {}) }); }
    }
  } else if (op.type === "combine" && (op.bodies as string[]).some((n) => meshNamed(n))) {
    const mode = String(op.mode);
    if (mode === "regions") throw new Error("choosing regions is not made for mesh bodies: use Add, Subtract or Intersect");
    const solids = prev ? exactAt(exact, graph, given) : null;
    const names = op.bodies as string[];
    const found = names.map((n) => {
      const mesh = meshNamed(n);
      if (mesh) return { body: mesh, exact: false };
      const i = solids?.bodies?.findIndex((b) => b.id === n) ?? -1;
      if (i < 0 || consumed.includes(n)) throw new Error("select two or more bodies (one of them is not there any more)");
      return { body: exactBody(solids!, i), exact: true };
    });
    const minus = mode === "marks" ? new Set((op.minus as string[] | undefined) ?? []) : new Set(mode === "subtract" ? names.slice(1) : []);
    const adds = found.filter((f) => !minus.has(f.body.id)), takes = found.filter((f) => minus.has(f.body.id));
    if (!adds.length) throw new Error("there is no body left to take the others from");
    const { Manifold } = meshLibrary();
    let made = mode === "intersect" ? Manifold.intersection(found.map((f) => f.body.solid)) : Manifold.union(adds.map((f) => f.body.solid));
    if (mode !== "intersect") for (const t of takes) { const less = made.subtract(t.body.solid); made.delete(); made = less; }
    if (made.isEmpty()) throw new Error("nothing is left of the bodies");
    const beside = new Set(op.keep === 1 ? names.slice(1) : ((op.kept as string[] | undefined) ?? []));
    const used = found.filter((f) => !beside.has(f.body.id));
    consumed = [...consumed, ...used.filter((f) => f.exact).map((f) => f.body.id)];
    replace(used.filter((f) => !f.exact).map((f) => f.body), [{ id: names[0]!, solid: made }]);
    found.filter((f) => f.exact).forEach((f) => f.body.solid.delete());
  } else if (op.type === "split" && (meshNamed(op.body) || (!op.body && bodies.length === 1 && (!prev || consumed.length > 0)))) {
    const target = meshNamed(op.body) ?? bodies[0]!;
    const made = splitMesh(target.solid, op, surfaces);
    bodies = [...(op.inplace ? bodies.filter((b) => b !== target) : bodies), ...made.pieces.map((solid, i) => ({ id: i ? `${op.id}.${i}` : op.id, solid })).filter((p) => { const gone = (op.gone as string[] | undefined)?.includes(p.id); if (gone) p.solid.delete(); return !gone; })]; // (`gone`: pieces deleted since; the others keep their names)
    if (made.note) report.note = made.note;
  } else {
    // every other step works on exact faces and edges: on a mesh body it says so, never something else in its place
    if (meshNamed(op.body) || meshNamed(op.ofBody) || !prev) throw new Error(op.type === "pattern" ? "copies of a mesh body are not made yet" : NOT_ON_MESH);
    pass();
    // (what a push or a pull does to the clay is the step's own choice; anything else that cuts, cuts through the clay)
    const move = moveOf(op);
    if (move) carves = carves.map((c) => (c.was && (!op.ofBody || c.body === op.ofBody) ? { ...c, moves: [...((c.moves as ClayMove[] | undefined) ?? []), move] } as KernelOp : c));
    if (op.type === "pattern" && !op.body && bodies.length) report.note = "the mesh bodies were not repeated: copies are made of exact bodies only";
  }
  // what the step left behind on the bodies it changed: crumbs taken off (only where the import asks for it), and air sealed inside is said
  const changed = bodies.filter((b) => !state.bodies.includes(b));
  if (changed.length) {
    let taken = 0, dust = 0, air = 0;
    bodies = bodies.flatMap((b) => {
      if (!changed.includes(b)) return [b];
      // (a body made of an earlier one keeps its setting)
      const under = b.crumbs ?? state.bodies.find((w) => w.id === b.id)?.crumbs ?? 0;
      // (the whole body under the size is a crumb too: an import of several shells makes a body of each)
      if (under > 0 && b.solid.volume() < under) { taken++; dust += b.solid.volume(); return []; }
      const clean = decrumbed(b.solid, under);
      taken += clean.taken; dust += clean.volume;
      air += sealedAir(clean.solid);
      return [{ ...b, solid: clean.solid, crumbs: under }];
    });
    const notes = [report.note, taken ? `crumbs removed: ${taken} (${dust.toFixed(1)} mm³)` : undefined, air > 1 ? `air is sealed inside, ${(air / 1000).toFixed(1)} cm³: a resin print needs a drain hole (drill one)` : undefined].filter((x): x is string => !!x);
    if (notes.length) report.note = notes.join("; ");
  }
  return { bodies, carves, consumed, prev, exact: given, report };
}

/** The history walked: the state after each op, the mesh side's failures, and the last state. */
function walk(exact: ExactKernel, graph: KernelGraph): { last: State; reports: Map<string, Partial<Report> & { ms: number; passed_?: boolean }> } {
  let state: State = { bodies: [], carves: [], consumed: [], prev: null, exact: [], report: {} };
  let key = "";
  const states = new Map<string, State>();
  const reports = new Map<string, Partial<Report> & { ms: number; passed_?: boolean }>();
  for (const op of graph.ops) {
    const t0 = performance.now();
    key = hash(`${key}|${JSON.stringify(typeof op.data === "string" ? { ...op, data: hash(op.data) } : op)}`);
    let next = kept.get(key);
    if (!next) {
      try {
        next = step(exact, graph, state, op, (id) => states.get(id));
        keep(key, next);
      } catch (e) {
        next = { ...state, report: { error: e instanceof Error ? e.message : String(e) } };
      }
    }
    state = next;
    states.set(op.id, state);
    reports.set(op.id, { ...state.report, ms: performance.now() - t0 });
  }
  return { last: state, reports };
}

/** The carvings made on an exact answer: the carved bodies as solids, and the exact edges and corners they keep. */
function carveAll(r: KernelResult, carves: readonly KernelOp[], consumed: readonly string[], failed: (op: string, why: string) => void, sculpted?: Record<string, SculptedFace>): { id: string; solid: Manifold; kept: ReturnType<typeof offCarving> }[] {
  const placed = new Set<string>();
  const out = (r.bodies ?? []).flatMap((b, index) => {
    if (consumed.includes(b.id)) return [];
    const mine = carves.filter((c) => carvedBody(r, c) === b.id);
    mine.forEach((c) => placed.add(c.id));
    if (!mine.length) return [];
    const solid = carved(r, index, mine, surfaces, failed, sculpted);
    return [{ id: b.id, solid, kept: offCarving(r, index, mine, solid) }];
  });
  for (const c of carves) if (!placed.has(c.id)) failed(c.id, "the face this carving is on is gone");
  return out;
}

/** An answer without the bodies of the given ids. */
function without(r: KernelResult, gone: readonly string[]): KernelResult {
  if (!gone.length || !r.bodies || !r.mesh) return r;
  const parts = r.bodies.map((b, i) => ({ b, i })).filter((x) => !gone.includes(x.b.id)).map(({ b, i }) => {
    const p = plainOf(r, r.bodies!.length > 1 ? i : null)!;
    const faces: NonNullable<KernelResult["faces"]> = [];
    let at = 0;
    for (const f of r.faces ?? []) {
      if (r.bodies!.length > 1 && (f.body ?? 0) !== i) continue;
      const ranges = (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }];
      const n = ranges.reduce((a, g) => a + g.count, 0);
      faces.push({ ...f, start: at, count: n, ranges: undefined, body: 0 });
      at += n;
    }
    return { ...r, ops: [], bodies: [b], faces, volume: b.volume, bbox: { min: b.min, max: b.max }, mesh: { ...r.mesh!, triangles: new Uint32Array(p.mesh.triangles), sharp: undefined }, edges: (r.edges ?? []).filter((e) => (e.body ?? 0) === i).map((e) => ({ ...e, body: 0 })), vertices: (r.vertices ?? []).filter((_, k) => (r.vertexBodies?.[k] ?? 0) === i), vertexBodies: undefined };
  });
  const merged = mergeAnswers(parts);
  return { ...r, mesh: merged.mesh, faces: merged.faces, edges: merged.edges, vertices: merged.vertices, vertexBodies: merged.vertexBodies, bodies: merged.bodies, volume: merged.volume, bbox: merged.bbox };
}

export function evaluateWithMesh(exact: ExactKernel, graph: KernelGraph, tess?: Parameters<ExactKernel["evaluate"]>[1]): KernelResult {
  const t0 = performance.now();
  const { last, reports } = walk(exact, graph);
  const whole = exact.evaluate({ ...graph, ops: last.exact }, tess);
  const sculpted: Record<string, SculptedFace> = {};
  const made = last.carves.length ? carveAll(whole, last.carves, last.consumed, (id, why) => reports.set(id, { ...reports.get(id)!, error: why }), sculpted) : [];
  const answer = without(whole, [...last.consumed, ...made.map((m) => m.id)]);
  const carvedAnswer = answerOf(made, surfaces);
  // (a carved body keeps the exact edges and corners that are not on a carved face)
  if (carvedAnswer.bodies) {
    carvedAnswer.edges = made.flatMap((m, body) => m.kept.edges.map((e) => ({ ...e, pts: e.pts.slice(), body })));
    carvedAnswer.vertices = made.flatMap((m) => m.kept.vertices);
    carvedAnswer.vertexBodies = made.flatMap((m, body) => m.kept.vertices.map(() => body));
  }
  const both = mergeAnswers([answer, carvedAnswer, answerOf(last.bodies, surfaces)]);
  const fromExact = new Map(answer.ops.map((o) => [o.id, o]));
  const ops = graph.ops.map((o): Report => {
    const mine = reports.get(o.id)!;
    const theirs = mine.passed_ ? fromExact.get(o.id) : undefined;
    const { passed_: _, ...said } = mine;
    const cutInto = [...(theirs?.cutInto ?? []), ...(said.cutInto ?? [])];
    return { id: o.id, type: o.type, error: null, ...theirs, ...said, ...(said.error ? {} : { error: theirs?.error ?? null }), ...(cutInto.length ? { cutInto } : {}), ms: said.ms + (theirs?.ms ?? 0) };
  });
  return { ...answer, ...both, ...(Object.keys(sculpted).length ? { sculpted } : {}), ...(whole.faceNames ? { faceNames: whole.faceNames, edgeNames: whole.edgeNames } : {}), ops, finalId: graph.ops.at(-1)?.id ?? null, ...(answer.sections ? { sections: answer.sections, sectionSheets: answer.sectionSheets } : {}), totalMs: performance.now() - t0 };
}

export function exportWithMesh(exact: ExactKernel, exportExact: (graph: KernelGraph, quality: ExportQuality) => ExportResult, graph: KernelGraph, quality: ExportQuality): ExportResult {
  const state = walk(exact, graph).last;
  const wanted = quality.bodies?.length ? new Set(quality.bodies) : null;
  const exactAnswer = state.prev ? exactAt(exact, graph, state.exact) : null;
  const made = exactAnswer && state.carves.length ? carveAll(exactAnswer, state.carves, state.consumed, () => {}) : [];
  const mesh = [...state.bodies, ...made].filter((b) => !wanted || wanted.has(b.id));
  const vertices: number[] = [], triangles: number[] = [], faces: { start: number; count: number }[] = [];
  let volume = 0;
  const add = (v: ArrayLike<number>, t: ArrayLike<number>, f: readonly { start: number; count: number }[]): void => {
    const base = vertices.length / 3, at = triangles.length;
    for (let i = 0; i < v.length; i++) vertices.push(v[i]!);
    for (let i = 0; i < t.length; i++) triangles.push(t[i]! + base);
    for (const g of f) faces.push({ start: g.start + at, count: g.count });
  };
  const exactIds = (exactAnswer?.bodies ?? []).map((b) => b.id).filter((id) => !state.consumed.includes(id) && !made.some((m) => m.id === id) && (!wanted || wanted.has(id)));
  if (exactIds.length) {
    const r = exportExact({ ...graph, ops: state.exact }, { ...quality, bodies: exactIds });
    if (!r.ok) return r;
    add(r.vertices, r.triangles, r.faces ?? []);
    volume += r.volume;
  }
  const m = answerOf(mesh, surfaces);
  if (m.mesh) { add(m.mesh.vertices, m.mesh.triangles, m.faces!); volume += m.volume ?? 0; }
  if (!triangles.length) return { ok: false, error: "there is nothing to export" };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) { const k = i % 3; if (vertices[i]! < lo[k]!) lo[k] = vertices[i]!; if (vertices[i]! > hi[k]!) hi[k] = vertices[i]!; }
  return { ok: true, vertices: new Float32Array(vertices), triangles: new Uint32Array(triangles), faces, volume, bbox: { min: lo as Vec, max: hi as Vec } };
}

/**
 * The views of a drawing of a model with mesh bodies. A view of exact bodies alone is made by the exact kernel, as ever. A view with a mesh body or a carved body in it is made from triangles
 * (`drawingview.ts`), its exact bodies too. A request with no bodies named is of all of them.
 */
export function viewsWithMesh(exact: ExactKernel, exactViews: (graph: KernelGraph, requests: ViewRequest[]) => ViewsResult, exportExact: (graph: KernelGraph, quality: ExportQuality) => ExportResult, graph: KernelGraph, requests: ViewRequest[]): ViewsResult {
  const state = walk(exact, graph).last;
  const whole = state.prev ? exactAt(exact, graph, state.exact) : null;
  const carved = whole ? state.carves.map((c) => carvedBody(whole, c)) : [];
  const onTriangles = new Set([...state.bodies.map((b) => b.id), ...carved]);
  const all = [...new Set([...(whole?.bodies ?? []).map((b) => b.id).filter((id) => !state.consumed.includes(id)), ...state.bodies.map((b) => b.id)])];
  const meshes = new Map<string, ViewMesh>();
  const views: ViewPieces[] = [];
  for (const r of requests) {
    const wanted = r.bodies.length ? r.bodies : all;
    if (!wanted.some((id) => onTriangles.has(id))) {
      const made = exactViews({ ...graph, ops: state.exact }, [{ ...r, bodies: r.bodies.length ? r.bodies : all }]);
      if (!made.ok) return made;
      views.push(...made.views);
      continue;
    }
    const seen: ViewMesh[] = [];
    for (const id of wanted) {
      let m = meshes.get(id);
      if (!m) {
        const got = exportWithMesh(exact, exportExact, graph, { ...VIEW_QUALITY, bodies: [id] });
        if (!got.ok) return { ok: false, error: got.error };
        m = { vertices: got.vertices, triangles: got.triangles, ...(onTriangles.has(id) ? {} : { faces: got.faces ?? [] }) };
        meshes.set(id, m);
      }
      const by = r.apart?.[id];
      seen.push(by ? { ...m, vertices: Array.from(m.vertices, (v, i) => v + by[i % 3]!) } : m);
    }
    try {
      views.push({ id: r.id, ...viewOfMeshes(seen, r.n, r.x) });
    } catch (e) {
      return { ok: false, error: `the kernel could not make a view: ${e instanceof Error ? e.message : String(e)}` };
    }
  }
  return { ok: true, views };
}
/** How finely an exact body is meshed for a view made on triangles. */
const VIEW_QUALITY = { tolerance: 0.02, angular: 0.1 };

const NO_STEP = "a mesh body has no exact surfaces to write as STEP, IGES or BREP: export it as STL, 3MF or OBJ";

/** STEP and the like are exact: the exact bodies only, and a refusal when only mesh bodies are asked for. */
export function stepGraph(exact: ExactKernel, graph: KernelGraph, bodies: string[] | undefined): { graph: KernelGraph; bodies: string[] | undefined } | StepResult {
  const state = walk(exact, graph).last;
  const have = state.prev ? (exactAt(exact, graph, state.exact).bodies ?? []).map((b) => b.id).filter((id) => !state.consumed.includes(id)) : [];
  // (a carved body's carving is triangles: it is not written as if it were not there)
  const whole = state.carves.length ? exactAt(exact, graph, state.exact) : null;
  const carvedIds = new Set(whole ? state.carves.map((c) => carvedBody(whole, c)) : []);
  const wanted = (bodies?.length ? have.filter((id) => bodies.includes(id)) : have).filter((id) => !carvedIds.has(id));
  if (!wanted.length) return { ok: false, error: NO_STEP };
  return { graph: { ...graph, ops: state.exact }, bodies: wanted };
}
