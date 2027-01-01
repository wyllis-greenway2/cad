// What to draw for the current state: one plain description the view, the chip, the badges and the controls draw from. All the decisions about what is shown
// (the big axes or the compass, which plane's grid, whether badges give way to a tool or operation) are made here, so the UI only draws.
import { connectionAt } from "./connect.ts";
import { isCutSketch } from "../operation/sketchnames.ts";
import { lengthSetText } from "../shared/units.ts";
import { cutPlanes, surfaceRun, planCut, cutMarkAt, cutGizmo } from "./control/cutter.ts";
import { liveLength } from "../shared/units.ts";
import { faceSizes, meshWithClearances, sceneWithClearances, type FaceSizes } from "./fitview.ts";
import { fitGhosts, fitPreview, type FitGhost, fitNumber } from "./fits.ts";
import { plainError, brokenError, canRepick, skippedNamed, skippedRow } from "./stepwords.ts";
import { offerKeep } from "./keep.ts";
import { repickOf, offerRepick, BARE, type Repick } from "./repick.ts";
import { canRedoOn } from "../operation/history.ts";
import { keywayOf } from "./keywaymesh.ts";
import { fixOffered } from "./fixmotion.ts";
import { cutParts, cutStep, BOOLEAN_LABEL } from "./cut.ts";
import { projectPreviewCommand } from "./project.ts";
import { pieceMiddle } from "../operation/trim.ts";
import type { Ref } from "../shared/ref.ts";
import { worldRef } from "../shared/ref.ts";
import type { Gizmo } from "./gizmo.ts";
import { cutHead, panelOf, markUnsure, markIsolated, sketchLabel, bodyLabel, regionSketches, stepLabel, clipName } from "./panels.ts";
import { patternCentre, liveRepeat } from "./pattern.ts";
import type { Panel } from "./panels.ts";
import { stepOfSelection } from "./facestep.ts";
import { drawnApart, explodeMoves, splitOfBody } from "./explode.ts";
import { screwAndHole } from "./screwin.ts";
import { holeChipOf } from "./fastenercut.ts";
import { openExplosion } from "../operation/explosion.ts";
import { SCREW_ID, apartNote, explodeHandles, isolatedNow, whyNoIsolate } from "./control/assembly.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { lookup, usesFigures } from "../operation/scene.ts";
import { normalOfPlane } from "../operation/part.ts";
import { objectOf, planeOf, inHiddenBody } from "./objects.ts";
import type { Plane, Part } from "../operation/part.ts";
import type { Camera } from "./camera.ts";
import { offsetOf, nearTolMm, projector, gizmoScale, basis } from "./camera.ts";
import { dot, cross, normalize, add, sub, scale } from "../math/vec.ts";
import { apply, bodyKeyOf, hiddenRefsOf } from "../operation/commands.ts";
import { outlineOf } from "../operation/part.ts";
import { seenIn } from "./picking.ts";
import { tapeAnnotations } from "./tape.ts";
import { thinPlacesOf } from "./measure.ts";
import { mateStatus } from "../operation/mates.ts";
import { jointRigid, constrainedMotion } from "./mate.ts";
import { jointMatrix, followMatrix } from "./motion.ts";
import { linksOf } from "../operation/coupling.ts";
import { animatedBodies } from "../operation/gearcouple.ts";
import { pivotOfBody } from "../operation/pivot.ts";
import { jointOf as jointOfMate } from "./mate.ts";
import { turnRefused } from "./revolve.ts";
import { cutGhosts } from "./cutghost.ts";
import { wallBase, wallGhost, bodyOfFaces, bodyOfPoint, ghostShare, recordGhost, ghostAllowed, GHOST_GOOD_SHARE } from "./arrowghost.ts";
import { gearOfSelection } from "../operation/gearscene.ts";
import { planetaryOfGear } from "../operation/planetary.ts";
import { canHelix, finish as finishTool, mergeGuides, variantOf, gearFields, type GearState } from "./tools.ts";

/** what the guide and Teach me call an armed gear tool: the icon of its ring item (`dec_mini_lessons`); a Mesh tool, the icon of its item on the gear */
const GEAR_TEACH: Record<string, string> = { gear: "gear", ring: "ringgear", rack: "rack", planetary: "planetary", bevel: "bevelgear", spiral: "spiralbevel", crown: "crowngear", face: "facegear", clock: "clockgear", clockring: "clockring", clockrack: "clockrack", gt2: "txtGT2", gt3: "txtGT3", sprocket: "sprocket", isosprocket: "isosprocket" };
function gearTeach(g: GearState): string {
  if (g.mesh) return g.mesh.rack ? "meshrack" : g.mesh.ring ? "meshring" : "meshgear";
  if (g.worm) return "worm";
  if (g.wheel) return "wormwheel";
  if (g.pulley === "HTD5M") return "txt5M";
  if (g.pulley === "HTD8M") return "txt8M";
  const v = variantOf(g);
  return v === "spiral" && !g.editing && (g.typed[gearFields(g).findIndex((f) => f.key === "hypoid")] ?? "") !== "" ? "hypoidbevel" : GEAR_TEACH[v] ?? "gear";
}
import { hasBody } from "../operation/gear.ts";
import { hardMotion, hardNote, limitedOp, hardCollision, hardOverlaps, hardNames } from "./hard.ts";
import type { KernelResult } from "./engine.ts";
import { withCorner, sideHeldBack, takesWholeBody, deleteBodyOf } from "./runop.ts";
import { scene as sceneOf, selection as selectionOf, previewCommand, previewRefusal, undoLast } from "./session.ts";
import type { Session } from "./session.ts";
import { graphOf, sketchFreedom } from "./engine.ts";
import type { KernelGraph } from "./engine.ts";
import { similarWords } from "./similar.ts";
import { loftChips, loftStarts } from "./loft.ts";
import { sweepChips } from "./sweep.ts";
import { sizeKinds, optionsOf, similarOf, autoRoundOp } from "./options.ts";
import { noticesOf, SLOW_ANSWER_MS } from "./notice.ts";
import { linkedSideHeld, sharedSideOf, faceEdit } from "./faceedit.ts";
import { sharedSideNote } from "./linkstate.ts";
import { prismBase, prismTool, tubeTool, revolveTool, regionTool, prismDrop, tubeDrop, keysDrop, type ToolFrame, type PrismBase, type ToolShape } from "./toolpreview.ts";
import { sweepOf, revolveOf } from "./lean.ts";
import { regionFor } from "./regions.ts";
import type { Step } from "../operation/scene.ts";
import { neighbourSurfaces, surfacePoint, type Surface, type FaceRecord } from "./neighbours.ts";
import { sketchShown, sketchOfSelection, planeOfSketch, sketchIdOf, consumed, toolSketchIds } from "../operation/ownership.ts";
import type { Notice, NoticeAction } from "./notice.ts";
import type { Option } from "./options.ts";
import { sweepStart } from "./sweep.ts";
import { moverOp } from "./control/pose.ts";
import { SCALE_POINT_WORDS, scalesBody, sizeTypedNow } from "./scalepoint.ts";
import { mirrorPlane } from "./mirror.ts";
import { refusedNow, nothingLeft, pushedThrough, takesOld, startOp, pickingHint, opCommand, bodyMotion, valueOf, sizeShown, chosenFace, extrudeCap, LINKED_SIDE } from "./operations.ts";
import { actionsFor } from "./actions.ts";
import { matrixOf, applyPoint, NONE } from "../operation/frames.ts";
import type { Rigid } from "../operation/frames.ts";
import type { Command } from "../operation/commands.ts";
import { saidOf } from "./engine.ts";
import type { CompileOutcome } from "./engine.ts";
import type { AppState } from "./control/state.ts";
import { pickPlaneOf, foreignSelection } from "./control/state.ts";
import { gridPlaneOf } from "./control/viewing.ts";
import { partsOfRow } from "./control/modal.ts";
import { nothingInView } from "./lastseen.ts";
import { gridFor } from "./grid.ts";
import { WORLD_NAMES, paneCorners } from "./panes.ts";
import type { WorldName } from "./panes.ts";
import { settings } from "../shared/settings.ts";
import { t, translateText } from "../shared/i18n.ts";
import { viewOf } from "./toolpathview.ts";
import type { ToolpathView } from "./toolpathview.ts";
import type { Toolpath } from "../manufacturing/index.ts";

/** The preview as lines, made again only when the toolpath or the position changes (the frame is made often). */
let lastPreview: { tp: Toolpath; at: number; view: ToolpathView } | null = null;
const previewView = (tp: Toolpath, at: number): ToolpathView => (lastPreview && lastPreview.tp === tp && lastPreview.at === at ? lastPreview.view : (lastPreview = { tp, at, view: viewOf(tp, at) }).view);
import type { Grid } from "./grid.ts";
import { annotationsFor, annotationsOf, annotationsOfBodies, annotationsOfSketch, focusParts, withDimArrows, offerAnnotations, withAppliedToggle } from "./annotations.ts";
import { suggestionsFor, alignOffers, bodyAlignOffers, lockOffers, recentOffers, offerMoves, OFFER_ALL } from "./suggest.ts";
import { alignPose, bodyTrisAt, alignBodiesGhost } from "./align.ts";
import { surfaceTriangles } from "./surfaces.ts";
import { barOf } from "./bar.ts";
import { constructionOf } from "./construction.ts";
import { textOfSelection, textAnchor } from "./texttool.ts";
import { bodiesOfSelection } from "./objects.ts";
import type { Bar, BarFacts } from "./bar.ts";
import type { Suggestions } from "./suggest.ts";
import type { Annotation } from "./annotations.ts";
import { newFaces, sectionQuad, squareOf, sectionNow, cutsNow } from "./control/section.ts";
import { buildingText } from "./modeltool.ts";
import { inUnits, entryOf, revolveEntries, loftEntries, previewFor, repeatEntries, moveEntries, moverPlaceEntries, mirrorEntries, scaleEntries, stationEntries } from "./entry.ts";
import { helperOf } from "./pattern.ts";
import type { Entry } from "./entry.ts";
import type { Preview } from "./tools.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import { gizmoOf, activeOp } from "./control/handles.ts";
import type { Op } from "./operations.ts";
import { followed, moveOffset, hasGizmo, handleMiddle, handleTip } from "./gizmo.ts";
import { crossing } from "./boxselect.ts";
import type { Handle } from "./gizmo.ts";
import { standIns } from "./standin.ts";
import { partIndex } from "../operation/partindex.ts";
import type { StandIn } from "./standin.ts";
import { solidPicture } from "./control/solids.ts";
import { SOLIDS } from "../operation/solidshapes.ts";

/** A refused change, while it flashes: how far through it is (0 to 1), the constraints it would have broken (red, fading), the ones that tried (they shake), and the parts of the broken ones. */
export interface FlashFrame { t: number; victims: string[]; culprits: string[]; parts: Ref[]; /** constraints that already held when asked for again: green, fading (`in_1103`) */ green?: string[]; greenParts?: Ref[]; /** constraints that went with a deleted part: their bubbles pop (`in_1168`) */ popped?: string[]; ghosts?: Annotation[] }

const animatedMemo = new WeakMap<Scene, Map<Ref, Ref>>();
/** The bodies hooked up to an animation (`gearcouple.ts`), worked out once for each scene. */
const animated = (sc: Scene): Map<Ref, Ref> => { let m = animatedMemo.get(sc); if (!m) { m = animatedBodies(sc); animatedMemo.set(sc, m); } return m; };
/** The bodies that yield by contact whose rest can be set: a pivoted body (`Pivot.rest`) or the first body of a coaxial mate (the joint's `turnRest`), that turn. */
const springsOf = (sc: Scene, m: NonNullable<AppState["motion"]>): { ref: string; name: string; rest: number | null }[] =>
  (m.contact?.pushables ?? []).flatMap((p) => {
    if (p.kind !== "turn") return [];
    const body = sc.parts[p.body];
    const name = body?.kind === "body" && body.id ? body.id : p.body;
    const pv = pivotOfBody(sc, p.body);
    if (pv) return [{ ref: p.body, name, rest: pv.rest ?? null }];
    const j = p.mate ? jointOfMate(sc, p.mate)?.turn : undefined;
    return j ? [{ ref: p.body, name, rest: j.rest ?? null }] : [];
  });
const IDENTITY16 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** The matrix a motion draws a body by: the driver's, or a follower's (a gear it turns, a rod it slides, a body that yields); null for a body that stays. */
const motionMatrixOf = (m: NonNullable<AppState["motion"]>, body: Ref): number[] | null => {
  if (m.body === body) return jointMatrix(m, m.amount);
  const fo = [...m.follows, ...(m.yields ?? [])].find((f) => f.body === body);
  return fo ? followMatrix(fo, m.amount) : null;
};
/** The matrix the selection is drawn by while a motion plays (`in_984`): the one matrix of the selected bodies when they all have it (a body that stays has none: the identity); the identity when they differ, so a highlight is never moved by the matrix of another body than its own. */
const selectionMatrixOf = (m: NonNullable<AppState["motion"]>, bodies: ReadonlySet<Ref>): number[] => {
  const all = [...bodies].map((b) => motionMatrixOf(m, b) ?? IDENTITY16);
  return all.length && all.every((x) => x.every((v, i) => Math.abs(v - all[0]![i]!) < 1e-9)) ? all[0]! : IDENTITY16;
};
/** What the bar shows: a joint with no stops that turns goes round and round, so the number is kept within half a turn either way (it would otherwise grow without end, and the slider has its ends at the half turns). */
/** A number for the bar that is always the same width (`in_961`): one decimal, always (not "-78" one frame and "-83.2" the next), padded on the left with figure spaces (as wide as a digit) to the width of "-100.5", so the words round it do not move as it changes. */
const steadyNumber = (x: number): string => { const t = (Math.abs(x) < 0.05 ? 0 : x).toFixed(1); return t.padStart(6, "\u2007"); };
const shownAmount = (m: NonNullable<AppState["motion"]>): number => (m.free && m.kind === "turn" ? ((((m.amount + 180) % 360) + 360) % 360) - 180 : m.amount);
export interface GizmoFrame { handles: Handle[]; hover: string | null; active: string | null; chosen?: string | null; locked?: string[]; /** the handle that pulses teal: the mover's sphere while it is the thing being oriented (`in_421`) */ pulse?: string }

export interface Frame {
  scene: Scene;
  mesh: KernelResult["mesh"];
  /** the kernel's answer that an open operation's preview is drawn from: the page tells the kernel that this is what is on the screen, so that what stands in while the next size is worked out is this and not an answer of an earlier size (`in_2571`) */
  answer?: KernelResult;
  /** the tool of a pending pull or push: the volume it adds or takes, drawn with the body as it was (`dec_tool_preview`) */
  pending: ToolFrame | null;
  /** the body is drawn moved by this matrix (16 numbers, column by column) while its move, turn or scale is dragged or waits for the kernel (`in_216`) */
  bodyMatrix: number[] | null;
  /** the plane of the sketch that is open: only what is drawn on it shows through the bodies (`in_2149`) */
  sketchPlane: { n: [number, number, number]; at: [number, number, number] } | null;
  /** the sketch that is open (null: a new one with nothing drawn yet; undefined: none open): the others are faded and dashed (`in_2151`) */
  /** an operation is open: the sketches' names and their icons are put away with the bubbles that are not its own (`in_3499`) */
  operating?: boolean;
  sketchFocus?: string | null;
  /** when the matrix moves one body of several: the triangles (ranges of the mesh's index list) and the box of that body, so only it is moved (`in_273`) */
  bodySplit: { tris: [number, number][]; box: { min: Vec3; max: Vec3 } } | null;
  /** the bodies that are hidden (`dec_hidden_bodies`), each as its triangles (ranges of the mesh's index list): not drawn, and no part of the body that is drawn in full */
  /** the bodies drawn in a colour of their own (`dec_body_colours`): where their triangles are in the mesh, and the colour */
  bodyColors: { tris: [number, number][]; color: string | null; glass: "tint" | "clear" | null; gloss: number | null }[] | null;
  hiddenBodies: { /** the body, so the view knows one that was just hidden or shown and fades it (`in_2005`) */ ref: string; tris: [number, number][] }[] | null;
  /** the triangles of the places too thin to print, marked in the picture while the Measure tab is open (`in_626`) */
  thin: number[] | null;
  /** the two bodies of a jam, whole and in the pose where they met (nine numbers a triangle): drawn shaded red (`in_1191`) */
  clash: number[] | null;
  /** the tools of cuts drawn as ghost bodies: all of them when View, Show cuts is on, else the one whose figure is selected (`dec_cut_tools`, `in_1348`) */
  cutGhosts: number[] | null;
  /** the eye on each body (`dec_hidden_bodies`): its box's corners and whether it is hidden; `eyesQuiet`: a tool or an operation is in use, so the eyes of shown bodies stay away */
  bodyEyes: { ref: string; hidden: boolean; corners: Vec3[]; /** the body is selected (or a face of it): its play button is shown, not only when the pointer is over it (`in_962`) */ selected?: true; /** a body hooked up to an animation has a play button (pause while it plays) beside its eye */ play?: "play" | "pause"; /** the body is selected (or a face of it): its constraints icon is shown (`in_1157`) */ chosen?: true; /** the constraints of this body are all shown */ cons?: true }[];
  eyesQuiet: boolean;
  /** the gear's own icon (`in_693`): a gear is selected (its sketch or its body): where it stands (the top of the gear) and what it offers */
  /** the helpful bar: the icons of what is selected, to the left of the suggested constraints (`in_1166`) */
  bar: Bar | null;
  gearChip: { /** the part of the gear the icon is for (what is selected or pointed at) */ part: Ref; at: Vec3; /** the icon and its words, when it is not the gear (a fastener hole's) */ icon?: string; title?: string; items: { id: string; label: string; icon: string; enabled: boolean; why: string | null }[] } | null;
  /** the bodies that move with the one being dragged, each by its own matrix, as its mates take them along (`in_341`) */
  followers: { matrix: number[]; split: NonNullable<Frame["bodySplit"]> }[];
  /** what is selected is the body, so its highlight is moved by the same matrix */
  selectionMoves: boolean;
  /** while a motion plays: the matrix the selected body is drawn by (the driver's, a follower's, or none for a body that stays), so what is highlighted goes with the body and not by the driver's matrix (`in_984`); null when there is no motion */
  selectionMatrix: number[] | null;
  highlight: { /** in the exploded view, how far from its place each lit body is drawn */ shifts?: Record<string, Vec3>; sketching?: boolean; /** the open sketch: what belongs to it is lit through the bodies, all the time (`in_2164`) */ seeThrough?: string | null; /** what is selected is drawn through the bodies in front of it, for a moment after a row of a list chose it (`in_2022`) */ through?: number; /** the triangles of a body of several that is selected or pointed at, as ranges of the mesh's index list: every face of it, the teeth of a gear too, which are not parts (`in_867`) */ bodyTris?: Record<string, [number, number][]>; held?: readonly Ref[]; hover: Ref | undefined; hoverPoint: Vec3 | null; selection: readonly Ref[]; amber: readonly Ref[]; /** the parts of constraints a refused change would have broken, and how red they still are */ red: { refs: readonly Ref[]; alpha: number }; /** constraints that already held, asked for again: green, fading (`in_1103`) */ green: { refs: readonly Ref[]; alpha: number }; /** the copies a repeat that is open would make, drawn pulsing (`in_244`) */ temp: readonly Ref[]; spread: AppState["spread"]; };
  preview: Preview | null;
  entry: Entry | null;
  /** the several value bubbles of a repeat being set up (one on each axis, or one by the rings) */
  entries: Entry[];
  /** a little bubble of help on an arrow (`in_236`) */
  helper: { at: Vec3; text: string } | null;
  /** the kernel is still working the model out (a picture of it may be a moment old): a "working" sign shows if it takes a while */
  busy: boolean;
  /** what the working sign says: how far a model made in pieces is (`dec_progressive_open`) */
  busyText?: string;
  /** the picture of an operation being dragged is waiting for the kernel's answer (the last answer stays drawn meanwhile, `dec_arrow_ghost`) */
  refining?: boolean;
  slow?: boolean;
  /** the discs that stand for gear bodies the kernel has not made yet (`dec_gear_standin`) */
  standIns: StandIn[];
  /** a sketch a step just put away (`in_1997`): the notice that says so (the lines fade in the view, by themselves) */
  done: Notice | null;
  /** an arrow is being pulled: a sketch the pull has taken out of view stays drawn until it is let go (`in_2003`) */
  fadeHold: boolean;
  /** everything the person is told, as one list for one renderer (`in_665`) */
  notices: Notice[];
  /** the world axis the selected plane or face lies across and which end of it the camera must be at to see it (so that X Y Z button is lit, as + or −) */
  lookHint: { axis: "X" | "Y" | "Z"; sign: 1 | -1 } | null;
  /** The world axis the camera is nearest to looking along, and how near (0: no axis is near, 1: exactly along it): its button takes on the colour as the view comes round to it, to pick the straight view that is closest (`in_295`) */
  facing: { axis: "X" | "Y" | "Z"; sign: 1 | -1; strength: number };
  /**
   * What a finger is offered (`in_283`, `in_284`): a finger has no hover and cannot press, drag and let go on small arrows, so there is a drag icon that does the dragging for it and a check that applies. `cursor`: a
   * figure being drawn (the first point is set and the next held: each has a drag icon, the held one moves like a hover, a placed one moves that point; a tap sets the held point). `handle`: an arrow or ring that has been tapped (or the only one there is) of an operation (the drag icon
   * drags it, as the mouse would; a tap away from it applies the operation when one is open). `points` say where the icons are; `handles` every handle there (a tap on one selects it).
   */
  touchHelper: { kind: "figure" | "handle"; /** each point a drag icon stands by: `index` is the placed point it moves (0 the first), or -1 for the cursor (the next point, held) / the handle */ points: { at: Vec3; index: number; /** a finger-sized pad at the tip of a pull arrow or the head of a ring (`in_2809`): `chosen` is the one that is chosen now */ pad?: { chosen: boolean }; /** the point of the arrow or ring just before its tip: the pad stands off the tip along the line from it (`in_2954`) */ from?: Vec3; /** more arrows held together (Shift): the one pad is joined to each of their tips by a dotted line (`in_2999`) */ also?: { at: Vec3; from: Vec3 }[] }[]; handles: Vec3[][]; applies: boolean } | null;
  /** whether there is something to undo / redo (the undo and redo buttons of a touch screen, `in_283`) */
  undoRedo: { undo: boolean; redo: boolean };
  /** the rectangle of a drag select being drawn, in pixels (`in_230`); `touching`: it was dragged from the right, so what it only touches is picked too */
  box: { x0: number; y0: number; x: number; y: number; touching: boolean; shape?: "box" | "round" | "free"; path?: [number, number][]; radius?: number } | null;
  /** what the constraint bubbles keep off: the drawn lines and curves (as line pieces) and corners */
  avoid: { segs: [Vec3, Vec3][]; pts: Vec3[] };
  /** the constraints the end of the line being drawn is close to, and where it is */
  hint: { kinds: string[]; at: Vec3 } | null;
  /** the open list (bodies, history) */
  panel: Panel | null;
  /** Isolate has bodies hidden: the bar has its Exit Isolation button, whatever else is open (`in_3093`) */
  isolated: boolean;
  /** whole bodies are selected and Isolate would hide others: the bar has its button (`in_3095`) */
  canIsolate: boolean;
  /** the constraints of the selected parts, each with the spot it is shown at (on the line, at the vertex, between the lines, at the angle) */
  annotations: Annotation[];
  flash: FlashFrame | null;
  grid: Grid | null;
  /** the body goes see-through while a plane is sketched on, looked at straight, and the body lies between it and the camera (`in_194`) */
  fadeBody: boolean;
  wireframe: boolean;
  triangles: boolean;
  /** the ghosts of the surface clearances (`dec_clearance_tool`) */
  fitGhosts: FitGhost[] | null;
  /** an operation is open: the cut-away space shows the bodies as thin pale edges, not nothing (`in_2250`) */
  cutWire: boolean;
  /** the cross section plane (`in_392`) and, while it is being chosen, the three planes offered */
  /** every cross section plane in the part, faint when it is not selected (`in_396`) */
  /** where the Part cutter's icon stands on the screen while the pointer is on its cut */
  cutMark?: [number, number] | null;
  /** the largest piece Split part made its lines for, to be typed again */
  splitMax?: string | null;
  splitJoint?: string;
  splitShown?: boolean;
  sectionPlanes: { ref: Ref; /** a guide drawn for a tool (the mirror's plane), not a sheet: no icons */ guide?: true; /** a cut plane picked, and one left out of its cut */ picked?: boolean; off?: boolean; /** an open run of points, drawn over everything */ path?: boolean; selected: boolean; /** the pointer is on its edge */ hover?: boolean; cutting: boolean; corners: Vec3[] }[];
  /** the sheets that are cutting the view (`in_416`, any number: `in_459`); the normal points to the half cut away */
  sections: { at: Vec3; n: Vec3; corners: Vec3[]; /** the bodies it does not cut (`in_2816`): their triangles, as ranges of the mesh's index list; absent: it cuts every body */ skip?: [number, number][] }[];
  /** the constraints that could be put on the selected parts, as buttons by them (`in_195`) */
  suggest: Suggestions | null;
  /** a little icon by the move arrows of a body (or a drawn figure) that switches to turning it, and by its rings one that switches back (`in_206`) */
  /** the chip that follows "select similar": its rules and how many were selected; there only while the selection is still what it chose (`in_257`) */
  /** nothing of the model is in view: the Reset camera button is offered (`in_303`) */
  resetView: boolean;
  /** a change refused for the constraints it would break, while it flashes: the button that deletes them and goes on (`in_366`) */
  refusal: { text: string; button: string; /** the constraint it stands beside */ beside: string; /** a second button: "Move the mated bodies with it" (`in_2691` question 18 b), or "Add as read-only" */ second?: string; /** which of the two buttons is "Add as read-only" (`in_3488` question 19) */ readOnly?: "button" | "second" } | null;
  /** every option of the operation bar, in order (`in_664`) */
  options: Option[];
  /** a fillet of one edge: the same size all along, or a size at each end (`in_406`) */
  /** a revolve: the lines the figure can turn about, one chosen (`dec_spiral_extrude`) */
  sweepKinds: { id: string; label: string; title: string; on: boolean }[] | null;
  loftKinds: { id: string; label: string; title: string; on: boolean }[] | null;
  sizeKinds: { id: "fillet" | "chamfer" | "constant" | "variable" | "twoDistances" | "swap" | "sections" | "evenWall"; label: string; title: string; on: boolean }[] | null;
  /** the on-screen keys of a phone that stand in for the keyboard (`in_2815`): which of Shift and Ctrl is latched; the keys beside Undo and Redo show it */
  keys: { shift: boolean; ctrl: boolean };
  /** a manufacturing route's toolpath over the drawing, as lines (`in_570`), and the scrubber under it; none when no preview is open */
  toolpath: ToolpathView | null;
  previewBar: { at: number; label: string } | null;
  /** the bar of a joint that is played or scrubbed: where it stands, its range, what it does and whether it is playing (`dec_mechanism_motion`) */
  /** the bar of the exploded view (`dec_feature_assembly_aids`, `in_2704`): how far apart the bodies are drawn, the slider's far end and whether a body was dragged (Reset has something to do); null when the view is not exploded */
  explodeBar: { amount: number; max: number; moved: boolean; canApply: boolean } | null;
  /** an explosion is applied and not yet reassembled: the bar has its Reassemble button */
  apart: boolean;
  motionBar: { amount: number; lo: number; hi: number; kind: "turn" | "slide"; playing: boolean; reversed: boolean; /** the bodies that yield by contact whose joint can have a rest (a pivot, a coaxial mate): the body, and where it goes back to (degrees), or null: it stays where it was pushed (`in_1020`) */ springs: { ref: string; name: string; rest: number | null }[]; label: string; /** what is to be said about the motion (a jam, a heavy push): in a place of its own above the bar, so its length never changes the bar */ note: string | null; /** the speed as a multiple of what the motion began at (`in_1172`) */ speedK: number; /** the collision that stopped it, in full, for the tooltip of the note; null when it did not (`in_1191`) */ noteDetail: string | null; /** the links of the joint played: the ratio, as seen from it, and what the other end does */ links: { id: string; ratio: number; kind: "turn" | "slide" }[]; /** the offer to replace the push by joints (`in_1122`): shown when a body with no joint has been pushed; while the walk is open, the joint offered now and how far through it is */ fix: { offer: boolean; step: { text: string; n: number; of: number; how: string } | null } } | null;
  similar: { rules: { id: string; label: string; title: string; on: boolean }[]; count: number; noun: string } | null;
  modeSwitch: { at: Vec3; /** every point of the handles, so the icon can stand at the upper left of them (`in_215`) */ pts: Vec3[]; to: "move" | "rotate" | "orient" | "linear" | "circular" | "invert"; label: string; /** the mover's own switch (`in_2020`): it stands in the middle, on the orb, and shows the mode the mover is in */ on?: "move" | "rotate" | "orient" } | null;
  /** the sketching tool that is on, for the pill at the top (`in_193`) */
  /** the view is cut along the plane being sketched on, until Exit sketch (`in_1375`) */
  sketching: boolean;
  /** while sketching: the name of the sketch that is open (what is drawn now belongs to it), shown next to Exit sketch (`in_2397`); a plane with nothing drawn yet is a new sketch */
  sketchName: string | null;
  /** the one sketch or body that is selected, named at the left of the bar and typed over to rename it (`in_2770`); null: none, or something is open */
  selectedName: { id: string; name: string } | null;
  /** the detailed display only (`dec_detailed_display`, `in_2694`): what the open sketch is (under-defined with its degrees of freedom, fully defined, over-constrained), said beside its name on the bar the whole time it is open; null in the simple display, which says it on the bottom line while nothing else is said */
  sketchState: string | null;
  /** the id of the sketch whose name the bar edits; null for a new sketch with no figure yet (its typed name waits in `sketchOn.pending`, `in_2816`) */
  sketchId: string | null;
  /** the Part cutter's cut that is open: the bar has its Exit, with its name (`dec_part_cutter`); null with none */
  openCut: { id: string; name: string } | null;
  /** the detailed display only: the colour the open sketch's lines are drawn in, by its state (`theme.sketch.underDefined`, `fullyDefined`); null: the ink every line has */
  sketchInk: number | null;
  /** while sketching: whether the view is cut along the plane (the bar's cut icon switches it) */
  sketchCut: boolean;
  /** while sketching: the view is kept square to the plane (the bar's button, `in_1385`) */
  /** the triangles of the faces made since the sketch's cut began (`in_1385`): drawn whole, not cut; null with none */
  unclipped: Float32Array | null;
  tool: { kind: "rect" | "circle" | "polygon" | "line" | "arc" | "spline" | "cam" | "trim" | "construction" | "gear" | "model" | "text" | "cutter" | "solid"; label: string; /** figures made while it has been on (the chip flashes at each) */ made: number; /** a figure is half drawn (the chip's cross then cancels it) */ drawing: boolean; /** something is made and nothing is half drawn: the chip shows a check that puts the tool away, in place of the cross (`in_283`) */ done: boolean; /** a model tool: its ring item's icon, which is what the guide and Teach me know it by (the chip still draws `kind`'s) */ teach?: string } | null;
  /** a repeat or an operation that is open: the tick (Enter, a right click) and the cross (Esc) are shown for it (`in_244`) */
  confirm: { kind: string; label: string; /** words shown in the bubble beside the buttons */ text?: string; /** a mode that has only its check (Tape measure, Drag select, Align: nothing to give up, what is selected stays) */ done?: true; /** a mode that has nothing to apply: only the cross, no check (Isolate, a cross section plane that is chosen, a file that waits for its click; `in_2815`) */ cancelOnly?: true; /** the action the cross runs in place of Esc (Isolate has no Esc; `in_2815`) */ leaveAction?: string; /** what Teach me teaches, when not `kind` */ teach?: string } | null;
  /** a cut of bodies being set up: the parts they make, with where the control of each stands and whether it is kept; and whether what is kept is joined (`in_294`) */
  cut: { parts: { mask: number; at: Vec3; label: string; tip: string; kept: boolean; title?: string }[] } | null;
  /** the little panes of the world planes beside the axes (`in_190`) */
  /** a small mark on each hard body (`in_476`): the body and the point of it the mark stands at (the middle of its top) */
  hardMarks: { ref: Ref; at: Vec3; /** the hard bodies it overlaps (the history put them together), `in_478` */ overlaps?: string; /** the hard body it is bumping into now, or that is bumping into it (`in_489`) */ bumps?: string }[];
  /** the axes and the panes are put away (`in_463`) */
  worldHidden: boolean;
  panes: { name: WorldName; corners: Vec3[]; k: number; active: boolean; hover: boolean }[];
  /** the helper handles of the running operation (arrows, a double arrow, curved arrows), or null */
  gizmo: GizmoFrame | null;
  cursor: "crosshair" | "grab" | "pointer" | "";
  /** the message to show: a refusal, or the first step that failed to build */
  message: string;
}

/** While an operation's number is being set, the scene as it would be after it: the real result (a gray body, a cut, a round) and not a sketch of it. Remembered for the same command. */
let previewProblem: string | null = null;
/** What is said while the picture shows a round made together with the edges that meet it at a corner, as the commit will (`in_379`). */
let previewNote: string | null = null;
const WITH_CORNER_SAID = "the kernel could not round that edge alone: it was made together with the edges that meet it at a corner"; // (the same words as the commit says, `session.ts`)
/** The constraints a drag that is held back runs into, while it is held: they flash red as for a drag against mates (`in_338`, `in_1173`). */
let previewHeld: string[] = [];
/** The operation those two are about (`in_2030`): they were read for whatever operation was open, so the refusal of one that was closed showed on the next. */
let previewOf = "";
const opKey = (op: AppState["op"] | null | undefined): string => (op ? `${op.kind}|${op.parts.join(",")}` : "");
/**
 * The session as it was before the step the open operation made (the operation's value is the whole of what it did, so it is shown on that). Taking the step back can mean solving the sketch's constraints again,
 * so it is done once for a session and not once for every picture while the view is turned with the arrow still open (`in_247`: 100 ms a picture on a sketch of a hundred constraints).
 */
const undoneMemo = new WeakMap<Session, Session>();
function undone(session: Session): Session {
  let u = undoneMemo.get(session);
  if (!u) { u = undoLast(session); undoneMemo.set(session, u); }
  return u;
}
let memo: { history: Session["history"]; outcome: Session["outcome"]; key: string; value: { scene: Scene; outcome: CompileOutcome } | null } | null = null;
let gpuBase: { history: Session["history"]; outcome: Session["outcome"]; made: boolean; value: { scene: Scene; outcome: CompileOutcome } } | null = null;
/** The last drag of a whole-body motion (its matrix and how many steps came before it): while the kernel is still working its result out, that is what the stale picture is moved by (`in_216`). */
let lastDrag: { split?: Frame["bodySplit"]; matrix: number[]; steps: number; /** the most steps the drag can have made (one for each body it moved, `in_2030`: with several bodies, or bodies carried by mates, all but one jumped back until the answer came) */ made?: number; /** the bodies that went with it by their mates, each by its own matrix */ followers?: Frame["followers"] } | null = null;
/**
 * A drawn point, straight line or circle that is selected can be moved with a finger by its drag icon (`in_290`): the icon's proxy drag begins on the part (a corner, the middle of a line, a place on a circle's edge), where a
 * mouse drag would take it: the corner goes, the whole line goes, the circle's size changes.
 */
function partHelperOf(s: AppState): Frame["touchHelper"] {
  const sc = sceneOf(s.session);
  const sel = selectionOf(s.session);
  if (sel.length !== 1 || foreignSelection(s, sel)) return null; // (another sketch's figure while a sketch is open has no drag icon, `in_2816`)
  const p = sc.parts[sel[0]!];
  if (!p || p.origin !== "drawn" || !p.movable) return null;
  let at: Vec3 | null = null;
  if (p.kind === "corner" && p.plane) at = p.at;
  else if (p.kind === "line" && !p.derived && !p.center && p.plane) { const [a, b] = [sc.parts[p.a], sc.parts[p.b]]; at = a?.kind === "corner" && b?.kind === "corner" ? [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2, (a.at[2] + b.at[2]) / 2] : null; }
  else if (p.kind === "line" && !p.derived && p.center && p.plane) { at = pieceMiddle(sc, p.ref)?.at ?? null; } // (an arc: the middle of the curve)
  else if (p.kind === "circle" && p.plane) { const [c, pl] = [sc.parts[p.center], sc.parts[p.plane]]; at = c?.kind === "corner" && pl?.kind === "plane" ? [c.at[0] + pl.u[0] * p.radius, c.at[1] + pl.u[1] * p.radius, c.at[2] + pl.u[2] * p.radius] : null; }
  return at ? { kind: "handle", points: [{ at, index: -1 }], handles: [], applies: false } : null;
}

/** What a finger is offered now (see `Frame.touchHelper`). */
function touchHelperOf(s: AppState, gizmo: { handles: Handle[] } | null): Frame["touchHelper"] {
  if (s.cut && !s.cut.edit) return null; // (a tap picks a body: it must not be taken for the right click that makes the cut)
  if (s.cut) return { kind: "handle", points: [], handles: [], applies: true }; // (a tap in free space makes the cut, as a right click does)
  if (s.tool) return s.tool.held && s.tool.cursor ? { kind: "figure", points: [...s.tool.points.map((at, index) => ({ at, index })), { at: s.tool.cursor, index: -1 }], handles: [], applies: false } : null; // (a finger holds the next point: it and the points already set each have a drag icon, and a tap sets the one held, `in_286`, `in_288`)
  if (s.drag && !("handle" in s.drag) && !("corner" in s.drag) && !("line" in s.drag) && !("rim" in s.drag)) return null;
  if (!gizmo || (s.drag && !("handle" in s.drag))) return !s.op && !s.repeat ? partHelperOf(s) : null;
  const pulls = gizmo.handles.filter((h) => h.kind === "arrow" || h.kind === "ring");
  // (an operation with one arrow or ring only has it chosen from the start, so its tab is there at once, whatever else stands by it, an orb or a pane, `in_3008`; so has a selection that brings up one arrow of itself, a face to push or pull, with no operation open yet, `in_3015`; its number still waits for a tap on it, `in_2138`)
  const chosen = s.handleSel ? gizmo.handles.find((h) => h.id === s.handleSel) : pulls.filter((h) => h.id !== "pull:in").length === 1 && !s.moverSphere ? pulls[0] : undefined;
  // a finger-sized tab stands only by what is chosen, not by every arrow and ring (`in_2999`): the arrow tapped; the arrows held with Shift (one tab for all of them, joined to each by a dotted line: the pull is free along the axes held); the one ring a turn is about (a turn is about one axis at a time).
  // The others are not given a tab: a tap near one chooses it (`TouchHelper.handles`).
  const turning = !chosen && s.op && (s.op.kind === "rotate" || s.op.kind === "revolve") ? gizmo.handles.find((h) => h.id === (s.op!.kind === "rotate" ? `rot:${"xyz"[s.op!.axis]}` : `rev:turn:${"xyz"[s.op!.axis]}`)) : undefined;
  const family = (id: string): string => id.replace(/:[xyz]$/, "");
  const picked = new Set<Handle>();
  if (chosen) picked.add(chosen);
  if (turning) picked.add(turning);
  if (s.lockAxes.length && (!chosen || (chosen.kind === "arrow" && chosen.axis !== null))) {
    for (const h of gizmo.handles) if (h.kind === "arrow" && h.axis !== null && s.lockAxes.includes(h.axis) && (chosen ? family(h.id) === family(chosen.id) : /^(move|piv|scale):/.test(h.id))) picked.add(h);
  }
  // a pull arrow and a turning ring (`in_2808`, `in_2809`); a tap on an arrow selects it and, with an operation open, a tap anywhere else is a right click (`in_292`)
  const handles = gizmo.handles.filter((h) => h.kind !== "pane").map((h) => h.points); // (a pane is big enough to touch itself: a finger needs no proxy for it)
  const tabbed = gizmo.handles.filter((h) => (h.kind === "arrow" || h.kind === "ring") && picked.has(h));
  const fromOf = (h: Handle): Vec3 => (h.kind === "ring" ? h.points[Math.max(0, Math.min(h.head ?? 0, h.points.length - 1) - 1)]! : h.points[0]!);
  const pads = tabbed.length ? [{ at: handleTip(tabbed[0]!), index: -1, pad: { chosen: true }, from: fromOf(tabbed[0]!), ...(tabbed.length > 1 ? { also: tabbed.slice(1).map((h) => ({ at: handleTip(h), from: fromOf(h) })) } : {}) }] : [];
  const proxy = chosen && chosen.kind !== "arrow" && chosen.kind !== "ring" && chosen.kind !== "pane" ? [{ at: handleMiddle(chosen), index: -1 }] : []; // (the orb: the one icon below it, as before)
  const points = [...pads, ...proxy];
  if (!points.length) return s.op || s.repeat ? { kind: "handle", points: [], handles, applies: true } : null;
  return { kind: "handle", points, handles, applies: !!(s.op || s.repeat) };
}

/** The body moved only on the graphics card (`in_216`): the matrix, and the scene and result as they are without this step. Null when the kernel has to work it out. */
let motionSplitMemo: { outcome: unknown; body: string; split: Frame["bodySplit"] } | null = null;
const followSplits = new Map<string, Frame["bodySplit"]>(); // (the triangles of each body that follows, kept for the kernel's answer they were found in)
let followSplitsFor: unknown = null;
function gpuMotion(s: AppState): { split?: Frame["bodySplit"]; matrix: number[]; shown: { scene: Scene; outcome: CompileOutcome }; /** the mates that hold the dragged body back (`in_338`) */ blocked?: string[]; /** the hard bodies the dragged one is against (`dec_hard_bodies`) */ hardHit?: Ref[]; /** the hard bodies bumping now: those that are dragged (with how far they have gone) and those they are against (`in_489`) */ bumping?: { movers: Ref[]; hit: Ref[]; shift: Vec3 }; /** where the dragged body's middle actually went, held by its mates: the arrows and numbers show it, not the pointer (`in_347`) */ shownFree?: Vec3; /** the other bodies selected, dragged with it (`in_341`, `in_345`) */ followers?: { matrix: number[]; split: NonNullable<Frame["bodySplit"]> }[] } | null {
  if (s.motion && (!s.drag || "camera" in s.drag)) { // (turning the view is a drag too, `drag: { camera: true }`: the motion goes on under it, `in_969`) a joint played or scrubbed (`dec_mechanism_motion`): the body is drawn moved by the amount it stands at; nothing is made
    const sc0 = sceneOf(s.session);
    if (!(motionSplitMemo && motionSplitMemo.outcome === s.session.outcome && motionSplitMemo.body === s.motion.body)) {
      const fake = startOp(sc0, [s.motion.body], "move", null);
      motionSplitMemo = { outcome: s.session.outcome, body: s.motion.body, split: fake.ok ? bodySplitOf(sc0, s.session.outcome, fake.op) : null };
    }
    if (!(gpuBase && gpuBase.history === s.session.history && gpuBase.outcome === s.session.outcome && gpuBase.made === false)) gpuBase = { history: s.session.history, outcome: s.session.outcome, made: false, value: { scene: sc0, outcome: s.session.outcome } };
    if (followSplitsFor !== s.session.outcome) { followSplits.clear(); followSplitsFor = s.session.outcome; }
    const followers = [...s.motion.follows, ...(s.motion.yields ?? [])].flatMap((fo) => {
      if (!followSplits.has(fo.body)) { const q = startOp(sc0, [fo.body], "move", null); followSplits.set(fo.body, q.ok ? bodySplitOf(sc0, s.session.outcome, q.op) : null); }
      const split = followSplits.get(fo.body);
      return split ? [{ matrix: followMatrix(fo, s.motion!.amount), split }] : []; // (each by its own matrix: a gear turned about its own axis by the ratio of the teeth, a rack slid, `dec_mechanism_motion`)
    });
    return { matrix: jointMatrix(s.motion, s.motion.amount), shown: gpuBase.value, ...(motionSplitMemo.split ? { split: motionSplitMemo.split } : {}), ...(followers.length ? { followers } : {}) };
  }
  if (s.drag && "handle" in s.drag && s.drag.joint) { // a joint's handle dragged: the body is drawn turned or slid by the amount so far (`in_323`)
    const jd = s.drag.joint;
    const sc0 = sceneOf(s.session);
    const rigid = jointRigid(sc0, jd.mate, jd.kind, jd.amount);
    const body = selectionOf(s.session)[0];
    const fake = body ? startOp(sc0, [body], "move", null) : null;
    if (!(gpuBase && gpuBase.history === s.session.history && gpuBase.outcome === s.session.outcome && gpuBase.made === false)) gpuBase = { history: s.session.history, outcome: s.session.outcome, made: false, value: { scene: sc0, outcome: s.session.outcome } };
    if (!rigid || !fake?.ok) return null;
    const matrix = matrixOf(rigid);
    const split = bodySplitOf(sc0, s.session.outcome, fake.op);
    lastDrag = { split, matrix, steps: sc0.steps.length };
    return { matrix, shown: gpuBase.value, split, ...(jd.hit?.length ? { hardHit: jd.hit } : {}), ...(jd.hit?.length && body ? { bumping: { movers: [body], hit: jd.hit, shift: rigid.shift } } : {}) };
  }
  const op = s.op;
  if (!op) return null;
  const base = op.made ? undone(s.session) : s.session;
  // a move, turn or uniform scale of the whole body is exact on the graphics card (a matrix: no guess in it) and needs no kernel; every other operation is drawn from the kernel's own result (`in_362`)
  const asked = bodyMotion(sceneOf(base), op);
  if (!asked) return null;
  // the bodies selected move as one; the others stay where they are, mated to them or not, and the mates of the bodies that move hold them (`in_338`, `in_345`)
  const group = op.target === "body" ? op.parts.filter((r) => sceneOf(base).parts[r]?.kind === "body") : [];
  // hard bodies (`dec_hard_bodies`): what is asked is taken only as far as a hard body can go before it meets another (the body it is against flashes), and then the mates settle it (`in_477`: the same order as at release)
  const stopped = group.length && !op.typed && op.kind !== "scale" ? hardMotion(sceneOf(base), group, () => asked, op.kind === "move" && !!op.free, !!op.grab) : null;
  const askedLimited: Rigid = stopped ? stopped.rigidOf(group[0]!) ?? asked : asked;
  const held = group.length ? constrainedMotion(sceneOf(base), group, askedLimited, op.grab) : null;
  const rigidOf1 = (b: Ref): Rigid | null => (held ? held.rigids.find((q) => q.body === b)?.rigid ?? null : askedLimited);
  // the mates may leave a body in a hard one: then it stays where it was, and the body it would be in flashes
  const mated = group.length && held && !op.typed ? hardCollision(sceneOf(base), group, rigidOf1) : [];
  const rigidOf = (b: Ref): Rigid | null => (mated.length ? NONE : rigidOf1(b));
  const m = group.length ? rigidOf(group[0]!) : asked;
  const blockedBodies = mated.length ? mated : []; // (a hard body that meets another stops, or slides, and does not flash: it is only that the mates left it in one that is shown, `in_484`)
  if (!m) return null;
  if (!(gpuBase && gpuBase.history === s.session.history && gpuBase.outcome === s.session.outcome && gpuBase.made === !!op.made)) gpuBase = { history: s.session.history, outcome: s.session.outcome, made: !!op.made, value: { scene: sceneOf(base), outcome: base.outcome } };
  const matrix = matrixOf(m);
  lastDrag = { split: bodySplitOf(sceneOf(base), gpuBase.value.outcome, op), matrix, steps: sceneOf(base).steps.length };
  // what is drawn on a face of the body goes with it while it is dragged (it is carried when it is let go): the picture of the sketches is moved by the same numbers, no kernel (`in_234`)
  let shown = gpuBase.value;
  if (m) {
    const full = opCommand(sceneOf(base), op);
    const carry = full?.type === "batch" ? full.commands.filter((c) => c.type !== "addStep") : [];
    if (carry.length) { const moved = apply(sceneOf(base), { type: "batch", commands: carry }); if (moved.ok) shown = { scene: moved.value, outcome: gpuBase.value.outcome }; }
  }
  // the other bodies selected go with it, each drawn moved by its own matrix (`in_341`, `in_345`)
  const followers = group.slice(1).flatMap((b) => { const r = rigidOf(b); const fo = r ? startOp(sceneOf(base), [b], "move", null) : null; const split = fo?.ok ? bodySplitOf(sceneOf(base), gpuBase!.value.outcome, fo.op) : null; return r && split ? [{ matrix: matrixOf(r), split }] : []; });
  // the arrows and numbers of a drag the mates hold back show where the body went, not where the pointer is
  const first = group[0] ? sceneOf(base).parts[group[0]] : undefined;
  const centre: Vec3 | null = first?.kind === "body" && first.bbox ? [(first.bbox.min[0] + first.bbox.max[0]) / 2, (first.bbox.min[1] + first.bbox.max[1]) / 2, (first.bbox.min[2] + first.bbox.max[2]) / 2] : null;
  const went = (held || stopped) && m && centre ? applyPoint(m, centre) : null;
  lastDrag = { ...lastDrag, made: Math.max(1, op.parts.length) + followers.length, followers };
  return { matrix, shown, split: lastDrag.split, ...(held ? { blocked: held.blocked } : {}), ...(blockedBodies.length ? { hardHit: blockedBodies } : {}), ...(stopped && stopped.hit.length && m ? { bumping: { movers: [...group], hit: stopped.hit, shift: m.shift } } : {}), ...(went && centre ? { shownFree: sub(went, centre) as Vec3 } : {}), followers };
}

/** A sweep or a loft chosen before its things were clicked is already enough with what is selected: what it would make is shown while it waits for the check, as when it is open (`in_529`). */
function pickingOp(s: AppState): Op | null {
  if (!s.picking || s.op || s.tool || s.repeat || (s.picking.kind !== "sweep" && s.picking.kind !== "loft")) return null;
  const r = startOp(sceneOf(s.session), selectionOf(s.session), s.picking.kind, null);
  return r.ok ? r.op : null;
}

function operationResult(s: AppState): { scene: Scene; outcome: CompileOutcome } | null {
  // a gear that has a body (a thickness, a helix, a worm), being edited: the body it would be is drawn as its numbers are typed, from the kernel in its draft mode (`in_719`); a wheel is not (its sections take seconds to work out)
  if (s.tool?.kind === "gear" && s.tool.gear?.editing && !s.op) {
    const sc = sceneOf(s.session);
    const rec = sc.gears?.find((g) => g.id === s.tool!.gear!.editing);
    const cmd = rec && !rec.spec.wheel && !rec.spec.bevel && (hasBody(rec.spec) || rec.spec.worm) ? finishTool(sc, s.tool)?.command : undefined;
    if (cmd && cmd.type === "setGear" && !cmd.spec.wheel) {
      const key = JSON.stringify(["gear", cmd]);
      if (memo && memo.history === s.session.history && memo.outcome === s.session.outcome && memo.key === key) return memo.value;
      const value = previewCommand(s.session, cmd);
      memo = { history: s.session.history, outcome: s.session.outcome, key, value };
      return value;
    }
  }
  // a planetary set being edited: the bodies it would make, in the same draft mode (`dec_planetary_gears`)
  if (s.tool?.kind === "gear" && s.tool.gear?.planetary && s.tool.gear.editing && !s.op) {
    const cmd = finishTool(sceneOf(s.session), s.tool)?.command;
    if (cmd && cmd.type === "setPlanetary") {
      const key = JSON.stringify(["planetary", cmd]);
      if (memo && memo.history === s.session.history && memo.outcome === s.session.outcome && memo.key === key) return memo.value;
      const value = previewCommand(s.session, cmd);
      memo = { history: s.session.history, outcome: s.session.outcome, key, value };
      return value;
    }
  }
  // Project being set up shows what it would draw: the picks as the kernel sees them on the sketch's plane (`dec_feature_project_edges`)
  if (s.awaiting?.project && s.sketchOn && !s.op && !s.tool && !s.repeat) {
    const cmd = projectPreviewCommand(sceneOf(s.session), s.sketchOn.ref, selectionOf(s.session), s.awaiting.project);
    if (!cmd) return null;
    const key = JSON.stringify(["project", cmd]);
    if (memo && memo.history === s.session.history && memo.outcome === s.session.outcome && memo.key === key) return memo.value;
    const value = previewCommand(s.session, cmd);
    memo = { history: s.session.history, outcome: s.session.outcome, key, value };
    return value;
  }
  // the cut that is being set up shows what the parts kept would make
  if (s.cut) {
    const cmd = cutStep(sceneOf(s.session), s.cut);
    if (!cmd) return null;
    const key = JSON.stringify(["cut", cmd]);
    if (memo && memo.history === s.session.history && memo.outcome === s.session.outcome && memo.key === key) return memo.value;
    const value = previewCommand(s.session, cmd);
    memo = { history: s.session.history, outcome: s.session.outcome, key, value };
    return value;
  }
  // the operation being set up, else the repeat being set up (what it would make shows while its numbers are set)
  const op0 = s.op ?? pickingOp(s) ?? (s.repeat ? liveRepeat(sceneOf(s.session), s.repeat) : null);
  if (!op0) return null;
  const base = op0.made || (op0.kind === "loft" && takesOld(op0)) ? undone(s.session) : s.session; // a step already made for this operation is replaced by what is being dragged
  const op = (op0.kind === "pushpull" || op0.kind === "extrude" || op0.kind === "revolve") && sceneOf(base).hard?.length ? (() => { const l = limitedOp(sceneOf(base), op0); return l && "op" in l ? l.op : op0; })() : op0; // (a hard body's face is drawn pulled only as far as it can go, `in_475`)
  if (op.kind === "revolve" && turnRefused(sceneOf(base), op)) { previewProblem = null; return null; } // (an axis across the figure is not drawn: what is there stays and the reason is said, `in_521`)
  if (refusedSize(s, op)) { previewProblem = null; return null; } // (a refused size keeps the picture it had and the reason is said, `dec_drag_preview_without_kernel`)
  // (a push that takes the whole body away shows just that, as Enter does it: drawn as a prism the far face came out the other side, an inverted body below the ground, `solid-6`, `in_3176` question 20: no outline, no words)
  const gone = op.kind === "pushpull" && !op.stepNumber ? pushedThrough(sceneOf(base), op) : null;
  const cmd: Command | null = gone ? actionsFor(sceneOf(base), [gone]).find((x) => x.id === "delete" && x.enabled)?.run() ?? null : opCommand(sceneOf(base), op, { preview: true });
  if (!cmd) return null;
  const key = JSON.stringify([cmd, op0.made]);
  if (memo && memo.history === s.session.history && memo.outcome === s.session.outcome && memo.key === key) return memo.value;
  let value = previewCommand(base, cmd);
  // a size that breaks a step is not shown as the broken body (it collapses into a weird shape): what is there stays, and why it cannot be made is said (`in_229`)
  const failedNew = (v: { outcome: CompileOutcome } | null): [string, string] | undefined => v && !v.outcome.kernel?.stale ? Object.entries(v.outcome.errors).find(([id]) => !(id in base.outcome.errors) && !(v.outcome.passed?.includes(id) && base.history.scene.steps.some((st) => st.id === id))) ?? Object.entries(v.outcome.skipped ?? {}).find(([id]) => !(id in (base.outcome.skipped ?? {}))) : undefined; // (a round that cannot be made on a body is left out and said, not an error, `in_2050`: the picture says so too)
  const bad = failedNew(value);
  // (a push the kernel says leaves nothing of the body shows just that, as letting it go does: `takesWholeBody`)
  const emptied = value && bad && takesWholeBody(base, { outcome: value.outcome }, op) ? deleteBodyOf(sceneOf(base), op) : null;
  if (emptied) { previewProblem = null; const gone = previewCommand(base, emptied.cmd); memo = { history: s.session.history, outcome: s.session.outcome, key, value: gone }; return gone; }
  // a fillet or chamfer the kernel cannot make on the edge alone shows what it would be made with the edges that meet it at a corner, as the commit does (`in_379`)
  let cornered: string | false = false;
  if (bad && s.op?.kind === "edge") {
    const corner = withCorner(cmd);
    const again = corner ? previewCommand(base, corner) : null;
    if (again && !failedNew(again)) { value = again; cornered = stepNote(saidOf(again.outcome)) ?? WITH_CORNER_SAID; }
  }
  const stillBad = failedNew(value);
  const putBack = !stillBad && value && s.op?.kind === "pushpull" && s.op.edit?.kind === "side" ? sideHeldBack(sceneOf(base), value.scene, cmd) : null; // (a side the constraints put back: refused as when it is let go, `in_208`, `in_1173`)
  const refused = !stillBad && value ? (putBack ? { why: "the constraints on the sketch would put it back", ids: putBack } : previewRefusal(base, cmd, value)) : null; // (a move the solver would undo: what is there stays, and the constraint is named, `in_366`)
  previewHeld = refused?.ids ?? [];
  previewOf = opKey(s.op);
  if (stillBad) { previewProblem = plainError(stillBad[1], sceneOf(s.session))!; value = null; } else if (refused) { previewProblem = refused.why; value = null; } else previewProblem = null;
  const saidBefore = saidOf(base.outcome);
  previewNote = value && !stillBad ? (Object.entries(saidOf(value.outcome)).filter(([id, n]) => saidBefore[id] !== n).at(-1)?.[1] ?? cornered) || null : null; // (what the kernel says it did to make the round, as the commit says it: the edges that meet it were rounded with it, `in_379`)
  memo = { history: s.session.history, outcome: s.session.outcome, key, value };
  return value;
}

/** A typed size that cannot be made is not held: its padlock is drawn open (`sketch-4`: a closed padlock over a number not kept is a false statement). */
/** The face pull's number, on a face with a clearance, says it is the reference's. */
const asReference = (e: Entry | null, is: boolean): Entry | null => (e && is ? { ...e, fields: e.fields.map((f, i) => (i ? f : { ...f, tag: "Original" })) } : e);
function unheld<T extends Entry | null>(s: AppState, e: T): T {
  if (!e || !s.op || s.tool || !(previewProblem !== null || refusedSize(s, s.op))) return e;
  return { ...e, fields: e.fields.map((f) => (f.typed ? { ...f, refused: true as const } : f)) };
}
/** The size asked for is one the check refuses (not one that takes the whole body away, which is done). */
const refusedSize = (s: AppState, op: Op): boolean => !!nothingLeft(op) && !(!op.stepNumber && pushedThrough(sceneOf(op.made ? undone(s.session) : s.session), op)); // (judged against the body as it was before a step already made by dragging, `solid-6`)
const isSectionPlane = (sc: Scene, r: Ref | undefined | null): boolean => { const p = r ? sc.parts[r] : undefined; return p?.kind === "plane" && !!p.section; };
/** `touch`: a finger is in use (it cannot point at a bubble without tapping it, so what pointing shows is shown another way, `in_1911`). */
/** The row of the step that is chosen, lit (`in_2007`). */
function litStep<P extends { rows: { id: string; active: boolean; flash?: boolean; body?: string }[] } | null>(p: P, id: string | null, flash: readonly string[] = []): P { const fl = (r: { id: string; body?: string }) => flash.includes(r.id) || (!!r.body && flash.includes(r.body)); /* (a body in its step's row flashes there, `in_2029`) */ return p && (id || flash.length) ? { ...p, rows: p.rows.map((r) => (r.id === id || fl(r) ? { ...r, ...(r.id === id ? { active: true } : {}), ...(fl(r) ? { flash: true } : {}) } : r)) } : p; }
/**
 * The row of the step that made the one face or edge selected, marked (`dec_feature_face_to_step`, `in_2703`). Only marked: it is not the chosen step (`stepSel`), so Delete still acts on what is selected in the
 * view, as the entry says until the owner decides otherwise. Rows of steps to come (faded) and of steps that failed are not marked.
 */
function madeStep<P extends { kind: string; rows: { id: string; made?: boolean; future?: boolean }[] } | null>(p: P, id: string | null): P { return p && id && p.kind === "history" ? { ...p, rows: p.rows.map((r) => (r.id === id && !r.future ? { ...r, made: true } : r)) } : p; }
/** What an operation or an item waiting for a selection needs, said once, by the bar, with how it is left (`in_3176`): unless the message line says that already. */
const needText = (need: string, message: string | null): string => (message?.includes("Esc to leave") ? need : `${translateText(need) ?? need} ${t("(Esc to leave)")}`);
/** The step that made the one face or edge selected, while nothing else is going on (no tool, no operation, no drag): what the History list marks and the bottom line offers to edit. */
const madeNow = (s: AppState): ReturnType<typeof stepOfSelection> => (s.tool || s.op || s.drag || s.repeat || s.picking || s.awaiting ? null : stepOfSelection(sceneOf(s.session), selectionOf(s.session)));
/**
 * A sketch is selected (what is selected is drawn, and all of one sketch) and nothing else is going on: the bottom line says which sketch it is and what it is on, and offers to go on drawing in it (`in_2143`): the
 * button is the pencil of the sketch's row (`panelRow`, `sk:<id>`, edit), so the view turns square to its plane and what is drawn belongs to it.
 */
function continueNote(s: AppState, touch = false): Notice | null {
  // a new sketch is about to be begun on a plane that already holds one (`in_2151`): say so, and offer to draw in the sketch there instead (a tool armed with nothing drawn yet)
  if (s.sketchOn && !s.sketchOn.edit && s.tool && !s.op && !s.session.sketchNow?.id && !s.tool.points.length) {
    const sc0 = sceneOf(s.session);
    const here = [...new Set(Object.values(sc0.parts).flatMap((p) => (p.origin === "drawn" && p.sketch && p.plane === s.sketchOn!.ref && !toolSketchIds(sc0).has(p.sketch) && !isCutSketch(p.sketch) ? [p.sketch] : [])))].sort((a, b) => Number(a.replace(/^\D+/, "")) - Number(b.replace(/^\D+/, "")));
    const last = here.at(-1);
    if (last) return { kind: "status", text: `A new sketch begins here. ${sketchLabel(last, sc0)} is already on this plane`, action: { bar: true, label: `Edit "${clipName(sketchLabel(last, sc0))}"`, title: `Draw in this plane's existing sketch (${sketchLabel(last, sc0)})`, intent: { type: "panelRow", id: `sk:${last}`, act: "edit" } } };
  }
  if (s.tool || s.op || s.drag || s.repeat || s.picking || s.awaiting) return null;
  const sc = sceneOf(s.session), sel = selectionOf(s.session);
  const secNow = sectionNow(s), secPart = secNow ? sc.parts[secNow.ref] : undefined;
  if (secNow && secPart?.kind === "plane") return { kind: "status", text: "", action: { label: "Sketch on this plane", icon: "sketch", title: "Sketch that follows the plane when it moves", intent: { type: "runAction", id: "section:sketch" } } }; // (the plane chosen has one icon in the bar, the way to a sketch on it, and nothing else: no words, no cut button, `in_2816`)
  const openId = s.sketchOn ? s.sketchOn.edit?.id ?? s.session.sketchNow?.id ?? null : null;
  // (an enclosed region has no sketch of its own: when the sides of it are all of one sketch, that is the one offered, `in_2164`)
  const ofRegion = (): { id: string; plane: string } | null => { const ks = [...regionSketches(sc, sel)]; const pl = ks.length === 1 ? planeOfSketch(sc, ks[0]!) : null; return pl ? { id: ks[0]!, plane: pl } : null; };
  const chosen = sel.length && sel.every((r) => sc.parts[r]?.origin === "drawn") ? sketchOfSelection(sc, sel) ?? ofRegion() : null;
  if (chosen) {
    if (openId === chosen.id) return null; // (that sketch is the open one, opened with Edit or drawn in now: nothing to offer, `in_2397`)
    // another sketch while one is open (`in_2151`): the bar names it and offers to edit it instead; what was drawn in the new sketch stays where it is
    // (what to do next with a closed figure, `firstrun-04`. Said only when everything selected is a figure: with a line or a point among them the number goes nowhere, `in_2689`, `multi-two-circles-in-one-sketch-cut-one`.
    // And when the sketch has more figures than are selected it says so: leaving a sketch keeps the last figure drawn selected (`in_080`), the bar named the whole sketch, and the number made a peg of the hole's circle
    // in place of the plate, `in_2689`, `print-exit-sketch-selects-last-figure`, `laptop-extrude-takes-last-figure-not-sketch`)
    const figures = !s.sketchOn && sel.every((r) => sc.parts[r]?.kind === "face");
    const used = figures ? consumed(sc) : null;
    const inSketch = figures ? Object.values(sc.parts).filter((p) => p.kind === "face" && !used!.has(p.ref) && sketchIdOf(sc, p.ref) === chosen.id).length : 0;
    // (with a finger there is no field to type in until the arrow is tapped, and no keys without one: the words say how to get it, `in_2689`, `laptop-touch-bar-says-type-a-number-with-no-field`)
    const solid = !figures ? "" : inSketch > sel.length
      ? (sel.length === 1
        ? (touch ? `. 1 of its ${inSketch} figures is selected: pull the arrow, or tap the arrow to type a number, to make a solid of it, or tap inside the one you want first` : `. 1 of its ${inSketch} figures is selected: pull the arrow or type a number to make a solid of it, or click inside the one you want first`)
        : (touch ? `. ${sel.length} of its ${inSketch} figures are selected: pull the arrow, or tap the arrow to type a number, to make a solid of them, or tap inside the one you want first` : `. ${sel.length} of its ${inSketch} figures are selected: pull the arrow or type a number to make a solid of them, or click inside the one you want first`))
      : touch ? ". Pull its arrow, or tap the arrow to type a number, to make a solid" : ". Pull its arrow or type a number to make a solid";
    return { kind: "status", text: figures ? `${sketchLabel(chosen.id, sc)}${solid}` : "", action: { label: `Edit "${clipName(sketchLabel(chosen.id, sc))}"`, icon: "pencil", title: isCutSketch(chosen.id) ? "Open this cut again to change its lines" : s.sketchOn ? `Open this sketch: the one open now is closed (this sketch is not edited otherwise while another is open) (${sketchLabel(chosen.id, sc)})` : `Draw in this sketch: the view turns square to its plane, and what is drawn belongs to it (${sketchLabel(chosen.id, sc)})`, intent: { type: "panelRow", id: `sk:${chosen.id}`, act: "edit" } } };
  }
  // one face or edge of a body is selected and the History list is not open (`dec_feature_face_to_step`, `in_2703`): the bottom line names the step that made it and offers to edit that step. An offer: nothing
  // is opened until the button is pressed. With the list open the step's row is marked there and has its own pencil, so the line is left empty.
  // a screw and a hole of the Fastener tool are selected (`dec_feature_assembly_aids`, `in_2703` F15): the line names the two and offers to put the screw in the hole; what stops it (another size, the wrong
  // kind of screw) is said in place of the offer. An offer: nothing moves until the button is pressed. (It takes two or more selected, so it never stands in place of the offer below, which is for one face or edge.)
  if (!s.sketchOn && sel.length >= 2) {
    const both = screwAndHole(sc, sel);
    if (both.ok) return { kind: "status", text: `Selected: ${both.text} of the same size`, action: { bar: true, label: "Put the screw in the hole", title: "Seat the screw in this hole", intent: { type: "runAction", id: SCREW_ID } } };
    if (both.both) return { kind: "status", text: `A screw and a fastener hole are selected, and ${both.why}` };
  }
  // (no offer of the step that made a selected face or edge: it was said at every click; the History list has each step with its pencil, `in_2772`)
  // the pointer over a sketch of the drawing with nothing chosen: its name, and that a click chooses it (`in_2151`)
  const over = s.session.hover ? sc.parts[s.session.hover] : undefined;
  if (!sel.length && over?.origin === "drawn" && over.sketch && over.sketch !== openId) return { kind: "status", text: isCutSketch(over.sketch) ? `${sketchLabel(over.sketch, sc)}: click it to choose it, then Edit cut` : `${sketchLabel(over.sketch, sc)}: click it to choose it, then Edit sketch` };
  // (nothing is chosen and a plane cuts: the bar says nothing, the plane has only its sketch icon when chosen, `in_2816`)
  return null;
}
/** The Hide button of the bottom line: for whole bodies that are selected (all of the selection), or for the one sketch that is selected and not open (its eye is turned off). */
function hideOffer(s: AppState, sc: ReturnType<typeof sceneOf>, sel: readonly Ref[]): NoticeAction | null {
  if (!sel.length) return null;
  if (sel.every((r) => sc.parts[r]?.kind === "body")) return { label: "Hide", icon: "eye", title: sel.length === 1 ? "Hide this body (the eye in the Bodies list, or View, Show hidden, brings it back)" : "Hide these bodies (the eye in the Bodies list, or View, Show hidden, brings them back)", intent: { type: "runAction", id: "view:hide" } };
  if (s.sketchOn || !sel.every((r) => sc.parts[r]?.origin === "drawn")) return null;
  const k = sketchOfSelection(sc, sel);
  if (!k) return null;
  return { label: "Hide", icon: "eye", title: isCutSketch(k.id) ? `Hide this cut (${sketchLabel(k.id, sc)}); History's eye shows it` : `Hide this sketch (${sketchLabel(k.id, sc)}); History's eye shows it`, intent: { type: "runAction", id: `view:hideSketch:${k.id}` } };
}
/** The name a sketch just begun will have once something is drawn in it: the next number, as `inSketch` (`interaction/session.ts`) counts it, so the bar says "Sketch 3" from the first moment and not "New sketch" (`in_2964`). */
function nextSketchLabel(sc: ReturnType<typeof sceneOf>, h: AppState["session"]["history"]): string {
  let top = 0;
  for (const p of [...Object.values(sc.parts), ...Object.values((h.cursor < h.commands.length ? h.snapshots[h.commands.length]?.parts : undefined) ?? {})]) { const m = p.sketch ? /^k_(\d+)$/.exec(p.sketch) : null; if (m) top = Math.max(top, Number(m[1])); }
  return sketchLabel(`k_${String(top + 1).padStart(3, "0")}`, sc);
}
export function frameOf(s: AppState, size: { w: number; h: number }, now = 0, touch = false): Frame {
  if (s.repick) { const picking = repickOf(s); return picking ? repickFrame(s, picking, size, now, touch) : frameOf({ ...s, repick: null }, size, now, touch); }
  const f = frameBase(s, size, now, touch);
  // the words of a body made, linked or let go of its sketch, with their one button, are the full width bottom line's (`in_2862`), not the little tag under the History icon (that is for a sketch put away)
  const linkAction = (to: "link" | "unlink", step: string) => ({ bar: true as const, label: to === "link" ? "Link to sketch" : "Unlink from sketch", title: to === "link" ? "Make the body follow its sketch: edits of the sketch change the body and pulls of the body's own numbers change the sketch" : "Keep the body as it is now and let the sketch go free: edits of one no longer change the other", intent: { type: "panelRow" as const, id: step, act: "link" as const } });
  // said for a few seconds right after a body is made, linked or let go (`linkNote`); selecting the body later does not say it again (History has the buttons)
  const sc0 = sceneOf(s.session), picked = selectionOf(s.session);
  const one = picked.length === 1 ? sc0.parts[picked[0]!] : undefined;
  const heldSide = !s.op && !s.tool && one?.kind === "plane" && one.origin === "body" ? linkedSideHeld(sc0, one.ref) : null;
  const shared = !s.op && !s.tool && one?.kind === "plane" && one.origin === "body" ? sharedSideOf(sc0, faceEdit(sc0, one.ref), one.stable) : null; // (a side whose sketch line other linked bodies share: they change with it, `in_3035`)
  const linkWords: Notice | null = s.canceled?.note ? { kind: "status", text: "Operation canceled", action: { bar: true, label: "Undo", title: "Go back to it (Ctrl+Z)", intent: { type: "undo" } } }
    : s.op && !(s.op.kind === "extrude" && s.linkNote) ? null // (an extrude pulled by its arrow stays open after the step is made: the words stand while the arrow is up, `in_2908`)
    : s.linkNote ? { kind: "status", text: s.linkNote.text, action: linkAction(s.linkNote.to, s.linkNote.step) }
    : heldSide ? { kind: "status", text: LINKED_SIDE, action: linkAction("unlink", heldSide) } : shared ? { kind: "status", text: sharedSideNote(shared.others), action: linkAction("unlink", shared.step) } : null; // (a side of a linked body with no arrow: why, and the way on, `in_3017`)
  // whole bodies, or a sketch, are selected: the bottom line has a Hide button after what else it offers (`in_2879`)
  const base = linkWords ?? apartNote(s) ?? continueNote(s, touch);
  const hide = s.op || s.tool || s.drag || s.repeat || s.picking || s.awaiting ? null : hideOffer(s, sc0, picked) ?? (s.justHid && !picked.length ? { label: "Show", icon: "eyeOff", title: "Show it again", intent: { type: "runAction", id: "view:unhide" } } : null);
  const withHide: Notice | null = !hide ? base : base?.kind === "status" && !base.also && base.action ? { ...base, also: hide } : !base || (base.kind === "status" && !base.action && !base.text) ? { kind: "status", text: base?.text ?? "", action: hide } : base;
  // whole bodies are selected, one or many, and there are others in view: the bar has an Isolate button of its own (`ui/isolatebutton.ts`, `in_3093`, `in_3095`), so no message or lesson in the line takes it away
  const canIsolate = !s.op && !s.tool && !s.drag && !s.repeat && !s.picking && !s.awaiting && picked.length > 0 && picked.every((r) => sc0.parts[r]?.kind === "body") && !isolatedNow(s).length && !whyNoIsolate(sc0, picked);
  return { ...f, canIsolate, notices: noticesOf(f, withHide) };
}
/** While Pick again is on (`repick.ts`): the model as the step finds it, what is picked lit, the bar with Apply and Cancel, and nothing else that could be pressed. */
function repickFrame(s: AppState, r: Repick, size: { w: number; h: number }, now: number, touch: boolean): Frame {
  const [kind, words] = r.kind === "edges" ? ["edge", "Click the edges, then press Enter or the pulsing button"] : r.kind === "faces" ? ["hollow", "Click the faces, then press Enter or the pulsing button"] : ["pushpull", "Click the face, then press Enter or the pulsing button"];
  const f = frameBase({ ...s, ...BARE, session: r.view }, size, now, touch);
  const shown = { ...f, suggest: null, bar: null, done: null, isolated: false, annotations: [], similar: null, selectedName: null, operating: true, fitGhosts: null /* (the ghosts of the clearances would stand over what is to be picked) */, confirm: { kind, label: "Pick again", text: needText(words, r.view.message) } };
  return { ...shown, canIsolate: false, notices: noticesOf(shown, null) };
}
function frameBase(s: AppState, size: { w: number; h: number }, now = 0, touch = false): Omit<Frame, "notices" | "canIsolate"> {
  const gpu = gpuMotion(s);
  if (gpu?.shownFree && s.op?.free) s = { ...s, op: { ...s.op, free: gpu.shownFree } };
  // a hollow wall whose arrow is held is drawn by its ghost alone, and the body is worked out when the arrow is let go: each answer of the kernel put in the middle of the drag flashed against the ghost (`dec_arrow_ghost`). No ghost to draw: the kernel's preview as before.
  const ghostOnly = s.op?.kind === "hollow" && !!s.drag && "handle" in s.drag && !!s.op.value && !!hollowGhost(s, s.op) && ghostAllowed("hollow");
  const shown = gpu ? gpu.shown : ghostOnly ? null : operationResult(s);
  if (previewOf !== opKey(s.op)) { previewHeld = []; previewProblem = null; previewNote = null; previewOf = opKey(s.op); } // (what was said of another operation is not said of this one)
  const sc = shown?.scene ?? sceneOf(s.session);
  const selAll = selectionOf(s.session);
  const sel = foreignSelection(s, selAll) ? [] : selAll; // (another sketch's figure while a sketch is open: none of the usual bubbles, chips or constraints stand for it, only the bottom line's "Edit [name]"; it is still lit, `in_2816`)
  const selBodies = bodiesOfSelection(sc, sel); // (the bodies that are selected, or have a face selected)
  const outcome = shown?.outcome ?? s.session.outcome;
  // a whole-body drag is drawn by a matrix; when it is let go the picture stays moved until the kernel's answer for the new step comes (it would jump back otherwise)
  const settling = !gpu && !!outcome.kernel?.stale && !!lastDrag && sc.steps.length > lastDrag.steps && sc.steps.length <= lastDrag.steps + (lastDrag.made ?? 1);
  if (!gpu && !settling && !outcome.kernel?.stale) lastDrag = null;
  const bodyMatrix = gpu ? gpu.matrix : settling ? lastDrag!.matrix : null;
  const bodySplit = bodyMatrix ? (gpu ? gpu.split ?? null : lastDrag?.split ?? null) : null;
  // the exploded view (`dec_feature_assembly_aids`): each body is drawn moved by its own matrix, as the bodies that follow a played joint are; nothing is made. Not while something moves or is being made
  const apart = !gpu && !settling ? explodedOf(s, sc, outcome) : null;
  const index = partIndex(sc);
  // the handles follow what they drag, live (a body being moved takes its arrows with it)
  const raw = gizmoOf(s);
  const live = s.op?.kind === "pushpull" || s.op?.kind === "extrude" || s.op?.kind === "offsetplane"; // (their arrows follow inside `gizmoOf`)
  const followedGizmo = raw && !live ? followed(raw, s.drag && "handle" in s.drag ? s.drag.handle : null, s.op?.value ?? null) : raw;
  // the arrows of a body's move that stood up by themselves come back at the kernel's box, which is still the old one for a moment after the drag: they stay where the body was drawn (`in_230`)
  const m = settling && !s.op && lastDrag?.matrix && activeOp(s)?.kind === "move" ? lastDrag.matrix : null;
  const gizmo = cutGizmo(s) ?? (s.fitting ? gizmoOf(s) : apart?.picked ? explodeHandles(s) : followedGizmo && m ? { centre: add(followedGizmo.centre, [m[12]!, m[13]!, m[14]!]), handles: followedGizmo.handles.map((h) => ({ ...h, points: h.points.map((q) => add(q, [m[12]!, m[13]!, m[14]!])) })) } : followedGizmo);
  // the arrow of a push / pull, an extrude or a fillet / chamfer that showed up by itself has its bubble too, ready for a typed size
  const auto = s.op || s.tool?.kind === "gear" || s.tool?.kind === "cam" || s.tool?.kind === "model" ? null : activeOp(s); // (a gear's, a cam's or a model's number box is not pushed aside by the size bubble of the face that is selected, `in_864`, `in_1256`)
  const shownOp = s.op ?? (auto && !(s.cam.straight && auto.kind !== "edge") && (auto.kind === "pushpull" || auto.kind === "extrude" || auto.kind === "edge") ? auto : null);
  // the arrows of a move have a number bubble on each, there as long as the arrows are (`in_215`)
  const mo = !s.tool && !s.repeat ? (s.op ?? auto) : null;
  const movingOp = mo && mo.kind === "move" && (mo.target === "body" || mo.target === "plane" || mo.target === "sheet") ? mo : null;
  // the number of an operation's arrow shows only when that arrow is selected (clicked or taken), or a number is being typed for it: the arrows alone stay clean (`in_238`)
  const armed = !!s.handleSel && !!gizmo && gizmo.handles.some((h) => h.id === s.handleSel);
  const typing = !!shownOp && (shownOp.typed !== "" || shownOp.rot.some((t) => t !== "") || (scalesBody(shownOp) && (!!shownOp.sizeField || sizeTypedNow(shownOp)))); // (a scale's size box being typed in is typing too, `in_2705` point 8)
  // (the one arrow of a pull, an extrude or a round has its number on it as soon as it is there, `in_2016`: nothing else is on the body to keep clean)
  const oneArrow = false; // (`in_2138`: back to `in_238`: an arrow carries its number only when it is clicked, taken or typed for; `in_2016` showed it at once)
  // a selected face with a clearance: its number is up at once, with the clearance and the total beside it (`dec_clearance_tool`); in the tool the number is the clearance's own
  const sizes = s.fitting ? faceSizes(fitPreview(sc, s.fitting), s.fitting.click.selection) : !s.tool && sel.length === 1 ? faceSizes(sc, sel) : null;
  const fitted = !s.fitting && shownOp?.kind === "pushpull" && sizes?.original !== undefined;
  const numberShown = fitted || armed || typing || shownOp?.kind === "revolve" || !!(s.drag && "handle" in s.drag) || !!(s.drag && "body" in s.drag && s.lockAxes.length > 0); // (a body dragged free along the axes chosen shows their numbers as it goes, `in_1207`) // (a body dragged free shows no position bubbles while it is dragged: it is the picture that is moved, `in_489`)
  // a body dragged against its mates: they are red while it is held back, as a refused change shows what it would have broken (`in_338`)
  const noteOp = s.op ?? (s.repeat ? liveRepeat(sceneOf(s.session), s.repeat) : null);
  const hardWhy = noteOp && !gpu && sceneOf(s.session).hard?.length ? hardNote(sceneOf(s.session), noteOp) : null; // (what a repeat, a mirror or a pull that is open runs into, `in_475`)
  const flash: FlashFrame | null = hardWhy?.hit.length ? { t: 0, victims: [], culprits: [], parts: hardWhy.hit } : gpu?.hardHit?.length ? { t: 0, victims: [], culprits: [], parts: gpu.hardHit } : gpu?.blocked?.length ? { t: 0, victims: gpu.blocked, culprits: [], parts: flashParts(sc, gpu.blocked) } : s.op && previewHeld.length && !refusedNow(s.op) ? { t: 0, victims: previewHeld, culprits: [], parts: flashParts(sc, previewHeld) } : flashOf(s, sc, now); // (a pull held back by constraints of a sketch: they are red while it is held, `in_1173`)
  const operating = !!(s.op || s.repeat || s.cut || s.picking); // (an operation is open, a repeat or a Boolean being set up too: what does not belong to it is out of the way until it is done, `in_3499`)
  const busy = !!s.tool || operating; // while a tool or operation is running its number chip is shown, not the constraints
  // while the arrow of an operation is dragged the body is drawn rough, a little behind the pointer, and has no faces or edges of its own (`in_358`): what was selected is lit from the last whole answer, so it stood
  // as a ghost where the face or the edge had been, and its outline ran ahead of the body (`in_1934`, `in_1935`). Nothing selected or pointed at is lit until the pointer is let go; the arrow and its number say what is in hand.
  const sizing = !!s.drag && "handle" in s.drag && !!s.op;
  const suggest = busy || s.motion?.fix ? null : suggestionsFor(sc, sel, nearTolMm(s.cam), seenIn(s.cam, sc, size), s.offersAll);
  // the constraints on offer stand on the parts as amber bubbles (`in_1899`); the bar keeps what is not a constraint of a drawing (select similar, group, the mates of bodies)
  const onParts = (id: string): boolean => !id.startsWith("select:") && !id.startsWith("mate:");
  // two parts of two bodies selected (`dec_body_alignment` section 4, `in_2662`): the alignments that fit them stand by the part moved to as named bubbles, the first stage (a click moves the body); one "⋯" for
  // what is behind it, theirs and the mates' together
  // the Align tool chosen with whole bodies selected: the rows between whole bodies instead, by the last body (`dec_body_alignment` section 4, "by the tool")
  const bodyAligns = s.alignBodies && !busy && !s.motion?.fix ? bodyAlignOffers(sc, sel, s.offersAll) : null;
  const aligns = busy || s.motion?.fix ? null : bodyAligns ?? alignOffers(sc, sel, s.offersAll);
  const offered = ((): Suggestions["items"] => {
    const own = suggest ? suggest.items.filter((i) => onParts(i.id)) : [];
    if (!aligns) return own;
    const all = [...aligns.items, ...own], more = all.filter((i) => i.id === OFFER_ALL);
    return more.length < 2 ? all : [...all.filter((i) => i.id !== OFFER_ALL), s.offersAll ? more[0]! : { id: OFFER_ALL, label: `${more.reduce((n, i) => n + (parseInt(i.label, 10) || 0), 0)} more that fit` }];
  })();
  const offerSpot = aligns?.at ?? suggest?.at ?? null;
  // nothing on offer for a selection: what the parts just drawn or moved are close to is, for a short time, fading at the end (`in_1917`)
  const recentAge = s.recent ? (s.sketchOn ? 0 : now - s.recent.at) : Infinity; // (what a sketch's part was just near stays offered while the sketch is open, tool in hand or put away, `in_2675`; a pull's mate fades as before)
  // (with offers for a selection too: what was just drawn is selected, and its snaps are still what to offer first, `in_1926`; one that the selection already offers is not said twice)
  const sameOffer = (a: { id: string; kind?: string; parts?: Ref[] }, b: { id: string; kind?: string; parts?: Ref[] }): boolean => (a.kind ?? a.id) === (b.kind ?? b.id) && !!a.parts && !!b.parts && a.parts.length === b.parts.length && a.parts.every((r) => b.parts!.includes(r));
  const recent = s.recent && !s.drag && (!operating || (!!s.op && !!s.recent.snaps?.some((x) => x.kind.startsWith("mate:")))) /* (a pull that snapped: its offer stands while the pull is still open, `in_2018`) */ && !s.offersAll && recentAge < settings.sketch.recentStayMs + settings.sketch.recentFadeMs ? recentOffers(sc, s.recent.refs.filter((r) => r in sc.parts), nearTolMm(s.cam), seenIn(s.cam, sc, size), s.recent.snaps ?? []).filter((r) => !offered.some((o) => sameOffer(o, r))) : [];
  // the snap a drag holds is shown as the offer it is paired with, on the part, while it holds (`in_2024` to `in_2026`): the one mark of a snap; it stays as the offer when the drag ends
  const sketchDrag = !!s.drag && !("handle" in s.drag) && !("body" in s.drag) && !("camera" in s.drag);
  const held = sketchDrag && s.snapped.length /* (those the person has not set to be made by themselves: the ones that are, are made with the move, `dec_auto_constraint_toggles`) */ ? recentOffers(sc, [], nearTolMm(s.cam), seenIn(s.cam, sc, size), s.snapped).filter((r) => !offered.some((o) => sameOffer(o, r))) : [];
  // one offer from the snaps, not all of them at once (`in_2065`, `in_2066`): the one the snap made or the middle, else a join (a point on a line or circle, the same place), a parallel or a perpendicular, then level or upright;
  // the rest are behind the "⋯" of the selection, where they are still offered
  const snapRank = (i: { id: string; kind?: string }): number => i.id.startsWith("recent:snap|") || i.kind === "midpoint" ? 0 : /^(onLine|onCircle|coincident|corner|concentric|tangent)/.test(i.kind ?? "") ? 1 : /^(parallel|perpendicular)/.test(i.kind ?? "") ? 2 : /^(horizontal|vertical)/.test(i.kind ?? "") ? 3 : 4;
  const oneSnap = <T extends { id: string; kind?: string }>(l: T[]): T[] => (l.length < 2 ? l : [[...l].sort((a, b) => snapRank(a) - snapRank(b))[0]!]);
  const recentOne = oneSnap(recent), heldOne = oneSnap(held);
  // the second stage of an alignment that was applied and whose body is still selected: its bubble again, with a padlock that keeps it (`dec_body_alignment` section 4). Also while the Move arrows of that body are up,
  // where a drag's snaps leave theirs; not the one a drag's own offer is saying at this moment (`recentOne`: the same mate, said once)
  const locks = s.aligned.length && !s.tool && !s.drag && !s.motion?.fix && !outcome.kernel?.stale /* (the faces read are the model's before its answer) */ && (!operating || s.op?.kind === "move") ? lockOffers(sc, s.aligned).filter((l) => !recentOne.some((r) => !!r.parts && !!l.parts && l.parts.every((q) => r.parts!.includes(q)))) : [];
  // while what the snaps just did is offered, the selection's own offers wait behind the "⋯" with the rest: one offer on show and the "⋯", not three and one more (`in_2069`)
  const offeredShown = ((): typeof offered => {
    if (!recentOne.length || s.offersAll) return offered;
    const rows = offered.filter((i) => i.id !== OFFER_ALL), more = offered.find((i) => i.id === OFFER_ALL);
    const hidden = rows.length + (more ? parseInt(more.label, 10) || 0 : 0);
    return hidden < 2 ? offered : [{ id: OFFER_ALL, label: `${hidden} more that fit` }];
  })();
  const recentAlpha = Math.max(0, Math.min(1, (settings.sketch.recentStayMs + settings.sketch.recentFadeMs - recentAge) / settings.sketch.recentFadeMs));
  // an offer that is pointed at shows what making it would move: an amber dashed arrow for each corner, from where it is to where it would go (`in_1918`)
  const pointed = s.hoverMark?.startsWith("offer:") ? [...offered, ...recentOne, ...locks].find((i) => `offer:${i.id}` === s.hoverMark) : undefined;
  // an alignment pointed at, not yet applied: a ghost of the body where it would go (`dec_body_alignment` section 4: "the pointer over a bubble shows a ghost of the body where it would go; a click moves it"), in the body's own see-through look
  const pointedBodies = bodyAligns && pointed?.id.startsWith("align:") && pointed.parts?.length ? alignBodiesGhost(sc, pointed.id.slice(6), pointed.parts) : null; // (a row between whole bodies: every body it would move, and the ones they are moved to)
  const alignGhost = ((): NonNullable<Preview["ghost"]> | null => {
    if (pointedBodies) return pointedBodies.tris.length ? { tris: pointedBodies.tris, rim: [], look: "body" } : null;
    if (!pointed || !pointed.id.startsWith("align:") || pointed.id.startsWith("align:lock") || pointed.parts?.length !== 2) return null;
    const pose = alignPose(sc, pointed.id.slice(6), pointed.parts[0]!, pointed.parts[1]!, undefined, s.aligned), body = pose ? bodyOfPart(sc, pointed.parts[0]!) : null;
    const tris = pose && body ? bodyTrisAt(sc, body, pose) : [];
    return tris.length ? { tris, rim: [], look: "body" } : null;
  })();
  const moveArrows: [Vec3, Vec3][] = pointed && !pointed.id.startsWith("mate:") && !pointed.id.startsWith("align:") /* (a mate moves a body, not corners: its faces are lit and a line runs between them, `in_2046`) */ ? offerMoves(sc, sel, pointed.id, nearTolMm(s.cam), seenIn(s.cam, sc, size)).flatMap(([a, b]): [Vec3, Vec3][] => {
    const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(d[0], d[1], d[2]), fw = basis(s.cam).forward;
    const u: Vec3 = [d[0] / len, d[1] / len, d[2] / len], side: Vec3 = [fw[1] * u[2] - fw[2] * u[1], fw[2] * u[0] - fw[0] * u[2], fw[0] * u[1] - fw[1] * u[0]];
    const h = Math.min(len * 0.5, (settings.sketch.arrowHeadPx * nearTolMm(s.cam)) / settings.sketch.snapPx);
    const wing = (sg: number): Vec3 => [b[0] - u[0] * h + sg * side[0] * h * 0.5, b[1] - u[1] * h + sg * side[1] * h * 0.5, b[2] - u[2] * h + sg * side[2] * h * 0.5];
    return [[a, b], [wing(1), b], [wing(-1), b]];
  }) : [];
  const barSuggest = suggest && suggest.items.some((i) => !onParts(i.id)) ? { ...suggest, items: suggest.items.filter((i) => !onParts(i.id)) } : null;
  // an Offset plane being pulled: the grid is on the plane as it is now, moving with the arrow, not left on the plane it is offset from (`in_2168`)
  const gp = (() => {
    if (s.op?.kind === "offsetplane") {
      const from = sceneOf(s.session).parts[s.op.parts[0]!], v = valueOf(s.op);
      if (from?.kind === "plane" && v) return { ...from, at: add(from.at, scale(normalOfPlane(from), v)) };
    }
    return gridPlaneOf(s);
  })();
  const drawingNow = !!s.tool && s.tool.kind !== "trim" && s.tool.kind !== "construction" && s.tool.kind !== "gear" && s.tool.kind !== "cam" && s.tool.kind !== "model"; // (a drawing tool armed on the world plane with no sketch mode: it is a sketch too, `in_2171`)
  // the detailed display (`dec_detailed_display`, `in_2692`, `in_2694`): what the open sketch is, worked out the whole time it is open (a tool or an operation on, or other words on the bottom line, do not put it away)
  const detailedState = ((r) => (r && (r.status === "conflict" || r.dof !== null) ? r : null))(settings.display.detailed && s.sketchOn ? sketchStateOf(s, sc, outcome) : undefined);
  const annotationsPresent = !busy; // (the bubbles are the only user of `avoid`: none are shown while a tool or operation runs)
  const listOpen = s.panel === "history" || s.panel === "sketches" || s.panel === "bodies"; // (the list the notice points at is open: the sketch's row is there to see, `in_2003`)
  askRegionEarly(s, shownOp);
  const drawnNow = carried(s, outcome.kernel?.mesh ?? null); // (with the kernel's answers alone: the last answer, its pulled face carried to the arrow)
  const solidNow = !s.op ? solidShown(s, outcome.kernel?.mesh ?? null) : null; // (a solid being placed is a tool, not an operation: `shown` is null for it and its picture was never drawn, `dec_solids`, `in_4151`)
  const toolNow = solidNow ?? (shown ? toolOf(s, outcome.kernel?.mesh ?? null, outcome.kernel && !outcome.kernel.stale && outcome.kernel.mesh && outcome.kernel.mesh.triangles.length ? outcome.kernel.mesh : null) : null);
  // a body that is dragged and holds a snap: a dashed line in the model from what it lines up with to the part of it that does (`dec_body_alignment` section 3; the sketch's guide and its colour, `in_1889`)
  const snapGuides = s.drag ? s.bodySnap.flatMap((b): [Vec3, Vec3][] => (b.guide && Math.hypot(b.guide[1][0] - b.guide[0][0], b.guide[1][1] - b.guide[0][1], b.guide[1][2] - b.guide[0][2]) > 1e-6 ? [b.guide] : [])) : [];
  const previewNow = mergedGuides(withMeasure(withGhost(previewFor(sc, s.tool), s, shown && !outcome.kernel?.stale ? outcome.kernel?.mesh ?? null : null) ?? (s.dragHint?.guides?.length ? { segments: [], guides: s.dragHint.guides, circle: null, cursor: null } : snapGuides.length ? { segments: [], guides: snapGuides, circle: null, cursor: null } : moveArrows.length ? { segments: [], guides: moveArrows, circle: null, cursor: null } : alignGhost ? { segments: [], circle: null, cursor: null, ghost: alignGhost } : null), s.fieldFocus || (shownOp?.kind === "pushpull" && shownOp.typed !== "") /* (the amber line is the clue to what the number measures, so it also shows when the number is typed straight after selecting the face, with no click into the box, `in_2692`, question 8 of the walkthrough; a push that takes the whole body has nothing left to measure and its line ran off below the ground, `solid-6`) */ && !(shownOp?.kind === "pushpull" && !shownOp.stepNumber && pushedThrough(sceneOf(shownOp.made ? undone(s.session) : s.session), shownOp)) ? measureLine(shownOp, s.grab) : null)); // (drawn above the notices: a ghost on the screen is the answer to the pointer, so the working sign keeps away while one is shown, `dec_arrow_ghost`)
  // what the row under the pointer in a list is about is lit in the view (`in_3179`), and all of a sketch while the pointer is on its name or the name's icons (`ui/sketchnames.ts`); not while something is dragged, when nothing of the body is lit
  const inList = s.panel === "history" || s.panel === "bodies" || s.panel === "sketches";
  // (a hidden body stays out of sight while the pointer is on its row: lit, it looked as if the eye had done nothing)
  const listed = (s.drag || s.motion ? [] : [...(s.panelHover && inList ? partsOfRow(sc, s.panelHover) : []), ...(s.nameHover ? partsOfRow(sc, `sk:${s.nameHover}`) : [])]).filter((r) => !(sc.parts[r] && inHiddenBody(sc, sc.parts[r]!)));
  const faint = takenAway(s);
  // the ghosts stay up through a face's pull: they are the difference between the body drawn and the reference being moved
  const pulling = s.op?.kind === "pushpull";
  const ghosts = s.motion || s.repeat || s.exploded !== null || (s.op && !pulling) || (s.drag && !("camera" in s.drag) && !pulling) ? null : fitGhosts(fitPreview(sc, s.fitting), s.op?.kind === "pushpull" ? [...sel, ...s.op.parts] : sel, s.fitting, sceneOf(s.session));
  /* a face that wears its ghost lets go of the teal: the two on one surface made a muddy colour (`dec_clearance_tool`) */
  const ghosted = new Set<Ref>(ghosts?.map((g) => g.ref));
  const whole = ghostOnly ? null : toolNow ? toolNow.mesh : shown && s.op?.kind === "hollow" && outcome.kernel?.stale && previewNow?.ghost?.look === "body" ? null : drawnNow; // (the hollow ghost stands in for the body while the answer is awaited: the last answer drawn under it too made the see-through faces twice as dark, and light again when the answer came, `in_2767`)
  return {
    scene: sceneWithClearances(sc),
    mesh: whole ? clearedMesh([sc, sceneOf(s.session)], whole, whole === drawnNow ? outcome.kernel?.mesh ?? null : null) : whole,
    ...(s.op && shown && outcome.kernel ? { answer: outcome.kernel } : {}),
    pending: toolNow ? toolNow.tool : unlined((ghosted.size ? null : litFace(s, drawnNow)) ?? noSheet(s), !!s.drag && "handle" in s.drag),
    bodyMatrix: apart ? apart.matrix : bodyMatrix,
    sketchPlane: s.sketchOn || drawingNow ? sketchPlaneNow(s) : null,
    ...(s.sketchOn || drawingNow || s.partCut ? { sketchFocus: s.partCut?.id ?? s.sketchOn?.edit?.id ?? s.session.sketchNow?.id ?? null } : (() => { const f = pickedSketch(sc, selectionOf(s.session)); return f ? { sketchFocus: f } : {}; })()), // (`in_2854`: with no sketch open, the one sketch picked stays dark and the others fade)
    bodySplit: apart ? apart.split : bodySplit,
    bodyColors: colouredItemsOf(sc, outcome),
    hiddenBodies: hiddenItemsOf(sc, outcome), // (a sketch opened again changes nothing of how the bodies are drawn: the open sketch shows through them and is picked through them, and the cut along the plane is there for a body in the way, `in_2804`; for a day the bodies were drawn faint, `in_2677`)
    thin: s.panel === "measure" && !outcome.kernel?.stale ? thinPlacesOf(sc, sel) : null,
    cutGhosts: shownGhosts(s, sc, sel),
    clash: s.motion?.contact?.jam && s.motion.contact.clash?.length ? s.motion.contact.clash : null, // (the two bodies of a jam, whole, shaded red, `in_1191`) // (the places where bodies are in each other when a motion has stopped: in the red of the thin places)
    bodyEyes: operating ? [] : index.bodies.flatMap((p) => { if (!p.bbox) return []; const [lo, hi] = [p.bbox.min, p.bbox.max]; const corners: Vec3[] = []; for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) corners.push([x, y, z]); const drives = animated(sc).get(p.ref); const m = s.motion; return [{ ref: p.ref, hidden: !!sc.hiddenBodies?.includes(p.ref), corners, ...(drives && selBodies.has(p.ref) ? { selected: true as const } : {}), ...(drives ? { play: m && m.body === drives && m.playing ? "pause" as const : "play" as const } : {}) }]; }),
    eyesQuiet: true, // (a body that is shown has no eye of its own now: Hide body is in the View menu, `in_697`; a hidden body keeps its eye)
    bar: busy || s.drag || s.repeat ? null : barOf(barFacts(s, sc, sel, selBodies, index, gearChipOf(sc, sel) ?? keywayChipOf(sc, sel) ?? holeChipOf(sc, sel) ?? connectChipOf(sc, sel)), suggest ? suggest.at : null),
    gearChip: s.tool || operating || s.drag ? null : gearChipOf(sc, sel) ?? keywayChipOf(sc, sel) ?? holeChipOf(sc, sel) ?? connectChipOf(sc, sel), // (the gear's icon is there when the gear is selected, not when the pointer is over it, `in_962`)
    followers: apart ? apart.followers : gpu?.followers ?? (settling ? lastDrag?.followers ?? [] : []),
    selectionMatrix: s.motion ? selectionMatrixOf(s.motion, selBodies) : null,
    selectionMoves: !!bodyMatrix && sel.length > 0 && sel.every((r) => { const p = sc.parts[r]; return !!p && (p.kind === "body" || p.origin === "body"); }),
    highlight: { ...(listed.length ? { listed } : {}), ...(apart?.picked ? { shifts: apart.shifts } : {}), sketching: !!(s.tool || s.sketchOn), ...(s.sketchOn ? { seeThrough: s.sketchOn.edit?.id ?? s.session.sketchNow?.id ?? null } : {}), ...(s.through !== null ? { through: throughNow(s.through, now) } : {}), bodyTris: sizing ? {} : bodyTrisOf(sc, s.session.outcome, [s.session.hover, ...sel, ...listed, ...(apart?.picked ?? [])]), hover: s.motion || sizing || (s.session.hover !== undefined && ghosted.has(s.session.hover)) ? undefined : s.session.hover, /* (a visible sheet lights the teal hover disc as every surface does, `in_470`) */ hoverPoint: s.motion || (s.session.hover !== undefined && ghosted.has(s.session.hover)) ? null : s.hoverPoint, selection: s.fitting ? s.fitting.click.selection.filter((r) => !ghosted.has(r)) : ghosted.size ? (apart?.picked ? apart.picked : s.moverSphere || sizing ? [] : sel.filter((r) => !ghosted.has(r))) : apart?.picked ? apart.picked : s.moverSphere || sizing ? [] : [...selAll.filter((r) => !isSectionPlane(sc, r) && !(s.op?.kind === "edge" && s.op.made && !s.drag && s.op.parts.includes(r))) /* (a fillet or chamfer that is made and let go of: the edge it was made on is gone from the body, and its teal showed again where it had been) */, ...(s.op?.twoDist ? [chosenFace(sceneOf(s.op.made ? undone(s.session) : s.session), s.op)?.ref].filter((r): r is Ref => !!r) : [])], /* (the face the first distance is along is lit like a selected face, `dec_chamfer_two_distances`) */ /* (the object is not what is selected while the mover is oriented: it is only drawn as wireframe, `in_421`) */ // (a cross section plane is drawn by its own faint quad, not lit like a face, `in_396`)
    held: [...new Set([...focusParts(sc, s.focus), ...focusParts(sc, s.hoverMark)])], // (what a made constraint ties, its bubble open or pointed at: green, the colour of what is applied; amber is for what is on offer, `in_1916`)
    amber: [...new Set([...s.bodySnap.map((b) => b.target).filter((r) => r in sc.parts), ...(s.op?.kind === "loft" ? loftStarts(sceneOf(s.session), s.op) : []), ...(s.op?.kind === "sweep" ? sweepStart(sceneOf(s.session), s.op) : []), ...(pointed ? (pointedBodies ? pointedBodies.to : (pointed.kind ?? pointed.id).startsWith("align:") ? (pointed.parts ?? []).slice(1) : pointed.parts ?? []).filter((r) => r in sc.parts) : []), /* (an offer pointed at: what it would tie, `in_1908`; an alignment of bodies: only what the body is aligned to, the body that moves is the ghost, `dec_body_alignment` section 4 rule 5) */ ...variableStart(sceneOf(s.op?.made ? undone(s.session) : s.session), s.op), ...[...(s.tool?.hints ?? []), ...(s.dragHint?.hints ?? []), ...(s.tool && s.tool.points.length === 2 ? (s.tool.ends ?? []).flat() : [])].flatMap((h) => h.ref ? [h.ref] : [])])], red: { refs: flash?.parts ?? [], alpha: flash ? 1 - flash.t : 0 }, green: { refs: flash?.greenParts ?? [], alpha: flash ? 1 - flash.t : 0 }, temp: s.repeat && !s.op ? temporaryParts(sceneOf(s.session), sc) : [], spread: s.spread },
    preview: faint ? { ...(previewNow ?? { segments: [], circle: null, cursor: null }), faint } : previewNow, // (the line and its two spots show only while the arrow is taken or its number is being typed, `in_2064`)  (the picture itself moves now: the thin rings that stood in for it are not needed)
    entry: withSizes(clearanceEntry(s, gizmo) ?? asReference(unheld(s, inUnits(movingOp || (shownOp && !s.tool && hasGizmo(shownOp.kind) && !numberShown && !oneArrow) ? null : entryWhere(entryOf(sc, s.tool, shownOp, sceneOf(s.session)), s, gizmo, shownOp))), !!fitted), sizes, !!s.fitting),
    // (in the orient mode the operation's own numbers stay up, where its arrows stood, and the orb's are beside them, `in_3499`)
    entries: [...((own: Gizmo | null) => shownOp?.kind === "edge" && !s.tool && numberShown && stationEntries(shownOp, own).length ? stationEntries(shownOp, own) : shownOp?.kind === "revolve" && !s.tool ? withAngle(revolveEntries(shownOp, own, s.drag && "handle" in s.drag ? s.drag.handle.id : s.handleSel, s.orbRef), s.drag && "handle" in s.drag ? s.drag.handle.id : s.handleSel, entryWhere(entryOf(sc, s.tool, shownOp, sceneOf(s.session)), s, own, shownOp)) : shownOp?.kind === "loft" && !s.tool ? loftEntries(sceneOf(s.session), shownOp) : shownOp?.kind === "mirror" ? mirrorEntries(shownOp, own)  : shownOp?.kind === "scale" && shownOp.axes ? scaleEntries(shownOp, own) : s.repeat && !s.op ? repeatEntries(liveRepeat(sceneOf(s.session), s.repeat), own, s.cam, s.repeat.chosen ?? null) : movingOp && (numberShown || s.lockAxes.length > 0) ? moveEntries(s.handleSel?.startsWith("move:") ? { ...movingOp, axis: "xyz".indexOf(s.handleSel[5]!) as 0 | 1 | 2 } : movingOp, own, moveOffset(sceneOf(s.session), movingOp), s.lockAxes) : [])(s.moverSphere ? gizmoOf({ ...s, moverSphere: false }) : gizmo), ...(s.moverSphere && moverOp(s) && !s.tool && gizmo ? moverPlaceEntries(gizmo, moverOp(s)!.frame, orbShow(s, now), s.lockAxes, s.orbRef, moverOp(s)!.kind === "scale") : [])].map((e) => unheld(s, inUnits(e))!),
    helper: null, // (the words of the repeat arrow are the bar's, `in_2814`)
    fadeHold: (!!s.drag && "handle" in s.drag) || !!s.op, /* (an operation still open keeps its sketch as it was: it is put away when the operation is closed, not when the step first shows, `in_2196`) */
    done: s.sketchHid && !listOpen && !s.op && !sketchShown(sceneOf(s.session), s.sketchHid.sketch) && !(s.session.revealSketch ?? "").split("|").includes(s.sketchHid.sketch) ? /* (said only of a sketch that is in fact hidden) */ { kind: "done", ...(s.sketchHid.centre ? { at: s.sketchHid.centre } : {}), text: s.sketchHid.after ? `Sketch hidden after ${s.sketchHid.after}` : isCutSketch(s.sketchHid.sketch) ? "Cut hidden" : "Sketch hidden", action: { label: "Show", title: isCutSketch(s.sketchHid.sketch) ? "Show this cut again in History" : "Show this sketch again in History", intent: { type: "showHidden" }, hold: { type: "holdHidden" } } } : s.sketchEnded && !listOpen && !s.op && !s.sketchOn ? /* (`in_3576`; a sketch hidden has its own note, above) */ { kind: "done", ...(s.sketchEnded.centre ? { at: s.sketchEnded.centre } : {}), text: "Sketch ended", action: { label: "Edit sketch", title: "Go back to editing this sketch", intent: { type: "panelRow", id: `sk:${s.sketchEnded.sketch}`, act: "edit" }, hold: { type: "holdHidden" } } } : s.screwOffer && s.screwOffer.at === s.session.history.cursor && !listOpen && !s.op && !s.tool && !s.sketchOn ? { kind: "done", text: "Holes cut", action: { label: s.screwOffer.label, title: "Put a fastener in each of these holes", intent: { type: "runAction", id: `fastener:put:${s.screwOffer.step}` } } } : null,
    busy: (!!s.session.outcome.kernel?.stale && !(shown && s.op && previewNow?.ghost)) || !!s.building,
    ...(shown && s.op && outcome.kernel?.stale && !previewNow?.ghost ? { refining: true, ...(outcome.kernel.totalMs > SLOW_ANSWER_MS ? { slow: true } : {}) } : {}),
    ...(s.building ? { busyText: buildingText(s.building) } : s.session.outcome.kernel?.partial ? { busyText: `Building ${s.session.outcome.kernel.partial.done} of ${s.session.outcome.kernel.partial.total} parts…` } : {}),
    standIns: standIns(sc, outcome.kernel),
    lookHint: lookOf(sc, sel, s.cam, s.world).lookHint,
    facing: facingOf(s.cam),
    touchHelper: touchHelperOf(s, gizmo),
    undoRedo: { undo: s.session.history.cursor > 0, redo: canRedoOn(s.session.history) },
    box: s.box ? { ...s.box, touching: crossing(s.box) } : null,
    avoid: busy || !annotationsPresent ? { segs: [], pts: [] } : avoidOf(sc),
    hint: s.tool?.hints?.length && s.tool.cursor ? { kinds: s.tool.hints.map((h) => h.kind), at: s.tool.cursor } : s.dragHint?.hints.some((h) => settings.sketch.autoConstraints[h.kind]) || s.dragHint?.made?.length ? { kinds: [...s.dragHint.hints.filter((h) => settings.sketch.autoConstraints[h.kind]).map((h) => h.kind), ...(s.dragHint.made ?? [])], at: s.dragHint.at } : null, // (the guides' constraints a move made, Same height and Same position across, are marked with them, `in_2706`) (a drag's snaps are the amber offers on the parts, above; the mark by the pointer is only for a line that is not there yet, and for the kinds set in Settings to make their constraints themselves, `dec_auto_constraint_toggles`)
    panel: markIsolated(madeStep(litStep(offerKeep(offerRepick(markUnsure(panelOf(s.panel, s.panel === "fits" ? fitPreview(sceneOf(s.session), s.fitting) : sceneOf(s.session), sel, { ...panelErrors(s) /* (in plain words whatever else is marked, `in_2689`, `change-broken-step-gives-no-reason-and-no-repair`: with no round left out the rows had the kernel's own words) */, ...Object.fromEntries(Object.entries(s.session.outcome.skipped ?? {}).map(([k, why]) => [k, canRepick(s.session.history, k) ? `left out, the model goes on without it: ${plainError(why, sceneOf(s.session))}. Press Pick again, or delete this row` : `left out, the model goes on without it: ${plainError(why, sceneOf(s.session))}. Select its edge and make it again, or delete this row`])) } /* (a round a pull left with no edge to be made on, `in_2050`) */, s.showSketch, s.session.history, s.stepEdit, s.partCut && !s.partCut.preview ? s.partCut.id : s.sketchOn ? s.session.sketchNow?.id ?? null : null, s.fitting), sceneOf(s.session), s.session.outcome.doubts), s.session), s.session), s.stepSel && cutHead(sceneOf(s.session), s.stepSel), s.rowFlash?.ids.map((id) => cutHead(sceneOf(s.session), id))), s.panel === "history" && !s.stepSel ? ((id) => id && cutHead(sceneOf(s.session), id))(madeNow(s)?.step ?? null) : null), sceneOf(s.session), isolatedNow(s).length > 0),
    isolated: isolatedNow(s).length > 0,
    annotations: busy ? [...withFlashed([], sc, refusedNow(s.op) || (flash?.t === 0 && (gpu?.blocked?.length || (s.op && previewHeld.length))) ? flash : null), ...(recentOne.length ? offerAnnotations(sc, [], recentOne, null, recentAlpha) : []), ...(locks.length ? offerAnnotations(sc, [], locks, null) : [])] : withDimArrows([...withClash(withFlashed(withAppliedToggle(shownConstraints(s, sc, sel), s.hideApplied), sc, flash), sc, outcome, !!s.sketchOn), ...(s.tape ? tapeAnnotations(sc, sel) : []), ...(offerSpot && offeredShown.length ? offerAnnotations(sc, sel, offeredShown, offerSpot) : []), ...(locks.length ? offerAnnotations(sc, [], locks, null) : []), ...(recentOne.length ? offerAnnotations(sc, [], recentOne, null, recentAlpha) : []), ...(heldOne.length ? offerAnnotations(sc, [], heldOne, null) : [])], (a) => a.open || a.id === s.hoverMark || !!a.always /* (the detailed display: every locked dimension of the open sketch has its line and its witness lines, `dec_detailed_display`) */ || !!s.bubbleShift[a.id] /* (a bubble taken away from its line keeps its dimension line, `constraints-12`) */ || (touch && a.relationId === null) /* (a finger: the measurement of what is selected shows its arrow as it stands, for it has nothing to tap open; a locked number shows it once tapped) */, nearTolMm(s.cam) / settings.sketch.snapPx, basis(s.cam).forward, (id) => { const by = s.bubbleShift[id]; if (!by) return null; const { right, up } = basis(s.cam), k = nearTolMm(s.cam) / settings.sketch.snapPx; return [(right[0] * by[0] - up[0] * by[1]) * k, (right[1] * by[0] - up[1] * by[1]) * k, (right[2] * by[0] - up[2] * by[1]) * k]; }),
    flash,
    refusal: flash && s.flash ? refusalOf(s.flash) : null, // (`inv_constraint_uniformity`: a constraint that is violated always flashes and always offers to be deleted: with the change that was refused to go on with, or alone when the change stays)
    grid: gp && settings.grid.show ? gridFor(s.cam, gp, size.w, size.h) : null, // on: the world plane that is on always has its grid (`in_190`)
    suggest: barSuggest,
    cut: s.cut ? { parts: cutParts(sceneOf(s.session), s.cut) } : null, // (the bodies as they are, not as the preview of the cut shows them)
    confirm: s.partCut && (!s.partCut.auto || !s.partCut.preview) /* (Split part's preview is its own window's; at the lines the bar has the cutter's buttons) */ && !s.op && (!s.partCut.trim /* (the cutter's buttons are there from the start) */ || !s.tool || s.partCut.lines.length) ? { kind: s.partCut.trim ? "molding" : "scissors", label: s.partCut.trim ? "Traced trim" : "Part cutter", ...(s.partCut.auto || !s.partCut.preview && !cutWhole(s) && !(s.partCut.trim && s.partCut.lines.length) ? { cancelOnly: true as const } : {}), ...(s.partCut.preview ? { text: needText("This is how it comes apart: click a cut plane's edge to leave it out or put it back", s.session.message) } : {}) } : s.awaiting && !s.op && !s.tool && !s.repeat ? { kind: s.awaiting.icon, label: s.awaiting.label, text: needText(s.awaiting.why.charAt(0).toUpperCase() + s.awaiting.why.slice(1), s.session.message) } : s.picking && !s.op && !s.tool && !s.repeat ? { kind: s.picking.kind, label: OPEN_LABELS[s.picking.kind] ?? s.picking.kind, text: needText(pickingHint(sc, selectionOf(s.session), s.picking.kind) ?? (s.picking.why ? s.picking.why.charAt(0).toUpperCase() + s.picking.why.slice(1) : "Click what it needs"), s.session.message) } : s.moverSphere && moverOp(s)?.kind === "scale" && !s.tool ? { kind: "scale", label: SCALE_POINT_WORDS.pickingLabel, text: SCALE_POINT_WORDS.pickingText } /* (a scale has no mover and its orb is never turned: the bar says what is being picked, in the scale's own words, `in_2705` point 8; the other operations keep their own bar in the orient mode, `in_3499`) */ : s.cut ? { kind: s.cut.preset === "parts" ? "subtract" : s.cut.preset === "add" ? "union" : s.cut.preset, label: BOOLEAN_LABEL[s.cut.preset], ...(s.cut.preset === "parts" ? { teach: "parts" } /* (Parts shares the icon; Teach me opens its own chapter) */ : {}) } : s.tool ? null : s.repeat && !s.op ? { kind: s.repeat.op.kind, label: OPEN_LABELS[s.repeat.op.kind] ?? s.repeat.op.kind, ...(helperOf(s.repeat) ? { text: helperOf(s.repeat)!.text.charAt(0).toUpperCase() + helperOf(s.repeat)!.text.slice(1) } : {}) /* ("Pull to copy": the words of the arrow are in the bar, not in a bubble of their own, `in_2814`) */ } : s.op && s.op.kind !== "dimension" ? { kind: s.op.kind, label: OPEN_LABELS[s.op.kind] ?? s.op.kind } : autoRoundOp(s) ? { kind: "edge", label: OPEN_LABELS.edge ?? "edge" } : !s.op && !s.picking && !s.repeat && !s.cut && similarOf(s) ? { kind: "similar", label: "Select similar", text: similarWords(similarOf(s)!.count, similarOf(s)!.noun) } : s.tape && !s.op && !s.tool && !s.repeat && !s.cut && !s.picking ? { kind: "tape", label: "Tape measure", text: "Select faces to read how they stand", done: true } : s.dragSelect && !s.op && !s.tool && !s.repeat && !s.cut && !s.picking ? { kind: "seladd", label: "Select tool", text: "Drag to select. Tap to add or remove.", cancelOnly: true } : s.alignBodies && !s.op && !s.tool && !s.repeat && !s.cut && !s.picking ? { kind: "align", label: "Align", text: "Choose from the bubbles how the bodies line up", done: true } : null,
    sketching: !!s.sketchOn,
    operating,
    selectedName: s.sketchOn || s.op || s.tool || !sel.length ? null : ((): { id: string; name: string } | null => {
      if (sel.every((r) => sc.parts[r]?.origin === "drawn")) { const k = sketchOfSelection(sc, sel); return k ? { id: k.id, name: sketchLabel(k.id, sc) } : null; }
      const ids = new Set(sel.map((r) => { const p = sc.parts[r]; return p?.kind === "body" && typeof p.id === "string" ? p.id : ""; }));
      return ids.size === 1 && !ids.has("") ? { id: [...ids][0]!, name: bodyLabel(sc, sel[0]!) } : null;
    })(),
    sketchName: s.sketchOn ? ((id) => (id ? sketchLabel(id, sc) : s.sketchOn!.pending || nextSketchLabel(sc, s.session.history)))(s.sketchOn.edit?.id ?? s.session.sketchNow?.id ?? null) : null,
    sketchId: s.sketchOn ? s.sketchOn.edit?.id ?? s.session.sketchNow?.id ?? null : null, // (the bar's name box renames this one, `in_2816`)
    openCut: s.partCut && !s.partCut.preview && !s.op ? { id: s.partCut.id, name: sketchLabel(s.partCut.id, sc) } : null,
    sketchState: detailedState ? (detailedState.status === "conflict" ? "Over-constrained" : detailedState.dof === 0 ? "Fully defined" : dofWords(detailedState.dof!)) : null,
    sketchInk: detailedState && detailedState.status === "ok" ? (detailedState.dof === 0 ? settings.theme.sketch.fullyDefined : settings.theme.sketch.underDefined) : null,
    sketchCut: !!s.sketchOn && !s.sketchOn.off,
    unclipped: withUncut(unclippedOf(s), outcome, cutsNow(s)),
    tool: s.tool ? { kind: s.tool.kind, label: s.partCut ? (s.partCut.trim ? "Traced trim" : "Part cutter") : s.tool.solid ? SOLIDS[s.tool.solid.shape].label : ({ rect: "Rectangle", circle: "Circle", polygon: "Polygon", line: "Line", arc: "Curve", spline: "Spline", cam: "Cam", trim: "Trim", construction: "Construction", gear: "Gear", model: "Model", text: "Text", cutter: "Part cutter", solid: "Solid" } as const)[s.tool.kind], made: s.tool.made ?? 0, drawing: s.tool.points.length > 0, done: (s.tool.made ?? 0) > 0 && s.tool.points.length === 0, ...(s.tool.model ? { teach: ({ ballbearing: "bearing", keyhub: "keyhole", keyfit: "keyshaft", key: "keyshaft" } as Record<string, string>)[s.tool.model.kind] ?? s.tool.model.kind } : {}), ...(s.tool.gear ? { teach: gearTeach(s.tool.gear) } : {}) } : null,
    cutWire: !!s.op || !!s.repeat,
    fitGhosts: ghosts,
    triangles: s.triangles,
    wireframe: s.wireframe || (s.moverSphere && !!moverOp(s)) || s.op?.kind === "revolve" || s.op?.kind === "mirror" || s.op?.kind === "sweep" || s.op?.kind === "loft" || ((s.picking?.kind === "sweep" || s.picking?.kind === "loft") && !!pickingOp(s)) /* (what a sweep would make is drawn as wireframe, not as a made body, `in_529`, `in_530`) */, // (a hollow no longer fades every body to wireframe while its wall is pulled: the one material is shared by all bodies, so the others flashed; the body stays solid as the stable surface and the ghost is the moving one, `in_2816`)
    sections: cutsNow(s).map((c) => ({ at: c.centre, n: c.n, corners: squareOf(c.centre, c.u, c.v, c.extent), ...((skip) => (skip ? { skip } : {}))(uncutRanges(outcome, c.bodies)) })),
    cutMark: cutMarkAt(s, size.w, size.h),
    splitMax: s.partCut?.auto ? lengthSetText(s.partCut.auto.max) : null,
    splitShown: !!s.partCut?.preview,
    splitJoint: s.partCut?.auto?.joint ?? "",
    sectionPlanes: [...seamSheets(s), ...index.sections.filter((p) => p.extent !== undefined).map((p) => { const pl = p; return { ref: pl.ref, selected: sectionNow(s)?.ref === pl.ref, hover: s.session.hover === pl.ref, cutting: !!pl.cut, corners: (() => { const live = sectionNow(s); return live && live.ref === pl.ref ? squareOf(live.centre, live.u, live.v, pl.extent!) /* (its stored square, shifted and turned live: the one a click finds and the sketch on it lies square to; made afresh from the normal it jumped when the plane was selected, after review of `in_2704`) */ : squareOf(add(pl.at, scale(add(pl.u, pl.v), pl.extent! / 2)) as Vec3, pl.u, pl.v, pl.extent!); })() }; }), ...mirrorGuide(s)],
    fadeBody: fadeBodyOf(s, outcome.kernel?.mesh ?? null),
    worldHidden: s.worldHidden,
    hardMarks: sc.hard?.length ? Object.values(sc.parts).flatMap((p) => {
      // hidden, like a constraint that holds: a mark shows (red) only while its body is violated, that is while it is bumping into another hard body, or the history has put it into one (`in_489`, `in_478`)
      if (p.kind !== "body" || !p.id || !p.bbox || !sc.hard!.includes(p.id)) return [];
      const bump = bumpNote(sc, gpu?.bumping, p.ref);
      const over = overlapNote(sc, p.ref);
      if (!bump && !over.overlaps) return [];
      const at: Vec3 = [(p.bbox.min[0] + p.bbox.max[0]) / 2, (p.bbox.min[1] + p.bbox.max[1]) / 2, p.bbox.max[2]];
      const sh = bump?.shift ?? [0, 0, 0];
      return [{ ref: p.ref, at: [at[0] + sh[0], at[1] + sh[1], at[2] + sh[2]] as Vec3, ...over, ...(bump ? { bumps: bump.names } : {}) }];
    }) : [],
    panes: s.cam.straight || s.worldHidden ? [] : WORLD_NAMES.map((name) => ({ name, corners: paneCorners(name, gizmoScale(s.cam)), k: gizmoScale(s.cam), active: name === s.world, hover: name === s.paneHover })),
    gizmo: gizmo ? { handles: gizmo.handles, pulse: s.moverSphere || (s.op?.kind === "revolve" && !s.orbPinned) ? "pivot" : undefined, /* (only the orient mode pulses, and the revolve's orb that is ready to be oriented; the mirror's and the copies' orbs do not, `in_439`) */ hover: s.gizmoHover, active: s.drag && "handle" in s.drag ? s.drag.handle.id : null, chosen: armed ? s.handleSel! : s.op?.kind === "revolve" && !s.moverSphere ? `rev:turn:${"xyz"[s.op.axis]}` : s.op?.kind === "rotate" ? `rot:${"xyz"[s.op.axis]}` : null /* (a move's arrows are lit by being chosen, `locked`, and by nothing else: the arrow of the axis the move happens to have looked chosen when it was not, `in_2020`) */, locked: s.op?.twoWay ? ["pull", "pull:in"] : s.repeat && !s.op && s.repeat.op.kind === "linear" && s.repeat.chosen ? [`lin:${s.repeat.chosen.slice(4, 5)}`, `cnt:${s.repeat.chosen.slice(4, 5)}`] : [...s.lockAxes.map((k) => `${(s.op ?? activeOp(s))?.kind === "scale" ? "scale" : "move"}:${"xyz"[k]}`)] } : null,
    similar: similarOf(s),
    toolpath: s.preview ? previewView(s.preview.toolpath, s.preview.at) : null,
    explodeBar: s.exploded !== null ? { amount: s.exploded, max: settings.assembly.explodeMax, moved: Object.keys(explodeMoves(s.explodeKept)).length > 0, canApply: !openExplosion(sc) } : null,
    apart: !!openExplosion(sc),
    motionBar: s.motion ? { amount: shownAmount(s.motion), lo: s.motion.lo, hi: s.motion.hi, kind: s.motion.kind, playing: s.motion.playing, speedK: s.motion.speedK ?? 1, noteDetail: s.motion.contact?.jam ? `${s.motion.contact.jam}: click to see where` : null, reversed: s.motion.speed < 0, springs: springsOf(sc, s.motion), links: s.motion.mate ? linksOf(sc, s.motion.mate, s.motion.kind).map((l) => ({ id: l.id, ratio: l.k, kind: l.kind })) : [], label: `${s.motion.kind === "turn" ? "turned" : "slid"} ${steadyNumber(shownAmount(s.motion))}${s.motion.kind === "turn" ? "°" : " mm"}`, note: motionNote(s.motion), fix: { offer: !s.motion.fix && fixOffered(sceneOf(s.session), s.session.outcome, s.motion), step: s.motion.fix ? (() => { const f = s.motion.fix!.plan.fixes[s.motion.fix!.i]; return f ? { text: f.text, n: s.motion.fix!.i + 1, of: s.motion.fix!.plan.fixes.length, how: f.how } : null; })() : null } } : null,
    previewBar: s.preview ? { at: s.preview.at, label: `${Math.round(s.preview.at * 100)}%${s.preview.toolpath.seconds ? ` of ~${s.preview.toolpath.seconds < 90 ? Math.round(s.preview.toolpath.seconds) + " s" : Math.round(s.preview.toolpath.seconds / 6) / 10 + " min"}` : ""}` } : null,
    keys: s.keys,
    resetView: !s.anim && !s.tool && nothingInView(s, size.w, size.h, projector(s.cam, size.w, size.h).project as (p: Vec3) => [number, number]),
    modeSwitch: gizmo ? (s.repeat ? repeatSwitchOf(s.repeat, gizmo.centre, gizmo.handles.flatMap((h) => h.points)) : modeSwitchOf(s.op ?? activeOp(s), s.moverSphere, gizmo.centre, gizmo.handles.flatMap((h) => h.points))) : null,
    options: optionsOf(s),
    sweepKinds: s.op?.kind === "sweep" ? sweepChips(s.op) : null,
    loftKinds: s.op?.kind === "loft" ? loftChips(sceneOf(s.session), s.op) : null,
    sizeKinds: sizeKinds(s),
    cursor: s.tool || s.box ? "crosshair" : s.gizmoHover ? "grab" : isSectionPlane(sc, s.session.hover) ? "pointer" : "", // (the edge of a cross section plane is clickable: the hand, `in_2368`)
    // (held for a drag select: the cursor changes, `in_235`)
    message: (s.op?.kind === "revolve" ? turnRefused(sceneOf(s.op.made ? undone(s.session) : s.session), s.op) : null) ?? s.session.message ?? (s.tookBack ? `That was not made: ${s.tookBack.why}` : null) ?? hardWhy?.why ?? hardOverlapMessage(sc) ?? (s.op && previewProblem ? `that size cannot be made: ${previewProblem}${madeByWords(sc, s.op)}` : null) ?? (s.op && previewNote ? previewNote : null) ?? firstBroken(s, outcome.errors) ?? (s.op ? stepNote(saidOf(outcome)) : undefined) ?? (touch && s.tool?.held && s.tool.cursor ? "Drag the icon to move the point, or tap to set it where the icon is" : undefined) ?? (settings.display.detailed || foreignSelection(s) ? undefined /* (it stands beside the sketch's name on the bar all the time, `sketchState`: not said twice) */ : sketchStateWords(s, sc, outcome)) ?? "",
  };
}

/** What a repeat that is open would make (the lines, circles and corners of the copies): in the picture of the result, not yet in the drawing. */
function temporaryParts(now: Scene, shown: Scene): Ref[] {
  return Object.values(shown.parts).filter((p) => p.origin === "drawn" && !now.parts[p.ref] && !(p.kind === "corner" && p.derived) && !(p.kind === "line" && p.derived) && (p.kind === "line" || p.kind === "circle" || p.kind === "corner")).map((p) => p.ref);
}
const OPEN_LABELS: Record<string, string> = { linear: "Linear repeat", circular: "Circular repeat", copy: "Copy", move: "Move", rotate: "Rotate", scale: "Scale", pushpull: "Push / pull", extrude: "Extrude", loft: "Loft", mirror: "Mirror copy", edge: "Fillet / chamfer", offset: "Offset", offsetplane: "Offset plane", sweep: "Sweep", revolve: "Revolve", hollow: "Hollow", split: "Split body" }; // (the last four read as the raw kind, "offsetplane: Enter or a right click applies", `in_2689`, `precise-raw-names-and-solver-noise`)
/** The constraints on the screen: those of what is selected, those of the bodies whose icon is on, or every one of the world (`in_1157`); each shown once. */
function shownConstraints(s: AppState, sc: Scene, sel: readonly Ref[]): Annotation[] {
  // a drawn part that is dragged shows its own constraints as it goes, selected or not (`in_1889`)
  const dragged = s.drag && "corner" in s.drag ? s.drag.corner : s.drag && "line" in s.drag ? s.drag.line : s.drag && "rim" in s.drag ? s.drag.rim : null;
  const own = annotationsFor(sc, dragged && !sel.includes(dragged) ? [dragged] : sel, s.focus, s.showAllConstraints || !!s.showSketch);
  const bodies = bodiesOfSelection(sc, sel), held = s.bodyConstraints.filter((r) => bodies.has(r) || sel.includes(r)); // (the constraints of a body or a face that is no longer selected are off, `in_1177`)
  // the detailed display (`dec_detailed_display`, `in_2692`, `in_2694`): every locked dimension and constraint mark of the sketch that is open, with nothing selected too; only what is drawn changes (off, the default: as it was, `in_2691` question 3 b)
  const openId = settings.display.detailed && s.sketchOn ? s.sketchOn.edit?.id ?? s.session.sketchNow?.id ?? null : null;
  const ofSketch = openId ? annotationsOfSketch(sc, openId, s.focus) : [];
  const more = [...ofSketch, ...(s.showAllConstraints ? annotationsOfBodies(sc, null, s.focus) : held.length ? annotationsOfBodies(sc, held, s.focus) : [])];
  if (!more.length) return own;
  const have = new Set(own.map((a) => a.id)), always = new Set(ofSketch.flatMap((a) => (a.always ? [a.id] : []))), shown = new Set(ofSketch.map((a) => a.id));
  return [...own.map((a) => (always.has(a.id) ? { ...a, always: true as const } : a)) /* (one of them that is also of the selection keeps its line) */, ...more.filter((a) => { if (have.has(a.id)) return false; have.add(a.id); return true; }).map((a) => (shown.has(a.id) ? { ...a, through: true as const } : a)) /* (there only because the switch is on: drawn, and a click goes through it to the sketch, as with the switch off; select its part and it is of the selection and takes clicks) */];
}
/** The facts the bar is made from (`bar.ts`). */
/** The ghosts of the cuts to draw: every one when Show cuts is on, else those whose figure is selected. */
function shownGhosts(s: AppState, sc: Scene, sel: readonly Ref[]): number[] | null {
  const all = cutGhosts(sc);
  const mine = s.showCuts ? all : all.filter((g) => g.parts.length > 0 && g.parts.every((p) => sel.includes(p)));
  if (!mine.length) return null;
  const key = mine.map((g) => g.step).join();
  if (ghostSoup && ghostSoup.sc === sc && ghostSoup.key === key) return ghostSoup.tris; // (the same array while nothing changed, so the view does not build it again)
  ghostSoup = { sc, key, tris: mine.flatMap((g) => g.tris) };
  return ghostSoup.tris;
}
let ghostSoup: { sc: Scene; key: string; tris: number[] } | null = null;
function barFacts(s: AppState, sc: Scene, sel: readonly Ref[], selBodies: ReadonlySet<Ref>, index: ReturnType<typeof partIndex>, gear: Frame["gearChip"]): BarFacts {
  const bodies = index.bodies.filter((p) => selBodies.has(p.ref) && p.bbox).map((p) => {
    // (the step that made it from a sketch: named in the body's own id when there are several, else the first there is)
    const birth = sc.steps.find((st) => usesFigures(st) && `x_${st.id}` === p.id) ?? (String(p.id ?? "").startsWith("x_") ? undefined : sc.steps.find(usesFigures));
    return { ref: p.ref, top: [(p.bbox!.min[0] + p.bbox!.max[0]) / 2, (p.bbox!.min[1] + p.bbox!.max[1]) / 2, p.bbox!.max[2]] as Vec3, ...(birth ? { sketch: { step: birth.id, on: s.showSketch === birth.id } } : {}) };
  });
  const drives = bodies.length === 1 ? animated(sc).get(bodies[0]!.ref) : undefined;
  const cutOf = cutGhosts(sc).find((g) => g.parts.length > 0 && g.parts.every((p) => sel.includes(p)));
  const cutAt = cutOf ? ((): Vec3 => { const t = cutOf.tris; let [x, y, z, hi] = [0, 0, 0, -Infinity]; for (let i = 0; i + 2 < t.length; i += 3) { x += t[i]!; y += t[i + 1]!; z += t[i + 2]!; hi = Math.max(hi, t[i + 2]!); } const n = t.length / 3; return [x / n, y / n, hi]; })() : null;
  const cons = constructionOf(sc, sel);
  const textRec = textOfSelection(sc, sel), textAt = textRec ? textAnchor(sc, textRec) : null; // (a text is selected: its pencil is in the row, `dec_feature_text`)
  return { cut: cutOf && cutAt ? { step: cutOf.step, both: cutOf.both, at: cutAt, ...(cutOf.through ? { through: cutOf.through } : {}) } : null, construction: cons ? { on: cons.on, at: cons.at } : null, text: textAt ? { at: textAt } : null, bodies, play: drives ? { body: bodies[0]!.ref, playing: !!s.motion && s.motion.body === drives && s.motion.playing } : null, consFor: s.consFor, consOn: s.bodyConstraints, face: sel.length === 1 && sc.parts[sel[0]!]?.kind === "plane" && sc.parts[sel[0]!]?.origin === "body" ? sel[0]! : null, gear: gear ? { part: gear.part, at: gear.at, items: gear.items } : null };
}
/** The buttons beside the constraint that flashes (no words: it is red, `in_1199`). A clashing dimension also offers to be added as read-only (`in_3488` question 19); one that is only implied offers that alone. */
function refusalOf(f: NonNullable<AppState["flash"]>): Frame["refusal"] {
  const n = f.victims.length + (f.soften?.length ?? 0);
  const beside = f.victims[0] ?? f.soften?.[0] ?? "";
  if (f.readOnly && !f.retry) return { text: "", beside, button: "Add as read-only", readOnly: "button" };
  if (!n || f.implied) return null;
  return { text: "", beside, button: n === 1 ? (f.retry ? "Delete constraint to proceed" : "Delete constraint") : f.retry ? "Delete constraints to proceed" : "Delete constraints", ...(f.readOnly ? { second: "Add as read-only", readOnly: "second" as const } : f.together ? { second: "Move the mated bodies with it" } : {}) };
}
/** The relations of a sketch that cannot all hold, as the solver says (`in_3488` question 19: they are red). */
const clashingIds = (o: CompileOutcome): string[] => o.solve.planes.flatMap((p) => (p.status === "conflict" ? p.conflicts : []));
/** Marks the bubbles of what clashes; with a sketch open they are shown with nothing selected too. */
function withClash(list: Annotation[], sc: Scene, o: CompileOutcome, open: boolean): Annotation[] {
  const ids = new Set(clashingIds(o));
  if (!ids.size) return list;
  const have = new Set(list.map((a) => a.id));
  return [...list, ...(open ? annotationsOf(sc, [...ids]).filter((a) => !have.has(a.id)) : [])].map((a) => (a.relationId && ids.has(a.relationId) ? { ...a, clash: true as const } : a));
}
const withFlashed = (list: Annotation[], sc: Scene, flash: FlashFrame | null): Annotation[] => {
  if (!flash) return list;
  const have = new Set(list.map((a) => a.id));
  return [...list, ...annotationsOf(sc, [...new Set([...flash.victims, ...flash.culprits, ...(flash.green ?? [])])]).filter((a) => !have.has(a.id)), ...(flash.ghosts ?? []).filter((a) => !have.has(a.id))]; // (a bubble that pops is of a constraint that is gone: shown as it was)
};
/** The small plane drawn for the mirror's chosen arrow (`in_437`): a square across that axis where the plane stands, a little bigger than what is mirrored. */
/** The Part cutter's seam once a line is drawn: see-through sheets run out into free space. */
const cutWhole = (s: AppState): boolean => { const p = planCut(s); return typeof p !== "string"; };
function seamSheets(s: AppState): Frame["sectionPlanes"] {
  if (!s.partCut || s.partCut.preview) return cutPlaneSheets(s);
  // the lines over a surface, drawn where they go (their own straight line runs inside the part), with the one the pen is about to make
  const sc = sceneOf(s.session), lines = s.partCut.lines.flatMap((r) => { const p = sc.parts[r]; const run1 = p?.kind === "line" ? surfaceRun(sc, p) : null; return run1 ? [run1.pts] : []; });
  const dot = s.partCut.way?.at(-1) ?? s.partCut.surf?.at, cross1 = dot ? [0, 1, 2].map((a): Vec3[] => [dot.map((x, i) => x - (i === a ? 0.6 : 0)) as unknown as Vec3, dot.map((x, i) => x + (i === a ? 0.6 : 0)) as unknown as Vec3]) : [];
  const paths = [...lines, ...(s.partCut.way ? [s.partCut.way] : []), ...cross1].map((pts, k) => ({ ref: `way:${k}` as Ref, guide: true as const, path: true as const, selected: true, cutting: false, corners: pts }));
  return [...cutPlaneSheets(s), ...paths];
}
function cutPlaneSheets(s: AppState): Frame["sectionPlanes"] {
  return cutPlanes(s).flatMap((seam) => seam.sheets.map((corners, k) => ({ ref: `seam:${seam.key}:${k}` as Ref, guide: true as const, selected: !seam.off, picked: s.partCut!.picked === seam.key, off: seam.off, hover: s.partCut!.over === seam.key, cutting: false, corners })));
}
function mirrorGuide(s: AppState): Frame["sectionPlanes"] {
  const op = s.op;
  const pl = op && op.kind === "mirror" ? mirrorPlane(op) : null;
  if (!op || !pl || !op.mirrorBox) return [];
  const ext = Math.max(...[0, 1, 2].map((i) => op.mirrorBox!.hi[i]! - op.mirrorBox!.lo[i]!), 1) * 1.3;
  return [{ ref: "mirror" as Ref, guide: true, selected: true, cutting: false, corners: sectionQuad(pl.p, pl.n, ext) }];
}
/** What the orient mode's bubbles show (`in_439`): all three positions and turns while the whole orb is moved and a moment after (fading), else only the value of the arrow or ring that was clicked. */
function orbShow(s: AppState, now: number | undefined): { all: false; handle: string | null } | { all: true; opacity: number } {
  if (s.drag && "handle" in s.drag) { if (s.drag.handle.id === "pivot") return { all: true, opacity: 1 }; return { all: false, handle: s.drag.handle.id }; }
  const t = s.orbMovedAt !== null && now !== undefined ? (now - s.orbMovedAt) / 1800 : 2;
  if (t >= 0 && t < 1) return { all: true, opacity: t < 0.4 ? 1 : 1 - (t - 0.4) / 0.6 };
  return { all: false, handle: s.handleSel };
}
/** What flashes red with a constraint's bubble when it is violated (`in_436`): the parts it ties; for a mate the two faces it is between (not the two whole bodies, which would turn every surface red). */
/** Which hard bodies this one is bumping now (when it is being dragged: the ones it is against; when it is the one being bumped: the ones dragged at it), and where its mark goes (`in_489`). */
function bumpNote(sc: Scene, b: { movers: Ref[]; hit: Ref[]; shift: Vec3 } | undefined, ref: Ref): { names: string; shift?: Vec3 } | null {
  if (!b) return null;
  if (b.movers.includes(ref)) return { names: hardNames(sc, b.hit), shift: b.shift };
  if (b.hit.includes(ref)) return { names: hardNames(sc, b.movers) };
  return null;
}
/** Which hard bodies a hard body is in, for its mark (`in_478`). */
function overlapNote(sc: Scene, ref: Ref): { overlaps?: string } {
  const mine = hardOverlaps(sc).filter((o) => o.a === ref || o.b === ref).map((o) => (o.a === ref ? o.b : o.a));
  return mine.length ? { overlaps: hardNames(sc, mine) } : {};
}
/** What is said while hard bodies overlap in the model as the history makes it (`in_478`); nothing when they do not. */
function hardOverlapMessage(sc: Scene): string | undefined {
  const o = hardOverlaps(sc);
  return o.length ? `hard bodies overlap: ${o.map((q) => hardNames(sc, [q.a, q.b])).join("; ")} (the History list marks the step; moves that take them apart are allowed)` : undefined;
}
function flashParts(sc: Scene, victims: readonly string[]): Ref[] {
  const mates = victims.some((id) => sc.relations.find((r) => r.id === id)?.kind === "mate") ? mateStatus(sc) : [];
  return sc.relations.filter((r) => victims.includes(r.id)).flatMap((r) => {
    if (r.kind !== "mate") return r.parts;
    const m = mates.find((x) => x.id === r.id);
    const faces = [m?.mover?.ref, m?.other?.ref].filter((q): q is Ref => !!q);
    return faces.length ? faces : r.parts;
  });
}
function flashOf(s: AppState, sc: Scene, now: number): FlashFrame | null {
  if (!s.flash) return null;
  const t = (now - s.flash.at) / settings.flash.ms;
  if (t < 0 || t >= 1) return null;
  const parts = [...flashParts(sc, s.flash.victims), ...((s.flash.parts ?? []) as Ref[])];
  return { t, victims: s.flash.victims, culprits: s.flash.culprits, parts, ...(s.flash.green?.length ? { green: s.flash.green, greenParts: flashParts(sc, s.flash.green) } : {}), ...(s.flash.popped?.length ? { popped: s.flash.popped, ghosts: s.flash.ghosts ?? [] } : {}) };
}

/** Where the value bubble sits: at the tip of the arrow for a push / pull or an extrude and at the edge for a fillet or chamfer (so it is by what it sets), else at the middle of the handles, or by the figure being drawn. */
/** The degrees bubble stays up beside the bubble of an arrow of a revolve that is taken (`in_2137`): on its own beside the spiral's, with both numbers beside the orb's. */
function withAngle(list: Entry[], chosen: string | null, angle: Entry | null): Entry[] {
  if (!list.length || !angle) return list;
  return [...list, chosen?.startsWith("rev:adv:") ? { ...angle, fields: angle.fields.filter((f) => f.index === 0) } : angle];
}
function entryWhere(e: Entry | null, s: AppState, g: Gizmo | null, op: Op | null): Entry | null {
  if (!e) return null;
  let at: Vec3 | null = null;
  let from: Vec3 | null = null;
  if (op && g) {
    const k = op.kind;
    const arrow = k === "extrude" || k === "pushpull" || k === "edge" ? g.handles[0] : undefined;
    at = arrow ? arrow.points.at(-1) ?? g.centre : g.centre;
    from = arrow ? arrow.points[0] ?? null : null;
  } else if (op && (op.kind === "linear" || op.kind === "circular")) at = patternCentre(s.session.history.scene, op);
  else if (s.tool) at = s.tool.cursor ?? s.tool.points.at(-1) ?? null;
  return { ...e, at, from };
}

/** The axis most facing the camera: strength is 0 at the diagonal (all three equally near, about 55 degrees) and grows to 1 as the view comes along the axis. */
export function facingOf(cam: Camera): Frame["facing"] {
  const o = offsetOf(cam);
  const k = ([0, 1, 2] as const).reduce((b, i) => (Math.abs(o[i]) > Math.abs(o[b]) ? i : b), 0 as 0 | 1 | 2);
  const strength = Math.max(0, Math.min(1, (Math.abs(o[k]) - 0.6) / 0.4));
  return { axis: (["X", "Y", "Z"] as const)[k], sign: o[k] >= 0 ? 1 : -1, strength };
}

/** A single selected plane or face: if it lies across a world axis, that axis's button is lit, + or − by the end the camera is at (the side that shows the face). */
function lookOf(sc: Scene, sel: readonly Ref[], cam: Camera, world: AppState["world"]): { lookHint: Frame["lookHint"] } {
  const get = lookup(sc);
  const pl = (sel.length === 1 ? planeOf(get, sel[0]!) : null) ?? (sel.length === 0 ? (get(worldRef(world)) as Plane | undefined) ?? null : null); // (nothing selected: the world plane that is on is the one worked on, `in_301`)
  if (!pl) return { lookHint: null };
  const n = normalOfPlane(pl);
  const k = ([0, 1, 2] as const).find((i) => Math.abs(Math.abs(n[i]) - 1) < 1e-6);
  const sign = dot(offsetOf(cam), n) >= 0 ? 1 : -1;
  return { lookHint: k === undefined ? null : { axis: (["X", "Y", "Z"] as const)[k], sign: n[k]! * sign > 0 ? 1 : -1 } };
}

/** The drawn lines, arcs and circles as short straight pieces, and the drawn corners: the places a bubble should not sit on. */
const avoided = new WeakMap<Scene, Frame["avoid"]>();
function avoidOf(sc: Scene): Frame["avoid"] {
  // the same scene gives the same places, and a picture is made of it many times (every move of the pointer): worked out once for a scene (a gear's outline is 400 arcs, 64 points each)
  const kept = avoided.get(sc);
  if (kept) return kept;
  const out = avoidFor(sc);
  avoided.set(sc, out);
  return out;
}
function avoidFor(sc: Scene): Frame["avoid"] {
  const get = lookup(sc);
  const segs: [Vec3, Vec3][] = [];
  const pts: Vec3[] = [];
  for (const p of Object.values(sc.parts)) {
    if (p.origin !== "drawn") continue;
    if (p.kind === "corner") { pts.push(p.at); continue; }
    if (p.kind !== "line" && p.kind !== "circle") continue;
    const o = outlineOf(get, p);
    if (o.shape === "segment") segs.push([o.a, o.b]);
    else if (o.shape === "polyline") for (let i = 0; i + 1 < o.pts.length; i++) segs.push([o.pts[i]!, o.pts[i + 1]!]);
    else if (o.shape === "circle") {
      const n = o.normal;
      const u = normalize(cross(n, Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
      const v = cross(n, u);
      const ring = Array.from({ length: 25 }, (_, k): Vec3 => { const t = (k / 24) * Math.PI * 2; return [0, 1, 2].map((i) => o.center[i]! + (u[i]! * Math.cos(t) + v[i]! * Math.sin(t)) * o.radius) as unknown as Vec3; });
      for (let i = 0; i < 24; i++) segs.push([ring[i]!, ring[i + 1]!]);
    }
  }
  return { segs, pts };
}

/**
 * While the arrow of a round face (a post or a hole) is being dragged the kernel takes a moment to build each size, so the picture of the body lags the pointer in jumps. This shows the size
 * the pointer is at right now, at once, as thin rings at the two ends of the round face and a few lines between them; the body catches up (`in_165`).
 */
/**
 * The triangles of the face being pulled, pushed or extruded, from the scene as it was before the operation's step (the body's picture has no faces), found once for a scene and an operation's parts (`toolOf` builds the tool from them).
 */
const GHOST_RIM_MAX = 600; // (each line of the outline is a thing of its own, made every frame: an outline of very many sides, a gear's, is the tinted face alone)
/**
 * To try (`in_2543`, `in_2544`; only with `settings.preview.kernelOnly` and `carry`): the kernel's last answer with the face that is being pulled carried along the pull to where the arrow is now. The kernel answers some way behind the
 * arrow; between answers the picture would stand still and then jump. The moved face is found in the answer (the flat patch facing along the pull, over the face's own place, nearest to where the arrow is), and its points, with the
 * points of the walls that end on it, are moved by what is missing. Nothing else is moved: a round beside the face waits for the next answer. Exact again at every answer.
 */
type DrawnBody = NonNullable<KernelResult["mesh"]>;
const carryFound = new WeakMap<object, { key: string; d: number | null; points: number[]; sharp: number[]; tris: number[] }>();
let carryLast: { of: object; key: string; delta: number; out: DrawnBody } | null = null;
/** The arrow of the operation is being dragged, or was and stands there still with its step made (`in_2557`: the lit face stays for as long as the arrow can be taken again). */
const pulling = (s: AppState): boolean => !!s.op && ((!!s.drag && "handle" in s.drag) || !!s.op.made);
let faceKept: { key: string; fm: readonly number[] } | null = null;
/** The face a pull, push or extrude moves, as the scene has it before the arrow moved it: its triangles (flat xyz), the pull's direction, the face's height along it, how far the arrow has taken it, and a name for it. */
function pullFace(s: AppState): { n: Vec3; fm: readonly number[]; d0: number; value: number; key: string; edit: boolean } | null {
  const op = s.op;
  if (!op || refusedSize(s, op) || (op.kind !== "pushpull" && op.kind !== "extrude") || op.curved || op.face?.kind === "wall" || !op.normal || !pulling(s) || (op.faces && op.faces.length > 1)) return null;
  const value = valueOf(op) ?? op.value;
  if (value === null || value === undefined) return null;
  const n = op.normal;
  // (a pull that changes a step already made, `op.edit`: the face is the scene's own now, and its value runs from there until the pull is made)
  const before = sceneOf(op.made && !op.edit ? undone(s.session) : s.session);
  const part = before.parts[op.parts[0]!];
  // a pull that is made and dragged again: the model one step back is asked of the kernel like any other, and until that answer is here its scene is made from the kernel's last answer (a preview of this very drag), which names its faces by
  // where they are, so the face is not found in it and no lit face was made on a second drag (`in_2562`, `in_2564`). The face as it was found before the step was made is kept and used then.
  const fkey = `${op.kind}|${op.parts.join(",")}|${n.join(",")}`;
  const kept = op.made && !op.edit && faceKept && faceKept.key === fkey ? faceKept.fm : null;
  const fm = kept ?? (op.kind === "extrude" ? extrudeCap(before, op)?.tris : part && (part.kind === "plane" || part.kind === "face") ? (part as { mesh?: number[] }).mesh : undefined);
  if (!fm || fm.length < 9) return null;
  if (!op.made && !op.edit && (!faceKept || faceKept.key !== fkey || faceKept.fm !== fm)) faceKept = { key: fkey, fm };
  const d0 = n[0] * fm[0]! + n[1] * fm[1]! + n[2] * fm[2]!; // (the face's plane as the scene before the step has it)
  return { n, fm, d0, value, key: `${op.kind}|${op.parts.join(",")}|${n.join(",")}|${d0}`, edit: !!(op.made && op.edit) };
}
/** The number bubble with a face's clearance on it: in the tool "Original, the clearance being typed, Total"; else "the face's number, Clearance, Total". A face with no number of its own says them alone. */
function withSizes(e: Entry | null, m: FaceSizes | null, tool: boolean): Entry | null {
  if (!m) return e;
  const said = (v: number): string => inUnits({ fields: [{ label: "Clearance", value: liveLength(v), active: false, typed: false }], unit: "mm" })!.fields[0]!.value;
  const total = m.total === undefined ? [] : [{ name: "Total", value: said(m.total) }];
  if (tool) {
    if (!e) return null;
    const before = m.original === undefined ? [] : [{ name: "Original", value: said(m.original) }];
    return { ...e, fields: e.fields.map((f, i) => (i ? f : { ...f, tag: "Clearance", before, more: total })) };
  }
  const more = [{ name: "Clearance", value: said(m.clearance) }, ...total];
  if (!e) return { fields: [{ label: "Clearance", value: "", active: false, typed: false, plain: true, more }], unit: "mm", at: m.at, from: null };
  return { ...e, fields: e.fields.map((f, i) => (i ? f : { ...f, more })) };
}

/** The number bubble of the clearance arrow: by its tip, taking a typed clearance. */
function clearanceEntry(s: AppState, gizmo: Gizmo | null): Entry | null {
  const n = s.fitting ? fitNumber(sceneOf(s.session), s.fitting) : null;
  const [from, tip] = gizmo?.handles[0]?.points ?? [];
  if (!n || !from || !tip) return null;
  return inUnits({ fields: [{ label: "Clearance", value: n.typed ?? String(Math.round(n.value * 100) / 100), active: true, typed: n.typed !== undefined }], unit: "mm", at: tip, from });
}

/** The drawn mesh with the clearances in it. A mesh carried to the arrow (`carried`) is the last answer's with some corners slid, so the offsets are found on that answer and added to it. */
function clearedMesh<M extends { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array }>(scenes: readonly Scene[], mesh: M, answer: M | null): M {
  if (!answer || answer === mesh || answer.vertices.length !== mesh.vertices.length) return meshWithClearances(scenes, mesh);
  const moved = meshWithClearances(scenes, answer);
  if (moved === answer) return mesh;
  const kept = clearedCarried.get(mesh); // (the same object each frame, so the view does not build it again)
  if (kept && kept.from === moved) return kept.mesh as M;
  const out = { ...moved, vertices: mesh.vertices.map((x, i) => x + moved.vertices[i]! - answer.vertices[i]!) };
  clearedCarried.set(mesh, { from: moved, mesh: out });
  return out;
}
const clearedCarried = new WeakMap<object, { from: object; mesh: object }>();

function carried(s: AppState, mesh: KernelResult["mesh"]): KernelResult["mesh"] {
  const pf = mesh && settings.preview.kernelOnly ? pullFace(s) : null;
  if (!mesh || !pf || mesh.vertices.length > 600000) return mesh;
  const { n, fm, d0, value, key } = pf, v = mesh.vertices, t = mesh.triangles;
  let found = carryFound.get(mesh);
  if (!found || found.key !== key) {
    // the face's place across the pull: the box of its points with the part along the pull taken off
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 2 < fm.length; i += 3) { const h = n[0] * fm[i]! + n[1] * fm[i + 1]! + n[2] * fm[i + 2]!; for (let a = 0; a < 3; a++) { const x = fm[i + a]! - h * n[a]!; lo[a] = Math.min(lo[a]!, x); hi[a] = Math.max(hi[a]!, x); } }
    const m = 1e-3;
    const by = new Map<number, { area: number; tris: number[] }>();
    for (let k = 0; k + 2 < t.length; k += 3) {
      const [A, B, C] = [t[k]! * 3, t[k + 1]! * 3, t[k + 2]! * 3];
      const u = [v[B]! - v[A]!, v[B + 1]! - v[A + 1]!, v[B + 2]! - v[A + 2]!], w = [v[C]! - v[A]!, v[C + 1]! - v[A + 1]!, v[C + 2]! - v[A + 2]!];
      const c = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!], l = Math.hypot(c[0]!, c[1]!, c[2]!);
      if (l < 1e-12 || (c[0]! * n[0] + c[1]! * n[1] + c[2]! * n[2]) / l < 0.99999) continue;
      const g = [(v[A]! + v[B]! + v[C]!) / 3, (v[A + 1]! + v[B + 1]! + v[C + 1]!) / 3, (v[A + 2]! + v[B + 2]! + v[C + 2]!) / 3], h = n[0] * g[0]! + n[1] * g[1]! + n[2] * g[2]!;
      if ([0, 1, 2].some((a) => g[a]! - h * n[a]! < lo[a]! - m || g[a]! - h * n[a]! > hi[a]! + m)) continue;
      const q = Math.round(h * 1e4) / 1e4, e = by.get(q) ?? { area: 0, tris: [] };
      e.area += l / 2; e.tris.push(k); by.set(q, e);
    }
    let d: number | null = null;
    for (const q of by.keys()) if (d === null || Math.abs(q - (d0 + value)) < Math.abs(d - (d0 + value))) d = q;
    const points: number[] = [], sharp: number[] = [];
    if (d !== null) {
      const at = (i: number) => `${Math.round(v[i]! * 1e4)},${Math.round(v[i + 1]! * 1e4)},${Math.round(v[i + 2]! * 1e4)}`;
      const keys = new Set<string>();
      for (const k of by.get(d)!.tris) for (let j = 0; j < 3; j++) keys.add(at(t[k + j]! * 3));
      for (let i = 0; i + 2 < v.length; i += 3) if (keys.has(at(i))) points.push(i);
      const sh = mesh.sharp;
      if (sh) for (let i = 0; i + 2 < sh.length; i += 3) if (keys.has(`${Math.round(sh[i]! * 1e4)},${Math.round(sh[i + 1]! * 1e4)},${Math.round(sh[i + 2]! * 1e4)}`)) sharp.push(i);
    }
    found = { key, d, points, sharp, tris: d !== null ? by.get(d)!.tris : [] };
    carryFound.set(mesh, found);
    carriedOf.set(mesh, mesh);
  }
  if (found.d === null) return mesh;
  // how far the arrow is ahead of this answer along the pull (a pull that changes a made step is measured from the face as the session has it, which stays until the pull is made; once the session holds the change itself it is not known here)
  const delta = pf.edit ? 0 : d0 + value - found.d;
  aheadOf = { of: mesh, delta };
  if (!settings.preview.carry || Math.abs(delta) < 1e-6) return mesh;
  if (carryLast && carryLast.of === mesh && carryLast.key === key && carryLast.delta === delta) return carryLast.out;
  const vertices = new Float32Array(v);
  for (const i of found.points) { vertices[i] = v[i]! + n[0] * delta; vertices[i + 1] = v[i + 1]! + n[1] * delta; vertices[i + 2] = v[i + 2]! + n[2] * delta; }
  let sharp = mesh.sharp;
  if (sharp && found.sharp.length) { sharp = new Float32Array(sharp); for (const i of found.sharp) { sharp[i] = sharp[i]! + n[0] * delta; sharp[i + 1] = sharp[i + 1]! + n[1] * delta; sharp[i + 2] = sharp[i + 2]! + n[2] * delta; } }
  const out: DrawnBody = { ...mesh, vertices, ...(sharp ? { sharp } : {}) };
  carryLast = { of: mesh, key, delta, out };
  carriedOf.set(out, mesh);
  return out;
}
/** how far the arrow is ahead of the answer that is drawn, along the pull (`carried` works it out each frame) */
let aheadOf: { of: object; delta: number } | null = null;
/** the kernel's answer a drawn body was carried from (itself when nothing was moved) */
const carriedOf = new WeakMap<object, object>();
let litMemo: { of: object; n: string; tool: ToolFrame } | null = null;
/**
 * What is lit while a face is pulled with the kernel's answers alone (`in_2550`): the face where it is drawn, with the round or chamfer it carries, in the look of a selected surface, as the tool of the other way lit them. A tool
 * with no volume: only its moving surface and that surface's outline. Found in the drawn body itself (`sweepOf`: the flat patch and every slope that touches it), so it is what the kernel made.
 */
function litFace(s: AppState, drawn: KernelResult["mesh"]): ToolFrame | null {
  if (settings.preview.kernelOnly && s.op?.kind === "pushpull" && s.op.face?.kind === "wall" && s.op.curved && pulling(s)) return wallSheet(s, s.op, s.op.curved);
  const pf = settings.preview.kernelOnly ? pullFace(s) : null;
  if (!pf) return null;
  const from = drawn ? carriedOf.get(drawn) : undefined, found = from ? carryFound.get(from) : undefined;
  // the answer that is drawn was looked through and has no such face (`in_2569`: a wall pulled until the pocket it bounds is gone, the kernel has cut the face off entirely): nothing is lit, the arrow stays and brings it back
  if (drawn && found && found.key === pf.key && !found.tris.length) return null;
  if (!drawn || !found || found.key !== pf.key) {
    // no answer to look in at this moment: the sheet stays as it was last found in this pull, at the arrow; with none found yet and no body at all (a first extrusion), the face as the scene has it (`in_2556`)
    const last = lastLit && lastLit.key === pf.key ? lastLit : null;
    if (!last && drawn) return null;
    const shape = last ? last.shape : sceneSheet(pf), by = last ? (pf.edit ? 0 : pf.d0 + pf.value - last.d) : pf.value;
    const nk = `${pf.key}|k|${by}`;
    if (litMemo && litMemo.of === shape && litMemo.n === nk) return litMemo.tool;
    const tool = movedSheet(shape, pf.n, by);
    litMemo = { of: shape, n: nk, tool };
    return tool;
  }
  // (`in_2553`: the body is the kernel's answer as it is, and the lit face is a sheet of its own that goes with the arrow: the face and its round as the last answer has them, moved whole along the pull by what the arrow is ahead; its shape is renewed at each answer)
  const ahead = !settings.preview.carry && aheadOf && aheadOf.of === from ? aheadOf.delta : 0;
  const original = settings.preview.sheet === "original" && !pf.edit; // (a made change of an older step: the scene's face has the change already, the answer's is used)
  const nk = original ? `${pf.key}|o|${pf.value}` : `${pf.key}|${ahead}`;
  if (litMemo && litMemo.of === drawn && litMemo.n === nk) return litMemo.tool;
  let shape = litShape.get(drawn);
  if (!shape || shape.n !== pf.key) {
    const v = drawn.vertices, t = drawn.triangles;
    const face: number[] = [];
    for (const k of found.tris) for (let j = 0; j < 3; j++) { const i = t[k + j]! * 3; face.push(v[i]!, v[i + 1]!, v[i + 2]!); }
    const sw = t.length <= 600000 ? sweepOf(drawn, face, pf.n, true) : null;
    const tris = sw ? sw.tris : face;
    // the body's own lines on the face and its round are left out while it is pulled (`in_2556`): the lit sheet has its outline, and the body's stood behind the arrow
    const pb = sw ? null : prismBase(face, pf.n);
    shape = { n: pf.key, tris, lines: patchOutline(tris), drop: sw ? keysDrop(sw.keys) : pb ? prismDrop(pb) : null, dropKey: `lit|${++litCount}` };
    litShape.set(drawn, shape);
  }
  if (found.d !== null) lastLit = { key: pf.key, shape, d: found.d };
  // (`in_2558`: the sheet is the face as it was before the pull, moved by the arrow's value: its shape does not change with the answers, and the body comes to it at once; the answer's own face and round only say which of the body's lines are left out)
  const tool = original ? movedSheet({ ...sceneSheet(pf), drop: shape.drop, dropKey: shape.dropKey }, pf.n, pf.value) : movedSheet(shape, pf.n, ahead);
  litMemo = { of: drawn, n: nk, tool };
  return tool;
}
/** the face as the scene has it, turned to face along the pull (only the side toward the eye is drawn), with its outline */
function sceneSheet(pf: NonNullable<ReturnType<typeof pullFace>>): LitShape {
  let shape = litShape.get(pf.fm);
  if (shape && shape.n === pf.key) return shape;
  const tris: number[] = [];
  for (let i = 0; i + 8 < pf.fm.length; i += 9) {
    const a = [pf.fm[i]!, pf.fm[i + 1]!, pf.fm[i + 2]!], b = [pf.fm[i + 3]!, pf.fm[i + 4]!, pf.fm[i + 5]!], c = [pf.fm[i + 6]!, pf.fm[i + 7]!, pf.fm[i + 8]!];
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], w = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
    const up = (u[1]! * w[2]! - u[2]! * w[1]!) * pf.n[0] + (u[2]! * w[0]! - u[0]! * w[2]!) * pf.n[1] + (u[0]! * w[1]! - u[1]! * w[0]!) * pf.n[2] >= 0;
    tris.push(...a, ...(up ? b : c), ...(up ? c : b));
  }
  shape = { n: pf.key, tris, lines: patchOutline(tris), drop: null, dropKey: "" };
  litShape.set(pf.fm, shape);
  return shape;
}
let litCount = 0;
/** the lit face as it was last found in an answer of this pull, and the height along the pull it was found at */
let lastLit: { key: string; shape: LitShape; d: number } | null = null;
/** a sheet with nothing in it, for a pull whose face is not lit at this moment (the kernel's answer has cut it off): the picture goes on as it does with a sheet, the fade between answers and the body's lines faded out while the arrow is dragged (`in_2570`) */
const EMPTY_SHEET: ToolFrame = { kind: "add", positions: new Float32Array(0), lines: new Float32Array(0), moving: new Float32Array(0), movingLines: new Float32Array(0), mode: "boolean", base: null, drop: null, dropKey: "", through: true };
const noSheet = (s: AppState): ToolFrame | null => (settings.preview.kernelOnly && !!s.drag && "handle" in s.drag && pullFace(s) ? EMPTY_SHEET : null);
const unlinedOf = new WeakMap<ToolFrame, ToolFrame>();
/** the lit sheet while the arrow is dragged: the same, saying that the body's dark lines are to fade out (`in_2559`) */
function unlined(t: ToolFrame | null, dragging: boolean): ToolFrame | null {
  if (!t || !dragging) return t;
  let u = unlinedOf.get(t);
  if (!u) { u = { ...t, noLines: true }; unlinedOf.set(t, u); }
  return u;
}
let wallSheetMemo: { key: string; tool: ToolFrame } | null = null;
/** The lit sheet of a round wall that is pulled (a post or a hole, `in_2557`): the wall at the radius the arrow says, turned to face the way the wall does (out from a post, in toward the axis of a hole), with its two rims as its outline. */
function wallSheet(s: AppState, op: Op, c: NonNullable<Op["curved"]>): ToolFrame | null {
  const value = valueOf(op) ?? op.value;
  if (value === null || value === undefined) return null;
  const centre = wallCentre(s, op, c), r = Math.max(0.01, c.radius + (c.convex ? value : -value));
  const key = `${c.axis}|${c.dir?.join(",") ?? ""}|${centre.join(",")}|${c.lo}|${c.hi}|${c.convex}|${c.radius}|${r}`;
  if (wallSheetMemo && wallSheetMemo.key === key) return wallSheetMemo.tool;
  const d: Vec3 = c.dir ? normalize(c.dir) : [c.axis === 0 ? 1 : 0, c.axis === 1 ? 1 : 0, c.axis === 2 ? 1 : 0];
  const u = normalize(cross(Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], d)), v = cross(d, u); // (u, v, d: a right-handed set)
  const h0 = dot(centre, d), base: Vec3 = [centre[0] - d[0] * h0, centre[1] - d[1] * h0, centre[2] - d[2] * h0];
  const pt = (t: number, h: number): Vec3 => [0, 1, 2].map((i) => base[i]! + d[i]! * h + r * (Math.cos(t) * u[i]! + Math.sin(t) * v[i]!)) as unknown as Vec3;
  const SEG = 96, tris: number[] = [], lines: number[] = [];
  for (let k = 0; k < SEG; k++) {
    const [t0, t1] = [(k / SEG) * Math.PI * 2, ((k + 1) / SEG) * Math.PI * 2];
    const [a, b, e, f] = [pt(t0, c.lo), pt(t1, c.lo), pt(t1, c.hi), pt(t0, c.hi)];
    if (c.convex) tris.push(...a, ...b, ...e, ...a, ...e, ...f); else tris.push(...a, ...e, ...b, ...a, ...f, ...e);
    lines.push(...a, ...b, ...f, ...e);
  }
  // the body's own rim lines of the wall are left out while it is pulled (`in_2556`): any line at a rim's height between the wall as it was and where the arrow has it
  const [rlo, rhi] = [Math.min(c.radius, r), Math.max(c.radius, r)], t = 2e-3 + rhi * 1e-4;
  const drop = (x: number, y: number, z: number): boolean => {
    const q: Vec3 = [x - base[0], y - base[1], z - base[2]], h = dot(q, d);
    if (Math.abs(h - c.lo) > t && Math.abs(h - c.hi) > t) return false;
    const rr = Math.hypot(q[0] - d[0] * h, q[1] - d[1] * h, q[2] - d[2] * h);
    return rr > rlo - t && rr < rhi + t;
  };
  const tool: ToolFrame = { kind: "add", positions: new Float32Array(0), lines: new Float32Array(0), moving: Float32Array.from(tris), movingLines: Float32Array.from(lines), mode: "boolean", base: null, drop, dropKey: `wall|${key}`, through: true };
  wallSheetMemo = { key, tool };
  return tool;
}
/** the outline of a patch of triangles (flat xyz): the sides that only one of them has */
function patchOutline(tris: readonly number[]): number[] {
  const at = (i: number) => `${Math.round(tris[i]! * 1e4)},${Math.round(tris[i + 1]! * 1e4)},${Math.round(tris[i + 2]! * 1e4)}`;
  const sides = new Map<string, number[] | null>();
  for (let i = 0; i + 8 < tris.length; i += 9) for (const [a, b] of [[0, 3], [3, 6], [6, 0]] as const) {
    const [ka, kb] = [at(i + a), at(i + b)];
    if (ka === kb) continue;
    const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    sides.set(key, sides.has(key) ? null : [tris[i + a]!, tris[i + a + 1]!, tris[i + a + 2]!, tris[i + b]!, tris[i + b + 1]!, tris[i + b + 2]!]);
  }
  const lines: number[] = [];
  for (const e of sides.values()) if (e) lines.push(...e);
  return lines;
}
type LitShape = { n: string; tris: number[]; lines: number[]; drop: ToolFrame["drop"]; dropKey: string };
/** the lit face as it was found (in a drawn body: the sweep is done once for an answer; or the scene's own face): the sheet is moved from it each frame */
const litShape = new WeakMap<object, LitShape>();
function movedSheet(shape: LitShape, n: Vec3, by: number): ToolFrame {
  const moved = (l: readonly number[]) => (by === 0 ? Float32Array.from(l) : Float32Array.from(l, (x, i) => x + n[i % 3]! * by));
  return { kind: "add", positions: new Float32Array(0), lines: new Float32Array(0), moving: moved(shape.tris), movingLines: moved(shape.lines), mode: "boolean", base: null, drop: shape.drop, dropKey: shape.dropKey, through: true };
}

let flatFaceMemo: { scene: Scene; key: string; tris: number[]; rim: [Vec3, Vec3][] } | null = null;
function flatFace(s: AppState): { tris: number[]; rim: [Vec3, Vec3][] } | null {
  const op = s.op;
  if (!op || (op.kind !== "pushpull" && op.kind !== "extrude") || op.face?.kind === "wall" || op.twoWay /* (the tool is drawn one way: the kernel's answers show both) */ || !op.normal || !s.drag || !("handle" in s.drag) || !op.value) return null;
  const before = sceneOf(op.made ? undone(s.session) : s.session);
  const key = `${op.kind}|${op.parts.join(",")}`;
  if (!flatFaceMemo || flatFaceMemo.scene !== before || flatFaceMemo.key !== key) {
    const get = lookup(before);
    const m = op.kind === "extrude" ? extrudeCap(before, op)?.tris ?? [] : op.parts.flatMap((ref) => { const part = before.parts[ref]; return part && (part.kind === "face" || (part.kind === "plane" && !part.curved && !part.rounded)) ? surfaceTriangles(get, part) ?? [] : []; });
    const at = (i: number) => `${Math.round(m[i]! * 1e3)},${Math.round(m[i + 1]! * 1e3)},${Math.round(m[i + 2]! * 1e3)}`;
    const sides = new Map<string, { a: Vec3; b: Vec3; n: number }>();
    for (let i = 0; i + 8 < m.length; i += 9) for (const [x, y] of [[0, 3], [3, 6], [6, 0]] as const) {
      const [ka, kb] = [at(i + x), at(i + y)];
      if (ka === kb) continue;
      const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const e = sides.get(k) ?? { a: [m[i + x]!, m[i + x + 1]!, m[i + x + 2]!] as Vec3, b: [m[i + y]!, m[i + y + 1]!, m[i + y + 2]!] as Vec3, n: 0 };
      e.n++;
      sides.set(k, e);
    }
    const rim = [...sides.values()].filter((e) => e.n === 1).map((e): [Vec3, Vec3] => [e.a, e.b]); // (the sides one triangle alone has: the outline, and the outlines of its holes)
    flatFaceMemo = { scene: before, key, tris: m, rim: rim.length <= GHOST_RIM_MAX ? rim : [] };
  }
  return flatFaceMemo.tris.length ? flatFaceMemo : null;
}

/**
 * What the number of a pulled face measures, as a dashed line (`in_2045`): from the spot on the face, where it is now, straight back to where the body ends; across a whole round wall, its diameter through the spot
 * the arrow stands on.
 */
/** The way out when a pull of a face is refused and the face was made by an extrusion whose number can still be changed (`in_2689`, `change-boss-height-by-its-face-refused-after-chamfer`: the refusal did not point to the History pencil, which does the same change). */
const madeByWords = (sc: Scene, op: Op): string => { const st = op.madeBy ? sc.steps.find((x) => x.id === op.madeBy) : undefined; return st ? `. The step that made this face can still be changed: in History, the pencil on "${stepLabel(st)}"` : ""; };
/** What the bottom bar says of a step that stands broken, in the words of its row (`brokenError`); nothing when none does. */
const firstBroken = (s: AppState, errors: Record<string, string>): string | undefined => { const bad = Object.entries(errors)[0]; return bad && (s.session.outcome.passed?.includes(bad[0]) ? skippedNamed(s.session.history.scene, [bad[0]], bad[1]) : brokenError(bad[1], canRepick(s.session.history, bad[0]), s.session.history.scene)); };
/** The errors the History shows: the steps', and the sketches a face left behind. */
/** The last thing said of a step while an operation is open (a note under `sk:` is of a sketch no step is made from: said by the change that brought it, not over another operation). */
const stepNote = (notes: Record<string, string>): string | undefined => Object.entries(notes).filter(([id]) => !id.startsWith("sk:")).at(-1)?.[1];
const panelErrors = (s: AppState): Record<string, string> => ({ ...Object.fromEntries(Object.entries(s.session.outcome.errors).map(([k, v]) => [k, s.session.outcome.passed?.includes(k) ? skippedRow(v, s.session.history.scene) : brokenError(v, canRepick(s.session.history, k), s.session.history.scene) ?? v])), ...Object.fromEntries(Object.entries(s.session.outcome.adrift ?? {}).map(([k, how]) => [`sk:${k}`, how === "gone" ? "the face it was drawn on is gone: it stays where it was drawn" : how === "split" ? "the face it was drawn on is in pieces that are not level: it stays where it was drawn" : "the face it was drawn on faces another way now: it stays where it was drawn"])) });
function measureLine(op: Op | null, grab: AppState["grab"]): { line: [Vec3, Vec3]; cyl?: { center: Vec3; dir: Vec3; radius: number } } | null {
  if (!op || op.kind !== "pushpull") return null;
  if (op.measured && op.normal) return { line: [add(op.measured.from, scale(op.normal, valueOf(op) ?? 0)), op.measured.to] };
  if (op.face?.kind === "wall" && op.curved && op.origin) {
    const c = op.curved, n: Vec3 = c.dir ?? [c.axis === 0 ? 1 : 0, c.axis === 1 ? 1 : 0, c.axis === 2 ? 1 : 0];
    const r = sub(grab && grab.ref === op.parts[0] ? grab.point : op.origin, c.center), along = dot(r, n), out = sub(r, scale(n, along)), len = Math.hypot(...out);
    if (len < 1e-9) return null;
    const mid = add(c.center, scale(n, along)), half = scale(out, (sizeShown(op) ?? 2 * c.radius) / 2 / len);
    return { line: [add(mid, half), sub(mid, half)], cyl: { center: mid, dir: n, radius: Math.hypot(...half) } }; // (the ends lie on the round wall as it is now: the circles at them follow it, `in_2129`)
  }
  return null;
}
/**
 * The tool of a pending pull or push (`dec_tool_preview`, `in_2444`): the volume the operation adds to the body or takes out of it, as a closed mesh, from the face as the scene had it before the step and the dragged value. The view draws
 * the body as it was before the step (`mesh`) and the tool with it. Not for what edits a step already made (a depth, a radius: what follows the step goes with it, which the picture before the step does not have): the kernel's last answer is the
 * body then (`mode: "xray"`) and the tool shows only in teal, where something is in front of it. Null for anything else; the kernel's answer is drawn as it is.
 */
/**
 * The kernel's region of a pull (`dec_tool_region`): asked once for the face and the body as they are (the region at a far reach, `regions.ts`), then clipped at the dragged value by the view. Null for what it does not cover (a round wall,
 * an edit, several faces, no way to ask); `pending` while the answer is awaited, `failed` for a face the kernel makes no region of. The value is not looked at: the region is the same at every value, so it is asked for when the arrow is
 * shown, before it is pressed (`in_2532`).
 */
function regionState(op: Op, before: Session, baseMesh: NonNullable<KernelResult["mesh"]>, again = true): ReturnType<typeof regionFor> {
  if (op.kind !== "pushpull" || op.edit || op.curved || op.face?.kind === "wall" || !op.normal || !op.origin || (op.faces && op.faces.length > 1)) return null;
  const scene = sceneOf(before);
  // (the key is what the steps say, not the scene's object: the scene is made again whenever the kernel answers, which it does on every move of the arrow, and a key that changed with it asked for the region on every frame and never held it, `dec_tool_region`)
  const steps = scene.steps;
  const key = `${steps.length}|${steps.map((x) => x.id).join(",")}|${steps.slice(-4).map((x) => JSON.stringify(x.params)).join("|")}|${op.parts.join(",")}|${op.normal.join(",")}|${op.origin.join(",")}`;
  return regionFor(key, () => regionGraph(scene, op, baseMesh), Date.now(), again);
}
/** The region is asked for as soon as a flat face's arrow is shown, so that it is there when the arrow is pressed (`in_2532`). Nothing is drawn from it here. */
function askRegionEarly(s: AppState, op: Op | null): void {
  if (!op || op.kind !== "pushpull" || op.edit || settings.preview.kernelOnly) return;
  const before = op.made ? undone(s.session) : s.session;
  const k = before.outcome.kernel;
  if (k && !k.stale && k.mesh && k.mesh.triangles.length) regionState(op, before, k.mesh, false);
}
/** The id of the step a region is asked with (`regionGraph`): no step of the model's. */
export const REGION_STEP = "s_region";
/**
 * The kernel's graph for a face's region: the model as it is, then the pull to a far reach with the `region` mark, as the step itself would be added (`opCommand`: with its `early` mark when rounds end the list).
 * The compiler puts such a pull where it puts the step (`floatRounds` in `compiler/graph.ts`): before the rounds that end the list, and before the moves, turns and scales that stand after them, which it then
 * makes on the region, so that the region stands where the body on the screen does (the face's normal and point the view clips it by, `regionTool`, are of that body). Before (`in_2992`, open point iii;
 * mended `in_2997`), the rounds and what stands among them were left out of the graph (`roundsTail`), turns included, and the region of a turned body was the region of the upright one.
 * The graph ends at the region, or at the last move, turn or scale made on it.
 */
export function regionGraph(scene: Scene, op: Op, baseMesh: NonNullable<KernelResult["mesh"]>): KernelGraph | null {
  const cmd = opCommand(scene, { ...op, value: 1, typed: "" }, { preview: true }); // (any value: the depth is set to the far reach below; an arrow that is shown and not yet pressed has none, and no command was made for it, so the ask at the arrow's showing failed, `in_2533`)
  if (!cmd || cmd.type !== "addStep" || cmd.step.type !== "pushPull") return null;
  const v = baseMesh.vertices;
  const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i + 2 < v.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, v[i + a]!); hi[a] = Math.max(hi[a]!, v[i + a]!); }
  const reach = 2 * Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) + 20;
  const { locked: _l, ...rest } = cmd.step.params;
  const step: Step = { ...cmd.step, id: REGION_STEP, params: { ...rest, depth: reach, region: 1 } };
  const g = graphOf({ ...scene, steps: [...scene.steps, step] });
  const at = g.ops.findIndex((o) => (o as { region?: boolean }).region);
  if (at < 0) return null;
  let end = at;
  while (end + 1 < g.ops.length && g.ops[end + 1]!.type === "transform" && (g.ops[end + 1] as { target?: string | null }).target === g.ops[end]!.id) end++; // (the moves, turns and scales the pull was put in front of, made on the region)
  return { ...g, ops: g.ops.slice(0, end + 1) };
}
/** The solid being placed, drawn as it will be, beside the bodies as they are (`dec_solids`). */
function solidShown(s: AppState, mesh: KernelResult["mesh"] | null): { tool: ToolFrame; mesh: KernelResult["mesh"] | null } | null {
  const made = solidPicture(s);
  if (!made) return null;
  const base = mesh && mesh.triangles.length ? mesh : null, none = new Float32Array(0);
  return { tool: { kind: "add", positions: made.positions, lines: made.lines, moving: none, movingLines: none, mode: "boolean", base, drop: null, dropKey: "" }, mesh: base };
}
let prismMemo: { tris: object; mesh: object | null; base: PrismBase | null; drop: ToolFrame["drop"]; lean: (Vec3 | null)[] | null; surfaces: Surface[][] | null } | null = null;
let revolveMemo: { mesh: object; key: string; found: ReturnType<typeof revolveOf> } | null = null;
/** the body (its picture before the step) whose sampled tool did not match the kernel's answer in the drag going on, and the answers already compared (`in_2538`) */
let toolDistrust: object | null = null;
const toolScored = new WeakMap<object, boolean>();
let sweepMemo: { mesh: object; tris: object; n: string; found: ReturnType<typeof sweepOf> } | null = null;
function toolOf(s: AppState, answer: KernelResult["mesh"] | null, /** the kernel's answer for the value the operation is at now, when it has come (the answer of the operation's preview, not the session's: the step is not in the session while its arrow is first dragged) */ fresh: NonNullable<KernelResult["mesh"]> | null = null): { tool: ToolFrame; mesh: KernelResult["mesh"] } | null {
  const op = s.op;
  if (settings.preview.kernelOnly) return null; // (no tool at all: the kernel's answers alone are drawn, to try that way and to measure it, `in_2544`)
  if (!op || (op.kind !== "pushpull" && op.kind !== "extrude") || op.twoWay || !s.drag || !("handle" in s.drag) || !op.value || s.drag === null) { toolDistrust = null; return null; }
  const before = op.made ? undone(s.session) : s.session;
  const k = before.outcome.kernel;
  const baseMesh = k && !k.stale && k.mesh && k.mesh.triangles.length ? k.mesh : null;
  const empty = !k || (!k.stale && (!k.mesh || !k.mesh.triangles.length)); // (no body yet: the first extrusion)
  const boolean = !op.edit && (!!baseMesh || empty);
  let shape: ToolShape | null = null;
  let drop: ToolFrame["drop"] = null, dropKey = "";
  const c = op.curved;
  if (op.face?.kind === "wall") {
    if (!c || wallCentre(s, op, c).some((x, i) => Math.abs(x - c.center[i]!) > 1e-6)) return null;
    const cc = { axis: c.axis as 0 | 1 | 2, centre: c.center, radius: c.radius, lo: c.lo, hi: c.hi, convex: !!c.convex };
    const eps = Math.max(0.02, 4e-4 * (c.hi - c.lo + 2 * c.radius));
    // the wall with the chamfers or rounds on its rim, found in the picture of the body as it was, turned round the axis (`dec_one_pull_push`: they are made again on the moved wall); a wall not found in it is the plain ring
    const rkey = `${c.axis}|${c.center.join(",")}|${c.radius}|${c.lo}|${c.hi}`;
    if (boolean && baseMesh && (!revolveMemo || revolveMemo.mesh !== baseMesh || revolveMemo.key !== rkey)) revolveMemo = { mesh: baseMesh, key: rkey, found: revolveOf(baseMesh, cc) };
    const rv = boolean && baseMesh && revolveMemo ? revolveMemo.found : null;
    const r2 = Math.max(0.01, c.radius + (c.convex ? op.value : -op.value));
    if (rv) shape = revolveTool(rv.profile, cc, r2 - c.radius, !!c.convex === r2 > c.radius ? "add" : "cut", eps);
    else shape = tubeTool(cc, op.value, eps);
    drop = rv ? keysDrop(rv.keys) : tubeDrop({ axis: c.axis as 0 | 1 | 2, centre: c.center, radius: c.radius, lo: c.lo, hi: c.hi }); dropKey = `${rv ? "r" : "t"}|${c.axis}|${c.center.join(",")}|${c.radius}|${c.lo}|${c.hi}`;
  } else {
    if (!op.normal || !flatFace(s)) return null; // (flatFace has found the face's triangles as the scene had them before the step)
    const g = flatFaceMemo!;
    // (the face with what the pull carries, found once for the picture of the body as it was; used below by the sampled tool, and here to tell a face that carries a round or a chamfer)
    if (boolean && baseMesh && (!sweepMemo || sweepMemo.mesh !== baseMesh || sweepMemo.tris !== g.tris || sweepMemo.n !== op.normal.join(","))) sweepMemo = { mesh: baseMesh, tris: g.tris, n: op.normal.join(","), found: sweepOf(baseMesh, g.tris, op.normal, op.kind === "pushpull") };
    const carries = !!(boolean && baseMesh && sweepMemo?.found?.slope); // (a round or a chamfer on the face's edge goes with it: the region is the plain piece and leaves it behind, so the pull is drawn as the push is, by the sampled tool, `in_2536`, `dec_tool_region` rule 4)
    const rst = boolean && baseMesh && op.value > 0 && !carries ? regionState(op, before, baseMesh) : null; // (a pull from the kernel's own region, `dec_tool_region`; null for what it does not cover and `failed` for what the kernel makes no region of: the sampled tool below)
    if (rst?.status === "ready") {
      const pb0 = prismBase(g.tris, op.normal);
      drop = pb0 ? prismDrop(pb0) : null; dropKey = `g|${g.tris.slice(0, 3).join(",")}|${g.tris.length}|${op.normal.join(",")}`;
      shape = regionTool(rst.mesh, op.normal, op.origin!, op.value);
    } else if (rst?.status === "pending") {
      // the region is on its way: the body as it was and the face alone where the arrow has taken it, no walls guessed (`in_2531`, `in_2532`: the sampled tool is not drawn for a pull the region covers)
      const off = scale(op.normal, op.value);
      const moving = Float32Array.from(g.tris, (x, i) => x + off[i % 3]!);
      const movingLines = Float32Array.from(g.rim.flatMap(([p, q]) => [...add(p, off), ...add(q, off)]));
      shape = { kind: "add", positions: new Float32Array(0), lines: new Float32Array(0), moving, movingLines };
      dropKey = "w";
    } else {
      // the face with what the pull carries (`dec_one_pull_push`: a chamfer or a round on its edge is made again on the moved face), found in the picture of the body as it was, and the lean of the walls beside it; a face not found in it is the scene's face alone
      const sw = boolean && baseMesh && sweepMemo ? sweepMemo.found : null;
      const faceTris = sw ? sw.tris : g.tris;
      if (!prismMemo || prismMemo.tris !== faceTris || prismMemo.mesh !== baseMesh) {
        const base = prismBase(faceTris, op.normal);
        const faces = k && !k.stale ? (k.faces as FaceRecord[] | null) : null;
        const surfaces = base && boolean && baseMesh && faces ? neighbourSurfaces(baseMesh, faces, base.pts, base.edges) : null; // (the surfaces beside the face: its new outline is where the moved plane meets them, `dec_tool_preview`)
        prismMemo = { tris: faceTris, mesh: baseMesh, base, drop: base ? (sw ? keysDrop(sw.keys) : prismDrop(base)) : null, lean: base && sw?.lean ? Array.from({ length: base.pts.length / 3 }, (_, p) => sw.lean!.get(`${Math.round(base.pts[3 * p]! * 1e3)},${Math.round(base.pts[3 * p + 1]! * 1e3)},${Math.round(base.pts[3 * p + 2]! * 1e3)}`) ?? null) : null, surfaces: surfaces && surfaces.some((l) => l.length) ? surfaces : null };
      }
      drop = prismMemo.drop; dropKey = `${sw ? "s" : "p"}|${faceTris.slice(0, 3).join(",")}|${faceTris.length}|${op.normal.join(",")}`;
      const pb = prismMemo.base;
      if (!pb) return null;
      const pts = prismMemo.lean;
      const lean: ((p: number) => Vec3 | null) | null = pts && pts.some((d) => d) ? (p) => pts[p] ?? null : null;
      let size = 0;
      for (let a = 0; a < 3; a++) { let [lo, hi] = [Infinity, -Infinity]; for (let i = a; i < faceTris.length; i += 3) { lo = Math.min(lo, faceTris[i]!); hi = Math.max(hi, faceTris[i]!); } size = Math.max(size, hi - lo); }
      const eps = Math.max(0.02, 4e-4 * (size + Math.abs(op.value)));
      const sf = prismMemo.surfaces;
      const slide = sf ? (p: number, h: number): Vec3 | null => (sf[p]!.length ? surfacePoint([pb.pts[3 * p]!, pb.pts[3 * p + 1]!, pb.pts[3 * p + 2]!], h, pb.n, pb.out[p]!, sf[p]!) : null) : null;
      const curved = !!sf && sf.some((l) => l.some((q) => q.kind === "cyl"));
      shape = prismTool(pb, op.value, eps, lean, eps / Math.max(0.25, sw?.minDot ?? 1), slide, curved ? 16 : 1); // (a slope faces little along the pull: its tool is lifted more to clear it)
    }
  }
  if (!shape) return null;
  // A tool worked out in the page (not the kernel's region) gives way to the kernel's own answer (`in_2538`): when the answer for the value the arrow is at has come it is compared with the tool, which stays drawn while they match (`in_2548`); when
  // the tool's moved surface does not lie on that answer (a round that no longer fits at the new place, a step the kernel refused) the tool is not drawn again for this body until the arrow is let go: the kernel's last answer is, a little behind the arrow.
  if (boolean && baseMesh && !shape.clip && shape.positions.length) {
    if (toolDistrust === baseMesh) return null;
    if (fresh && fresh !== baseMesh) {
      let good = toolScored.get(fresh);
      if (good === undefined) { const share = ghostShare(Array.from(shape.moving), fresh); good = share === null || share >= GHOST_GOOD_SHARE; toolScored.set(fresh, good); }
      if (!good) { toolDistrust = baseMesh; console.info("[tool] the sampled tool did not match the kernel's answer: the kernel's answers are drawn for this drag"); return null; }
      // (a tool that matches stays drawn: changing to the kernel's picture at every answer and back at the next move made the lit face flash, `in_2546`, `in_2548`)
    }
  }
  const tool: ToolFrame = { ...shape, mode: boolean ? "boolean" : "xray", base: boolean ? baseMesh : null, drop: boolean ? drop : null, dropKey: boolean ? dropKey : "" };
  return { tool, mesh: boolean ? baseMesh : answer };
}

/**
 * The ghost of a hollow wall while its arrow is dragged (`dec_arrow_ghost`): the body's surface as it was before the step, moved inward by the thickness along its normals (`arrowghost.ts`). The base surface is worked out once for the answer
 * and the faces it was asked for; each frame only moves it. Null (the kernel's picture alone) when the body cannot be told from others or is too big for a few milliseconds a frame.
 */
let wallMemo: { kernel: unknown; key: string; base: ReturnType<typeof wallBase> } | null = null;
function hollowGhost(s: AppState, op: Op): { tris: number[]; rim: [Vec3, Vec3][]; look: "body" } | null {
  if (op.stepOpen) return null; // (a hollow opened again: the body drawn is hollow already, and moving its surfaces in moved the outside and the inside at once; the kernel's preview is drawn)
  const sess = op.made ? undone(s.session) : s.session;
  const k = sess.outcome.kernel;
  if (!k || !k.mesh || !k.faces || k.stale) return null;
  const mode = op.hollowMode ?? "open", open = op.openFaces ?? "";
  const key = `${op.parts.join(",")}|${mode}|${open}`;
  if (!wallMemo || wallMemo.kernel !== k || wallMemo.key !== key) {
    const bodyPart = sceneOf(sess).parts[op.parts[0]!];
    const index = mode === "closed" ? (bodyPart?.kind === "body" && bodyPart.id && k.bodies ? k.bodies.findIndex((b) => b.id === bodyPart.id) : (k.bodies?.length ?? 1) < 2 ? 0 : -1) : bodyOfFaces(k, open);
    const found = index === -1 || index === null ? (op.origin ? bodyOfPoint(k, op.origin) : null) : index; // (the body the step is on is not told by its name or its faces: the one whose box holds the point the arrow stands at, `in_2816`)
    wallMemo = { kernel: k, key, base: found === null ? null : wallBase(k, found, mode, open) };
  }
  return wallMemo.base && op.value ? wallGhost(wallMemo.base, op.value) : null;
}

/** The hollow ghost to draw (`dec_arrow_ghost`): while ghosts of this kind score well, with the kernel's answer awaited or there (`in_2816`: it was dropped when the answer came, and the stable surface with it); when the answer is there the ghost for the same size is made once and compared with it (`ghostShare`). */
const scoredFor = new WeakMap<object, number>();
function scoredWall(s: AppState, op: Op, answer: KernelResult["mesh"] | null): { tris: number[]; rim: [Vec3, Vec3][]; look: "body" } | null {
  const ghost = hollowGhost(s, op);
  if (!answer) return ghost && ghostAllowed("hollow") ? ghost : null;
  if (ghost && scoredFor.get(answer) !== op.value) {
    scoredFor.set(answer, op.value!);
    const share = ghostShare(ghost.tris, answer);
    if (share !== null) recordGhost("hollow", share >= GHOST_GOOD_SHARE);
  }
  return ghost && ghostAllowed("hollow") ? ghost : null; // (kept while the arrow is dragged, answer or none: the kernel's body is solid, and the wall inside it, with the surface that stays, is what is seen through it, `in_2816`)
}

/** Guides along one line are one dashed line (`in_2146`). */
const mergedGuides = (p: Preview | null): Preview | null => (p?.guides && p.guides.length > 1 ? { ...p, guides: mergeGuides(p.guides) } : p);
const withMeasure = (p: Preview | null, m: ReturnType<typeof measureLine>): Preview | null => (m ? ((line) => ({ ...(p ?? { segments: [], circle: null, cursor: null }), guides: [...(p?.guides ?? []), line], dots: [...(p?.dots ?? []), line[0], line[1]], dotNormal: normalize(sub(line[1], line[0])), ...(m.cyl ? { dotCyl: m.cyl } : {}) }))(m.line) : p);

/** Where a round wall's axis stands as the operation moves it: a circle held by a constraint (tangent to a line) moves its centre as its radius changes (`in_1980`), and the ghost of the wall round where the centre had been stood beside the body. */
function wallCentre(s: AppState, op: Op, c: NonNullable<Op["curved"]>): Vec3 {
  if (op.edit?.kind !== "radius" || op.edit.arc || !op.made) return c.center;
  const [was, now] = [sceneOf(undone(s.session)), sceneOf(s.session)].map((sc) => { const k = sc.parts[(op.edit as { circle: Ref }).circle]; const m = k?.kind === "circle" ? sc.parts[k.center] : undefined; return m?.kind === "corner" ? m.at : null; });
  return was && now ? add(c.center, sub(now, was)) : c.center;
}

function withGhost(base: Preview | null, s: AppState, answer: KernelResult["mesh"] = null): Preview | null {
  const op = s.op;
  const keep = { segments: base?.segments ?? [], circle: base?.circle ?? null, cursor: base?.cursor ?? null };
  // a hollow wall: the body's surface moved in by the thickness, drawn in the body's look (the tool of a pull or push is `toolOf`)
  const wall = op?.kind === "hollow" && s.drag && "handle" in s.drag && op.value ? scoredWall(s, op, answer) : null;
  if (wall) return { ...keep, ghost: wall };
  return base;
}

/** What is said about a motion above its bar: a jam (and the pin in a hole that would let a body turn, if there is one), a heavy push, or the pin in a hole when a body with no joint has been moved a good way by the play. */
function motionNote(m: NonNullable<AppState["motion"]>): string | null {
  const c = m.contact;
  return c?.jam ? "Collision occurred" : null; // (the words are short, the detail is in the tooltip and a click goes to it, `in_1191`; only a stop is said here; a heavy push or a pin in a hole is not: the Fix constraints offer is the sign, and its walk has the detail, `in_1131`)
}

/** The triangles of the body named `id`, as ranges of the mesh's index list (with one body, the whole mesh), or null when the mesh has no such body. */
function rangesOfBody(outcome: CompileOutcome, id: string): [number, number][] | null {
  const k = outcome.kernel;
  if (!k?.mesh) return null;
  const list = k.bodies ?? [];
  if (list.length < 2) return list[0]?.id === id ? [[0, k.mesh.triangles.length]] : null;
  const i = list.findIndex((b) => b.id === id);
  if (i < 0) return null;
  const out: [number, number][] = [];
  for (const f of k.faces ?? []) {
    if (f.body !== i) continue;
    for (const r of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) out.push([r.start, r.count]);
  }
  return out;
}
/**
 * The triangles of the bodies a sheet does not cut (`in_2816`: it names the bodies it cuts, `Plane.bodies`), as ranges of the mesh's index list; null when it cuts them all (no list, or no body of the mesh is outside it).
 */
function uncutRanges(outcome: CompileOutcome, bodies: readonly string[] | undefined): [number, number][] | null {
  if (!bodies?.length) return null;
  const out = (outcome.kernel?.bodies ?? []).flatMap((b) => (bodies.includes(b.id) ? [] : rangesOfBody(outcome, b.id) ?? []));
  return out.length ? out : null;
}
let uncutMemo: { mesh: unknown; key: string; kept: Float32Array | null; out: Float32Array | null } | null = null;
/**
 * The faces drawn whole (`in_1385`) and, with them, the bodies that every sheet cutting the view leaves uncut (`in_2816`): a body no sheet names is drawn again by a mesh of its own that no cut clips. A body that some sheets cut
 * and others do not is clipped by all of them in the picture (the cut of one sheet alone is not drawn per body). Kept while its parts are the same ones, as the view takes a new array for a new picture.
 */
function withUncut(kept: Float32Array | null, outcome: CompileOutcome, cuts: readonly { bodies?: string[] }[]): Float32Array | null {
  const k = outcome.kernel;
  if (!cuts.length || !k?.mesh || cuts.some((c) => !c.bodies?.length)) return kept;
  const key = JSON.stringify(cuts.map((c) => c.bodies));
  if (uncutMemo && uncutMemo.mesh === k.mesh && uncutMemo.key === key && uncutMemo.kept === kept) return uncutMemo.out;
  const named = new Set(cuts.flatMap((c) => c.bodies!));
  const v = k.mesh.vertices, ix = k.mesh.triangles;
  const flat: number[] = kept ? Array.from(kept) : [];
  for (const b of k.bodies ?? []) {
    if (named.has(b.id)) continue;
    for (const [start, count] of rangesOfBody(outcome, b.id) ?? []) for (let t = start; t < start + count; t++) flat.push(v[ix[t]! * 3]!, v[ix[t]! * 3 + 1]!, v[ix[t]! * 3 + 2]!);
  }
  const out = flat.length ? Float32Array.from(flat) : null;
  uncutMemo = { mesh: k.mesh, key, kept, out };
  return out;
}
let unclippedMemo: { sc: Scene; on: unknown; out: Float32Array | null } | null = null;
/** The triangles of the faces that stand in the model now and did not when sketch mode began: drawn whole while the cut is on (`in_1385`); kept for the scene and the mode they were worked out for. */
function unclippedOf(s: AppState): Float32Array | null {
  const faces = newFaces(s);
  if (!faces.length) return null;
  const sc = sceneOf(s.session);
  if (unclippedMemo && unclippedMemo.sc === sc && unclippedMemo.on === s.sketchOn) return unclippedMemo.out;
  const meshes = faces.flatMap((r) => { const p = sc.parts[r]; return p?.kind === "plane" && p.mesh && p.mesh.length >= 9 ? [p.mesh] : []; });
  const out = meshes.length ? Float32Array.from(meshes.flat()) : null;
  unclippedMemo = { sc, on: s.sketchOn, out };
  return out;
}

/** The plane a sketch tool is on (the tool's, else the one selected) with its normal turned toward the camera, from wherever the camera is: what is past it is not what is being worked on. */
function sketchPlaneNow(s: AppState): Frame["sketchPlane"] {
  const pl = pickPlaneOf(s);
  if (!pl) return null;
  const n = normalOfPlane(pl);
  return { n: [n[0], n[1], n[2]], at: [pl.at[0], pl.at[1], pl.at[2]] };
}
/**
 * Are the bodies drawn see-through? Only while they are being cut (`in_296`). A sketch that is open leaves the bodies as they are (`in_2146`: they were made see-through whenever a tool was armed and a body lay in front of the plane in a
 * straight view, which changed the picture with every tool and with every turn of the view); what is drawn shows through them instead (`ui/view/content.ts`) and is picked before them (`pickPlaneOf`).
 */
function fadeBodyOf(s: AppState, _mesh: { vertices: Float32Array } | null): boolean {
  return !!s.cut;
}

/** How strong the flash through the bodies is now (`in_2027`): full for the first part of its time, then fading out smoothly to nothing. */
function throughNow(since: number, now: number): number {
  const t = Math.min(1, Math.max(0, (now - since) / settings.view.throughMs)), hold = settings.view.throughHold;
  if (t <= hold) return 1;
  const u = (t - hold) / (1 - hold);
  return Math.round((1 - u * u * (3 - 2 * u)) * 100) / 100;
}

/** The switch of a repeat that is open: to the other kind of repeat (not for one reopened to change, `in_382`). */
function repeatSwitchOf(r: NonNullable<AppState["repeat"]>, at: Vec3, pts: Vec3[]): Frame["modeSwitch"] {
  if (r.op.editStep || r.op.editPattern) return null;
  pts = [at]; // (it stays by the middle of the handles, not out at the end of an arrow that is pulled, `in_386`)
  return r.op.kind === "circular" ? { at, pts, to: "linear", label: "Repeat in a line" } : { at, pts, to: "circular", label: "Repeat round a point" };
}

/** Which way the switch by the handles of a move or a turn goes: to turning from moving, to moving from turning. */
function modeSwitchOf(op: AppState["op"], orienting: boolean, at: Vec3, pts: Vec3[]): Frame["modeSwitch"] {
  if (op?.kind === "hollow" && op.hollowMode && op.hollowMode !== "closed") return { at, pts, to: "invert", label: op.hollowMode === "open" ? "The selected faces are open: tap to make them the walls" : "The selected faces are the walls: tap to make them the open ones" };
  if (!op || (op.target !== "body" && op.target !== "plane" && op.target !== "sheet")) return null;
  // the mover goes round its three modes from the icon on its orb (`in_2020`): move, turn, orient the orb, and move again
  if (orienting && (op.kind === "move" || op.kind === "rotate")) return { at, pts: [at], to: "move", on: "orient", label: "Orienting the mover: tap to move with it" };
  if (op.kind === "move") return { at, pts: [at], to: "rotate", on: "move", label: "Moving: tap to turn" };
  if (op.kind === "rotate") return { at, pts: [at], to: "orient", on: "rotate", label: "Turning: tap to orient the mover" };
  return null;
}


/** The end of the edge where the first size of a fillet that changes along it applies, in amber (`in_406`). */
function variableStart(sc: Scene, op: AppState["op"]): Ref[] {
  if (!op || op.kind !== "edge" || !op.variable || !op.round?.vary) return [];
  return op.parts.flatMap((r) => { const l = sc.parts[r]; return l?.kind === "line" && l.origin === "body" && (l.a !== l.b || op.round?.rimVary) ? [l.a] : []; });
}

/** What the open sketch is: free (and how much), fully defined, or over-constrained, said on the bottom line while nothing else is (`constraints-03`, `in_2684`). Nothing is said of an empty sketch or while a tool or an operation is on. */
function sketchStateWords(s: AppState, sc: Scene, outcome: CompileOutcome): string | undefined {
  if (!s.sketchOn || s.op || s.tool) return undefined;
  const r = sketchStateOf(s, sc, outcome);
  if (!r) return undefined;
  if (r.status === "conflict") return "Over-constrained: some constraints cannot all hold";
  if (r.dof === null) return undefined;
  return r.dof === 0 ? "Fully defined: nothing in this sketch can move" : dofWords(r.dof); // (the standard term, `in_2701`, `dec_standard_terms`; it read "Free: n ways left to move")
}
/** "Under-defined" with its degrees of freedom: the one wording, on the bottom line and, in the detailed display, on the bar (`dec_standard_terms`, `in_2701`). */
const dofWords = (dof: number): string => (dof === 1 ? "Under-defined: 1 degree of freedom" : `Under-defined: ${dof} degrees of freedom`); // (two whole sentences: an English plural "s" put into a translation made "4 Freiheitsgrads")
/** How free the open sketch is, or that its constraints cannot all hold: what the words above say, and what the detailed display colours its lines by (`dec_detailed_display`). Undefined for an empty sketch. */
function sketchStateOf(s: AppState, sc: Scene, outcome: CompileOutcome): { status: "ok" | "conflict"; dof: number | null } | undefined {
  if (!s.sketchOn) return undefined;
  const ref = s.sketchOn.ref;
  // (the open sketch by itself, not everything drawn on its plane: another sketch on the same face was counted in, `in_2689`, `sw-free-count-includes-other-sketch`; a plane with parts of no sketch, an older file, is counted as before)
  const id = s.sketchOn.edit?.id ?? s.session.sketchNow?.id ?? null;
  const own = id ? Object.values(sc.parts).some((p) => p.origin === "drawn" && p.sketch === id && (p.kind === "line" || p.kind === "circle")) : false;
  if (id && !own) return undefined;
  if (!id && !Object.values(sc.parts).some((p) => p.origin === "drawn" && p.kind === "line" && p.plane === ref)) return undefined;
  return (id ? sketchFreedom(sc, id) : outcome.solve.planes.find((p) => p.plane === ref)) ?? undefined;
}

/** The triangles of each hidden body (`dec_hidden_bodies`): all of the mesh when it is the only body, else the faces the kernel says are its. Null when none is hidden. */
/** The bodies that have a colour of their own or are glass, with their triangles (the whole mesh for a body of one). */
function colouredItemsOf(sc: Scene, outcome: CompileOutcome): { tris: [number, number][]; color: string | null; glass: "tint" | "clear" | null; gloss: number | null }[] | null {
  const colors = sc.bodyColors ?? {}, glass = sc.bodyGlass ?? {}, gloss = sc.bodyGloss ?? {}, k = outcome.kernel;
  if (!k?.mesh) return null;
  // (kept under each body's own name, `bodyKeyOf`: what a lone body wears is not worn by the next one made)
  const refs = (Object.values(sc.parts) as Part[]).filter((p) => p.kind === "body" && (colors[bodyKeyOf(sc, p.ref)] || glass[bodyKeyOf(sc, p.ref)] || gloss[bodyKeyOf(sc, p.ref)] !== undefined)).map((p) => p.ref);
  if (!refs.length) return null;
  const per = bodyTrisOf(sc, outcome, refs);
  const out = refs.flatMap((r) => { const tris = per ? per[r] : [[0, k.mesh!.triangles.length] as [number, number]]; const own = bodyKeyOf(sc, r); return tris && tris.length ? [{ tris, color: colors[own] ?? null, glass: glass[own] ?? null, gloss: gloss[own] ?? null }] : []; });
  return out.length ? out : null;
}
/** A body the boolean tool takes away is not in the previewed result: with the pointer on it, its own triangles, drawn as a very faint outline so it can be found and clicked (`dec_boolean_cut`). */
function takenAway(s: AppState): number[] | null {
  if (!s.cut?.discard || !s.session.hover) return null;
  const sc = sceneOf(s.session), body = objectOf(sc, s.session.hover), mesh = s.session.outcome.kernel?.mesh;
  if (!body || !mesh || !s.cut.minus.includes(body)) return null;
  const tris = hiddenItemsOf(sc, s.session.outcome, [body])?.[0]?.tris;
  return tris ? tris.flatMap(([start, count]) => Array.from(mesh.triangles.subarray(start, start + count)).flatMap((i) => [mesh.vertices[i * 3]!, mesh.vertices[i * 3 + 1]!, mesh.vertices[i * 3 + 2]!])) : null;
}

export function hiddenItemsOf(sc: Scene, outcome: CompileOutcome, hidden: readonly Ref[] | null = hiddenRefsOf(sc)): { ref: string; tris: [number, number][] }[] | null {
  const k = outcome.kernel;
  if (!hidden?.length || !k?.mesh) return null;
  const out: { ref: string; tris: [number, number][] }[] = [];
  // (the faces are gone through once for all the hidden bodies, not once for each: this is done at every frame, `in_3100`)
  const indexOf = new Map((k.bodies ?? []).map((b, i) => [b.id, i])), trisOf = new Map<number, [number, number][]>();
  if (k.bodies && k.bodies.length >= 2) for (const f of k.faces ?? []) {
    if (f.body === undefined) continue;
    let tris = trisOf.get(f.body);
    if (!tris) trisOf.set(f.body, (tris = []));
    for (const r of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) tris.push([r.start, r.count]);
  }
  for (const ref of hidden) {
    const body = sc.parts[ref];
    if (body?.kind !== "body") continue;
    if (!k.bodies || k.bodies.length < 2) { out.push({ ref, tris: [[0, k.mesh.triangles.length]] }); continue; }
    const index = indexOf.get(body.id as string), tris = index === undefined ? undefined : trisOf.get(index);
    if (tris?.length) out.push({ ref, tris });
  }
  return out.length ? out : null;
}

/** The triangles of each body of several among `refs` (a body of one has no need: the whole mesh is its own), as ranges of the mesh's index list, from the faces the kernel says are the body's (`in_867`). */
/** Where in the mesh each removed body was, for the undo ghost: its ranges of the index list, or null for the whole mesh (a body of one is all of it) (`in_2855`). */
export function goneBodyTris(sc: Scene, outcome: CompileOutcome, refs: readonly Ref[]): ([number, number][] | null)[] {
  const per = bodyTrisOf(sc, outcome, refs);
  return refs.map((r) => (per ? per[r] ?? [] : null));
}
function bodyTrisOf(sc: Scene, outcome: CompileOutcome, refs: readonly (Ref | undefined)[]): Record<string, [number, number][]> | undefined {
  const k = outcome.kernel;
  if (!k?.bodies || k.bodies.length < 2) return undefined;
  const out: Record<string, [number, number][]> = {};
  for (const r of refs) {
    const b = r ? sc.parts[r] : undefined;
    if (!r || b?.kind !== "body" || !b.id || out[r]) continue;
    const index = k.bodies.findIndex((x) => x.id === b.id);
    if (index < 0) continue;
    const tris: [number, number][] = [];
    for (const f of k.faces ?? []) {
      if (f.body !== index) continue;
      for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) tris.push([g.start, g.count]);
    }
    if (tris.length) out[r] = tris;
  }
  return Object.keys(out).length ? out : undefined;
}
/** The part of the mesh that is one body of several, for a move, turn or scale of that body (null for the whole body): its triangles, from the faces the kernel says are its, and its box (`in_273`). */
/**
 * The exploded view as the view draws it (`dec_feature_assembly_aids`, `in_2704`): the first body that moves by its matrix, the others as followers, each by its own (`explode.ts` `drawnApart`). Null when
 * the view is not exploded, when nothing moves at this amount, and while a tool, an operation, a repeat, a sketch or a motion is open (those draw the model where it is).
 */
function explodedOf(s: AppState, sc: Scene, outcome: CompileOutcome): { matrix: number[]; split: NonNullable<Frame["bodySplit"]>; followers: Frame["followers"]; picked: Ref[] | null; shifts: Record<Ref, Vec3> } | null {
  const out = s.exploded === null ? s.explodeOut : null, amount = s.exploded ?? out?.amount;
  if (amount === undefined || s.op || s.tool || s.repeat || s.sketchOn || s.motion) return null;
  const bodies = drawnApart(sc, outcome, amount, out ? out.moves : explodeMoves(s.explodeKept));
  const matrix = (shift: Vec3) => matrixOf({ ...NONE, shift });
  const lit = bodies.filter((b) => s.explodePicks.includes(b.body));
  const along = out ? out.from * (1 - out.k) : s.explodeIn?.k ?? 1; // (on the way out just after the view is opened, on the way back just after it is closed)
  const moved: Frame["followers"] = bodies.filter((b) => Math.hypot(...b.shift) > 1e-9 || lit.includes(b)) /* (a picked one is kept even where it stands, to be lit) */.map((b) => ({ matrix: matrix([b.shift[0] * along, b.shift[1] * along, b.shift[2] * along]), split: b.split }));
  const first = moved[0];
  return first ? { matrix: first.matrix, split: first.split, followers: moved.slice(1), picked: lit.length ? lit.map((b) => b.body) : null, shifts: Object.fromEntries(lit.map((b) => [b.body, b.shift])) } : null;
}
const bodySplitOf = (sc: Scene, outcome: CompileOutcome, op: Op): Frame["bodySplit"] => splitOfBody(sc, outcome, op.parts[0]!);

/** The icon of a keyed hole or shaft that is selected (a surface of its bore, the rod, the whole body) and what a click on it offers: Mesh keyway (`in_1287`); null when none is selected. */
function keywayChipOf(sc: Scene, sel: readonly Ref[]): Frame["gearChip"] {
  const part = sel.find((r) => !!keywayOf(sc, r)), rec = part ? keywayOf(sc, part) : null;
  if (!part || !rec) return null;
  const s1 = rec.span[1], r = rec.nums.kind === 2 ? rec.nums.size / 2 + 4 : rec.nums.bore / 2 + 4;
  const at: Vec3 = [rec.at[0] + rec.dir[0] * s1 + rec.ex[0] * r, rec.at[1] + rec.dir[1] * s1 + rec.ex[1] * r, rec.at[2] + rec.dir[2] * s1 + rec.ex[2] * r];
  return { part, at, items: [{ id: rec.role === "hole" ? "keyway:meshshaft" : "keyway:meshbore", label: rec.role === "hole" ? "Mesh a shaft to this keyed bore" : "Mesh a bore to this keyed shaft", icon: rec.role === "hole" ? "keyshaft" : "keyhole", enabled: true, why: null }, { id: "keyway:key", label: "Make the key", icon: "keyshaft", enabled: rec.nums.kind === 0, why: rec.nums.kind === 0 ? null : "only a keyway takes a key" }] };
}
/** The icon of a face that is part of a connector, and what a click on it offers (`dec_connect_tool`): its mate, a part made to fit it, its settings; null when none is selected. */
function connectChipOf(sc: Scene, sel: readonly Ref[]): Frame["gearChip"] {
  const found = sel.map((r) => ({ r, c: connectionAt(sc, r) })).find((x) => x.c);
  const f = found ? sc.parts[found.r] : undefined;
  if (!found?.c || f?.kind !== "plane" || !f.mesh) return null;
  const at = [0, 1, 2].map((i) => { const all = f.mesh!.filter((_, k) => k % 3 === i); return (Math.min(...all) + Math.max(...all)) / 2; }) as unknown as Vec3;
  const item = (id: string, label: string, icon: string) => ({ id: `${id}:${found.c!.step}`, label, icon, enabled: true, why: null });
  return { part: found.r, at, icon: "connect", title: "Connection", items: [
    item("connect:edit", "Edit this connection", "connect"),
    item("connect:pair", found.c.alone && !found.c.made ? "Pick mating face" : "Change the mating face", "mate"),
    ...(found.c.alone && !found.c.made ? [item("connect:make", "Make the mating part", "insertfile")] : []),
  ] };
}
/** The gear's icon and what a click on it offers (`in_693`), for the first gear in the selection; null when none is selected. */
function gearChipOf(sc: Scene, sel: readonly Ref[]): Frame["gearChip"] {
  const part = sel.find((r) => !!gearOfSelection(sc, r));
  const rec = part ? gearOfSelection(sc, part) : undefined;
  const pl = rec ? sc.parts[rec.plane] : undefined;
  if (!rec || !pl || pl.kind !== "plane") return null;
  const r = rec.spec.worm ? rec.spec.worm.length / 2 : Math.max(5, rec.spec.module * (rec.spec.teeth / 2 + 2));
  const at: Vec3 = [rec.at[0] + pl.v[0] * r, rec.at[1] + pl.v[1] * r, rec.at[2] + pl.v[2] * r];
  const plain = canHelix(rec.spec);
  const worm = !!rec.spec.worm || !!rec.spec.wheel;
  const bevel = !!rec.spec.bevel;
  const belt = !!rec.spec.pulley || !!rec.spec.sprocket;
  if (planetaryOfGear(sc, rec.id)) return { part: part!, at, items: [{ id: "gear:edit", label: "Edit planetary set", icon: "planetary", enabled: true, why: null }] }; // (a gear of a planetary set is edited with the whole set, `dec_planetary_gears`)
  return { part: part!, at, items: [
    { id: "gear:edit", label: "Edit gear", icon: "gear", enabled: true, why: null },
    { id: "gear:helix", label: "Helix", icon: "helical", enabled: plain, why: plain ? null : "a helix goes on a plain gear (not yet a pulley, sprocket, clock gear or worm)" },
    { id: "gear:mesh", label: "Mesh gear", icon: "meshgear", enabled: true, why: null },
    { id: "gear:meshrack", label: "Mesh rack", icon: "meshrack", enabled: !worm && !bevel && !belt, why: worm ? "a rack does not mesh with a worm or its wheel" : bevel ? "a bevel gear meshes with a bevel gear" : belt ? "a belt or a chain goes round pulleys or sprockets: Mesh gear makes the other one" : null },
    { id: "gear:meshring", label: "Mesh ring", icon: "meshring", enabled: !worm && !bevel && !belt, why: worm ? "a ring does not mesh with a worm or its wheel" : bevel ? "a bevel gear meshes with a bevel gear" : belt ? "a belt or a chain goes round pulleys or sprockets: Mesh gear makes the other one" : null },
  ] };
}

/** The one sketch the selection is part of (a line, circle, arc or its face), or null: the other sketches fade while it is picked (`in_2854`). */
function pickedSketch(sc: Scene, sel: readonly Ref[]): string | null {
  const ids = new Set<string>();
  for (const r of sel) { const k = sketchIdOf(sc, r); if (k) ids.add(k); }
  return ids.size === 1 ? [...ids][0]! : null;
}
