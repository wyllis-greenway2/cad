// The tool that makes a solid of Shape (`dec_solids`): a click places it on a plane or a face, the pointer and typed numbers give its sizes (a second click fixes those of its base, the height then
// follows the pointer), and a click, Enter or Create makes it as one step. The solid is seen as it will be all the while.
import type { AppState, Env } from "./state.ts";
import type { Tool } from "../tools.ts";
import { projector } from "../camera.ts";
import { run, scene as sceneOf } from "../session.ts";
import { nextId } from "../../operation/scene.ts";
import { localOf, liftOf, normalOfPlane, type Plane } from "../../operation/part.ts";
import { SOLIDS, solidFaces, placed, solidProblem, type SolidShape, type SolidSizes, type SolidFrame, type SolidField } from "../../operation/solidshapes.ts";
import { typedLength, lengthText, units } from "../../shared/units.ts";
import { worldRef } from "../../shared/ref.ts";
import { scale, sub, dot, type Vec3 } from "../../math/vec.ts";

/** `typed`: the text of each field; `h`: the height where the pointer is (negative: into the face) */
export interface SolidState { shape: SolidShape; typed: string[]; field: number; h?: number }
export const armedSolid = (shape: SolidShape): SolidState => ({ shape, typed: SOLIDS[shape].fields.map(() => ""), field: SOLIDS[shape].fields.findIndex((x) => x.role !== "sides" && x.role !== "detail") });

const planeOf = (s: AppState, t: Tool): Plane | null => { const p = sceneOf(s.session).parts[t.plane ?? worldRef("XY")]; return p?.kind === "plane" ? p : null; };
export const hasHeight = (shape: SolidShape): boolean => SOLIDS[shape].fields.some((f) => f.role === "height");

/** The size a solid has as soon as it is placed, until the pointer goes off from there or a number is typed (mm). */
const START = 20;
const reached = (x: number): number => (x > 0.5 ? x : START);
/** The sizes as they stand: typed, else from where the pointer is, else the size it starts with. */
export function sizesOf(pl: Plane, t: Tool): SolidSizes {
  const st = t.solid!, a = t.points[0], b = t.points[1] ?? t.cursor ?? a;
  const [ax, ay] = a ? localOf(pl, a) : [0, 0], [bx, by] = b ? localOf(pl, b) : [ax, ay];
  const typed = (role: SolidField["role"]): number | null => {
    const i = SOLIDS[st.shape].fields.findIndex((f) => f.role === role), text = i < 0 ? "" : st.typed[i] ?? "";
    if (!text) return null;
    const n = role === "sides" || role === "detail" ? Math.round(Number(text)) : typedLength(text);
    return n === null || !Number.isFinite(n) ? null : Math.abs(n);
  };
  const reach = st.shape === "box" ? 0 : reached(2 * Math.hypot(bx - ax, by - ay));
  const base = typed("base") ?? reach;
  return {
    width: typed("width") ?? reached(Math.abs(bx - ax)), depth: typed("depth") ?? reached(Math.abs(by - ay)),
    base, height: typed("height") ?? st.h ?? START, top: typed("top") ?? 0, tube: typed("tube") ?? base / 4,
    sides: typed("sides") ?? (st.shape === "pyramid" ? 4 : 6), detail: typed("detail") ?? 2,
  };
}
/** Where it stands: a box from its first corner the way the pointer went, the others about their middle, a polygon's first corner toward the pointer. A height below the plane turns it over. */
export function frameOfSolid(pl: Plane, t: Tool, d: SolidSizes): SolidFrame {
  const st = t.solid!, a = t.points[0] ?? pl.at, b = t.points[1] ?? t.cursor ?? a;
  const n = normalOfPlane(pl), [ax, ay] = localOf(pl, a), [bx, by] = localOf(pl, b);
  let o = a, u: Vec3 = pl.u;
  if (st.shape === "box") o = liftOf(pl, [ax + ((bx < ax ? -1 : 1) * d.width) / 2, ay + ((by < ay ? -1 : 1) * d.depth) / 2]);
  else if ((st.shape === "prism" || st.shape === "pyramid") && Math.hypot(bx - ax, by - ay) > 1e-6) { const q = sub(b, a), flat = sub(q, scale(n, dot(q, n))) as Vec3; u = scale(flat, 1 / Math.hypot(...flat)) as Vec3; }
  return { o, u, n: d.height < 0 ? (scale(n, -1) as Vec3) : n };
}
/** The triangles and the outline of the solid as it stands (flat xyz), for the picture of it; null while it has no size. */
export function solidPicture(s: AppState): { positions: Float32Array; lines: Float32Array } | null {
  const t = s.tool;
  if (!t?.solid || !t.points.length) return null;
  const pl = planeOf(s, t);
  if (!pl) return null;
  const sizes = sizesOf(pl, t), round = ["cylinder", "cone", "sphere", "torus"].includes(t.solid.shape);
  const flat = hasHeight(t.solid.shape) && Math.abs(sizes.height) < 0.05 ? { ...sizes, height: 0.05 } : sizes; // (before the height is set, the base alone)
  if (solidProblem(t.solid.shape, flat)) return null;
  const made = solidFaces(t.solid.shape, flat), pts = placed(made, frameOfSolid(pl, t, flat));
  const tris: number[] = [], lines: number[] = [];
  for (const f of made.faces) {
    for (let i = 1; i + 1 < f.length; i++) tris.push(...pts[f[0]!]!, ...pts[f[i]!]!, ...pts[f[i + 1]!]!);
    // (a flat-faced solid: every edge; a round one: only its flat ends)
    if (!round || f.length > 4) f.forEach((i, k) => lines.push(...pts[i]!, ...pts[f[(k + 1) % f.length]!]!));
  }
  return { positions: Float32Array.from(tris), lines: Float32Array.from(lines) };
}

/** What is said of the first field whose text cannot be read (a length that is no number, a count that is no whole number), or null (`in_4151`). An empty field is not typed. */
export function unreadField(st: SolidState): string | null {
  for (const [i, f] of SOLIDS[st.shape].fields.entries()) {
    const text = (st.typed[i] ?? "").trim();
    if (text === "") continue;
    if (f.role === "sides" && !Number.isInteger(Number(text))) return "the sides are a whole number from 3 to 64"; // (6.0 is 6, as it was read before)
    if (f.role === "detail" && !Number.isInteger(Number(text))) return "the detail is a whole number from 1 to 8";
    if (f.role !== "sides" && f.role !== "detail" && typedLength(text) === null) return "not a number: use digits, a point or comma, + - * / and brackets, and mm cm m in";
  }
  return null;
}
/** The solid made, and the tool put away; refused with the reason while its numbers make none. */
export function makeSolid(s: AppState): AppState {
  const t = s.tool!, pl = planeOf(s, t);
  if (!pl) return s;
  const unread = unreadField(t.solid!); // (text that is no number is said, not made at the size the pointer or the start gives, `dec_typed_numbers_are_read`, `in_4151`)
  if (unread) return { ...s, session: { ...s.session, message: unread } };
  const sizes = sizesOf(pl, t), why = solidProblem(t.solid!.shape, sizes);
  if (why) return { ...s, session: { ...s.session, message: why } };
  const { o, u, n } = frameOfSolid(pl, t, sizes), r = (x: number): number => Math.round(x * 1e9) / 1e9 + 0;
  const params = {
    shape: t.solid!.shape, ...Object.fromEntries(Object.entries(sizes).map(([k, x]) => [k, r(Math.abs(x))])),
    ox: r(o[0]), oy: r(o[1]), oz: r(o[2]), ux: r(u[0]), uy: r(u[1]), uz: r(u[2]), nx: r(n[0]), ny: r(n[1]), nz: r(n[2]),
  };
  const session = run(s.session, { type: "addStep", step: { id: nextId(sceneOf(s.session), "s"), type: "solid", parts: [], params } });
  if (session.message) return { ...s, session };
  return { ...s, tool: null, resume: null, menu: null, session: { ...session, click: { ...session.click, selection: [] } } };
}
/** A click once the solid has been placed: the base fixed, or the solid made. */
export function solidClick(s: AppState, at: Vec3 | null): AppState {
  const t = s.tool!;
  if (!hasHeight(t.solid!.shape)) return makeSolid(at ? { ...s, tool: { ...t, cursor: at } } : s);
  if (t.points.length > 1) return makeSolid(s);
  return at ? { ...s, session: { ...s.session, message: null }, tool: { ...t, points: [t.points[0]!, at], cursor: at } } : s;
}
/** How far off the plane the pointer stands, along the upright line through the second click. */
export function heightAt(s: AppState, x: number, y: number, env: Env): number | null {
  const t = s.tool!, pl = planeOf(s, t);
  if (!pl) return null;
  const n = normalOfPlane(pl), from = t.points[1] ?? t.points[0]!;
  const ray = projector(s.cam, env.w, env.h).ray(x, y);
  const w = sub(from, ray.o), b = dot(n, ray.d), den = 1 - b * b;
  if (den < 0.02) return null; // (a view straight at the plane shows no height: it is turned, or typed)
  return Math.round(((b * dot(ray.d, w) - dot(n, w)) / den) * 10) / 10;
}
export const solidTyped = (t: Tool, field: number, text: string): Tool => ({ ...t, solid: { ...t.solid!, field, typed: t.solid!.typed.map((x, i) => (i === field ? text : x)) } });
/** A length as the box takes it (with inches in use it is turned afterwards, `entry.ts` `inUnits`). */
const mm = (v: number): string => (units.system === "in" ? String(Math.round(v * 1e6) / 1e6 + 0) : lengthText(v));
/** The fields of the box beside it: what is typed, else what it is now. */
export function solidFields(pl: Plane | undefined, t: Tool): { label: string; value: string; typed: boolean; count: boolean }[] {
  const st = t.solid!;
  const sizes = pl && t.points.length ? sizesOf(pl, t) : null;
  return SOLIDS[st.shape].fields.map((f, i) => {
    const count = f.role === "sides" || f.role === "detail", typed = st.typed[i] ?? "";
    return { label: f.label, count, typed: !!typed, value: typed || (sizes ? (count ? String(sizes[f.role]) : mm(Math.abs(sizes[f.role]))) : "") };
  });
}
