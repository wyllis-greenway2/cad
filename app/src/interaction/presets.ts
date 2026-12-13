// The first-setup presets (`dec_first_setup_presets`, `in_2693`, `in_2694`): ONE TABLE, to be read and corrected. A preset is a named bundle of ordinary settings and nothing else: the answer to
// "Which CAD program do you know?" (the first visit's card, `ui/guide.ts`) or a press of "Start from a preset" in Settings sets these settings, and each is changed afterwards in Settings as it always was.
// There is no mode behind a preset: nothing in the app asks which one was chosen.
//
// EVERY VALUE BELOW IS THE AI'S PROPOSAL, NOT THE OWNER'S (the decision's "Not decided: what each program's preset holds, setting by setting"): written from what those programs do as installed, as far as
// the AI knows it, and not checked against them. "Close to", never "works like": `notSet` says in plain words what of the program's habits the app has no setting for, and it is shown where the preset is taken (the card, after the answer; the Settings page, under the buttons).
// The first visit's card is switched off (`PRESET_ON_FIRST_VISIT`, `main.ts`) until the owner has read this table: until then a preset is taken only from Settings.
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
   * Only actions of the Keyboard list (`KEY_ACTIONS`); a key that flies the view in game mode (W A S D) or Space is never given (`presetKeys` leaves such a line out).
   */
  keys: Record<string, string[]>;
  /** what of the program's habits is NOT set, because the app has no setting for it or the key is not free: said on the card and on the Settings page when the preset is taken */
  notSet: string[];
}

/** The kinds those three programs make while a sketch is drawn: every kind the app offers but Equal length (none of the three makes that one unasked, as far as the AI knows). */
const INFERRED: AutoKind[] = ["origin", "coincident", "onLine", "onCircle", "midpoint", "concentric", "horizontal", "vertical", "parallel", "perpendicular", "tangent"];

export const PRESETS: Preset[] = [
  {
    id: "solidworks", label: "SolidWorks",
    autoConstraints: INFERRED,
    detailed: true,
    middleButton: "orbit", // (a middle drag rotates; Ctrl with it pans, as there)
    wheelReversed: true, // (a notch forward zooms out)
    keys: { fitAll: ["f"] }, // (F is Zoom to fit there; it is taken from Fillet chamfer, which SolidWorks gives no key)
    notSet: [
      "Shift with the middle button zooms in SolidWorks; here it pans.",
      "Fillet chamfer has no key (its F is Zoom to fit, as in SolidWorks): set one under Keyboard.",
      "Ctrl+8 (normal to) cannot be a key here, numbers are typed into the number boxes: N looks at the selection.",
      "The S shortcut bar and mouse gestures: the O key and a right click open the ring menu instead.",
    ],
  },
  {
    id: "fusion", label: "Fusion 360",
    autoConstraints: INFERRED,
    detailed: true,
    middleButton: "pan", // (a middle drag pans there)
    wheelReversed: true, // (a notch forward zooms out, as Fusion is installed)
    keys: { extrude: ["q"] }, // (Q is Press Pull there; E stays too. L, R, C, F and M are already the app's)
    notSet: [
      "Shift with the middle button rotates in Fusion; here it pans. A right drag, or a left drag on an empty spot, rotates.",
      "D for Dimension: D flies the view in game mode, so Dimension has no key. Set one under Keyboard.",
    ],
  },
  {
    id: "onshape", label: "Onshape",
    autoConstraints: INFERRED,
    detailed: true,
    middleButton: "pan", // (a right drag rotates and a middle drag pans there: both are what the app does already)
    wheelReversed: true, // (a notch forward zooms out, as Onshape starts)
    keys: { fitAll: ["f"], edge: ["shift+f"], extrude: ["shift+e"] }, // (F is Zoom to fit, Shift+F Fillet and Shift+E Extrude there; N, normal to, is already the app's Look at the selection)
    notSet: [
      "D for Dimension: D flies the view in game mode, so Dimension has no key. Set one under Keyboard.",
      "Ctrl with a right drag pans in Onshape; here Shift with a right drag pans.",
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
