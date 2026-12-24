// Selecting by what a selection is like (`in_257`, `dec_selection_tools`): "Select similar" selects everything like the selected parts by a few rules, and the chip that follows loosens or tightens one rule at a time.
import type { Intent } from "../../shared/input.ts";
import type { Ref } from "../../shared/ref.ts";
import { objectOf } from "../objects.ts";
import { faceEdges } from "../offsetbody.ts";
import type { Part } from "../../operation/part.ts";
import { cutStep, cutKey, startBoolean, toggleCutBody, flipMark, flipSwitch } from "../cut.ts";
import type { CutState, BooleanPreset } from "../cut.ts";
import { PROJECT_ID, PROJECT_WORDS, projectCommand } from "../project.ts";
import type { ProjectState } from "../project.ts";
import { reopenBooleanCut } from "../roundedit.ts";
import { scene as sceneOf, selection as selectionOf, run } from "../session.ts";
import { nextId } from "../../operation/scene.ts";
import { topItems, breakable } from "../../operation/groups.ts";
import { withSession } from "./state.ts";
import { similarTo, similarWords, DEFAULT_RULES, SIMILAR_RULES } from "../similar.ts";
import { t } from "../../shared/i18n.ts";
import type { SimilarRule } from "../similar.ts";
import type { AppState } from "./state.ts";
import type { Session } from "../session.ts";
import { alignPartOf } from "../../operation/alignparts.ts";
import { alignOffers, bodyAlignOffers } from "../suggest.ts";

const say = (s: AppState, message: string): AppState => ({ ...s, session: { ...s.session, message } });

function apply(s: AppState, base: readonly string[], rules: SimilarRule[]): AppState {
  const r = similarTo(sceneOf(s.session), base as never, rules);
  if (!r.ok) return { ...say({ ...s, similar: null }, r.why) };
  const found = r.refs.length;
  return { ...s, similar: { base: [...base] as never, rules, refs: r.refs, noun: r.noun }, session: { ...s.session, click: { ...s.session.click, selection: r.refs }, message: t("selected {0}", similarWords(found, r.noun)) } };
}

/**
 * Select every face, every edge or every vertex that belongs to what is selected (`in_393`, `in_435`): the whole body selected, all of the body's; one face selected, that face's edges or corners; edges, the
 * faces they bound or their ends; a corner, the edges and faces that meet there; a flat sketch (a closed figure, a line, a circle), its own sides and corners. With nothing selected, the model's.
 */
export function doSelectAll(s: AppState, what: "faces" | "edges" | "vertices"): AppState {
  const sc = sceneOf(s.session);
  const sel = selectionOf(s.session);
  const flats = Object.values(sc.parts).filter((p): p is Extract<Part, { kind: "plane" }> => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.length >= 9);
  const bodyEdges = Object.values(sc.parts).filter((p): p is Extract<Part, { kind: "line" }> => p.kind === "line" && p.origin === "body");
  const out = new Set<Ref>();
  const add = (refs: readonly Ref[]) => refs.forEach((r) => { if (r in sc.parts) out.add(r); });
  const edgesOfFace = (f: Extract<Part, { kind: "plane" }>): Ref[] => faceEdges(sc, f).filter((r) => { const l = sc.parts[r]; return l?.kind === "line"; });
  const endsOf = (edges: readonly Ref[]): Ref[] => edges.flatMap((r) => { const l = sc.parts[r]; return l?.kind === "line" ? [l.a, l.b] : []; });
  const facesAround = (edges: ReadonlySet<Ref>): Ref[] => flats.filter((f) => edgesOfFace(f).some((e) => edges.has(e))).map((f) => f.ref);
  const scoped = (what2: typeof what, ref: Ref): void => {
    const p = sc.parts[ref];
    if (!p) return;
    const obj = objectOf(sc, ref);
    if (p.kind === "body" || (p.origin === "body" && obj === ref)) { // the whole body: all of its faces, edges or corners
      const mine = (q: Part) => q.origin === "body" && objectOf(sc, q.ref) === obj;
      add(Object.values(sc.parts).filter((q) => mine(q) && (what2 === "faces" ? q.kind === "plane" && !!q.mesh && q.mesh.length >= 9 : what2 === "edges" ? q.kind === "line" : q.kind === "corner")).map((q) => q.ref));
    } else if (p.kind === "plane" && p.origin === "body") { // one face: itself, its edges, its corners
      const e = edgesOfFace(p);
      add(what2 === "faces" ? [p.ref] : what2 === "edges" ? e : endsOf(e));
    } else if (p.kind === "line" && p.origin === "body") { // one edge: itself, its ends, the faces it bounds
      add(what2 === "edges" ? [p.ref] : what2 === "vertices" ? [p.a, p.b] : facesAround(new Set([p.ref])));
    } else if (p.kind === "corner" && p.origin === "body") { // one corner: itself, the edges that meet there, the faces round it
      const e = bodyEdges.filter((l) => l.a === p.ref || l.b === p.ref).map((l) => l.ref);
      add(what2 === "vertices" ? [p.ref] : what2 === "edges" ? e : facesAround(new Set(e)));
    } else if (p.kind === "face" && p.origin === "drawn") { // a closed sketch (it has no thickness): its own sides and corners
      const rings = [p, ...(p.holes ?? []).map((h) => sc.parts[h]).filter((h): h is Extract<Part, { kind: "face" }> => h?.kind === "face")];
      const sides = rings.flatMap((f) => (f.disk ? [f.disk] : f.loop));
      add(what2 === "faces" ? [p.ref] : what2 === "edges" ? sides : rings.flatMap((f) => f.corners));
    } else if (p.origin === "drawn" && (p.kind === "line" || p.kind === "circle" || p.kind === "corner")) { // a drawn side, circle or point
      add(what2 === "edges" ? (p.kind === "corner" ? [] : [p.ref]) : what2 === "vertices" ? (p.kind === "line" ? [p.a, p.b] : p.kind === "circle" ? [p.center] : [p.ref]) : []);
    }
  };
  if (sel.length) for (const r of sel) scoped(what, r);
  else for (const b of Object.values(sc.parts).filter((q) => q.kind === "body")) scoped(what, b.ref); // (nothing selected: the model's)
  const refs = [...out];
  if (!refs.length) return { ...s, menu: null, session: { ...s.session, message: what === "faces" ? (sel.length ? "there are no faces that belong to what is selected" : "no faces to select: make a body first") : what === "edges" ? (sel.length ? "there are no edges that belong to what is selected" : "no edges to select: make a body first") : (sel.length ? "there are no vertices that belong to what is selected" : "no vertices to select: make a body first") } };
  return { ...s, menu: null, similar: null, session: { ...s.session, click: { ...s.session.click, selection: refs }, message: what === "faces" ? `selected faces: ${refs.length}` : what === "edges" ? `selected edges: ${refs.length}` : `selected vertices: ${refs.length}` } };
}

/** The menu item "All bodies" (`in_538`): every body of the model selected. */
export function doSelectBodies(s: AppState): AppState {
  const refs = Object.values(sceneOf(s.session).parts).filter((q) => q.kind === "body").map((q) => q.ref);
  if (!refs.length) return { ...s, menu: null, session: { ...s.session, message: "no bodies to select: make a body first" } };
  return { ...s, menu: null, similar: null, session: { ...s.session, click: { ...s.session.click, selection: refs }, message: `selected bodies: ${refs.length}` } };
}

/** The menu item: everything like what is selected. */
export function doSimilar(s: AppState): AppState {
  const base = selectionOf(s.session);
  return apply({ ...s, menu: null }, base, [...DEFAULT_RULES]);
}
/** Every face of the surface the selected face is on (`in_2222`): the pieces of one cylinder that a cut or a round leaves apart, the faces of one plane. */
export function doSameSurface(s: AppState): AppState {
  return apply({ ...s, menu: null }, selectionOf(s.session), ["surface"]);
}
/** A box of the chip: one rule on or off, then the same search again from the parts it began with. */
export function doSimilarRule(s: AppState, rule: SimilarRule): AppState {
  if (!s.similar || !SIMILAR_RULES.some((r) => r.id === rule)) return s;
  const rules = s.similar.rules.includes(rule) ? s.similar.rules.filter((r) => r !== rule) : [...s.similar.rules, rule];
  return apply(s, s.similar.base, rules);
}

/** Why the selection cannot be grouped, or null: two or more things (a group counts as one thing), none of them part of the world. */
export function whyNotGroup(session: Session): string | null {
  const sc = sceneOf(session);
  const sel = selectionOf(session);
  if (sel.some((r) => sc.parts[r]?.origin === "world")) return "the world's planes and axes cannot be grouped";
  return topItems(sc, sel).length >= 2 ? null : "select two or more things to group";
}
export const whyNotUngroup = (session: Session): string | null => (breakable(sceneOf(session), selectionOf(session)).length ? null : "select a whole group to break it");

/** Group what is selected (`in_257`): the selection stays as it is, and from now on selecting any of it selects all of it. */
export function doGroup(s: AppState): AppState {
  const why = whyNotGroup(s.session);
  if (why) return say({ ...s, menu: null }, why);
  const sc = sceneOf(s.session);
  const items = topItems(sc, selectionOf(s.session));
  const next = run(s.session, { type: "group", id: nextId(sc, "g"), items });
  return next.message ? say({ ...s, menu: null }, next.message) : { ...withSession(s, { ...next, message: `grouped ${items.length} things` }), menu: null };
}
/** Break the outermost group of the selection (one level: what was grouped inside it stays a group). */
export function doUngroup(s: AppState): AppState {
  const why = whyNotUngroup(s.session);
  if (why) return say({ ...s, menu: null }, why);
  const gs = breakable(sceneOf(s.session), selectionOf(s.session));
  const next = run(s.session, gs.length === 1 ? { type: "ungroup", id: gs[0]!.id } : { type: "batch", commands: gs.map((g) => ({ type: "ungroup" as const, id: g.id })) });
  return next.message ? say({ ...s, menu: null }, next.message) : { ...withSession(s, { ...next, message: gs.length === 1 ? "group broken" : `${gs.length} groups broken` }), menu: null };
}

/** Why the selection cannot be added or subtracted: two or more bodies are needed (`in_270`). */
/** Parts: the boolean tool with every body cutting and every piece kept. */
export const doCutBegin = (s: AppState): AppState => openBoolean(s, "parts");
/** Add, subtract or intersect: the first body chosen is the one that stays; the others are used up (`in_1320`). */
/** The bodies a boolean works on: the ones selected when there are two or more, else every body of the model (`in_1337`). */
function booleanBodies(session: Session): Ref[] {
  const sc = sceneOf(session);
  const picked = selectionOf(session).filter((r) => sc.parts[r]?.kind === "body");
  return picked.length >= 2 ? picked : Object.values(sc.parts).filter((p) => p.kind === "body").map((p) => p.ref);
}
/** Why a boolean has nothing to work on: the model has fewer than two bodies. */
export const whyNoBoolean = (session: Session): string | null => (Object.values(sceneOf(session).parts).filter((p) => p.kind === "body").length >= 2 ? null : "a boolean needs two bodies in the model");
/** Add: the bodies selected, or all of them when fewer than two are (`in_1337`), joined at once; there is nothing to ask. */
export function doCombine(s: AppState): AppState {
  const why = whyNoBoolean(s.session);
  if (why) return say({ ...s, menu: null }, why);
  const sc = sceneOf(s.session);
  const bodies = booleanBodies(s.session);
  const next = run(s.session, { type: "addStep", step: { id: nextId(sc, "s"), type: "combine", parts: bodies, params: { mode: "add" } } });
  if (next.message) return say({ ...s, menu: null, session: next }, next.message);
  const all = selectionOf(s.session).filter((r) => sc.parts[r]?.kind === "body").length < 2; // (fewer than two selected: every body of the model, said, `bodies-12`)
  return { ...withSession({ ...s, menu: null }, { ...next, click: { ...next.click, selection: [] }, message: next.message ?? (all ? "every body joined into one: Ctrl+Z undoes it" : `the ${bodies.length} bodies joined into one: Ctrl+Z undoes it`) }) };
}
/** What is said while the boolean tool is up. */
const BOOLEAN_ASKS = {
  subtract: "Subtract: click the body to cut, then cutters, then Enter",
  pick: "Click two or more bodies, then Enter",
  ready: "Tap + or − to flip a body, then Enter",
  nothing: "Mark a cutter or turn on Fuse positive",
};
/**
 * The boolean tool (`dec_boolean_cut`): the bodies go see-through, the ones selected are taken (nothing is chosen for the person), a click takes a body in or out, the + or − on each turns it over, and the bar's
 * switches say what is done with what they make. `preset` is only how it starts.
 */
export function openBoolean(s: AppState, preset: BooleanPreset): AppState {
  const why = whyNoBoolean(s.session);
  if (why) return say({ ...s, menu: null }, why);
  const sc = sceneOf(s.session);
  const sel = selectionOf(s.session).filter((r) => sc.parts[r]?.kind === "body");
  return boolWith({ ...s, menu: null, op: null, tool: null, picking: null, awaiting: null, moverSphere: false }, startBoolean(preset, sel));
}
const askFor = (cut: CutState): string => (cut.bodies.length >= 2 ? BOOLEAN_ASKS.ready : cut.preset === "subtract" ? BOOLEAN_ASKS.subtract : BOOLEAN_ASKS.pick);
const boolWith = (s: AppState, cut: CutState): AppState => ({ ...s, cut, session: { ...s.session, click: { ...s.session.click, selection: cut.bodies }, message: askFor(cut) } });
/** A click on a body while the tool is up. */
export const pickBoolean = (s: AppState, body: Ref): AppState => boolWith({ ...s, menu: null }, toggleCutBody(s.cut!, body));
// ---------- the Project tool of an open sketch (`dec_feature_project_edges`, `in_2703`, `in_2704`): it waits as Subtract does, each click adding to what is projected, with its choices on the bar, and is
// finished with Enter, the check or a right click. Nothing is drawn until then, and not before the person has chosen what the lines are to be.
const projectWait = (state: ProjectState): NonNullable<AppState["awaiting"]> => ({ id: PROJECT_ID, label: PROJECT_WORDS.label, icon: "project", why: state.what === "outline" ? PROJECT_WORDS.whyOutline : PROJECT_WORDS.whyPicked, manual: true, project: state });
/** Project begins: only in an open sketch. What is selected already, if it is of a body, is the first of what is projected. */
export function startProject(s: AppState): AppState {
  if (!s.sketchOn) return say({ ...s, menu: null }, PROJECT_WORDS.needsSketch);
  if (s.op || s.repeat || s.cut) return say({ ...s, menu: null }, "Project: finish what is open first (Enter or Esc)");
  const sc = sceneOf(s.session);
  const sel = selectionOf(s.session).filter((r) => sc.parts[r]?.origin === "body");
  return { ...s, menu: null, picking: null, tool: null, awaiting: projectWait({ what: "outline", kind: null }), session: { ...s.session, click: { ...s.session.click, selection: sel }, message: PROJECT_WORDS.ask } };
}
/** A choice on Project's bar: what is projected (`project:what:outline`, `project:what:picked`) or what the lines are to be (`project:kind:construction`, `...:reference`, `...:real`). */
export function projectChoice(s: AppState, id: string): AppState {
  const a = s.awaiting;
  if (!a?.project) return s;
  const [, group, value] = id.split(":");
  const next: ProjectState = group === "what" && (value === "outline" || value === "picked") ? { ...a.project, what: value } : group === "kind" && (value === "construction" || value === "reference" || value === "real") ? { ...a.project, kind: value } : a.project;
  // (with Faces and edges chosen a whole body is not a pick: it is taken out; a face or an edge stands for its body when Body outline is chosen again)
  const sc = sceneOf(s.session), sel = selectionOf(s.session);
  const kept = next.what === "picked" ? sel.filter((r) => sc.parts[r]?.kind !== "body") : sel;
  return { ...s, awaiting: projectWait(next), session: kept.length === sel.length ? s.session : { ...s.session, click: { ...s.session.click, selection: kept } } };
}
/**
 * A click while Project waits: what is under the pointer is added to what is projected, or taken out again if it was in. With Body outline chosen the click stands for the body it is on (any part of it);
 * with Faces and edges, for the face or the edge itself. A click on nothing of a body changes nothing and says what to click.
 */
export function pickProject(s: AppState, under: readonly Ref[]): AppState {
  const a = s.awaiting;
  if (!a?.project) return s;
  const sc = sceneOf(s.session);
  const hit = a.project.what === "outline"
    ? under.map((r) => (sc.parts[r]?.origin === "body" ? objectOf(sc, r) : null)).find((r): r is Ref => !!r && sc.parts[r]?.kind === "body")
    : under.find((r) => { const p = sc.parts[r]; return p?.origin === "body" && (p.kind === "plane" || p.kind === "line"); });
  if (!hit) return say({ ...s, menu: null }, `${PROJECT_WORDS.label}: ${a.why}`);
  const was = selectionOf(s.session);
  const now = was.includes(hit) ? was.filter((r) => r !== hit) : [...was, hit];
  return withSession({ ...s, menu: null }, { ...s.session, click: { selection: now, spot: s.session.click.spot }, message: null });
}
/** Project is applied: the lines are made as the kind chosen, the tool closes and the sketch stays open. With something missing (no kind chosen, nothing clicked, the kernel still at work) it says what, and waits on. */
function applyProject(s: AppState): AppState {
  const a = s.awaiting;
  if (!a?.project) return s;
  if (!s.sketchOn) return say({ ...s, awaiting: null }, PROJECT_WORDS.needsSketch);
  const made = projectCommand(s.session, sceneOf(s.session), s.sketchOn.ref, selectionOf(s.session), a.project, s.sketchOn.edit?.id ?? s.session.sketchNow?.id);
  if ("why" in made) return say(s, made.why);
  const next = run(s.session, made.command);
  if (next.history === s.session.history) return say({ ...s, session: next }, next.message ?? "Project: that could not be made"); // (refused: the reason is said and the tool waits on)
  return withSession({ ...s, awaiting: null, menu: null }, { ...next, click: { ...next.click, selection: [] }, message: next.message ?? made.said });
}
/** Enter while a tool that waits for picks is up (Project's). */
export function advanceSubtract(s: AppState): AppState {
  return s.awaiting?.project ? applyProject(s) : s;
}
/**
 * A boolean step opened again by its pencil takes where its bodies stood from the model before it. The first time the kernel has not made that model yet, so a body the step used up had no box, and so no mark and
 * no button, until the step was closed and opened again: the boxes still missing are filled in when the kernel answers.
 */
export function fillBooleanBoxes(s: AppState): AppState {
  const boxes = s.cut?.edit ? s.cut.boxes : undefined;
  if (!s.cut?.edit || !boxes?.some((b) => !b)) return s;
  const again = reopenBooleanCut(s.session, s.cut.edit)?.boxes;
  return again?.some((b, i) => !!b && !boxes[i]) ? { ...s, cut: { ...s.cut, boxes: boxes.map((b, i) => again[i] ?? b) } } : s;
}
/** The pencil of a boolean step: the tool again, as the step has it, on the bodies as they stood before it. `at`: the state gone to the step. Null when it is no such step. */
export function reopenBoolean(at: AppState, id: string): AppState | null {
  const cut = reopenBooleanCut(at.session, id);
  return cut ? { ...at, cut, op: null, tool: null, stepEdit: null, session: { ...at.session, message: BOOLEAN_ASKS.ready } } : null;
}
// ---------- the Align tool (`dec_body_alignment` section 4, "by the tool": ring, Move, Align; `in_2662`). Two clicks, as Subtract's two prompts are: the part that moves, then where it goes; the selection is
// then those two, the first of the body that moves (`in_229`), and the bubbles of the alignments that fit them stand by the second as for any such selection (`suggest.ts` `alignOffers`). Nothing moves until
// a bubble is clicked. With whole bodies selected the rows that need no part are offered instead (`bodyAlignOffers`).
const ALIGN_FIRST = "Align: click the part that moves: a corner, an edge or a face of a body (Esc to leave)";
const ALIGN_SECOND = "Align: now click where it goes: a part of another body, or a plane, an axis or the origin of the world (Esc to leave)";
const alignWait = (mover: Ref | null): NonNullable<AppState["awaiting"]> => ({ id: "motion:align", label: "Align", icon: "align", why: mover ? "click where it goes" : "click the part that moves", align: { mover } });
/** Align is chosen: whole bodies that are selected get the rows between whole bodies; one part of a body that is selected is the part that moves; else the first click is asked for. */
export function startAlign(s: AppState): AppState {
  if (s.tool || s.op || s.repeat || s.cut) return say({ ...s, menu: null }, "apply or leave what is open first (Esc), then Align"); // (its clicks are the open tool's while one is open)
  const sc = sceneOf(s.session), sel = selectionOf(s.session);
  const base = { ...s, menu: null, picking: null, alignBodies: false };
  const to = (selection: Ref[], message: string, mover: Ref | null): AppState => ({ ...base, awaiting: alignWait(mover), session: { ...s.session, click: { ...s.session.click, selection }, message } });
  if (sel.length && sel.every((r) => sc.parts[r]?.kind === "body")) {
    const rows = !!bodyAlignOffers(sc, sel, true);
    // (one body: the ground is all there is for it alone, so the part that moves is asked for as well; a click on a part goes on with the two clicks)
    if (sel.length === 1) return { ...base, alignBodies: rows, awaiting: alignWait(null), session: { ...s.session, message: rows ? "Align: choose the bubble to put the body down on the ground, or click the part of a body that moves (Esc to leave)" : ALIGN_FIRST } };
    return rows ? { ...base, awaiting: null, alignBodies: true, session: { ...s.session, message: (sel.length > 2 ? "Align: choose from the bubbles how the bodies line up; all but the last selected move to the last (Esc to leave)" : "Align: choose from the bubbles how the bodies line up; the first selected moves (Esc to leave)") } } : say({ ...base, awaiting: null }, "these bodies line up in every way already: nothing would move");
  }
  if (alignOffers(sc, sel, true)) return say({ ...base, awaiting: null }, "Align: choose from the bubbles by the part it goes to (the first selected moves)"); // (two parts of two bodies are selected already: their bubbles are up)
  const own = sel.filter((r, i) => { const p = sc.parts[r]; return !(p?.kind === "line" && p.twin && sel.indexOf(p.twin) >= 0 && sel.indexOf(p.twin) < i); }); // (the two halves of one rim are one part, as `alignPair` counts them)
  const one = own.length === 1 ? alignPartOf(sc, own[0]!) : null;
  return one?.body ? to([...sel], ALIGN_SECOND, one.ref) : to([], ALIGN_FIRST, null);
}
/**
 * The first pick of Align lives beside the selection (`awaiting.align.mover`): when it is no longer a part of the model (an undo took it away) or no longer selected (a row of the Bodies panel, a box drawn
 * round other things), it is no pick, and the first click is asked for again in words, so the pill and the line do not say "click where it goes" while the next click is taken as the first, nor is the old
 * part paired with what is lit now.
 */
export function alignAgain(s: AppState): AppState {
  const mover = s.awaiting?.align?.mover;
  return !mover || (mover in sceneOf(s.session).parts && selectionOf(s.session).includes(mover)) ? s : say({ ...s, awaiting: alignWait(null) }, ALIGN_FIRST);
}
/** A click while Align waits: `under` is what is under the pointer, nearest first. The first that can be aligned is taken; the first pick is kept and lit while the second is clicked. */
export function pickAlign(s: AppState, under: readonly Ref[]): AppState {
  const a = s.awaiting;
  if (!a?.align) return s;
  const sc = sceneOf(s.session);
  const parts = under.flatMap((r) => { const p = alignPartOf(sc, r); return p ? [p] : []; });
  const from = a.align.mover && a.align.mover in sc.parts ? alignPartOf(sc, a.align.mover) : null; // (a name that went with a change of the model is no pick: the first is asked for again)
  if (!from?.body) {
    const hit = parts.find((p) => !!p.body);
    if (!hit) return say({ ...s, menu: null, awaiting: alignWait(null) }, under.some((r) => sc.parts[r]?.origin !== "world") /* (a plane of the world behind the pointer is the background here: the world does not move) */ ? "Align: that cannot be lined up. Click a corner, a straight edge, a round face or a flat face of the body that moves (Esc to leave)" : ALIGN_FIRST);
    return { ...s, menu: null, alignBodies: false, awaiting: alignWait(hit.ref), session: { ...s.session, click: { ...s.session.click, selection: [hit.ref] }, message: ALIGN_SECOND } };
  }
  const hit = parts.find((p) => p.body !== from.body);
  if (!hit) return say({ ...s, menu: null }, parts.length ? "Align: that is of the body that moves. Click a part of another body, or of the world (Esc to leave)" : under.length ? "Align: that cannot be lined up to. Click a corner, a straight edge, a round face or a flat face (Esc to leave)" : ALIGN_SECOND);
  const pair = [from.ref, hit.ref];
  return { ...s, menu: null, awaiting: null, alignBodies: false, session: { ...s.session, click: { ...s.session.click, selection: pair }, message: alignOffers(sc, pair, true) ? "Align: choose from the bubbles (the pointer over one shows where the body would go)" : "these two line up in every way they can already: nothing would move" } };
}
export function doCut(s: AppState, i: Extract<Intent, { type: "cut" }>): AppState {
  if (!s.cut) return s;
  if (i.act !== "toggle") return { ...s, cut: flipSwitch(s.cut, i.act), session: { ...s.session, message: askFor(s.cut) } };
  const body = s.cut.bodies.find((_, k) => 1 << k === i.mask);
  return body ? { ...s, cut: flipMark(s.cut, body), session: { ...s.session, message: askFor(s.cut) } } : s;
}
/** What is marked is made, as one step that undoes in one. */
export function applyCut(s: AppState): AppState {
  if (!s.cut) return s;
  const sc = sceneOf(s.session);
  if (s.cut.bodies.length < 2) return say(s, askFor(s.cut));
  const cmd = cutStep(sc, s.cut);
  if (!cmd) return say(s, BOOLEAN_ASKS.nothing);
  if (s.cut.edit && cutKey(s.cut) === s.cut.was) return { ...s, cut: null, session: { ...s.session, message: null } };
  const next = run(s.session, cmd);
  if (next.message) return say(s.cut.edit ? { ...s, cut: null, session: next } : s, next.message); // (a new one that cannot be made stays open, to be changed)
  return { ...withSession(s, { ...next, click: { ...next.click, selection: [] }, message: null }), cut: null };
}
