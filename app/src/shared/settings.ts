// Every behavioural and look value lives here (`prin_variable_over_hardcoded`); the colours and the sizes of the interface (its type, corners, edges, gaps and layers) are in `shared/style.ts`, the one place for them (`dec_feature_dark_theme`, `in_2704`), and are named from here. The tuned values are the human's: copied from the prototype's settings, not changed.
import { C, HEX, UNIT, V } from "./style.ts";
/**
 * Which constraints a snap or a hint taken while drawing or dragging makes by itself (`dec_auto_constraint_toggles`, `in_2693`, `in_2694`): one switch for each kind that is offered, ALL OFF by default, so the
 * default stays what `dec_hints_place_only` says (`in_1329`, `in_2691`): a snap only places and its constraint is offered as an amber bubble. A kind switched on in Settings is made at once in place of the offer.
 * `origin`: a figure started exactly on the origin is fixed to it; `coincident`: a corner dragged onto another corner is joined to it; the next ten are the kinds of the hints (`Hint`, `snapmap.ts`).
 * `sameHeight`, `sameAcross`: a point put on the dashed guide level or upright with another point is kept there (`in_2706`: "yes add the two toggles"; `GUIDE_SNAPS`, `snapmap.ts`).
 */
const autoConstraints = { origin: false, coincident: false, onLine: false, onCircle: false, midpoint: false, concentric: false, horizontal: false, vertical: false, parallel: false, perpendicular: false, tangent: false, equalLength: false, sameHeight: false, sameAcross: false };
export type AutoKind = keyof typeof autoConstraints;
/** The two kinds of the guides (`in_2706`). They came after the one switch `hintConstraints` and a stored plain yes, which stood for the kinds before them: neither turns these on, so they stay off unless the person sets them. */
export const AUTO_GUIDE_KINDS: readonly AutoKind[] = ["sameHeight", "sameAcross"];
const autoBefore = (Object.keys(autoConstraints) as AutoKind[]).filter((k) => !AUTO_GUIDE_KINDS.includes(k));
/** Where a help request goes (`dec_feedback_and_friction` point 5). Neither is set until the owner gives them: `endpoint` is a server that takes the bundle (a POST of JSON); `email` is the address of the person who answers, for the mail that is made when there is no endpoint. With neither, the bundle is only saved as a file. */
const support = { endpoint: "", email: "", /** where the kept usage events are posted (`platform/usage-send.ts`); empty: they are only kept in the browser */ usageEndpoint: "" };
export const settings = {
  support,
  /**
   * The detailed display (`dec_detailed_display`, `in_2692`, `in_2694`): ONE switch, off by default, that changes only what is drawn and never what a click, a key or a number does. On, an open sketch shows all its
   * locked dimensions with their witness lines and all its constraint marks (`frame.ts`, `annotations.ts`), its state stands beside its name on the bar and its lines are coloured by it (`theme.sketch.underDefined`),
   * and a History row carries its amount and names a cut as a cut (`panels.ts`). Off: the simple display, as it was (`in_2691` question 3 b). Set in Settings and in the View part of the right-click menu; kept.
   */
  /** The colours the person made with the colour chooser, the latest first (`dec_body_colours`): they come back as a ring of their own. At most 14: a ring has fifteen places (`in_2106`) and one is the button that makes a new one. Kept on this computer by the page, not in a file. */
  colours: { recent: [] as string[], max: 14 },
  display: { detailed: false, /** the tools of every cut drawn as ghost bodies (`dec_cut_tools`) */ cuts: false, /** a new or opened project shows the world axes and planes */ axes: true },
  /**
   * The Fastener tool (`dec_feature_fastener_tool`, `in_2704`). `spacing`, `inset`, `rowGap`: what the boxes of a row of holes start at, mm (shown in the number system in use). `snapPx`: how near, on the page, the one fastener placed by a click
   * comes to a snap before it is drawn to it while it is dragged. `parallelSin`: two lines its distances are measured from are too nearly parallel to fix a place when the sine of the angle between them is under this (about 11 degrees).
   */
  fastener: { spacing: 30, inset: 10, rowGap: 8, snapPx: 10, parallelSin: 0.2 },
  connect: { /** a new lip's width and height as shares of the thinnest wall of the rim (`dec_connect_tool`; the shares are the AI's) */ widthOfWall: 0.5, heightOfWall: 0.75, /** the room left between the two sides, mm */ gapMm: 0.2, /** the least and most a new connector is sized, mm */ minMm: 0.6, maxMm: 5 },
  preview: { /** a pull or push is drawn from the kernel's answers alone, as a second pull of a face always was: no tool worked out in the page and no region (`in_2550`: to be tried as the way it is; `?preview=tool` in the address gives the other way back) */ kernelOnly: true, /** between the kernel's answers the face being pulled is carried to where the arrow is (`carried` in `frame.ts`) */ /** the body of the last kernel answer fades out over the new one for this long while a face is pulled (`in_2554`), ms; 0: none */ fadeMs: 400, /** the body's dark lines fade out while the arrow of a pull is dragged and come back when it is let go (`in_2559`), ms for the whole way */ linesMs: 180, /** the lit face of a pull: "answer", the face and its round as the kernel's last answer has them, moved with the arrow (`in_2553`); "original", the face as it was before the pull, its shape kept (`in_2558`, tried and turned down by `in_2559`) */ sheet: "answer" as "original" | "answer", carry: false /* (off, `in_2553`: on a fast pull the face stood apart from the round beside it; the lit face is a sheet of its own that goes with the arrow instead, `litFace`) */ },
  /** The speed check (`dec_speed_check`): the last `frames` frames drawn, slow when the middle one took `slowMs` or longer (20 a second or fewer). */
  speed: { frames: 40, slowMs: 50, ignoreAboveMs: 2000, warmupMs: 15000 },
  // what the Automatic picture quality judges by: it gives up beauty sooner than the speed check offers help (`dec_look_controls`)
  autoSpeed: { frames: 20, slowMs: 33, ignoreAboveMs: 2000, warmupMs: 3000 },
  view: { /** where the key light stands round the view, degrees from the right, anticlockwise; null: the usual place, up and to the left */ lightTurnDeg: null as number | null, /** how high it stands, degrees towards the eye: 90 is from straight ahead, 0 grazes the surfaces, less is from behind; null: the usual */ lightUpDeg: null as number | null, /** the main light's strength, times the usual */ lightBright: 1, /** the soft light from all round, which fills the shadows, times the usual */ lightSoft: 1, /** every body drawn this matte (0) or glossy (1), whatever each has; null: each its own */ allGloss: null as number | null, /** how sharply and richly the picture is drawn: 3 full, 0 fastest, or chosen by how fast it draws (`dec_look_controls`) */ quality: "auto" as number | "auto", /** the step `auto` stands at now */ autoQuality: 3, /** Automatic still draws the fade of a changed body */ autoEffects: true as boolean, /** lighter graphics for a computer with little power (`dec_settings_more`, `in_3034`): the picture is drawn at one pixel to a screen pixel, never more */ lightGraphics: false, /** a body without the clear coat and the reflection of the studio: a cheaper surface to draw (`in_3036`) */ plainSurfaces: false, /** what a chosen row is about, smaller than this on the page, is too small to be seen: the camera comes to it (`in_2009`), px */ bringMinPx: 36, /** how long what a row of a list selects is drawn through the bodies in front of it (`in_2022`), ms */ throughMs: 1400, /** how long the reason a step was taken back stays on the page (`in_2031`), ms */ tookBackMs: 15000, /** the part of that time it is at full strength before it fades out (`in_2027`) */ throughHold: 0.3,
    fovDeg: 35,
    homeAzimuth: Math.PI / 4, // radians around Z (0 = looking from +X); PI/4 = from the +X +Y corner (`in_069`)
    homeElevation: 0.5, // radians above the XY plane
    homeDistance: 120, // mm from the target
    orbitRadPerPx: 0.006,
    zoomPerWheel: 0.003,
    minDistance: 0.3, // (a very small part can be zoomed on: `in_153`)
    minSurfaceMm: 0.3, // zooming in toward a surface under the cursor stops when it is this close to the camera (it must not go through it: `in_151`)
    maxDistance: 5000,
    transitionMs: 450, // camera move to a plane's normal view
    explodeMs: 1500, // how long the bodies take to come apart when the exploded view is opened: slow enough to follow each one
    leaveStraightPx: 60, // how far you have to drag to leave a straight (orthographic) view: a little hard, so it is not left by accident (`in_193`)
    perspectiveMs: 350, // and how long the perspective takes to come in then
    normalToleranceRad: 0.02,
    clickMovePx: 4, // pointer movement below this is a click, not a drag
    drawClickMovePx: 30, // and while a drawing tool is armed: a click that wanders this little is still a click (so the first point of a shape is not lost to turning the view)
    nearFactor: 0.02,
    farFactor: 120,
  },
  input: {
    boxHoldMs: 400, bounceMs: 150, // (a mouse button that lets go and is down again within this long during a drag never let go: a worn switch, or a touchpad, bounces, and the drag goes on, `in_1933`)
    // the left button held still this long (mouse): the cursor changes and a drag from there draws a selection rectangle (`in_235`)
    longPressMs: 450, touchSlopPx: 10, drawTouchSlopPx: 22, // touch: a press this long without moving is a right click; a finger must move this far to drag
    multiTapPx: 28, multiTapMs: 550, // taps this close in space and time count as a double or triple tap (`in_078`)
    multiClickPx: 6, multiClickMs: 400, // clicks this close count as a double or triple click (`in_070`)
    // a row of the History list dragged to another place (`dec_feature_history_rows`, `in_2705`): a press that moves this far is a drag, less is still a click (a finger holds still for `longPressMs` first, within `touchSlopPx`);
    // held within `rowDragEdgePx` of the top or the bottom of the list, the list scrolls on by `rowDragScrollPx` every `rowDragScrollMs`
    rowDragPx: 5, rowDragEdgePx: 24, rowDragScrollPx: 12, rowDragScrollMs: 50,
    flyEaseSec: 0.15, // game mode: how long the keys take to bring the view up to speed and to rest (`in_302`)
    flyLookSec: 0.06, // and how long the pointer's movement is let out over, so the turning is smooth
    flyLookScale: 0.25, // game mode: how much of the mouse's movement turns the view (`in_304`: less sensitive; `in_386`: less again)
    fineGain: 0.6, fineFadePx: 6, // the smallest mouse movements turn the view by this much of what they would, rising to all of it as the movement grows over about this many pixels (`in_420`)
    flySpeed: 0.45, // game mode: view distances per second at full speed
    keyRepeatGapMs: 1500, // a flying key still down when game mode ends is not a press of what it is outside game mode (D: Dimension, `in_2702`) while the keyboard's repeats of it keep arriving within this long of each other; the longest wait before a first repeat is about a second
    spaceFly: "hold" as "hold" | "toggle", // how Space begins and ends game mode (`dec_game_mode_hold_space`, `in_2696`, `in_2698`): "hold", it is on while Space is down and over when it is let go; "toggle", Space pressed and let go switches it on, and again off, as it was (`in_383`). A choice in Settings
    arrowTurnGameRadPerSec: 0.35, // the same in game mode, where the view turns about the eye and 1 radian a second was far too quick (`in_2768`)
    arrowPanPxPerSec: 600, // Alt (Option) held with the arrow keys pans the view: how fast at full speed, pixels a second (eased up and down as the arrows' turn is; the model moves the way the arrow points, as a drag would)
    arrowTurnRadPerSec: 1, // the arrow keys held: how fast the view turns at full speed, radians a second; they come up to it and back to rest over `flyEaseSec`, as the flying keys do, so a tap of about 80 ms is still the 0.08 rad nudge one press was (`in_2672`, `in_2697`, `in_2698`)
    trackpadPanScale: 1, // how much of a trackpad's two-finger scroll the view pans by: 1 follows the fingers, which is the default (`in_2691` question 29, `in_2689`, `laptop-trackpad-pan-under-a-third-of-finger-travel`; it was 0.3, `in_300`); less than 1 is less sensitive, a choice in Settings
    middleButton: "pan" as "pan" | "orbit", // what a drag with the middle button does (a choice in Settings, `in_2691` question 26, `sw-view-habits-do-nothing-or-something-else`): "orbit" is the way of SolidWorks, where Ctrl with it pans (Fusion's and Onshape's middle drag pans; checked 2026-12-13, `dec_first_setup_presets`)
    wheelReversed: false, // a wheel notch forward zooms in; reversed, it zooms out, as in SolidWorks (a choice in Settings, `in_2691` question 26). A pinch is not turned round.
    scrollMode: "auto" as "auto" | "pan" | "zoom", // what a scroll does: auto = a trackpad's two-finger scroll pans and a wheel zooms (a pinch always zooms) (`in_079`)
    zoomToCursor: true, // zoom at the point under the cursor, in and out; with no surface there, the point of the pointer's line at the depth of the model (`in_2761`)
    maxZoomFactorPerSecond: 5, // one gesture can never zoom faster than this
    pinchZoomPerWheel: 0.01, // a trackpad pinch (a wheel event with ctrl held) is more sensitive than a wheel notch
    scrollNotchMs: 160, // a scroll gesture keeps its kind while its events keep arriving within this
    familyNameMax: 40, // the longest name of a key binding family the person saves, in letters (`dec_key_binding_families`, `in_2707`): it stands on a button of the Settings page
    keys: {
      // the usual CAD letters (`in_2661`): R rectangle, C circle, L line, E extrude, F fillet / chamfer, M move, D dimension (`in_2702`); rotate, scale and the views have no usual letter, so they have none until the person sets one in Settings
      undo: ["mod+z"], redo: ["mod+shift+z", "mod+y"],
      cancel: ["escape"], save: ["mod+s"], open: ["mod+o"], delete: ["delete", "backspace"], group: ["mod+g"], copy: ["mod+c"], paste: ["mod+v"], ungroup: ["mod+shift+g"],
      duplicate: ["mod+d"], selectAll: ["mod+a"], // (a copy beside the thing in one key, and every body selected: both were silent, `in_2691` question 17, `in_2689`, `print-direct-drag-habits-do-nothing`, `multi-bodies-list-no-multi-select`, `in_1950`)
      toolRect: ["r"], toolCircle: ["c"], toolLine: ["l"], extrude: ["e"], edge: ["f"], move: ["m"],
      dimension: ["d"], // (`in_2702`: "Yes lets allow D for dimension when space bar isnt being held down". D is Fly right's too: a flying key acts only in game mode and the other action only outside it, `keymap.ts`)
      ring: ["o"], lookX: ["x"], lookY: ["y"], lookZ: ["z"], // (the ring opens from the keyboard, and the world planes have their letters, `in_2672`)
      flyForward: ["w"], flyBack: ["s"], flyLeft: ["a"], flyRight: ["d"], // (the keys that move the view in game mode, and only there: they begin nothing, and can be set in Settings as the others are, `dec_game_mode_hold_space`, `in_2698`; each may also be the key of one other action, which has it while game mode is off, `in_2702`)
      // the standard views (`in_2705`, the keys posture the owner approved: Ctrl and Shift with 1 to 7, for everyone): the digit is the key of the top row whatever Shift makes it type; alone it is a typed number. Shift is the pair
      // that always works: most browsers keep Ctrl+1 to Ctrl+8 for their tabs and do not pass them on (said in Settings, Keyboard)
      viewFront: ["mod+1", "shift+1"], viewBack: ["mod+2", "shift+2"], viewLeft: ["mod+3", "shift+3"], viewRight: ["mod+4", "shift+4"], viewTop: ["mod+5", "shift+5"], viewBottom: ["mod+6", "shift+6"], viewIsometric: ["mod+7", "shift+7"],
      fitAll: ["home"], lookN: ["n"], // (zoom to fit by the Home key, with no button, and N looks at the selection, `in_2691` questions 25 and 26, `in_2689`, `f360-typed-size-off-screen-no-fit`, `onshape-shortcuts-silent-or-different`)
    } as Record<string, string[]>,
  },
  sketch: { snapOn: true, /** drawing pulls a point to corners, level, upright and parallel (off in Settings: the point is where the pointer is, `in_2660`) */ /** the dashed arrow of a length or a diameter (`in_1889`): how far it stands off the line it measures, how far each tip stops short of what it points at, and the length of a tip, in pixels */ dimOffsetPx: 24, /** how far a press on a bubble moves before it carries the bubble, in pixels (`in_1900`) */ bubbleDragPx: 4, /** the side of the little square drawn in a square corner, px (`in_1919`) */ cornerMarkPx: 10, /** how long what a part just drawn or moved is close to stays on offer, and how long it takes to fade, ms (`in_1917`; the rebuild's `marks.stayMs` and `fadeMs`) */ recentStayMs: 4000, recentFadeMs: 700, /** a sketch a step put away fades out over this long, and the notice that says so stays this long, in ms (`in_1997`) */ hiddenFadeMs: 500, hiddenStayMs: 6000, /** a row of the History list whose thing was changed flashes this long (`in_2014`) */ rowFlashMs: 900, /** how faint the other bubbles go while one is pointed at (`in_1912`) */ bubbleDimOpacity: 0.2, /** a bubble this close to its spot has no arrow to it, px (`in_1915`) */ spotArrowMinPx: 6, /** how long a constraint on offer takes to come in, in ms (`in_1908`) */ offerFadeMs: 160, /** the most constraints offered for a selection before the "⋯" that opens the rest (`in_1926`) */ offerMax: 1, arrowGapPx: 5, arrowHeadPx: 8, /** whether a snap or a hint taken while drawing also makes its constraint (`in_1329`: no, it only places; a constraint is made when it is asked for), kind by kind (`dec_auto_constraint_toggles`) */ autoConstraints, /** the one switch these were (`in_1329`), kept as a way to set every kind it stood for at once and to ask whether they are all on (not the two guides of `in_2706`, which it never made): nothing in the app reads it */ get hintConstraints(): boolean { return autoBefore.every((k) => autoConstraints[k]); }, set hintConstraints(on: boolean) { for (const k of autoBefore) autoConstraints[k] = on; }, snapPx: 12, alignPx: 6, roundMm: 0.01, hintDeg: 4, nearFrac: 0.08 }, // (nearFrac: a corner within this fraction of a circle's radius (or of a line's length) of it, but not on it, is offered "coincident" / "on line" when the circle or line is selected, `in_244`) // (hintDeg: a line being drawn within this many degrees of level, upright, parallel, square or tangent takes it and offers the constraint) // drawing: a point within this many pixels of a corner snaps to it; free points are rounded to this so sizes read 40.00; within alignPx of the line through a corner, level or upright, a point lines up with it
  // the assembly aids of the alignment menu (`dec_feature_assembly_aids`, `in_2704`, `in_2705`)
  assembly: {
    explodeStart: 0.5, // the exploded view opens with each body this much of its distance from the middle of the assembly further out (0 is the assembly as it is)
    dragFromAmount: 0.1, // a body is not dragged while the slider is nearer the assembled end than this (what is dragged is kept for each unit of the slider's amount)
    explodeMax: 2, // the slider's far end: each body twice its distance further out
    explodeSliderPx: 220, // how wide the slider of the exploded view's bar is at most, px (it is narrower on a narrow screen: `explodeSliderVw`)
    explodeSliderVw: 30,
    barLiftPx: 60, // how far the exploded view's bar stands above the bottom of the page, px (above the bottom line, as the motion bar stands)
    axisTolMm: 0.01, // a face is on a fastener hole's axis when its own axis runs within this of it, mm
    axisTolSin: 1e-3, // and the two directions are within this of each other (the sine of the angle between them)
    mouthTolMm: 0.05, // a face is of a hole when it reaches no further than this above the hole's mouth, and the mouth is within this of the box of the face's body, mm
  },
  /**
   * The Text tool (`dec_feature_text`, `in_2703`, `in_2704`): what its question begins with (the height of a capital letter in mm and the font, by the id it is saved with), the least and the most a height may
   * be, how many characters one text may have, and how finely a curve of a letter is drawn in the picture that follows the pointer before the text is placed (pieces to a curve).
   */
  text: { height: 10, font: "dejavu-sans", minHeight: 0.5, maxHeight: 2000, maxLetters: 120, previewSteps: 6 },
  align: { /** how many alignments of two bodies' parts are offered at once as bubbles by the part moved to; the rest that fit are behind the "⋯" (`dec_body_alignment` section 4: "the best two or three", `in_2662`; the sketch's `offerMax` is its own, `in_1926`) */ offerMax: 3 },
  op: { /** the step of an arrow key and of a dragged arrow, in millimetres, when the person has set one (`in_3034`); null: the usual below */ stepMm: null as number | null, sizeStep: 0.1, distanceStep: 0.1, scaleMin: 0.001, scaleBaseFraction: 0.25 /* (in_2809 item 2) a scale below `scaleMin` (a thousandth: 100 mm becomes 0.1 mm) is refused with a notice, as zero and negatives are: a body that small is no solid to work with, and the kernel's own floor is a millionth; a pull on a ratio arrow (the diagonal ball of a scale, the axis arrows) counts how far it has gone from the pivot against the arrow's length times `scaleBaseFraction` at least, so taken close to the pivot it still starts at 1 and follows the finger, not a near-zero distance */ }, // the arrow keys change a fillet or chamfer size by sizeStep, other distances by distanceStep
  ghost: { faceOpacity: 0.28, rimPx: 1.5 }, // the face a pull is moving, shown at once where it is now: how see-through its tint is and how thick its outline (`in_1943`)
  gizmo: { steadyPxPerMmFactor: 0.5, sizeOfView: 0.11, hitPx: 12, angleStep: 0.5, opacity: 0.6, widthPx: 2.2, headScale: 0.7 }, // the helper handles: their length as a fraction of the view distance, how see-through they are, their line width, the size of their heads and balls (1 = the old size), how near the pointer must be, rotation snaps to this many degrees
  pick: { cornerBonusPx: 7, pointPx: 10, linePx: 8, fingerLinePx: 18 /* (the scissors by a tap, `in_2812`) */, edgeWidthPx: 2.4, edgeHoverWidthPx: 1.8, vertexScale: 0.0042, vertexSelectScale: 1.25, liftOfDistance: 0.004 }, // a picked line is this wide; a picked corner is a ball this big (in view distances), as in the prototype // pointing within this many pixels of a corner / a line picks it (the prototype used 10 and 6 to 8)
  sculpt: { // (`dec_sculpt`)
    size: { least: 5, most: 200, start: 40 }, // the brush's radius on the screen, px: zoomed in it is finer on the model
    over: { least: 2, most: 20, start: 6 }, // the brush's radius over its finest triangle edge: coarsest, finest and what it starts at
  },
  orb: {
    radius: 0.025, // the hover ring's radius, in view-distances (`in_075`)
    ringPx: 1.6,
    hoverOpacity: 0.14, // the disc under the pointer: more see-through than the selection fill (`in_300`)
    selectOpacity: 0.25, // (the teal fill; a touch more see-through: `in_157`)
    idleMs: 5000, // the orient mode, the pulsing orb, ends when it is not used for this long (`in_3499`)
    color: [...UNIT.teal] as [number, number, number], // THE teal: kept for use elsewhere (`in_075`)
    fillMs: 520,
    reachFactor: 1.04,
    softFactor: 2.2,
  },
  theme: {
    background: HEX.paper,
    axis: [...UNIT.axis] as [number, number, number], // charcoal, like a pencil
    sketchFillOpacity: 0.3, // a closed sketch that is neither open nor picked is filled with hatch lines that lie on its plane (`in_194`, `in_3205`): how strong they are, well under its own lines,
    cutHatchStrength: 0.55, // how much of the edges' colour a cross section's hatch line has, under an edge drawn,
    sketchHatchGapPx: 6, // how far apart the hatch lines stand on the screen, at any zoom (`in_3210`),
    sketchHatchPx: 1, // and how wide each is on the screen
    sketchFocusOpacity: 0.15, // the plain teal fill of the open or picked sketch, no lines (`in_3460`): lighter than under the pointer, so a figure pointed at still shows
    sketchHoverOpacity: 0.28, // and its teal when the pointer is over it
    sheet: [...UNIT.sheet] as [number, number, number], // a pane's fill
    pane: [...UNIT.pane] as [number, number, number], // the little pane of a world plane that is off
    bodyColor: HEX.body as number, // (the default body colour: grey on the light theme, black on the dark one, `applyTheme`)
    bodyEdge: HEX.bodyEdge, // a body's edges: a little softer than a sketch's lines, so the two are told apart (`in_3196`)
    sketchLine: HEX.teal, // a sketch's lines: the teal of its hatching (`in_3206`)
    seeThrough: HEX.seeThrough as number, // the see-through look's colour (`ui/looks.ts`): dark on the light theme, light on the dark one (`applyTheme`)
    /** a drawn line marked score or engrave (`in_564`): on screen teal dashes and a thicker orange line; cut is the usual charcoal line */
    markScore: HEX.teal,
    markEngrave: HEX.markEngrave,
    /** the toolpath preview (`in_570`): a cut line is red, score and engrave are the colours of their marks, a travel move a grey */
    previewCut: HEX.red,
    previewTravel: HEX.faded,
    /** the fastener tool's preview (`in_912`): the holes and the hardware drawn as a wireframe, in the charcoal of a body's edges */
    previewWire: HEX.ink,
    /** the edge of the sheet in the toolpath preview (`in_572`) */
    previewSheet: HEX.ink,
    meshOutlines: false, // edge lines on mesh bodies too (`dec_mesh_edge_lines`)
    outlines: true, // the dark lines along a body's edges: off, the body is drawn by its shading alone (`in_459`; the menu row switches it, the choice is kept)
    /** The colours of a sketch's marks, in one place (`dec_refactor_old_app` 3): what is lit on the parts, the lines that go with a mark, and a bubble's own colours. The values are those the drawing files held each for itself. */
    sketch: {
      tied: HEX.amber, // the parts an open relation ties the selection to (amber)
      refused: HEX.red, // what a refused change would have broken (red, fading)
      held: HEX.green, // what already held when it was asked for again (green, fading, `in_1103`)
      copies: HEX.teal, // the copies an open repeat would make (teal, `in_244`, `dec_control_styles`)
      // the detailed display only (`dec_detailed_display`, `in_2694`): the lines of the open sketch by its state. Under-defined is the teal of a sketch's lines and fully defined the ink, as other CAD
      // programs have two (a colour and black); the colour is the whole sketch's, not each line's: the solver says how free a sketch is, not which of its lines (`sketchFreedom`)
      underDefined: HEX.teal as number, // (the theme's solid teal, `applyTheme`)
      fullyDefined: HEX.ink,
      // construction geometry (`dec_feature_construction_geometry`, `in_2704`): dashed in the ink every drawn line has, with a dash this many times the dash of a measured arrow and of the faded sketches, which are
      // paler and shorter (the AI's choice of look, for the owner: told apart from the other dashed lines by its ink and its longer dash)
      construction: HEX.teal, constructionDash: 2.2,
      // the lines of a reference projection (`dec_feature_project_edges`, `in_2703`): dashed like construction geometry, which they are, but in a colour of their own and with a shorter dash, so the lines that
      // follow the body and cannot be moved are told from the person's own construction lines at a glance (the AI's choice of look, for the owner)
      reference: HEX.reference, referenceDash: 1.4,
      guideLine: HEX.amber, // the dashed line that says the pointer lines up with something (amber, as in the rebuild, `in_1889`)
      guide: HEX.teal, // a plane a tool draws as a guide (the mirror's plane)
      corrected: HEX.amber, // a figure under way whose number was just put right
      note: HEX.faded, // the lines that go with a mark: an angle's arc, the segment a distance measures
      dot: HEX.ink, // the small dark dot at a centre or on a picked edge
      bubbleBorder: C.line, // (what is drawn by CSS or in an SVG names the custom property, so it follows the theme)
      bubbleBroken: V.red,
      bubbleOffer: V.amber, bubbleHeld: V.green, bubbleArrow: C.faded, // a constraint that is on offer, not yet made: its bubble on the part, edged in the amber of what it would tie (`in_1889`, `in_1899`)
      bubbleInk: C.ink,
    },
  },
  grid: { show: true, /** the grid's own spacing in millimetres (`dec_settings_more`, `in_3034`); null: a round step that fits the view */ stepMm: null as number | null, divisions: 30, minorAlpha: 0.35, majorAlpha: 0.7, color: [...UNIT.grid] as [number, number, number] },
  flash: { ms: 4500, shakeMs: 450, holdMs: 1000 }, // a refused change (`in_366`: it stays long enough to read and to press "Delete constraint to proceed"; while the pointer is on that button it waits at `holdMs`): the broken constraints flash red and fade over this long; the one that tried shakes for the first part of it
  world: { axisLengthMm: 24, axisWidthPx: 1.6, axisOpacity: 1, paneGapMm: 3, paneMm: 8, paneRound: 0.18, paneOpacity: 0.18, paneActiveOpacity: 0.4 }, // (the three little panes of the world planes: how far from the origin, how big, how see-through) // the small charcoal axes at the origin: their real length in mm (so they zoom with the model: was 8.4), line width, opacity
  buttons: { marginPx: 18, sizePx: 34 }, // the X Y Z buttons at the right edge, lower right
  light: { key: 1.7, fill: 0.12, ambient: 0.42, roughness: 0.4, sheen: 0.55, sheenRoughness: 0.25, reflect: 0.5 }, // lights ride with the camera; the body has a slight clear-coat sheen and a soft studio reflected in it
  measure: { densityGramsPerCm3: 1.24, minWallMm: 0.8, wallSamples: 40000 }, // (the measure report's weight of a body at full fill: PLA; the thinnest wall that prints well, two lines of a 0.4 mm nozzle; the most points the wall check tries; `dec_measure_report`)
  extrude: { edgeAngleDeg: 30 }, // outline edges are drawn where faces meet at more than this angle
  // the guide that teaches a new person the app (`dec_learn_guide`): tags with a small animation, a teal pulse on the real part to use, a bar of what has been learned
  learn: {
    storageKey: "cad.learn.v2",
    teal: C.teal, // the pulse on a part to use: the selection's teal, the app's own
    pulseMs: 2400, pulseLow: 0.12, pulseHigh: 0.62, // one slow breath of the pulse, and how faint and how strong it is
    viewHoldMs: 1800, // the step on show is kept this long after the view was last turned, moved or zoomed
    noticeMs: 1200, // no step fits the page for this long: the guide says what is wrong and the way back (`notice.ts`), never nothing
    quietMs: 350, // a new tag waits until the hands have been still this long (a press, a key, the wheel), so it never lands in the middle of a gesture
    afterDoneMs: 150, afterSkipMs: 4000, thanksMs: 700, fadeMs: 260, // the pause after a thing learned, after the x, how long "Got it" stands, the fade
    tagWidthPx: 272, stagePx: [240, 132] as [number, number], demoMs: 3600, tagPad: 12, // the tag, the little stage the gesture is shown on, one turn of its animation, the distance from the page's edge
    scrollPx: 40, zoomLog: 0.2, // how far the view must be turned or slid, and how much wheel it must be given, before it counts as done (a twitch is not learning)
    holdMs: 700, // game mode: how long Space must stay down before it counts as held (a tap starts game mode and ends it at once: the first step waits for a hold, `in_2766`)
    flySec: 0.4, // game mode: how long the flying keys must move the view before flying counts as done (a tap is not flying; turning the view there counts after `scrollPx` of the pointer, the arrow keys on the same scale)
  },
};

/**
 * A finger is not a pointer (`in_2812`, `in_2990`): it lands within a few pixels of where it means to, and the tab it drags stands apart from the point, so the places a point is pulled to (a corner, a line or a circle, a level or upright guide, a picked point) reach further while the last hand in use was a finger. A mouse or a pen is exact: its own numbers
 * (`settings.sketch.snapPx`, `alignPx`, `settings.pick.pointPx`) come back. The numbers of a finger are the AI's own guesses, to be tried on a phone.
 */
const fingerReach = { snapPx: 22, alignPx: 12, pointPx: 18 };
const pointerReach = { snapPx: settings.sketch.snapPx, alignPx: settings.sketch.alignPx, pointPx: settings.pick.pointPx };
export function setReach(finger: boolean): void {
  const r = finger ? fingerReach : pointerReach;
  settings.sketch.snapPx = r.snapPx;
  settings.sketch.alignPx = r.alignPx;
  settings.pick.pointPx = r.pointPx;
}

/** The fade of a changed body is drawn (Automatic gives it up first, before any sharpness). */
export const effectsNow = (): boolean => settings.view.quality !== "auto" || settings.view.autoEffects;

/** Where the usual light stands, in the light knobs' degrees. */
export const USUAL_LIGHT = { turn: 128, up: 41 };

/** The step of picture quality drawn now: 3 full, 0 fastest. */
export const qualityNow = (): number => (settings.view.quality === "auto" ? settings.view.autoQuality : settings.view.quality);
/** Bodies are drawn without the clear coat: chosen so, or a low quality is chosen. Automatic never takes it (all matte, some things are very hard to see): it only draws fewer dots. (A low quality keeps the studio's reflection: it is much of the light, and without it a model goes dark.) */
export const plainNow = (): boolean => settings.view.plainSurfaces || (settings.view.quality !== "auto" && settings.view.quality <= 1);
