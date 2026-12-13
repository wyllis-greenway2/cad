// Builders for the commands that draw parts: they take the next ids from the scene, so callers never invent names.
import type { Ref } from "../shared/ref.ts";
import { drawnRef } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, dot, cross } from "../math/vec.ts";
import { circumcentre, splineStored } from "./part.ts";
import type { ExactCurve, ExactSide } from "./part.ts";
import { exactStored } from "./exactside.ts";
import { anchorCorners } from "./anchors.ts";
import type { Scene } from "./scene.ts";
import { nextId } from "./scene.ts";
import { live } from "./ownership.ts";
import { formatId } from "../shared/ref.ts";
import type { Command } from "./commands.ts";

/**
 * The same command with every line, arc, spline and circle it draws made construction geometry (`dec_feature_construction_geometry`, `in_2704`): what a drawing tool makes while its Construction switch is on, and the
 * offset of a construction line. Corners, planes and everything that is not the drawing of a part are as they were.
 */
export function asConstruction(c: Command): Command {
  if (c.type === "batch") return { ...c, commands: c.commands.map(asConstruction) };
  if (c.type === "addPart" && c.part.origin === "drawn" && (c.part.kind === "line" || c.part.kind === "circle") && !c.part.derived) return { ...c, part: { ...c.part, construction: true } };
  return c;
}

/** A line chain through points on a plane: corners d/e_N.p0.. and lines d/e_N.s0.. (closed adds the last line back to the first corner). Returns the command and the refs. */
export function drawChain(s: Scene, plane: Ref, points: Vec3[], closed = false, opts: { bulges?: number[]; reuse?: boolean; /** a side that is an exact curve (`Line.exact`) instead of a chord, by its index */ exacts?: (ExactSide | null | undefined)[] } = {}): { command: Command; corners: Ref[]; lines: Ref[] } {
  const id = nextId(s, "e");
  const spent = live(s); // (a corner an extrude used up is not joined to)
  // with `reuse`, a point where a drawn corner already is on this plane is that corner (lines that meet share it, so a loop of them is a shape)
  const have = (at: Vec3): Ref | null => {
    if (!opts.reuse) return null;
    const c = Object.values(spent.parts).find((p) => p.kind === "corner" && p.origin === "drawn" && !p.derived && p.plane === plane && Math.hypot(p.at[0] - at[0], p.at[1] - at[1], p.at[2] - at[2]) < 1e-6);
    return c?.ref ?? null;
  };
  const existing = points.map(have);
  const corners = points.map((_, i) => existing[i] ?? drawnRef(`${id}.p${i}`));
  const n = closed ? points.length : points.length - 1;
  const lines = Array.from({ length: n }, (_, i) => drawnRef(`${id}.s${i}`));
  const base = { origin: "drawn" as const, plane, movable: true };
  const commands: Command[] = [
    ...points.flatMap((at, i): Command[] => (existing[i] ? [] : [{ type: "addPart", part: { ...base, ref: corners[i]!, kind: "corner", at } }])),
    ...lines.map((ref, i): Command => ({ type: "addPart", part: { ...base, ref, kind: "line", a: corners[i]!, b: corners[(i + 1) % points.length]!, ...(opts.bulges?.[i] ? { bulge: opts.bulges[i] } : {}), ...(opts.exacts?.[i] ? { exact: opts.exacts[i] } : {}) } })),
  ];
  return { command: { type: "batch", commands }, corners, lines };
}

export function drawRectangle(s: Scene, plane: Ref, a: Vec3, b: Vec3, u: Vec3, v: Vec3) {
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const du = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
  const dv = d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
  const at = (x: number, y: number): Vec3 => [a[0] + u[0] * x + v[0] * y, a[1] + u[1] * x + v[1] * y, a[2] + u[2] * x + v[2] * y];
  return drawChain(s, plane, [at(0, 0), at(du, 0), at(du, dv), at(0, dv)], true);
}

export function drawCircle(s: Scene, plane: Ref, centre: Vec3, radius: number): { command: Command; centre: Ref; circle: Ref } {
  const id = nextId(s, "e");
  const centreRef = drawnRef(`${id}.c`);
  const circle = drawnRef(`${id}.k`);
  const base = { origin: "drawn" as const, plane, movable: true };
  return {
    command: { type: "batch", commands: [
      { type: "addPart", part: { ...base, ref: centreRef, kind: "corner", at: centre } },
      { type: "addPart", part: { ...base, ref: circle, kind: "circle", center: centreRef, radius } },
    ] },
    centre: centreRef,
    circle,
  };
}

/**
 * A regular polygon (`dec_polygon_tool`): `sides` corners on the circle about `centre`, the first at `first` radians from the plane's u axis, as a closed loop of lines that share their corners, every side made equal in length to the first
 * (equal-length relations), so moving a corner leaves the sides alike. The relation ids follow the scene's counter.
 */
export function drawPolygon(s: Scene, plane: Ref, centre: Vec3, radius: number, sides: number, first: number, u: Vec3, v: Vec3) {
  const at = (k: number): Vec3 => {
    const a = first + (2 * Math.PI * k) / sides, [x, y] = [radius * Math.cos(a), radius * Math.sin(a)];
    return [centre[0] + u[0] * x + v[0] * y, centre[1] + u[1] * x + v[1] * y, centre[2] + u[2] * x + v[2] * y];
  };
  const r = drawChain(s, plane, Array.from({ length: sides }, (_, k) => at(k)), true);
  const base = s.counter + 1 + 2 * sides; // after the parts of the shape the counter is at least this
  const rels: Command[] = r.lines.slice(1).map((line, i): Command => ({ type: "addRelation", relation: { id: formatId("r", base + i), kind: "equalLength", parts: [r.lines[0]!, line] } }));
  return { ...r, command: (rels.length ? { type: "batch", commands: [r.command, ...rels] } : r.command) as Command };
}

/**
 * A rectangle as it is drawn by hand: four corners and lines kept level with the plane's axes (horizontal on the two sides along u, vertical on the two along v),
 * so moving a corner or typing a size keeps it a rectangle. The relation ids follow the scene's counter.
 */
export function drawSquaredRectangle(s: Scene, plane: Ref, a: Vec3, b: Vec3, u: Vec3, v: Vec3) {
  const r = drawRectangle(s, plane, a, b, u, v);
  const base = s.counter + 1 + 8; // after the eight parts of the shape the counter is at least this
  const kinds = ["horizontal", "vertical", "horizontal", "vertical"] as const;
  const rels: Command[] = r.lines.map((line, i): Command => ({ type: "addRelation", relation: { id: formatId("r", base + i), kind: kinds[i]!, parts: [line] } }));
  return { ...r, command: { type: "batch", commands: [r.command, ...rels] } as Command };
}

/** An arc through two ends and a point on it, made as an arc about a centre point (a corner of its own, so it can be positioned and sized with constraints), with the relation that keeps both ends the same distance from the centre. */
export function drawArc(s: Scene, plane: Ref, a: Vec3, m: Vec3, b: Vec3, normal: Vec3): { command: Command; line: Ref; centre: Ref } | null {
  const c = circumcentre(a, m, b);
  if (!c) return null;
  const ccw = dot(cross(sub(a, c), sub(m, c)), normal) > 0; // the middle is counter-clockwise from the start: the arc goes that way round
  const d = drawChain(s, plane, [a, b], false, { reuse: true });
  const id = nextId(s, "e");
  const centre = drawnRef(`${id}.c`);
  const line = d.lines[0]!;
  const commands: Command[] = [];
  for (const c2 of (d.command as { type: "batch"; commands: Command[] }).commands) {
    if (c2.type === "addPart" && c2.part.kind === "line") commands.push({ type: "addPart", part: { ...c2.part, center: centre, ccw } }); // the chain's line becomes the arc
    else commands.push(c2);
  }
  commands.unshift({ type: "addPart", part: { origin: "drawn", plane, movable: true, ref: centre, kind: "corner", at: c } });
  commands.push({ type: "addRelation", relation: { id: nextId(s, "r"), kind: "arcEnds", parts: [line, centre] } });
  return { command: { type: "batch", commands }, line, centre };
}

/** A spline through these points (the first and the last are its ends, corners like any line's, joined to a corner already there): one line that keeps the points between (`Line.spline`, `dec_spline_and_cams`). */
export function drawSpline(s: Scene, plane: Ref, pts: readonly Vec3[], normal: Vec3): { command: Command; line: Ref } | null {
  const inner = splineStored(pts, normal);
  if (!inner) return null;
  const d = drawChain(s, plane, [pts[0]!, pts[pts.length - 1]!], false, { reuse: true });
  const commands: Command[] = [];
  for (const c2 of (d.command as { type: "batch"; commands: Command[] }).commands) commands.push(c2.type === "addPart" && c2.part.kind === "line" ? { type: "addPart", part: { ...c2.part, spline: inner } } : c2);
  return { command: { type: "batch", commands }, line: d.lines[0]! };
}

/** A side that is an exact curve of the kernel between these two ends (`Line.exact`, `dec_sketch_exact_curve`): one line like a spline's, with the curve's numbers made relative to its chord. Null when the curve is not on the plane or is one a side cannot hold yet. */
export function drawExact(s: Scene, plane: Ref, a: Vec3, b: Vec3, curve: ExactCurve, normal: Vec3): { command: Command; line: Ref } | null {
  const exact = exactStored(curve, a, b, normal);
  if (!exact) return null;
  const d = drawChain(s, plane, [a, b], false, { reuse: true });
  const commands: Command[] = [];
  for (const c2 of (d.command as { type: "batch"; commands: Command[] }).commands) commands.push(c2.type === "addPart" && c2.part.kind === "line" ? { type: "addPart", part: { ...c2.part, exact } } : c2);
  return { command: { type: "batch", commands }, line: d.lines[0]! };
}

// (a corner drawn on a spot where another corner stands is no longer joined to it by a Coincident made by itself: the human decided that nothing is constrained unless asked, `in_2071`; it is offered, not made)

