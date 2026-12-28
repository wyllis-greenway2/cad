// The Deform cage tool (`dec_deform_cage`): a lattice round one body, its points dragged, and the warp found in the part taken out by as much as is asked. Done keeps a History step `deform`.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { deformFor, deformed, handles, moved, netOf, readied, warpOf, withPoints, type Deform, type Soup } from "../math/deform.ts";

export const DEFORM_ID = "tool:deform";

type V3 = [number, number, number];
export interface KernelAnswer {
  mesh?: { vertices: ArrayLike<number>; normals: ArrayLike<number>; triangles: ArrayLike<number> } | null;
  faces?: readonly { start: number; count: number; body?: number; ranges?: unknown; surface?: string }[] | null;
  bodies?: readonly { id: string }[] | null;
}
export interface Shape { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array }

export interface Deforming {
  /** the other bodies, drawn as they are */
  readonly still: Shape | null;
  /** the body as deformed so far */
  buffers(): Shape;
  net(): Float32Array;
  handles(): readonly { at: V3; points: number[] }[];
  /** handles taken hold of, to move together; `by` from there; let go */
  grab(handles: readonly number[]): void;
  drag(by: V3): void;
  drop(): void;
  /** how far these handles stand from where the cage had them, in the world (their middle) */
  offset(handles: readonly number[]): V3;
  /** these handles moved by `by`, one thing to undo */
  nudge(handles: readonly number[], by: V3): void;
  flat(): number;
  /** whether there is any warp to speak of for Flatten to take out */
  warped(): boolean;
  setFlat(amount: number): void;
  points(): number;
  /** the next number of points (the points moved are put back) */
  morePoints(): void;
  changed(): boolean;
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  command(s: Scene): Command | null;
}

export const trianglesOf = (all: NonNullable<KernelAnswer["mesh"]>, f: NonNullable<KernelAnswer["faces"]>[number]): number[] => {
  const out: number[] = [];
  for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = g.start; i < g.start + g.count; i++) out.push(all.triangles[i]!);
  return out;
};

/** The corners that stand on one place made one, so that neighbouring faces halve their shared edges alike. */
export function joined(V: ArrayLike<number>, T: readonly number[]): Soup {
  const at = new Map<string, number>(), vertices: number[] = [];
  const triangles = T.map((i) => {
    const key = `${V[3 * i]!.toFixed(4)},${V[3 * i + 1]!.toFixed(4)},${V[3 * i + 2]!.toFixed(4)}`;
    let j = at.get(key);
    if (j === undefined) { j = vertices.length / 3; vertices.push(V[3 * i]!, V[3 * i + 1]!, V[3 * i + 2]!); at.set(key, j); }
    return j;
  });
  return { vertices, triangles };
}

/** How the mesh is drawn: a corner for each way the surface goes on there (faces far apart in direction keep their edge crisp). Laid out once; `shape` then places it, fast enough to follow a drag. */
export function drawer(mesh: Soup): (moved: Float32Array) => Shape {
  const T = mesh.triangles, triangles = new Uint32Array(T.length), source: number[] = [], at = new Map<number, { n: number[]; to: number }[]>();
  for (let t = 0; t < T.length; t += 3) {
    const n = wayOf(mesh.vertices, T[t]!, T[t + 1]!, T[t + 2]!), l = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) {
      const v = T[t + k]!;
      let list = at.get(v);
      if (!list) at.set(v, (list = []));
      let got = list.find((c) => (c.n[0]! * n[0]! + c.n[1]! * n[1]! + c.n[2]! * n[2]!) / l > 0.77);
      if (!got) { got = { n: [n[0]! / l, n[1]! / l, n[2]! / l], to: source.length }; source.push(v); list.push(got); }
      triangles[t + k] = got.to;
    }
  }
  const vertices = new Float32Array(3 * source.length), normals = new Float32Array(3 * source.length);
  return (moved) => {
    for (let i = 0; i < source.length; i++) { const j = 3 * source[i]!; vertices[3 * i] = moved[j]!; vertices[3 * i + 1] = moved[j + 1]!; vertices[3 * i + 2] = moved[j + 2]!; }
    normals.fill(0);
    for (let t = 0; t < triangles.length; t += 3) {
      const a = 3 * triangles[t]!, b = 3 * triangles[t + 1]!, c = 3 * triangles[t + 2]!;
      const ux = vertices[b]! - vertices[a]!, uy = vertices[b + 1]! - vertices[a + 1]!, uz = vertices[b + 2]! - vertices[a + 2]!;
      const vx = vertices[c]! - vertices[a]!, vy = vertices[c + 1]! - vertices[a + 1]!, vz = vertices[c + 2]! - vertices[a + 2]!;
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const p of [a, b, c]) { normals[p]! += x; normals[p + 1]! += y; normals[p + 2]! += z; }
    }
    for (let i = 0; i < normals.length; i += 3) {
      const l = Math.sqrt(normals[i]! ** 2 + normals[i + 1]! ** 2 + normals[i + 2]! ** 2) || 1;
      normals[i]! /= l; normals[i + 1]! /= l; normals[i + 2]! /= l;
    }
    return { vertices, normals, triangles };
  };
}
const wayOf = (V: ArrayLike<number>, a: number, b: number, c: number): number[] => {
  const u = [0, 1, 2].map((k) => V[3 * b + k]! - V[3 * a + k]!), v = [0, 1, 2].map((k) => V[3 * c + k]! - V[3 * a + k]!);
  return [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
};

export type Started = { ok: true; job: Deforming } | { ok: false; why: string };

/** The job on the body the selection is on, or the only one. */
export function deforming(s: Scene, answer: KernelAnswer | null | undefined, selection: readonly Ref[]): Started {
  const all = answer?.mesh, bodies = answer?.bodies ?? [];
  if (!all || !answer?.faces || !bodies.length) return { ok: false, why: "Deform cage: wait for the model, then try again" };
  const chosen = selection.map((r) => { const p = s.parts[r]; return p?.kind === "body" ? p : p?.kind === "plane" && p.of ? s.parts[p.of] : undefined; }).find((p) => p?.kind === "body");
  const id = (chosen?.kind === "body" ? chosen.id : bodies.length === 1 ? bodies[0]!.id : null) ?? null;
  if (id === null) return { ok: false, why: "Deform cage: select one body first" };
  const index = Math.max(0, bodies.findIndex((b) => b.id === id));
  const mine = answer.faces.filter((f) => bodies.length < 2 || (f.body ?? 0) === index);
  const mesh = readied(joined(all.vertices, mine.flatMap((f) => trianglesOf(all, f))));
  const others = answer.faces.filter((f) => !mine.includes(f)).flatMap((f) => trianglesOf(all, f));

  let df: Deform = deformFor(mesh, 3);
  const shape = drawer(mesh), moving = new Float32Array(mesh.vertices.length);
  const past: Deform[] = [], future: Deform[] = [];
  let held: { from: Deform; points: number[] } | null = null;
  const keep = (): void => { past.push(df); future.length = 0; };
  const pointsOf = (picked: readonly number[]): number[] => { const all = handles(df, mesh); return picked.flatMap((h) => all[h]?.points ?? []); };
  return {
    ok: true,
    job: {
      still: others.length ? { vertices: Float32Array.from(all.vertices), normals: Float32Array.from(all.normals), triangles: Uint32Array.from(others) } : null,
      buffers: () => shape(deformed(df, mesh, moving)),
      net: () => netOf(df, mesh),
      handles: () => handles(df, mesh),
      grab(picked) { const points = pointsOf(picked); held = points.length ? { from: df, points } : null; },
      drag(by) { if (held) df = moved(held.from, held.points, by); },
      drop() { if (held && df !== held.from) { past.push(held.from); future.length = 0; } held = null; },
      offset(picked) {
        const points = pointsOf(picked), q = [0, 1, 2].map((k) => points.reduce((sum, p) => sum + df.d[3 * p + k]!, 0) / (points.length || 1));
        return [0, 1, 2].map((k) => df.x[k]! * q[0]! + df.y[k]! * q[1]! + df.z[k]! * q[2]!) as V3;
      },
      nudge(picked, by) { const points = pointsOf(picked); if (!points.length || by.every((v) => v === 0)) return; keep(); df = moved(df, points, by); },
      flat: () => df.flat,
      warped: () => warpOf(df) > 0.002 * df.warp[0]! * 2,
      setFlat(amount) { if (amount === df.flat) return; keep(); df = { ...df, flat: amount }; },
      points: () => df.n[0],
      morePoints() { keep(); df = withPoints(df, mesh, df.n[0] >= 5 ? 3 : df.n[0] + 1); },
      changed: () => df.flat !== 0 || df.d.some((v) => v !== 0),
      undo() { const got = past.pop(); if (!got) return false; future.push(df); df = got; return true; },
      redo() { const got = future.pop(); if (!got) return false; past.push(df); df = got; return true; },
      canUndo: () => past.length > 0,
      canRedo: () => future.length > 0,
      command(now) {
        if (!this.changed()) return null;
        const data = JSON.stringify(df, (_, v: unknown) => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v));
        return { type: "addStep", step: { id: nextId(now, "s"), type: "deform", parts: [], params: { body: id, data } } };
      },
    },
  };
}
