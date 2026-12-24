// The operations the screen knows (`in_1576`): each is a function from what was picked to an `Operation` description (`operation.ts`). The steps they make are `interaction/extrude.ts`'s; the numbers and kinds are the engine's (`pullModes`, E32).
import { TOL } from "../geometry/tolerance.ts";
import { idKey, type EdgeRef, type Id } from "../engine/kernel/id.ts";
import type { SketchParams } from "../engine/sketch/sketchstep.ts";
import type { Step } from "../engine/steps/steps.ts";
import { vOf, type Frame } from "../view/planes.ts";
import { to3 } from "../sketching/plane.ts";
import type { V3 } from "../geometry/vec.ts";
import { extrudeSteps, hollowSteps, loftSteps, mirrorSteps, sweepSteps, repeatSteps, revolveSteps, scaleSteps, pushSteps, roundSteps, splitSteps, type Region } from "./extrude.ts";
import { add as addPick, begin as beginPicks, say as sayPicks, type List as PickList } from "./picklist.ts";
import { stretchRecipe } from "./stretch.ts";
import { okNumber, type OpOption, type Operation } from "./operation.ts";

/** what a sketch that lies on a face of a body is made from: the face and the step that made the body */
export interface Source {
  face: Id;
  body: string;
}
/** the ways to pull a face (E32): `edit` the step that made it (Move), `push` a prism of its outline (Extrude), `move` it with its neighbours carried on (Extend), `offset` a round wall */
export type PullKind = "edit" | "push" | "move" | "offset";
export interface PullInfo {
  mode: PullKind;
  ok: boolean;
  why: string;
  suggested: boolean;
  cylinder?: { r: number; point: readonly number[]; dir: readonly number[] };
  /** a round or chamfer face moved by its own number: the size, which is then the number shown */ size?: number;
}
const KIND_LABEL: Record<PullKind, string> = { edit: "Move", push: "Extrude", move: "Extend", offset: "Offset" };

/** a closed part of a drawing, pulled along its plane's normal: out adds a body (or joins), in cuts */
export function extrudeOp(
  a: {
    key: string;
    frame: Frame;
    def: SketchParams;
    region: Region;
    source: Source | null;
    snap?: Operation["snap"];
    /** where the arrow stands (near where the figure was clicked); none: in its middle */ at?: V3;
    /** the step that made the model as it is now, when the extrude is made (the engine's `current`) */
    current(): string | null;
  },
  d = 0,
): Operation {
  const centre = to3(a.frame, a.region.centre),
    base = a.at ?? centre,
    pts = a.region.loops[0]!,
    xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]),
    f = a.frame;
  const op = (value: number): Operation => ({
    kind: "extrude",
    title: "Extrude",
    options: [],
    numbers: [{ id: "d", title: "Distance (type a number)", value }],
    active: "d",
    at: base,
    handle: { kind: "pull", base, normal: f.normal },
    ...(a.snap ? { snap: a.snap } : {}),
    ghost: {
      frame: { origin: f.origin, u: f.u, v: vOf(f), n: f.normal },
      loops: a.region.loops as [number, number][][],
      d: value,
      adds: value > 0 || !a.source, // (pulled out, or from a drawing with no body: a body is made; pushed into a body: a cut)
    },
    tilt: {
      frame: f,
      centre,
      size: Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)),
    },
    pulled: value,
    withPull: (d) => op(d),
    withNumber: (_id, v) => op(v),
    withActive: () => op(value),
    withOption: () => op(value),
    plan: (recipe) =>
      Math.abs(value) < TOL.normal
        ? { kind: "nothing" }
        : {
            kind: "steps",
            steps: [
              ...recipe,
              ...extrudeSteps(recipe, a.current(), a.def, a.frame, a.region.pick, value, a.source ?? undefined),
            ],
          },
    debug: { key: a.key, pick: a.region.pick, loops: a.region.loops.length },
  });
  return op(d);
}

/** the triangles of faces, each moved `d` along its own normal */
function movedFaces(faces: { normal: V3; positions: Float32Array }[], d: number): Float32Array {
  const out = new Float32Array(faces.reduce((n, f) => n + f.positions.length, 0));
  let o = 0;
  for (const f of faces) for (let i = 0; i < f.positions.length; i++) out[o++] = f.positions[i]! + f.normal[i % 3]! * d;
  return out;
}
/** a face of a body, pulled: the kinds the engine says it has, as chips; the first that applies is chosen (Move when a step made the face) */
export function pushOp(
  a: {
    ref: Id;
    body: string;
    at: V3;
    normal: V3;
    /** the face's triangles (x y z each), to show it moved */ positions: Float32Array;
    kinds: readonly PullInfo[];
    snap?: Operation["snap"];
    /** more faces picked with it: all are pushed or pulled by the same distance, each along its own normal (only the plain push) */
    more?: { ref: Id; normal: V3; positions: Float32Array }[];
    /** a round wall: its radius, and whether a pull out makes the hole wider (a boss's wall) or narrower (a hole's): the number is then its diameter, as the old app showed it */
    wall?: { r: number; grows: boolean };
  },
  kind?: PullKind,
  d = 0,
): Operation {
  const several = !!a.more?.length;
  const chosen: PullKind = several
    ? "push"
    : (kind ?? (a.kinds.find((k) => k.suggested) ?? { mode: "push" as PullKind }).mode);
  const options: OpOption[] = (several ? [] : a.kinds)
    .filter((k) => k.mode !== "offset" || k.ok)
    .map((k) => ({
      id: k.mode,
      label: KIND_LABEL[k.mode],
      on: k.mode === chosen,
      enabled: k.ok,
      ...(k.ok ? {} : { why: k.why }),
    }));
  // the offset of a round wall is shown as the diameter it makes (the old app's); the pull is the distance the wall moves, which is what the engine takes
  // (a round wall is moved by offset, or by the circle's own radius when a circle made it: either way the number is the diameter it makes)
  const wall = chosen === "offset" || chosen === "edit" ? a.wall : undefined,
    rounding = chosen === "edit" ? a.kinds.find((k) => k.mode === "edit")?.size : undefined, // (a chamfer or round face: its step's size, the number the old app showed)
    sign = wall?.grows === false ? -1 : 1,
    diameter = (dist: number) => 2 * (wall!.r + sign * dist),
    distance = (dia: number) => sign * (dia / 2 - wall!.r);
  const op = (value: number): Operation => ({
    kind: "push",
    title: "Push / pull",
    options,
    numbers: [
      {
        id: "d",
        title: wall ? "Diameter (type a number)" : rounding !== undefined ? "Size (type a number)" : "Distance (type a number)",
        value: wall ? diameter(value) : rounding !== undefined ? rounding - value : value,
      },
    ],
    active: "d",
    at: a.at,
    handle: { kind: "pull", base: a.at, normal: a.normal },
    ...(a.snap ? { snap: a.snap } : {}),
    // (several faces: each moved by its own normal, so the positions are moved here and the ghost itself stays put)
    // (a round wall or a rounding changes shape, it does not slide: the preview of the steps shows it, so no ghost)
    ghost: wall || rounding !== undefined
      ? null
      : several
      ? { faceMove: { positions: movedFaces([a, ...a.more!], value), n: [0, 0, 0], d: value } }
      : { faceMove: { positions: a.positions, n: a.normal, d: value } },
    tilt: null,
    pulled: value,
    withPull: (d) => op(d),
    withNumber: (_id, v) => op(wall ? distance(v) : rounding !== undefined ? rounding - v : v),
    withActive: () => op(value),
    withOption: (id) => pushOp(a, id as PullKind, value),
    plan: (recipe) => {
      if (Math.abs(value) < TOL.normal) return { kind: "nothing" };
      if (chosen === "edit") {
        // Move: the step that made the face takes the new number: the worker says which and what
        return {
          kind: "ask",
          ask: { what: "originalEdit", step: a.body, face: a.ref, dist: value, ...(wall ? { grows: wall.grows } : {}) },
          then: (data) => {
            const r = data as { step?: string; params?: Record<string, unknown>; why?: string };
            return r.step && r.params
              ? { steps: recipe.map((s) => (s.id === r.step ? ({ ...s, params: r.params } as Step) : s)) }
              : { why: r.why ?? "that cannot be moved" };
          },
        };
      }
      return {
        kind: "steps",
        steps: [
          ...recipe,
          ...(several ? [{ ref: a.ref }, ...a.more!] : [{ ref: a.ref }]).reduce<Step[]>(
            (made, f) => [
              ...made,
              ...pushSteps(
                [...recipe, ...made],
                f.ref,
                made.length ? made[made.length - 1]!.id : a.body, // (each pushes the body the one before made)
                value,
                chosen === "push" ? "push" : chosen === "move" ? "moveFace" : "offsetFace",
              ),
            ],
            [],
          ),
        ],
      };
    },
    debug: { face: a.ref.role, kind: chosen },
  });
  return op(d);
}

/** edges of a body rounded or chamfered: the size and the arrow out of the edge (`dec_task_handles`): pulled out the edge is rounded, pushed in it is chamfered; the kinds are also chips. A chamfer may have two distances (the second one more number: Tab goes to it); `swap` takes the first distance on the edge's other face. `normal`: out of the body between the two faces (null: no arrow, the size is typed). */
export function roundOp(
  a: {
    body: string;
    edges: EdgeRef[];
    kind: "fillet" | "chamfer";
    at: V3;
    normal: V3 | null;
    /** the second distance of a chamfer (absent: one distance) */ second?: number;
    swap?: boolean;
    active?: string;
  },
  size: number,
): Operation {
  const label = (k: "fillet" | "chamfer") => (k === "chamfer" ? "Chamfer" : "Round"),
    two = a.kind === "chamfer" && a.second !== undefined;
  const options: OpOption[] = [
    { id: "fillet", label: "Round", on: a.kind === "fillet", enabled: true },
    { id: "chamfer", label: "Chamfer", on: a.kind === "chamfer" && !two, enabled: true },
    { id: "two", label: "Two distances", on: two, enabled: true },
    ...(two ? [{ id: "swap", label: "Swap faces", on: !!a.swap, enabled: true }] : []),
  ];
  const op = (value: number): Operation => ({
    kind: "round",
    title: label(a.kind),
    options,
    numbers: two
      ? [
          { id: "size", title: "First distance (type a number)", value },
          { id: "size2", title: "Second distance (type a number)", value: a.second! },
        ]
      : [{ id: "size", title: "Size (type a number)", value }],
    active: two && a.active === "size2" ? "size2" : "size",
    at: a.at,
    handle: a.normal ? { kind: "pull", base: a.at, normal: a.normal } : null,
    ghost: null,
    tilt: null,
    pulled: a.kind === "chamfer" ? -value : value,
    withPull: (d) => {
      const v = Math.round(Math.abs(d) * 100) / 100;
      return v > 0 ? roundOp({ ...a, kind: d < 0 ? "chamfer" : "fillet", ...(d < 0 ? {} : { second: undefined }) }, v) : null;
    },
    withNumber: (id, v) => (v > 0 ? (id === "size2" ? roundOp({ ...a, second: v }, value) : roundOp(a, v)) : null),
    withActive: (id) => roundOp({ ...a, active: id }, value),
    withOption: (id) =>
      id === "swap"
        ? roundOp({ ...a, swap: !a.swap }, value)
        : id === "two"
          ? roundOp({ ...a, kind: "chamfer", second: a.second ?? value }, value)
          : roundOp({ ...a, kind: id as "fillet" | "chamfer", second: undefined, swap: false, active: "size" }, value),
    plan: (recipe) =>
      value > 0
        ? {
            kind: "steps",
            steps: [
              ...recipe,
              ...roundSteps(recipe, a.edges, a.body, value, a.kind, two ? { d2: a.second!, swap: !!a.swap } : undefined),
            ],
          }
        : { kind: "nothing" },
    debug: { edges: a.edges.length, kind: a.kind, ...(two ? { second: a.second, swap: !!a.swap } : {}) },
  });
  return op(size);
}

/** a body hollowed, as the old app did it: the faces picked are left open (or, when `keep`, they are the ones kept and every other face is open; or, `closed`, none is open and the wall is all round a cavity) and the wall is the number; the arrow points out of the body and is pulled in. With no face picked (a whole body) it begins closed. */
export function hollowOp(
  a: {
    body: string;
    /** the faces picked (none: the whole body was) */ faces: readonly Id[];
    /** every face of the body */ all: readonly Id[];
    at: V3;
    /** out of the body at the arrow */ normal: V3;
    keep?: boolean;
    closed?: boolean;
  },
  t: number,
): Operation {
  const closed = a.closed || !a.faces.length,
    left = closed ? [] : a.keep ? a.all.filter((f) => !a.faces.some((g) => idKey(g) === idKey(f))) : a.faces,
    canKeep = a.all.length > a.faces.length && a.faces.length > 0;
  const options: OpOption[] = [
    { id: "open", label: "Open the faces picked", on: !closed && !a.keep, enabled: a.faces.length > 0, ...(a.faces.length ? {} : { why: "no face is picked" }) },
    {
      id: "keep",
      label: "Keep the faces picked",
      on: !closed && !!a.keep,
      enabled: canKeep,
      ...(canKeep ? {} : { why: a.faces.length ? "those are all the faces: nothing would be open" : "no face is picked" }),
    },
    { id: "closed", label: "Closed: no face open", on: closed, enabled: a.all.length > 0 },
  ];
  const op = (value: number): Operation => ({
    kind: "hollow",
    title: "Hollow",
    options,
    numbers: [{ id: "t", title: "Wall thickness (type a number)", value }],
    active: "t",
    at: a.at,
    handle: { kind: "pull", base: a.at, normal: a.normal },
    ghost: null,
    tilt: null,
    pulled: -value,
    withPull: (d) => {
      const v = Math.round(-d * 100) / 100;
      return v > 0 ? hollowOp(a, v) : null;
    },
    withNumber: (_id, v) => (v > 0 ? op(v) : null),
    withActive: () => op(value),
    withOption: (id) => hollowOp({ ...a, keep: id === "keep", closed: id === "closed" }, value),
    plan: (recipe) => {
      if (!(value > 0)) return { kind: "nothing" };
      if (closed) return a.all.length ? { kind: "steps", steps: [...recipe, ...hollowSteps(recipe, [], a.body, value, { in: a.all[0]! })] } : { kind: "nothing" };
      return left.length ? { kind: "steps", steps: [...recipe, ...hollowSteps(recipe, left, a.body, value)] } : { kind: "nothing" };
    },
    debug: { open: left.length, keep: !!a.keep, closed },
  });
  return op(t);
}

/** a body mirrored: the plane is where the orb stands (through its middle, the orb's own axis its normal), taken by the orb to where the copy is wanted; the result is a copy as a body of its own (`dec_operation_drivers`). `id` names the orb's pose; `of`: which body, when the answer has several. */
export function mirrorOp(a: { body: string; of?: Id; id: string; frame: Frame }): Operation {
  const op = (frame: Frame): Operation => ({
    kind: "mirror",
    title: "Mirror",
    options: [],
    numbers: [],
    active: "",
    at: frame.origin,
    handle: { kind: "orb", id: a.id, frame },
    ghost: null,
    tilt: null,
    pulled: 0,
    withPull: () => null,
    withNumber: () => null,
    withActive: () => op(frame),
    withOption: () => op(frame),
    withFrame: (f) => op(f),
    plan: (recipe) => ({
      kind: "steps",
      steps: [...recipe, ...mirrorSteps(recipe, a.body, frame.origin, frame.normal, a.of)],
    }),
    debug: { plane: { point: frame.origin, normal: frame.normal } },
  });
  return op(a.frame);
}

/** a body repeated: the orb is the step from one copy to the next (linear: where it stands, less where `start` is), or the axis (circular: through it, along its own axis); the number is how many bodies in all, and for a circular one the whole turn. `id` names the orb's pose; `of`: which body, when the answer has several. */
export function repeatOp(a: { body: string; of?: Id; id: string; start: V3; circular?: boolean }, frame: Frame, count = 3, deg = 360): Operation {
  const circ = !!a.circular,
    numbers = [
      { id: "n", title: "Number of bodies (type a number)", value: count, step: 1, min: 2, integer: true, unit: "" as const },
      ...(circ ? [{ id: "deg", title: "The whole turn", value: deg, step: 1, min: 1, unit: "deg" as const }] : []),
    ];
  const op = (frame: Frame, count: number, deg: number, active = "n"): Operation => ({
    kind: "repeat",
    title: "Repeat",
    options: [
      { id: "linear", label: "In a line", on: !circ, enabled: true },
      { id: "circular", label: "Round an axis", on: circ, enabled: true },
    ],
    numbers: numbers.map((x) => ({ ...x, value: x.id === "n" ? count : deg })),
    active,
    at: frame.origin,
    handle: { kind: "orb", id: a.id, frame },
    ghost: null,
    tilt: null,
    pulled: 0,
    withPull: () => null,
    withNumber: (id, v) => (id === "deg" && circ ? op(frame, count, Math.min(360, v), id) : id === "n" ? op(frame, v, deg, id) : null),
    withActive: (id) => op(frame, count, deg, id),
    withOption: (id) => repeatOp({ ...a, circular: id === "circular" }, frame, count, deg),
    withFrame: (f) => op(f, count, deg, active),
    plan: (recipe) => {
      const by: V3 = [frame.origin[0] - a.start[0], frame.origin[1] - a.start[1], frame.origin[2] - a.start[2]];
      if (!circ && !by.some((c) => Math.abs(c) > 1e-9)) return { kind: "nothing" }; // (the orb still on the body: every copy would lie on it)
      return {
        kind: "steps",
        steps: [...recipe, ...repeatSteps(recipe, a.body, circ ? { point: frame.origin, dir: frame.normal, deg } : { by }, count, a.of)],
      };
    },
    debug: { count, circular: circ, ...(circ ? { axis: { point: frame.origin, normal: frame.normal } } : { by: frame.origin }) },
  });
  return op(frame, count, deg);
}

/** a body copied: the orb is where the copy goes (the step from the body to it); no number (a repeat of 2). `id` names the orb's pose; `of`: which body, when the answer has several. */
export function copyOp(a: { body: string; of?: Id; id: string; start: V3 }, frame: Frame): Operation {
  const op = (frame: Frame): Operation => ({
    kind: "copy",
    title: "Copy",
    options: [],
    numbers: [],
    active: "",
    at: frame.origin,
    handle: { kind: "orb", id: a.id, frame },
    ghost: null,
    tilt: null,
    pulled: 0,
    withPull: () => null,
    withNumber: () => null,
    withActive: () => op(frame),
    withOption: () => op(frame),
    withFrame: (f) => op(f),
    plan: (recipe) => {
      const by: V3 = [frame.origin[0] - a.start[0], frame.origin[1] - a.start[1], frame.origin[2] - a.start[2]];
      if (!by.some((c) => Math.abs(c) > 1e-9)) return { kind: "nothing" }; // (the orb still on the body: the copy would lie on it)
      return { kind: "steps", steps: [...recipe, ...repeatSteps(recipe, a.body, { by }, 2, a.of)] };
    },
    debug: { by: frame.origin },
  });
  return op(frame);
}

/**
 * a body made larger or smaller about the orb (`dec_operation_drivers`): one factor for all three ways, or with the chip "Each way alone" one factor for each of X, Y and Z, which stretches the recipe (`interaction/stretch.ts`,
 * `dec_scale_axes`) and is refused in words where that cannot be exact. The factors are 1 at first. `id` names the orb's pose; `of`: which body, when the answer has several (a stretch is of the whole model: not offered then).
 */
export function scaleOp(a: { body: string; of?: Id; id: string; several?: boolean }, frame: Frame, k = 1, st: { f?: V3; per?: boolean; active?: string } = {}): Operation {
  const per = !!st.per,
    f: V3 = st.f ?? [k, k, k],
    active = st.active ?? (per ? "kx" : "k");
  const num = (id: string, title: string, value: number) => ({ id, title, value, step: 0.1, min: 0.01, unit: "" as const });
  const numbers = per ? [num("kx", "Scale along X (type a number)", f[0]), num("ky", "Scale along Y (type a number)", f[1]), num("kz", "Scale along Z (type a number)", f[2])] : [num("k", "Scale (type a number)", k)];
  const op = (frame: Frame, k: number, st: { f?: V3; per?: boolean; active?: string }): Operation => scaleOp(a, frame, k, st);
  return {
    kind: "scale",
    title: "Scale",
    options: [
      {
        id: "axes",
        label: "Each way alone",
        on: per,
        enabled: !a.several,
        ...(a.several ? { why: "a stretch is of the whole model: this one has several bodies" } : {}),
      },
    ],
    numbers,
    active,
    at: frame.origin,
    handle: { kind: "orb", id: a.id, frame },
    ghost: null,
    tilt: null,
    pulled: 0,
    withPull: () => null,
    withNumber: (id, v) => {
      const n = numbers.find((x) => x.id === id);
      if (!n || !okNumber(n, v)) return null;
      if (id === "k") return op(frame, v, { active });
      const g: V3 = [...f];
      g[id === "kx" ? 0 : id === "ky" ? 1 : 2] = v;
      return op(frame, k, { f: g, per: true, active });
    },
    withActive: (id) => op(frame, k, { f, per, active: id }),
    withOption: (id) => (id === "axes" && !a.several ? (per ? op(frame, f[0], { active: "k" }) : op(frame, k, { f: [k, k, k], per: true, active: "kx" })) : op(frame, k, { f, per, active })),
    withFrame: (fr) => op(fr, k, { f, per, active }),
    plan: (recipe) => {
      if (!per) return k === 1 ? { kind: "nothing" } : { kind: "steps", steps: [...recipe, ...scaleSteps(recipe, a.body, k, frame.origin, a.of)] };
      if (f.every((x) => x === 1)) return { kind: "nothing" };
      if (f.every((x) => x === f[0])) return { kind: "steps", steps: [...recipe, ...scaleSteps(recipe, a.body, f[0], frame.origin, a.of)] };
      const r = stretchRecipe(recipe, f, frame.origin);
      return "why" in r ? { kind: "refuse", why: r.why } : { kind: "steps", steps: r.steps };
    },
    debug: { k, f, per, pivot: frame.origin },
  };
}

/**
 * a closed figure turned about an axis (`dec_operation_drivers`): the orb is the axis (through where it stands, along its `u`), begun on the left side of the figure along its plane's own v axis, so the figure lies to one side
 * of it; the number is the angle (360 at first). `id` names the orb's pose. A click on a sketch line or an edge as the axis waits for the pick list in the page.
 */
export function revolveOp(
  a: { key: string; frame: Frame; def: SketchParams; region: Region; current(): string | null; id: string },
  deg = 360,
  axis?: Frame,
): Operation {
  const f = a.frame,
    left = Math.min(...a.region.loops[0]!.map((p) => p[0])),
    start: Frame = axis ?? { origin: to3(f, [left, a.region.centre[1]]), u: vOf(f), normal: f.normal },
    spec = { id: "deg", title: "Angle (type a number)", value: deg, step: 1, min: 1, unit: "deg" as const };
  const op = (deg: number, fr: Frame): Operation => ({
    kind: "revolve",
    title: "Revolve",
    label: "Revolve",
    options: [],
    numbers: [{ ...spec, value: deg }],
    active: "deg",
    at: fr.origin,
    handle: { kind: "orb", id: a.id, frame: fr },
    ghost: null,
    tilt: null,
    pulled: 0,
    withPull: () => null,
    withNumber: (_id, v) => (okNumber({ ...spec, value: deg }, v) && v <= 360 ? op(v, fr) : null),
    withActive: () => op(deg, fr),
    withOption: () => op(deg, fr),
    withFrame: (g) => op(deg, g),
    plan: (recipe) => ({
      kind: "steps",
      steps: [...recipe, ...revolveSteps(recipe, a.current(), a.def, a.frame, a.region.pick, { point: fr.origin, dir: fr.u }, deg)],
    }),
    debug: { key: a.key, deg, axis: { point: fr.origin, dir: fr.u } },
  });
  return op(deg, start);
}

/** a figure that is a shape of a loft: its drawing, its plane and a place inside it */
export interface LoftSection {
  key: string;
  frame: Frame;
  def: SketchParams;
  region: Region;
}
export interface LoftOperation extends Operation {
  sections: readonly LoftSection[];
}
const LOFT_NEEDS = [{ pick: "region" as const, ask: "pick the shapes, in order", many: true, min: 2 }];
const sectionName = (s: LoftSection) => `${s.key}@${s.region.pick[0]},${s.region.pick[1]}`;

/**
 * a loft through closed figures, joined side to side in the order they were picked (`dec_loft_sketches`, `dec_operation_drivers`): the Loft tool's click in a figure opens it, a click in another figure adds that one (the pick
 * list says which come and when it may be made); chips: smooth or ruled, split to match (sections of different numbers of sides), and for each shape Start (the corner it starts at, on to the next) and Reverse. No number and
 * no handle: the shapes stand where they were drawn. It adds to the model as it is now.
 */
export function loftOp(
  sections: readonly LoftSection[],
  st: { ruled?: boolean; split?: boolean; shift?: readonly number[]; rev?: readonly boolean[]; picks?: PickList; current?: () => string | null } = {},
): LoftOperation {
  const picks =
      st.picks ??
      sections.reduce((l, x) => {
        const r = addPick(l, { kind: "region", ref: sectionName(x) });
        return "list" in r ? r.list : l;
      }, beginPicks(LOFT_NEEDS)),
    shift = sections.map((_, i) => st.shift?.[i] ?? 0),
    rev = sections.map((_, i) => st.rev?.[i] ?? false);
  const again = (more: Partial<typeof st>, secs = sections): LoftOperation => loftOp(secs, { ruled: st.ruled, split: st.split, shift, rev, picks, ...(st.current ? { current: st.current } : {}), ...more });
  const first = sections[0]!;
  const options: OpOption[] = [
    { id: "smooth", label: "Smooth", on: !st.ruled, enabled: true },
    { id: "ruled", label: "Ruled", on: !!st.ruled, enabled: true },
    { id: "split", label: "Split to match", on: !!st.split, enabled: true },
    { id: "nosplit", label: "Do not split", on: !st.split, enabled: true },
    ...sections.flatMap((_, i): OpOption[] => [
      { id: `start:${i}`, label: `Start ${i + 1}`, on: false, enabled: true },
      { id: `rev:${i}`, label: rev[i] ? `Forward ${i + 1}` : `Reverse ${i + 1}`, on: false, enabled: true },
    ]),
  ];
  return {
    kind: "loft",
    title: "Loft",
    label: "Loft",
    sections,
    options,
    numbers: [],
    active: "",
    at: to3(first.frame, first.region.centre),
    handle: null,
    ghost: null,
    tilt: null,
    pulled: 0,
    say: `${sayPicks(picks, "Loft")}. Right click finishes, Esc cancels.`,
    withPull: () => null,
    withNumber: () => null,
    withActive: () => again({}),
    withOption: (id) => {
      if (id === "smooth" || id === "ruled") return again({ ruled: id === "ruled" });
      if (id === "split" || id === "nosplit") return again({ split: id === "split" });
      const [what, k] = id.split(":"),
        i = Number(k);
      if (!(i >= 0 && i < sections.length)) return again({});
      if (what === "start") return again({ shift: shift.map((s, j) => (j === i ? s + 1 : s)) });
      if (what === "rev") return again({ rev: rev.map((r, j) => (j === i ? !r : r)) });
      return again({});
    },
    withPick: (other) => {
      const o = other as LoftOperation;
      const s = o.kind === "loft" ? o.sections[0] : undefined;
      if (!s) return null;
      const r = addPick(picks, { kind: "region", ref: sectionName(s) });
      return "list" in r ? again({ picks: r.list }, [...sections, s]) : null;
    },
    plan: (recipe) =>
      sections.length < 2
        ? { kind: "refuse", why: "Loft: pick a second shape (a loft joins two or more)" }
        : { kind: "steps", steps: [...recipe, ...loftSteps(recipe, st.current?.() ?? null, sections.map((x) => ({ def: x.def, f: x.frame, pick: x.region.pick })), { ruled: st.ruled, split: st.split, shift, rev })] },
    debug: { sections: sections.length, ruled: !!st.ruled, split: !!st.split, shift, rev },
  };
}

/** a path of a sweep: the drawing whose lines and arcs it is, and its plane */
export interface SweepPath {
  key: string;
  frame: Frame;
  def: SketchParams;
}
export interface SweepOperation extends Operation {
  shape: LoftSection | null;
  path: SweepPath | null;
}
/**
 * a closed figure carried along a path of lines and arcs drawn in another sketch (`dec_sweep`, `dec_sweep_modes`, `dec_operation_drivers`): the Sweep tool's clicks take the shape (a click inside a closed figure) and the path (a click on a line
 * or an arc of a drawing that makes no closed figure), in either order; two chips say where the shape stands (along the line, square on the start of the path, or from the sketch, where it was drawn). No number and no handle. It adds
 * to the model as it is now.
 */
export function sweepOp(
  shape: LoftSection | null,
  path: SweepPath | null,
  st: { place?: "path" | "sketch"; current?: () => string | null } = {},
): SweepOperation {
  const place = st.place ?? "path",
    again = (more: { shape?: LoftSection | null; path?: SweepPath | null; place?: "path" | "sketch" }): SweepOperation =>
      sweepOp(more.shape === undefined ? shape : more.shape, more.path === undefined ? path : more.path, { place: more.place ?? place, ...(st.current ? { current: st.current } : {}) });
  const first = shape ? to3(shape.frame, shape.region.centre) : path ? path.frame.origin : ([0, 0, 0] as V3);
  const next = !shape ? "pick the shape to carry (a click inside a closed figure)" : !path ? "pick the path (a click on a line or an arc of another drawing)" : "ready";
  return {
    kind: "sweep",
    title: "Sweep",
    label: "Sweep",
    shape,
    path,
    options: [
      { id: "path", label: "Along the line", on: place === "path", enabled: true },
      { id: "sketch", label: "From the sketch", on: place === "sketch", enabled: true },
    ],
    numbers: [],
    active: "",
    at: first,
    handle: null,
    ghost: null,
    tilt: null,
    pulled: 0,
    say: `Sweep: ${next}. Right click finishes, Esc cancels.`,
    withPull: () => null,
    withNumber: () => null,
    withActive: () => again({}),
    withOption: (id) => again({ place: id === "sketch" ? "sketch" : "path" }),
    withPick: (other) => {
      const o = other as SweepOperation;
      if (o.kind !== "sweep") return null;
      if (!shape && o.shape) return again({ shape: o.shape });
      if (!path && o.path) return again({ path: o.path });
      return null;
    },
    plan: (recipe) =>
      !shape || !path
        ? { kind: "refuse", why: `Sweep: ${next}` }
        : {
            kind: "steps",
            steps: [
              ...recipe,
              ...sweepSteps(recipe, st.current?.() ?? null, { def: shape.def, f: shape.frame, pick: shape.region.pick }, { def: path.def, f: path.frame }, place),
            ],
          },
    debug: { shape: !!shape, path: !!path, place },
  };
}

/** a body cut in two by a plane parallel to one of its flat faces (`dec_split_step`): the number is how far in from that face the cut is, and the arrow points into the body. `extent`: how far the body reaches that way */
export function splitOp(
  a: {
    step: string;
    /** the body's name, when the step must say which of several it cuts */ body?: Id;
    at: V3;
    /** out of the face */ normal: V3;
    /** the face's triangles (x y z each), to show where the cut is */ positions: Float32Array;
    extent: number;
    gap: number;
  },
  depth: number,
): Operation {
  const inward: V3 = [-a.normal[0], -a.normal[1], -a.normal[2]];
  const allowed = (d: number) => d > TOL.normal && d < a.extent - TOL.normal;
  const op = (value: number): Operation => ({
    kind: "split",
    title: "Split",
    options: [],
    numbers: [{ id: "depth", title: "Distance from the face to the cut (type a number)", value }],
    active: "depth",
    at: a.at,
    handle: { kind: "pull", base: a.at, normal: inward },
    ghost: { faceMove: { positions: a.positions, n: inward, d: value } },
    tilt: null,
    pulled: value,
    withPull: (d) => (allowed(d) ? op(d) : null),
    withNumber: (_id, v) => (allowed(v) ? op(v) : null),
    withActive: () => op(value),
    withOption: () => op(value),
    plan: (recipe) => ({
      kind: "steps",
      steps: [
        ...recipe,
        ...splitSteps(recipe, a.step, {
          ...(a.body ? { body: a.body } : {}),
          point: [a.at[0] + inward[0] * value, a.at[1] + inward[1] * value, a.at[2] + inward[2] * value],
          normal: a.normal,
          gap: a.gap,
        }),
      ],
    }),
    debug: { depth: value, extent: a.extent },
  });
  return op(depth);
}
