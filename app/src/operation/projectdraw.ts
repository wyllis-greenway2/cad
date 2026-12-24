// The curves of a projection drawn as lines of the sketch (`dec_feature_project_edges`, `in_2703`): the real kind (ordinary lines, a copy that belongs to the drawing and does not follow the body) and the
// construction kind (the same, as construction geometry, `dec_feature_construction_geometry`). Made with the drawing's own builders, so a projected line is a line like any other: ends that meet share a corner,
// an arc has its centre and the constraint that keeps it an arc, an ellipse or a spline is an exact side (`dec_sketch_exact_curve`).
// Pure: a scene and the curves in, one command out.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Command } from "./commands.ts";
import { apply } from "./commands.ts";
import type { Scene } from "./scene.ts";
import { normalOfPlane } from "./part.ts";
import { drawChain, drawCircle, drawArc, drawSpline, drawExact, asConstruction } from "./build.ts";
import type { ProjectedCurve } from "./projection.ts";

/**
 * The command that draws these curves on a plane, and how many could not be drawn (a curve the plane cannot hold). Null when none can be drawn.
 * `construction`: as construction geometry. The lines are ordinary and movable either way.
 */
export function drawProjection(scene: Scene, plane: Ref, curves: readonly ProjectedCurve[], construction: boolean): { command: Command; lines: Ref[]; skipped: number } | null {
  const pl = scene.parts[plane];
  if (pl?.kind !== "plane") return null;
  const normal: Vec3 = normalOfPlane(pl);
  let sc = scene;
  const commands: Command[] = [];
  const lines: Ref[] = [];
  let skipped = 0;
  for (const c of curves) {
    let made: { command: Command; line: Ref } | null = null;
    if (c.kind === "line") { const d = drawChain(sc, plane, [c.a, c.b], false, { reuse: true }); made = { command: d.command, line: d.lines[0]! }; }
    else if (c.kind === "circle") { const d = drawCircle(sc, plane, c.centre, c.radius); made = { command: d.command, line: d.circle }; }
    else if (c.kind === "arc") {
      const d = drawArc(sc, plane, c.a, c.m, c.b, normal);
      if (d) made = d;
      else { const e = drawChain(sc, plane, [c.a, c.b], false, { reuse: true }); made = { command: e.command, line: e.lines[0]! }; } // (so nearly straight that it has no centre: its chord)
    }
    else if (c.kind === "exact") made = drawExact(sc, plane, c.a, c.b, c.curve, normal);
    else made = drawSpline(sc, plane, c.pts, normal);
    if (!made) { skipped++; continue; }
    const command = construction ? asConstruction(made.command) : made.command;
    const r = apply(sc, command);
    if (!r.ok) { skipped++; continue; }
    sc = r.value;
    commands.push(command);
    lines.push(made.line);
  }
  return commands.length ? { command: { type: "batch", commands }, lines, skipped } : null;
}
