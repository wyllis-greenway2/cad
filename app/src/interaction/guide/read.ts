// What the guide reads of the app each picture (`dec_learn_guide`): the state in, the plain record of `facts.ts` out. This is the one place that knows how the app's state says "a circle is drawn" or "a figure is picked", so when the app changes this is where the guide is brought along.
import type { AppState } from "../control/state.ts";
import { optionsOf } from "../options.ts";
import { scaleAboutMiddle } from "../scalepoint.ts";
import { activeOp, gizmoOf } from "../control/handles.ts";
import { edgeIsChamfer, sectionsOf, valueOf } from "../operations.ts";
import { advanceOf, axisOf } from "../revolve.ts";
import { scene, selection } from "../session.ts";
import type { Ref } from "../../shared/ref.ts";
import { gearFields, meshSuggestion } from "../tools.ts";
import { modelFields } from "../../operation/modelkinds.ts";
import { sketchesOfStep, sketchShown } from "../../operation/ownership.ts";
import { canRedoOn } from "../../operation/history.ts";
import { offsetOf } from "../camera.ts";
import { dot, normalize } from "../../math/vec.ts";
import type { Facts, StepFact } from "./facts.ts";
import { PASS_NONE } from "./pass.ts";
import { moverOp } from "../control/pose.ts";
import { modelChanged } from "../modeltool.ts";
import { liveRepeat, patternValues } from "../pattern.ts";
import { groupsOf } from "../../operation/groups.ts";

/** the kinds of step the lessons name (the app's `Step.type` on the left) */
const KIND: Record<string, string> = { extrude: "extrude", pushPull: "push", edgeMod: "round", move: "move", rotate: "turn" };

/** what the drawing lessons read of the sketch (`Facts.draw`) */
function drawFacts(sc: ReturnType<typeof scene>, s: AppState): NonNullable<Facts["draw"]> {
  const own = Object.values(sc.parts).filter((p) => p.origin === "drawn" && !(p as { derived?: unknown }).derived),
    lines = own.filter((p): p is Extract<typeof p, { kind: "line" }> => p.kind === "line"),
    circles = own.filter((p): p is Extract<typeof p, { kind: "circle" }> => p.kind === "circle"),
    n = (x: number) => Math.round(x * 100) / 100;
  return {
    held: sc.relations.filter((r) => (r.kind === "length" || r.kind === "radius" || r.kind === "diameter" || r.kind === "arcAngle") && r.locked !== false && r.value !== undefined).map((r) => n(Number(r.value))).sort((a, b) => a - b),
    at: [...own.filter((p): p is Extract<typeof p, { kind: "corner" }> => p.kind === "corner").map((p) => p.at.map(n).join()), ...circles.map((c) => `r${n(c.radius)}`), ...lines.filter((l) => l.spline).map((l) => l.spline!.flat().map(n).join())].join(";"),
    curves: lines.length + circles.length,
    construction: [...lines, ...circles].filter((p) => p.construction).length,
    splinePts: lines.reduce((t, l) => t + (l.spline?.length ?? 0), 0),
    faces: own.filter((p) => p.kind === "face").length,
    texts: sc.texts?.length ? JSON.stringify(sc.texts) : "",
    typed: [s.tool?.typed[0] ?? "", s.tool?.typed[1] ?? ""],
    field: s.tool?.field ?? 0,
    facesPicked: s.session.click.selection.filter((x) => sc.parts[x]?.kind === "face" && sc.parts[x]?.origin === "drawn").length,
    pickedHeld: sc.relations.filter((r) => r.locked !== false && r.value !== undefined && r.parts.some((x) => s.session.click.selection.includes(x))).map((r) => n(Number(r.value))),
  };
}

/** the factors of the stretch that was the last thing done (alone or in a batch), or nothing */
function lastStretch(s: AppState): readonly number[] | undefined {
  const c = s.session.history.commands[s.session.history.cursor - 1],
    one = c?.type === "batch" ? c.commands.find((x) => x.type === "stretch") : c;
  return one?.type === "stretch" ? one.factors : undefined;
}

/** every number of a record's `spec`, one `key=value` each (the ones inside `bevel`, `worm`, `sprocket`, ... by their own names) */
const numbersOf = (spec: object): string[] => Object.entries(spec).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? numbersOf(v) : [`${k}=${typeof v === "number" ? Math.round(v * 1000) / 1000 : String(v)}`]));

/** the gear box of the armed gear tool (`Facts.gearBox`) */
function gearBoxFacts(sc: ReturnType<typeof scene>, s: AppState): Facts["gearBox"] {
  const t = s.tool, g = t?.kind === "gear" ? t.gear : undefined;
  if (!t || !g) return undefined;
  return { typed: Object.fromEntries(gearFields(g).flatMap((f, i) => ((g.typed[i] ?? "") !== "" ? [[f.key, g.typed[i]!]] : []))), sized: !!t.sized, editing: g.editing !== undefined, mesh: !!g.mesh, suggest: !!meshSuggestion(sc, t) };
}

/** the facts of this picture; `ring` is what the ring on the page shows (it is the page's, not the state's), and so is `game`: game mode and what was done in this flight (`flight.ts`) */
export function factsOf(s: AppState, ring: Facts["ring"], game: Facts["game"], rim: Facts["rim"] = { fillet: false, chamfer: false }): Facts {
  const sc = scene(s.session),
    parts = Object.values(sc.parts),
    planes = new Map(parts.filter((p) => p.kind === "plane").map((p) => [p.ref, p])),
    onFace = (ref: Ref | null): boolean => {
      const p = ref ? planes.get(ref) : undefined;
      return !!p && p.kind === "plane" && !!p.face;
    };
  let circles = 0,
    faceCircles = 0,
    facePlanes = 0,
    bodies = 0;
  for (const p of parts) {
    if (p.kind === "circle" && p.origin === "drawn" && !p.derived) {
      circles++;
      if (onFace(p.plane)) faceCircles++;
    } else if (p.kind === "plane" && p.face && p.origin !== "body") facePlanes++;
    else if (p.kind === "body") bodies++;
  }
  const sel = selection(s.session).map((r) => sc.parts[r]).filter((p) => !!p),
    steps: StepFact[] = sc.steps.map((st) => ({ id: st.id, kind: KIND[st.type] ?? st.type, params: st.params, made: st.parts, ...(st.type === "edgeMod" ? { mode: String(st.params.mode), two: st.params.d2 !== undefined, vary: st.params.end !== undefined || !!st.params.sizes, uneven: Number(st.params.even ?? 1) === 0, size: Number(st.params.value) } : st.type === "hollow" ? { mode: Number(st.params.thickness) < 0 ? "out" : "in", wall: Number(st.params.thickness), keep: st.params.mode === "keep" } : st.type === "extrude" || st.type === "pushPull" ? { both: Number(st.params.both ?? 0) === 1, locked: Number(st.params.locked ?? 0) === 1 } : {}) }));
  const g = gizmoOf(s),
    mop = s.op ?? activeOp(s); // (the mover's mode: the open or the brought-up operation of a body, `modeSwitchOf` in `frame.ts`)
  const eop = mop?.kind === "edge" ? mop : null;
  const drawn = parts.filter((p) => p.kind === "circle" && p.origin === "drawn" && !p.derived) as Extract<(typeof parts)[number], { kind: "circle" }>[];
  const at = (c: (typeof drawn)[number]) => { const q = sc.parts[c.center]; return q && q.kind === "corner" ? q.at : null; };
  const coaxial = drawn.some((a, i) => drawn.some((b, j) => j > i && (a.sketch === b.sketch || a.plane === b.plane) && Math.abs(a.radius - b.radius) > 1e-6 && (() => { const x = at(a), y = at(b); return !!x && !!y && Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 0.01; })()));
  const diam = sc.relations.filter((r) => r.kind === "diameter" && r.parts.length === 1 && sc.parts[r.parts[0]!]?.kind === "circle");
  return {
    ring,
    straight: s.cam.straight || Math.abs(s.cam.elevation) > 1.45 || (!!s.sketchOn && Math.abs(dot(normalize(offsetOf(s.cam)), s.sketchOn.n)) > 0.97), // (a flat view: straight, or looking straight along a world axis, or square to the plane being sketched on)
    sketching: !!s.sketchOn,
    tool: s.tool?.kind ?? null,
    circles,
    faceCircles,
    facePlanes,
    region: sel.some((p) => p!.kind === "face" && p!.origin === "drawn"),
    arrow: !!g?.handles.some((h) => h.kind === "arrow"),
    mover: mop && mop.target === "body" && !!g && g.handles.some((h) => h.kind === "orb") ? (mop.kind === "move" ? "move" : mop.kind === "rotate" ? "rotate" : "none") : "none",
    circlesPicked: sel.filter((p) => p!.kind === "circle" && p!.origin === "drawn").length,
    pick: {
      whole: sel.some((p) => p!.kind === "body"),
      faces: sel.filter((p) => p!.kind === "plane" && p!.origin === "body").length,
      flat: sel.filter((p) => p!.kind === "plane" && p!.origin === "body" && !p!.curved && !p!.rounded && !p!.round && !p!.sphere && !p!.cone).length, // (a top or a bottom, not a wall, a cone or a fillet)
      side: sel.filter((p) => p!.kind === "plane" && p!.origin === "body" && (!!p!.curved || !!p!.round)).length, // (a round wall: the one whose arrow changes a diameter)
      edges: sel.filter((p) => p!.kind === "line" && p!.origin === "body").length,
    },
    steps,
    bodies,
    history: s.panel === "history",
    pending: !!s.op && (s.op.value !== null || s.op.typed !== ""),
    ...(s.session.message?.startsWith("its number is locked") ? { lockSaid: true } : {}), // i18n:ok the app's own message, not shown from here
    ...(s.op?.kind === "extrude" ? { half: s.handleSel, bothWays: !!s.op.twoWay } : {}),
    ...(s.op?.kind === "scale" ? { factors: s.op.axes ?? [valueOf(s.op) ?? 1, valueOf(s.op) ?? 1, valueOf(s.op) ?? 1], axesHeld: s.lockAxes.length, placing: !!s.moverSphere, offMiddle: !scaleAboutMiddle(sc, s.op) } : {}),
    cursor: s.session.history.cursor,
    wallPull: !!s.op && s.op.kind === "pushpull" && (!!s.op.curved || !!s.op.rounded),
    flatPull: !!s.op && s.op.kind === "pushpull" && !s.op.curved && !s.op.rounded,
    panel: s.panel ?? null,
    editing: !!s.sketchOn && (!!s.sketchOn.edit || (steps.some((x) => x.kind === "extrude") && facePlanes === 0)), // (a sketch opened again; or a sketch of a model that has a solid, on the plane: choosing a tool in it must not look like leaving it)
    cut: !!s.sketchOn && !s.sketchOn.off,
    faceSketching: !!s.sketchOn && (() => { const q = sc.parts[s.sketchOn.ref]; return q?.kind === "plane" && (q.origin === "body" || !!q.face); })(),
    redoable: canRedoOn(s.session.history),
    pulled: !!s.tool && s.tool.points.length === 1 && !!s.tool.cursor && Math.hypot(s.tool.cursor[0] - s.tool.points[0]![0], s.tool.cursor[1] - s.tool.points[0]![1], s.tool.cursor[2] - s.tool.points[0]![2]) > 1, // (a figure's size is being pulled out from its first point, a finger's pull tab: the circle is made by the tap or the pulsing button after)
    eyes: 0,
    hiddenBodies: (sc.hiddenBodies ?? []).filter((r) => sc.parts[r]?.kind === "body").length,
    bodyEyes: 0, // (the page counts them: `learn.ts`)
    pass: PASS_NONE, // (the page remembers it: `learn.ts`)
    offers: 0,
    tabs: 0, // (the page counts them: `learn.ts`)
    shown: !!s.showSketch || sc.steps.some((st) => sketchesOfStep(sc, st).some((k) => sketchShown(sc, k))), // (a sketch's eye is open: through a step, or the person's own eye on its row)
    offsets: parts.filter((p) => p.kind === "plane" && p.origin === "drawn" && !p.face && !p.section).length,
    coaxial,
    pickedCircle: sel.some((p) => (p!.kind === "circle" && p!.origin === "drawn") || (p!.kind === "line" && p!.origin === "body" && !!p!.circle)), // (the rim of the body that lies on the drawn circle is the same place: a click that cycled to it picks the circle too)
    joined: sc.relations.some((r) => (r.kind === "concentric" && r.parts.length >= 2 && r.parts.some((x) => drawn.some((c) => c.ref === x)) && r.parts.every((x) => drawn.some((c) => c.ref === x) || (() => { const q = sc.parts[x]; return q?.kind === "line" && q.origin === "body" && !!q.circle; })())) /* (the new circle's centre snapped to the rim of the body, which lies on the first circle: concentric with that rim is concentric with it) */ || (r.kind === "coincident" && r.parts.length === 2 && r.parts.every((x) => drawn.some((c) => c.center === x)))),
    diameters: diam.length,
    locked: diam.filter((r) => r.locked).length,
    busy: !!s.drag || s.fieldFocus,
    dragging: !!s.drag,
    typing: !!s.fieldFocus,
    xf: ((o) => ({ axis: o && "axis" in o ? Number(o.axis) : -1, held: s.lockAxes.length, orient: !!s.moverSphere, placed: !!o?.pivot, gap: s.alignGap ?? "", typed: o?.typed ?? "", moved: !!o?.free?.some((v) => v !== 0), rotTyped: !!o?.rot?.some((v) => v !== "") }))(moverOp(s)),
    ...(s.repeat && (s.repeat.op.kind === "linear" || s.repeat.op.kind === "circular") ? { rep: ((v: number[], a: number) => (s.repeat.op.kind === "circular" ? { round: true, count: v[0] ?? 0, apart: 0, angle: v[1] ?? 0, indep: !!s.repeat.independent, cx: patternValues(liveRepeat(sc, s.repeat))[3] ?? 0, ball: !!s.moverSphere } : { round: false, count: v[2 * a] ?? 0, apart: Math.abs(v[2 * a + 1] ?? 0), angle: 0, indep: !!s.repeat.independent }))(patternValues(s.repeat.op), s.repeat.op.along ?? 0) } : {}),
    ...(s.op?.kind === "mirror" && s.op.mirrorAt ? { mir: { axis: s.op.mirrorAxis ?? 0, at: s.op.mirrorAt[s.op.mirrorAxis ?? 0]!, turned: !!s.op.frame } } : {}),
    ...(s.tool?.kind === "model" && s.tool.model ? { box: { typed: s.tool.model.typed, made: s.tool.model.made?.to !== undefined, changed: modelChanged(s.tool) } } : {}),
    ...(s.motion ? { play: { playing: s.motion.playing, reversed: s.motion.speed < 0, speed: s.motion.speedK ?? 1 } } : {}),
    ...(s.op?.kind === "revolve" && s.op.pivot ? { rev: { at: s.op.pivot, dir: axisOf(s.op)!.d, pinned: !!s.orbPinned, angle: valueOf(s.op) ?? 0, advance: advanceOf(s.op), relative: !!s.orbRef, sel: s.handleSel, typed: s.op.typed, advTyped: s.op.advTyped ?? "", field: s.op.revField ?? 0, fromRef: s.orbRef ? Math.hypot(s.op.pivot[0] - s.orbRef[0], s.op.pivot[1] - s.orbRef[1], s.op.pivot[2] - s.orbRef[2]) : null } } : {}),
    ...(eop ? { edge: { opened: !!s.op, again: !!eop.roundStep, size: Math.abs(valueOf(eop) ?? 0), typed: eop.typed !== "", edges: eop.parts.length, end: (eop.endTyped ?? "") !== "", stops: !!eop.stops?.some((x) => !!x), sections: sectionsOf(eop), face: (eop.dfaceIx ?? 0) % 2 } } : {}),
    game: { on: game.on, held: game.held, looked: game.looked, arrows: game.arrows, keys: game.keys, flew: game.flew },
    rim,
    round: s.op?.kind === "edge" ? (edgeIsChamfer(s.op) ? "chamfer" : "fillet") : null,
    bar: null, // (the page says it: `learn.ts`)
    heights: parts.flatMap((p) => (p.kind === "plane" && p.origin === "drawn" && !p.face && !p.section ? [p.at[2]] : [])),
    projected: sc.projections?.length ?? 0,
    stretched: lastStretch(s),
    repeats: (sc.patterns ?? []).map((p) => p.kind),
    picked: sel.length,
    ...(s.op?.kind === "hollow" && s.op.hollowMode ? { hollowMode: s.op.hollowMode } : {}),
    linesChosen: !!s.awaiting?.project?.kind,
    ...(s.cut?.whole?.mode === "subtract" ? { cutting: true, cutTargets: s.cut.whole.targets ?? 1, cutSwapped: s.cut.bodies[0] !== sel.find((p) => p!.kind === "body")?.ref } : {}),
    asksBodies: s.awaiting?.id === "combine:subtract",
    partsKept: s.cut?.keep.length ?? 0,
    asking: false, // (the page says it: `learn.ts`)
    toolPoints: s.tool?.points.length ?? 0,
    toolSized: !!s.tool?.sized,
    modelMade: s.tool?.model?.made?.to !== undefined,
    modelMaking: !!s.tool?.model?.made && s.tool.model.made.to === undefined,
    curvesPicked: sel.filter((p) => p!.origin === "drawn" && (p!.kind === "line" || p!.kind === "circle")).length,
    bodiesPicked: sel.filter((p) => p!.kind === "body").length,
    relations: sc.relations.map((r) => r.kind),
    dims: sc.relations.flatMap((r) => (r.value === undefined ? [] : [`${r.kind}=${Math.round(Number(r.value) * 100) / 100}${r.locked === false ? "" : "L"}${r.link ? `@${r.link}` : ""}`])),
    focus: !!s.focus,
    lapsed: sc.relations.filter((r) => r.lapsed).length,
    refused: !!s.flash?.victims.length,
    things: [...(s.clipboard?.length && bodies >= 2 ? ["pasted"] : []), ...(sc.glue ?? []).map(() => "glue"), ...(sc.hard ?? []).map(() => "hard"), ...Object.keys(sc.materials ?? {}).map(() => "material"), ...(sc.pivots ?? []).map(() => "pivot"), ...(sc.couplings ?? []).map(() => "couple"), ...(sc.patterns ?? []).map(() => "pattern"), ...sc.steps.filter((x) => x.type === "pattern").map(() => "bodyrepeat"), ...sc.steps.filter((x) => x.type === "combine" && String(x.params.kept ?? "") !== "").map(() => "keptbody"), ...(s.panel === "constraints" ? ["mateslist"] : []), ...(s.motion ? ["motion"] : []), ...parts.filter((p) => p.kind === "plane" && !!p.section).map(() => "section"), ...(s.clipboard?.length ? ["copied"] : []), ...(s.showAllConstraints ? ["allcons"] : []), ...(sc.fixed ?? []).map(() => "fixed"), ...groupsOf(sc).map(() => "group"), ...(s.isolated.length ? ["isolated"] : []), ...(s.exploded !== null ? ["exploded"] : []), ...(s.exploded !== null && s.explodePicks.length ? ["explodepick"] : []), ...(Object.keys(s.explodeKept?.moves ?? {}).length ? ["explodemoved"] : []), ...(s.offersAll ? ["offersall"] : []), ...(s.tool?.kind === "model" ? ["modelbox"] : []), ...(sc.couplings ?? []).filter((q) => Math.abs(q.ratio) !== 1).map(() => "ratio"), ...parts.filter((p) => p.kind === "body").map(() => "body"), ...(s.orbRef ? ["orbref"] : []), ...(s.alignGap ? ["gap"] : [])],
    draw: drawFacts(sc, s),
    ...(s.tool?.kind === "gear" ? { gearBox: gearBoxFacts(sc, s) } : {}),
    gears: [...(sc.gears ?? []).flatMap((g) => [...numbersOf(g.spec), ...(!g.spec.width && !g.spec.wheel && !g.spec.worm && !g.spec.bevel && !g.spec.cam ? ["flat=1"] : [])]), ...(sc.planetaries ?? []).flatMap((q) => numbersOf(q.spec).map((n) => `set:${n}`)), ...(sc.keyways ?? []).map((k) => `key:kind=${k.nums.kind}`)],
    ...(s.tool?.kind === "model" && (s.tool.model?.kind === "keyhole" || s.tool.model?.kind === "keyshaft") ? { keyShape: Number(s.tool.model.typed[1 + modelFields(s.tool.model.kind).findIndex((f) => f.key === "kind")] || 0) } : {}),
    pushed: sc.steps.reduce((n, st) => n + (st.type === "extrude" || st.type === "pushPull" ? Number(st.params.depth ?? 0) : 0), 0),
    options: [...optionsOf(s).filter((o) => o.on).map((o) => o.id), ...(s.op?.kind === "loft" && s.op.loftGaps?.some((g) => g) ? ["gap"] : [])],
    sizes: s.session.history.commands.slice(0, s.session.history.cursor).reduce((n, c) => n + (c.type === "setRadius" ? 1 : c.type === "batch" ? c.commands.filter((x) => x.type === "setRadius").length : 0), 0),
  };
}
