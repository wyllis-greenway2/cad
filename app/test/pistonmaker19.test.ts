// The piston maker (`dec_piston_maker`), test 19 of 26, in a file of its own so the kernel's memory suffices (see helpers/pistonbuild.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import { pistonGeometry, pistonSteps } from "../src/operation/modelpiston.ts";
import { asCommand } from "../src/operation/modelparts.ts";
import { P } from "./helpers/pistonbuild.ts";

await kernel.init();

test("a section through each ring groove at the thrust sides: the cavity's wall and the groove's floor, the wall between them as thick as the wall asked for", () => {
  const spec = P({ bore: 68, pin: 18 }), g = pistonGeometry(spec);
  const r = pistonSteps(spec), c = asCommand(scene(createSession(kernel)), r.ok ? r.value.steps : []);
  assert.ok(r.ok && c.ok);
  if (!r.ok || !c.ok) return;
  const s = run(createSession(kernel), c.value);
  const mesh = (s.outcome.kernel as unknown as { mesh: { vertices: Float32Array; triangles: Uint32Array } }).mesh, V = mesh.vertices, T = mesh.triangles;
  const hits = (zq: number, th: number): number[] => { // (the distances from the axis at which a ray in the plane z = zq crosses the surfaces)
    const dx = Math.cos(th), dy = Math.sin(th), out: number[] = [];
    for (let i = 0; i < T.length; i += 3) {
      const p = [0, 1, 2].map((k) => [V[3 * T[i + k]!]!, V[3 * T[i + k]! + 1]!, V[3 * T[i + k]! + 2]!]);
      const lo = p.filter((q) => q[2]! < zq), hi = p.filter((q) => q[2]! >= zq);
      if (!lo.length || !hi.length) continue;
      const pts: number[][] = [];
      for (const a of lo) for (const b of hi) { const t = (zq - a[2]!) / (b[2]! - a[2]!); pts.push([a[0]! + t * (b[0]! - a[0]!), a[1]! + t * (b[1]! - a[1]!)]); }
      if (pts.length < 2) continue;
      const [P0, Q] = [pts[0]!, pts[1]!], ex = Q[0]! - P0[0]!, ey = Q[1]! - P0[1]!, den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const tt = (P0[0]! * ey - P0[1]! * ex) / den, uu = (P0[0]! * dy - P0[1]! * dx) / den;
      if (tt > 0 && uu >= 0 && uu <= 1) out.push(tt);
    }
    return out.sort((a, b) => a - b).filter((v, i, a) => i === 0 || v - a[i - 1]! > 1e-3);
  };
  for (const gr of g.belt.grooves) for (const deg of [60, 90, 120]) {
    const h = hits(g.sk + g.ch - gr.top - gr.height / 2, (deg * Math.PI) / 180);
    assert.equal(h.length, 2, `groove at ${gr.top.toFixed(1)}, ${deg} degrees: the cavity's wall and the groove's floor: ${h.map((v) => v.toFixed(2))}`);
    assert.ok(Math.abs(h[0]! - g.shell.innerBelt) < 0.05 && Math.abs(h[1]! - (g.rp - g.belt.depth)) < 0.05, `the wall runs from ${g.shell.innerBelt.toFixed(2)} to the floor at ${(g.rp - g.belt.depth).toFixed(2)}: ${h.map((v) => v.toFixed(2))}`);
    assert.ok(Math.abs(h[1]! - h[0]! - g.shell.wall) < 0.1, "the wall under the floor is the wall asked for");
  }
});
