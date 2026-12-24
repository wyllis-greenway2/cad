// Every tunable number in one place. The look's numbers are the prototype's, which the human tuned by hand (in_024, in_025, in_031); they are
// carried over verbatim.
export const settings = {
  view: {
    fovDeg: 35,
    homeAzimuth: Math.PI / 4,
    homeElevation: 0.5,
    homeDistance: 120, // home: from the +X +Y corner, a little above
    orbitRadPerPx: 0.006,
    minSurfaceMm: 0.3, // the least depth a grabbed surface or the point looked at is taken to be at (a slide or a change of view never works with less)
    maxDistanceMm: 5000, // the eye does not go farther from the origin than this
    minFlightMm: 20, // a step of flight or of the wheel is never less than this, however near the eye is to the middle of a thing
    transitionMs: 450, // the move to a straight view
    perspectiveMs: 350, // the perspective coming back after a straight view is left
    leaveStraightPx: 60, // how far a drag must go to leave a straight view
    morphLens: 0.01, // while the view changes between perspective and orthographic the lens goes to this and the picture is handed over to the orthographic camera (they look the same here to within a fraction of a percent)
    minOrthoMm: 0.05, // an orthographic view is not made smaller than this tall
    normalToleranceRad: 0.02,
    minChangeMs: 60, // a change of view that the hands interrupt takes at least this long to bring the perspective back
    facingFrom: 0.6, // how much along an axis the view must be (as a share) before that axis's button starts to take on the teal
    nearShare: 0.02,
    farShare: 120, // the picture's near and far planes, as shares of the scale of what the eye is among
    gazeWindow: 0.3,
    gazeFloor: 0.001, // what is looked at: things count by how big they look, fading with their distance from the middle of the screen over this share of the view's height; the floor keeps a lone thing at the edge from counting for nothing
    visiblePx: 6, // a thing smaller than this on the screen is not in view
  },
  input: {
    zoomPerWheel: 0.0015,
    pinchZoomPerWheel: 0.005, // (a trackpad's pinch comes as a wheel with the control key: the zoom is this much of its delta)
    trackpadPanScale: 0.3, // how far a trackpad's two-finger scroll pans, as a share of the scroll (set by hand, `in_303`)
    trackpadLookScale: 1, // how far a trackpad's two-finger scroll turns the view in game mode, as a share of the scroll
    trackpadNatural: true, // a scroll goes the way the fingers do (natural scrolling) unless the system says otherwise
    scrollStreamMs: 160, // wheel events within this long of each other are one gesture, whose kind (scroll or notch) the first decides
    fineGain: 0.6,
    fineFadePx: 6, // the smallest mouse movements turn the view by this much of what they would, rising to all of it over about this many pixels (in_420)
    dragPx: 4, // a press that moves this far is a drag, less it is still a click (`interaction/gesture.ts`: the one rule, for the view, the sketch, the marks, the orb and the bodies)
    clickWindowMs: 300, // a left press let go within this is a click if it moved less than `clickWindowPx` (a hand clicking drifts a good way in that time); held longer, a move of `dragPx` is a drag (`in_1765`)
    clickWindowPx: 30,
    multiClickPx: 6,
    multiClickMs: 400,
    zoomStepClamp: [0.2, 5] as [number, number], // one wheel event never zooms by more than this share either way
    touchDragPx: 12, // a touch must move this far to be a drag
    wheelLinePx: 33, // a wheel event counted in lines is this many pixels each
    wheelNotchMin: 50, // a whole step of at least this many pixels is a wheel's notch (not a trackpad's scroll)
    flySpeed: 0.45,
    flyEaseSec: 0.15,
    flyLookSec: 0.06,
    flyLookScale: 0.25,
  },
  world: {
    paneMinLevel: 0.001, // (a pane fainter than this is not drawn)
    axisLengthMm: 24,
    arrowRadiusMm: 0.4,
    arrowLengthMm: 1.5,
    letterGapMm: 6,
    letterFacing: 0.98, // (the letter of an axis the view looks along (within this share of it) is not drawn)
    paneGapMm: 3,
    paneMm: 8,
    paneRound: 0.18,
    paneFadeLens: 0.5,
    paneUsableLevel: 0.5, // the panes fade out as the lens goes from 1 to this, and cannot be clicked below this much of them
    gridCells: 6, // the grid's spacing is the power of ten that gives about this many cells between the eye and the plane
    fogNear: 0.6,
    fogFar: 4,
    fogMinSteps: 12,
    gridSpanFog: 5,
    orthoSpan: 4, // in a straight view the grid is drawn out to this many heights of the picture
    arrowSegments: 12,
    discSegments: 48,
    paneCurveSteps: 6,
  },
  // the old app's light (`app/src/shared/settings.ts`): it rides with the camera, to one side and above it, and the body has a slight clear coat; ambient is multiplied by pi where it is used
  light: { ambient: 0.42, key: 1.7, fill: 0.12, roughness: 0.4, sheen: 0.55, sheenRoughness: 0.25, reflect: 0.5 }, // (`reflect`: how much of the soft studio a body shows, `draw/room.ts`)
  orb: {
    radius: 0.025,
    hoverOpacity: 0.14,
    color: [0.1, 0.72, 0.7] as [number, number, number],
    selectOpacity: 0.25, // (the teal of a picked face)
    ringPx: 1.6, // (the ring of the spread)
    fillMs: 520, // (how long the teal takes to spread over a face)
    reachFactor: 1.04,
    softFactor: 2.2,
  }, // the hover disc: its radius in depths of the surface it is on; as the old app's
  // the cut of a sketch plane: the face where it cuts a body is solid with hatching
  cut: {
    face: [0.72, 0.74, 0.79] as [number, number, number],
    hatch: [0.5, 0.52, 0.58] as [number, number, number],
    hatchMm: 2.5,
    hatchWidth: 0.05,
    capMm: 10000,
  },
  // sketching: how near the pointer must be to stick to a place, the cursor's cross, the lines' width, a circle's segments
  sketch: {
    maxSizeMm: 10000 /* (the largest size or distance a number can put on a sketch: past about 10 000 the solver cannot hold a figure to it, so it is said, not tried) */,
    snapPx: 10,
    crossPx: 7,
    widthPx: 2,
    ballPx: 4.5 /* (a picked point's ball: its radius) */,
    arrowGapPx: 5 /* (every arrow's tip stops this far short of what it points at, `in_1672`) */,
    arrowHeadPx: 8 /* (the length of an arrow's open tip) */,
    dimOffsetPx: 24 /* (a number's dimension line stands this far off what it measures, where it stands off) */,
    circleSegments: 64 /* (a circle or an arc is drawn and measured as this many straight pieces) */,
    alignOverhangPx: 20 /* (an alignment's line runs this far past the two parts) */,
    bubbleArrowTailPx: 16 /* (the arrow from a bubble to its spot starts this far out of the bubble) */,
    bubbleArrowLeastPx: 24 /* (and is not drawn when the spot is nearer than this) */,
  },
  // the helpers of drawing (`dec_helpers_one_rule`): how near a relation must be to hold to be offered or helped, `reachPx` for one that says a point (and for every offer, `dec_offer_rank`), `linePx` for one that says a line (px), how far past its ends a guide runs and the steps it is traced in (px), the guide's dash (the old app's: this much of the view's distance; the gap is this much of the dash)
  helpers: {
    arrowAsidePx: 44 /* (how far from the click an arrow of a pick stands: clear of the second click of a double click) */,
    reachPx: 12,
    linePx: 6,
    overPx: 12,
    stepPx: 6,
    dash: 0.012,
    dashGap: 0.7,
  },
  // a sketch plane placed anywhere, and the right-click ring
  planes: { snapAxisRad: 0.14, ringButtonPx: 36 }, // (a sketch plane made facing the camera snaps to a world axis within this)
  // the mover orb (`app/src/shared/settings.ts` gizmo): its size as a share of the view distance, how near the pointer must be to take a handle, and how its lines look
  // the marks of a sketch (`dec_marks_on_things`): how long a constraint offered for a part just made or moved stays when nothing is selected, how long it fades (ms), how long a constraint doing work in a drag takes to fade in (ms), how far a press on a mark must move before it is a drag (px), how near on the page marks stand to be one pill, and the gap between a mark and the part it stands on (it stands on it: its lower edge touches the part, so the part can still be pressed)
  marks: {
    stayMs: 4000,
    fadeMs: 700,
    fadeInMs: 180,
    arrowClearPx: 34,
    arrowSidePx: 26,
    // where a bubble stands round its spot (`dec_mark_placement`): the places tried, in this order (up, up-right, up-left, right, left, down-right, down-left, down; degrees on the page), at each of these distances, the first one free
    slotAnglesDeg: [270, 315, 225, 0, 180, 45, 135, 90],
    slotRadiiPx: [30, 48, 66],
    onSpotRadiiPx: [0, 30, 48, 66], // (a mark that stands on its own spot first tries the spot itself)
    liftPx: 30, // (a bubble that was moved is held from its spot; a new one first stands this far above it)
    gridSearch: 12, // (a crowd: how many rings of places round the first are tried before it stands where it is)
    sizePx: 28, // (a bubble not yet drawn is taken to be this big)
    othersFade: 0.2, // (while one is pointed at the others are this much of what they were)
  }, // (a bubble stands clear of an arrow shorter than `arrowClearPx`, `arrowSidePx` to the side of its middle)
  // a pull arrow is dragged by the pointer's movement along the arrow as it looks on the screen; an arrow pointing nearly at the camera looks short, so a movement is counted as no more than this share of the screen's mm to the pixel (else a small movement is a huge pull)
  pull: { minGain: 0.5 },
  split: { gapMm: 10 }, // (the room between the pieces of a split body, and between them and the body they copy)
  /** the render ladder (`dec_render_ladder`): what is drawn of each body, and how much of it */
  ladder: {
    /** what all the bodies drawn may cost together, in triangles (a fat line's segment counts `segmentCost` of them, as measured in `docs/rebuild/render_measurements.md`); fixed here until the adaptive ceiling is built */
    budget: 600_000,
    segmentCost: 8,
    /** while the view is worked, the share of the budget that is allowed (the rest of the bodies are drawn at a lower level at once) */
    workingShare: 0.4,
    /** a body is drawn at its lower level until this long after the hand lets go (ms) */
    settleMs: 150,
    /** a body of fewer triangles than this is never simplified */
    minTriangles: 4000,
    /** the lower level of a body has this share of its triangles */
    coarseShare: 0.1,
    /** a body's proxy is a box: 12 triangles; a body that is not much dearer than that has no proxy */
    proxyTriangles: 12,
    /** a plain line's segment costs one triangle (a fat line's `segmentCost`) */
    lineCost: 1,
    /** how much more a selected body matters than anything seen, and a body an operation needs (they come first whatever the size on the screen) */
    selectedRank: 1e6,
    needRank: 1e9,
    /** how long a step is making before the page says how long, and offers Cancel (ms) */
    progressAfterMs: 2000,
    /** a step that has run this long is given up and held back, whatever the person does: the hard stop for what cannot succeed (ms); a slow step is the person's to cancel, much sooner */
    hardLimitMs: 600_000,
    /** the adaptive ceiling: `budget` is where it begins (and what a person's own setting of it sets); it is cut when the pictures of the worked view are slower than `slowMs` on the mean of `ceilingWindow` of them, and creeps up when they are quicker than `fastMs` and something is drawn lower for it; it is remembered on the device */
    adaptive: true,
    ceilingMin: 30_000,
    ceilingMax: 5_000_000,
    ceilingWindow: 30,
    slowMs: 24,
    fastMs: 18,
    ceilingCut: 0.7,
    ceilingCreep: 1.1,
    ceilingStallMs: 250,
    /** an operation's preview is meshed this coarse: this share of the model's size, as the tolerance */
    previewTolerance: 0.01,
    /** the preview worker (a second kernel, about 100 MB) is let go when it has had nothing to do this long (ms) */
    previewIdleMs: 30_000,
  },
  mover: {
    headLength: 0.127, // (of the orb's size, at the head scale of 0.7)
    headWidthShare: 0.3, // (the old head: 0.02 of the view distance long, a little under a third as wide)
    ballRadius: 0.064,
    ballPulseMs: 260, // (the ball breathes while the orb is being oriented)
    ballPulseGain: 0.35,
    ballFreeGain: 0.25,
    ballOrient: [0x2f6fe0, 0x9cc4ff] as [number, number], // (blue, and the lighter blue it breathes to)
    ballSegments: [16, 12] as [number, number],
    headSegments: 14,
    layers: { line: 12, head: 13, ball: 14 }, // (what is drawn over what)
    sizeOfView: 0.11,
    hitPx: 12,
    opacity: 0.6,
    widthPx: 2.2,
    headScale: 0.7,
    arrowShare: 0.6,
    gapShare: 0.09,
    extraGap: 0.12,
    extraShare: 0.4,
    stemShare: 0.85,
    turnShare: 0.33,
    turnStartDeg: 40,
    turnSpanDeg: 280,
    arcSegments: 48,
  }, // (the orb: its size, how near the pointer must be, the lines; the curved arrow: a stem of this share of the straight arrow, then an open circle of this radius, from this angle and this far round)
  buttons: { marginPx: 18, sizePx: 34 },
  ui: {
    facingLabelAt: 0.5, // (a world button names the side the view looks from once the view is this much round to it)
    font: "system-ui,sans-serif",
    text: "#2b2b2d",
    textRgb: [43, 43, 45],
    whiteRgb: [255, 255, 255],
    tealRgb: [26, 184, 179],
    buttonBorderRgb: [207, 208, 212],
    ringBorder: "#9a9ea6",
    ringPx: 2,
    borderPx: 1,
    buttonGapPx: 4, // the space between the round buttons
    pill: "#34363b",
    pillText: "#fff",
    orbDot: "rgba(60,62,68,.55)",
    orbDotBorder: "rgba(255,255,255,.7)",
    orbHotBorder: "#8a8f98",
    orbPx: 12,
    orbHotPx: 26,
    offscreenMarginPx: 20, // a letter or the dot this far off the screen is still drawn
  },
  // the three looks of a body (`dec_view_looks`, `q_lean_ui`): Solid, See-through, and a mark laid over either; colours as the prototype had them
  looks: {
    solid: { color: 0xc9c9cd, edge: 0x7f828a, opacity: 1 }, // (the edges are the one line colour, `interaction/style.ts` `LINE`)
    seeThrough: { color: 0x14161a, edge: 0x7f828a, opacity: 0.14, edgeOpacity: 0.5 },
    marks: {
      pick: { color: 0x1ab8b3, strength: 0.55 },
      clash: { color: 0xe46a6a, strength: 0.7 },
      tie: { color: 0xf2c14e, strength: 0.55 },
    },
  },
  // the guide that teaches a new person the app (`dec_learn_guide`): tags with a small animation, a blue pulse on the real part to use, a bar of what has been learned
  learn: {
    storageKey: "cad.learn.v1",
    blue: "#2f7df6", // the pulse on a part to use (the selection's teal is the app's own, so the guide has a colour of its own)
    pulseMs: 2400, // one slow breath of the pulse, in and out
    pulseLow: 0.12,
    pulseHigh: 0.62, // how faint and how strong the pulse is
    quietMs: 1500, // a new tag waits until the hands have been still this long (a press, a key, the wheel), so it never lands in the middle of a gesture
    afterDoneMs: 900, // the pause between a thing learned and the next tag
    afterSkipMs: 4000, // after the x, the next tag waits this long
    thanksMs: 1100, // how long "Got it" stands before the tag goes
    fadeMs: 260,
    tagWidthPx: 272,
    stagePx: [240, 132] as [number, number], // the little stage the gesture is shown on
    demoMs: 3600, // one turn of a gesture's animation
    barWidthPx: 300,
    tagPad: 12, // how far from the edge of the page a tag stands before it has been moved
    scrollPx: 40, // how far the view must be turned or slid, and how much wheel it must be given, before it counts as having been done (a twitch is not learning)
    zoomLog: 0.2,
  },
  theme: {
    background: 0xffffff,
    axis: [0.17, 0.17, 0.19] as [number, number, number], // charcoal, like a pencil
    grid: [0.62, 0.63, 0.67] as [number, number, number],
    minorAlpha: 0.35,
    majorAlpha: 0.7,
  },
};
