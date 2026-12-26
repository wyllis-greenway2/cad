// The Smooth cage tool (`dec_smooth_cage`): a flat four-cornered face of a part becomes a surface shaped through a net (`math/cage.ts`). In hand it is brushed as a sculpting is, so it answers as one (`Sculpting`),
// and Done keeps a History step `cage`, from which the kernel makes the face an exact spline surface.
import { images, moved, type MirrorAxes } from "../math/mirror.ts";
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { brushNet, copyNet, cornersOf, dataOf, dragNet, flatNet, frameOf, holdNet, makeLine, netLines, netMesh, netOf, type CageData, type Hold, type Net, type V3 } from "../math/cage.ts";
import { MAX_SCULPT_TRIANGLES, type Brush } from "../math/sculptmesh.ts";
import type { Sculpting } from "./sculpt.ts";

export const CAGE_ID = "tool:cage";

interface KernelAnswer {
  mesh?: { vertices: ArrayLike<number>; normals: ArrayLike<number>; triangles: ArrayLike<number> } | null;
  faces?: readonly { start: number; count: number; body?: number; n?: ArrayLike<number>; d?: number; ranges?: unknown }[] | null;
  bodies?: readonly { id: string }[] | null;
}
type Shape = { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array };

/** The newest step, when it is a cage: it is opened again. */
export const lastCage = (s: Scene): Scene["steps"][number] | null => (s.steps[s.steps.length - 1]?.type === "cage" ? s.steps[s.steps.length - 1]! : null);
/** Whether the tool has something to work on: a flat face selected, or the cage just made. */
export const cageReady = (s: Scene, selection: readonly Ref[]): boolean => !!flatFace(s, selection) || !!lastCage(s);

function flatFace(s: Scene, selection: readonly Ref[]): { n: readonly number[]; d: number; name?: string; body: string; near: number[] } | null {
  for (const r of selection) {
    const p = s.parts[r];
    if (p?.kind !== "plane" || p.origin !== "body" || !p.kernelPlane) continue;
    const body = p.of ? s.parts[p.of] : undefined;
    const pts = p.mesh ?? [], near = [0, 1, 2].map((k) => { let t = 0, n = 0; for (let i = k; i < pts.length; i += 3) { t += pts[i]!; n++; } return n ? t / n : p.at[k]!; });
    return { n: p.kernelPlane.n, d: p.kernelPlane.d, ...(p.stable ? { name: p.stable } : {}), body: body?.kind === "body" ? body.id ?? "" : "", near };
  }
  return null;
}

const trianglesOf = (all: NonNullable<KernelAnswer["mesh"]>, f: NonNullable<KernelAnswer["faces"]>[number]): number[] => {
  const out: number[] = [];
  for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = g.start; i < g.start + g.count; i++) out.push(all.triangles[i]!);
  return out;
};
const middle = (all: NonNullable<KernelAnswer["mesh"]>, tris: readonly number[]): number[] => [0, 1, 2].map((k) => tris.reduce((t, i) => t + all.vertices[3 * i + k]!, 0) / Math.max(1, tris.length));
const shapeOf = (all: NonNullable<KernelAnswer["mesh"]>, triangles: number[]): Shape => ({ vertices: Float32Array.from(all.vertices), normals: Float32Array.from(all.normals), triangles: Uint32Array.from(triangles) });

export type Caged = { ok: true; job: Sculpting } | { ok: false; why: string };

/** The job of the tool: on the selected face, else on the cage made just before. */
export function caging(s: Scene, answer: KernelAnswer | null | undefined, selection: readonly Ref[], lines: () => boolean): Caged {
  const all = answer?.mesh;
  if (!all || !answer.faces) return { ok: false, why: "Smooth cage: wait for the model to be worked out, then try again" };
  const picked = flatFace(s, selection), last = lastCage(s);
  if (picked) {
    const index = Math.max(0, answer.bodies?.findIndex((b) => b.id === picked.body) ?? 0);
    const flat = answer.faces.map((f, i) => ({ f, i })).filter(({ f }) => (answer.bodies!.length < 2 || (f.body ?? 0) === index) && f.n && f.d !== undefined && f.n[0]! * picked.n[0]! + f.n[1]! * picked.n[1]! + f.n[2]! * picked.n[2]! > 0.999 && Math.abs(f.d - picked.d) < 0.01);
    const far = (i: number): number => Math.hypot(...middle(all, trianglesOf(all, answer.faces![i]!)).map((v, k) => v - picked.near[k]!));
    const at = flat.sort((a, b) => far(a.i) - far(b.i))[0];
    const corners = at && cornersOf(all.vertices, trianglesOf(all, at.f));
    if (!at || !corners) return { ok: false, why: "Select a flat face with four corners" };
    const rest = answer.faces.flatMap((f, i) => (i === at.i ? [] : trianglesOf(all, f)));
    const text = [...picked.n, picked.d, picked.name ?? ""].join(",");
    return { ok: true, job: job(flatNet(corners), corners, shapeOf(all, rest), lines, (data, now) => ({ type: "addStep", step: { id: nextId(now, "s"), type: "cage", parts: [], params: { face: text, body: picked.body, data } } })) };
  }
  if (!last) return { ok: false, why: "Select a flat face with four corners" };
  const data = JSON.parse(String(last.params.data)) as CageData, net = netOf(data);
  // (the faces drawn beside the net: all but the cage's own surface, which is where the net's surface is)
  const on = netMesh(net, 24).vertices, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < on.length; i++) { lo[i % 3] = Math.min(lo[i % 3]!, on[i]!); hi[i % 3] = Math.max(hi[i % 3]!, on[i]!); }
  const near = Math.hypot(...[0, 1, 2].map((k) => hi[k]! - lo[k]!)) / 40;
  const onSurface = (p: number[]): boolean => { for (let i = 0; i < on.length; i += 3) if (Math.hypot(on[i]! - p[0]!, on[i + 1]! - p[1]!, on[i + 2]! - p[2]!) < near) return true; return false; };
  const rest = answer.faces.flatMap((f) => {
    const tris = trianglesOf(all, f);
    let mine = 0;
    for (let t = 0; t < tris.length; t += 3) if (onSurface(middle(all, tris.slice(t, t + 3)))) mine++;
    return mine > 0.6 * (tris.length / 3) ? [] : tris;
  });
  return { ok: true, job: job(net, data.c, shapeOf(all, rest), lines, (made) => ({ type: "setStepParams", id: last.id, params: { data: made } })) };
}

function job(net: Net, corners: readonly V3[], still: Shape, lines: () => boolean, keep: (data: string, now: Scene) => Command): Sculpting {
  let s = net, mesh = netMesh(s);
  const remade = (): void => { mesh = netMesh(s); };
  const { x, y, n } = frameOf(corners);
  // (the face's own way out cannot be mirrored across: its image would be under the face)
  const noMirror: MirrorAxes = [Math.abs(n[0]) > 0.9, Math.abs(n[1]) > 0.9, Math.abs(n[2]) > 0.9];
  const usable = (a: MirrorAxes): MirrorAxes => [a[0] && !noMirror[0], a[1] && !noMirror[1], a[2] && !noMirror[2]];
  // (the world's axis the net's lines run along: across it, one line is added as two)
  const along = (v: V3): number => [0, 1, 2].sort((a, b) => Math.abs(v[b]!) - Math.abs(v[a]!))[0]!;
  const centre = [0, 1, 2].map((k) => corners.reduce((t, c) => t + c[k]!, 0) / 4) as V3;
  const size = Math.min(Math.hypot(...corners[1]!.map((v, k) => v - corners[0]![k]!)), Math.hypot(...corners[3]!.map((v, k) => v - corners[0]![k]!)));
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

  const past: Net[] = [], future: Net[] = [];
  let before: Net | null = null, dirty = false, done = 0;
  let drawn: { u: number; v: number }[] = [], drawing: { crease: boolean; mirror: MirrorAxes } | null = null;
  let hold: { hold: Hold; moves: (by: V3) => V3[] } | null = null;
  const end = (): boolean => {
    if (drawing && drawn.length > 1) {
      const spread = (k: "u" | "v"): number => Math.max(...drawn.map((h) => h[k])) - Math.min(...drawn.map((h) => h[k]));
      if (Math.max(spread("u"), spread("v")) > 0.08) {
        const across = spread("v") > spread("u"), at = drawn.reduce((t, h) => t + (across ? h.u : h.v), 0) / drawn.length;
        let made = makeLine(s, across, at, drawing.crease, size * 0.04);
        if (drawing.mirror[along(across ? x : y)] && Math.abs(at - 0.5) > 0.04) made = makeLine(s, across, 1 - at, drawing.crease, size * 0.04) || made;
        if (made) { dirty = true; remade(); }
      }
    }
    drawing = null; drawn = []; hold = null;
    const was = before;
    before = null;
    if (!was || !dirty) return false;
    past.push(was); future.length = 0; done++; dirty = false;
    return true;
  };
  const restore = (from: Net[], to: Net[]): boolean => {
    const got = from.pop();
    if (!got) return false;
    to.push(copyNet(s)); s = got; remade();
    return true;
  };
  return {
    still,
    half,
    cage: true,
    noMirror,
    net: () => (lines() ? netLines(s) : null),
    buffers: () => ({ vertices: mesh.vertices, normals: mesh.normals, triangles: mesh.triangles }),
    pick: (eye, dir) => hit(eye, dir)?.p ?? null,
    stroke: () => { end(); before = copyNet(s); },
    dab(brush: Brush, p, radius, strength, _detail, mirror) {
      const here = nearest(p);
      if (brush === "line" || brush === "crease" || brush === "ridge") { drawing = { crease: brush !== "line", mirror }; drawn.push({ u: here.u, v: here.v }); return; }
      const others = images(p, centre, radius, usable(mirror)).map((i) => ({ at: i.at, n: here.n.map((v, k) => v * i.sign[k]!) as V3 }));
      brushNet(s, brush === "add" || brush === "sub" || brush === "flat" ? brush : "smooth", [{ at: p, n: here.n }, ...others], radius, strength);
      dirty = true; remade();
    },
    grab(p, radius, _detail, mirror) {
      const axes = usable(mirror), to = images(p, centre, radius, axes);
      // (the place taken comes last: a point that several hold follows it)
      hold = { hold: holdNet(s, [...to.map((i) => i.at), p], radius), moves: (by) => { const [own, ...rest] = moved(by, p, centre, radius, axes, to); return [...rest, own!]; } };
    },
    drag(by) {
      if (!hold) return;
      s = copyNet(hold.hold.net);
      dragNet(s, hold.hold, hold.moves(by));
      dirty = true; remade();
    },
    end,
    abort() {
      drawing = null; drawn = []; hold = null; dirty = false;
      if (before) { s = before; before = null; remade(); }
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
      return done !== 0 ? keep(JSON.stringify(dataOf(s, corners)), now) : null;
    },
  };
}
