// The Smooth cage tool (`dec_smooth_cage`): four-cornered faces of a part, flat or round (one, or several joined along their edges) become a surface shaped through a net (`math/cage.ts`). In hand it is brushed as a sculpting is, so it answers as one (`Sculpting`),
// and Done keeps a History step `cage`, from which the kernel makes the face an exact spline surface.
import { images, moved, type MirrorAxes } from "../math/mirror.ts";
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { brushNet, copyNet, cornersOf, dataOf, dragNet, flatNet, frameOf, holdNet, makeLine, netLines, netMesh, netOf, roundData, roundNet, type CageBrush, type CageData, type Hold, type Net, type RoundData, type RoundPatch, type V3 } from "../math/cage.ts";
import { brushMulti, creaseMulti, dragMulti, flatMulti, holdMulti, multiData, multiLines, multiMesh, multiOf, type Face, type Multi, type MultiHold } from "../math/multicage.ts";
import { MAX_SCULPT_TRIANGLES, type Brush } from "../math/sculptmesh.ts";
import { sculptAnywhere, type Sculpting } from "./sculpt.ts";

export const CAGE_ID = "tool:cage";

interface KernelAnswer {
  mesh?: { vertices: ArrayLike<number>; normals: ArrayLike<number>; triangles: ArrayLike<number> } | null;
  faces?: readonly { start: number; count: number; body?: number; n?: ArrayLike<number>; d?: number; ranges?: unknown; patches?: RoundPatch[] }[] | null;
  bodies?: readonly { id: string }[] | null;
}
type Shape = { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array };

/** The newest step, when it is a cage: it is opened again. */
export const lastCage = (s: Scene): Scene["steps"][number] | null => (s.steps[s.steps.length - 1]?.type === "cage" ? s.steps[s.steps.length - 1]! : null);
/** Whether the tool has something to work on: a flat face selected, or the cage just made. */

type Picked = { n: readonly number[]; d: number; name?: string; body: string; near: number[] };
/** The round faces of the selection, each with the points of its picture. */
function roundFaces(s: Scene, selection: readonly Ref[]): { body: string; points: readonly number[] }[] {
  return selection.flatMap((r) => {
    const p = s.parts[r];
    if (p?.kind !== "plane" || p.origin !== "body" || p.kernelPlane || !(p.curved || p.round || p.rounded) || !p.mesh?.length) return [];
    const body = p.of ? s.parts[p.of] : undefined;
    return [{ body: body?.kind === "body" ? body.id ?? "" : "", points: p.mesh }];
  });
}
/** The flat faces of the selection. */
function flatFaces(s: Scene, selection: readonly Ref[]): Picked[] {
  return selection.flatMap((r): Picked[] => {
    const p = s.parts[r];
    if (p?.kind !== "plane" || p.origin !== "body" || !p.kernelPlane) return [];
    const body = p.of ? s.parts[p.of] : undefined;
    const pts = p.mesh ?? [], near = [0, 1, 2].map((k) => { let t = 0, n = 0; for (let i = k; i < pts.length; i += 3) { t += pts[i]!; n++; } return n ? t / n : p.at[k]!; });
    return [{ n: p.kernelPlane.n, d: p.kernelPlane.d, ...(p.stable ? { name: p.stable } : {}), body: body?.kind === "body" ? body.id ?? "" : "", near }];
  });
}

const trianglesOf = (all: NonNullable<KernelAnswer["mesh"]>, f: NonNullable<KernelAnswer["faces"]>[number]): number[] => {
  const out: number[] = [];
  for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = g.start; i < g.start + g.count; i++) out.push(all.triangles[i]!);
  return out;
};
const middle = (all: NonNullable<KernelAnswer["mesh"]>, tris: readonly number[]): number[] => [0, 1, 2].map((k) => tris.reduce((t, i) => t + all.vertices[3 * i + k]!, 0) / Math.max(1, tris.length));
const shapeOf = (all: NonNullable<KernelAnswer["mesh"]>, triangles: number[]): Shape => ({ vertices: Float32Array.from(all.vertices), normals: Float32Array.from(all.normals), triangles: Uint32Array.from(triangles) });

export type Caged = { ok: true; job: Sculpting } | { ok: false; why: string };

/** The job of the tool: with several faces selected, on those; else on every face of the body that can take one (a selected face only says which body), going on with the cage made just before. */
export function caging(s: Scene, answer: KernelAnswer | null | undefined, selection: readonly Ref[], lines: () => boolean): Caged {
  const all = answer?.mesh;
  if (!all || !answer.faces) return { ok: false, why: "Smooth cage: wait for the model to be worked out, then try again" };
  const picked = flatFaces(s, selection), rounds = roundFaces(s, selection), last = lastCage(s);
  const chosen = selection.map((r) => s.parts[r]).find((p) => p?.kind === "body");
  const selected = chosen?.kind === "body" ? chosen.id ?? "" : "";
  // (one face selected does not limit the cage: a right click on a face leaves it so, and the brush is to go on round the corners)
  const one = picked.length + rounds.length === 1 ? (picked[0] ?? rounds[0]!).body : "";
  if (picked.length + rounds.length > 1) {
    const body = (picked[0] ?? rounds[0]!).body;
    if ([...picked, ...rounds].some((p) => p.body !== body)) return { ok: false, why: "Select faces of one body" };
    const index = Math.max(0, answer.bodies?.findIndex((b) => b.id === body) ?? 0);
    const ofBody = answer.faces.map((f, i) => ({ f, i })).filter(({ f }) => answer.bodies!.length < 2 || (f.body ?? 0) === index);
    const no: Caged = { ok: false, why: "Select faces with four corners" };
    const taken = new Set<number>(), flats: { corners: V3[]; ref: Ref3 }[] = [], curved: RoundPatch[] = [];
    for (const p of picked) {
      const flat = ofBody.filter(({ f }) => f.n && f.d !== undefined && f.n[0]! * p.n[0]! + f.n[1]! * p.n[1]! + f.n[2]! * p.n[2]! > 0.999 && Math.abs(f.d - p.d) < 0.01);
      const far = (i: number): number => Math.hypot(...middle(all, trianglesOf(all, answer.faces![i]!)).map((v, k) => v - p.near[k]!));
      const at = flat.sort((a, b) => far(a.i) - far(b.i))[0];
      if (at?.f.patches) { if (!taken.has(at.i)) { taken.add(at.i); curved.push(...at.f.patches); } continue; } // (a round end)
      const corners = at && cornersOf(all.vertices, trianglesOf(all, at.f));
      if (!at || !corners) return no;
      if (taken.has(at.i)) continue;
      taken.add(at.i);
      const point = [0, 1, 2].map((k) => corners.reduce((t, c) => t + c[k]!, 0) / 4);
      flats.push({ corners, ref: { n: [...p.n], d: p.d, point, ...(p.name ? { name: p.name } : {}) } });
    }
    for (const r of rounds) {
      // (the kernel's face whose triangles the picture's points lie on)
      const step = 3 * Math.max(1, Math.floor(r.points.length / 90));
      const off = (f: NonNullable<KernelAnswer["faces"]>[number]): number => {
        const own = trianglesOf(all, f);
        let sum = 0;
        for (let k = 0; k + 2 < r.points.length; k += step) {
          let least = Infinity;
          for (const v of own) least = Math.min(least, (all.vertices[3 * v]! - r.points[k]!) ** 2 + (all.vertices[3 * v + 1]! - r.points[k + 1]!) ** 2 + (all.vertices[3 * v + 2]! - r.points[k + 2]!) ** 2);
          sum += least;
        }
        return sum;
      };
      const at = ofBody.filter(({ f }) => !f.n).map((x) => ({ ...x, off: off(x.f) })).sort((a, b) => a.off - b.off)[0];
      if (!at?.f.patches) return no;
      if (taken.has(at.i)) continue;
      taken.add(at.i);
      curved.push(...at.f.patches);
    }
    return { ok: true, job: onFaces(all, answer.faces, taken, flats, curved, body, lines) };
  }
  const chosenBody = selected || one;
  const bodies = answer.bodies ?? [], none: Caged = { ok: false, why: "This body has no faces a cage can take" };
  if (last && (!chosenBody || chosenBody === last.params.body)) return { ok: true, job: again(s, all, answer.faces, bodies, last, lines) };
  const wholeBody = (id: string): Sculpting | null => {
    const { taken, flats, curved } = facesFor(s, all, answer.faces!, bodies, id);
    return taken.size ? onFaces(all, answer.faces!, taken, flats, curved, id, lines) : null;
  };
  if (chosenBody || bodies.length < 2) {
    const job = wholeBody(chosenBody || bodies[0]?.id || "");
    return job ? { ok: true, job } : none;
  }
  // (several bodies and none chosen: the one the brush is put to)
  const anywhere = sculptAnywhere(s, answer as Parameters<typeof sculptAnywhere>[1], wholeBody);
  return anywhere ? { ok: true, job: Object.defineProperties(anywhere, { cage: { value: true }, noLines: { value: true } }) } : none;
}

interface Flat { corners: V3[]; ref: Ref3 }
/** Every face of a body that a cage can take, among `faces`. */
function facesFor(s: Scene, all: NonNullable<KernelAnswer["mesh"]>, faces: NonNullable<KernelAnswer["faces"]>, bodies: readonly { id: string }[], id: string): { taken: Set<number>; flats: Flat[]; curved: RoundPatch[] } {
  const index = Math.max(0, bodies.findIndex((b) => b.id === id));
  const mine = faces.map((f, i) => ({ f, i })).filter(({ f }) => bodies.length < 2 || (f.body ?? 0) === index);
  const taken = new Set<number>(), flats: Flat[] = [], curved: RoundPatch[] = [];
  // (a flat face's lasting name, where its plane is that of no other face of the body)
  const names = Object.values(s.parts).flatMap((p) => (p.kind === "plane" && p.origin === "body" && p.kernelPlane && p.stable ? [{ n: p.kernelPlane.n, d: p.kernelPlane.d, name: p.stable, of: p.of ? s.parts[p.of] : undefined }] : []));
  const samePlane = (n: ArrayLike<number>, d: number, m: ArrayLike<number>, e: number): boolean => n[0]! * m[0]! + n[1]! * m[1]! + n[2]! * m[2]! > 0.9999 && Math.abs(d - e) < 0.01;
  for (const { f, i } of mine) {
    if (f.patches) { taken.add(i); curved.push(...f.patches); continue; }
    if (!f.n || f.d === undefined) continue;
    const corners = cornersOf(all.vertices, trianglesOf(all, f));
    if (!corners) continue;
    const point = [0, 1, 2].map((k) => corners.reduce((t, c) => t + c[k]!, 0) / 4);
    const n = [f.n[0]!, f.n[1]!, f.n[2]!], d = f.d;
    const alone = mine.filter((o) => o.f.n && o.f.d !== undefined && samePlane(n, d, o.f.n, o.f.d)).length === 1;
    const name = alone ? names.find((p) => samePlane(n, d, p.n, p.d) && (bodies.length < 2 || (p.of?.kind === "body" && p.of.id === id)))?.name : undefined;
    taken.add(i);
    flats.push({ corners, ref: { n, d, point, ...(name ? { name } : {}) } });
  }
  return { taken, flats, curved };
}

/** The job on these faces of the answer: one flat face alone keeps the lines it can take; more, or a round one, are joined. */
function onFaces(all: NonNullable<KernelAnswer["mesh"]>, faces: NonNullable<KernelAnswer["faces"]>, taken: ReadonlySet<number>, flats: readonly Flat[], curved: readonly RoundPatch[], body: string, lines: () => boolean): Sculpting {
  const rest = shapeOf(all, faces.flatMap((f, i) => (taken.has(i) ? [] : trianglesOf(all, f))));
  const add = (params: Record<string, string>) => (data: string, now: Scene): Command => ({ type: "addStep", step: { id: nextId(now, "s"), type: "cage", parts: [], params: { ...params, body, data } } });
  if (flats.length === 1 && !curved.length) {
    const one = flats[0]!;
    return job(single(flatNet(one.corners), one.corners), one.corners, rest, lines, add({ face: [...one.ref.n, one.ref.d, one.ref.name ?? ""].join(",") }));
  }
  const each: Face[] = [...flats.map((f) => ({ c: f.corners })), ...curved.map((round) => ({ round }))];
  return job(several(flatMulti(each), flats.map((f) => f.ref)), each.flatMap(cornersOfFace), rest, lines, add({}));
}

/** The cage made just before, opened again. */
function again(s: Scene, all: NonNullable<KernelAnswer["mesh"]>, faces: NonNullable<KernelAnswer["faces"]>, bodies: readonly { id: string }[], last: Scene["steps"][number], lines: () => boolean): Sculpting {
  const data = JSON.parse(String(last.params.data)) as CageData | StepData;
  const model = "faces" in data ? several(multiOf(data), data.faces.map((f) => ("ref" in f ? f.ref : undefined))) : single(netOf(data), data.c);
  const corners = "faces" in data ? data.faces.flatMap((f) => cornersOfFace("round" in f ? { round: f.round } : { c: f.c })) : data.c;
  // (the faces drawn beside the net: all but the cage's own surface, which is where the net's surface is)
  const on = model.mesh().vertices, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < on.length; i++) { lo[i % 3] = Math.min(lo[i % 3]!, on[i]!); hi[i % 3] = Math.max(hi[i % 3]!, on[i]!); }
  const near = Math.hypot(...[0, 1, 2].map((k) => hi[k]! - lo[k]!)) / 40;
  // (the points by the cube of the grid they are in, so that a whole body is sorted quickly)
  const cell = (v: number): number => Math.floor(v / (near || 1));
  const grid = new Map<string, number[]>();
  for (let i = 0; i < on.length; i += 3) { const key = `${cell(on[i]!)},${cell(on[i + 1]!)},${cell(on[i + 2]!)}`; const had = grid.get(key); if (had) had.push(i); else grid.set(key, [i]); }
  const onSurface = (p: number[]): boolean => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++)
      for (const i of grid.get(`${cell(p[0]!) + a},${cell(p[1]!) + b},${cell(p[2]!) + c}`) ?? []) if (Math.hypot(on[i]! - p[0]!, on[i + 1]! - p[1]!, on[i + 2]! - p[2]!) < near) return true;
    return false;
  };
  const others = faces.filter((f) => {
    const tris = trianglesOf(all, f);
    let mine = 0;
    for (let t = 0; t < tris.length; t += 3) if (onSurface(middle(all, tris.slice(t, t + 3)))) mine++;
    return !(mine > 0.6 * (tris.length / 3));
  });
  const rest = others.flatMap((f) => trianglesOf(all, f));
  const keep = (made: string): Command => ({ type: "setStepParams", id: last.id, params: { data: made } });
  // (the rest of the body joins it, so that the brush goes on round the corners; a cage with lines added has no place for others to join)
  const saved = "faces" in data ? data.faces : data.U.length === 11 ? [{ ...data, ref: refFrom(String(last.params.face), data.c) }] : null;
  const more = facesFor(s, all, others, bodies, String(last.params.body));
  if (!saved || !more.taken.size) return job(model, corners, shapeOf(all, rest), lines, keep);
  const fresh: Face[] = [...more.flats.map((f) => ({ c: f.corners })), ...more.curved.map((round) => ({ round }))];
  const added = [...more.flats.map((f) => ({ ...dataOf(flatNet(f.corners), f.corners), ref: f.ref })), ...more.curved.map((round) => roundData(roundNet(round), round))];
  const both = { faces: [...saved, ...added], soft: "faces" in data ? data.soft : [] };
  const grown = several(multiOf(both), both.faces.map((f) => ("ref" in f ? f.ref : undefined)));
  const left = others.flatMap((f, i) => (more.taken.has(i) ? [] : trianglesOf(all, f)));
  return job(grown, [...corners, ...fresh.flatMap(cornersOfFace)], shapeOf(all, left), lines, keep);
}

/** A single cage's face as its step says it (`nx,ny,nz,d,name`), found again by the middle of its corners. */
function refFrom(said: string, corners: readonly V3[]): Ref3 {
  const [nx, ny, nz, d, name] = said.split(",");
  return { n: [Number(nx), Number(ny), Number(nz)], d: Number(d), point: [0, 1, 2].map((k) => corners.reduce((t, c) => t + c[k]!, 0) / 4), ...(name ? { name } : {}) };
}

/** Where a face of a cage over several is found again. */
interface Ref3 { n: number[]; d: number; point: number[]; name?: string }
type StepData = { faces: ((CageData & { ref: Ref3 }) | RoundData)[]; soft: boolean[] };
/** The four corners of a face, in the order its net runs. */
const cornersOfFace = (f: Face): V3[] => ("round" in f ? [f.round.s[0]!, f.round.s[2]!, f.round.s[8]!, f.round.s[6]!] : f.c);

type Mesh = ReturnType<typeof netMesh>;
type Places = { at: V3; n: V3 }[];
/** What the tool works on: the net of one face, or the joined nets of several. */
interface Model {
  mesh(): Mesh;
  lines(): Float32Array;
  brush(brush: CageBrush, places: Places, radius: number, strength: number): void;
  hold(places: V3[], radius: number): (moves: V3[]) => void;
  /** a stroke of Add line or Crease, as it was drawn; true when it made something */
  draw(stroke: { p: V3; u: number; v: number }[], crease: boolean, mirror: MirrorAxes): boolean;
  keep(): unknown;
  back(kept: unknown): void;
  data(): string;
  readonly noLines?: true;
}

function single(net: Net, corners: readonly V3[]): Model {
  let s = net;
  const { x, y } = frameOf(corners);
  const size = Math.min(Math.hypot(...corners[1]!.map((v, k) => v - corners[0]![k]!)), Math.hypot(...corners[3]!.map((v, k) => v - corners[0]![k]!)));
  // (the world's axis the net's lines run along: across it, one line is added as two)
  const along = (v: V3): number => [0, 1, 2].sort((a, b) => Math.abs(v[b]!) - Math.abs(v[a]!))[0]!;
  return {
    mesh: () => netMesh(s),
    lines: () => netLines(s),
    brush: (brush, places, radius, strength) => brushNet(s, brush, places, radius, strength),
    hold(places, radius) {
      const hold: Hold = holdNet(s, places, radius);
      return (moves) => { s = copyNet(hold.net); dragNet(s, hold, moves); };
    },
    draw(stroke, crease, mirror) {
      const spread = (k: "u" | "v"): number => Math.max(...stroke.map((h) => h[k])) - Math.min(...stroke.map((h) => h[k]));
      if (Math.max(spread("u"), spread("v")) <= 0.08) return false;
      const across = spread("v") > spread("u"), at = stroke.reduce((t, h) => t + (across ? h.u : h.v), 0) / stroke.length;
      let made = makeLine(s, across, at, crease, size * 0.04);
      if (mirror[along(across ? x : y)] && Math.abs(at - 0.5) > 0.04) made = makeLine(s, across, 1 - at, crease, size * 0.04) || made;
      return made;
    },
    keep: () => copyNet(s),
    back: (kept) => { s = kept as Net; },
    data: () => JSON.stringify(dataOf(s, corners)),
  };
}

function several(m: Multi, refs: readonly (Ref3 | undefined)[]): Model {
  return {
    noLines: true,
    // (the more faces, the coarser each is drawn)
    mesh: () => multiMesh(m, Math.max(8, Math.min(40, Math.round(100 / Math.sqrt(m.patches.length))))),
    lines: () => multiLines(m),
    brush: (brush, places, radius, strength) => brushMulti(m, brush, places, radius, strength),
    hold(places, radius) {
      const hold: MultiHold = holdMulti(m, places, radius);
      return (moves) => dragMulti(m, hold, moves);
    },
    draw: (stroke, crease) => crease && creaseMulti(m, stroke.map((h) => h.p)),
    keep: () => ({ pts: m.pts.map((p) => [...p] as V3), soft: [...m.soft] }),
    back(kept) { const k = kept as { pts: V3[]; soft: boolean[] }; m.pts = k.pts; m.soft = k.soft; },
    data() { const d = multiData(m); return JSON.stringify({ faces: d.faces.map((f, i) => ("round" in f ? f : { ...f, ref: refs[i]! })), soft: d.soft }); }, // (`refs`: each face's reference in its place, none for a round one)
  };
}

function job(model: Model, corners: readonly V3[], still: Shape, lines: () => boolean, keep: (data: string, now: Scene) => Command): Sculpting {
  let mesh = model.mesh();
  const remade = (): void => { mesh = model.mesh(); };
  const faces = Array.from({ length: corners.length / 4 }, (_, f) => corners.slice(4 * f, 4 * f + 4));
  const normals = faces.map((c) => frameOf(c).n);
  // (the way out of faces that all face one way cannot be mirrored across: the image would be under them)
  const noMirror = [0, 1, 2].map((k) => normals.every((n) => Math.abs(n[k]!) > 0.9)) as [boolean, boolean, boolean];
  const usable = (a: MirrorAxes): MirrorAxes => [a[0] && !noMirror[0], a[1] && !noMirror[1], a[2] && !noMirror[2]];
  const centre = [0, 1, 2].map((k) => (Math.min(...corners.map((c) => c[k]!)) + Math.max(...corners.map((c) => c[k]!))) / 2) as V3;
  const size = Math.min(...faces.flatMap((c) => [Math.hypot(...c[1]!.map((v, k) => v - c[0]![k]!)), Math.hypot(...c[3]!.map((v, k) => v - c[0]![k]!))]));
  const half = Math.max(1, size / 2);
  const mirrored = (p: V3, radius: number, mirror: MirrorAxes): V3[] => images(p, centre, radius, usable(mirror)).map((i) => i.at);

  /** The nearest point of the surface along the line of sight, and where on the surface that is. */
  const hit = (eye: V3, dir: V3): { p: V3; n: V3; u: number; v: number } | null => {
    const P = mesh.vertices, T = mesh.triangles;
    let best = Infinity, got: { t: number; a: number; b: number } | null = null;
    for (let t = 0; t < T.length; t += 3) {
      const a = 3 * T[t]!, b = 3 * T[t + 1]!, c = 3 * T[t + 2]!;
      const e1x = P[b]! - P[a]!, e1y = P[b + 1]! - P[a + 1]!, e1z = P[b + 2]! - P[a + 2]!, e2x = P[c]! - P[a]!, e2y = P[c + 1]! - P[a + 1]!, e2z = P[c + 2]! - P[a + 2]!;
      const hx = dir[1] * e2z - dir[2] * e2y, hy = dir[2] * e2x - dir[0] * e2z, hz = dir[0] * e2y - dir[1] * e2x, det = e1x * hx + e1y * hy + e1z * hz;
      if (Math.abs(det) < 1e-10) continue;
      const sx = eye[0] - P[a]!, sy = eye[1] - P[a + 1]!, sz = eye[2] - P[a + 2]!, u = (sx * hx + sy * hy + sz * hz) / det;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const far = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (far > 0 && far < best) { best = far; got = { t, a: u, b: v }; }
    }
    if (!got) return null;
    const at = [T[got.t]!, T[got.t + 1]!, T[got.t + 2]!], w = [1 - got.a - got.b, got.a, got.b];
    const mix = (from: Float32Array, step: number, k: number): number => at.reduce((sum, i, j) => sum + from[step * i + k]! * w[j]!, 0);
    return { p: [eye[0] + dir[0] * best, eye[1] + dir[1] * best, eye[2] + dir[2] * best], n: [mix(mesh.normals, 3, 0), mix(mesh.normals, 3, 1), mix(mesh.normals, 3, 2)], u: mix(mesh.uv, 2, 0), v: mix(mesh.uv, 2, 1) };
  };
  /** The place on the surface nearest a point of it (the brush is given points, as the pick answered them). */
  const nearest = (p: V3): { n: V3; u: number; v: number } => {
    let best = Infinity, at = 0;
    for (let i = 0; i < mesh.vertices.length / 3; i++) { const d = (mesh.vertices[3 * i]! - p[0]) ** 2 + (mesh.vertices[3 * i + 1]! - p[1]) ** 2 + (mesh.vertices[3 * i + 2]! - p[2]) ** 2; if (d < best) { best = d; at = i; } }
    return { n: [mesh.normals[3 * at]!, mesh.normals[3 * at + 1]!, mesh.normals[3 * at + 2]!], u: mesh.uv[2 * at]!, v: mesh.uv[2 * at + 1]! };
  };

  const past: unknown[] = [], future: unknown[] = [];
  let before: unknown = null, dirty = false, done = 0;
  let drawn: { p: V3; u: number; v: number }[] = [], drawing: { crease: boolean; mirror: MirrorAxes } | null = null;
  let hold: { to: (moves: V3[]) => void; moves: (by: V3) => V3[] } | null = null;
  const end = (): boolean => {
    if (drawing && drawn.length > 1 && model.draw(drawn, drawing.crease, drawing.mirror)) { dirty = true; remade(); }
    drawing = null; drawn = []; hold = null;
    const was = before;
    before = null;
    if (was === null || !dirty) return false;
    past.push(was); future.length = 0; done++; dirty = false;
    return true;
  };
  const restore = (from: unknown[], to: unknown[]): boolean => {
    const got = from.pop();
    if (got === undefined) return false;
    to.push(model.keep()); model.back(got); remade();
    return true;
  };
  return {
    still,
    half,
    cage: true,
    noMirror,
    net: () => (lines() ? model.lines() : null),
    ...(model.noLines ? { noLines: true as const } : {}),
    buffers: () => ({ vertices: mesh.vertices, normals: mesh.normals, triangles: mesh.triangles }),
    pick: (eye, dir) => hit(eye, dir)?.p ?? null,
    stroke: () => { end(); before = model.keep(); },
    dab(brush: Brush, p, radius, strength, _detail, mirror) {
      const here = nearest(p);
      if (brush === "line" || brush === "crease" || brush === "ridge") { drawing = { crease: brush !== "line", mirror }; drawn.push({ p: [...p] as V3, u: here.u, v: here.v }); return; }
      const others = images(p, centre, radius, usable(mirror)).map((i) => ({ at: i.at, n: here.n.map((v, k) => v * i.sign[k]!) as V3 }));
      model.brush(brush === "add" || brush === "sub" || brush === "flat" || brush === "inflate" || brush === "deflate" ? brush : "smooth", [{ at: p, n: here.n }, ...others], radius, strength);
      dirty = true; remade();
    },
    grab(p, radius, _detail, mirror) {
      const axes = usable(mirror), to = images(p, centre, radius, axes);
      // (the place taken comes last: a point that several hold follows it)
      hold = { to: model.hold([...to.map((i) => i.at), p], radius), moves: (by) => { const [own, ...rest] = moved(by, p, centre, radius, axes, to); return [...rest, own!]; } };
    },
    drag(by) {
      if (!hold) return;
      hold.to(hold.moves(by));
      dirty = true; remade();
    },
    end,
    abort() {
      drawing = null; drawn = []; hold = null; dirty = false;
      if (before !== null) { model.back(before); before = null; remade(); }
    },
    undo() { end(); if (!restore(past, future)) return false; done--; return true; },
    canUndo: () => past.length > 0,
    redo() { if (!restore(future, past)) return false; done++; return true; },
    canRedo: () => future.length > 0,
    mirrored,
    changed: () => done !== 0,
    count: () => ({ triangles: mesh.triangles.length / 3, most: MAX_SCULPT_TRIANGLES, full: false }),
    command(now) {
      end();
      return done !== 0 ? keep(model.data(), now) : null;
    },
  };
}
