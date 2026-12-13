// The first-setup presets (`dec_first_setup_presets`, `in_2693`, `in_2694`): ONE TABLE, to be read and corrected. A preset is a named bundle of ordinary settings and nothing else: the answer to
// "Which CAD program do you know?" (the first visit's card, `ui/guide.ts`) or a press of "Start from a preset" in Settings sets these settings, and each is changed afterwards in Settings as it always was.
// There is no mode behind a preset: nothing in the app asks which one was chosen.
//
// THE VALUES WERE CHECKED AGAINST NAMED SOURCES ON 2026-12-13, by the AI at the owner's request (`in_2702`: "you will have to help me with the presets table, I never used any of those other programs"); the
// sources are in `docs/sources/README.md` ("First-setup presets") and what each said is in `dec_first_setup_presets`. How far that goes: Autodesk's own help pages for Fusion were read; SolidWorks' and Onshape's
// pages could not be opened from the session, so those two rest on search-result excerpts of the vendors' help and of resellers' and third parties' lists. THE RULE OF THE TABLE: a value is set away from the
// app's own default only where a named source says the program does it; where no source was sure, the app's default stands and the line says so. "Close to", never "works like": `notSet` says in plain words
// what of the program's habits is not set or is different here, and it is shown where the preset is taken (the card, after the answer; the Settings page, under the buttons).
// The first visit's card stays switched off (`PRESET_ON_FIRST_VISIT`, `main.ts`) until the owner says it goes on: until then a preset is taken only from Settings.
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
    // Sources: SOLIDWORKS help ("Middle Mouse Button Functions", "Keyboard Shortcuts", "Using Automatic Relations", "Mouse Gestures"), Javelin (the wheel), SOLIDWORKS Club and shortcut-tools.com (D, Ctrl+1..8):
    // search-result excerpts only, no page was opened.
    id: "solidworks", label: "SolidWorks",
    // The vendor's help names horizontal, vertical, coincident, midpoint, perpendicular and tangent as the relations made on a click while drawing. That Automatic Relations is on as installed is from a
    // tutorial's excerpt, not the vendor's page. Parallel, Concentric and Equal length: no source says they are made unasked, so they stay off (the app's default).
    autoConstraints: [...COINCIDENT, "midpoint", "horizontal", "vertical", "perpendicular", "tangent"],
    detailed: true, // (the AI's choice, no source: these programs show every dimension and relation of an open sketch and colour it by its state; the same for the three)
    middleButton: "orbit", // (a middle drag rotates; Ctrl with it pans, as there: the vendor's help)
    wheelReversed: true, // (a notch forward zooms out: Javelin, a reseller; the vendor's help names only the option that turns it round)
    // F is Zoom to fit there (the vendor's help); it is taken from Fillet chamfer, for which no SolidWorks key was found. S, the shortcut bar at the pointer, opens the ring menu, the nearest thing here (the AI's
    // match; S flies back only in game mode). L is Line there and here. D: SolidWorks gives Smart Dimension no key (D moves the confirmation corner), many users set D themselves: the app's D, Dimension, stays.
    // Circle, Rectangle, Extrude, Move: no SolidWorks key was found, the app's C, R, E and M stay.
    keys: { fitAll: ["f"], ring: ["s"] },
    notSet: [
      "Shift with the middle button zooms in SolidWorks; here it pans.",
      "Fillet chamfer has no key (F is Zoom to fit, as in SolidWorks): set one under Keyboard.",
      "Ctrl+1 to Ctrl+8 (the standard views and normal to) cannot be keys here, numbers are typed into the number boxes: X, Y and Z look along an axis and N looks at the selection.",
      "Z and Shift+Z zoom in SolidWorks; here Z looks along Z, and the wheel zooms.",
      "Space opens the view list in SolidWorks; here it is game mode. Enter does not repeat the last command.",
      "S opens the ring menu here, in place of the shortcut bar. There are no mouse gestures: a right drag rotates the view and a right click opens the ring menu.",
      "D is Dimension here; SolidWorks itself gives Smart Dimension no key.",
      "Parallel, Concentric and Equal length are not made automatically (no source checked says SolidWorks does): each can be switched on under Constraints made automatically.",
    ],
  },
  {
    // Sources: Autodesk's help, read: the keyboard shortcuts reference (every key below, and the mouse), the preferences reference, "Constraints in sketches", "AutoConstrain". The wheel and the kinds made
    // while drawing are from excerpts of an Autodesk forum thread and blog posts that could not be opened.
    id: "fusion", label: "Fusion 360",
    // Horizontal and vertical (an Autodesk blog's excerpt), parallel and perpendicular (a forum's excerpt; the help says inferencing suggests perpendicular). Coincident, tangent, concentric and midpoint are
    // from memory only (midpoint needs Shift held, by the help), so they stay off (the app's default).
    autoConstraints: ["horizontal", "vertical", "parallel", "perpendicular"],
    detailed: true,
    middleButton: "pan", // (a middle drag pans there: the help)
    wheelReversed: false, // (NOT SURE: one excerpt of a forum thread says a notch forward zooms out as installed; no help page says which way, so the app's default stands and `notSet` says so)
    // Q is Press Pull there and S the toolbox at the pointer (the ring menu is the nearest thing here, the AI's match). L, C, R, D, E, F, M, Del, Ctrl+Z, Ctrl+Y, Ctrl+C, Ctrl+V and Ctrl+S are the app's already.
    keys: { extrude: ["q"], ring: ["s"] },
    notSet: [
      "Shift with the middle button rotates in Fusion; here it pans. A right drag, or a left drag on an empty spot, rotates.",
      "The wheel is left as the app's (a notch forward zooms in): which way Fusion's goes as installed could not be confirmed. Wheel forward, under Mouse and trackpad, turns it round.",
      "T (Trim), O (Offset), I (Measure), H (Hole), P (Project) and X (Construction) cannot be set as keys here: O opens the ring menu and X looks along X.",
      "S opens the ring menu here, in place of the toolbox.",
      "Only Horizontal, Vertical, Parallel and Perpendicular are made automatically (for the other kinds no source checked says what Fusion does): each can be switched on under Constraints made automatically.",
    ],
  },
  {
    // Sources: Onshape's help ("Keyboard Shortcuts and Hotkeys", "View Navigation and the View Cube", "Automatic Inferencing"), its tech tips and forum, and third-party lists: search-result summaries only,
    // no page was opened.
    id: "onshape", label: "Onshape",
    // Coincident, horizontal, vertical, midpoint, parallel and perpendicular (the help and the forum; on as installed, with no switch). Tangent and Concentric were named by no source: off (the app's default).
    autoConstraints: [...COINCIDENT, "midpoint", "horizontal", "vertical", "parallel", "perpendicular"],
    detailed: true,
    middleButton: "pan", // (a right drag rotates and a middle drag pans there: both are what the app does already)
    wheelReversed: false, // (a notch forward zooms in, by a summary of the help's table: the app's own way. The table had this turned round before 2026-12-13)
    // F is Zoom to fit, Shift+F Fillet, Shift+E Extrude and G the corner rectangle there (R, the centre rectangle there, stays Rectangle here); S, the shortcut toolbar at the pointer, opens the ring menu (the
    // AI's match). D, L, C and N (normal to: Look at the selection) are the app's already.
    keys: { fitAll: ["f"], edge: ["shift+f"], extrude: ["shift+e"], toolRect: ["g"], ring: ["s"] },
    notSet: [
      "Ctrl with a right drag pans in Onshape; here Shift with a right drag pans.",
      "M is Move here; it is Trim in Onshape.",
      "A (Arc), Q (Construction), X (Extend), O (Offset), U (Use), Shift+S (Sketch) and Shift+W (Revolve) cannot be set as keys here: O opens the ring menu and X looks along X.",
      "Z and Shift+Z zoom and Shift+1 to Shift+7 are the standard views in Onshape; here Z looks along Z, and the wheel zooms.",
      "Space clears the selection in Onshape; here it is game mode.",
      "S opens the ring menu here, in place of the shortcut toolbar.",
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
