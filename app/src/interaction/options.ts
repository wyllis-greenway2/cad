// The options of the open operation (`in_664`, `dec_ui_unification`): the choices that sit in the operation bar (what a push / pull of a face does, how a fillet's size runs, how a loft is joined), in one list, and Tab and
// Shift+Tab stepping through the ones that are a choice between ways (not the ones that are switches). A step chooses the option, so it needs no aiming: it works in game mode, with the keyboard alone, and on a phone with the bar's own buttons.
import type { AppState } from "./control/state.ts";
import type { Intent } from "../shared/input.ts";
import { moverOp } from "./control/pose.ts";
import { SCALE_POINT_WORDS, scalesBody, scaleAboutMiddle } from "./scalepoint.ts";
import { scene as sceneOf, selection as selectionOf } from "./session.ts";
import { BOOLEAN_LABEL, SWITCH_WORDS } from "./cut.ts";
import type { Scene } from "../operation/scene.ts";
/** A body of a Subtract or an Intersect as the Bodies list names it; one the step used up, which is not in the model shown (the step opened again), by the name it was given, else plainly "Body". */
import { SIMILAR_RULES } from "./similar.ts";
import type { SimilarRule } from "./similar.ts";
import { edgeIsChamfer, sectionsOf } from "./operations.ts";
import type { Op } from "./operations.ts";
import { activeOp } from "./control/handles.ts";
import { loftChips } from "./loft.ts";
import { sweepChips } from "./sweep.ts";
import { drawsConstruction } from "./construction.ts";
import { PROJECT_WORDS } from "./project.ts";
import { FEATURE_WORDS } from "../operation/featurerepeat.ts";
import { featureName } from "./featurerepeat.ts";

export interface SizeKind { id: "fillet" | "chamfer" | "constant" | "variable" | "twoDistances" | "swap" | "sections" | "evenWall"; label: string; title: string; on: boolean }
/** One option of the bar: its group's name, what pressing it sends, and whether it is a way among ways (`radio`: Tab steps to it) or a switch or an action. */
export interface Option { group: string; id: string; label: string; title: string; on: boolean; radio: boolean; /** pressing it does something once, it is not on or off (swap the faces) */ action?: true; /** the one Tab last stepped to */ focus: boolean; intent: Intent }

/** The choice between a fillet or chamfer that is the same size all along its edges and one with a size at each end of each edge (`in_406`, `in_410`): not for a rim, which has no ends. */
export function sizeKinds(s: AppState): SizeKind[] | null {
  const op = s.op ?? (s.tool ? null : activeOp(s));
  // a round or chamfer face that is pulled rather than reopened as the step it was (the step cannot be read back): which of the two it is stays a choice (`in_3228`)
  if (op?.kind === "pushpull" && op.edit?.kind === "edgeSize") {
    const now = op.roundMode ?? op.edit.mode;
    return [
      { id: "fillet", label: "Fillet", title: "Round: a typed number makes a fillet", on: now === "fillet" },
      { id: "chamfer", label: "Chamfer", title: "Bevel: a typed number makes a chamfer", on: now === "chamfer" },
    ];
  }
  if (!op || op.kind !== "edge" || !op.round) return null;
  const on = !!op.variable;
  const chamfer = !!op.twoDist || edgeIsChamfer(op);
  // a round or chamfer made after a hollow also rounds the inside of the edge, so the wall stays even (`dec_hollow_remakes_rounds` point 5): a choice the person has (`in_2691` question 15 b; `in_2689`,
  // `f360-fillet-after-shell-rounds-inside`: it was done with nothing said). Shown only where the compiler makes that twin and reads the switch (`graph.ts`, case "edgeMod": the last hollow BEFORE the step has a wall,
  // one size, one distance): a step opened again is looked at where it stands, a new one at the end. Not for a round in front of a hollow marked `early`: that twin is the hollow's own and does not read the
  // switch (the decision leaves that case not said), so the switch there would do nothing. Not tied to `vary`: the twin is made for arcs and mixed edges too, which have no other choice on the bar.
  const steps = sceneOf(s.session).steps;
  const at = op.roundStep ? steps.findIndex((st) => st.id === op.roundStep) : steps.length;
  const wall = at < 0 ? undefined : steps.slice(0, at).reverse().find((st) => st.type === "hollow");
  const hollowed = !on && !op.twoDist && !!wall && Math.abs(Number(wall.params.thickness ?? 0)) > 1e-9;
  const even: SizeKind[] = hollowed ? [{ id: "evenWall", label: "Even wall", title: "Round or bevel the hollow's inside too", on: op.evenWall !== false }] : [];
  if (!op.round.kinds) return even.length ? even : null; // (edges that are not all straight or all rims: no choice of kind or of a changing size, only the switch)
  return [
    // the setting of the bar (`in_2130`): a typed number is of the kind that is on; pulling the arrow still turns it from one to the other
    { id: "fillet", label: "Fillet", title: "Round: a typed number makes a fillet", on: !chamfer },
    { id: "chamfer", label: "Chamfer", title: "Bevel: a typed number makes a chamfer", on: chamfer },
    // (a size that changes along the edge: only where every edge has ends of its own or is one closed rim, `RoundCaps.vary`; a rim in two half circles has the kind to choose and one size)
    ...(op.round.vary ? [{ id: "constant" as const, label: "Constant", title: "The same size all along the edge", on: !on && !op.twoDist }, { id: "variable" as const, label: "Variable", title: "Size that varies along the edge", on }] : []),
    ...(op.round?.twoDistances ? [{ id: "twoDistances" as const, label: "Two distances", title: "Two-distance chamfer (Tab switches)", on: !!op.twoDist }] : []),
    ...(op.round?.swap && op.twoDist ? [{ id: "swap" as const, label: "Swap faces", title: "Measure the first distance along the other face", on: false }] : []),
    ...even,
    ...(on && !op.twoDist ? [{ id: "sections" as const, label: `Sections: ${sectionsOf(op)}`, title: "Sections: 1 to 8, one more per press", on: false }] : []),
  ];
}

/** The choice a repeat or a mirror begun on a feature shows on the bar (`dec_feature_feature_repeat`, `in_2704` F8): this feature, or the whole body. Empty for one that has no feature to offer. */
function featureChoice(sc: Scene, op: Op): Omit<Option, "focus">[] {
  if (!op.feat) return [];
  const W = FEATURE_WORDS;
  return [
    { group: W.group, id: "repeat:feature", label: W.feature, title: W.featureTitle(featureName(sc, op.feat.step)), on: op.feat.on, radio: true, intent: { type: "repeatWhat", feature: true } },
    { group: W.group, id: "repeat:body", label: W.body, title: W.bodyTitle, on: !op.feat.on, radio: true, intent: { type: "repeatWhat", feature: false } },
  ];
}

/** The ways the choices run: in the loft the first four (smooth or ruled, along the normal or straight) are choices between ways (Tab chooses one by landing on it), the rest are switches (Tab lands on them, Shift+Enter flips one). */
const LOFT_RADIO = new Set(["smooth", "ruled", "normal", "straight"]);

/** The rules of the last Select similar while the selection is still what it selected (`in_257`): a switch each. */
export function similarOf(s: AppState): { rules: { id: SimilarRule; label: string; title: string; on: boolean }[]; count: number; noun: string } | null {
  const sim = s.similar;
  if (!sim) return null;
  const sel = selectionOf(s.session);
  if (sel.length !== sim.refs.length || !sim.refs.every((r) => sel.includes(r))) return null;
  return { rules: SIMILAR_RULES.map((r) => ({ ...r, on: sim.rules.includes(r.id) })), count: sim.refs.length, noun: sim.noun };
}

/** Every option of the bar for the state, in order (empty when what is open has none): an operation's, a Cut's (each part kept or tossed, and joined or separate), a Select similar's rules (`in_670`). */
/** The fillet or chamfer a selected edge or a selected round's face brings up by itself (`autoOp`, `roundOpOf`): not open yet (`s.op` is null) but its choices are shown, so Swap faces and the rest can be set before it is pulled (`in_2230`); pressing one opens it (`sizeKind`, `controller.ts`). */
export function autoRoundOp(s: AppState): Op | null {
  if (s.op || s.tool || s.repeat || s.picking || s.cut) return null;
  if (similarOf(s)) return null; // (the rules of Select similar are on the bar while the selection is what it chose, `in_670`: the round's choices come back when it changes)
  const a = activeOp(s);
  return a && (a.kind === "edge" || (a.kind === "pushpull" && a.edit?.kind === "edgeSize")) ? a : null;
}
export function optionsOf(s: AppState): Option[] {
  const more: Option = { group: "Cutter", id: "more", label: "Draw more cuts", title: "Close the exploded view and go on cutting", on: false, radio: false, action: true, focus: false, intent: { type: "runAction", id: "cutter:more" } };
  if (s.partCut?.preview) return s.partCut.auto ? [more] : [more, 
    { group: "Cutter", id: "apply", label: "Apply cuts", title: "Make the cuts: the part stays in pieces", on: true, radio: false, action: true, focus: false, intent: { type: "runAction", id: "cutter:apply" } },
  ];
  const op = s.op ?? autoRoundOp(s);
  let list: Omit<Option, "focus">[] = [];
  if (op) {
    const size = sizeKinds(s);
    if (size) list = size.map((k) => ({ group: "Size", id: k.id, label: k.label, title: k.title, on: k.on, radio: k.id !== "swap" && k.id !== "sections" && k.id !== "evenWall", ...(k.id === "swap" || k.id === "sections" ? { action: true as const } : {}), intent: { type: "sizeKind", kind: k.id } }));
    else if (op.kind === "loft") list = loftChips(sceneOf(s.session), op).map((k) => ({ group: "Loft", id: k.id, label: k.label, title: k.title, on: k.on, radio: LOFT_RADIO.has(k.id), intent: { type: "loftKind", id: k.id } }));
    else if (scalesBody(op) && s.op) { // the point a scale leaves where it is (`in_2705` point 8): the middle, or one picked on the body. Not ways Tab chooses by landing on them: the second waits for a click, and the first would let a picked point go
      const mid = scaleAboutMiddle(sceneOf(s.session), op) && !s.moverSphere;
      list = [
        { group: SCALE_POINT_WORDS.group, id: "scale:middle", label: SCALE_POINT_WORDS.middle, title: SCALE_POINT_WORDS.middleTitle, on: mid, radio: false, action: true, intent: { type: "runAction", id: "mover:middle" } },
        { group: SCALE_POINT_WORDS.group, id: "scale:point", label: SCALE_POINT_WORDS.point, title: SCALE_POINT_WORDS.pointTitle, on: !mid, radio: false, action: true, intent: { type: "runAction", id: "mover:orient" } },
      ];
    }
    else if (op.kind === "mirror" && op.feat && s.op) list = featureChoice(sceneOf(s.session), op); // a mirror begun on a feature: this feature, or the whole body (`dec_feature_feature_repeat`, `in_2704`)
    else if (op.kind === "sweep") list = sweepChips(op).map((k) => ({ group: "Sweep", id: k.id, label: k.label, title: k.title, on: k.on, radio: true, intent: { type: "sweepPlace", id: k.id } as Intent })); // (where the shape is put against the path, `in_644`)
  } else if (s.tool && drawsConstruction(s.tool.kind)) { // a drawing tool that is on: what it draws is ordinary or construction (`dec_feature_construction_geometry`, `in_2704`)
    list = []; // (no switch on the bar: the Construction tool of the ring switches what it is clicked on, `in_2771`)
  } else if (s.repeat && !s.op && s.repeat.op.target !== "plane" && (s.repeat.op.kind === "linear" || s.repeat.op.kind === "circular")) { // (copies of a body follow it or stand alone, `in_2685`)
    const ind = !!s.repeat.independent;
    // a repeat begun on a feature: this feature, or the whole body (`dec_feature_feature_repeat`, `in_2704`: offered, never chosen without a word). Copies of one feature are made with its body, so Linked or
    // Independent is asked only of a repeat of the whole body
    const what = featureChoice(sceneOf(s.session), s.repeat.op);
    list = s.repeat.op.feat?.on ? what : [
      ...what,
      { group: "Copies", id: "repeat:linked", label: "Linked", title: "Copies follow the body; not editable alone", on: !ind, radio: true, intent: { type: "repeatLink", independent: false } },
      { group: "Copies", id: "repeat:independent", label: "Independent", title: "Independent copies of the body as it is", on: ind, radio: true, intent: { type: "repeatLink", independent: true } },
    ];
  } else if (s.awaiting?.project && !s.tool && !s.repeat && !s.picking && !s.cut) { // Project (`dec_feature_project_edges`): what is projected, and what the lines are to be: none of the three is on until the person chooses
    const p = s.awaiting.project, W = PROJECT_WORDS;
    list = [
      { group: W.whatGroup, id: "project:what:outline", label: W.outline, title: W.outlineTitle, on: p.what === "outline", radio: true, intent: { type: "runAction", id: "project:what:outline" } },
      { group: W.whatGroup, id: "project:what:picked", label: W.picked, title: W.pickedTitle, on: p.what === "picked", radio: true, intent: { type: "runAction", id: "project:what:picked" } },
      { group: W.kindGroup, id: "project:kind:construction", label: W.construction, title: W.constructionTitle, on: p.kind === "construction", radio: true, intent: { type: "runAction", id: "project:kind:construction" } },
      { group: W.kindGroup, id: "project:kind:reference", label: W.reference, title: W.referenceTitle, on: p.kind === "reference", radio: true, intent: { type: "runAction", id: "project:kind:reference" } },
      { group: W.kindGroup, id: "project:kind:real", label: W.real, title: W.realTitle, on: p.kind === "real", radio: true, intent: { type: "runAction", id: "project:kind:real" } },
    ];
  } else if (s.cut && !s.tool && !s.repeat && !s.picking) {
    // the boolean tool: its three switches, then each body's + or − by the body's name (the same as the bubbles, for the keyboard)
    const c = s.cut, group = BOOLEAN_LABEL[c.preset];
    list = [
      ...(["fuse", "discard", "split"] as const).map((k) => ({ group, id: `cut:${k}`, label: SWITCH_WORDS[k].label, title: SWITCH_WORDS[k].title, on: c[k], radio: false, intent: { type: "cut", act: k } as Intent })),
    ];
  } else if (!s.tool && !s.repeat && !s.picking) {
    const sim = similarOf(s);
    if (sim) list = sim.rules.map((r) => ({ group: "Similar", id: r.id, label: r.label, title: r.title, on: r.on, radio: false, intent: { type: "similarRule", rule: r.id } }));
  }
  if (!(s.tool && !op && drawsConstruction(s.tool.kind)) && ((s.moverSphere && moverOp(s)) || s.op?.kind === "revolve")) { // (not on a drawing tool's bar, which has its own switch and never showed these) // the orb's numbers: from the origin, or from a point of its own (`in_2247`)
    list = [...list, { group: "Orb", id: "orb:ref", label: s.orbRef ? "Relative" : "Absolute", title: s.orbRef ? "The orb's numbers are from the point set as 0: press for numbers from the origin" : "The orb's numbers are from the origin (0, 0, 0): press for numbers from a point of your own, where the orb stands now", on: !!s.orbRef, radio: false, action: true, intent: { type: "orbRef", act: "swap" } },
      ...(s.orbRef ? [{ group: "Orb", id: "orb:zero", label: "0 here", title: "Set the orb here as 0, 0, 0", on: false, radio: false, action: true as const, intent: { type: "orbRef", act: "zero" } as Intent }] : [])];
  }
  if (s.partCut && !s.partCut.trim && !s.op) {
    const cutter = (id: string, label: string, title: string, run: string): Omit<Option, "focus"> => ({ group: "Cutter", id, label, title, on: false, radio: false, action: true, intent: { type: "runAction", id: run } });
    list = [...list, cutter("plane", "+ Cut plane", "Add a flat cut plane through the part, to move and turn", "cutter:plane"),
      ...(s.partCut.auto ? [] : [cutter("auto", "Auto cut", "Split the part into pieces automatically", "cutter:auto")]),
      ...(s.partCut.picked ? [cutter("copy", "Copy", "Copy the selected cut plane", "clipboard:copy")] : []),
      ...(s.sheetClip ? [cutter("paste", "Paste", "Paste the copied cut plane beside it", "clipboard:paste")] : [])];
  }
  if (s.partCut && !s.partCut.auto && !s.partCut.trim && !s.op && s.partCut.lines.length) list = [...list, { group: "Cutter", id: "preview", label: "Preview cuts", title: "See the pieces drawn apart before cutting", on: false, radio: false, action: true, intent: { type: "runAction", id: "cutter:show" } }];
  const sig = list.map((o) => o.id).join(",");
  const at = s.optionAt && s.optionAt.sig === sig ? s.optionAt.index : -1; // (a place kept for another set of options is not this one's)
  return list.map((o, i) => ({ ...o, focus: i === at }));
}

/** Tab (`dir` 1) or Shift+Tab (-1): the option the focus goes to, round; choosing it when it is a choice between ways, only lighting it when it is a switch. Null when there are fewer than two options. */
export function stepOption(s: AppState, dir: 1 | -1): { optionAt: NonNullable<AppState["optionAt"]>; intent: Intent | null } | null {
  const all = optionsOf(s);
  if (all.length < 2) return null;
  const focus = all.findIndex((o) => o.focus);
  // from the one that is on, as a first Tab goes to the next; a first Shift+Tab goes back from the last one that is on (the way, after the Fillet and Chamfer chips, `in_2130`), not from the first, which would wrap past the ways to the end of the ring
  const radiosOn = all.map((o, i) => (o.radio && o.on ? i : -1)).filter((i) => i >= 0);
  const now = focus >= 0 ? focus : radiosOn.length ? (dir === 1 ? radiosOn[0]! : radiosOn[radiosOn.length - 1]!) : -1;
  const index = (now + dir + all.length) % all.length;
  const o = all[index]!;
  return { optionAt: { index, sig: all.map((q) => q.id).join(",") }, intent: o.radio ? o.intent : null };
}

/** Shift+Enter: what the option the focus is on does when it is a switch or an action (the choices between ways are chosen as the focus lands). Null when there is no such option. */
export function activateOption(s: AppState): Intent | null {
  const o = optionsOf(s).find((q) => q.focus);
  return o && !o.radio ? o.intent : null;
}
