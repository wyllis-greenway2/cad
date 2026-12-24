// A gear that keeps its numbers (`dec_gear_tool`, `in_577`): the scene holds a record (the plane, the centre, the numbers) and the gear's parts are made from it each time the scene is derived, as the copies of a repeat are
// (`repeat.ts`), so changing the numbers changes the gear and the bodies made from it. The parts are locked (they are the gear's, not drawn); they are named by the gear and their place in the outline
// (`d/g_003.s17`), so a step made from them finds them again; when the numbers change the count of sides, the steps that use the whole outline are given the new sides. Pure: scenes in, scenes out.
import type { Ref } from "../shared/ref.ts";
import { drawnRef } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Scene, Step } from "./scene.ts";
import { nextId, bumpCounter } from "./scene.ts";
import type { Part } from "./part.ts";
import { gearOutline, helixTwist, helixShear, hasBody, chamferOf, edgeOutlines } from "./gear.ts";
import { boreLoop } from "./bore.ts";
import type { GearSpec, GearOutline } from "./gear.ts";
import { wheelEnds } from "./wheelinset.ts";
import { wormRefs, wormParts, wormSteps, wheelRefs, wheelParts, wheelSteps } from "./wormscene.ts";
import { wheelSections } from "./wheelsections.ts";
import { bevelRefs, bevelParts, bevelSteps } from "./bevelscene.ts";
import { crownRefs, crownParts, crownSteps } from "./crownscene.ts";
import { spiralRefs, spiralParts, spiralSteps } from "./spiralscene.ts";
import { faceRefs, faceParts, faceSteps } from "./facescene.ts";
import { isCrown } from "./bevel.ts";
import { crownShaft } from "./crown.ts";
import { camShapes } from "./cams.ts";
import { camParts, camRefs, camSteps } from "./camscene.ts";
import { meshBevel, meshFace } from "./mesh.ts";

/** `at`: the centre, in the world; `turn`: how far the gear is turned about its centre in its plane, radians (tooth 0 points along the plane's first direction when 0); `spec`: the numbers (`gear.ts`) */
export interface GearRecord { id: string; plane: Ref; at: Vec3; spec: GearSpec; turn?: number; /** a cam's follower: the slider mate whose body rides the cam's edge, and the side of the cam it is on along the slider's direction (`gearcouple.ts`, stage 3) */ follower?: { mate: string; side: 1 | -1 }; /** the gear this one was meshed with when it was made (Mesh gear): they turn each other (`gearcouple.ts`, `dec_mechanism_motion`) */ meshWith?: string }

const gearsOf = (s: Scene): readonly GearRecord[] => s.gears ?? [];
/** Whether this part is made by the gear `id`. */
export const isMade = (id: string, ref: Ref): boolean => ref.startsWith(`d/${id}.`);
export const madeByAGear = (s: Scene, ref: Ref): boolean => gearsOf(s).some((g) => isMade(g.id, ref));

const cache = new Map<string, Result<GearOutline>>();
function outlineOf(spec: GearSpec): Result<GearOutline> {
  const key = JSON.stringify(spec);
  let r = cache.get(key);
  if (!r) {
    r = gearOutline(spec);
    if (cache.size > 64) cache.clear();
    cache.set(key, r);
  }
  return r;
}
const cornerRef = (id: string, i: number): Ref => drawnRef(`${id}.p${i}`);
const lineRef = (id: string, i: number): Ref => drawnRef(`${id}.s${i}`);
/** The sides of a gear's outline, in order (what a step that extrudes it names), the circle of its bore and, for a ring, the circle of its wall; empty if the numbers make no gear. */
export function gearRefs(rec: GearRecord): { lines: Ref[]; wall?: Ref; bore?: string } {
  if (rec.spec.cam) return camRefs(rec); // (a cam or a ratchet, `camscene.ts`)
  const o = outlineOf(rec.spec);
  if (!o.ok) return { lines: [] };
  if (rec.spec.bevel?.facegear !== undefined) { const b = faceRefs(rec); return { lines: b.lines.length ? b.lines : b.sections[0] ?? [], ...((b.bore ?? b.plateBore) ? { bore: (b.bore ?? b.plateBore)! } : {}) }; } // (a face gear drive: the pinion's outline, the face gear's tip section)
  if (rec.spec.bevel?.spiral !== undefined && !isCrown(rec.spec)) { const b = spiralRefs(rec); return { lines: b.sections[0] ?? [], ...(b.bores[0] ? { bore: b.bores[0] } : {}) }; } // (a spiral bevel gear: the heel's first plane)
  if (rec.spec.bevel && isCrown(rec.spec)) { const c = crownRefs(rec); return { lines: c.sections[0]!, ...(c.plateBore ? { bore: c.plateBore } : {}) }; } // (a crown gear: the tip's section)
  if (rec.spec.bevel) { const b = bevelRefs(rec); return { lines: b.sections[0]!, ...(b.bores[0] ? { bore: b.bores[0] } : {}) }; } // (the big end)
  if (rec.spec.worm) return { lines: wormRefs(rec).threads[0]! }; // (the thread's figure)
  if (rec.spec.wheel) { const w = wheelRefs(rec); return { lines: w.sections[Math.floor(w.sections.length / 2)]!, ...(w.bores[0] ? { bore: w.bores[Math.floor(w.bores.length / 2)]! } : {}) }; } // (the middle section)
  return { lines: o.value.points.map((_, i) => lineRef(rec.id, i)), ...(o.value.outerRadius !== undefined ? { wall: drawnRef(`${rec.id}.k`) } : {}), ...(!rec.spec.internal && (rec.spec.bore ?? 0) > 0 ? { bore: boreGroup(rec) } : {}) };
}

/** The bore as a hole of a step names it: its circle, or the sides of its D or keyway loop joined by commas. */
function boreGroup(rec: GearRecord): string {
  const l = boreLoop(rec.spec);
  return l ? l.points.map((_, i) => drawnRef(`${rec.id}.bs${i}`)).join(",") : drawnRef(`${rec.id}.b`);
}

/** The parts of a gear: the corners and sides of its outline and, for a ring, its wall's circle. Locked. Empty if its plane is not there or the numbers make no gear. */
function partsOf(s: Scene, rec: GearRecord): Part[] {
  if (rec.spec.bevel?.facegear !== undefined) return faceParts(s, rec);
  if (rec.spec.bevel?.spiral !== undefined && !isCrown(rec.spec)) return spiralParts(s, rec);
  if (rec.spec.bevel) return isCrown(rec.spec) ? crownParts(s, rec) : bevelParts(s, rec);
  if (rec.spec.cam) return camParts(s, rec);
  if (rec.spec.worm) return wormParts(s, rec);
  if (rec.spec.wheel) return wheelParts(s, rec);
  const plane = s.parts[rec.plane];
  const o = outlineOf(rec.spec);
  if (!plane || plane.kind !== "plane" || !o.ok) return [];
  const g = o.value;
  const [ct, st] = [Math.cos(rec.turn ?? 0), Math.sin(rec.turn ?? 0)];
  const at = (q: readonly [number, number]): Vec3 => { const p = [q[0] * ct - q[1] * st, q[0] * st + q[1] * ct]; return [rec.at[0] + plane.u[0] * p[0]! + plane.v[0] * p[1]!, rec.at[1] + plane.u[1] * p[0]! + plane.v[1] * p[1]!, rec.at[2] + plane.u[2] * p[0]! + plane.v[2] * p[1]!]; };
  const base = { origin: "drawn" as const, plane: rec.plane, movable: false };
  const n = g.points.length;
  const out: Part[] = g.points.map((p, i): Part => ({ ...base, ref: cornerRef(rec.id, i), kind: "corner", at: at(p) }));
  for (let i = 0; i < n; i++) out.push({ ...base, ref: lineRef(rec.id, i), kind: "line", a: cornerRef(rec.id, i), b: cornerRef(rec.id, (i + 1) % n), ...(g.bulges[i] ? { bulge: g.bulges[i]! } : {}) });
  if (g.outerRadius !== undefined) {
    out.push({ ...base, ref: drawnRef(`${rec.id}.c`), kind: "corner", at: rec.at });
    out.push({ ...base, ref: drawnRef(`${rec.id}.k`), kind: "circle", center: drawnRef(`${rec.id}.c`), radius: g.outerRadius });
  }
  const loop = !g.outerRadius ? boreLoop(rec.spec) : null;
  if (loop) {
    const m = loop.points.length;
    loop.points.forEach((p, i) => out.push({ ...base, ref: drawnRef(`${rec.id}.bp${i}`), kind: "corner", at: at(p) }));
    loop.points.forEach((_, i) => out.push({ ...base, ref: drawnRef(`${rec.id}.bs${i}`), kind: "line", a: drawnRef(`${rec.id}.bp${i}`), b: drawnRef(`${rec.id}.bp${(i + 1) % m}`), ...(loop.bulges[i] ? { bulge: loop.bulges[i]! } : {}) }));
  } else if (!g.outerRadius && (rec.spec.bore ?? 0) > 0) {
    out.push({ ...base, ref: drawnRef(`${rec.id}.bc`), kind: "corner", at: rec.at });
    out.push({ ...base, ref: drawnRef(`${rec.id}.b`), kind: "circle", center: drawnRef(`${rec.id}.bc`), radius: rec.spec.bore! / 2 });
  }
  return out;
}
const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The step of a tooth chamfer (`in_760`, `in_859`): the kernel cuts a flat wedge off each tooth tip at each face of the gear's body (the body the gear's first step made, `@s0`; a cut by another kind of step acts on every body, so the neighbours are not asked). */
function chamferSteps(s: Scene, rec: GearRecord): Omit<Step, "id">[] {
  const plane = s.parts[rec.plane], o = outlineOf(rec.spec), ch = chamferOf(rec.spec);
  if (rec.spec.rack && plane && plane.kind === "plane" && o.ok && ((rec.spec.chamfer ?? 0) > 0 || (rec.spec.edge ?? 0) > 0) && (rec.spec.width ?? 0) > 0) { // a rack's chamfer (`in_924`): the tips of the teeth at the two faces, or the whole edge of both faces, by the kernel's chamfer
    const n = cross3(plane.u, plane.v), len = Math.hypot(...n) || 1;
    const [c, sn] = [Math.cos(rec.turn ?? 0), Math.sin(rec.turn ?? 0)];
    const up: Vec3 = [-plane.u[0] * sn + plane.v[0] * c, -plane.u[1] * sn + plane.v[1] * c, -plane.u[2] * sn + plane.v[2] * c]; // (across the rack: the way its teeth stand)
    const tips = (rec.spec.chamfer ?? 0) > 0;
    return [{ type: "chamferEnds", parts: ["@s0"] as Ref[], params: { gear: rec.id, size: tips ? rec.spec.chamfer! * rec.spec.module : rec.spec.edge!, width: rec.spec.width!, cx: rec.at[0], cy: rec.at[1], cz: rec.at[2], dx: n[0] / len, dy: n[1] / len, dz: n[2] / len, ...(tips ? { tx: up[0], ty: up[1], tz: up[2], tip: o.value.tipRadius } : {}) } }];
  }
  if (!plane || plane.kind !== "plane" || !o.ok || !ch) return [];
  const pin = rec.spec.bevel?.facegear === "pinion" && rec.spec.bevel.frame; // (a face gear drive's pinion stands in the frame its pair gave it: its axis the normal of that, its tooth 0 along the first direction turned by its turn, `facescene.ts`)
  const [pu, pv] = pin ? pin : [plane.u, plane.v];
  const n = cross3(pu, pv), len = Math.hypot(...n) || 1;
  const [c, sn] = [Math.cos(rec.turn ?? 0), Math.sin(rec.turn ?? 0)];
  const first: Vec3 = [pu[0] * c + pv[0] * sn, pu[1] * c + pv[1] * sn, pu[2] * c + pv[2] * sn]; // (tooth 0)
  const twist = ((helixTwist(rec.spec) ?? 0) * Math.PI) / 180;
  return [{ type: "toothChamfer", parts: ["@s0"] as Ref[], params: { gear: rec.id, teeth: Math.round(rec.spec.teeth), tip: o.value.tipRadius, depth: ch.depth, width: ch.width, side: ch.side, twist, cx: rec.at[0], cy: rec.at[1], cz: rec.at[2], dx: n[0] / len, dy: n[1] / len, dz: n[2] / len, ux: first[0], uy: first[1], uz: first[2] } }];
}

/** The scene with its gears' parts made again from the records as they are now (the old ones taken out first). */
export function withGears(s: Scene): Scene {
  const recs = gearsOf(s);
  if (!recs.length) return s;
  const parts: Record<string, Part> = {};
  const prefixes = recs.map((r) => `d/${r.id}.`);
  for (const p of Object.values(s.parts)) if (!(p.origin === "drawn" && prefixes.some((x) => p.ref.startsWith(x)))) parts[p.ref] = p;
  for (const r of recs) for (const p of madeParts({ ...s, parts }, r)) parts[p.ref] = p;
  return { ...s, parts };
}

/**
 * The parts of a gear, kept while its record and its plane are the same ones: made again for every change of the scene they were new objects each time, so that everything worked out from them (a loop's points, a face) was worked out
 * again for every gear on every edit (`in_727`). A gear whose numbers change has a new record, and so new parts.
 */
const madeKept = new WeakMap<GearRecord, { plane: Part | undefined; parts: Part[] }>();
function madeParts(s: Scene, rec: GearRecord): Part[] {
  const plane = s.parts[rec.plane];
  const kept = madeKept.get(rec);
  if (kept && kept.plane === plane) return kept.parts;
  const parts = partsOf(s, rec);
  madeKept.set(rec, { plane, parts });
  return parts;
}

/** The figure of the body of a plain gear or a ring: the outline and its bore, or, for a ring, the circle of its wall with the teeth as the hole. */
function bodyFigure(rec: GearRecord): { parts: Ref[]; holes?: string } {
  const r = gearRefs(rec);
  if (rec.spec.internal && r.wall) return { parts: [r.wall as Ref], holes: r.lines.join(",") };
  return { parts: r.lines, ...(r.bore ? { holes: r.bore } : {}) };
}
/** The numbers of the step that makes the body of a gear with a helix or a thickness (`in_697`): the whole outline carried along the plane's normal through the centre for the thickness, turning for a helix (`dec_spiral_extrude`, the twist about the normal), and which gear it is of. */
function bodyParams(s: Scene, rec: GearRecord): { step: Omit<Step, "id"> } | null {
  const plane = s.parts[rec.plane];
  if (!hasBody(rec.spec) || !plane || plane.kind !== "plane") return null;
  const fig = bodyFigure(rec);
  const edge = edgeOutlines(rec.spec);
  if (edge) { // an edge chamfer (`in_866`): the body is made by the kernel from the full outline and the one inset by the chamfer
    const n3 = cross3(plane.u, plane.v), len3 = Math.hypot(...n3) || 1;
    const [ct, st] = [Math.cos(rec.turn ?? 0), Math.sin(rec.turn ?? 0)];
    const text = (o: { points: [number, number][]; bulges: number[] }) => o.points.map((p, i) => `${+p[0].toFixed(7)} ${+p[1].toFixed(7)} ${+(o.bulges[i] ?? 0).toFixed(9)}`).join(";");
    const ring = !!rec.spec.internal;
    return { step: { type: "chamferBody", parts: fig.parts, params: { full: text(edge.full), inset: text(edge.inset), edge: edge.c, width: rec.spec.width!, bore: ring ? 0 : rec.spec.bore ?? 0, wall: ring ? edge.full.outerRadius ?? 0 : 0, cx: rec.at[0], cy: rec.at[1], cz: rec.at[2], dx: n3[0] / len3, dy: n3[1] / len3, dz: n3[2] / len3, ux: plane.u[0] * ct + plane.v[0] * st, uy: plane.u[1] * ct + plane.v[1] * st, uz: plane.u[2] * ct + plane.v[2] * st, ...(fig.holes ? { holes: fig.holes } : {}), gear: rec.id } } };
  }
  const shear = helixShear(rec.spec);
  if (shear !== null) { // a helical rack (`in_783`): its section carried through the thickness, slid along the rack by tan(helix) for each mm (the rack's own x is the plane's first direction turned by the record's turn)
    const [c, sn] = [Math.cos(rec.turn ?? 0), Math.sin(rec.turn ?? 0)];
    return { step: { type: "extrude", parts: fig.parts, params: { depth: rec.spec.width!, slantx: shear * c, slanty: shear * sn, ...(fig.holes ? { holes: fig.holes } : {}), mode: "new", gear: rec.id } } };
  }
  const turn = helixTwist(rec.spec);
  if (turn === null) return rec.spec.width ? { step: { type: "extrude", parts: fig.parts, params: { depth: rec.spec.width, ...(fig.holes ? { holes: fig.holes } : {}), mode: "new", gear: rec.id } } } : null; // (a thickness and no helix: a straight extrusion)
  const [u, v] = [plane.u, plane.v];
  const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = Math.hypot(...n) || 1;
  return { step: { type: "revolve", parts: fig.parts, params: { ...(fig.holes ? { holes: fig.holes } : {}), angle: turn, advance: rec.spec.width!, ax: rec.at[0], ay: rec.at[1], az: rec.at[2], dx: n[0] / len, dy: n[1] / len, dz: n[2] / len, mode: "new", gear: rec.id } } };
}
/** The steps that make the body of a gear that has one made with it (a helical gear's twist, a worm's core and threads, a worm wheel's loft), without their names; none for a plain gear. */
/** What a gear's body is called in the History, by what it is and its count of teeth (`in_3176` question 18): it read "Extrude 5.1 mm". */
function gearName(spec: GearSpec): string {
  if (spec.cam) return "Cam";
  if (spec.worm) return "Worm";
  const n = Math.round(spec.teeth); // (each a whole text, so it can be translated, `dec_languages`)
  if (spec.wheel) return `Worm wheel, ${n} teeth`;
  if (spec.rack) return `Rack, ${n} teeth`;
  if (spec.pulley) return `Pulley, ${n} teeth`;
  if (spec.sprocket) return `Sprocket, ${n} teeth`;
  if (spec.bevel) return `Bevel gear, ${n} teeth`;
  return spec.internal ? `Ring gear, ${n} teeth` : `Gear, ${n} teeth`;
}
/** A gear's own steps, the first of them named for the gear. */
function ownedSpecs(s: Scene, rec: GearRecord): Omit<Step, "id">[] {
  return bareSpecs(s, rec).map((st, i) => (i === 0 ? { ...st, params: { ...st.params, label: gearName(rec.spec) } } : st));
}
function bareSpecs(s: Scene, rec: GearRecord): Omit<Step, "id">[] {
  if (rec.spec.cam) return camSteps(s, rec) ?? []; // (a Geneva drive that comes as a model, `camscene.ts`)
  if (rec.spec.bevel?.facegear === "pinion") { const f = faceSteps(s, rec); return f ? [...f, ...chamferSteps(s, rec)] : []; } // (the spur pinion of a face gear drive: its body, then its tooth chamfer if it has one, `dec_bevel_chamfer`)
  if (rec.spec.bevel?.facegear !== undefined) return faceSteps(s, rec) ?? [];
  if (rec.spec.bevel?.spiral !== undefined && !isCrown(rec.spec)) return spiralSteps(s, rec) ?? [];
  if (rec.spec.bevel) return (isCrown(rec.spec) ? crownSteps(s, rec) : bevelSteps(s, rec)) ?? [];
  if (rec.spec.worm) return wormSteps(s, rec) ?? [];
  if (rec.spec.wheel) return wheelSteps(s, rec) ?? [];
  const body = bodyParams(s, rec);
  return body ? [body.step, ...chamferSteps(s, rec)] : [];
}
/** A gear's own steps that name each other's bodies (`@s0`: the body the gear's first step made, `@s1` the second's, as a worm wheel's land is joined): the names put in, now that the steps are named. */
function resolveOwnRefs(steps: readonly Step[]): Step[] {
  return steps.map((st) => st.parts.some((r) => /^@s\d+$/.test(r)) ? { ...st, parts: st.parts.map((r) => { const m = /^@s(\d+)$/.exec(r); return m ? (`b/x_${steps[Number(m[1])]!.id}/o` as Ref) : r; }) } : st);
}
/** A step made from a gear's record may name the steps before it of the same gear as `$0`, `$1`...: the names they were given, put in. */
const named = (st: Step, before: readonly Step[]): Step => (st.parts.some((p) => p.includes("$")) ? { ...st, parts: st.parts.map((p) => p.replace(/\$(\d+)/g, (_, k: string) => before[Number(k)]?.id ?? "")) as Ref[] } : st);
const ownedBy = (id: string) => (st: Step): boolean => st.params.gear === id;
/** The ids a gear or planetary command gave the steps it made, by the gear or set and which step of it (`g_001/0`, `q_001/capStep`). Kept in the command (`keptStepIds`), so that made again after a change put in before it, its steps have the ids they had and what names them still finds them. */
export type StepIds = Readonly<Record<string, string>>;
/** The id for a step about to be made: the one the command kept for it, when no step has it; else the scene's next. */
export const stepIdFor = (s: Scene, ids: StepIds | undefined, key: string): string => {
  const kept = ids?.[key];
  return kept && /^s_\d+$/.test(kept) && !s.steps.some((x) => x.id === kept) ? kept : nextId(s, "s");
};
/** The steps that make the body of a gear, named, with the scene they are added to: its counter is moved on past them. */
export function ownedSteps(s: Scene, rec: GearRecord, ids?: StepIds): { scene: Scene; steps: Step[] } {
  let cur = s;
  const steps: Step[] = [];
  for (const spec of ownedSpecs(s, rec)) { const st: Step = named({ ...spec, id: stepIdFor(cur, ids, `${rec.id}/${steps.length}`) }, steps); steps.push(st); cur = bumpCounter({ ...cur, steps: [...cur.steps, st] }, st.id); }
  const resolved = resolveOwnRefs(steps);
  if (resolved.some((st, i) => st !== steps[i])) { cur = { ...cur, steps: cur.steps.map((st) => resolved.find((n) => n.id === st.id) ?? st) }; resolved.forEach((st, i) => { steps[i] = st; }); }
  // a worm made for a wheel that is there already: its threads and cuts act on every piece that stands before them (a step that adds or cuts works on all the bodies made so far, and a thread touching the wheel's teeth would join it),
  // so its steps go in front of the wheel's, and the wheel (a piece of its own) comes after, as when the wheel is made for the worm (`in_708`)
  if (rec.spec.worm && steps.length) {
    const wheels = new Set(gearsOf(s).filter((g) => g.spec.wheel).map((g) => g.id));
    const at = s.steps.findIndex((st) => wheels.has(String(st.params.gear)));
    if (at >= 0) cur = { ...cur, steps: [...s.steps.slice(0, at), ...steps, ...s.steps.slice(at)] };
  }
  return { scene: cur, steps };
}

export function addGear(s: Scene, rec: GearRecord): Result<Scene> {
  if (gearsOf(s).some((g) => g.id === rec.id)) return err(`gear ${rec.id} already exists`);
  const pl = s.parts[rec.plane];
  if (!pl || pl.kind !== "plane") return err(`plane ${rec.plane} does not exist`);
  const o = rec.spec.cam ? camShapes(rec.spec.cam) : outlineOf(rec.spec);
  if (!o.ok) return err(o.error);
  if (rec.spec.wheel) { const w = wheelSections(rec.spec); if (!w.ok) return err(w.error); if ((rec.spec.edge ?? 0) > 0) { const e = wheelEnds(rec.spec); if (!e.ok) return err(e.error); } }
  const added = { ...rec, at: [...rec.at] as unknown as Vec3, spec: { ...rec.spec } };
  // a bevel gear made to mesh with another: that one learns of it (the two are put right together when either's teeth are changed, `in_776`)
  const mate = rec.spec.bevel?.with ? gearsOf(s).find((g) => g.id === rec.spec.bevel!.with) : undefined;
  const gears = gearsOf(s).map((g) => (g === mate && mate.spec.bevel && mate.spec.bevel.with === undefined ? { ...g, spec: { ...g.spec, bevel: { ...g.spec.bevel!, with: rec.id } } } : g));
  return ok({ ...s, gears: [...gears, added] });
}

/** `from` replaced by `to` wherever a step names the whole run of them, in whatever order it has them (its figure, a hole of it, a sibling figure). */
function swapRun(st: Step, from: readonly Ref[], to: readonly Ref[]): Step {
  const set = new Set<string>(from);
  const whole = (list: readonly string[]) => list.length === set.size && list.every((r) => set.has(r));
  const group = (text: string, sep: string): string => text.split(sep).map((g) => (whole(g.split(",").filter(Boolean)) ? to.join(",") : g)).join(sep); // (a group of refs joined by commas)
  const params: Record<string, number | string> = { ...st.params };
  if (typeof params.holes === "string") params.holes = group(params.holes, ";");
  if (typeof params.also === "string") params.also = params.also.split("|").map((f) => { const [o, h] = f.split(">"); return `${group(o ?? "", "\u0000")}${h === undefined ? "" : `>${group(h, ";")}`}`; }).join("|");
  return { ...st, parts: whole(st.parts) ? [...to] : st.parts, params };
}
/** A step that names the whole outline: the bore circle a hole of it, or not, as the gear has it now. */
function swapBore(st: Step, lines: readonly Ref[], was: string | undefined, now: string | undefined): Step {
  if (!["extrude", "revolve", "loft", "sweep"].includes(st.type) || st.parts.length !== lines.length || !st.parts.every((r) => lines.includes(r))) return st;
  const groups = String(st.params.holes ?? "").split(";").filter(Boolean).filter((g) => g !== was);
  if (now) groups.push(now);
  const { holes: _h, ...rest } = st.params;
  return { ...st, params: groups.length ? { ...rest, holes: groups.join(";") } : rest };
}
/** New numbers (and, if given, a new centre) for a gear. Refused if the numbers make no gear, or a constraint stands on a corner or side that would be gone. */
function setGearCore(s: Scene, id: string, spec: GearSpec, at?: Vec3, turn?: number, follower?: GearRecord["follower"] | null, ids?: StepIds): Result<Scene> {
  const rec = gearsOf(s).find((g) => g.id === id);
  if (!rec) return err(`gear ${id} does not exist`);
  const o = spec.cam ? camShapes(spec.cam) : outlineOf(spec);
  if (!o.ok) return err(o.error);
  if (spec.wheel) { const w = wheelSections(spec); if (!w.ok) return err(w.error); if ((spec.edge ?? 0) > 0) { const e = wheelEnds(spec); if (!e.ok) return err(e.error); } }
  const next: GearRecord = { ...rec, spec: { ...spec }, ...(at ? { at: [...at] as unknown as Vec3 } : {}), ...(turn !== undefined ? (turn ? { turn } : { turn: undefined }) : {}), ...(follower !== undefined ? { follower: follower ?? undefined } : {}) };
  const [was, now] = [gearRefs(rec), gearRefs(next)];
  const after = new Set(partsOf(s, next).map((p) => p.ref));
  const lost = new Set(Object.keys(s.parts).filter((r) => isMade(id, r as Ref) && !after.has(r as Ref)));
  const rel = s.relations.find((r) => r.parts.some((q) => lost.has(q)));
  if (rel) return err(`that would take away a corner or side that a constraint (${rel.kind}) stands on`);
  const same = was.lines.length === now.lines.length;
  const swapped = same ? s.steps : s.steps.map((st) => swapRun(st, was.lines, now.lines));
  const steps = was.bore === now.bore ? swapped : swapped.map((st) => swapBore(st, now.lines, was.bore, now.bore)); // (a bore put in or taken out is a hole of every figure that is the whole outline)
  // the steps that make its body follow its numbers, its centre and its hand: made again from the record, with the names they had (a gear that is no longer one that has a body made with it loses them)
  const own = ownedBy(id);
  const old = steps.filter(own), fresh = ownedSpecs(s, next);
  const kept = steps.filter((st) => !own(st));
  const at0 = steps.findIndex(own);
  let counter: Scene = { ...s, steps };
  const made: Step[] = [];
  fresh.forEach((spec, i) => { const name = old[i]?.id ?? stepIdFor(counter, ids, `${id}/${i}`); const st: Step = named({ ...spec, id: name }, made); if (!old[i]) counter = bumpCounter({ ...counter, steps: [...counter.steps, st] }, name); made.push(st); });
  const place = at0 < 0 ? kept.length : steps.slice(0, at0).filter((st) => !own(st)).length;
  const resolved = resolveOwnRefs(made);
  const turned = [...kept.slice(0, place), ...resolved, ...kept.slice(place)];
  return ok({ ...counter, steps: turned, gears: gearsOf(s).map((g) => (g === rec ? next : g)) });
}
/**
 * New numbers for a gear, and, for a bevel gear made to mesh with another (`BevelSpec.with`), the other put right with it (`in_776`): the teeth of one are the other's mate teeth, they share the module, the pressure angle, the shaft angle and
 * the face, and the one that stands across (the partner: it has a direction) is placed again from the other (the anchor), phase and all, as when it was made.
 */
/** a hypoid pair's partner takes the edited gear's offset: none when it has none (the old one is dropped) */
function noOffset(offset: number | undefined, spec: GearSpec): GearSpec {
  if (offset || spec.bevel?.offset === undefined) return spec;
  const { offset: _o, ...bevel } = spec.bevel;
  return { ...spec, bevel };
}
/** the partner of a bevel, spiral or crown gear has the edited gear's tooth chamfer too (`dec_bevel_chamfer`): none when it has none; a face gear's spur pinion has none of its own */
function withChamfer(chamfer: number | undefined, spec: GearSpec): GearSpec {
  if (spec.bevel?.facegear !== undefined) return spec;
  if (chamfer) return { ...spec, chamfer };
  if (spec.chamfer === undefined) return spec;
  const { chamfer: _c, ...rest } = spec;
  return rest;
}
export function setGear(s: Scene, id: string, spec0: GearSpec, at?: Vec3, turn?: number, link?: GearRecord["follower"] | null, ids?: StepIds): Result<Scene> {
  const rec = gearsOf(s).find((g) => g.id === id);
  let spec = spec0;
  const mateRec = rec && spec.bevel?.with ? gearsOf(s).find((g) => g.id === spec.bevel!.with) : undefined;
  if (rec && spec.bevel && mateRec && (isCrown(rec.spec) || isCrown(mateRec.spec))) { // a pair with a crown gear: the angle between the shafts follows from the two counts (`dec_crown_gears`), the crown's or the pinion's changed
    const [cz, pz] = isCrown(rec.spec) ? [spec.teeth, spec.bevel.mate] : [spec.bevel.mate, spec.teeth];
    if (pz < cz) spec = { ...spec, bevel: { ...spec.bevel, shaft: crownShaft(cz, pz) } };
  }
  const bv = spec.bevel;
  const other = rec && bv?.with ? gearsOf(s).find((g) => g.id === bv.with) : undefined;
  if (!rec || !bv || !other || !other.spec.bevel || other.spec.bevel.with !== id) return setGearCore(s, id, spec, at, turn, link, ids);
  const edited: GearRecord = { ...rec, spec, ...(at ? { at } : {}), ...(turn !== undefined ? { turn } : {}) };
  const follower = bv.dir !== undefined ? edited : other, anchor = bv.dir !== undefined ? other : edited;
  const fresh = (g: GearRecord): GearSpec => withChamfer(spec.chamfer, noOffset(bv.offset, { ...g.spec, teeth: g === edited ? spec.teeth : bv.mate, module: spec.module, ...(spec.pressure !== undefined ? { pressure: spec.pressure } : {}), bevel: { ...g.spec.bevel!, mate: g === edited ? bv.mate : spec.teeth, ...(bv.shaft !== undefined ? { shaft: bv.shaft } : {}), ...(bv.face !== undefined ? { face: bv.face } : {}), ...(bv.spiral !== undefined ? { spiral: bv.spiral } : {}), ...(bv.offset ? { offset: bv.offset } : {}) }, ...((bv.spiral !== undefined || bv.facegear !== undefined) && spec.backlash !== undefined ? { backlash: spec.backlash } : {}), ...(bv.facegear !== undefined && spec.crown ? { crown: spec.crown } : {}) }));
  const a2: GearRecord = { ...anchor, spec: fresh(anchor) };
  const pl = s.parts[a2.plane];
  if (!pl || pl.kind !== "plane") return setGearCore(s, id, spec, at, turn, undefined, ids);
  const f0 = fresh(follower);
  const placed = (a2.spec.bevel!.facegear !== undefined ? meshFace : meshBevel)(a2, pl.u, pl.v, { teeth: f0.teeth }, follower.spec.bevel!.dir ?? 0);
  if (!placed.ok) return err(placed.error);
  const f2: GearRecord = { ...follower, at: placed.value.at, turn: placed.value.turn, spec: { ...f0, bevel: { ...f0.bevel!, ...(placed.value.spec.bevel!.frame ? { frame: placed.value.spec.bevel!.frame } : {}) } } };
  const first = setGearCore(s, a2.id, a2.spec, anchor === edited ? at : undefined, anchor === edited ? turn : undefined, undefined, ids);
  if (!first.ok) return first;
  return setGearCore(first.value, f2.id, f2.spec, f2.at, f2.turn, undefined, ids);
}
/** A gear taken away: its record and its parts, and the constraints on them. A step made from it stays and is reported broken, as one made from a deleted figure is. */
export function deleteGear(s: Scene, id: string): Result<Scene> {
  if (!gearsOf(s).some((g) => g.id === id)) return err(`gear ${id} does not exist`);
  const parts = Object.fromEntries(Object.entries(s.parts).filter(([k]) => !isMade(id, k as Ref)));
  const rest = gearsOf(s).filter((g) => g.id !== id);
  return ok({ ...s, parts, steps: s.steps.filter((st) => !ownedBy(id)(st)), relations: s.relations.filter((r) => !r.parts.some((q) => isMade(id, q))), gears: rest.length ? rest : undefined });
}
/** The gear a part belongs to: one of its corners, sides or its wall, or a face made of them. */
export function gearOfPart(s: Scene, ref: Ref): GearRecord | undefined {
  const p = s.parts[ref];
  if (p?.kind === "body" && p.id?.startsWith("x_")) { // the body of a gear that has one made with it (a helical gear's twist, a worm, a worm wheel: `in_598`, `in_608`) is the gear's
    const step = s.steps.find((st) => st.id === p.id!.slice(2) && typeof st.params.gear === "string");
    const own = step ? gearsOf(s).find((g) => g.id === step.params.gear) : undefined;
    if (own) return own;
  }
  const refs: Ref[] = p?.kind === "face" ? [...p.loop, ...(p.disk ? [p.disk] : [])] : [ref];
  return gearsOf(s).find((g) => refs.some((r) => isMade(g.id, r)));
}

/**
 * The gear a selected part belongs to, for the gear's icon and its Edit, Helix and Mesh items: what `gearOfPart` finds, and also the body of a gear that was extruded from its outline (or a face of that body), whose
 * step names the parts of the gear's own sketch. (Not for delete, move or turn: a body made from a gear's outline is a body to those, as before.)
 */
const onlyBody = (s: Scene): string | undefined => { const bs = Object.values(s.parts).filter((q) => q.kind === "body" && !!q.id); return bs.length === 1 ? (bs[0] as { id?: string }).id : undefined; }; // (with one body, its faces do not say which it is)
export function gearOfSelection(s: Scene, ref: Ref): GearRecord | undefined {
  const own = gearOfPart(s, ref);
  if (own) return own;
  const p = s.parts[ref];
  if (!p || p.origin === "drawn" || p.origin === "world" || !s.gears?.length) return undefined;
  const owner = p.kind === "body" ? p : p.of ? s.parts[p.of] : undefined; // (`of`: the body it is a face or an edge of, when there are several)
  const bodyId = owner ? (owner as { id?: string }).id : onlyBody(s);
  const made = bodyId?.startsWith("x_") ? s.steps.find((st) => st.id === bodyId.slice(2)) : undefined;
  const own2 = typeof made?.params.gear === "string" ? s.gears.find((g) => g.id === made.params.gear) : undefined; // (a face of a bevel gear's, a worm's or a wheel's body: the step that began the body is the gear's own, whatever its kind)
  if (own2) return own2;
  const step = made && (made.type === "extrude" || made.type === "chamferBody") && made.parts.length > 0 ? made : undefined;
  if (!step) return undefined;
  return s.gears.find((g) => step.parts.every((r) => isMade(g.id, r)));
}
