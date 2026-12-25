// Raw input and intents (`prin_input_agnostic`, `dec_clean_engine_design` section 5).
// The platform layer turns device events into RawInput records (plain data); the interaction layer turns those into Intents. Nothing downstream mentions a device.

export interface Mods { shift: boolean; ctrl: boolean; alt: boolean }
export type Device = "mouse" | "touch" | "pen";

export type RawInput =
  | { kind: "down" | "move" | "up" | "cancel"; id: number; device: Device; x: number; y: number; /** with the pointer held at the screen's centre (game mode, `in_304`): how far the mouse moved, which the screen's edge cannot stop */ dx?: number; dy?: number; button: number; mods: Mods; t: number }
  | { kind: "wheel"; x: number; y: number; dx: number; dy: number; /** 0 pixels, 1 lines, 2 pages */ unit: 0 | 1 | 2; /** the legacy wheelDeltaY (multiples of 120 for a wheel notch) when the device reports it */ wheelDeltaY: number | null; mods: Mods; t: number }
  | { kind: "gesture"; phase: "start" | "change" | "end"; scale: number; x: number; y: number; t: number } // Safari's pinch
  | { kind: "key"; key: string; /** the key's place on the keyboard whatever it types ("Digit1", `KeyboardEvent.code`), when the device says: a digit bound with Shift or Ctrl is matched by it (`in_2705`) */ code?: string; down: boolean; mods: Mods; t: number }
  | { kind: "tick"; t: number } // time passing while a finger is down (for the long press)
  /** game mode begins or ends (`dec_game_mode_hold_space`): the platform says so, since it is the platform that holds the pointer and sees Space held or let go, the window losing focus and the hold on the pointer being lost */
  | { kind: "game"; on: boolean; t: number }
  | { kind: "leave"; t: number }; // the pointer left the drawing area

export type LookPlane = "X" | "Y" | "Z" | "N";
/** The seven standard views, in the order of their keys (Ctrl or Shift with 1 to 7, `in_2705`): where the eye stands for each is `camera.ts`'s to say. */
export type StandardView = "front" | "back" | "left" | "right" | "top" | "bottom" | "isometric";
export type Intent =
  /** the Split and key part screen (`dec_split_screen`): opening it, what is typed in it and how it is left */
  | { type: "splitScreen"; do: "max"; text: string } | { type: "splitScreen"; do: "count"; axis: number; by: number } | { type: "splitScreen"; do: "keys"; on: boolean } | { type: "splitScreen"; do: "cut"; on: boolean }
  /** the dowels: how wide, how far into each side, and how much wider the hole is */
  | { type: "splitScreen"; do: "dowel"; which: "dia" | "len" | "clearance"; text: string }
  /** flat planes or pie slices, the axis the slices go round, and the round core left in their middle */
  | { type: "splitScreen"; do: "shape"; to: "grid" | "slices" | "draw" } | { type: "splitScreen"; do: "finish" } | { type: "splitScreen"; do: "removeLast" } | { type: "splitScreen"; do: "axis"; axis: number } | { type: "splitScreen"; do: "core"; text: string }
  /** a cut plane dragged on the screen, by pixels since the last one, and let go */
  | { type: "splitScreen"; do: "move"; grip: string; dx: number; dy: number }
  | { type: "splitScreen"; do: "drop" | "update" | "back" | "panel" | "hide" }
  | { type: "hover"; x: number; y: number }
  | { type: "hoverEnd" }
  /**
   * A tap while a sketch tool is on, for a device with no hover (`in_286`): the point the cursor is held at is set (a click there), and the tap's own place becomes where the cursor is held next, to be moved with the drag
   * icon and its hints; with no cursor held yet, the tap only holds it there. When the figure is complete nothing is held after it: a tap after the last point is what applies it.
   */
  | { type: "tapAim"; x: number; y: number }
  /** the boolean tool (`dec_boolean_cut`): turn over the + or − of the body `mask`, or one of its three switches */
  | { type: "cut"; act: "toggle"; mask: number }
  | { type: "cut"; act: "fuse" | "discard" | "split" }
  /** A finger drags a point of the figure being drawn that is already placed (`in_288`): the point `index` (0 the first) goes where the finger's icon is, with the hints a hover would give it. */
  | { type: "movePoint"; index: number; x: number; y: number }
  | { type: "click"; x: number; y: number; count: number; shift: boolean; /** a finger tap (a fingertip is wider than a pointer, `in_2812`) */ finger?: true }
  /** a phone's on-screen key beside Undo and Redo (`in_2815`): latch Shift or Ctrl on or off (no `on` flips it); the next taps and rectangle are made as with the key held */
  | { type: "latch"; key: "shift" | "ctrl"; on?: boolean }
  | { type: "menu"; x: number; y: number; /** from the menu button: act on the selection, ignore what is under the point */ button?: boolean; /** opened by a finger (a long press): it gets the options only a finger needs, like Drag select (`in_663`; Add mode went for the Shift key beside Undo, `in_2815`) */ touch?: boolean }
  /** a drag that orbits (or drags a handle): the movement since the last event and where the pointer is now; the drag began at (x - total dx, y - total dy) */
  | { type: "orbit"; dx: number; dy: number; x: number; y: number; /** made with the right button: it only turns the view, it never drags a handle or a corner (`in_146`) */ view?: boolean; /** not the first move of this press (a mouse): what the press took hold of was decided by the first, and is not decided again (`in_1932`) */ cont?: boolean }
  /** the left button has been held down on one spot for a while (`in_235`): what follows, still without letting up, draws a selection rectangle; let go, it selects. `shift`: it adds to the selection */
  | { type: "hold"; x: number; y: number; shift: boolean; /** Ctrl (Cmd): what is in the rectangle is taken out of the selection (`in_257`) */ remove?: boolean }
  /** the pointer went up after a drag */
  | { type: "dragEnd" }
  | { type: "pan"; dx: number; dy: number }
  /** the flying keys held in game mode (W A S D unless set otherwise, `in_300`, `in_2698`): the view moves forward / back and left / right by `forward` and `right` (each -1, 0 or 1) for `dt` seconds */
  /** the Reset camera button: back to the last thing that was in view (`in_303`) */
  | { type: "resetView" }
  | { type: "walk"; forward: number; right: number; dt: number }
  /** the pointer moved in game mode: the view turns about where the eye is, up / down / left / right */
  | { type: "swivel"; dx: number; dy: number }
  /** the arrow keys held, eased (`in_2697`, `in_2698`): the view turns by `right` and `up` radians (the right arrow and the up arrow are positive). `eye`: in game mode, the eye turns in place to look that way, as the mouse turns it there; else the view goes round what it looks at, as a press of an arrow did (`in_2672`) */
  | { type: "turn"; right: number; up: number; eye: boolean; /** the first of a held turn, from rest: what the view turns about is chosen here and kept until the next one (`in_2703`) */ start?: true }
  | { type: "zoom"; factor: number; x: number; y: number }
  | { type: "look"; plane: LookPlane; /** from the X Y Z buttons: the view turns, whatever is open (the keys X, Y, Z choose the axis of an open Move or Rotate, `in_2879`) */ view?: true }
  /** a standard view (`in_2705`): the view turns to it and nothing else changes (nothing is selected, a sketch that is open stays open) */
  | { type: "standardView"; view: StandardView }
  /** the bar's button while sketching: the view is kept square to the plane, or let go (`in_1385`) */
  | { type: "home" }
  | { type: "fitAll" } // (the camera comes to the whole model: when a file is opened, `in_2578`)
  | { type: "undo" }
  | { type: "redo" }
  | { type: "delete" }
  | { type: "escape" }
  | { type: "exitSketch" }
  | { type: "sketchCut" }
  | { type: "save" }
  | { type: "open" }
  | { type: "buildNext" } // (a model that is made a part at a time: the kernel has answered, make the next part, `dec_gear_models`)
  | { type: "runAction"; id: string; /** from a key (`in_2705`): the page runs it as the ring's or the ⋯ list's item of this id is run when it is chosen there, and says what it needs when it cannot be used now */ key?: true; /** the part an item of a gear's icon was clicked for: it is selected first when what is selected is not that gear (`in_864`) */ part?: string }
  /** the button on a refused change: delete the constraints that stopped it and do it (`in_366`) */
  | { type: "overrideRefusal" }
  /** "Add as read-only" beside a clashing dimension (`dec_feature_driven_dimensions`) */
  | { type: "addReadOnly" }
  /** "Move the mated bodies with it" on a move the mates refused (`in_2691` question 18 b, `dec_body_mates`) */
  | { type: "moveMated" }
  | { type: "cancelWork" } // (the Cancel of the working notice: what Esc does, and the page stops the kernel's job, `dec_work_limits_hold`)
  /** a fillet of one edge: the same size all along, or a size at each end (`in_406`) */
  | { type: "loftKind"; id: string }
  | { type: "sweepPlace"; id: string }
  /** the orb's numbers read from the world's origin or from a point of its own, and that point put where the orb stands now (`in_2247`) */
  | { type: "orbRef"; act: "swap" | "zero" }
  /** game mode (`in_467`): the mouse turning while the menu is open (its selection goes round the ring) */
  | { type: "menuTurn"; dx: number; dy: number }
  | { type: "repeatWhat"; /** the open repeat or mirror is of the feature it was begun on (true) or of the whole body (`dec_feature_feature_repeat`) */ feature: boolean }
  | { type: "sizeKind"; kind: "fillet" | "chamfer" | "constant" | "variable" | "twoDistances" | "swap" | "sections" | "evenWall" }
  /** the pointer is over that button: the flash waits (`in_366`) */
  | { type: "holdFlash" }
  /** start a drawing tool or an operation (a key or the menu) */
  /** a box of the select similar chip: that rule on or off (`in_257`) */
  /** Ctrl + G and Ctrl + Shift + G (`in_257`) */
  | { type: "group" }
  | { type: "ungroup" }
  | { type: "repeatLink"; independent: boolean }
  | { type: "similarRule"; rule: "kind" | "size" | "angle" | "direction" | "surface" }
  | { type: "begin"; name: "pushpull" | "rect" | "circle" | "polygon" | "line" | "arc" | "spline" | "cam" | "trim" | "construction" | "gear" | "extrude" | "edge" | "move" | "rotate" | "scale" | "dimension" | "revolve" | "loft" | "sweep" | "mirror" | "offsetplane" }
  /** a constraint shown on a selected part: open or close it (its other parts show amber), delete it, lock or unlock its number, give it a new number (`set`), or lock the measure of the selection at a number (`measure`) */
  | { type: "relation"; act: "focus" | "hover" | "remove" | "lock" | "set" | "measure" | "shift" | "axis" | "link"; id: string | null; value?: number; /** `link`: the name or formula typed into the dimension's box, which its number is tied to (`dec_named_parameters`, `in_2691` question 12 a); with no `id` the measure of the selection is locked and tied */ text?: string; /** `shift`: how far the bubble of a length was dragged since the last such intent, in pixels (`in_1910`) */ by?: [number, number] }
  /** a key for the number being typed (digits, ".", "-", Backspace, Tab, Enter, the arrows) */
  | { type: "typed"; key: string; shift: boolean }
  /** move the head of the toolpath preview (0 to 1), or end the preview (`in_570`) */
  | { type: "previewAt"; at: number }
  | { type: "motionAt"; amount: number }
  | { type: "motionPlay" }
  | { type: "motionKind"; kind: "turn" | "slide" }
  | { type: "motionReverse" }
  /** take the view to the collision that stopped the motion (`in_1191`) */
  | { type: "motionShowClash" }
  /** the speed of the play as a multiple of what it began at (`in_1169`) */
  | { type: "motionSpeed"; k: number }
  | { type: "motionLink"; id: string; ratio?: number; kind?: "turn" | "slide"; remove?: true }
  | { type: "motionRest"; ref: string; rest: number | null }
  | { type: "motionKeep" }
  /** the walk that replaces what the push does with joints (`in_1122`): open it (the fit is made), make the joint offered, leave it, or stop */
  | { type: "motionFix"; act: "open" | "apply" | "skip" | "close" }
  | { type: "motionClose" }
  /** the slider of the exploded view (`dec_feature_assembly_aids`): how far apart the bodies are drawn, 0 for the assembly as it is. The view is closed by `runAction` `assembly:explode` */
  | { type: "explodeAt"; amount: number }
  /** Reset on that bar: the dragged bodies go back to where the exploded view puts them */
  | { type: "explodeReset" }
  | { type: "previewClose" }
  /** open or close a list from the ⋯ menu (the bodies, the history) */
  | { type: "panel"; name: "bodies" | "history" | "sketches" | "groups" | "parameters" | "constraints" | "measure" | "fits" }
  /** a row of the open list: select it (a body) or take it out (a step) */
  | { type: "panelRow"; id: string; /** A sketch chosen from its name in the view: the view is left as it is. */ still?: true; act: "select" | "remove" | "sketch" | "edit" | "hide" | "pick" | "suppress" | "link" | "unisolate" | "doctor" | "repick" | "keep"; /** Shift, Ctrl or Cmd was held on a body's row: the body is added to what is selected, or taken out (`in_2689`, `multi-bodies-list-no-multi-select`) */ add?: boolean }
  | { type: "panelAction"; id: string }
  /** the History (`dec_history_navigation`): go to a step, open or close the numbers of a step, set one of them */
  | { type: "stepGo"; id: string; /** to just before the step is made: the bar taken up to the sketch it is made from (`in_1999`) */ before?: boolean; /** to the very beginning, before anything was drawn (`in_2001`) */ start?: boolean }
  /** the notice that a step put its sketch away (`in_1997`): Show opens the History list with that sketch shown again; the pointer on the notice keeps it */
  | { type: "showHidden" }
  | { type: "holdHidden" }
  /** the notice by the ⋯ button that says learning is paused (`dec_learn_guide`): Restart goes on; the pointer on it keeps it from fading */
  | { type: "learnRestart" }
  | { type: "learnHold" }
  | { type: "stepEdit"; id: string | null; /** the History list is opened with it: the step is opened from outside the list (the offer on a selected face, `dec_feature_face_to_step`), and a step whose numbers are boxes of its row has nowhere else to show them */ list?: true }
  | { type: "stepInsert" }
  /** a step's row of the History list dragged to another place (`dec_feature_history_rows`, `in_2705`): it, or the steps of the gear, cam or planetary set it belongs to, is put before the step `before`, or at the end when that is null */
  | { type: "stepMove"; id: string; before: string | null }
  | { type: "stepSet"; id: string; key: string; value: number; /** given with Enter, not by leaving the box: when it is made the step's numbers are closed, and a model shown at that step goes back to the end (`in_3017`) */ entered?: true }
  | { type: "stepLink"; id: string; key: string; expr: string; entered?: true }
  | { type: "paramSet"; name: string; expr: string; as?: "in" | "length" }
  /** a press in the surface clearance tool's window (`dec_clearance_tool`) */
  | { type: "fit"; op: string; name?: string }
  | { type: "rename"; id: string; name: string }
  /** the name typed in the bar for a sketch that has no figure yet, so no id: kept until the first figure gives it one, then it is its name (`in_2816`) */
  | { type: "sketchNamePending"; name: string }
  | { type: "paramRemove"; name: string }
  /** the text of a field of the value box changed (a tool's field, or the operation's one number) */
  | { type: "entry"; field: number; text: string }
  /** the focus went into or out of a number box of an operation's bubble (`in_2402`) */
  | { type: "fieldFocus"; on: boolean }
  /** the Apply and Cancel buttons of a repeat being set up (`in_141`) */
  | { type: "repeatApply" }
  | { type: "repeatCancel" };
