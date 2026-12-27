// Pick again: the edges of a round or chamfer, the face of a push / pull, the open faces of a hollow, or the face a sketch or gear is on (`repickplace.ts`), chosen anew. The model is shown as the step finds it, from a session of its own that nothing saves or
// autosaves: the real one is not touched until Apply, which is one command (`setStepParams`) that replaces what the step works on and keeps its size and its place.
import type { Ref } from "../shared/ref.ts";
import type { Intent } from "../shared/input.ts";
import { dot, sub, type Vec3 } from "../math/vec.ts";
import { decodeEdge } from "../operation/edgeref.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { hollowGoesFirst } from "../operation/scene.ts";
import { normalOfPlane } from "../operation/part.ts";
import { newHistory } from "../operation/history.ts";
import { canStayThrough, askAll } from "../operation/throughcut.ts";
import type { Command } from "../operation/commands.ts";
import { run, type Session } from "./session.ts";
import { graphOf, GEAR_ADRIFT, sameSide } from "./engine.ts";
import { edgeFits, unpackSides } from "../shared/pieceside.mjs";
import { initialClick } from "./selection.ts";
import { startOp, opCommand, wallSaid, type Op } from "./operations.ts";
import { markPulls } from "./holecarry.ts";
import { adoptHoles } from "./holeadopt.ts";
import { candidatesAt } from "./picking.ts";
import { projector } from "./camera.ts";
import { objectOf } from "./objects.ts";
import { bodyIdOf } from "./reshape.ts";
import { canRepick, brokenError } from "./stepwords.ts";
import { applyPoint, applyDir, inverse, laterMotion, type Rigid } from "../operation/frames.ts";
import { placeTarget, stepsBeforePlace, faceUnder, placeCommand, placeRefused, lostGears, GEAR_ROW } from "./repickplace.ts";
import { pickOpts, type AppState, type Env } from "./control/state.ts";
import type { Panel, PanelRow } from "./panels.ts";

export interface Repick {
  /** a step; `sk:` and a sketch for the face a sketch is on */
  step: string;
  kind: "edges" | "face" | "faces" | "place";
  /** the model without the step and what comes after it; its selection is what is picked */
  view: Session;
  /** what is still found of the step's own has been selected (not before the kernel has answered for the view) */
  found: boolean;
  /** the real history when it began: another project, or a command from elsewhere, ends the pick */
  derive: Session["history"]["derive"];
  commands: number;
}

/** The pick that is on; none when the project or its history is no longer the one it began on. */
export const repickOf = (s: AppState): Repick | null => (s.repick && s.repick.derive === s.session.history.derive && s.repick.commands === s.session.history.commands.length ? s.repick : null);

/** What is put away while the pick is on, so that nothing else takes its clicks or stands in the view. It is all there again afterwards. */
export const BARE = { op: null, tool: null, repeat: null, picking: null, awaiting: null, cut: null, menu: null, box: null, stepEdit: null, stepSel: null, panel: null, sketchOn: null, motion: null, moverSphere: false, fitting: null, gizmoHover: null, handleSel: null, opBase: null, preview: null, flash: null, exploded: null, tape: false, dragSelect: false, alignBodies: false, showAllConstraints: false, bodyConstraints: [] as Ref[], showSketch: null, peekSketch: null, linkNote: null, consFor: null, moverPose: null, orbRef: null, orbPinned: false } satisfies Partial<AppState>;

/** What picking the row again picks, and of what: null when there is nothing to pick. */
function kindOf(s: Session, row: string): { kind: Repick["kind"]; target: string } | null {
  const place = placeTarget(s, row);
  if (place) return { kind: "place", target: place };
  if (!canRepick(s.history, row) || s.outcome.errors[row]?.startsWith("upstream ")) return null; // (a step that only waits for one before it has nothing to pick)
  const type = s.history.scene.steps.find((x) => x.id === row)!.type;
  return { kind: type === "edgeMod" ? "edges" : type === "hollow" ? "faces" : "face", target: row };
}

/** The rows of the History that are broken, left out or unsure, and whose step can be picked again, get the button. */
export function offerRepick(p: Panel | null, s: Session): Panel | null {
  if (!p || p.kind !== "history") return p;
  const flat = lostGears(s).map((g): PanelRow => ({ id: `${GEAR_ROW}${g}`, label: "Gear outline", active: false, removable: false, error: GEAR_ADRIFT, ...(placeTarget(s, `${GEAR_ROW}${g}`) ? { repick: "Choose its face again" } : {}) }));
  return { ...p, rows: [...p.rows.map((r): PanelRow => {
    if (r.child || r.future || r.suppressed || !(r.error || r.unsure)) return r;
    const kind = kindOf(s, r.id);
    return kind ? { ...r, repick: kind.kind === "edges" ? "Choose its edges again" : kind.kind === "faces" ? "Choose its faces again" : "Choose its face again" } : r;
  }), ...flat] };
}

/** The steps the model has when the step is made: those before it, and for a round also the pulls and hollows after it that are made before the rounds (`early`, `compiler/graph.ts`). */
function stepsBefore(steps: readonly Step[], id: string): Step[] {
  let at = steps.findIndex((x) => x.id === id);
  const early: Step[] = [];
  // (a hollow made in front of the rounds before it finds the body without them)
  if (hollowGoesFirst(steps[at]!)) { let i = at; while (i > 0 && steps[i - 1]!.type === "edgeMod") i--; return steps.slice(0, i); }
  if (steps[at]!.type === "edgeMod") for (const x of steps.slice(at + 1)) {
    if ((x.type === "pushPull" && Number(x.params.early) === 1) || hollowGoesFirst(x)) early.push(x);
    else if (x.type !== "edgeMod" && x.type !== "move" && x.type !== "rotate" && x.type !== "scale") break;
  }
  return [...steps.slice(0, at), ...early];
}

/**
 * The model as the step finds it. A figure drawn on a face is stored where the later moves of its body left it (`follow`), and the steps of the view end before those moves: it is taken back through them, or the
 * boss it made would stand beside the body and another face would be picked for the one meant. The dimensions a scale made bigger with it (`carrySketches`) go back too, or the solver would stretch it again.
 */
function sceneBefore(sc: Scene, id: string): Scene {
  const steps = stepsBefore(sc.steps, id), at = sc.steps.findIndex((x) => x.id === id);
  let cut = at; // (the steps before this one in the list are the view's)
  while (cut > 0 && !steps.includes(sc.steps[cut - 1]!)) cut--;
  const geared = new Set((sc.gears ?? []).map((g) => g.plane)); // (a gear's figure is made from its record and is not read back, `compiler/graph.ts`)
  const backs = new Map<Ref, Rigid>();
  for (const q of Object.values(sc.parts)) {
    if (q.kind !== "plane" || q.onBody !== true || geared.has(q.ref)) continue;
    const later = laterMotion(sc.steps, cut - 1, (b) => b === q.body, false, q.body);
    if (later.k !== 1 || later.shift.some((v) => Math.abs(v) > 1e-12) || later.turn.some((v, k) => Math.abs(v - (k % 4 === 0 ? 1 : 0)) > 1e-12)) backs.set(q.ref, inverse(later));
  }
  if (!backs.size) return { ...sc, steps };
  const parts = Object.fromEntries(Object.entries(sc.parts).map(([ref, q]) => {
    const back = backs.get(q.kind === "plane" ? q.ref : q.plane ?? ref as Ref);
    if (!back || q.origin !== "drawn") return [ref, q];
    if (q.kind === "plane") return [ref, { ...q, at: applyPoint(back, q.at), u: applyDir(back, q.u), v: applyDir(back, q.v) }];
    if (q.kind === "corner") return [ref, { ...q, at: applyPoint(back, q.at) }];
    return [ref, q.kind === "circle" ? { ...q, radius: q.radius * back.k } : q];
  }));
  const shrunk = (ref: Ref): number | undefined => {
    const q = sc.parts[ref];
    const on = q?.kind === "line" ? sc.parts[q.a] : q;
    return on && on.kind !== "plane" && on.origin === "drawn" && on.plane ? backs.get(on.plane)?.k : undefined;
  };
  const relations = sc.relations.map((r) => {
    const k = r.value !== undefined && ["length", "distance", "diameter", "radius"].includes(r.kind) && r.parts.every((q) => shrunk(q) !== undefined) ? shrunk(r.parts[0]!)! : 1;
    return k === 1 ? r : { ...r, value: r.value! * k };
  });
  return { ...sc, parts, steps, relations };
}

function viewFor(s: Session, id: string, kind: Repick["kind"]): Session {
  const sc = s.history.scene;
  const history = newHistory(kind === "place" ? { ...sc, steps: stepsBeforePlace(sc, id) } : sceneBefore(sc, id), s.history.derive);
  return { history, click: initialClick(), hover: undefined, outcome: s.outcomeOf(history), message: null, outcomeOf: s.outcomeOf, lagging: s.lagging, conflict: null };
}

const select = (view: Session, refs: readonly Ref[], message: string | null = null): Session => ({ ...view, click: { selection: [...refs], spot: "" }, message });

/** A rim of two half circles is one edge to the person. */
const withTwin = (sc: Scene, ref: Ref): Ref[] => { const p = sc.parts[ref]; return p?.kind === "line" && p.twin && p.twin in sc.parts ? [ref, p.twin] : [ref]; };

/** Why this face cannot be the step's, or the operation a new push / pull of it would be. A step of a round wall takes a whole round wall, any other a flat face: its number means the same. */
function pullOf(view: Scene, st: Step, face: Ref): Op | string {
  const got = startOp(view, [face], "pushpull");
  if (!got.ok) return got.why;
  if (st.params.cax !== undefined) return got.op.curved && got.op.curved.hi > got.op.curved.lo ? got.op : "select a whole round wall of the body first";
  return got.op.face?.kind === "flat" ? got.op : "select a flat face of the body first";
}

/** A wall the Mover carried sideways: the step is a move of a whole round wall, not a pull. */
const isCarried = (st: Step): boolean => st.type === "pushPull" && Number(st.params.cmove) === 1;

/** Why this face cannot be the wall the step carries: it must be a whole round wall that the step's move goes across (a move along its axis changes nothing). */
function carryRefused(view: Scene, st: Step, face: Ref): string | null {
  const said = wallSaid(view, face);
  if (!said) return "select a whole round wall of the body first";
  const axis: Vec3 = said.cdx !== undefined ? [Number(said.cdx), Number(said.cdy), Number(said.cdz)] : [Number(said.cax) === 0 ? 1 : 0, Number(said.cax) === 1 ? 1 : 0, Number(said.cax) === 2 ? 1 : 0];
  const move: Vec3 = [Number(st.params.mx ?? 0), Number(st.params.my ?? 0), Number(st.params.mz ?? 0)];
  return Math.abs(dot(axis, move)) > 1e-6 ? "this step moves along that wall: choose a wall it goes across" : null;
}

/**
 * Whether the name of a face or edge found by it can no longer be trusted: a cut the step did not know of when it was picked has divided it, and that cut is made before one it did know of (`listed`: its
 * `fcuts`, or its entry of `ecuts`; a step saved before says nothing). The same rule as the kernel's (`piecesOf`, `unsure`): a cut put after those it knew leaves the name where it was.
 */
function nameInDoubt(sc: Scene, found: readonly Ref[], listed: string | number | undefined): boolean {
  if (listed === undefined || listed === "") return false;
  const had = String(listed).split(" ");
  const news = found.flatMap((r) => { const q = sc.parts[r]; return (q?.kind === "plane" || q?.kind === "line") ? (q.cuts ?? []).filter((op) => !had.includes(op)) : []; });
  if (!news.length) return false;
  const order = new Map(graphOf(sc).ops.map((o, i) => [o.id, i]));
  // (`<op>/<count>`: a face the op made in pieces; with another count than was known, which piece was picked cannot be told)
  const step = (cut: string): string => cut.split("/")[0]!;
  const last = Math.max(-1, ...had.map((op) => order.get(step(op)) ?? -1));
  return news.some((op) => (op.includes("/") && had.some((c) => step(c) === step(op))) || (order.get(step(op)) ?? Infinity) < last);
}

/** Whether the point is on the triangles of a face (flat xyz, three corners each), to the precision of the picture. */
function onMesh(mesh: readonly number[], p: readonly [number, number, number]): boolean {
  for (let i = 0; i + 8 < mesh.length; i += 9) {
    const a: Vec3 = [mesh[i]!, mesh[i + 1]!, mesh[i + 2]!];
    const u = sub([mesh[i + 3]!, mesh[i + 4]!, mesh[i + 5]!], a), v = sub([mesh[i + 6]!, mesh[i + 7]!, mesh[i + 8]!], a), w = sub(p, a);
    const [uu, uv, vv, wu, wv] = [dot(u, u), dot(u, v), dot(v, v), dot(w, u), dot(w, v)];
    const den = uu * vv - uv * uv;
    if (den <= 0) continue;
    const s = (vv * wu - uv * wv) / den, t = (uu * wv - uv * wu) / den;
    if (s >= -1e-3 && t >= -1e-3 && s + t <= 1 + 1e-3 && Math.hypot(w[0] - u[0] * s - v[0] * t, w[1] - u[1] * s - v[1] * t, w[2] - u[2] * s - v[2] * t) < 1e-3) return true;
  }
  return false;
}

/** The straight lines of the body that lie within the stretch a lost line of the step had, from its one end to its other (its name in the step says both). */
function linesWithin(sc: Scene, was: Ref): Ref[] {
  const e = decodeEdge(was);
  if (!e) return [];
  const ab = sub(e.b, e.a), len = dot(ab, ab);
  const on = (q: Vec3): boolean => { const w = sub(q, e.a), t = dot(w, ab) / len; return t >= -1e-6 && t <= 1 + 1e-6 && Math.hypot(w[0] - ab[0] * t, w[1] - ab[1] * t, w[2] - ab[2] * t) < 1e-3; };
  if (len < 1e-6 || !on(e.mid)) return [];
  return Object.values(sc.parts).flatMap((q) => {
    if (q.kind !== "line" || q.origin !== "body" || q.mid) return [];
    const a = sc.parts[q.a], b = sc.parts[q.b];
    return a?.kind === "corner" && b?.kind === "corner" && on(a.at) && on(b.at) ? [q.ref] : [];
  });
}

/** The faces of a hollow as the step names them, and those of them still on the body: by their name, else (one with none) by where it was. One a cut has divided since is left to the person. */
function openStill(sc: Scene, st: Step): Ref[] {
  const p = st.params;
  const cuts = new Map(String(p.ocuts ?? "").split(";").flatMap((t) => { const at = t.lastIndexOf("="); return at > 0 ? [[t.slice(0, at), t.slice(at + 1)] as const] : []; }));
  const sides = new Map(String(p.oside ?? "").split(";").flatMap((t) => { const at = t.lastIndexOf("="); return at > 0 ? [[t.slice(0, at), t.slice(at + 1)] as const] : []; }));
  const body = Object.values(sc.parts).filter((q) => q.kind === "plane" && q.origin === "body" && (p.fbody === undefined || (bodyIdOf(sc, objectOf(sc, q.ref)) ?? p.fbody) === p.fbody)); // (a model of one body does not name it)
  return [...new Set(String(p.faces ?? "").split(";").filter(Boolean).flatMap((entry): Ref[] => {
    const f = entry.split(","), name = f[7];
    const found = body.filter((q) => {
      if (q.kind !== "plane") return false;
      if (name) return q.stable === name || !!q.stableOthers?.includes(name);
      if (f[8] || q.curved || q.rounded) return false;
      const n = normalOfPlane(q);
      return dot(n, [Number(f[0]), Number(f[1]), Number(f[2])]) > 1 - 1e-6 && Math.abs(dot(n, q.at) - Number(f[3])) < 1e-3;
    }).map((q) => q.ref);
    // (the name may have gone to another piece than the one picked, told by what bounds it)
    const side = name ? sides.get(name) : undefined, saidOf = (r: Ref): "same" | "other" | null => { const q = sc.parts[r]; return q?.kind === "plane" ? sameSide(side, q.beside, cuts.get(name!)?.split(" ").filter((x) => x !== "-")) : null; };
    if (side && found.some((r) => saidOf(r) === "other")) { const same = body.map((q) => q.ref).filter((r) => saidOf(r) === "same"); return same.length === 1 ? same : []; }
    return found.length === 1 && !(name && nameInDoubt(sc, found, p.ocuts === undefined ? undefined : cuts.get(name))) ? found : [];
  }))];
}

/** What of the step's own is still on the model: found by its lasting name, else by where it was. */
function stillThere(sc: Scene, st: Step): Ref[] {
  const p = st.params;
  const inBody = (refs: Ref[]): Ref[] => { const own = refs.filter((r) => bodyIdOf(sc, objectOf(sc, r)) === p.fbody); return own.length ? own : refs; };
  const named = (kind: "line" | "plane", name: string): Ref[] => (name ? inBody(Object.values(sc.parts).filter((q) => q.kind === kind && q.origin === "body" && (q.stable === name || q.stableOthers?.includes(name))).map((q) => q.ref)) : []);
  const here = (r: Ref | undefined, kind: "line" | "plane"): Ref[] => (r && sc.parts[r]?.kind === kind && sc.parts[r]?.origin === "body" ? [r] : []);
  if (st.type === "edgeMod") {
    const names = String(p.enames ?? "").split(";"), ecuts = String(p.ecuts ?? "").split(";");
    const esides = unpackSides(p.esides);
    return [...new Set(st.parts.flatMap((r, i) => {
      const found = named("line", names[i] ?? "");
      // (a face beside the edge has handed its name to another piece than the one picked: the edge between the pieces that were picked, if one can be told)
      if (esides[i] && names[i]) {
        const cuts = String(ecuts[i] ?? "").split(" ").filter((x) => x && x !== "-");
        const fit = (x: Ref): "same" | "other" | null => { const q = sc.parts[x]; return q?.kind === "line" && q.stable ? edgeFits({ name: names[i]!, beside: esides[i]! }, { name: q.stable, ...(q.beside ? { beside: q.beside } : {}) }, cuts) : null; };
        const wrong = found.some((x) => fit(x) === "other");
        if (wrong || !found.length) {
          const fitting = Object.values(sc.parts).filter((q) => q.kind === "line" && q.origin === "body" && fit(q.ref) === "same").map((q) => q.ref);
          const same = fitting.length > 1 ? inBody(fitting) : fitting; // (the names of the bodies a cut leaves can pass from one to the other)
          if (same.length === 1) return withTwin(sc, same[0]!);
          if (wrong) return [];
        }
      }
      const divided = nameInDoubt(sc, found, p.ecuts === undefined ? undefined : ecuts[i]);
      const by = divided ? [] : found;
      const exact = by.length ? by : here(r, "line");
      return (exact.length || !divided ? exact : linesWithin(sc, r)).flatMap((x) => withTwin(sc, x));
    }))];
  }
  const found = named("plane", String(p.fname ?? ""));
  // (the name has gone to another piece than the one that was picked, told by what bounds it: the piece that is it, if one can be told, and never the one that only has the name)
  const side = p.fside === undefined ? null : String(p.fside);
  const sideCuts = String(p.fcuts ?? "").split(" ").filter(Boolean);
  const sideOfRef = (r: Ref): "same" | "other" | null => { const q = sc.parts[r]; return q?.kind === "plane" ? sameSide(side, q.beside, sideCuts) : null; };
  if (found.some((r) => sideOfRef(r) === "other")) {
    const same = inBody(Object.values(sc.parts).filter((q) => q.kind === "plane" && q.origin === "body" && sameSide(side, q.beside, sideCuts) === "same").map((q) => q.ref));
    return same.length === 1 && typeof pullOf(sc, st, same[0]!) !== "string" ? same : [];
  }
  // (a cut put earlier in the history has divided the face: the name may be on a piece that was never picked, so it is not taken by name, `dec_split_face_both_pieces`)
  const divided = nameInDoubt(sc, found, p.fcuts);
  const by = divided ? [] : found;
  let face = by.length ? by : here(st.parts[0], "plane");
  const was = p.px === undefined ? null : ([Number(p.px), Number(p.py), Number(p.pz)] as const);
  if (!face.length) face = Object.values(sc.parts).filter((q) => {
    if (q.kind !== "plane" || q.origin !== "body") return false;
    if (p.cax !== undefined) return !!q.curved && Math.abs(q.curved.radius - Number(p.cr)) < 1e-3 && Math.hypot(q.curved.center[0] - Number(p.ccx), q.curved.center[1] - Number(p.ccy), q.curved.center[2] - Number(p.ccz)) < 1e-3 && (!divided || (Math.abs(q.curved.lo - Number(p.clo)) < 1e-3 && Math.abs(q.curved.hi - Number(p.chi)) < 1e-3));
    const n = normalOfPlane(q), faced = [Number(p.nx), Number(p.ny), Number(p.nz)] as const;
    return !q.curved && !q.rounded && dot(n, faced) > 1 - 1e-6 && Math.abs(dot(n, q.at) - Number(p.fd)) < 1e-3 && (!divided || (!!was && !!q.mesh && onMesh(q.mesh, was)));
  }).map((q) => q.ref);
  const fits = (f: Ref): boolean => (isCarried(st) ? !carryRefused(sc, st, f) : typeof pullOf(sc, st, f) !== "string");
  return face.length === 1 && fits(face[0]!) ? face : [];
}

/** Select what is still found, once the view's model is the kernel's answer for it. */
function preselected(r: Repick, real: Scene): Repick {
  const st = real.steps.find((x) => x.id === r.step);
  if (r.found || r.view.outcome.kernel?.stale || (!st && r.kind !== "place")) return r;
  const sc = r.view.history.scene;
  return { ...r, found: true, view: select(r.view, r.kind === "place" ? faceUnder(sc, real, r.step) : r.kind === "faces" ? openStill(sc, st!) : stillThere(sc, st!)) };
}

export function startRepick(s: AppState, id: string): AppState {
  const what = kindOf(s.session, id);
  if (!what) return s;
  const r: Repick = { step: what.target, kind: what.kind, view: viewFor(s.session, what.target, what.kind), found: false, derive: s.session.history.derive, commands: s.session.history.commands.length };
  return { ...s, menu: null, drag: null, hoverPoint: null, repick: preselected(r, s.session.history.scene) };
}

/** The kernel has an answer: the view is made again from it (`main.ts`). */
export function repickAnswered(s: AppState): AppState {
  const r = repickOf(s);
  if (!r) return s;
  const scene = r.view.history.derive(r.view.history.scene);
  const history = { ...r.view.history, scene, snapshots: [scene] };
  return { ...s, repick: preselected({ ...r, view: { ...r.view, history, outcome: r.view.outcomeOf(history) } }, s.session.history.scene) };
}

/** The numbers of a step that say which edges or which face it works on. */
const EDGE_REFS = ["ranks", "sigs", "enames", "esides", "dside", "ecuts", "eothers", "eranked", "fbody", "face", "dface"];
const HOLLOW_REFS = ["mode", "faces", "ocuts", "ooutline", "oside", "fbody"];
const SPLIT_REFS = ["nx", "ny", "nz", "fd", "px", "py", "pz", "fname", "fothers", "fcuts", "fside", "fbody"];
const FACE_REFS = ["nx", "ny", "nz", "fd", "px", "py", "pz", "cax", "cdx", "cdy", "cdz", "ccx", "ccy", "ccz", "cr", "clo", "chi", "cconvex", "fname", "fothers", "fcuts", "fnth", "fjoins", "foutline", "fside", "fbody", "early", "carry", "through"];

/** The step's numbers with what says where it works taken from `made`; all else (its size) stays. */
const replaced = (st: Step, made: Step["params"], keys: readonly string[]): Record<string, string | number> => ({
  ...Object.fromEntries(Object.entries(st.params).filter(([k]) => !keys.includes(k))),
  ...Object.fromEntries(Object.entries(made).filter(([k]) => keys.includes(k))),
});

/** The command that gives the step what was picked, or why it cannot. It is read off the step a new operation on the same pick would make. */
function repickCommand(real: Scene, view: Scene, st: Step, picked: readonly Ref[]): Command | string {
  const p = st.params;
  if (st.type === "hollow") {
    const got = picked.length ? startOp(view, picked, "hollow") : null;
    if (!got?.ok) return got?.why ?? "select faces of the body first";
    const made = opCommand(view, { ...got.op, value: Number(p.thickness), typed: "" }, { raw: true });
    if (made?.type !== "addStep") return made?.type === "refuse" ? made.why : "select faces of the body first";
    return { type: "setStepParams", id: st.id, params: { ...replaced(st, made.step.params, HOLLOW_REFS), mode: p.mode ?? "open" }, replace: true }; // (faces that were the walls stay the walls)
  }
  if (st.type === "edgeMod") {
    const got = picked.length ? startOp(view, picked, "edge") : null;
    if (!got?.ok) return got?.why ?? "select lines or flat faces of the body first";
    const round = got.op.round;
    if (["end", "sizes", "mid", "q1", "q3"].some((k) => p[k] !== undefined) && !round?.vary) return "these edges cannot take a size that changes along them";
    const two = p.d2 !== undefined && p.face !== undefined;
    let dfaceIx = 0;
    if (two) {
      if (!round?.faces.length) return "these edges cannot take two distances";
      // (the first distance stays on the side it was: the face that looks most the way the old one did)
      const was = String(p.face).split(",").map(Number) as [number, number, number];
      const like = round.faces.map((f) => dot(f.spec.split(",").map(Number) as [number, number, number], was));
      dfaceIx = like.indexOf(Math.max(...like));
    }
    const made = opCommand(view, { ...got.op, value: (p.mode === "chamfer" ? -1 : 1) * Number(p.value), typed: "", ...(two ? { twoDist: true, dfaceIx } : {}) }, { raw: true });
    if (made?.type !== "addStep") return made?.type === "refuse" ? made.why : "select lines or flat faces of the body first";
    return { type: "setStepParams", id: st.id, parts: made.step.parts, params: replaced(st, made.step.params, EDGE_REFS), replace: true };
  }
  if (st.type === "split") {
    const got = picked.length === 1 ? startOp(view, picked, "split") : null;
    if (!got?.ok) return got?.why ?? "select one flat face of a body to split it";
    const made = opCommand(view, { ...got.op, value: Number(p.depth), typed: "" }, { raw: true });
    if (made?.type !== "addStep") return made?.type === "refuse" ? made.why : "select one flat face of a body to split it";
    return { type: "setStepParams", id: st.id, params: replaced(st, made.step.params, SPLIT_REFS), replace: true };
  }
  if (isCarried(st)) {
    if (picked.length !== 1) return "select a whole round wall of the body first";
    const why = carryRefused(view, st, picked[0]!);
    return why ?? { type: "setStepParams", id: st.id, params: replaced(st, wallSaid(view, picked[0]!)!, FACE_REFS.filter((k) => k !== "early" && k !== "carry" && k !== "through")), replace: true };
  }
  const op = picked.length === 1 ? pullOf(view, st, picked[0]!) : st.params.cax !== undefined ? "select a whole round wall of the body first" : "select a flat face of the body first";
  if (typeof op === "string") return op;
  const made = opCommand(view, { ...op, noEdit: true, value: Number(p.depth), typed: "" }, { raw: true });
  if (made?.type !== "addStep") return made?.type === "refuse" ? made.why : "select a flat face of the body first";
  const params = replaced(st, made.step.params, FACE_REFS);
  if (canStayThrough({ type: "pushPull", params })) params.through = askAll(params, "pushPull"); // (the new face: whether the push comes out of the far side is asked afresh)
  const carried = markPulls(view, { type: "addStep", step: { id: st.id, type: "pushPull", parts: [...picked], params } }, adoptHoles(real)); // (holes on the face go with it, as with a new pull)
  return { type: "setStepParams", id: st.id, parts: [...picked], params: carried.type === "addStep" ? carried.step.params : params, replace: true };
}

function apply(s: AppState, r: Repick, env: Env): AppState {
  const real = s.session.history.scene, st = real.steps.find((x) => x.id === r.step);
  if (!st && r.kind !== "place") return { ...s, repick: null };
  const say = (message: string): AppState => ({ ...s, repick: { ...r, view: { ...r.view, message } } });
  if (r.view.outcome.kernel?.stale) return say("the model is still being worked out: try again in a moment");
  if (r.kind === "place") {
    const move = placeCommand(real, r.view.history.scene, r.step, r.view.click.selection);
    if (typeof move === "string") return say(move);
    const after = run(s.session, move.command, { watchAll: true }); // (it changes what earlier steps are made from: each step that worked is watched, also when the kernel answers later)
    if (after.history === s.session.history) return say(after.message ?? "that could not be made");
    const no = placeRefused(after, move);
    if (no) return say(no); // (not kept: the model stays as it was, the pick goes on)
    const placedNow = after.outcome.kernel?.stale && move.sketch !== undefined ? { ...after, checkPlace: { sketch: move.sketch, made: after.history.commands[after.history.cursor - 1]! } } : after;
    return { ...s, repick: null, stepEdit: null, hoverPoint: null, session: placedNow, ...(after.conflict ? { flash: { ...after.conflict, at: env.now } } : {}) };
  }
  if (!st) return { ...s, repick: null };
  const made = repickCommand(real, r.view.history.scene, st, r.view.click.selection);
  if (typeof made === "string") return say(made);
  const done = run(s.session, made);
  if (done.history === s.session.history) return say(done.message ?? "that could not be made"); // (refused: the pick stays, to choose others)
  const why = done.outcome.kernel?.stale ? undefined : done.outcome.errors[st.id] ?? done.outcome.skipped?.[st.id];
  return { ...s, repick: null, stepEdit: null, hoverPoint: null, session: why ? { ...done, message: brokenError(why, true, done.history.scene)! } : done, ...(done.conflict ? { flash: { ...done.conflict, at: env.now } } : {}) };
}

/** A click takes an edge in or out (a face: all its edges); for a push / pull it picks the face. */
function click(s: AppState, r: Repick, i: Extract<Intent, { type: "click" }>, env: Env): AppState {
  const sc = r.view.history.scene, st = s.session.history.scene.steps.find((x) => x.id === r.step);
  if (!st && r.kind !== "place") return { ...s, repick: null };
  if (i.count > 1) return s; // (the second click of a double click would take it straight out again)
  const put = (view: Session): AppState => ({ ...s, repick: { ...r, found: true, view } });
  if (r.view.outcome.kernel?.stale) return { ...s, repick: { ...r, view: { ...r.view, message: "the model is still being worked out: try again in a moment" } } };
  const under = candidatesAt(sc, projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts({ ...s, ...BARE, session: r.view }));
  const hit = under.map((c) => sc.parts[c.ref]).find((q) => q?.origin === "body" && (q.kind === "plane" || (r.kind === "edges" && q.kind === "line")));
  if (!hit) return s;
  const now = r.view.click.selection;
  if (r.kind === "place") return put(select(r.view, hit.kind === "plane" && !hit.curved && !hit.rounded && !!hit.stable ? [hit.ref] : now, hit.kind === "plane" && !hit.curved && !hit.rounded && !!hit.stable ? null : "select a flat face of the body first"));
  if (r.kind === "faces") { // (a click takes a face in or out)
    if (now.includes(hit.ref)) return put(select(r.view, now.filter((x) => x !== hit.ref)));
    const got = startOp(sc, [hit.ref], "hollow");
    return put(got.ok ? select(r.view, [...now, hit.ref]) : { ...r.view, message: got.why });
  }
  if (st!.type !== "edgeMod" && isCarried(st!)) {
    const why = carryRefused(sc, st!, hit.ref);
    return put(why ? { ...r.view, message: why } : select(r.view, [hit.ref]));
  }
  if (st!.type !== "edgeMod") {
    const op = pullOf(sc, st!, hit.ref);
    return put(typeof op === "string" ? { ...r.view, message: op } : select(r.view, [hit.ref]));
  }
  const got = startOp(sc, [hit.ref], "edge");
  const edges = hit.kind === "line" ? withTwin(sc, hit.ref) : got.ok ? got.op.parts : []; // (a face: those of its edges that can be rounded)
  if (edges.length && edges.every((e) => now.includes(e))) return put(select(r.view, now.filter((x) => !edges.includes(x))));
  return put(got.ok ? select(r.view, [...new Set([...now, ...edges])]) : { ...r.view, message: got.why });
}

/** What still works while the pick is on: looking at the model, and pointing at it. */
const LOOKING = new Set<Intent["type"]>(["hover", "hoverEnd", "orbit", "pan", "zoom", "turn", "swivel", "walk", "look", "standardView", "home", "fitAll", "resetView", "dragEnd"]);

/** Every intent while the pick is on: a click picks, Enter or a right click applies, Esc leaves all as it was, looking goes on; nothing else does anything. */
export function repickReduce(s: AppState, r: Repick, i: Intent, env: Env, open: (s: AppState, i: Intent, env: Env) => AppState): AppState {
  if (i.type === "escape" || i.type === "cancelWork") return { ...s, repick: null, hoverPoint: null };
  if ((i.type === "typed" && i.key === "Enter") || (i.type === "menu" && !i.button && !i.touch)) return apply(s, r, env);
  if (i.type === "click") return click(s, r, i, env);
  if (!LOOKING.has(i.type)) return s;
  const n = open({ ...s, ...BARE, session: r.view }, i.type === "orbit" ? { ...i, view: true } : i, env); // (a drag only turns the view: it moves no part of it)
  const back = Object.fromEntries(Object.keys(BARE).map((k) => [k, s[k as keyof AppState]])) as Partial<AppState>;
  return { ...n, ...back, session: s.session, repick: { ...r, view: n.session } };
}
