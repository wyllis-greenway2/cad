// The few corners of a surface that reach farthest, for finding where it stands on the screen without asking every corner of its triangles (a selected mesh surface was asked a million corners at every frame).
import type { Vec3 } from "./loading.ts";

const WAYS: Vec3[] = [];
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) { const l = Math.hypot(x, y, z); WAYS.push([x / l, y / l, z / l]); }
const made = new WeakMap<readonly number[], Vec3[]>(); // (once for each mesh)

/** For each of 26 ways (to the sides, edges and corners of a cube), the corner of `m` (nine numbers a triangle) farthest that way; a small mesh gives all its corners. */
export function extremes(m: readonly number[]): Vec3[] {
  let got = made.get(m);
  if (got) return got;
  const at = (n: number): Vec3 => [m[n]!, m[n + 1]!, m[n + 2]!];
  if (m.length <= 9 * 100) got = Array.from({ length: Math.floor(m.length / 3) }, (_, i) => at(3 * i));
  else {
    const best = WAYS.map(() => -Infinity), who = WAYS.map(() => 0);
    for (let n = 0; n + 2 < m.length; n += 3) for (let w = 0; w < WAYS.length; w++) {
      const d = m[n]! * WAYS[w]![0] + m[n + 1]! * WAYS[w]![1] + m[n + 2]! * WAYS[w]![2];
      if (d > best[w]!) { best[w] = d; who[w] = n; }
    }
    got = [...new Set(who)].map(at);
  }
  made.set(m, got);
  return got;
}
