import type { ConnectKind } from "../connect.ts";
import type { ExplodeKept, Moves } from "../explode.ts";
// The state the controller works on, and the small helpers every handler uses.
import type { Repick } from "../repick.ts";
import type { FitState } from "../fits.ts";
import type { Placement } from "../../operation/repeat.ts";
import type { BodySnap } from "../bodysnap.ts";
import type { Aligned } from "../align.ts";
import type { Annotation } from "../annotations.ts";
import type { Ref } from "../../shared/ref.ts";
import { worldRef } from "../../shared/ref.ts";
import type { Vec3 } from "../../math/vec.ts";
import { cutsNow, newFaces } from "./section.ts";
import type { Hint } from "../hints.ts";
import type { Building } from "../modeltool.ts";
import type { CutState } from "../cut.ts";
import { add, scale, dot } from "../../math/vec.ts";
import { settings } from "../../shared/settings.ts";
import type { Command } from "../../operation/commands.ts";
import type { Plane } from "../../operation/part.ts";
import { normalOfPlane } from "../../operation/part.ts";
import type { Motion } from "../motion.ts";
import type { Toolpath } from "../../manufacturing/index.ts";
import type { Session } from "../session.ts";
import type { Tool, ToolKind } from "../tools.ts";
import type { Repeat } from "../pattern.ts";
import type { Op, OpKind } from "../operations.ts";
import type { Camera } from "../camera.ts";
import type { Drag } from "../gizmo.ts";
import type { SimilarRule } from "../similar.ts";
import { mixOf, shortest, homeCamera, lookStraight, lookAlternating, offsetOf, sideOf } from "../camera.ts";
import { lookup } from "../../operation/scene.ts";
import type { Scene } from "../../operation/scene.ts";
import { sketchIdOf } from "../../operation/ownership.ts";
import { planeOf } from "../objects.ts";
import { scene as sceneOf, selection as selectionOf } from "../session.ts";
import { sketchOfEdge } from "../../operation/edgesource.ts";
import type { Canceled } from "./canceled.ts";
import { PICK_USUAL, type PickSet, type PickShape } from "../pickarea.ts";

export interface MenuItem { id: string; label: string; /** shown dimmed though it opens (a category with nothing that applies, `in_538`) */ dim?: true; /** chosen, it waits for what it needs to be clicked (`in_464`): `why` is what it needs */ picks?: true; /** the name of its icon */ icon: string; enabled: boolean; why: string | null; /** a category: choosing it opens these as the next ring */ children?: MenuItem[] }
export interface AppState {
  session: Session;
  /** Pick again is on: the edges or face of a step are being chosen anew (`repick.ts`) */
  repick: Repick | null;
  cam: Camera;
  anim: { from: Camera; to: Camera; t0: number } | null;
  /** the last clicked surface spreads its colour from where it was clicked */
  spread: { ref: Ref; point: Vec3; startMs: number } | null;
  /** where the last click landed on a surface, and on what (`in_1946`): the arrow of a push / pull or an extrude stands there, not in the middle of the face; a click anywhere else puts it away */
  grab: { ref: Ref; point: Vec3 } | null;
  /** the point under the pointer on the hovered surface (for the ring) */
  hoverPoint: Vec3 | null;
  menu: { x: number; y: number; items: MenuItem[]; /** the point of a curved or mesh face the right click was on: a sketch from the ring goes on the plane that touches it there */ touch?: { face: Ref; at: Vec3 } | null; /** the part the right click was on: Delete takes it when nothing is selected (`in_1281`) */ over?: Ref | null; /** the world plane the pointer was over when it opened: a sketch tool chosen from it turns to that plane */ plane?: Ref | null; /** a curve the right click was on, the point of it and its direction there: a sketch begun from the ring is on the plane square to it (`in_2400`) */ curve?: { ref: Ref; at: Vec3; tangent: Vec3 } | null } | null;
  /** every constraint is shown, also the ones that only join the outline of a body's sketch (`in_239`) */
  showAllConstraints: boolean;
  /** the tools of the cuts are shown as ghost bodies (`dec_cut_tools`, `in_1348`) */
  showCuts: boolean;
  /** the bodies whose constraints are all shown (the half eye, half lock icon on a selected body, `in_1157`) */
  bodyConstraints: Ref[];
  /** the body that was double clicked: its constraints icon is in the bar while it stays selected (`in_1166`) */
  consFor: Ref | null;
  /** the on-screen keys of a phone that stand in for the keyboard (`in_2815`): a latched Shift makes every tap add to the selection or take out what it hits, and a rectangle add; a latched Ctrl makes a rectangle take out; they are on until tapped off, and dropped when an operation or tool opens */
  keys: { shift: boolean; ctrl: boolean };
  /** a manufacturing route's toolpath shown over the drawing (`in_570`): the toolpath and how far along it the head is (0 to 1); a scrubber moves it, Esc or the cross ends it */
  preview: { toolpath: Toolpath; at: number } | null;
  /** a joint played or scrubbed (`dec_mechanism_motion`): the body is drawn moved by an amount that changes with time; nothing is written until the pose is kept */
  motion: Motion | null;
  /** the arrow (or ring) of an operation that is selected (`in_238`): a click on it or taking it; only a selected arrow shows its number, so the arrows alone stay clean */
  handleSel: string | null;
  /** the selection mode of the ⋯ menu (`in_300`): every tap adds to the selection, and a tap on what is selected takes it out, as Shift does (a phone has no Shift) */
  /** the tape measure is on (`in_338`): the selected faces say what they are to each other, read only */
  tape: boolean;
  /** wireframe view (`in_383`): the body's faces are not drawn, only its edges, so a sketch inside a body can be seen */
  wireframe: boolean;
  /** the edges of the bodies' triangles are drawn over them */
  triangles: boolean;
  /** the handles of a cross section plane move it or turn it (`in_396`: the plane is a part, the cross section is on while it is selected) */
  /** the sphere at the junction of the mover is selected (`in_416`): its own arrows are up, and a vertex, edge or face chosen puts the mover there */
  /** what Ctrl+C captured: pasted by Ctrl+V (`in_435`) */
  clipboard: readonly Ref[] | null;
  /** a cut plane copied with the Part cutter: the model it was copied from and its lines */
  sheetClip?: { session: Session; lines: Ref[] } | null;
  /** the oriented mover's pose for the selection it was made for: it stays while that is selected, across the move and turn tools (`in_439`) */
  moverPose: { key: string; offset: Vec3; frame?: [Vec3, Vec3, Vec3] } | null;
  /** when the whole orb was last moved (`in_439`): all three positions and turns show then and fade */
  orbMovedAt: number | null;
  /** when the orient mode was last used: left unused for `settings.orb.idleMs` it ends (`in_3499`) */
  orbUsedAt: number | null;
  /** the applied constraints are put away behind the green "⋯" (`in_3499`) */
  hideApplied: boolean;
  moverSphere: boolean;
  /** the revolve's orb is left where it was put: a click elsewhere no longer carries it there, and the arrows still move it (`in_2247`) */
  orbPinned: boolean;
  /** the numbers of the orb's place are read from this point (the relative 0, `in_2247`); null: from the world's origin */
  orbRef: Vec3 | null;
  /** the mover's place and axes as they were when the sphere was selected: Cancel puts them back (`in_421`) */
  moverWas: { pivot: Vec3 | null; frame?: [Vec3, Vec3, Vec3]; frameKept?: [Vec3, Vec3, Vec3] } | null;
  /** sketching on a plane (`in_1375`): the view is cut along it, the half it looks out to cut away, until Exit sketch is pressed; it is taken when the view goes normal to a plane or a sketch, or a sketch tool begins on one */
  /** the view is kept square to the plane being sketched on: the button in the bar (`in_1385`); turning the view by hand is held off while it is on, a plane that takes the sketch is turned to at once */
  sketchOn: { ref: Ref; centre: Vec3; n: Vec3; /** where the history stood when sketch mode began: undo goes back no further than this while the sketch is open (`in_2670`) */ from?: number; /** the faces of the body when the sketch mode began: the cut is of these; a face made since (an extrusion into the cut-away space) is not cut (`in_1385`) */ known?: Ref[]; /** the cut is switched off with the bar's cut icon: sketch mode goes on without it */ off?: true; /** the name typed in the bar before the first figure: the sketch has no id yet, so the name waits and is given to it when the first figure makes one (`in_2816`) */ pending?: string; /** a sketch opened again to be drawn in (`in_1978`): the sketch that is open, and the step it is shown through when a step has hidden it (put away again when the sketch is left) */ edit?: { id: string; shown: string | null }; /** the view held when the sketch was entered: Exit sketch goes back to it (`in_2691` question 27, `change-view-thrown-to-home-angle-after-every-sketch`) */ view?: { azimuth: number; elevation: number; straight: boolean; target?: Vec3; distance?: number }; /** the straight view the sketch was left from when a body was begun in it and the view turned to 3D: Esc on that body puts the sketch back, and this view with it (`in_2689`, `f360-view-stays-top-after-extrude`) */ flat?: { azimuth: number; elevation: number } } | null;
  /** the body (or "sketch") that was last in view: "Reset camera" goes back to it (`in_303`) */
  lastSeen: string | null;
  /** the move arrows chosen with Shift (`in_299`): a body dragged free then moves only along those axes (one: along a line; two: across a plane); none: free in every direction */
  lockAxes: (0 | 1 | 2)[];
  /** a cut of bodies being set up: the parts they make, which are kept (`in_294`) */
  cut: CutState | null;
  /** the constraint a point being dragged is close to (it has taken it, and a release keeps it), lit while the drag goes on (`in_290`) */
  dragHint: { hints: Hint[]; at: Vec3; /** the dashed lines to what the dragged point lines up with (`in_1890`) */ guides?: [Vec3, Vec3][]; /** the kinds of the guides' constraints this move made by itself (`in_2706`): marked by the pointer as the other kinds set in Settings are */ made?: string[] } | null;
  /** the rectangle of a drag select (`in_230`, `in_235`): the left button was held still, then dragged without letting up */
  /** drag select is on (a finger's menu): the next drag draws a rectangle and selects what is in it, once (`in_1281`) */
  dragSelect?: boolean;
  box: { x0: number; y0: number; x: number; y: number; shift: boolean; remove?: boolean; shape?: PickShape; path?: [number, number][]; radius?: number } | null;
  /** how an area select is set up: its shape, whether it reaches through, what it takes (the select tool's bar) */
  pick?: PickSet;
  /** the surface clearance tool is open (`dec_clearance_tool`) */
  fitting: FitState | null;
  /** the list open from the ⋯ menu (`in_132`) */
  panel: "bodies" | "history" | "sketches" | "groups" | "parameters" | "constraints" | "measure" | "fits" | null;
  /** a repeat being set up: it goes on until Apply or Cancel, and you can work in the world meanwhile (`in_141`) */
  repeat: Repeat | null;
  /** independent copies of a repeat just applied: made in the kernel, where the body is exported (`in_2685`) */
  freezeRepeat: { ids: string[]; places: Placement[]; label: string } | null;
  /** the gap being typed for the alignment just applied, as text (`dec_body_alignment` section 4 rule 6; `in_2689`, `multi-typed-number-after-align-pushes-faces`); absent while none is */
  alignGap?: string;
  /** the texts of the number boxes (`typedTexts`) as the last key typed into one left them: while they are still that, a number is being typed by the keys (`numberTyping`); a drag or a box that sets a number ends it */
  keying?: string;
  /** An item the page itself opens (a window of its own: Material, Path repeat), chosen by the selection it waited for: the page runs it as the ring's pick does (`in_3176`). */
  pageRun?: string;
  /** Make independent was chosen (from the ring, or by the click it waited for): the page, which holds the kernel, makes the copies (`in_2686`; `in_2689`, `multi-make-independent-flow`) */
  makeIndependent?: boolean;
  /** the last "select similar": the parts it began from, the rules in force, and what it selected (the chip shows only while the selection is still that) */
  similar: { base: Ref[]; rules: SimilarRule[]; refs: Ref[]; noun: string } | null;
  /** where the keyboard is in the operation bar (`in_664`, `in_670`): the place among its options, and which options these were (a place kept for other options is not this one's); a pointer choice forgets it */
  optionAt: { index: number; sig: string } | null;
  /** the history cursor when the operation that is open began: Esc cancels back to it (`in_244`) */
  opBase: number | null;
  /** the sketching tool a figure was just finished with: a click on a vertex right after starts the next figure from it, any other click drops it (`in_150`) */
  resume: ToolKind | null;
  /** the drawing tool being used (null = normal selection) */
  tool: Tool | null;
  /** the operation being set up (extrude, round, bevel, move, rotate, scale, dimension, edit) */
  op: Op | null;
  /** the relation whose badge is open: the other parts it ties show in amber */
  focus: string | null;
  /** the relation whose badge the pointer is over: its parts show in amber while it is there, beside the click that opens it (`in_1889`) */
  hoverMark: string | null;
  /** the parts of a sketch that were just drawn or moved, and when: what they are close to is offered for a short time, selected or not (`in_1917`) */
  recent: { refs: Ref[]; at: number; /** the constraints the snaps of that click or drag are paired with (`in_1926`) */ snaps?: { kind: string; parts: Ref[] }[] } | null;
  /** The sketch mode an operation ended when it began (`in_1938`): Esc on that operation, with nothing made, puts it back. */
  sketchBack: AppState["sketchOn"];
  /** What the snaps of the click or the drag going on are paired with (`in_1926`, `snapmap.ts`): kept while it happens, handed to `recent` when the model changes, then emptied. */
  snapped: { kind: string; parts: Ref[] }[];
  /** the snaps a face being pulled or a body being dragged holds now (`in_2018`, `bodysnap.ts`): their faces are amber, and the mates they are paired with are offered when the drag ends */
  bodySnap: BodySnap[];
  /**
   * The snaps a drag held when it ended, while the model's answer for its step has not come (the kernel on its own thread, `kernel-async.ts`): the parts the scene has are then those from before the drag, where
   * the dragged face is not yet at what it snapped to, so they are settled (offered, and remembered as alignments, `dec_body_alignment` section 4) when the answer comes (`controller.ts` `afterTakenBack`).
   * `cursor`: the history's place with the drag's step made; a step taken back, or any other change of the model, forgets them.
   */
  snapsDue: { snaps: BodySnap[]; cursor: number } | null;
  /**
   * The alignments applied to a body that is still selected (`dec_body_alignment` section 4, `in_2662`: one bubble, two stages): each can be kept by its padlock, the second stage, where its row has a mate. Set when an
   * alignment's bubble is clicked and when a drag's snaps settle; an entry goes when its body is no longer selected, or no longer stands so (`settleAligned`). The body of a Move that is open, whose own drag
   * emptied the selection, counts as selected until that Move is closed or something else is selected. An entry whose lock is made stays (its padlock comes back if the lock is undone). Not saved, not undone: nothing is held by it.
   */
  aligned: Aligned[];
  /**
   * The Align tool was chosen with whole bodies selected (`dec_body_alignment` section 4, "by the tool"): the rows between whole bodies (sides level, middle to middle, down to the ground, equal gaps) stand as
   * bubbles by the last body, and stay after one is applied so the next can be (level along X, then along Y). It goes when the selection changes, at Esc, or when something else is chosen. Not saved, not undone.
   */
  alignBodies: boolean;
  /** The "⋯" of the offers was pressed (`in_1926`): everything that fits the selection is offered, until the selection changes. */
  offersAll: boolean;
  /** how far the bubble of a length (a constraint's id, or `measure`) was dragged from where it stands by itself, in pixels across and down the screen (`in_1910`): its dashed arrow goes with it. Not saved, not undone. */
  bubbleShift: Record<string, [number, number]>;
  /** a step was just made from a sketch, which put the sketch away (`in_1997`, `in_1998`): said every time, with a Show button, and the sketch's lines (`pairs`, as they stood) fade out from `at`.
   *  The notice stays until `said` + a few seconds; `said` is null while the operation that made the step is still open. */
  /** the bar's note about a body and its sketch: made after an extrusion and after Link or Unlink, with the button that does the other (`dec_sketch_body_link`, `in_2862`) */
  /** what was canceled last and can be had back with Undo (`dec_cancel_undo`) */
  canceled: Canceled | null;
  linkNote: { step: string; text: string; to: "link" | "unlink"; /** when it was first shown: it goes a while after */ said?: number } | null;
  /** what the Hide button of the bottom line just hid (bodies, or a sketch): its place stays in the line as a Show button until something else is selected or an operation begins (`in_2967`) */
  justHid: { bodies?: readonly Ref[]; sketch?: string } | null;
  /** sketch mode has just ended: the note with "Edit sketch" (`in_3576`) */
  sketchEnded: { sketch: string; said: number; centre: Vec3 | null } | null;
  /** holes just cut with no fastener in them, offered one while nothing else is done: the step, and the point of the history it was cut at */
  screwOffer: { step: string; at: number; label: string } | null;
  sketchHid: { /** null, with `after`: the person hid it themselves (not from the History list) */ step: string | null; sketch: string; after: string | null; said: number | null; /** the middle of the sketch's lines, where the notice comes from */ centre: Vec3 | null } | null;
  /** the step (an extrusion) whose hidden sketch is shown from the history list (`in_228`) */
  showSketch: string | null;
  /** the rows of the History list whose thing was just changed without a row being added (a sketch drawn in or resized, a step's number): they flash for a moment (`in_2014`) */
  rowFlash: { ids: string[]; at: number } | null;
  /** a step the kernel could not make was taken back when its answer came (`in_2031`): why, kept on the page until something is made, Esc, or `settings.view.tookBackMs`; the message line alone was cleared by the next click, a third of a second later in the human's model_29 */
  tookBack?: { why: string; at: number } | null;
  /** when a row of a list was last chosen (`in_2022`): for a moment what it selects is drawn through the bodies in front of it, so it is found */
  through: number | null;
  /** the sketch a chosen row shows while it is chosen (a step's id, as `showSketch`), and the step whose row is chosen (`in_2007`): neither changes an eye */
  peekSketch: string | null;
  stepSel: string | null;
  /** the row of the History, Bodies or Sketches list under the pointer: its sketch or body is lit in the view while it is (`in_3179`); read only while one of those lists is open */
  panelHover: string | null;
  /** the sketch whose name or name's icons in the view are under the pointer: all its parts are lit */
  nameHover: string | null;
  /** a step was opened again with its pencil at an earlier point of the history (`in_2006`): when its operation is closed the model goes back to the end */
  stepBack: boolean;
  /** the step whose cross was pressed while later steps use what it made: the same cross again takes it out (`in_2006`) */
  deleteAsk: string | null;
  /** the step whose numbers are open in the History (`dec_history_navigation`) */
  stepEdit: string | null;
  /** a double click turns the view to the plane, but only once the window for a third click has passed: a triple click selects the object and leaves the view alone */
  /** what the view turns about while an arrow key is held: chosen as a drag of the view chooses it, when the turn begins, and kept until the next begins (`in_2703`) */
  turnPivot?: Vec3;
  /** a drag in progress: of the camera, or of a helper handle (`gizmo.ts`) */
  drag: { camera: true; /** what the view turns about for this drag (`in_291`) */ pivot?: Vec3 } | { handle: Drag; /** the ring of a revolve: the angle it had last and the total turned so far, so the turn goes on past one turn (`dec_spiral_extrude`) */ turned?: { last: number; total: number }; /** a pane dragged (`in_1181`): where the mover's middle was, and the operation that was open before (a body moved by it stays a mover) */ pane?: { centre: Vec3; keep?: Op }; /** the axes held before a pane took its two for the drag: put back when it is let go */ paneLock?: (0 | 1 | 2)[]; /** an arrow of the mirror dragged: which axis, and where its plane stood when the drag began (`in_437`) */ mir?: { k: 0 | 1 | 2; from: number }; /** the mover's sphere dragged along an arrow: where it was, and how far the body has moved since the operation began (`in_416`) */ piv?: { centre: Vec3; offset: Vec3 }; /** a ring of the selected sphere turning the mover's axes: the axes as they were when the drag began (`in_417`) */ frameTurn?: [Vec3, Vec3, Vec3]; /** a joint's handle (`in_323`): which mate, which freedom, and how far it has been taken so far */ joint?: { mate: string; kind: "turn" | "slide" | "slide2"; amount: number; /** the hard bodies it is against (`in_480`) */ hit?: Ref[] }; /** the operation's value when the drag began (the drag adds to it) */ base: number; /** the handle sets the numbers of the repeat being set up */ repeat?: true } | { corner: Ref; base: Session } | { /** a point of a spline taken hold of (`dec_spline_and_cams`): which line, which of its points, and the session as it was when the drag began */ knot: { line: Ref; index: number }; base: Session } | { /** a whole straight line dragged across its plane: where the pointer was on the plane when it began */ line: Ref; base: Session; from: Vec3 } | { /** the edge of a circle dragged to change its size (`in_290`) */ rim: Ref; base: Session } | { /** a selected body dragged free (`in_291`): where the pointer was on the plane through its middle facing the camera when it began */ body: Ref; from: Vec3; centre: Vec3; /** with two axes held the drag is in their plane: `from` was taken in it by the first move (`in_1207`) */ planar?: true; /** the move or turn that was open (its turned axes and its place): it stays open after the drag, `in_418` */ keep?: Op } | null;
  /** the world plane that is on (`in_190`): it has the grid, is the one the pointer finds on empty space and the one a tool draws on; the little panes beside the axes and the X Y Z buttons change it */
  world: "XY" | "XZ" | "YZ";
  /** the axes and the little panes put away with the orb at their junction (`in_463`) */
  /** the exploded view (`dec_feature_assembly_aids`, `in_2704`): how far apart the bodies are drawn (0: as they are, up to `settings.assembly.explodeMax`), or null when it is off. A state of the view: the model is not changed */
  exploded: number | null;
  /** the exploded view just opened, its bodies still on their way out: when it began (-1: at the next frame) and how much of the way they are (0 to 1) */
  explodeIn: { t0: number; k: number } | null;
  /** the exploded view just closed, its bodies still on their way back: how they stood (`from`: the part of the way out they had got) and how far the way back is (0 to 1). Only the picture: the view is already closed */
  explodeOut: { amount: number; moves: ExplodeKept["moves"]; from: number; t0: number; k: number } | null;
  /** the Part cutter (`dec_part_cutter`): the lines drawn with it, and whether the Line tool's first point is the one it put there */
  partCut?: { /** the pen draws the lines of a traced trim, not a cut (`dec_traced_trim`) */ trim?: true; /** the one sketch everything of this cut is drawn in */ id: string; /** the cut was opened again: the model as it was, for giving up */ editing?: Session | null; /** where the cut's icon stands while the pointer is on its surface */ mark?: Vec3 | null; /** Split part made the lines: the body, and the largest piece they were made for */ auto?: { body: string; max: number; /** the joint put between the pieces when they are kept */ joint?: ConnectKind | null; /** asked for in a cut already being made: the cut as it was, which the automatic lines are added to */ before?: { session: Session; lines: Ref[] }; /** the lines the size made: another size takes these away and no others */ made?: Ref[] } | null; lines: Ref[]; /** the pen was last taken up when this many were drawn */ from: number; preset: boolean; /** the tool is put down for a drag of a dot, and taken back after */ rearm?: boolean; /** the cut is shown drawn apart and not yet kept: what to go back to */ /** the picked sheet being dragged by a handle: where it began */ grab?: { drag: Drag; base: Session; lines: Ref[]; centre: Vec3 }; /** the lines of the cut planes left out */ off?: Ref[]; /** a first point put on a surface with no flat plane, waiting for the next */ surf?: { at: Vec3; n: Vec3 } | null; /** the way over the surface to the pointer */ way?: Vec3[] | null; /** the cut plane picked, and the one the pointer is on (each named by its first line) */ picked?: Ref | null; over?: Ref | null; preview?: { session: Session; /** the cut as it is kept when applied */ applied: Session; kept: ExplodeKept | null; /** Split part: the joints shown on the pieces, to be made on the cut as it is kept */ joints?: Command[] } | null } | null;
  /** how the exploded view was left: the slider and what was dragged, written in the project file; null while nothing has been changed in one */
  explodeKept: ExplodeKept | null;
  /** the joints still to be put between the pieces of the cut just kept, once the kernel has made them */
  jointsDue?: { step: string; kind: ConnectKind; /** they are made on the pieces of the preview, not yet kept */ shown?: boolean; /** the joints as last tried, from the model without them, and how many did not fit */ trial?: { base: Session; commands: Command[]; left: number } } | null;
  /** the bodies picked in the exploded view (Shift picks several): lit where they are drawn, and nothing is offered for them (they are not the selection) */
  explodePicks: readonly Ref[];
  /** a press in the exploded view that is being dragged by a handle: the drag, each picked body's dragged place when it began and the handles' middle then */
  explodeDrag: { handle: Drag; from: Record<Ref, Vec3>; centre: Vec3; /** all the moves when it began, for undo */ before: Moves } | null;
  /** what Undo and Redo step through in the exploded view: the moves of the bodies as they were, since it was opened */
  explodeSteps: { back: Moves[]; forth: Moves[] };
  /** the bodies Isolate hid (`dec_feature_assembly_aids`): the ones Exit isolate shows again; empty when nothing is isolated */
  isolated: readonly Ref[];
  worldHidden: boolean;
  /** an operation chosen from the menu with what it needs not selected (`in_464`): it waits for what is clicked next; the operations that take several things (a loft, a sweep) wait for Enter or the pulsing button */
  picking: { kind: OpKind; /** what it still needs, as `startOp` says it ("select a closed figure first"): shown in its bubble (`in_951`) */ why?: string } | null;
  /** a dimmed item of the menu that was pressed (`in_951`): it waits for what it needs to be selected, helping with what to select, and runs by itself when it can; Esc gives it up */
  awaiting: { id: string; label: string; icon: string; why: string; /** it needs several things: each click adds to the selection, as Shift does (`in_1333`) */ many?: true; /** a constraint of the ring that waits (`c:`): it takes its parts by clicks one after another, each click adding to the selection (`in_2691`, question 6 a) */ adds?: true; /** it is finished with Enter or the pulsing button, not by what is selected (Subtract, asking which bodies) */ manual?: true; /** the Project tool of an open sketch (`dec_feature_project_edges`): what is projected and what the lines are to be, chosen on the bar; finished with Enter or the pulsing button like Subtract */ project?: import("../project.ts").ProjectState; /** "Pick again" of a mate (`matepick.ts`): the sides still to be clicked, and those clicked */ mate?: { id: string; sides: readonly (0 | 1)[]; picks: Partial<Record<0 | 1, Ref>>; /** the list that was open, put away while the model is clicked */ panel: AppState["panel"] }; /** Align (`dec_body_alignment`): it takes two parts by its own clicks, the part that moves and then where it goes, and is finished by the second; `mover`: the first, once it is clicked */ align?: { mover: Ref | null } } | null;
  /** a gear assembly model being made a part at a time (`dec_gear_models`): the next part is made when the kernel has answered for the one before */
  building: Building | null;
  /** looking straight at a plane is a little hard to leave (`in_193`): the drag so far, in pixels, that has been kept from the camera; past `settings.view.leaveStraightPx` the view turns, and goes smoothly into perspective */
  orthoDebt: number;
  /** the focus is in a number box of an operation's bubble (`in_2402`): the line a pull measures is drawn only then (or while a handle is dragged, or a number is typed) */
  fieldFocus: boolean;
  /** when the perspective began to come in after leaving a straight view (-1: at the next frame), null when it is all in */
  mixT0: number | null;
  /** the perspective that was in the view when it began to come back (`in_471`): it goes from this to all of it */
  mixBase: number;
  /** the little pane under the pointer (it lights up) */
  paneHover: "XY" | "XZ" | "YZ" | null;
  /** the helper handle under the pointer */
  gizmoHover: string | null;
  /** a command was refused because it could not be done without breaking constraints: they flash red and fade, and the one that tried shakes (`in_120`) */
  flash: { culprits: string[]; victims: string[]; parts?: string[]; soften?: string[]; /** constraints that already held: they flash green */ green?: string[]; /** constraints that went with a deleted part: their bubbles pop and the parts that stayed flash red (`in_1168`) */ popped?: string[]; ghosts?: Annotation[]; retry?: Command; /** the refused move made of the body and all that is mated to it (`session.ts` `conflict.together`) */ together?: Command; /** the refused dimension as a read-only one (`session.ts` `conflict.readOnly`) */ readOnly?: Command; /** red only, no button (`session.ts` `conflict.implied`) */ implied?: true; at: number } | null;
}
export interface Env { w: number; h: number; now: number }

export const pickOf = (s: Pick<AppState, "pick">): PickSet => s.pick ?? PICK_USUAL;
export const createState = (session: Session): AppState => ({ canceled: null, repick: null, justHid: null, exploded: null, explodeIn: null, explodeOut: null, explodeKept: null, explodePicks: [], explodeSteps: { back: [], forth: [] }, explodeDrag: null, isolated: [], fieldFocus: false, through: null, bodySnap: [], snapsDue: null, aligned: [], alignBodies: false, sketchHid: null, sketchEnded: null, screwOffer: null, linkNote: null, rowFlash: null, peekSketch: null, stepSel: null, panelHover: null, nameHover: null, stepBack: false, deleteAsk: null, hoverMark: null, grab: null, recent: null, snapped: [], offersAll: false, sketchBack: null, bubbleShift: {}, sketchOn: null, awaiting: null, building: null, motion: null, stepEdit: null, similar: null, optionAt: null, opBase: null, session, cam: homeCamera(), anim: null, spread: null, hoverPoint: null, menu: null, box: null, showAllConstraints: false, showCuts: settings.display.cuts, bodyConstraints: [], consFor: null, keys: { shift: false, ctrl: false }, preview: null, handleSel: null, tape: false, wireframe: false, triangles: false, moverSphere: false, orbPinned: false, orbRef: null, moverWas: null, moverPose: null, orbMovedAt: null, orbUsedAt: null, hideApplied: false, clipboard: null, worldHidden: !settings.display.axes, picking: null, lastSeen: null, lockAxes: [], cut: null, dragHint: null, panel: null, fitting: null, repeat: null, freezeRepeat: null, resume: null, tool: null, op: null, focus: null, showSketch: null, drag: null, world: "XY", orthoDebt: 0, mixT0: null, mixBase: 0.03, paneHover: null, gizmoHover: null, flash: null });

/**
 * The plane a figure is being drawn on while the view is straight at it (`in_194`): the tool's plane, else (a tool armed, nothing placed yet) the one plane selected that faces the camera.
 * What lies between the camera and it must not take the drawing, so it is not picked and the body goes see-through.
 */
export function sketchPlaneOf(s: AppState): Plane | null {
  if (!s.tool || !s.cam.straight) return null;
  const get = lookup(sceneOf(s.session));
  if (s.tool.plane) { const p = get(s.tool.plane); return p?.kind === "plane" ? p : null; }
  const planes = [...new Map(selectionOf(s.session).flatMap((r) => { const p = planeOf(get, r); return p ? [[p.ref, p] as const] : []; })).values()];
  return planes.length === 1 && sideOf(s.cam, normalOfPlane(planes[0]!)) !== 0 ? planes[0]! : null;
}

/** A drawn part that belongs to another sketch than the one open (`in_2816`); false when no sketch is open. A new sketch with nothing drawn yet has no id: every sketch is then another. */
export function foreignPart(s: AppState, sc: Scene, ref: Ref): boolean {
  if (!s.sketchOn) return false;
  const k = sketchIdOf(sc, ref);
  return !!k && k !== (s.sketchOn.edit?.id ?? s.session.sketchNow?.id ?? null);
}
/** While a sketch is open, what is selected is wholly of other sketches (`in_2816`): it is only offered "Edit [name]"; no bubbles, arrows, drags or deletes. One own part among them (a reference being made) keeps everything as it is. */
export function foreignSelection(s: AppState, sel: readonly Ref[] = selectionOf(s.session)): boolean {
  if (!s.sketchOn || !sel.length) return false;
  const sc = sceneOf(s.session);
  return sel.every((r) => sc.parts[r]?.origin === "drawn" && foreignPart(s, sc, r));
}
/**
 * The plane whose far side is the sketch (`in_2146`): while a sketch is open, the plane it is on, from any view and with or without a tool (what lies between the camera and the plane takes no click, so what is drawn there can be pointed
 * at through a body); else the plane of the tool in a straight view, as `sketchPlaneOf` has it.
 */
/** The side of the plane the eye is on, whatever the view: +1 or -1. */
function eyeSide(c: Camera, n: Vec3): 1 | -1 { return dot(offsetOf(c), n) >= 0 ? 1 : -1; }
export function pickPlaneOf(s: AppState): Plane | null {
  if (s.sketchOn) {
    const p = planeOf(lookup(sceneOf(s.session)), s.sketchOn.ref);
    if (p) return p; // (from any view, not only a straight one: `sideOf` is 0 unless the view is straight at the plane, which left the sketch not picked or shown through in every turned view, `in_2152`)
  }
  return sketchPlaneOf(s);
}

export const pickOpts = (s?: AppState) => {
  const behind = s ? pickPlaneOf(s) : null;
  // the middle point drawn on a selected curved edge of the body can be picked: it is the middle point of the sketch behind the edge (`in_214`)
  const centres = s && (s.tool || s.sketchOn) ? selectionOf(s.session).flatMap((r) => { const e = sketchOfEdge(sceneOf(s.session), r); return e?.centre && e.centreRef ? [{ at: e.centre, ref: e.centreRef }] : []; }) : [];
  return { ...(s && (s.tool || s.sketchOn) ? { prefer: "drawn" as const } : {}), ...(centres.length ? { centres } : {}), pointTol: settings.pick.pointPx, lineTol: settings.pick.linePx, ...(s && !s.tool && !s.awaiting ? { discFirst: true } : {}) /* (a click that selects: inside a small circle its disc is first, `in_2691`, question 7 b; not while a tool places points or a constraint waits for a middle point) */, ...(s ? { world: worldRef(s.world) } : {}), ...(s?.op?.kind === "revolve" ? { axes: true } : {}), ...(s && cutsNow(s).length ? { clips: cutsNow(s).map((c) => ({ at: c.centre, n: c.n, ...(c.bodies ? { bodies: c.bodies } : {}) })) } : {}), ...(s && newFaces(s).length ? { unclipped: new Set(newFaces(s)) } : {}), ...(behind && s ? { inFront: { at: behind.at, n: normalOfPlane(behind), side: eyeSide(s.cam, normalOfPlane(behind)) } } : {}) };
};
export const withSession = (s: AppState, session: Session): AppState => ({ ...s, session });
/**
 * A camera animation is given up (the view is taken by something else: the keys, the mouse). A change of the view in between a perspective and a straight one is not left half done: the picture
 * that was part way to a straight view goes back to the perspective, smoothly from where it is (`in_471`), never staying with a narrowed lens.
 */
export const stop = (s: AppState): AppState => {
  if (!s.anim) return s;
  const m = mixOf(s.cam);
  return !s.cam.straight && m < 1 && s.mixT0 === null ? { ...s, anim: null, mixT0: -1, mixBase: Math.max(0.03, m) } : { ...s, anim: null };
};
export const surfacePoint = (pv: { ray?: { o: Vec3; d: Vec3 } }, t: number): Vec3 | null => (pv.ray ? add(pv.ray.o, scale(pv.ray.d, t)) : null);

/** Look straight at a plane: alternating front and back (X Y Z N), or from the side you are on (a double click). */
export const planeView = (cam: Camera, pl: Plane, alternate: boolean): Camera => {
  const n = normalOfPlane(pl);
  if (alternate) return lookAlternating(cam, n, pl.u);
  return lookStraight(cam, n, pl.u, dot(offsetOf(cam), n) >= 0 ? 1 : -1);
};
/** Whether the view is already this one: nothing to turn to. */
const sameView = (a: Camera, b: Camera): boolean => a.straight === b.straight && mixOf(a) === mixOf(b) && Math.abs(shortest(a.azimuth, b.azimuth)) < 1e-9 && Math.abs(a.elevation - b.elevation) < 1e-9 && Math.abs(a.distance - b.distance) < 1e-9 && a.target.every((v, i) => Math.abs(v - b.target[i]!) < 1e-9);
/**
 * The view turns to `to`. Not when it is there already (`in_1906`): a turn between two straight views is drawn in perspective on the way (`blend`), so a turn to the view that is already up showed the
 * perspective for the length of a turn and went back: a flash out of the straight view (a sketch tool taken with an edge of a body's sketch selected did it).
 */
export const animateTo = (s: AppState, to: Camera, now: number): AppState => (!s.anim && sameView(s.cam, to) ? s : { ...s, anim: { from: s.cam, to, t0: now } });
