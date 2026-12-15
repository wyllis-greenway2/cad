// Shared by the piston maker's test files (`pistonmaker*.test.ts`): each test of the piston maker is in a file of its own, because the kernel's memory is not given back between pistons (about 0.7 GB of the 3.3 GB it may use for each different piston built), so one process cannot build them all.
import assert from "node:assert/strict";
import { kernel } from "../../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../../src/interaction/session.ts";
import { PISTON_START, pistonSteps } from "../../src/operation/modelpiston.ts";
import { asCommand } from "../../src/operation/modelparts.ts";
import type { Result } from "../../src/shared/result.ts";
import type { ModelBuild } from "../../src/operation/modelparts.ts";

export type Body = { volume: number; bbox: { min: number[]; max: number[] } };
export function bodies(r: Result<ModelBuild>): Body[] {
  assert.ok(r.ok, r.ok ? "" : r.error);
  if (!r.ok) return [];
  const c = asCommand(scene(createSession(kernel)), r.value.steps);
  assert.ok(c.ok);
  if (!c.ok) return [];
  const s = run(createSession(kernel), c.value);
  assert.equal(s.message ?? null, null);
  return Object.values(scene(s).parts).filter((x) => x.kind === "body") as unknown as Body[];
}
export const P = (o: Partial<typeof PISTON_START> = {}): typeof PISTON_START => ({ ...PISTON_START, ...o });
export const volumes = (r: Result<ModelBuild>): number[] => bodies(r).map((b) => b.volume).sort((a, b) => b - a);
// a ray in a plane across the piston (the world's z is the piston's axis here) from its axis: where it crosses the surfaces
export function section(spec: typeof PISTON_START): (zq: number, deg: number) => number[] {
  const r = pistonSteps(spec), c = asCommand(scene(createSession(kernel)), r.ok ? r.value.steps : []);
  assert.ok(r.ok && c.ok);
  const s = run(createSession(kernel), c.ok ? c.value : ({} as never));
  const mesh = (s.outcome.kernel as unknown as { mesh: { vertices: Float32Array; triangles: Uint32Array } }).mesh, V = mesh.vertices, T = mesh.triangles;
  return (zq, deg) => {
    const dx = Math.cos((deg * Math.PI) / 180), dy = Math.sin((deg * Math.PI) / 180), out: number[] = [];
    for (let i = 0; i < T.length; i += 3) {
      const p = [0, 1, 2].map((k) => [V[3 * T[i + k]!]!, V[3 * T[i + k]! + 1]!, V[3 * T[i + k]! + 2]!]);
      const lo = p.filter((q) => q[2]! < zq), hi = p.filter((q) => q[2]! >= zq);
      if (!lo.length || !hi.length) continue;
      const pts: number[][] = [];
      for (const a of lo) for (const b of hi) { const u = (zq - a[2]!) / (b[2]! - a[2]!); pts.push([a[0]! + u * (b[0]! - a[0]!), a[1]! + u * (b[1]! - a[1]!)]); }
      if (pts.length < 2) continue;
      const [P0, Q] = [pts[0]!, pts[1]!], ex = Q[0]! - P0[0]!, ey = Q[1]! - P0[1]!, den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const tt = (P0[0]! * ey - P0[1]! * ex) / den, uu = (P0[0]! * dy - P0[1]! * dx) / den;
      if (tt > 0 && uu >= 0 && uu <= 1) out.push(tt);
    }
    return out.sort((a, b) => a - b).filter((v, k, a) => k === 0 || v - a[k - 1]! > 1e-3);
  };
}
