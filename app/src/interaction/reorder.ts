// Moving a step to another place in the History list (`dec_feature_history_rows`, `in_2705`: "ordinary drag for reorder"): which steps a dragged row takes with it, where they may be put, why not when they
// may not, the command that does it and what is said. One answer for the row while it is dragged (the line and the reason under it) and for the drop. Pure: the scene in, facts and a command out.
//
// Where the order lives: in the scene's list of steps (`Scene.steps`), which is what the graph for the kernel is built from, top to bottom (`compiler/graph.ts`), and what the History list shows. A move is one
// command (`moveSteps`) added to the list of commands like any other, so one undo takes it back, redo does it again, and it is saved with the file as every command is. The commands themselves are not put in
// another order: the list of commands is what was done, and a move is a thing that was done.
//
// What a move may not do is judged here, before it is made, from what the model itself writes down:
//  - a step that works on a body by its name (`params.body`, a ref `b/x_<step>...`) needs the step that made the body;
//  - a step made from a sketch on a face of a body needs the step that made that face (the face's lasting name, `<op>:<role>`, begins with the step's own, `dec_stable_reference_mechanism`) or that body;
//  - a step that names a face or an edge by its lasting name (a pull's `fname`, a fillet's or chamfer's `enames`) needs the steps those names begin with: "the step it edits";
//  - a step that only works on what is there (a cut, a fillet, a pull, a move, a repeat...) needs some step before it that makes a body.
//  - a step made from a sketch that acts on the body as it stood at its place in the list (an extrusion, a revolve, a loft or a sweep that cuts, `mode: "cut"`, or was joined, `mode: "add"`, or has not said
//    yet and is judged by the kernel each time) and a step that adds material (any of those that is not a cut, a file brought in) do not change places. A sketch on a world plane names no step, so the names
//    above do not hold the two together: the boss put before the block it stands on was made first, and the block, which stands apart, became a second body over it, with no step failing and nothing said
//    (after review). Steps that stand apart (`mode: "new"`) change places freely, with each other and with the first step of the list, which says nothing of its own (it had nothing to cut or join): whichever
//    comes first makes the first body and the other stands apart from it either way. So that this stays so, a first step that says nothing and is no longer first after the move is made to say that it
//    stands apart, in the same command as the move (`apart`): left unsaid, the kernel would judge it at its new place, and a block could come out as a cut of the body now before it.
//  - a move that changes places with a step whose kept figure (an unlinked extrusion's, `params.frozen`) is on a face of the body it moves carries that figure, in the same command (`carried`, `in_2991`
//    row 12); a turn or a scale and such a step do not change places, because the point a turn is about is the kernel's to say at the turn's place in the list.
// A sketch is not a step and has no place of its own in the order (its row stands before the first step made from it, wherever that step goes), so a step cannot be put before its sketch.
// What cannot be told from the model's own records is not refused: a later step that then cannot be made is kept, red, with why, as after any change (`dec_history_navigation`, `dec_insert_step`).
import { withoutSides } from "../shared/pieceside.mjs";
import type { Ref } from "../shared/ref.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { figureRefs, usesFigures, isSuppressed, frozenOf } from "../operation/scene.ts";
import { motionOf, takenByDrag } from "../operation/frames.ts";
import type { Command } from "../operation/commands.ts";
import { movedSteps } from "../operation/commands.ts";
import { bodiesOfSelection } from "./objects.ts";
import { stepOfBody, cutHead, cutLabel } from "./panels.ts";
import { isExplosionStep } from "../operation/explosion.ts";

/** The words of a dragged row and of the messages, in one place. */
export const REORDER_WORDS = {
  row: "Drag to move this step to another place in the list",
  rowTouch: "Press and hold, then drag, to move this step to another place in the list",
  notAtEnd: "go to the last step first: a step is moved in the whole list, not at an earlier step",
  busy: "finish or close what is open first, then move the step",
  apart: "the steps of this gear, cam or planetary set do not stand together in the list, so they cannot be moved as one",
  inside: "the steps of a gear, a cam or a planetary set stay together: put it before or after them",
  nothing: "there is no such step to move",
  explosion: "a step is not moved past an Explode or a Reassemble: the bodies stood elsewhere there",
} as const;

/** Why one step needs another to come before it. */
type Need = "body" | "sketch" | "part";
const NEED_WORDS: Record<Need, { it: string; that: string }> = {
  body: { it: "it works on the body that step makes", that: "that step works on the body this one makes" },
  sketch: { it: "its sketch is on a face that step makes", that: "that step's sketch is on a face this one makes" },
  part: { it: "it works on a face or an edge that step makes", that: "that step works on a face or an edge this one makes" },
};

const nameOf = (scene: Scene, st: Step): string => scene.names?.[cutHead(scene, st.id)] ?? cutLabel(scene, st); // (as the row names it)

/**
 * What a step is one of, when it is one of several that are made and remade together: the gear or the cam it belongs to (`params.gear`), or the planetary set that gear is one of, or whose carrier or housing
 * the step makes (`params.planetary`). Null for a step that stands by itself.
 */
export function groupOf(scene: Scene, st: Step): string | null {
  if (typeof st.params.fcut === "string") return `c:${st.params.fcut}`; // (the steps of one Cut of the Fastener tool are one row, and move as one)
  if (typeof st.params.planetary === "string") return `q:${st.params.planetary}`;
  const gear = typeof st.params.gear === "string" ? st.params.gear : null;
  if (gear === null) return null;
  const set = scene.planetaries?.find((p) => p.sunId === gear || p.ringId === gear || p.planetIds.includes(gear));
  return set ? `q:${set.id}` : `g:${gear}`;
}

/**
 * The steps that move when the row of step `id` is dragged: the step itself, or all the steps of the gear, cam or planetary set it is one of, in the order of the list. A set whose steps do not stand together
 * in the list (something was put between them) is not moved at all, and why is said (`in_2705` task: "as their group or not at all").
 */
export function moveBlock(scene: Scene, id: string): { ok: true; ids: string[] } | { ok: false; why: string } {
  const st = scene.steps.find((x) => x.id === id);
  if (!st) return { ok: false, why: REORDER_WORDS.nothing };
  const g = groupOf(scene, st);
  if (g === null) return { ok: true, ids: [id] };
  const at = scene.steps.flatMap((x, i) => (groupOf(scene, x) === g ? [i] : []));
  if (at[at.length - 1]! - at[0]! + 1 !== at.length) return { ok: false, why: REORDER_WORDS.apart };
  return { ok: true, ids: at.map((i) => scene.steps[i]!.id) };
}

const memo = new WeakMap<Scene, Map<string, Map<string, Need>>>();
/** The step ids named in a text as the kernel names what a step makes: `x_<step>` (a body `x_s_003`, `x_s_003.2`; a face `x_s_003:end`; an edge `x_s_003:end|x_s_004:side:d/e_7`). */
function stepsNamed(text: string, ids: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(?:^|[^A-Za-z0-9_])x_([A-Za-z0-9_]+)/g)) {
    let id = m[1]!;
    while (!ids.has(id) && id.includes("_")) id = id.slice(0, id.lastIndexOf("_")); // (a name with more after the step's own, joined by `_`)
    if (ids.has(id)) out.push(id);
  }
  return out;
}
/**
 * A step's numbers without what is no name of anything it needs (`in_2991` row 27): the figures an unlinked extrusion keeps (`params.frozen`) say, for a figure on a face, the body that stood before the step
 * when they were kept (`on.body`: the step just before it then, whatever that step was). The kernel is given the body before the step as it is now instead (`compiler/graph.ts`), so that is not a step this
 * one works on: read as one, the hole made just before a boss could not go after it "because the boss works on a face the hole makes". The face the figure is on (`on.name`) stays: that is a need.
 */
function namesKept(st: Step): Step["params"] {
  const fz = frozenOf(st);
  if (!fz) return withoutSides(st.params);
  const ops = fz.ops.map((o) => { const on = (o as { on?: Record<string, unknown> }).on; if (!on) return o; const { body: _body, side: _side, ...rest } = on; return { ...(o as object), on: rest }; });
  return { ...withoutSides(st.params), frozen: JSON.stringify({ ...fz, ops }) };
}
/**
 * For each step, the steps it needs before it and why (see the top of the file), read from the scene as it is. A step that names one more than one way is said by the first of: its body, its sketch's face,
 * a face or an edge.
 */
export function needsOf(scene: Scene): Map<string, Map<string, Need>> {
  const had = memo.get(scene);
  if (had) return had;
  const ids = new Set(scene.steps.map((x) => x.id));
  const out = new Map<string, Map<string, Need>>();
  for (const st of scene.steps) {
    const mine = new Map<string, Need>();
    const add = (id: string | null, why: Need): void => { if (id !== null && id !== st.id && ids.has(id) && !mine.has(id)) mine.set(id, why); };
    // its body: the one its numbers name, the bodies among its parts, and the body a part of it is on
    if (typeof st.params.body === "string") for (const id of stepsNamed(st.params.body, ids)) add(id, "body");
    for (const r of st.parts) if (r.startsWith("b/")) for (const id of stepsNamed(r.split("/")[1] ?? "", ids)) add(id, "body");
    for (const b of bodiesOfSelection(scene, st.parts)) { const body = scene.parts[b]; if (body?.kind === "body" && typeof body.id === "string") add(stepOfBody(body.id), "body"); }
    // its sketch: the plane what it is made from is drawn on, when that is a face of a body (the face's lasting name, the body's name), through the planes that plane was made from
    const drawnOn = new Set<Ref>();
    for (const r of usesFigures(st) ? figureRefs(st) : st.parts) { const p = scene.parts[r]; if (p && p.origin === "drawn" && p.plane) drawnOn.add(p.plane); }
    for (const first of drawnOn) {
      let ref: Ref | undefined = first;
      for (let n = 0; ref && n < 8; n++) {
        const pl: Scene["parts"][string] | undefined = scene.parts[ref];
        if (pl?.kind !== "plane" || pl.origin !== "drawn") break;
        for (const id of stepsNamed(`${pl.face ?? ""} ${pl.body ?? ""}`, ids)) add(id, "sketch");
        ref = pl.from;
      }
    }
    // the step it edits: every other name of a step's making in its numbers (a pull's face, a fillet's edges) and its parts
    for (const id of stepsNamed(`${JSON.stringify(namesKept(st))} ${st.parts.join(" ")}`, ids)) add(id, "part");
    out.set(st.id, mine);
  }
  memo.set(scene, out);
  return out;
}

/** A step that makes a body where there is none: an extrusion, a revolve, a loft or a sweep that is not a cut, and a file brought in. A suppressed one makes nothing. */
const makesBody = (st: Step): boolean => !isSuppressed(st) && (st.type === "solid" || st.type === "import" || st.type === "importMesh" || (usesFigures(st) && st.params.mode !== "cut"));
/** A step that only works on what is there: it needs a body before it. */
const worksOnBody = (st: Step): boolean => !isSuppressed(st) && st.type !== "solid" && st.type !== "import" && st.type !== "importMesh" && !(usesFigures(st) && st.params.mode !== "cut");
/** A step that adds material: an extrusion, a revolve, a loft or a sweep that is not a cut, and a file brought in. */
const addsMaterial = (st: Step): boolean => st.type === "solid" || st.type === "import" || st.type === "importMesh" || (usesFigures(st) && st.params.mode !== "cut");
/** The step that makes the first body of an order: the kernel makes it as it is, whatever it says (`compiler/graph.ts`). */
const firstMaker = (order: readonly Step[]): Step | null => order.find((st) => makesBody(st)) ?? null;
/**
 * A step made from a sketch that acts on the body as it stood at its place in the list (`dec_extrude_cut_or_add_rule`): it cuts it, was joined to it, or has not said and is judged each time. Not one that
 * stands apart, and not the first step of the list while it says nothing (it made the first body, with nothing to act on).
 */
const placed = (st: Step, first: Step | null): boolean => usesFigures(st) && st.params.mode !== "new" && !(st.params.mode === undefined && st === first);
/** Why two steps do not change places, when one acts on the body as it stood at its place and the other adds material; null when they may. */
const placeHolds = (scene: Scene, a: Step, b: Step, first: Step | null): string | null => {
  const j = placed(a, first) && addsMaterial(b) ? a : placed(b, first) && addsMaterial(a) ? b : null;
  if (j === null) return null;
  const how = j.params.mode === "cut" ? "cuts" : j.params.mode === "add" ? "was made joined to" : "cuts or joins";
  return `${nameOf(scene, j)} ${how} the body as it stood at its place in the list, and ${nameOf(scene, j === a ? b : a)} adds material: in the other order the bodies could come out differently, with no step failing`;
};
/** The first step of an order that works on a body with no step before it that makes one, or null. */
const firstWithoutBody = (order: readonly Step[]): Step | null => {
  for (const st of order) { if (makesBody(st)) return null; if (worksOnBody(st)) return st; }
  return null;
};

/** The frame of a kept figure, as the kernel's sketch operation has it. */
type Frame = { origin: number[]; xDir: number[]; normal: number[] };
/** The kept figures of an unlinked extrusion that are drawn on a face of a body (`on`), or none. */
const faceFigures = (st: Step): { on: { plane?: string }; frame: Frame }[] => (frozenOf(st)?.ops ?? []).flatMap((o) => { const q = o as { on?: { plane?: string }; frame?: Frame }; return q.on && q.frame ? [{ on: q.on, frame: q.frame }] : []; });
/** Why a turn or a scale and a step whose kept figure is on a face of the body it turns do not change places. */
const CARRY_WORDS = {
  it: "its sketch is on a face of the body that step turns or scales, and would be left where it was drawn",
  that: "that step's sketch is on a face of the body this one turns or scales, and would be left where it was drawn",
} as const;
/**
 * The kept figures that go with the body when a move changes places with their step (`in_2991` row 12, `in_3017`). An unlinked extrusion is made of the figures it kept, and a figure on a face is kept where the
 * face stood when the step was made, in the numbers of the body as it is at the step's place in the list. A move of that body made after the step leaves those numbers right; the same move put before the
 * step moves the body away from them, and the kernel brings a figure back to its face only along the way the face looks: the hole stayed in the world and was lost, the boss stood 20 mm off. So a move
 * that now comes before the step carries its figures on a face by as much, and one that now comes after takes them back, in the same command as the change of places (one undo). The sketch itself needs
 * nothing: it was carried when the move was made (`transformFigure`), and a linked step reads it back through the moves that come after it.
 * A turn or a scale is not carried: it is about a point the kernel takes from the body's box as it stands at the turn's place in the list, which is not known here, so the two do not change places and why
 * is said. Only a step that moves the whole model, or the body the figure's plane is on, counts. Returns the steps' new figures, or the words of the refusal.
 */
function carried(scene: Scene, order: readonly Step[], dragged: ReadonlySet<string>): { ok: true; frozen: { id: string; frozen: string }[] } | { ok: false; why: string } {
  const was = new Map(scene.steps.map((x, i) => [x.id, i])), now = new Map(order.map((x, i) => [x.id, i]));
  const motions = scene.steps.filter((x) => !isSuppressed(x) && (x.type === "move" || x.type === "rotate" || x.type === "scale"));
  const frozen: { id: string; frozen: string }[] = [];
  for (const st of scene.steps) {
    const figs = faceFigures(st);
    if (!figs.length) continue;
    const drawn = scene.parts[figureRefs(st)[0] ?? ""];
    const plane = scene.parts[(drawn?.plane ?? figs[0]!.on.plane ?? "") as Ref];
    const body = plane?.kind === "plane" ? plane.body : undefined;
    const by = [0, 0, 0];
    for (const m of motions) {
      const [before, after] = [was.get(m.id)! < was.get(st.id)!, now.get(m.id)! < now.get(st.id)!];
      if (before === after || (m.params.body && m.params.body !== body)) continue;
      if (m.type !== "move") {
        const mine = dragged.has(m.id) ? m : st, other = mine === m ? st : m;
        return { ok: false, why: `${nameOf(scene, mine)} cannot go ${now.get(mine.id)! < now.get(other.id)! ? "before" : "after"} ${nameOf(scene, other)}: ${mine === st ? CARRY_WORDS.it : CARRY_WORDS.that}` };
      }
      const shift = motionOf(m)!.shift;
      for (let k = 0; k < by.length; k++) by[k]! += (after ? 1 : -1) * shift[k]!;
    }
    if (by.every((v) => v === 0)) continue;
    const fz = frozenOf(st)!;
    const ops = fz.ops.map((o) => { const q = o as { on?: unknown; frame?: Frame }; return q.on && q.frame ? { ...q, frame: { ...q.frame, origin: q.frame.origin.map((v, k) => v + by[k]!) } } : o; });
    frozen.push({ id: st.id, frozen: JSON.stringify({ ...fz, ops }) });
  }
  return { ok: true, frozen };
}

export type MovePlan =
  /** the steps `ids` are put before `before` (null: at the end); `same`: they stand there already, nothing is to be done */
  | { ok: true; ids: string[]; before: string | null; same: boolean; /** the step that made the first body and said nothing of its own, when it is no longer first: the move makes it say that it stands apart */ apart?: string; /** the kept figures on a face that a move now before them, or now after them, carries (`carried`): each step's figures as they are after the change of places */ frozen?: { id: string; frozen: string }[] }
  | { ok: false; why: string };

/**
 * A row dragged to a place: the step `id` (with the steps of its gear, cam or planetary set) put before the step `before`, or at the end of the list (null). Whether that may be done, and why not when it
 * may not, in the words shown under the line while the row is still held.
 */
export function movePlan(scene: Scene, id: string, before: string | null): MovePlan {
  const block = moveBlock(scene, id);
  if (!block.ok) return block;
  const ids = block.ids, moved = new Set(ids);
  if (before !== null && moved.has(before)) return { ok: true, ids, before, same: true }; // (let go on itself)
  if (before !== null && !scene.steps.some((x) => x.id === before)) return { ok: false, why: REORDER_WORDS.nothing };
  const order = movedSteps(scene.steps, ids, before);
  if (typeof order === "string") return { ok: false, why: order };
  if (order.every((x, i) => x === scene.steps[i])) return { ok: true, ids, before, same: true };
  // an Explode or a Reassemble stays where it is among the steps: what came after it was made with the bodies standing where it put them
  if (scene.steps.some((x) => isExplosionStep(x) && [...scene.steps.slice(0, scene.steps.indexOf(x))].map((q) => q.id).sort().join() !== order.slice(0, order.indexOf(x)).map((q) => q.id).sort().join())) return { ok: false, why: REORDER_WORDS.explosion };
  // not into the middle of another gear's, cam's or set's steps
  if (before !== null) {
    const at = order.findIndex((x) => x.id === before), g = groupOf(scene, order[at]!);
    const above = order[at - ids.length - 1];
    if (g !== null && above && groupOf(scene, above) === g) return { ok: false, why: REORDER_WORDS.inside };
  }
  const needs = needsOf(scene);
  const was = scene.steps.findIndex((x) => x.id === ids[0]), now = order.findIndex((x) => x.id === ids[0]);
  const mine = scene.steps.filter((x) => moved.has(x.id));
  if (now < was) {
    // moved up: the steps it went over now come after it. The nearest of those it needs is named
    const over = order.slice(now + ids.length, was + ids.length);
    for (let i = over.length - 1; i >= 0; i--) for (const st of mine) {
      const why = needs.get(st.id)?.get(over[i]!.id);
      if (why) return { ok: false, why: `${nameOf(scene, st)} cannot go before ${nameOf(scene, over[i]!)}: ${NEED_WORDS[why].it}` };
    }
  } else {
    // moved down: the steps it went over now come before it. The nearest of those that need it is named
    const over = order.slice(was, now);
    for (const other of over) for (const st of mine) {
      const why = needs.get(other.id)?.get(st.id);
      if (why) return { ok: false, why: `${nameOf(scene, st)} cannot go after ${nameOf(scene, other)}: ${NEED_WORDS[why].that}` };
    }
  }
  // a step that works on a body is not left with none before it (one that had none before the move is not this move's doing)
  const bare = firstWithoutBody(order);
  if (bare && firstWithoutBody(scene.steps) !== bare) return { ok: false, why: `${nameOf(scene, bare)} needs a body before it: there would be none for it to work on` };
  // a step that acts on the body as it stood at its place and a step that adds material do not change places (the nearest such pair is named)
  const first = firstMaker(scene.steps);
  {
    const up = now < was, over = up ? order.slice(now + ids.length, was + ids.length) : order.slice(was, now);
    for (const other of up ? [...over].reverse() : over) for (const st of mine) {
      const why = placeHolds(scene, st, other, first);
      if (why) return { ok: false, why: up ? `${nameOf(scene, st)} cannot go before ${nameOf(scene, other)}: ${why}` : `${nameOf(scene, st)} cannot go after ${nameOf(scene, other)}: ${why}` };
    }
  }
  // the first step of the list, which says nothing of its own, is no longer first: it is made to say that it stands apart, as it did
  const apart = first && firstMaker(order) !== first && usesFigures(first) && first.params.mode === undefined ? first.id : null;
  // a move that changes places with a step whose kept figure is on a face of the body it moves carries the figure; a turn or a scale does not change places with one
  const carry = carried(scene, order, moved);
  if (!carry.ok) return carry;
  return { ok: true, ids, before, same: false, ...(apart !== null ? { apart } : {}), ...(carry.frozen.length ? { frozen: carry.frozen } : {}) };
}

/** Why the row of step `id` may not be let go before `before` (null: at the end), or null when it may: what the line under the pointer says while the row is dragged. */
export const moveRefusal = (scene: Scene, id: string, before: string | null): string | null => { const p = movePlan(scene, id, before); return p.ok ? null : p.why; };

/** The command that moves a dragged row, or why not; `same` when the row was let go where it stood and there is nothing to do. */
export function moveCommand(scene: Scene, id: string, before: string | null): { ok: true; command: Command | null; ids: string[] } | { ok: false; why: string } {
  const p = movePlan(scene, id, before);
  if (!p.ok) return p;
  if (p.same) return { ok: true, ids: p.ids, command: null };
  const move: Command = { type: "moveSteps", ids: p.ids, before: p.before };
  // (a step of the whole model takes the later-made bodies this drag puts before it, `takenByDrag`: the person put them there)
  const rest = scene.steps.filter((x) => !p.ids.includes(x.id)), at = p.before === null ? rest.length : rest.findIndex((x) => x.id === p.before);
  const after = at < 0 ? scene.steps : [...rest.slice(0, at), ...scene.steps.filter((x) => p.ids.includes(x.id)), ...rest.slice(at)];
  const taken = takenByDrag(scene.steps, after).map((t): Command => ({ type: "setStepParams", id: t.id, params: { takes: t.takes } }));
  const more: Command[] = [...taken, ...(p.apart === undefined ? [] : [{ type: "setStepParams", id: p.apart, params: { mode: "new" } } as Command]), ...(p.frozen ?? []).map((f): Command => ({ type: "setStepParams", id: f.id, params: { frozen: f.frozen } }))];
  return { ok: true, ids: p.ids, command: more.length ? { type: "batch", commands: [move, ...more] } : move };
}

/** What is said when a step was moved: what moved (a set by how many steps it is) and where it stands now. `scene` is the scene before the move. */
export function moveSaid(scene: Scene, id: string, ids: readonly string[], before: string | null): string {
  const st = scene.steps.find((x) => x.id === id), other = before === null ? undefined : scene.steps.find((x) => x.id === before);
  const what = ids.length > 1 ? `${ids.length} steps that are made together` : st ? nameOf(scene, st) : "The step";
  if (other) return ids.length > 1 ? `${what} moved before ${nameOf(scene, other)}: the steps after them are made again` : `${what} moved before ${nameOf(scene, other)}: the steps after it are made again`;
  return ids.length > 1 ? `${what} moved to the end of the list: the steps after them are made again` : `${what} moved to the end of the list: the steps after it are made again`;
}
