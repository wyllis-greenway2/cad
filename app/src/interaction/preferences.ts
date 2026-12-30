// The settings page's logic (`dec_settings_page`, `in_661`): which actions have keys and what they are called, turning a key press into the text of a binding ("mod+shift+z") and back into words,
// changing a binding without two actions sharing one (but a Game mode action and one other may: the first acts only in game mode, the second only outside it, `in_2702`), and keeping the person's own bindings. Pure: no DOM.
import type { Mods } from "../shared/input.ts";
import type { AutoKind } from "../shared/settings.ts";
import { AUTO_GUIDE_KINDS } from "../shared/settings.ts";
import type { Preset } from "./presets.ts";
import type { StandardView } from "../shared/input.ts";
import { isFlyAction, digitOf, letterOf } from "./keymap.ts";

export type Keys = Record<string, string[]>;
/**
 * One row of the Keyboard list. `run`: the action is the ring's or the ⋯ list's command of this id, begun by a key as it is by a click there (`in_2705`: "every tool gets a keyboard action"); `view`: it is a
 * standard view. The others are the keys' own (`input/keys.ts`).
 */
export interface KeyAction { id: string; label: string; group: string; run?: string; view?: StandardView }
/**
 * Every action the keyboard can start (the ones `input/keys.ts` knows), in the order the page lists them, with its name there. Those with no key at first are for the person to give one, or for a preset
 * (`presets.ts`): the app's own keys stay few (`in_2704`: "I want to keep my cad bindings sparse and simple and rely more on the screen interface"), and every tool and command of the ring and of the ⋯ list
 * can be given one (`in_2705`). A row with `run` carries the name its command has in the ring. What is left out, and why, is `KEY_LEFT_OUT` below (the AI's choice); the commands on a gear's or a keyed
 * part's own icon are in neither the ring nor the ⋯ list. That nothing else is left out is checked from the ring and the lists themselves (`test/preferences.test.ts`).
 */
export const KEY_ACTIONS: KeyAction[] = [
  { id: "undo", label: "Undo", group: "Edit" }, { id: "redo", label: "Redo", group: "Edit" }, { id: "delete", label: "Delete", group: "Edit" },
  { id: "copy", label: "Copy", group: "Edit" }, { id: "paste", label: "Paste", group: "Edit" }, { id: "duplicate", label: "Duplicate (copy and paste)", group: "Edit" }, { id: "selectAll", label: "Select all bodies", group: "Edit" }, { id: "group", label: "Group", group: "Edit" }, { id: "ungroup", label: "Ungroup", group: "Edit" },
  { id: "cancel", label: "Cancel / close", group: "Edit" },
  { id: "suppress", label: "Suppress / unsuppress step", group: "Edit" }, // (no key at first: the icon is on the step's row in the History list, `dec_feature_history_rows`, `in_2704`)
  // The rows of the ⋯ list by the words they have there since `in_2728` (Open…, Save…; brought together with this list at the merge, `in_2737`). `save` is the row Save…. `open` (Ctrl+O) goes straight to a file
  // of the file system, as it always did: that is the row Browse files… of the list under Open…. `projects` is the row Open… itself (the projects kept here); its id stays, since a person's own keys are kept by it.
  { id: "save", label: "Save", group: "File" }, { id: "open", label: "Browse files", group: "File" },
  { id: "projects", label: "Open (the projects kept here)", group: "File", run: "import" }, { id: "backupAll", label: "Back up all projects", group: "File", run: "backupall" },
  { id: "drawings", label: "Drawings / 3D modeling", group: "File", run: "drawings" }, // (into a drawing from the model, and back to the model from a drawing, `dec_drawings`, `in_2737`; which keys act on a sheet is `sheetkeys.ts`, `in_2739`)
  { id: "scanPart", label: "Image to sketch", group: "File", run: "scan:part" }, // (no key at first, `dec_scan_part`)
  { id: "scanThree", label: "Image to 3D impression", group: "File", run: "scan:three" },
  { id: "scanViews", label: "Views to 3D model", group: "File", run: "scan:views" },
  { id: "projectNew", label: "New project", group: "File", run: "projectnew" },
  { id: "parameters", label: "Parameters", group: "File", run: "parameters" }, { id: "settings", label: "Settings page", group: "File", run: "settingspage" }, { id: "tutorial", label: "Open or close the tutorial", group: "File", run: "learn" }, { id: "helpwindow", label: "Help and feedback", group: "File", run: "help" },
  { id: "clearCache", label: "Clear cache", group: "File", run: "clearAnswers" }, { id: "fullscreen", label: "Full screen", group: "File", run: "fullscreen" },
  // the rows of the ⋯ list's Fabricate (after review: they had no keyboard action)
  { id: "laserCut", label: "Laser cut", group: "Fabricate", run: "laser" }, { id: "laserLayers", label: "Laser layers", group: "Fabricate", run: "laserLayers" }, { id: "laserTable", label: "Laser table", group: "Fabricate", run: "laserTable" },
  { id: "splitScreen", label: "Split part", group: "Fabricate", run: "split:screen" }, // (no key at first, `dec_split_screen`)
  { id: "clearance", label: "Clearance: next value", group: "Fabricate", run: "hard:clearance" }, // (the row steps the model's clearance through its few values, one press each, `in_1097`)
  { id: "toolRect", label: "Rectangle", group: "Sketch" }, { id: "toolCircle", label: "Circle", group: "Sketch" }, { id: "toolLine", label: "Line", group: "Sketch" }, { id: "snapToggle", label: "Snapping on / off", group: "Sketch" }, { id: "dimension", label: "Dimension", group: "Sketch" }, // (Dimension is D, `in_2702`)
  { id: "construction", label: "Construction", group: "Sketch" }, // (no key at first: the switch is on the screen, on the drawing tool's bar and beside the selection, `dec_feature_construction_geometry`, `in_2704`)
  { id: "sketchOpen", label: "Sketch", group: "Sketch", run: "sketch:open" }, // (the ring's pencil: a sketch on the plane or the face selected)
  { id: "toolPolygon", label: "Polygon", group: "Sketch", run: "tool:polygon" }, { id: "toolArc", label: "Arc", group: "Sketch", run: "tool:arc" }, // (the ring calls its arc tool "Curve": the row has the standard term, `dec_standard_terms`; the ring's word is not changed here)
  { id: "toolSpline", label: "Spline", group: "Sketch", run: "tool:spline" }, { id: "trim", label: "Trim", group: "Sketch", run: "tool:trim" }, { id: "partCutter", label: "Part cutter", group: "Shape", run: "tool:cutter" }, { id: "toolConstruction", label: "Construction tool", group: "Sketch", run: "tool:construction" }, { id: "offset", label: "Offset", group: "Sketch", run: "op:offset" }, { id: "project", label: "Project", group: "Sketch", run: "tool:project" }, { id: "text", label: "Text", group: "Sketch", run: "tool:text" }, { id: "offsetPlane", label: "Offset plane", group: "Sketch", run: "op:offsetplane" },
  // the constraints of the ring, by the names they have there (Dimension is the Sketch group's row above)
  { id: "cHorizontal", label: "Horizontal", group: "Constraints", run: "c:horizontal" }, { id: "cVertical", label: "Vertical", group: "Constraints", run: "c:vertical" }, { id: "cParallel", label: "Parallel", group: "Constraints", run: "c:parallel" },
  { id: "cPerpendicular", label: "Perpendicular", group: "Constraints", run: "c:perpendicular" }, { id: "cAngle", label: "Angle", group: "Constraints", run: "c:angle" }, { id: "cCoincident", label: "Coincident", group: "Constraints", run: "c:coincident" },
  { id: "cCollinear", label: "Collinear", group: "Constraints", run: "c:collinear" }, { id: "cTangent", label: "Tangent", group: "Constraints", run: "c:tangent" }, { id: "cConcentric", label: "Concentric", group: "Constraints", run: "c:concentric" },
  { id: "cEqual", label: "Equal", group: "Constraints", run: "c:equal" }, { id: "cMidpoint", label: "Midpoint", group: "Constraints", run: "c:midpoint" }, { id: "cSymmetric", label: "Symmetric", group: "Constraints", run: "c:symmetric" },
  { id: "cFixed", label: "Fix", group: "Constraints", run: "c:fixed" }, { id: "collide", label: "Collide", group: "Constraints", run: "body:hard" },
  { id: "extrude", label: "Push pull", group: "Shape" }, { id: "edge", label: "Fillet chamfer", group: "Shape" }, { id: "move", label: "Move", group: "Shape" }, { id: "rotate", label: "Rotate", group: "Shape" }, { id: "scale", label: "Scale", group: "Shape" }, { id: "align", label: "Align", group: "Shape" }, // (Align has no usual key yet: "a key for Align" is not decided, `dec_body_alignment`)
  { id: "hollow", label: "Hollow", group: "Shape", run: "op:hollow" }, { id: "sculpt", label: "Detail mesh", group: "Shape", run: "tool:sculpt" }, { id: "cage", label: "Smooth cage", group: "Shape", run: "tool:cage" }, { id: "deform", label: "Deform cage", group: "Shape", run: "tool:deform" }, { id: "meshdetail", label: "Mesh detail", group: "Shape", run: "tool:meshdetail" }, { id: "slash", label: "Slash", group: "Shape", run: "tool:slash" }, { id: "molding", label: "Traced trim", group: "Shape", run: "tool:molding" }, { id: "carve", label: "Carve face", group: "Shape", run: "tool:carve" }, { id: "repair", label: "Repair mesh", group: "Shape", run: "mesh:repair" }, { id: "connect", label: "Connect", group: "Fabricate", run: "tool:connect" }, { id: "split", label: "Split body", group: "Shape", run: "op:split" }, { id: "revolve", label: "Revolve", group: "Shape", run: "op:revolve" }, { id: "loft", label: "Loft", group: "Shape", run: "op:loft" }, { id: "sweep", label: "Sweep", group: "Shape", run: "op:sweep" },
  { id: "booleanAdd", label: "Boolean: Add", group: "Shape", run: "combine:add" }, { id: "booleanSubtract", label: "Boolean: Subtract", group: "Shape", run: "combine:subtract" }, { id: "booleanIntersect", label: "Boolean: Intersect", group: "Shape", run: "combine:intersect" }, { id: "booleanParts", label: "Boolean: Parts", group: "Shape", run: "combine:parts" },
  { id: "fasteners", label: "Fastener tool", group: "Shape", run: "tool:fasteners" },
  { id: "clearances", label: "Clearances", group: "Shape", run: "fit:tool" },
  { id: "play", label: "Play", group: "Motion", run: "motion:play" }, { id: "linkJoints", label: "Link joints", group: "Motion", run: "motion:link" },
  { id: "pivot", label: "Pivot / stop turning", group: "Motion", run: "motion:pivot" }, { id: "glue", label: "Glue / unglue", group: "Motion", run: "motion:glue" }, // (one button for a thing and its undoing in the ring, `in_2110`: one key here)
  // the assembly aids of the ring's Move group (`dec_feature_assembly_aids`, `in_2704`): no key at first, as the rest of the ring (`in_2705`)
  { id: "mates", label: "Mates", group: "Motion", run: "assembly:mates" }, { id: "isolate", label: "Isolate / exit isolate", group: "Motion", run: "assembly:isolate" }, { id: "explodedView", label: "Exploded view / assembled view", group: "Motion", run: "assembly:explode" },
  { id: "insertFile", label: "Insert file", group: "Motion", run: "assembly:insert" }, { id: "screwIntoHole", label: "Screw into hole", group: "Motion", run: "assembly:screw" },
  { id: "mirror", label: "Mirror copy", group: "Repeat", run: "op:mirror" }, { id: "linearRepeat", label: "Line repeat", group: "Repeat", run: "op:linear" }, { id: "circularRepeat", label: "Round repeat", group: "Repeat", run: "op:circular" },
  { id: "pathRepeat", label: "Path repeat", group: "Repeat", run: "repeat:path" }, { id: "makeIndependent", label: "Make independent", group: "Repeat", run: "repeat:independent" },
  { id: "selectSimilar", label: "Select similar", group: "Select", run: "select:similar" }, { id: "selectSurface", label: "Same surface", group: "Select", run: "select:surface" },
  { id: "selectFaces", label: "All faces", group: "Select", run: "select:faces" }, { id: "selectEdges", label: "All edges", group: "Select", run: "select:edges" }, { id: "selectVertices", label: "All vertices", group: "Select", run: "select:vertices" },
  { id: "ring", label: "Open the ring menu", group: "View" }, { id: "home", label: "Home view", group: "View" }, { id: "fitAll", label: "Zoom to fit", group: "View" }, { id: "lookX", label: "Look along X", group: "View" }, { id: "lookY", label: "Look along Y", group: "View" }, { id: "lookZ", label: "Look along Z", group: "View" }, { id: "lookN", label: "Look at the selection", group: "View" },
  { id: "section", label: "Cross section", group: "View", run: "view:eye" }, { id: "wireframe", label: "Wireframe / solid", group: "View", run: "view:wireframe" }, { id: "triangles", label: "Mesh triangles", group: "View", run: "view:triangles" }, { id: "hideBody", label: "Hide body", group: "View", run: "view:hide" }, { id: "showHidden", label: "Show hidden bodies", group: "View", run: "view:showhidden" },
  { id: "allConstraints", label: "All constraints", group: "View", run: "view:constraints" }, { id: "showCuts", label: "Show cuts", group: "View", run: "view:cuts" }, { id: "detailedDisplay", label: "Detailed display", group: "View", run: "view:detailed" },
  { id: "measure", label: "Tape measure", group: "View", run: "tape:measure" }, { id: "worldToggle", label: "Show or hide axes and planes", group: "View", run: "world:toggle" }, { id: "groupsList", label: "Groups", group: "View", run: "groups" },
  // the tools of a drawing's sheet (`dec_drawings`, `in_2739`): each is run as its item of the sheet's ring is, on a sheet only (in the model its key says that it is for a drawing); no key at first (`in_2704`).
  // Measure and Delete are the Sketch group's Dimension and the Edit group's Delete, which act on a sheet too (`KEY_OWN`). The ring's eight ratios are one action that steps through them (the AI's choice:
  // a row for each would be eight rows nobody sets), as Clearance steps through its values; it is no item of the ring itself (`drawingtools.ts`, `ringChoice`).
  { id: "sheetNote", label: "Note", group: "Drawing", run: "drawing:note" }, { id: "sheetViews", label: "Add views", group: "Drawing", run: "drawing:views" },
  { id: "sheetScaleFit", label: "Scale: fit all the views to the sheet", group: "Drawing", run: "drawing:scale:fit" }, { id: "sheetScaleTool", label: "Scale tool: drag a view, or type its number", group: "Drawing", run: "drawing:scale:tool" }, { id: "sheetScaleNext", label: "Scale of the view: next value", group: "Drawing", run: "drawing:scale:next" },
  { id: "sheetHidden", label: "Show or hide the hidden lines", group: "Drawing", run: "drawing:hidden" }, { id: "sheetNew", label: "New drawing", group: "Drawing", run: "drawing:new" },
  { id: "sheetExplode", label: "Exploded view", group: "Drawing", run: "drawing:explode" },
  // the seven standard views (`in_2705`): Ctrl and Shift with 1 to 7 at first, in this order
  { id: "viewFront", label: "Front view", group: "Standard views", view: "front" }, { id: "viewBack", label: "Back view", group: "Standard views", view: "back" }, { id: "viewLeft", label: "Left view", group: "Standard views", view: "left" }, { id: "viewRight", label: "Right view", group: "Standard views", view: "right" },
  { id: "viewTop", label: "Top view", group: "Standard views", view: "top" }, { id: "viewBottom", label: "Bottom view", group: "Standard views", view: "bottom" }, { id: "viewIsometric", label: "Isometric view", group: "Standard views", view: "isometric" },
  // (the keys that move the view while game mode is on: set here as the others are, `dec_game_mode_hold_space`, `in_2698`; outside game mode they do nothing, so a key here may be another group's action's too, `in_2702`: D)
  { id: "flyForward", label: "Fly forward", group: "Game mode" }, { id: "flyBack", label: "Fly back", group: "Game mode" }, { id: "flyLeft", label: "Fly left", group: "Game mode" }, { id: "flyRight", label: "Fly right", group: "Game mode" },
];
/**
 * The items of the ring and the rows of the ⋯ list (and of the lists under it) that one of the keys' own actions stands for (`input/keys.ts`): the item's id, and the row of the Keyboard list that does what
 * it does. With the rows that have `run`, this is the whole account of which key action each command has.
 */
export const KEY_OWN: Record<string, string> = {
  "tool:rect": "toolRect", "tool:circle": "toolCircle", "tool:line": "toolLine", "c:dimension": "dimension",
  "op:pushpull": "extrude", "op:edge": "edge", "op:scale": "scale", "op:move": "move", "op:rotate": "rotate", "motion:align": "align",
  "op:copy": "copy", "clipboard:paste": "paste", "select:bodies": "selectAll", "select:group": "group", "select:ungroup": "ungroup",
  "motion:unpivot": "pivot", "motion:unglue": "glue", // (one button for a thing and its undoing, `in_2110`: one key)
  normalTo: "lookN", delete: "delete", browse: "open", export: "save",
  // the ring of a drawing's sheet (`dec_drawings`): Measure is the Dimension key and Delete is Delete, by the keys set here (`main.ts`, `drawingKeys`); Undo, Redo and Cancel act there too
  "drawing:dimension": "dimension", "drawing:delete": "delete",
  // each ratio of the sheet's Scale ring is reached by the one action that steps through them (`in_2739`, the AI's choice)
};
/**
 * What of the ring and of the ⋯ list has NO keyboard action, each with its reason (the AI's choices, for the owner). Everything else there has one: a row with `run`, or one of `KEY_OWN`. The ring of a
 * drawing's sheet has nothing here since `in_2739`: its tools are the Drawing group's rows.
 * `under`: every item of the ring under the item of that id.
 */
export const KEY_LEFT_OUT: { id?: string; under?: string; why: string }[] = [
  { under: "mechanisms", why: "the makers under Models (gears, bearings, drives, wheels: some fifty items, each a dialog of numbers)" },
  { id: "select:drag", why: "a mode turned on from the ring" },
  { id: "fabricate", why: "a row that only opens the Fabricate list: each row of that list has its action" },
  { id: "settings", why: "a row that only opens the Settings list: each row of that list has its action" },
  { id: "build", why: "it says which version is running and does nothing" },
  { id: "drawing:sheet", why: "it only opens the Drawings window at the open sheet's settings (text, lines, paper, projection, title block): values chosen there (`in_2748`, the AI's choice)" },
  { id: "drawing:pages", why: "it only opens the Drawings window at its list of pages: a key for the window, or for the next or the previous page, is for the owner to ask (`in_2748`, the AI's choice)" },
  { under: "drawing:tol", why: "the tolerances of a dimension, among them None: bubbles that stand together, each a size chosen by eye; a key for each is easy to hit by mistake (`in_3125`, the owner: leave them out)" }, // i18n:ok a note for the code, shown to nobody // words:ok a note for the code, shown to nobody
  { under: "colour", why: "the body colours and the glass kinds, among them the usual grey: a set of bubbles that stand together, each a colour or a look chosen by eye; a key for each is easy to hit by mistake (`in_3125`, the owner: leave the usual colour out)" }, // i18n:ok a note for the code, shown to nobody // words:ok a note for the code, shown to nobody
  { id: "recents", why: "it only opens the list of the projects kept here, to choose one by name: Open… has the key" },
];
export const KEY_GROUPS = [...new Set(KEY_ACTIONS.map((a) => a.group))];
/** What the page says under a group's name, where there is something to know before a key is set. */
export const KEY_GROUP_NOTES: Record<string, string> = {
  "Standard views": "Shift with 1 to 7 is the one that always works. Ctrl with 1 to 7 are the same views, but most browsers keep Ctrl+1 to Ctrl+8 for switching their own tabs and never pass them to a page, so they work only where the browser lets them through. A digit is a key only with Ctrl, Shift or Alt held: alone it is a typed number. On a keyboard where Shift with a digit key types the digit itself (French AZERTY), that press is a typed number too: set another key for the view.",
  "Drawing": "These act on a drawing's sheet; in the 3D model their keys say so and do nothing. A key is one action's in both places: a key set here is taken from the action of the model that had it. Undo, Redo, Delete, Dimension (Measure on a sheet), Zoom to fit, the ring's key and the File actions act on a sheet too.", // (`in_2739`)
  "Game mode": "These act only while game mode is on. A key here can also be the key of one action above, which has it while game mode is off.", // (`in_2702`)
};

/** Keys that are not for binding: numbers are typed into a bubble, Tab, Enter, the arrows and Space belong to typing and to the view, and a lone modifier is no key. A digit is one only with a modifier held (`chordOf`). */
const RESERVED = /^([0-9.\-]|Tab|Enter|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Shift|Control|Alt|Meta| |Dead|Unidentified)$/;
/**
 * The binding a key press makes ("mod+shift+z": mod is Ctrl or Cmd), or why it cannot be one. `code` is the key's place on the keyboard (`KeyboardEvent.code`) when the page knows it. A digit of the top row
 * can be a key with Ctrl, Shift or Alt held (`in_2705`): the binding names the digit whatever the press types ("shift+1" for "!"), since the key is found again by its place (`keymap.ts`). Alone it stays a
 * typed number; so does Shift with it on a keyboard where that types the digit.
 */
export function chordOf(key: string, mods: Mods, code?: string): { ok: true; spec: string } | { ok: false; why: string } {
  const held = `${mods.ctrl ? "mod+" : ""}${mods.shift ? "shift+" : ""}${mods.alt ? "alt+" : ""}`;
  const digit = digitOf(key, code);
  if (digit !== null && held) {
    if (code && /^[0-9]$/.test(key) && !mods.ctrl && !mods.alt) return { ok: false, why: "Shift with that key types a number here; hold Ctrl or Alt with it" };
    return { ok: true, spec: `${held}${digit}` };
  }
  if (RESERVED.test(key)) return { ok: false, why: /^[0-9]$/.test(key) ? "a number alone is typed into the number boxes: hold Ctrl, Shift or Alt with it" : /^[.\-]$/.test(key) ? "numbers are typed into the number boxes" : /^(Shift|Control|Alt|Meta)$/.test(key) ? "press a key with it" : "that key is kept for typing and moving the view" };
  const k = letterOf(key, code); // (a letter of another script is the QWERTY letter of its place; W A S D are keys like the others: one set on another action stays the flying's too, each in its own time, `dec_game_mode_hold_space`, `in_2702`)
  return { ok: true, spec: `${held}${k}` };
}
const NAMES: Record<string, string> = { escape: "Esc", delete: "Delete", backspace: "Backspace", " ": "Space", mod: "Ctrl" };
/** A binding as it is read on the page: "mod+shift+z" is "Ctrl+Shift+Z". */
export const specText = (spec: string): string => spec.split("+").map((p) => NAMES[p] ?? (p.length === 1 ? p.toUpperCase() : p[0]!.toUpperCase() + p.slice(1))).join("+");
export const norm = (spec: string): string => { const p = spec.toLowerCase().split("+"); const key = p[p.length - 1]!; return `${p.includes("mod") ? "mod+" : ""}${p.includes("shift") ? "shift+" : ""}${p.includes("alt") ? "alt+" : ""}${key}`; };

/**
 * Which action already has this binding and would lose it to `except`, or null. The Game mode actions are a side of their own (`in_2702`, `keymap.ts`): a key may be one of them and one other action's, so only
 * an action on `except`'s own side is asked (a flying key set on Dimension takes nothing from the flying, and a tool's key set on a flying takes nothing from the tool).
 */
export const takenBy = (keys: Keys, spec: string, except: string): string | null => Object.entries(keys).find(([a, l]) => a !== except && isFlyAction(a) === isFlyAction(except) && l.some((s) => norm(s) === norm(spec)))?.[0] ?? null;
/** The action on the other side that has this binding too (a Game mode action for any other, any other for a Game mode action), or null: nothing is taken from it, the page only says that the key is both. */
export const sharedWith = (keys: Keys, spec: string, action: string): string | null => Object.entries(keys).find(([a, l]) => isFlyAction(a) !== isFlyAction(action) && l.some((s) => norm(s) === norm(spec)))?.[0] ?? null;

/** Give `action` a binding in place of the one it has at `index` (or as one more when `index` is past the end). A binding another action of its side has is taken from it (the page says so). */
export function rebind(keys: Keys, action: string, index: number, spec: string): { keys: Keys; tookFrom: string | null } {
  const tookFrom = takenBy(keys, spec, action);
  const out: Keys = Object.fromEntries(Object.entries(keys).map(([a, l]) => [a, a === tookFrom ? l.filter((s) => norm(s) !== norm(spec)) : [...l]]));
  const mine = out[action] ?? [];
  if (index < mine.length) mine[index] = spec; else if (!mine.some((s) => norm(s) === norm(spec))) mine.push(spec);
  out[action] = [...new Set(mine.map(norm))];
  return { keys: out, tookFrom };
}
/** `action` without the binding at `index`. */
export const unbind = (keys: Keys, action: string, index: number): Keys => ({ ...keys, [action]: (keys[action] ?? []).filter((_, i) => i !== index) });

/** What is kept: only the bindings that differ from the usual ones, so a key the app gives later is not hidden by an old copy. */
export const keysToText = (keys: Keys, usual: Keys): string => JSON.stringify(Object.fromEntries(Object.entries(keys).filter(([a, l]) => JSON.stringify(l) !== JSON.stringify(usual[a] ?? []))));
/**
 * The usual bindings with the kept ones on top (anything unreadable is ignored). A key the app gives later (D for Dimension, `in_2702`) may be one the person had already set on another action of the same
 * side: the person's own stays and the usual one is left out, so that within a side a key is still one action's only (`dec_game_mode_hold_space`, point 8) and no row shows a key that does nothing.
 */
export function keysFromText(text: string | null, usual: Keys): Keys {
  const out: Keys = Object.fromEntries(Object.entries(usual).map(([a, l]) => [a, [...l]]));
  const own: string[] = [];
  try {
    const kept = JSON.parse(text ?? "{}") as Record<string, unknown>;
    for (const [a, l] of Object.entries(kept)) if (KEY_ACTIONS.some((x) => x.id === a) && Array.isArray(l) && l.every((s) => typeof s === "string")) { out[a] = l as string[]; own.push(a); }
  } catch { /* not readable: the usual */ }
  if (own.length === 0) return out;
  const seen = { fly: new Set<string>(), other: new Set<string>() }; // (the person's own actions are asked first, so theirs is the one that stays)
  for (const a of [...own, ...Object.keys(out).filter((x) => !own.includes(x))]) {
    const side = isFlyAction(a) ? seen.fly : seen.other;
    out[a] = (out[a] ?? []).filter((s) => { const n = norm(s); if (side.has(n)) return false; side.add(n); return true; });
  }
  return out;
}
/**
 * Bindings kept from before a key could be a Game mode action's and another's (`in_2702`), mended once (`main.ts`, which keeps that it was done): setting a flying key on another action took it from the
 * flying then, so a person who gave D to Dimension (as the presets' words told them to) has "Fly right" kept with no key. A flying left with no key at all, whose usual key an action of the other side
 * has, is given that key back: both have it now, each in its own time. A flying the person gave another key is left as they set it.
 */
export function flyingGivenBack(keys: Keys, usual: Keys): Keys {
  const out: Keys = Object.fromEntries(Object.entries(keys).map(([a, l]) => [a, [...l]]));
  for (const [a, l] of Object.entries(out)) {
    if (!isFlyAction(a) || l.length > 0) continue;
    out[a] = (usual[a] ?? []).filter((s) => sharedWith(out, s, a) !== null && takenBy(out, s, a) === null);
  }
  return out;
}

/** Which kinds of constraint are made by themselves (`dec_auto_constraint_toggles`): `settings.sketch.autoConstraints`. */
export type Auto = Record<AutoKind, boolean>;
/**
 * The kinds of constraint a snap or a hint offers while a figure is drawn or dragged (`hints.ts`, `snapmap.ts`, `handles.ts`), each with a switch on the page (`dec_auto_constraint_toggles`, `in_2693`, `in_2694`):
 * in the order the page lists them, by the name its bubble and the Constraints list have, with what takes it.
 */
export const AUTO_KINDS: { id: AutoKind; label: string; hint: string }[] = [
  { id: "origin", label: "Fix to origin", hint: "A figure started exactly on the origin is fixed to it." },
  { id: "coincident", label: "Join corners", hint: "A corner dragged exactly onto another corner is joined to it." },
  { id: "onLine", label: "On line", hint: "A point put on a line or an edge stays on it." },
  { id: "onCircle", label: "Coincident with circle", hint: "A point put on a circle, an arc or a round edge stays on it." },
  { id: "midpoint", label: "At the middle", hint: "A point put at the middle of a line stays there." },
  { id: "concentric", label: "Concentric", hint: "A circle moved to another circle's or round edge's centre keeps that centre." },
  { id: "horizontal", label: "Horizontal", hint: "A line drawn level stays level." },
  { id: "vertical", label: "Vertical", hint: "A line drawn upright stays upright." },
  { id: "parallel", label: "Parallel", hint: "A line drawn parallel to another stays parallel to it." },
  { id: "perpendicular", label: "Perpendicular", hint: "A line drawn square to another stays square to it." },
  { id: "tangent", label: "Tangent", hint: "A line, arc or circle put touching a circle stays touching." },
  { id: "equalLength", label: "Equal length", hint: "A line drawn as long as another stays as long as it." },
  // (the two guides, `in_2706`: "yes add the two toggles"; the names are those of their bubbles and of the constraints table, `rows.ts`)
  { id: "sameHeight", label: "Same height", hint: "A point put level with another point, on the dashed guide, stays level with it." },
  { id: "sameAcross", label: "Same position across", hint: "A point placed on the dashed guide above or below another stays in line." },
];
/** What is kept: the kinds that are on, as a list (none on: an empty list). */
export const autoToText = (auto: Auto): string => JSON.stringify(AUTO_KINDS.filter((k) => auto[k.id]).map((k) => k.id));
/**
 * The kinds that are on, from what was kept: a list of kinds; all off when nothing was kept or it cannot be read (the default, `in_2694`). The one switch these were (`hintConstraints`, `in_1329`) kept as a
 * yes ("1" or true) is every kind that switch stood for on: not the two guides added after it (`in_2706`, `AUTO_GUIDE_KINDS`), which stay off until they are set.
 */
export function autoFromText(text: string | null): Auto {
  const all = (on: boolean): Auto => Object.fromEntries(AUTO_KINDS.map((k) => [k.id, on])) as Auto;
  try {
    const kept: unknown = JSON.parse(text ?? "[]");
    if (kept === true || kept === 1) return { ...all(true), ...Object.fromEntries(AUTO_GUIDE_KINDS.map((k) => [k, false])) };
    if (Array.isArray(kept)) return Object.fromEntries(AUTO_KINDS.map((k) => [k.id, kept.includes(k.id)])) as Auto;
  } catch { /* not readable: all off */ }
  return all(false);
}

/**
 * The keys a preset starts from (`dec_first_setup_presets`, `in_2693`, `in_2694`): the usual ones with the preset's added, one at a time, as if each were set by hand on the page (a key another action
 * has moves to the preset's action). A line of the table is left out when its action is not one of the Keyboard list, or when its key is Space. A key that flies the view in game mode can be given
 * (`in_2702`): the flying keeps it, and the preset's action has it while game mode is off.
 */
export function presetKeys(usual: Keys, preset: Pick<Preset, "keys">): Keys {
  let keys: Keys = Object.fromEntries(Object.entries(usual).map(([a, l]) => [a, [...l]]));
  for (const [action, specs] of Object.entries(preset.keys)) {
    if (!KEY_ACTIONS.some((x) => x.id === action)) continue;
    for (const spec of specs) {
      const key = spec.toLowerCase().split("+").pop();
      if (key === " " || key === "space") continue;
      keys = rebind(keys, action, (keys[action] ?? []).length, spec).keys;
    }
  }
  return keys;
}
