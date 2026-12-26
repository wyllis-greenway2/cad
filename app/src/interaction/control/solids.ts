// The solids of Shape (`dec_solids`): a box, a cylinder, a polygon prism and a sphere, made in one go. There is no new kind of step: the outline is drawn by the drawing tool that draws it (rectangle,
// circle, polygon), and is extruded at once, its height following the pointer until a click or a typed number; a sphere is half a disc turned about its straight side.
import type { AppState, Env } from "./state.ts";
import type { Tool } from "../tools.ts";
import { circleRadius, MIN_FIGURE } from "../tools.ts";
import { projector } from "../camera.ts";
import { run, scene as sceneOf } from "../session.ts";
import { startOp, opCommand } from "../operations.ts";
import { drawArc, drawChain } from "../../operation/build.ts";
import { loopFaceRef } from "../../operation/loops.ts";
import { normalOfPlane, type Plane } from "../../operation/part.ts";
import { dot, sub, add, scale, type Vec3 } from "../../math/vec.ts";

export type Solid = "box" | "cylinder" | "prism" | "sphere";
export const SOLID_LABEL: Record<Solid, string> = { box: "Box", cylinder: "Cylinder", prism: "Polygon prism", sphere: "Sphere" };
export const SOLID_SAYS = "move to set the height and click, or type it";

/** A ball where the tool's circle is: half a disc on the plane, turned all the way round its straight side. Its middle is where the first click was. */
export function makeSphere(s: AppState): AppState {
  const t: Tool = s.tool!, sc = sceneOf(s.session);
  const pl = t.plane ? (sc.parts[t.plane] as Plane | undefined) : undefined;
  if (!pl || pl.kind !== "plane" || !t.points.length) return s;
  const r = circleRadius(pl, t), c = t.points[0]!;
  if (r < MIN_FIGURE) return { ...s, session: { ...s.session, message: "nothing is made: the size must be above 0" } };
  const a = add(c, scale(pl.u, -r)) as Vec3, m = add(c, scale(pl.v, r)) as Vec3, b = add(c, scale(pl.u, r)) as Vec3;
  const arc = drawArc(sc, pl.ref, a, m, b, normalOfPlane(pl));
  if (!arc) return s;
  let session = run(s.session, arc.command);
  if (session.message) return { ...s, session };
  const side = drawChain(sceneOf(session), pl.ref, [b, a], false, { reuse: true });
  session = run(session, side.command);
  if (session.message) return { ...s, session };
  const scene = sceneOf(session);
  const made = startOp(scene, [loopFaceRef([arc.line, side.lines[0]!]), side.lines[0]!], "revolve");
  const cmd = made.ok ? opCommand(scene, { ...made.op, value: 360 }) : null;
  if (!cmd) return { ...s, session: { ...s.session, message: made.ok ? "a sphere could not be made there" : made.why } };
  const done = run(session, cmd);
  return { ...s, tool: null, resume: null, menu: null, session: done.message ? done : { ...done, click: { ...done.click, selection: [] } } };
}

/** How far along the extrusion's way from its figure the pointer stands: where the pointer's ray passes nearest that line. Null while the view looks along it. */
export function heightAt(s: AppState, x: number, y: number, env: Env): number | null {
  const op = s.op;
  if (!op?.origin || !op.normal) return null;
  const ray = projector(s.cam, env.w, env.h).ray(x, y);
  const w = sub(op.origin, ray.o), b = dot(op.normal, ray.d), den = 1 - b * b;
  if (den < 0.02) return null;
  const h = (b * dot(ray.d, w) - dot(op.normal, w)) / den;
  return Math.round(h * 10) / 10;
}
