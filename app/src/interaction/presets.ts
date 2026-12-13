// The first-setup presets (`dec_first_setup_presets`, `in_2693`, `in_2694`): ONE TABLE, to be read and corrected. A preset is a named bundle of ordinary settings and nothing else: the answer to
// "Which CAD program do you know?" (the first visit's card, `ui/guide.ts`) sets these settings, and each is changed afterwards in Settings as it always was. In Settings, Keyboard a line's keys are its key binding family, and taking a family sets the keys only: the line's
// other settings are offered under the chooser and set by their own button (`families.ts`, `dec_key_binding_families`).
// There is no mode behind a preset: nothing in the app asks which one was chosen.
//
// THE VALUES WERE CHECKED AGAINST NAMED SOURCES ON 2026-12-13, by the AI at the owner's request (`in_2702`: "you will have to help me with the presets table, I never used any of those other programs"); the
// sources are in `docs/sources/README.md` ("First-setup presets") and what each said is in `dec_first_setup_presets`. How far that goes: Autodesk's own help page of Fusion's keys was read (twice, the second
// time for every line of it); SolidWorks' and Onshape's pages could not be opened from the session, so those two rest on search-result excerpts of the vendors' help and of resellers' and third parties' lists.
// THE RULE OF THE TABLE: a value is set away from the app's own default only where a named source says the program does it; where no source was sure, the app's default stands and the line says so. "Close
// to", never "works like": `notSet` says in plain words what of the program's habits is not set or is different here, and it is shown where the preset is taken (the card, after the answer; the Settings page,
// under the buttons).
//
// THE KEYS ARE MADE COMPLETE (`in_2705`, the keys posture): each program's keys as far as the app has the command, now that every tool and command has a keyboard action (`preferences.ts`). A letter the
// program uses that the app's own keys had for something else goes to the program's command, AND THE APP'S ACTION IS MOVED ASIDE, NOT LEFT WITHOUT A KEY (`in_2704`: "reposition other bindings our app needs";
// after review): to Shift with its own letter where the preset gives that to nothing (SolidWorks: Fillet chamfer Shift+F; Fusion 360: the ring menu Shift+O, Look along X Shift+X), else to a letter the
// preset gives to nothing (Onshape, where Shift+O and Shift+M are constraints: the ring menu K, Move J). WHICH KEY EACH MOVES TO IS THE AI'S CHOICE: the owner did not name them. Fusion's two were checked
// against Autodesk's page (its "Fusion Tools" table gives Shift+O and Shift+X to nothing); Onshape's K and J could not be checked (its help is outside the session's network). Push pull in the Onshape
// preset is Shift+E, which is Onshape's own key for Extrude. Every move is said in `notSet`. No preset gives S to the ring menu (`in_2704`: "We can't really use S for menu because it is one of the WASD keys").
// A preset's Shift with a flying letter (Onshape's Shift+W, Shift+S) is its command only while game mode is off: in game mode W A S D fly with Shift held too (`recognizer.ts`).
// The first visit's card is on (`PRESET_ON_FIRST_VISIT`, `main.ts`; `in_2705`): it offers, and sets nothing until a choice is pressed.
import type { AutoKind } from "../shared/settings.ts";

export type PresetId = "solidworks" | "fusion" | "onshape" | "none";
export interface Preset {
  id: PresetId;
  /** the name on the button */
  label: string;
  /** the kinds of constraint made by themselves (`settings.sketch.autoConstraints`, `dec_auto_constraint_toggles`): the kinds named are on, every other kind is off */
  autoConstraints: AutoKind[];
  /** the detailed display (`settings.display.detailed`, `dec_detailed_display`) */
  detailed: boolean;
  /** what a drag with the middle button does (`settings.input.middleButton`, `in_2691` question 26) */
  middleButton: "pan" | "orbit";
  /** a wheel notch forward zooms out (`settings.input.wheelReversed`, `in_2691` question 26) */
  wheelReversed: boolean;
  /**
   * Keys ADDED to the app's usual ones (`settings.input.keys`), by action: the usual keys stay, and a key another action has moves to the one named here (as it does when set by hand in Settings).
   * Only actions of the Keyboard list (`KEY_ACTIONS`); Space is never given (`presetKeys` leaves such a line out). A key that flies the view in game mode (W A S D) can be: the flying keeps it and the
   * action named here has it while game mode is off (`in_2702`, `keymap.ts`).
   */
  keys: Record<string, string[]>;
  /** what of the program's habits is NOT set or is different here (the app has no setting or no key action for it, the key is kept for something else, or no source was sure): said on the card and on the Settings page when the preset is taken */
  notSet: string[];
}

/**
 * What SolidWorks and Onshape call coincident is four kinds here: a point on the origin, on another point, on a line, on a circle. Both name coincident among the relations made while drawing
 * (SolidWorks help, "Using Automatic Relations"; Onshape help, "Automatic Inferencing", and its forum), so the four go together.
 */
const COINCIDENT: AutoKind[] = ["origin", "coincident", "onLine", "onCircle"];

export const PRESETS: Preset[] = [
  {
    // Sources: SOLIDWORKS help ("Middle Mouse Button Functions", "Keyboard Shortcuts", "Using Automatic Relations", "Mouse Gestures"), Javelin (the wheel), SOLIDWORKS Club, shortcut-tools.com, Vagon and Sibe (the
    // views, Ctrl+8, and which letters are not defaults): search-result excerpts only, no page was opened.
    id: "solidworks", label: "SolidWorks",
    // The vendor's help names horizontal, vertical, coincident, midpoint, perpendicular and tangent as the relations made on a click while drawing. That Automatic Relations is on as installed is from a
    // tutorial's excerpt, not the vendor's page. Parallel, Concentric and Equal length: no source says they are made unasked, so they stay off (the app's default).
    autoConstraints: [...COINCIDENT, "midpoint", "horizontal", "vertical", "perpendicular", "tangent"],
    detailed: true, // (the AI's choice, no source: these programs show every dimension and relation of an open sketch and colour it by its state; the same for the three)
    middleButton: "orbit", // (a middle drag rotates; Ctrl with it pans, as there: the vendor's help)
    wheelReversed: true, // (a notch forward zooms out: Javelin, a reseller; the vendor's help names only the option that turns it round)
    // COMPLETE AS FAR AS THE SOURCES GO, AND SHORT: SolidWorks gives its tools almost no letters as installed (its users reach them by the S bar, mouse gestures and keys they set themselves; third parties say
    // L, C, D and T on many lists are users' own). F is Zoom to fit there (the vendor's help); it is taken from Fillet chamfer, for which no SolidWorks key was found. Ctrl+8 is Normal To there (third
    // parties): added to Look at the selection, whose N stays. Ctrl+1 to Ctrl+7, the standard views, are the app's own keys already, in SolidWorks' order. S, the shortcut bar, is given to nothing (`in_2704`).
    // Moved aside (the AI's choice of key): Fillet chamfer to Shift+F.
    keys: { fitAll: ["f"], lookN: ["mod+8"], edge: ["shift+f"] },
    notSet: [
      "Shift with the middle button zooms in SolidWorks; here it pans.",
      "F is Zoom to fit, as in SolidWorks, so Fillet chamfer is Shift+F here.",
      "Ctrl+1 to Ctrl+7 are the standard views and Ctrl+8 is normal to, as in SolidWorks, but most browsers keep those keys for switching tabs: Shift+1 to Shift+7 are the same views and always work, and N looks at the selection.",
      "SolidWorks gives its tools few keys of its own, so the letters are the app's: R Rectangle, C Circle, L Line, D Dimension, E Push pull, M Move. Every tool can be given a key under Keyboard.",
      "Z and Shift+Z zoom in SolidWorks; here Z looks along Z, and the wheel zooms.",
      "Space opens the view list in SolidWorks; here it is game mode. Enter does not repeat the last command.",
      "S opens the shortcut bar in SolidWorks; here it has no action outside game mode. O or a right click opens the ring menu. There are no mouse gestures: a right drag rotates the view.",
      "Parallel, Concentric and Equal length are not made automatically (no source checked says SolidWorks does): each can be switched on under Constraints made automatically.",
    ],
  },
  {
    // Sources: Autodesk's help, read: the keyboard shortcuts reference (every key below, and the mouse; read again on 2026-12-13 for every line of it), the preferences reference, "Constraints in sketches",
    // "AutoConstrain". The kinds made while drawing are from excerpts of an Autodesk forum thread and blog posts that could not be opened.
    id: "fusion", label: "Fusion 360",
    // Horizontal and vertical (an Autodesk blog's excerpt), parallel and perpendicular (a forum's excerpt; the help says inferencing suggests perpendicular). Coincident, tangent, concentric and midpoint are
    // from memory only (midpoint needs Shift held, by the help), so they stay off (the app's default).
    autoConstraints: ["horizontal", "vertical", "parallel", "perpendicular"],
    detailed: true,
    middleButton: "pan", // (a middle drag pans there: the help)
    // THE OWNER'S CHOICE (`in_2705`: "7 no fusion is dumb, lets keep it how it is except we could flip as a setting option and toggle if they say they are from fusion"): the app's own direction stays, and this
    // preset turns the wheel round. It does not make the fact checked: no help page says which way Fusion's wheel goes as installed (one excerpt of a forum thread says a notch forward zooms out).
    wheelReversed: true,
    // The help's "Fusion Tools" table, for the commands the app has. L, C, R, D, E, F, M, Del, Ctrl+Z, Ctrl+Y, Ctrl+C, Ctrl+V, Ctrl+O and Ctrl+S are the app's already. Added: Q Press Pull (Push pull, with E),
    // T Trim, O Offset (taken from the ring menu), I Measure (the tape measure), X Normal / Construction (taken from Look along X), V Toggle Visibility (Hide body: the AI's match, it hides and does not
    // show again), H Hole (the Fastener tool, where a hole for a fastener is made: the AI's match), P Project (the Project tool, built after the table was first made complete). S, the toolbox, is given to
    // nothing (`in_2704`). Moved aside (the AI's choice of keys; the help's "Fusion Tools" table gives neither to anything): the ring menu to Shift+O, Look along X to Shift+X.
    keys: { extrude: ["q"], trim: ["t"], offset: ["o"], measure: ["i"], construction: ["x"], hideBody: ["v"], fasteners: ["h"], project: ["p"], ring: ["shift+o"], lookX: ["shift+x"] },
    notSet: [
      "Shift with the middle button rotates in Fusion; here it pans. A right drag, or a left drag on an empty spot, rotates.",
      "The wheel is turned round for this preset (a notch forward zooms out). Which way Fusion's goes as installed could not be confirmed: Wheel forward, under Mouse and trackpad, turns it back.",
      "O is Offset and X is Construction, as in Fusion, so here Shift+O opens the ring menu and Shift+X looks along X. A right click opens the ring menu too.",
      "H opens the Fastener tool (the holes are made there) and V hides the selected body; Show hidden bodies, in the ring's View, brings it back.",
      "J (Joint), A (Appearance) and Ctrl+X (Cut) are not set: the app has no command of that kind. 1, 2 and 3 are not selection modes: numbers are typed.",
      "S opens the toolbox in Fusion; here it has no action outside game mode.",
      "Only Horizontal, Vertical, Parallel and Perpendicular are made automatically (for the other kinds no source checked says what Fusion does): each can be switched on under Constraints made automatically.",
    ],
  },
  {
    // Sources: Onshape's help ("Keyboard Shortcuts and Hotkeys", "View Navigation and the View Cube", "Automatic Inferencing"), its tech tips, release notes and forum, and third-party lists (an FRC team's
    // reference, Scan2CAD): search-result excerpts and summaries only, no page was opened.
    id: "onshape", label: "Onshape",
    // Coincident, horizontal, vertical, midpoint, parallel and perpendicular (the help and the forum; on as installed, with no switch). Tangent and Concentric were named by no source: off (the app's default).
    autoConstraints: [...COINCIDENT, "midpoint", "horizontal", "vertical", "parallel", "perpendicular"],
    detailed: true,
    middleButton: "pan", // (a right drag rotates and a middle drag pans there: both are what the app does already)
    wheelReversed: false, // (a notch forward zooms in, by a summary of the help's table: the app's own way. The table had this turned round before 2026-12-13)
    // Sketch: G the corner rectangle (R, the centre rectangle there, stays Rectangle here), A Arc, M Trim (taken from Move), O Offset (taken from the ring menu), Q Construction; L, C and D are the app's already.
    // Constraints: H, V, I (coincident), T, E (equal: taken from Push pull, which has Shift+E as there), B (parallel), Shift+L, Shift+O, Shift+M, Shift+Q (symmetric), Shift+J (fix). Features: Shift+E Extrude,
    // Shift+F Fillet, Shift+W Revolve, Shift+S Sketch, Shift+X Section view. View: F Zoom to fit, N normal to (the app's already), Shift+1 to Shift+7 (the app's already). S, the shortcut toolbar, is given
    // to nothing (`in_2704`). U Use (the Project tool, built after the table was first made complete). Moved aside (the AI's choice of keys, NOT checked against Onshape: Shift+O and Shift+M are
    // constraints there, so Shift with the letter was not free): the ring menu to K, Move to J. Shift+W and Shift+S are Revolve and Sketch only while game mode is off (in it W and S fly, with Shift too).
    keys: {
      fitAll: ["f"], edge: ["shift+f"], extrude: ["shift+e"], revolve: ["shift+w"], sketchOpen: ["shift+s"], section: ["shift+x"],
      toolRect: ["g"], toolArc: ["a"], trim: ["m"], offset: ["o"], construction: ["q"], project: ["u"], ring: ["k"], move: ["j"],
      cHorizontal: ["h"], cVertical: ["v"], cCoincident: ["i"], cTangent: ["t"], cEqual: ["e"], cParallel: ["b"], cPerpendicular: ["shift+l"], cConcentric: ["shift+o"], cMidpoint: ["shift+m"], cSymmetric: ["shift+q"], cFixed: ["shift+j"],
    },
    notSet: [
      "Ctrl with a right drag pans in Onshape; here Shift with a right drag pans.",
      "M is Trim, O is Offset and E is Equal, as in an Onshape sketch, so here J is Move, K opens the ring menu and Push pull is Shift+E (Extrude in Onshape). A right click opens the ring menu too.",
      "In Onshape a letter means one thing in a sketch and another outside it; here a key is one action's everywhere. A constraint's key acts on what is selected: select first, then press it.",
      "U is Project (Use in Onshape). X (Extend), Shift+C (Chamfer) and the other keys of features are not set: the app has no command of that kind, or no source checked gave the key. X still looks along X.",
      "Z and Shift+Z zoom in Onshape; here Z looks along Z, and the wheel zooms.",
      "Shift+1 to Shift+7 are the standard views, as in Onshape (the order is the app's: front, back, left, right, top, bottom, isometric).",
      "Space clears the selection in Onshape; here it is game mode. S opens the shortcut toolbar there; here it has no action outside game mode.",
      "While game mode is on, W A S D fly, with Shift held too: A is Arc, Shift+W is Revolve and Shift+S is Sketch only while game mode is off.",
      "Tangent, Concentric and Equal length are not made automatically (no source checked says Onshape does): each can be switched on under Constraints made automatically.",
    ],
  },
  {
    // the app's own defaults (the decision: "None is the app's own defaults (constraints offered, never automatic; the simple display)")
    id: "none", label: "None or another",
    autoConstraints: [],
    detailed: false,
    middleButton: "pan",
    wheelReversed: false,
    keys: {},
    notSet: [],
  },
];
