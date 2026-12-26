// The actions service (`dec_clean_engine_design` section 3): for the selected parts, every relation and operation that applies, each with a label,
// whether it is enabled (or why not), a measure when it has a number, and `run -> command`. The menu, the number chip, the keyboard and the touch
// long-press all ask this one function. Generalises the prototype's relations table (`relations.mjs`) from sketch parts to any parts.
// Geometry is read in 3D from the scene, so no plane or sketch is involved in measuring.
import { sketchesOfStep } from "../operation/ownership.ts";
import { mirrorOfCopy } from "../operation/repeat.ts";
import { projectionOfPart, deleteProjection } from "../operation/projection.ts";
import { textDelete } from "./texttool.ts";
import { arcRadiusCommand } from "./faceedit.ts";
import { gearOfPart } from "../operation/gearscene.ts";
import { planetaryOfGear } from "../operation/planetary.ts";
import { sketchOfEdge } from "../operation/edgesource.ts";
import { whyNotDeleteSurface, deleteSurface } from "../operation/trim.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { dot, sub, normalize } from "../math/vec.ts";
import type { Scene, Relation } from "../operation/scene.ts";
import { lookup, nextId } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { relationKind, planeOfParts, roundOf } from "../operation/part.ts";
import type { PartBodies } from "./mate.ts";
import { whyNotMate, mateCommand, driveCommand, hardDrive, limitCommand, unlimitCommand, jointOf, flatMateOfBody, flatAxes } from "./mate.ts";
import { worldRef, formatId } from "../shared/ref.ts";
import type { MateMode } from "../operation/mates.ts";
import { featureOf, existingMate, faceMiddle, isFlatMode, mateStatus, isWorldPlane } from "../operation/mates.ts";
import { ordered } from "./selection.ts";
import { keptBodies, resultBody } from "./cut.ts";
import { impliedMate } from "./implied.ts";
import { ROWS, REFERENCES_ONLY, same } from "./rows.ts";
import { stepLabel } from "./panels.ts"; // (a step is named as History names it, not by its id, `in_2689`, `multi-refusal-and-undo-wording`)
import type { Ctx } from "./rows.ts";

export interface Action {
  id: string;
  label: string;
  group: "relation" | "operation";
  dimensional: boolean;
  unit: "mm" | "deg" | null;
  /** The parts, mover first: the one selected first (the first selected moves to meet the next, `in_229`), then the others in the order selected, then any that cannot move. */
  parts: Ref[];
  enabled: boolean;
  /** Why it cannot be done now (when not enabled). */
  why: string | null;
  /** The current value of a dimensional relation. */
  measure(): number | null;
  /** Where a chip for the number goes. */
  spot(): Vec3 | null;
  /** The command that does it; a dimensional relation takes a value (the measure if none). */
  run(value?: number): Command;
}

const isFlatBodyFace = (get: ReturnType<typeof lookup>, sel: readonly Ref[]): boolean => sel.every((r) => { const p = get(r); return p?.kind === "plane" && p.origin === "body" && !!p.mesh && !p.curved && !p.round && !p.rounded; });
const isBallOrCone = (get: ReturnType<typeof lookup>, sel: readonly Ref[]): boolean => sel.every((r) => { const p = get(r); return p?.kind === "plane" && p.origin === "body" && (!!p.sphere || !!p.cone); }); // (a ball or a cone: a tangent mate's, `in_977`)
const isRoundBodyFace = (get: ReturnType<typeof lookup>, sel: readonly Ref[]): boolean => sel.every((r) => { const p = get(r); return p?.kind === "plane" && p.origin === "body" && !!roundOf(get, r); });

/** The mates of points, lines and planes (`mates.ts` `isPartMode`), and what each is called in the list of what can be done. */
const PART_MATES: readonly (readonly [MateMode, string])[] = [["pointOnPoint", "Mate: corners together"], ["pointOnLine", "Mate: corner on an edge"], ["pointOnPlane", "Mate: corner on a face"], ["lineOnLine", "Mate: edges in one line"], ["lineInPlane", "Mate: edge lying in a face"], ["centred", "Mate: faces centred"]];

/**
 * The row of one mate of points, lines and planes between two parts (the first of the body that moves), or null when the two are not of the kinds it is for, or are of one body. `of`: the bodies the two are
 * taken as parts of (`mate.ts` `PartBodies`): the padlock of an alignment knows them where the names do not say (two corners brought together are one part). Made as a standing mate, as the ring's others
 * are; made again for the same part of the body that moves it replaces the one there (`mates.ts` `existingMate`), for another part it is another.
 */
export function partMateAction(scene: Scene, mode: MateMode, pair: readonly [Ref, Ref], of?: PartBodies): Action | null {
  const label = PART_MATES.find(([m]) => m === mode)?.[1];
  const [fa, fb] = [featureOf(scene, pair[0], mode, 0, of?.[0]), featureOf(scene, pair[1], mode, 1, of?.[1])];
  if (!label || !fa || !fb || fa.body === fb.body) return null; // (not these kinds, or of one body: no row for it)
  const why = whyNotMate(scene, mode, pair[0], pair[1], of);
  const make = (ignoreHard: boolean) => mateCommand(scene, mode, pair[0], pair[1], 0, existingMate(scene, mode, fa.body, fb.body, [fa, fb], true) ?? undefined, true, true, ignoreHard, of);
  return {
    id: `mate:${mode}`, label, group: "relation", dimensional: false, unit: null, parts: [...pair], enabled: why === null, why,
    measure: () => null, spot: () => fa.point,
    run: (): Command => { const r = make(false); return "command" in r ? r.command : refusal(scene, r, () => make(true)); },
  };
}

/** The round face of a body that a circular edge of it is the rim of (its axis through the edge's centre, the same radius); the edge itself if there is none. */
function faceOfEdge(scene: Scene, ref: Ref): Ref {
  const get = lookup(scene);
  const e = get(ref);
  if (e?.kind !== "line" || e.origin !== "body" || !e.circle) return ref;
  const c = e.circle;
  const f = Object.values(scene.parts).find((q) => {
    if (q.kind !== "plane" || q.origin !== "body" || q.of !== e.of) return false;
    const r = roundOf(get, q.ref);
    if (!r?.normal || Math.abs(r.radius - c.radius) > 1e-3) return false;
    const [d, n] = [sub(c.center, r.center), normalize(r.normal)];
    const along = dot(d, n);
    return Math.hypot(d[0] - n[0] * along, d[1] - n[1] * along, d[2] - n[2] * along) < 1e-3;
  });
  return f ? f.ref : ref;
}

/**
 * The command of a mate that cannot be made: nothing to do, and why (an empty step would be kept in the history with not a word, `in_1109`). When hard bodies stopped it their hardness is the constraint (`inv_constraint_uniformity`):
 * it flashes and can be deleted, and the mate is made as asked once it is gone (`again`: the mate worked out with the hard check off).
 */
export function refusal(scene: Scene, r: { why: string; into?: Ref[] }, again: () => { command: Command } | { why: string }): Command {
  const names = (rs: readonly Ref[]): string[] => rs.flatMap((q) => { const p = scene.parts[q]; return p?.kind === "body" && p.id ? [p.id] : []; });
  const soften = names(r.into ?? []).filter((id) => !!scene.hard?.includes(id) || !!scene.fixed?.includes(id));
  const retry = soften.length ? again() : null;
  return { type: "refuse", why: r.why, ...(soften.length ? { soften, into: [...(r.into ?? [])] as string[] } : {}), ...(retry && "command" in retry ? { retry: retry.command } : {}) };
}

interface Pieces { /** cut step id: the pieces of it to leave out */ gone: Map<string, string[]>; /** cuts with no piece left */ undone: Set<string>; /** the bodies that go: their own steps go */ lost: Set<string> }
const NO_PIECES: Pieces = { gone: new Map(), undone: new Set(), lost: new Set() };
/**
 * Deleting pieces of the Part cutter's cuts (`dec_part_cutter`): a piece is left out of the last cut that made it (its `gone`). A cut with none left is taken out, and the body it cut is deleted in its turn.
 */
function piecesToDrop(steps: Scene["steps"], bodies: readonly string[], picked: ReadonlySet<string>): Pieces {
  const cuts = steps.filter((st) => st.type === "split" && Number(st.params.inplace) === 1), out: Pieces = { gone: new Map(), undone: new Set(), lost: new Set() };
  const of = (st: (typeof cuts)[number], id: string): boolean => id === `x_${st.id}` || id.startsWith(`x_${st.id}.`) || id === st.params.fbody;
  const left = new Set(bodies), todo = [...picked];
  while (todo.length) {
    const id = todo.shift()!;
    left.delete(id);
    out.lost.add(id);
    const st = [...cuts].reverse().find((c) => !out.undone.has(c.id) && of(c, id));
    if (!st) continue;
    if ([...left].some((b) => of(st, b))) out.gone.set(st.id, [...(out.gone.get(st.id) ?? String(st.params.gone ?? "").split(",").filter(Boolean)), id]);
    else { // (none of its pieces is left)
      out.undone.add(st.id);
      out.gone.delete(st.id);
      todo.push(String(st.params.fbody));
    }
  }
  return out;
}

/** Every relation and operation that applies to the selection, relations first, in the order of the table. */
export function actionsFor(scene: Scene, selection0: readonly Ref[]): Action[] {
  // an edge of the body that lies where a sketch part was is that sketch part: the sketch belongs to the body but is still a regular sketch (`in_210`); a change it cannot take is refused and flashes
  // (`dec_normal_cad_sketches` stage 4, `in_1963`: only when everything selected is of one sketch, which is then what is changed. An edge selected with a drawing of another sketch, or with an edge of another body, stays
  // the edge: the relation is a reference to the body, which the drawing follows and which never holds the body.)
  const sources = selection0.map((r) => sketchOfEdge(scene, r)?.ref ?? null);
  const sketchKey = (r: Ref): string => { const p = scene.parts[r]; return p?.sketch ?? `plane:${p && "plane" in p ? p.plane ?? "" : ""}`; };
  // (a part of the world, an axis or the origin, is of no sketch and of every one)
  const keys = new Set(selection0.filter((r) => scene.parts[r]?.origin !== "world" && !r.startsWith("w/")).map((r) => selection0.indexOf(r)).map((i) => [selection0[i]!, i] as const).map(([r, i]) => (sources[i] ? sketchKey(sources[i]!) : scene.parts[r]?.origin === "drawn" && scene.parts[r]?.kind !== "plane" ? sketchKey(r) : `other:${r}`)));
  const oneSketch = keys.size <= 1;
  const selection = [...new Set(selection0.map((r, i) => (oneSketch ? sources[i] ?? r : r)))]; // (the two ends of one extrusion are one sketch part)
  const get = lookup(scene);
  const sel = ordered(selection, get).filter((r) => get(r));
  if (!sel.length) return [];
  const sketchPlane = planeOfParts(get, sel);
  const kinds = sel.map((r) => relationKind(get, r, sketchPlane)); // (a circular edge of a body counts as a circle: an anchor, `in_308`)
  const ctx: Ctx = { scene, get, parts: sel };
  const out: Action[] = [];
  const movable = sel.some((r) => get(r)?.movable);

  for (const row of ROWS) {
    if (row.pair.length !== sel.length) continue;
    if (!(same(row.pair, kinds) || (row.anyOrder && same(row.pair, [...kinds].reverse())))) continue;
    if (row.hidden?.(ctx, sel)) continue;
    const why = !movable ? REFERENCES_ONLY : (row.unavailable?.(ctx, sel) ?? null);
    const dimensional = !!row.measure;
    out.push({
      id: row.id,
      label: row.label,
      group: "relation",
      dimensional,
      unit: row.unit ?? null,
      parts: sel,
      enabled: why === null,
      why,
      measure: () => row.measure?.(ctx, sel) ?? null,
      spot: () => row.spot?.(ctx, sel) ?? null,
      run: (value) => {
        const v = value ?? row.measure?.(ctx, sel) ?? undefined;
        // a number typed for a part that already holds this dimension changes that dimension (the Dimension item locks the measure at once, and the number typed next is its new value, not a second constraint that the first refuses, `sketch-dimension-type-refused`, `in_2586`)
        const had = dimensional && value !== undefined && v !== undefined ? scene.relations.find((r) => r.kind === row.id && r.value !== undefined && r.parts.length === sel.length && sel.every((q) => r.parts.includes(q))) : undefined;
        if (had && v !== undefined) return { type: "setRelationValue", id: had.id, value: v, locked: true };
        const rel: Relation = {
          id: nextId(scene, "r"),
          kind: row.id,
          parts: sel,
          ...(dimensional ? { value: v, locked: true } : {}),
          ...(row.params ? { params: row.params(ctx, sel) } : {}),
        };
        // the radius of an arc of a sketch that was cut from a circle: its ends (and the lines' ends that sit there) go to the new radius first, or the extrusion would lose its sides (`in_210`)
        const moves = row.id === "radius" && v !== undefined && v > 0 && scene.parts[sel[0]!]?.kind === "line" ? arcRadiusCommand(scene, sel[0]!, v) : null;
        return moves ? { type: "batch", commands: [moves, { type: "addRelation", relation: rel }] } : { type: "addRelation", relation: rel };
      },
    });
  }

  // Collinear (`in_2110`, `in_2116`): two straight lines on one line. It is not a relation of its own: it makes the two that say so, Parallel and one end of the first On the second, so a saved file and the solver
  // know nothing new. Offered where Parallel is, for two straight lines.
  const par = out.find((x) => x.id === "parallel" && x.group === "relation");
  const straight = sel.length === 2 && sel.every((r) => { const l = get(r); return l?.kind === "line" && !l.center; });
  if (par && straight) {
    const [first, second] = [get(sel[0]!), sel[1]!];
    const end = first?.kind === "line" ? first.a : null;
    if (end) out.push({
      id: "collinear", label: "Collinear", group: "relation", dimensional: false, unit: null, parts: sel, enabled: par.enabled, why: par.why,
      measure: () => null, spot: () => null,
      run: () => ({ type: "batch", commands: [
        { type: "addRelation", relation: { id: formatId("r", scene.counter + 1), kind: "parallel", parts: sel } },
        { type: "addRelation", relation: { id: formatId("r", scene.counter + 2), kind: "onLine", parts: [end, second] } },
      ] }),
    });
  }

  // two faces of two bodies: they can be mated, the first one's body is moved to the second (`in_314`); flush has a gap that can be typed (`in_317`)
  const asFaces = selection0.length === 2 ? selection0.map((r) => faceOfEdge(scene, r)) : null; // (the edges as picked, not as the sketches they lie on)
  const msel = asFaces && asFaces.some((r, i) => r !== selection0[i]) ? asFaces : sel;
  if (msel.length === 2) {
    // (a circular edge of a body, a hole's rim or a pin's end, stands for its round face: two of them can be mated like the faces, `in_1045`)
    // a face of a body and a world plane (`in_977`): the face is mated with the plane, which stands still (parallel to the world's X, Y or Z plane, flush on it, an axis along its normal, a cylinder resting on it)
    const wi = msel.findIndex((r) => isWorldPlane(scene, r));
    const world = wi >= 0 && msel.some((r) => isFlatBodyFace(get, [r]) || isRoundBodyFace(get, [r]));
    const pair: [Ref, Ref] = world ? (wi === 1 ? [msel[0]!, msel[1]!] : [msel[1]!, msel[0]!]) : [msel[0]!, msel[1]!];
    const kinds: [MateMode, string, "mm" | "deg" | null][] = [
      ["flush", "Mate: flush faces", "mm"], ["parallel", "Mate: parallel faces", "mm"], ["perpendicular", "Mate: perpendicular faces", null], ["angle", "Mate: angle between faces", "deg"],
      ["coaxial", "Mate: coaxial", "mm"], ["parallelAxes", "Mate: parallel axes", null], ["perpendicularAxes", "Mate: perpendicular axes", null], ["angleAxes", "Mate: angle between axes", "deg"], ["axisToFace", "Mate: axis perpendicular to a face", null], ["tangent", "Mate: tangent", null],
    ];
    for (const [mode, label, unit] of kinds) {
      if (world && mode === "coaxial") continue; // (a round face has no axis of its own to put in a plane)
      const why = whyNotMate(scene, mode, pair[0], pair[1]);
      if (why && (world ? (isFlatMode(mode) ? !isFlatBodyFace(get, [pair[0]]) : mode === "tangent" ? !(isRoundBodyFace(get, [pair[0]]) || isBallOrCone(get, [pair[0]])) : !isRoundBodyFace(get, [pair[0]])) : mode === "tangent" ? !(isRoundBodyFace(get, [msel[0]!]) || isRoundBodyFace(get, [msel[1]!]) || isBallOrCone(get, [msel[0]!]) || isBallOrCone(get, [msel[1]!])) : mode === "axisToFace" ? !(isFlatBodyFace(get, [msel[0]!]) !== isFlatBodyFace(get, [msel[1]!]) || (isRoundBodyFace(get, [msel[0]!]) !== isRoundBodyFace(get, [msel[1]!]))) : isFlatMode(mode) ? !isFlatBodyFace(get, msel) : !isRoundBodyFace(get, msel))) continue; // (not this kind of faces: no row for it)
      const [fa, fb] = [featureOf(scene, pair[0], mode), featureOf(scene, pair[1], mode)];
      const degrees = unit === "deg";
      // what the faces leave now, as the number it would be typed as: the gap between flush faces, the distance between parallel faces, the distance between axes, the angle (`in_317`..`in_319`); the tape measure shows them (`in_338`)
      const measureNow = (): number | null => {
        if (!fa || !fb || unit === null) return null;
        const w = sub(fa.point, fb.point);
        const r = (x: number) => Math.round(x * 1e6) / 1e6;
        if (degrees) { const c = Math.abs(dot(fa.dir, fb.dir)) / (Math.hypot(...fa.dir) * Math.hypot(...fb.dir)); return Math.round(((Math.acos(Math.min(1, c)) * 180) / Math.PI) * 1e4) / 1e4; }
        if (mode === "flush") return r(dot(w, fb.dir));
        if (mode === "parallel") return r(Math.abs(dot(w, fb.dir)));
        const along = dot(w, fb.dir); // coaxial: how far the first axis is from the other's line
        return r(Math.hypot(w[0] - fb.dir[0] * along, w[1] - fb.dir[1] * along, w[2] - fb.dir[2] * along));
      };
      out.push({
        // (no number to type here: a mate is made at what the faces are, and its number is changed on its bubble, `in_338`)
        id: `mate:${mode}`, label, group: "relation", dimensional: false, unit: null, parts: [...sel], enabled: why === null, why,
        measure: measureNow,
        spot: () => faceMiddle(scene, pair[0]),
        run: (value?: number): Command => {
          const implied = impliedMate(scene, mode, pair[0], pair[1]); // (a sketch constraint that already makes it true: said, not made twice, `in_1111`)
          if (implied.length) return { type: "held", ids: implied };
          const again = fa && fb ? existingMate(scene, mode, fa.body, fb.body, [fa, fb], true) ?? undefined : undefined; // (a mate made again of the same face of the body that moves replaces the one there; of another face it is another, `dec_body_alignment`)
          const amount = unit === null ? 0 : degrees ? Math.min(180, Math.max(0, value ?? measureNow() ?? 0)) : Math.max(0, value ?? 0);
          const r = mateCommand(scene, mode, pair[0], pair[1], amount, again, mode !== "parallel" || value !== undefined, true); // (parallel faces are only turned unless a distance is typed)
          return "command" in r ? r.command : refusal(scene, r, () => mateCommand(scene, mode, pair[0], pair[1], amount, again, mode !== "parallel" || value !== undefined, true, true));
        },
      });
    }
  }

  // a corner, a straight edge or a flat face of a body kept on one of another body, or of the world (`dec_body_alignment` stage 4, `in_2662`): the locks of the table of alignments, as mates of points, lines
  // and planes. The first selected is of the body that moves (`in_229`); a part of the world is always the other. A row only for two parts of the kinds the mate is for, of two bodies: what was offered for
  // parts of one body is as it was.
  if (selection0.length === 2) {
    const first = scene.parts[selection0[0]!]?.origin === "world" && scene.parts[selection0[1]!]?.origin !== "world" ? 1 : 0;
    const pair: [Ref, Ref] = [selection0[first]!, selection0[1 - first]!];
    for (const [mode] of PART_MATES) { const row = partMateAction(scene, mode, pair); if (row) out.push(row); }
  }

  // one face or axis of a body made level or upright (`in_976`): a mate with the world, the face turned against the plane across the world's up direction (a flat face level: its normal along it; upright: at a right angle to it; an axis the other way round)
  if (sel.length === 1 && (isFlatBodyFace(get, sel) || isRoundBodyFace(get, sel))) {
    const flat = isFlatBodyFace(get, sel);
    const world = worldRef("XY");
    for (const [id, label, flatMode, roundMode] of [["horizontal", "Horizontal", "parallel", "perpendicularAxes"], ["vertical", "Vertical", "perpendicular", "parallelAxes"]] as const) {
      const mode: MateMode = flat ? flatMode : roundMode;
      const fa = featureOf(scene, sel[0]!, mode);
      const why = whyNotMate(scene, mode, sel[0]!, world);
      out.push({
        id: `mate:${id}`, label, group: "relation", dimensional: false, unit: null, parts: [...sel], enabled: why === null, why,
        measure: () => null, spot: () => faceMiddle(scene, sel[0]!),
        run: (): Command => {
          const again = fa ? existingMate(scene, mode, fa.body, world) ?? undefined : undefined;
          const r = mateCommand(scene, mode, sel[0]!, world, 0, again, false, true);
          return "command" in r ? r.command : refusal(scene, r, () => mateCommand(scene, mode, sel[0]!, world, 0, again, false, true, true));
        },
      });
    }
  }

  // a body that is the first of a true coaxial mate (a pin in a hole) is free to turn about the shared axis and to slide along it: a pivot and a slider (`in_321`)
  if (sel.length === 1 && get(sel[0]!)?.kind === "body") {
    const mate = mateStatus(scene).find((m) => m.state === "ok" && m.mode === "coaxial" && m.mover?.body === sel[0]);
    if (mate) {
      for (const [kind, label, unit] of [["turn", "Turn about the mate's axis", "deg"], ["slide", "Slide along the mate's axis", "mm"]] as const) {
        out.push({ id: `joint:${kind}`, label, group: "operation", dimensional: true, unit, parts: [...sel], enabled: true, why: null, measure: () => 0, spot: () => faceMiddle(scene, mate.mover!.ref), run: (value?: number): Command => driveCommand(scene, mate.id, kind, hardDrive(scene, mate.id, kind, value ?? 0).amount) ?? { type: "batch", commands: [] } });
        const j = jointOf(scene, mate.id)![kind];
        const unitText = unit === "deg" ? "°" : " mm";
        for (const side of ["Min", "Max"] as const) { // the limits: where the joint stops (`in_322`); a limit typed in is where it is to stop, in the joint's own count from where the mate was made
          const set = side === "Min" ? j.min : j.max;
          out.push({ id: `joint:${kind}${side}`, label: `${kind === "turn" ? (side === "Min" ? "Turn: lowest stop" : "Turn: highest stop") : side === "Min" ? "Slide: lowest stop" : "Slide: highest stop"} (${set !== undefined ? `now ${j.now}${unitText}, stop at ${set}${unitText}` : `now ${j.now}${unitText}, none`})`, group: "operation", dimensional: true, unit, parts: [...sel], enabled: true, why: null, measure: () => set ?? j.now, spot: () => faceMiddle(scene, mate.mover!.ref), run: (value?: number): Command => limitCommand(scene, mate.id, kind, side, value ?? 0) ?? { type: "batch", commands: [] } });
        }
        if (j.min !== undefined || j.max !== undefined) out.push({ id: `joint:${kind}Free`, label: kind === "turn" ? "Turn: take the stops away" : "Slide: take the stops away", group: "operation", dimensional: false, unit: null, parts: [...sel], enabled: true, why: null, measure: () => null, spot: () => null, run: (): Command => unlimitCommand(scene, mate.id, kind) ?? { type: "batch", commands: [] } });
      }
    }
  }

  // a body mated flat onto another, by that mate alone, spins about the face's normal and slides either way across it (`in_3488`)
  if (sel.length === 1 && get(sel[0]!)?.kind === "body" && !mateStatus(scene).some((m) => m.state === "ok" && m.mode === "coaxial" && m.mover?.body === sel[0])) {
    const mate = flatMateOfBody(scene, sel[0]!);
    if (mate) {
      const along = { X: "Slide on the mated face along X", Y: "Slide on the mated face along Y", Z: "Slide on the mated face along Z" } as const;
      const { names } = flatAxes(mate.other!.dir);
      for (const [kind, label, unit] of [["turn", "Turn about the mate's axis", "deg"], ["slide", along[names[0]], "mm"], ["slide2", along[names[1]], "mm"]] as const) {
        out.push({ id: `joint:${kind}`, label, group: "operation", dimensional: true, unit, parts: [...sel], enabled: true, why: null, measure: () => 0, spot: () => faceMiddle(scene, mate.mover!.ref), run: (value?: number): Command => driveCommand(scene, mate.id, kind, hardDrive(scene, mate.id, kind, value ?? 0).amount) ?? { type: "batch", commands: [] } });
      }
    }
  }

  // a gear that keeps its numbers goes as a whole, with its record (`gearscene.ts`)
  const gears = sel.flatMap((r) => { const g = gearOfPart(scene, r); return g ? [g] : []; });
  const sets = [...new Set(gears.flatMap((g) => { const p = planetaryOfGear(scene, g.id); return p ? [p.id] : []; }))]; // (a gear of a planetary set takes the whole set with it, `dec_planetary_gears`)
  const gearIds = [...new Set(gears.filter((g) => !planetaryOfGear(scene, g.id)).map((g) => g.id))];
  if (gearIds.length || sets.length) {
    out.push({
      id: "delete", label: "Delete", group: "operation", dimensional: false, unit: null, parts: [...sel],
      enabled: true, why: null, measure: () => null, spot: () => null,
      run: (): Command => ({ type: "batch", commands: [...sets.map((id): Command => ({ type: "deletePlanetary", id })), ...gearIds.map((id): Command => ({ type: "deleteGear", id }))] }),
    });
  }
  // delete: drawn parts (a closed figure goes with its corners, so nothing is left behind), or the whole body (one step, so it undoes)
  const whole = sel.filter((r) => get(r)?.kind === "body");
  if (whole.length) {
    // a body that other bodies were repeated from (a copy pasted, a linear or circular repeat) cannot go while its copies stay: they are made from it and would be left without anything to be made from (`in_2578`, `bodies-03`)
    const wholeIds = new Set(whole.map((r) => (get(r) as { id?: string }).id).filter((x): x is string => !!x));
    const allBodies = Object.values(scene.parts).filter((q) => q.kind === "body");
    const isCopyOf = (st: Scene["steps"][number], id: string): boolean => id === `x_${st.id}` || id.startsWith(`x_${st.id}.`); // (the bodies a repeat made are named after its step)
    const copiedFrom = scene.steps.find((st) => st.type === "pattern" && !st.params.feature /* (a repeat of one feature made no copy of the body, `dec_feature_feature_repeat`) */ && st.parts.some((r) => r.startsWith("b/") && (r.split("/")[1] === "body" || wholeIds.has(r.split("/")[1]!))) && [...wholeIds].some((id) => !isCopyOf(st, id))); // ("body" is how a step names the one body there was when it was made)
    // the copies of an Independent repeat are made by one step (`x_<step>.<k>`, `in_2685`): the step goes when all of its copies go; one of them alone has no step to take out, and Delete made an empty change that did nothing,
    // said nothing and was recorded each time (`in_2689`, `multi-independent-repeat-copy-cannot-be-deleted`). It is said why instead.
    // (the first copy is named `x_<step>` with no number, `bodies.mjs`: it is one of them too. Alone it was not refused, and Delete took the step and so every copy with it, review of `in_2689`)
    const manyOf = (id: string): Scene["steps"][number] | undefined => { const m = /^x_(.+)\.\d+$/.exec(id); return scene.steps.find((st) => (`x_${st.id}` === id || st.id === m?.[1]) && st.type === "import" && st.params.places !== undefined); };
    const allGo = (st: Scene["steps"][number]): boolean => allBodies.every((q) => { const id = (q as { id?: string }).id ?? ""; return !isCopyOf(st, id) || wholeIds.has(id); });
    const lone = [...wholeIds].map(manyOf).find((st) => !!st && !allGo(st));
    const blocked = copiedFrom && wholeIds.size > 0 && wholeIds.size < allBodies.length ? `its copies (the step "${stepLabel(copiedFrom)}" in History) follow it (they are linked): delete the copies too, take that step out in History first, or repeat as Independent copies, which can stay when the original goes`
      : lone ? "this copy was made together with the others of its repeat, in one step: one of them cannot be deleted on its own yet. Select all the copies of that repeat to delete them together (Shift + click), or hide this one in History, Bodies" : null;
    const pushDelete = (whole: Ref[], id: string, label: string, enabled: boolean, why: string | null) => out.push({
      id, label, group: "operation", dimensional: false, unit: null, parts: whole,
      enabled, why, measure: () => null, spot: () => null,
      run: (): Command => {
        // the body is gone, and so are the steps that made it (they would make a body that is deleted again at once). The sketches they used are the person's drawing: they stay, and are shown again (`dec_sketch_follows_body`)
        // with several bodies only the selected ones go: the step that made each (named in its id, `x_<step>`) and the steps that were made on it alone (`in_291`: deleting one cylinder took the other too)
        const all = Object.values(scene.parts).filter((q) => q.kind === "body");
        const named = new Set(whole.map((r) => (get(r) as { id?: string }).id).filter((x): x is string => !!x));
        const some = all.length > 1 && named.size > 0 && named.size < all.length;
        const cuts = some ? piecesToDrop(scene.steps, all.map((q) => (q as { id?: string }).id ?? ""), named) : NO_PIECES;
        // the bodies whose own steps go with them: a piece of a cut that stays is only left out of the cut, though it may carry the name of the body cut
        const ids = some ? new Set([...cuts.lost].filter((id) => !scene.steps.some((st) => st.type === "split" && Number(st.params.inplace) === 1 && !cuts.undone.has(st.id) && st.params.fbody === id))) : named;
        const mine = (st: Scene["steps"][number]): boolean => !some || [...ids].some((id) => st.id === id.replace(/^x_/, "") || st.params.body === id || manyOf(id) === st); // (the one step of the copies of an Independent repeat, all of them selected)
        // the cuts that were made only in the bodies that go are taken out with them: they have nothing left to cut (`in_436`); a cut that also took material from another body stays
        const onlyHere = (st: Scene["steps"][number]): boolean => { const into = scene.cutOf?.[st.id]; return !!into && into.length > 0 && into.every((b) => ids.has(b)); };
        // a body that was kept as the tool of a subtraction or intersection and is deleted leaves the cut it made (the combine drops it, its own steps stay); one that was the body cut loses the combine too (it has nothing to work on)
        // (kept: by the step's `keep` of an older file, every tool; or one by one, as its bubble was turned to plus, the first body of an intersection too, `in_2705`, `keptBodies`)
        // (the body cut is the one the result is named after, `resultBody`: the first of the step, but of an Intersect with bodies kept by name the first that is not kept. Taken as the first always, deleting
        // the overlap of an Intersect whose first body was kept left the step naming a body that was gone, review of `in_2705`. A step whose kept bodies are all deleted since, `drop`, is looked at too.)
        const combines = scene.steps.filter((st) => st.type === "combine" && (st.params.mode === "subtract" || st.params.mode === "intersect" || st.params.mode === "marks") && (keptBodies(st).length > 0 || !!st.params.drop));
        const dropped = new Map<string, string[]>(); // combine step id -> the tools deleted
        const lostCombines = new Set<string>();
        for (const c of combines) {
          const kept = keptBodies(c);
          const stays = resultBody(c);
          if (stays && ids.has(stays) && !kept.includes(stays)) lostCombines.add(c.id);
          else { const gone2 = kept.filter((n) => ids.has(n)); if (gone2.length) dropped.set(c.id, gone2); }
        }
        // a part a region combine made has no step of its own: it is taken out of the combine (`in_1320`: it could not be deleted)
        const skips = new Map<string, number[]>();
        for (const id of ids) {
          const m = /^x_(.+?)(?:\.(\d+))?$/.exec(id);
          const c = m && scene.steps.find((st) => st.id === m[1] && st.type === "combine" && (st.params.mode === "regions" || (st.params.mode === "marks" && Number(st.params.split) === 1)));
          if (c) skips.set(c.id, [...(skips.get(c.id) ?? []), Number(m![2] ?? 0)]);
        }
        const keptTools = new Set([...dropped.values()].flat()); // (their steps stay: the cut they made is made by them)
        const steps = scene.steps.filter((st) => {
          if (skips.has(st.id)) return false;
          if (cuts.undone.has(st.id)) return true; // (every piece of this cut goes: the cut with them)
          if (st.type === "split" && Number(st.params.inplace) === 1 && some) return false; // (a piece named after the cut is not the whole cut)
          if (lostCombines.has(st.id)) return true;
          if ([...keptTools].some((id) => st.id === id.replace(/^x_/, "") || st.params.body === id)) return false;
          return mine(st) || (st.params.mode === "cut" && onlyHere(st));
        });
        const inUse = new Set(scene.steps.filter((st) => !steps.includes(st)).flatMap((st) => sketchesOfStep(scene, st)));
        const freedSketches = [...new Set(steps.flatMap((st) => sketchesOfStep(scene, st)))].filter((k) => !inUse.has(k)); // (a sketch another body is made from stays as it was)
        // the planes drawn on a face of a body that goes stay where they are, free: the sketch on them stays (`in_2399`)
        const freed = Object.values(scene.parts).filter((q) => q.kind === "plane" && q.origin === "drawn" && !!q.onBody && !!q.body && ids.has(q.body)).map((q) => q.ref);
        const mates = scene.relations.filter((r) => r.kind === "mate" && r.parts.some((q) => whole.includes(q))).map((r): Command => ({ type: "removeRelation", id: r.id })); // (a mate of a body that is deleted goes with it, `in_315`)
        const drops = [...dropped].map(([id, tools]): Command => ({ type: "setStepParams", id, params: { drop: [...String(scene.steps.find((x) => x.id === id)?.params.drop ?? "").split(",").filter(Boolean), ...tools].join(",") } }));
        const skipCmds = [...skips].map(([id, n]): Command => ({ type: "setStepParams", id, params: { skip: [...new Set([...String(scene.steps.find((x) => x.id === id)?.params.skip ?? "").split(",").filter(Boolean).map(Number), ...n])].sort((a, b) => a - b).join(",") } }));
        const gones = [...cuts.gone].filter(([id]) => !steps.some((st) => st.id === id)).map(([id, names]): Command => ({ type: "setStepParams", id, params: { gone: names.join(",") } }));
        return { type: "batch", commands: [...mates, ...drops, ...skipCmds, ...gones, ...[...steps].reverse().map((st): Command => ({ type: "removeStep", id: st.id })), ...(freedSketches.length ? [{ type: "sketchEyes", set: Object.fromEntries(freedSketches.map((k) => [k, null])) } as Command] : []), ...(freed.length ? [{ type: "freePlanes", refs: freed } as Command] : [])] };
      },
    });
    pushDelete(whole, "delete", "Delete", !blocked, blocked);
    if (blocked && copiedFrom) { // (the copies can go with it, `in_2686`)
      const withCopies = [...new Set([...whole, ...allBodies.filter((q) => isCopyOf(copiedFrom, (q as { id?: string }).id ?? "")).map((q) => q.ref)])];
      pushDelete(withCopies, "delete-copies", "Delete with its copies", true, null);
    }
  } else {
    // the lines of a reference projection are the projection's, not drawn, and cannot be deleted one by one: Delete on any of them takes the whole projection away (`dec_feature_project_edges`); refused, with the
    // reason, while a constraint, a dimension or a line of the drawing is made from them
    const projections = new Set<string>();
    if (!sel.some((r) => get(r)?.movable)) for (const r of sel) { const pr = projectionOfPart(scene, r); if (pr) projections.add(pr.id); }
    if (projections.size && sel.every((r) => !!projectionOfPart(scene, r))) {
      const refused = [...projections].map((id) => deleteProjection(scene, id)).find((r) => !r.ok);
      out.push({
        id: "delete", label: "Delete projection", group: "operation", dimensional: false, unit: null, parts: [...sel],
        enabled: !refused, why: refused && !refused.ok ? refused.error : null, measure: () => null, spot: () => null,
        run: (): Command => ({ type: "batch", commands: [...projections].map((id): Command => ({ type: "deleteProjection", id })) }),
      });
    }
    // the lines of a text are the text's, made from its words, and cannot be deleted one by one: Delete on any of them, or on the figures of its letters, takes the whole text away (`dec_feature_text`); refused, with
    // the reason, while a step, a constraint or a line of the drawing is made from it
    const text = textDelete(scene, sel); // (the figures of its letters are selected after it is placed: they are the text too)
    if (text) {
      out.push({
        id: "delete", label: "Delete text", group: "operation", dimensional: false, unit: null, parts: [...sel],
        enabled: !text.why, why: text.why, measure: () => null, spot: () => null,
        run: (): Command => text.command,
      });
    }
    // the copies of a mirror follow the original and cannot be drawn on, but they can be deleted: the mirror goes (it is broken, its copies being ordinary until they are deleted), the original stays (`in_1306`)
    const mirrors = new Map<string, Ref[]>();
    if (!sel.some((r) => get(r)?.movable)) for (const r of sel) { const m = mirrorOfCopy(scene, r); if (m) mirrors.set(m.id, m.made); }
    if (mirrors.size && sel.every((r) => [...mirrors.values()].some((made) => made.includes(r)))) {
      out.push({
        id: "delete", label: "Delete", group: "operation", dimensional: false, unit: null, parts: [...sel],
        enabled: true, why: null, measure: () => null, spot: () => null,
        run: (): Command => ({ type: "batch", commands: [...[...mirrors.keys()].map((id): Command => ({ type: "breakPattern", id })), { type: "deleteParts", refs: [...mirrors.values()].flat() }] }),
      });
    }
    const drawn = text ? [] : sel.filter((r) => get(r)?.movable);
    const picked = new Set<Ref>(drawn);
    // a whole surface of a sketch cut by crossing curves (`in_285`): its own edges are trimmed off, the edges another surface shares stay; the circles and lines it was cut from remain as far as they are not its own
    const surfaces = drawn.filter((r) => { const p = get(r); return p?.kind === "face" && !!p.pieces; });
    if (surfaces.length) {
      const blocked = surfaces.length > 1 || drawn.length > surfaces.length ? "delete one surface at a time, with nothing else selected" : whyNotDeleteSurface(scene, surfaces[0]!);
      out.push({
        id: "delete", label: "Delete", group: "operation", dimensional: false, unit: null, parts: drawn,
        enabled: !blocked, why: blocked, measure: () => null, spot: () => null,
        run: (): Command => { const r = deleteSurface(scene, surfaces[0]!); return "command" in r ? r.command : { type: "batch", commands: [] }; },
      });
    }
    const used = (corner: Ref) => Object.values(scene.parts).some((q) => !picked.has(q.ref) && ((q.kind === "circle" && q.center === corner) || (q.kind === "line" && !q.derived && (q.a === corner || q.b === corner || q.center === corner)))); // another part still stands on this corner (a piece cut from a line, `derived`, is not another part: it goes with the line it was cut from)
    const targets = surfaces.length ? [] : drawn.flatMap((r): Ref[] => {
      const p = get(r);
      if (p?.kind === "face") return [...p.corners, ...p.loop.flatMap((l) => { const x = get(l); return x?.kind === "line" && x.center ? [x.center] : []; })]; // a face's corners (a disk's centre, the centres of its arcs): everything built on them goes too
      // a circle or a line goes with its points, unless something else stands on them: no point is left behind to snap to or suggest constraints to. (The command layer keeps that rule for every way parts go, `strandedCorners` in `commands.ts`; the points are listed here only so that a move, turn or scale step that names one goes with it, below.)
      const own = p?.kind === "circle" ? [p.center] : p?.kind === "line" ? [p.a, p.b, ...(p.center ? [p.center] : [])] : [];
      return [r, ...own.filter((c) => get(c)?.movable && !used(c))];
    });
    if (targets.length) {
      out.push({
        id: "delete", label: "Delete", group: "operation", dimensional: false, unit: null, parts: drawn,
        enabled: true, why: null, measure: () => null, spot: () => null,
        // a move, turn or scale step that was made on what is deleted goes with it (it has nothing left to work on, and would stay in the history naming parts that are gone); every other step stays and is reported broken (`in_251`), so a revolve, loft or sweep whose line was deleted keeps its numbers and can be mended
        run: (): Command => {
          const gone = new Set<Ref>(targets);
          const orphans = scene.steps.filter((st) => (st.type === "move" || st.type === "rotate" || st.type === "scale") && st.parts.some((q) => gone.has(q)));
          return orphans.length ? { type: "batch", commands: [...[...orphans].reverse().map((st): Command => ({ type: "removeStep", id: st.id })), { type: "deleteParts", refs: targets }] } : { type: "deleteParts", refs: targets };
        },
      });
    }
  }
  return out;
}

export const dimensionalFor = (scene: Scene, selection: readonly Ref[]): Action | null => actionsFor(scene, selection).find((a) => a.dimensional) ?? null;

/** The number a selection offers to be typed over: the first dimension that can be set, but for an arc its radius before the length of its chord (an arc of a sketch, or an edge of the body that lies on one: `in_210`). */
export function measureAction(actions: readonly Action[], pick: (a: Action) => boolean): Action | undefined {
  const r = actions.find((a) => a.id === "radius" && a.dimensional && pick(a));
  return r ?? actions.find((a) => a.dimensional && pick(a));
}
