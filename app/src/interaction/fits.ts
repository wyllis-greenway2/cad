// The surface clearance tool (`dec_clearance_tool`): it is the "Clearances" list of the History panel. What the list says, what a press in it changes, the pull of its arrow and the ghosts that are drawn.
// Pure; the data is `operation/fits.ts`, the list is drawn by `ui/panel.ts`. The faces the tool has picked are its own, not the selection: no handle, offer or drag of the model is on while clearances are given out.
import { exprTyped } from "../shared/units.ts";
import type { Drag, Handle } from "./gizmo.ts";
import { t } from "../shared/i18n.ts";
import { exprShown, unitAfter, units } from "../shared/units.ts";
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "../operation/scene.ts";
import type { Plane } from "../operation/part.ts";
import type { Command } from "../operation/commands.ts";
import type { Vec3 } from "../math/vec.ts";
import { apply } from "../operation/commands.ts";
import { evaluate, evaluateAll } from "../operation/parameters.ts";
import { kindsOf } from "../operation/paramtypes.ts";
import { addClearance, addGroup, assign, freeName, groupOf, labelled, noFits, removeClearance, removeGroup, renameGroup, setClearanceOf, type Fits } from "../operation/fits.ts";
import { adjusted, ghostOf, surfaceOf, type Surface } from "./fitmesh.ts";
import { readout, shapeOf, type Line } from "./fitmeasure.ts";
import { inHiddenBody } from "./objects.ts";
import { initialClick, type ClickState } from "./selection.ts";
import { recordOfStep, faceOfRecord } from "./fastenercut.ts";
import type { FitGroup } from "../operation/fits.ts";

/** The arrow being pulled: the drag, as of any face's arrow, and the clearance it started at and has reached. */
export interface FitPull { drag: Drag; from: number; value: number }
/** The tool while it is open. `group`: the one the two drop downs are about. `ask`: a pull let go of on a group that has other faces too, waiting for its answer. */
export interface FitState { click: ClickState; group: string | null; pull: FitPull | null; ask: { value: number; group: string; count: number } | null; /** the clearance just made: its number's box takes the typing */ focus: string | null; /** what is typed in the arrow's number bubble, until Enter */ typed?: string; /** the group the next surface clicked is added to */ adding?: string }

const fitsOf = (scene: Scene): Fits => scene.fits ?? noFits();
const valuesOf = (scene: Scene): Record<string, number> => evaluateAll(scene.parameters ?? {}).values;

/** The clearance of a face in mm (0: none). */
export function clearanceOf(scene: Scene, face: Plane): number {
  return fitOfFace(scene, face, valuesOf(scene)).amount;
}
/** The group whose clearance moves a face, and how far: its own group; else, for the seat of a fastener hole, the group of the surface the hole was cut into. */
function fitOfFace(scene: Scene, face: Plane, values: Record<string, number>): { group: FitGroup | undefined; amount: number } {
  const fits = fitsOf(scene), own = groupOf(fits, ...namesOf(face));
  const amountOf = (g: FitGroup | undefined): number => (g?.clearance ? values[g.clearance] ?? 0 : 0);
  if (own) return { group: own, amount: amountOf(own) };
  const seat = seatOf(scene, face);
  if (!seat) return { group: undefined, amount: 0 };
  const group = groupOf(fits, ...namesOf(seat.host));
  return { group, amount: amountOf(group) * seat.factor };
}
const seats = new WeakMap<Plane, { scene: Scene; seat: { host: Plane; factor: number } | null }>();
/**
 * A counterbore's floor or a countersink's cone, with the surface its hole was cut into (`dec_fastener_holes_special`, `in_3613`): the seat goes where the surface goes, so a screw's head stays flush. `factor`: what of
 * the surface's clearance is put along the seat's own normal (a cone's normal leans: moved so far, it shifts along the hole by the whole of it). Null for any other face, and for a cut that kept no record.
 */
function seatOf(scene: Scene, face: Plane): { host: Plane; factor: number } | null {
  const kept = seats.get(face);
  if (kept?.scene === scene) return kept.seat;
  let seat: { host: Plane; factor: number } | null = null;
  for (const name of namesOf(face)) {
    const id = /^x_([^:]+):side:/.exec(name)?.[1], st = id ? scene.steps.find((s) => s.id === id) : undefined;
    const kind = st?.params.hole;
    if (!st || (kind !== "counterbore" && kind !== "countersunk") || name.replace(/#\d+$/, "") !== `x_${st.id}:side:${st.parts[2]}`) continue;
    const record = recordOfStep(st), ref = record ? faceOfRecord(scene, record) : null, host = ref ? scene.parts[ref] : undefined;
    if (!record || !isFace(host)) continue;
    seat = { host, factor: kind === "counterbore" ? 1 : Math.sin(((Number(record.v.sinkAngle) || 90) * Math.PI) / 360) };
    break;
  }
  seats.set(face, { scene, seat });
  return seat;
}
/** The name a group keeps a face by. */
const nameOf = (p: Plane): string | undefined => p.stable ?? p.fitNames?.[0];
/** The lasting names a face answers to. */
const namesOf = (p: Plane): string[] => [p.stable, ...(p.stableOthers ?? []), ...(p.stableAlso ?? []), ...(p.fitNames ?? [])].filter((n): n is string => !!n);
const isFace = (p: Scene["parts"][string] | undefined): p is Plane => !!p && p.kind === "plane" && p.origin === "body" && !p.cap && !!p.mesh?.length;
const bodyFaces = (scene: Scene, refs: readonly Ref[]): Plane[] => refs.flatMap((r) => { const p = scene.parts[r]; return isFace(p) ? [p] : []; });
/** the one group the faces are all in; "" when they are in none, null when they differ */
function commonGroup(fits: Fits, faces: readonly Plane[]): string | null {
  const of = faces.map((p) => groupOf(fits, ...namesOf(p))?.name ?? "");
  return of.every((g) => g === of[0]) ? of[0] ?? "" : null;
}

export function openFit(scene: Scene, selection: readonly Ref[]): FitState {
  const picked = bodyFaces(scene, selection);
  return { click: { ...initialClick(), selection: picked.map((f) => f.ref) }, group: commonGroup(fitsOf(scene), picked) || null, pull: null, ask: null, focus: null };
}
/** After a click in the view: the drop downs show the picked faces' group. */
export function picked(scene: Scene, state: FitState, click: ClickState): FitState {
  const faces = bodyFaces(scene, click.selection);
  return { ...state, click, ask: null, focus: null, typed: undefined, adding: undefined, group: faces.length ? commonGroup(fitsOf(scene), faces) || null : state.group };
}

/** The changes as one step of undo, applied to the scene (the pull's preview, and the check that each is allowed). */
function after(scene: Scene, commands: readonly Command[]): Scene {
  let s = scene;
  for (const c of commands) { const r = apply(s, c); if (r.ok) s = r.value; }
  return s;
}
const oneStep = (commands: Command[]): Command | null => (commands.length === 0 ? null : commands.length === 1 ? commands[0]! : { type: "batch", commands });

export interface FitChange { command: Command | null; state: FitState; note?: string }
const NAMELESS = "that face has no lasting name, so it cannot be kept in a group";
const newClearance = (scene: Scene): string => freeName("clearance", Object.keys(scene.parameters ?? {}));
function newGroup(fits: Fits): string {
  let n = 1;
  while (fits.groups.some((g) => g.name === t("Clearance group {0}", n))) n++;
  return t("Clearance group {0}", n);
}

/** A press in the list. */
export function fitAct(scene: Scene, state0: FitState, op: string, name = ""): FitChange {
  if (op === "askYes" || op === "askNew") return state0.ask ? pullCommand(scene, { ...state0, ask: null }, state0.ask.value, op === "askNew") : { command: null, state: state0 };
  const state: FitState = { ...state0, ask: null, focus: null }; // (anything else pressed lets the question go, unanswered: nothing changes)
  const fits = fitsOf(scene);
  const faces = bodyFaces(scene, state.click.selection);
  const names = faces.flatMap((p) => nameOf(p) ?? []);
  const every = faces.flatMap(namesOf);
  const set = (next: Fits, s: FitState = state, before: Command[] = []): FitChange => ({ command: oneStep([...before, ...(next === scene.fits ? [] : [{ type: "setFits", fits: next } as Command])]), state: s });
  /** the picked faces go into the group `group` of `next` */
  const into = (next: Fits, group: string): Fits => (names.length ? assign(assign(next, every, null), names, group) : next);

  if (op === "addMember") { const { adding, ...rest } = state; return { command: null, state: adding || !state.group ? rest : { ...rest, adding: state.group } }; }
  if (op === "addFace") { // the surface clicked goes into the group being added to (out of any other it was in)
    const face = scene.parts[name];
    const { adding, ...rest } = state;
    if (!isFace(face) || !adding || !fits.groups.some((g) => g.name === adding)) return { command: null, state: rest };
    const own = nameOf(face);
    if (!own) return { command: null, state, note: NAMELESS };
    return set(assign(assign(fits, namesOf(face), null), [own], adding), { ...rest, group: adding, click: { ...initialClick(), selection: [face.ref] } });
  }
  if (op === "member") return { command: null, state: { ...state, adding: undefined, click: { ...initialClick(), selection: isFace(scene.parts[name]) ? [name as Ref] : [] } } };
  if (op === "removeMember") { // the surface leaves the group, and with it its clearance; the group and its clearance stay
    const face = scene.parts[name], names = isFace(face) ? namesOf(face) : [name];
    return set(assign(fits, names, null), { ...state, click: { ...initialClick(), selection: state.click.selection.filter((r) => r !== name) } });
  }
  if (op === "group") { // a press on a group's row only looks at that group: its surfaces are the ones picked, and nothing moves in or out (membership changes by the list under it)
    const g = fits.groups.find((x) => x.name === name);
    if (!g) return { command: null, state };
    const { adding: _, ...rest } = state;
    const lit = Object.values(scene.parts).filter(isFace).filter((p) => groupOf(fits, ...namesOf(p))?.name === g.name).map((p) => p.ref);
    return { command: null, state: { ...rest, typed: undefined, group: name, click: { ...initialClick(), selection: lit } } };
  }
  if (op === "newGroup") { // the picked surfaces that are in no group begin it; those of another group stay there
    const g = newGroup(fits);
    const free = faces.filter((p) => !groupOf(fits, ...namesOf(p)));
    const added = free.filter((p) => !!nameOf(p));
    const next = added.length ? assign(addGroup(fits, g), added.map((p) => nameOf(p)!), g) : addGroup(fits, g);
    return { ...set(next, { ...state, group: g, click: { ...initialClick(), selection: added.map((p) => p.ref) } }), ...(free.length > added.length ? { note: NAMELESS } : {}) };
  }
  if (op === "clearance" || op === "noClearance" || op === "newClearance") { // it goes on the group at hand, or on a new one for the picked faces
    const c = op === "clearance" ? name : op === "newClearance" ? newClearance(scene) : "";
    const make: Command[] = op === "newClearance" ? [{ type: "setParameter", name: c, expr: "0" }] : [];
    let next = c ? addClearance(fits, c) : fits;
    let group = state.group && next.groups.some((g) => g.name === state.group) ? state.group : null;
    if (!group && names.length && c) { group = newGroup(next); next = into(addGroup(next, group), group); }
    if (!c && !group) return { command: null, state };
    if (group) next = setClearanceOf(next, group, c);
    return set(next, { ...state, group, focus: op === "newClearance" ? c : null }, make);
  }
  if (op === "removeGroup") return set(removeGroup(fits, name), { ...state, group: state.group === name ? null : state.group });
  if (op === "removeClearance") {
    const next = removeClearance(fits, name);
    // the parameter goes with it unless something else uses it
    const gone: Command = { type: "removeParameter", name };
    const free = apply(after(scene, [{ type: "setFits", fits: next }]), gone).ok;
    const change = set(next);
    return { ...change, command: oneStep([{ type: "setFits", fits: next }, ...(free ? [gone] : [])]), ...(free || !(name in (scene.parameters ?? {})) ? {} : { note: "it stays in Params: something else uses it" }) };
  }
  if (op === "renameGroup") {
    const [from, to] = [name.split("\n")[0]!, (name.split("\n")[1] ?? "").trim()];
    const next = renameGroup(fits, from, to);
    return next === fits ? { command: null, state } : set(next, { ...state, group: to });
  }
  if (op === "renameClearance") { // the words after its number; the parameter keeps its name
    const next = labelled(fits, name.split("\n")[0]!, name.split("\n")[1] ?? "");
    return next === fits ? { command: null, state } : set(next);
  }
  return { command: null, state };
}

/** The clearance of the picked faces' group now, in mm (what a pull starts from). */
export function pullFrom(scene: Scene, state: FitState): number {
  const fits = fitsOf(scene), g = commonGroup(fits, bodyFaces(scene, state.click.selection));
  const c = fits.groups.find((x) => x.name === g)?.clearance;
  return c ? valuesOf(scene)[c] ?? 0 : 0;
}
/**
 * The arrow was let go at `value`. A group that has faces beyond the picked ones is asked about first; anything else is done at once.
 */
export function pullDone(scene: Scene, state: FitState, value: number): FitChange {
  const fits = fitsOf(scene), faces = bodyFaces(scene, state.click.selection);
  if (value === pullFrom(scene, state)) return { command: null, state };
  const g = fits.groups.find((x) => x.name === commonGroup(fits, faces));
  const here = faces.flatMap(namesOf);
  if (g && g.faces.some((f) => !here.includes(f))) return { command: null, state: { ...state, group: g.name, ask: { value, group: g.name, count: g.faces.length } } };
  return pullCommand(scene, state, value);
}
/**
 * The arrow is pulled to `value`: the picked faces get that clearance. Faces that are all in one group change that group's clearance (every face of the group follows); else they get a group and a clearance of their own. `asNew`: they leave their group for a new one.
 */
export function pullCommand(scene: Scene, state: FitState, value: number, asNew = false): FitChange {
  const fits = fitsOf(scene);
  const faces = bodyFaces(scene, state.click.selection);
  const names = faces.flatMap((p) => nameOf(p) ?? []);
  if (!names.length) return { command: null, state, note: NAMELESS };
  const own = asNew ? null : commonGroup(fits, faces);
  const g = fits.groups.find((x) => x.name === own);
  const expr = String(value);
  if (g?.clearance) return { command: { type: "setParameter", name: g.clearance, expr }, state: { ...state, group: g.name } };
  if (!g && value === 0 && !asNew) return { command: null, state };
  const c = newClearance(scene);
  let next = addClearance(fits, c);
  let group = g?.name;
  if (!group) { group = newGroup(next); next = assign(assign(addGroup(next, group), faces.flatMap(namesOf), null), names, group); }
  next = setClearanceOf(next, group, c);
  return { command: oneStep([{ type: "setParameter", name: c, expr }, { type: "setFits", fits: next }]), state: { ...state, group } };
}
let previewKept: { scene: Scene; key: string; out: Scene } | null = null;
/** The model as it would be with the pull under way: its ghosts and numbers show before the arrow is let go. */
export function fitPreview(scene: Scene, state: FitState | null): Scene {
  const value = state?.pull?.value ?? state?.ask?.value;
  if (!state || value === undefined) return scene;
  const key = `${value}#${state.click.selection.join("|")}`;
  if (previewKept && previewKept.scene === scene && previewKept.key === key) return previewKept.out;
  const c = pullCommand(scene, state, value).command;
  const out = c ? after(scene, c.type === "batch" ? c.commands : [c]) : scene;
  previewKept = { scene, key, out };
  return out;
}

export interface Built { surface: Surface; faces: Plane[] }
const surfaces = new WeakMap<Scene["parts"], Built[]>();
/** The faces of each body as one surface (the points of the edges are shared within a body, never between two that touch). */
export function builtBodies(scene: Scene): Built[] {
  let out = surfaces.get(scene.parts);
  if (out) return out;
  const bodies = new Map<Ref | "", Plane[]>();
  for (const p of Object.values(scene.parts)) {
    if (!isFace(p) || inHiddenBody(scene, p)) continue;
    const of = p.of ?? "";
    const list = bodies.get(of);
    if (list) list.push(p); else bodies.set(of, [p]);
  }
  out = [...bodies.values()].map((faces) => ({ faces, surface: surfaceOf(faces.map((f) => f.mesh!)) }));
  surfaces.set(scene.parts, out);
  return out;
}

export interface FitGhost { ref: Ref; triangles: Float32Array; lines: Float32Array; strong: boolean }
let ghostsKept: { scene: Scene; key: string; ghosts: FitGhost[] | null } | null = null;
/** The ghosts to draw. Tool closed: the groups of the selected faces, whole. Open: all groups. Null when none. */
export function fitGhosts(scene: Scene, selection: readonly Ref[], state: FitState | null, /** the model as it is, where `scene` is the picture of an operation under way: what is selected is read in either */ from: Scene = scene): FitGhost[] | null {
  const fits = scene.fits;
  if (!fits) return null;
  const chosen = state ? state.click.selection : selection;
  const key = `${chosen.join("|")}#${state ? `open:${state.group}` : "closed"}`; // (the group too: an empty group has nothing picked, and showed what was kept for the one before)
  if (ghostsKept && ghostsKept.scene === scene && ghostsKept.key === key) return ghostsKept.ghosts;
  const shown = new Set(state ? (state.group ? [state.group] : fits.groups.map((g) => g.name)) /* (in the tool: the group at hand, or all of them with none chosen) */ : [...bodyFaces(scene, chosen), ...bodyFaces(from, chosen)].flatMap((f) => groupOf(fits, ...namesOf(f))?.name ?? []));
  const lit = new Set(chosen);
  const ghosts: FitGhost[] = [];
  if (shown.size) {
    const values = valuesOf(scene);
    for (const { surface, faces } of builtBodies(scene)) {
      const of = faces.map((f) => fitOfFace(scene, f, values));
      const groups = of.map((x) => x.group), amounts = of.map((x) => x.amount);
      if (!groups.some((g, i) => g && shown.has(g.name) && amounts[i] !== 0)) continue;
      const moved = adjusted(surface, amounts);
      faces.forEach((f, i) => {
        const g = groups[i];
        if (g && shown.has(g.name) && amounts[i] !== 0) ghosts.push({ ref: f.ref, ...ghostOf(surface, moved, surface.faces[i]!) /* (taken off, its moved skin is inside the body and hidden, but its ends lie on the faces beside it and are seen) */, strong: lit.has(f.ref) });
      });
    }
  }
  const out = ghosts.length ? ghosts : null;
  ghostsKept = { scene, key, ghosts: out };
  return out;
}

/** What the picked (or selected) faces measure, true and with their clearance. Empty when there is nothing to say. */
export function fitLines(scene: Scene, refs: readonly Ref[]): Line[] {
  const faces = bodyFaces(scene, refs);
  if (!faces.length) return [];
  const values = valuesOf(scene), all = builtBodies(scene);
  return readout(faces.flatMap((p) => {
    for (const { surface, faces: of } of all) {
      const i = of.indexOf(p);
      if (i >= 0) return [{ shape: shapeOf(surface, surface.faces[i]!), amount: fitOfFace(scene, p, values).amount }];
    }
    return [];
  }));
}

/** Where the pull arrow stands: the middle of the first picked face and the way out of the material there. */
function fitAnchor(scene: Scene, state: FitState): { at: Vec3; n: Vec3 } | null {
  const face = bodyFaces(scene, state.click.selection)[0];
  if (!face) return null;
  const m = face.mesh!;
  let best: { at: Vec3; n: Vec3; d: number } | null = null;
  const c = [0, 1, 2].map((j) => { let t = 0; for (let i = j; i < m.length; i += 3) t += m[i]!; return t / (m.length / 3); });
  // the triangle whose middle is nearest the face's: its middle is on the surface, which a hole's own middle is not
  for (let i = 0; i + 8 < m.length; i += 9) {
    const at = [0, 1, 2].map((j) => (m[i + j]! + m[i + 3 + j]! + m[i + 6 + j]!) / 3) as unknown as Vec3;
    const u = [0, 1, 2].map((j) => m[i + 3 + j]! - m[i + j]!), v = [0, 1, 2].map((j) => m[i + 6 + j]! - m[i + j]!);
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const len = Math.hypot(n[0]!, n[1]!, n[2]!);
    if (!(len > 0)) continue;
    const d = Math.hypot(at[0] - c[0]!, at[1] - c[1]!, at[2] - c[2]!);
    if (!best || d < best.d) best = { at, n: [n[0]! / len, n[1]! / len, n[2]! / len], d };
  }
  return best ? { at: best.at, n: best.n } : null;
}

/** The pull arrow: a face pull's, a head at each end, on the first picked face as it is pulled. `size`: the view's measure that every arrow is made by. */
export function fitArrow(scene: Scene, state: FitState, size: number): { centre: Vec3; handles: Handle[] } | null {
  const a = fitAnchor(scene, state);
  if (!a) return null;
  const out = state.pull?.value ?? state.ask?.value ?? pullFrom(scene, state);
  const at: Vec3 = [a.at[0] + a.n[0] * out, a.at[1] + a.n[1] * out, a.at[2] + a.n[2] * out];
  const len = 0.6 * size;
  return { centre: at, handles: [{ id: "pull", kind: "arrow", both: true, axis: null, points: [at, [at[0] + a.n[0] * len, at[1] + a.n[1] * len, at[2] + a.n[2] * len]] }] };
}

/** The first picked face is not flat (its arrow steps a fifth as far, as a round face's pull does). */
export function fitCurved(scene: Scene, state: FitState): boolean {
  const m = bodyFaces(scene, state.click.selection)[0]?.mesh;
  if (!m) return false;
  let first: number[] | null = null;
  for (let i = 0; i + 8 < m.length; i += 9) {
    const u = [0, 1, 2].map((j) => m[i + 3 + j]! - m[i + j]!), v = [0, 1, 2].map((j) => m[i + 6 + j]! - m[i + j]!);
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const len = Math.hypot(n[0]!, n[1]!, n[2]!);
    if (!(len > 0)) continue;
    if (!first) first = n.map((x) => x / len);
    else if ((first[0]! * n[0]! + first[1]! * n[1]! + first[2]! * n[2]!) / len < 0.999) return true;
  }
  return false;
}

/** What the list says: the two little lists (groups, clearances), the question of a pull and the numbers of the picked faces. */
export interface FitList {
  /** the surfaces of the group at hand: `key` is the surface in the model, or its recorded name when it is not there any more; null with no group */
  members: { key: string; label: string; active: boolean }[] | null;
  adding: boolean;
  lines: Line[];
  ask: FitState["ask"];
  focus: string | null;
  /** the group at hand has a clearance: the row that takes it away */
  cleared: boolean;
  groupRows: { name: string; faces: number; active: boolean }[];
  /** the clearances first, then the other parameters (`own` false: picking one makes it a clearance) */
  clearanceRows: { name: string; label: string; expr: string; /** the text of its box: in the units setting */ shown: string; /** said after the box while inches are in use */ unit: string; value: number | null; own: boolean; active: boolean }[];
}
function membersOf(scene: Scene, names: readonly string[], selection: readonly Ref[]): { key: string; label: string; active: boolean }[] {
  const faces = Object.values(scene.parts).filter(isFace);
  const out = new Map<string, { key: string; label: string; active: boolean }>(); // (a surface may answer to several of the names: one row)
  names.forEach((name) => {
    const f = faces.find((p) => namesOf(p).includes(name)), key = f?.ref ?? name, n = out.size + 1;
    if (out.has(key)) return;
    const label = !f ? t("Surface {0}, no longer there", n) : f.round ? t("Round surface {0}", n) : f.curved || f.rounded ? t("Curved surface {0}", n) : t("Flat surface {0}", n);
    out.set(key, { key, label, active: !!f && selection.includes(f.ref) });
  });
  return [...out.values()];
}
export function fitList(scene: Scene, state: FitState): FitList {
  const fits = fitsOf(scene), values = valuesOf(scene), params = scene.parameters ?? {};
  const group = fits.groups.find((g) => g.name === state.group);
  const own = fits.clearances.filter((c) => c in params);
  // (only what fits a clearance: not an angle, not a count or a factor, `in_3488` answer 22)
  const kinds = kindsOf(scene);
  const others = Object.keys(params).filter((c) => !own.includes(c) && kinds[c] !== "angle" && kinds[c] !== "number").sort();
  const asLength = (c: string): boolean => own.includes(c) || !scene.paramInches?.includes(c);
  return {
    members: group ? membersOf(scene, group.faces, state.click.selection) : null,
    adding: !!state.adding,
    lines: fitLines(scene, state.click.selection),
    ask: state.ask,
    focus: state.focus,
    cleared: !!group?.clearance && state.click.selection.length > 0,
    groupRows: fits.groups.map((g) => ({ name: g.name, faces: g.faces.length, active: g.name === group?.name })),
    clearanceRows: [...own, ...others].map((c) => ({ name: c, label: own.includes(c) ? fits.labels?.[c] ?? t("Clearance value") : c, expr: params[c]!, shown: asLength(c) ? exprShown(params[c]!) : params[c]!, unit: asLength(c) && units.system === "in" ? unitAfter("mm") : "", value: values[c] ?? null, own: own.includes(c), active: c === group?.clearance })),
  };
}

/** The arrow's number bubble: the clearance the picked faces have, or are being pulled to; null while the arrow is not up. In mm. */
export function fitNumber(scene: Scene, state: FitState): { value: number; typed?: string } | null {
  if (!bodyFaces(scene, state.click.selection).length) return null;
  return { value: state.pull?.value ?? state.ask?.value ?? pullFrom(scene, state), ...(state.typed !== undefined ? { typed: state.typed } : {}) };
}
/** Enter in the number bubble: as if the arrow were let go at what was typed (a number, a unit, or a formula of the parameters). */
export function typedDone(scene: Scene, state: FitState): FitChange {
  const value = evaluate(exprTyped(state.typed ?? ""), valuesOf(scene));
  const rest: FitState = { ...state, typed: undefined, ask: null };
  return typeof value === "number" && Number.isFinite(value) ? pullDone(scene, rest, value) : { command: null, state: rest };
}
