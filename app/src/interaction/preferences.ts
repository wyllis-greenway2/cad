// The settings page's logic (`dec_settings_page`, `in_661`): which actions have keys and what they are called, turning a key press into the text of a binding ("mod+shift+z") and back into words,
// changing a binding without two actions sharing one, and keeping the person's own bindings. Pure: no DOM.
import type { Mods } from "../shared/input.ts";
import type { AutoKind } from "../shared/settings.ts";
import type { Preset } from "./presets.ts";

export type Keys = Record<string, string[]>;
/** Every action the keyboard can start (the ones `input/keys.ts` knows), in the order the page lists them, with its name there. Those with no key at first are for the person to give one. */
export const KEY_ACTIONS: { id: string; label: string; group: string }[] = [
  { id: "undo", label: "Undo", group: "Edit" }, { id: "redo", label: "Redo", group: "Edit" }, { id: "delete", label: "Delete", group: "Edit" },
  { id: "copy", label: "Copy", group: "Edit" }, { id: "paste", label: "Paste", group: "Edit" }, { id: "duplicate", label: "Duplicate (copy and paste)", group: "Edit" }, { id: "selectAll", label: "Select all bodies", group: "Edit" }, { id: "group", label: "Group", group: "Edit" }, { id: "ungroup", label: "Ungroup", group: "Edit" },
  { id: "cancel", label: "Cancel / close", group: "Edit" },
  { id: "save", label: "Export", group: "File" }, { id: "open", label: "Import", group: "File" }, // (Save and Open are Export and Import, `in_1083`: the keys stay)
  { id: "toolRect", label: "Rectangle", group: "Sketch" }, { id: "toolCircle", label: "Circle", group: "Sketch" }, { id: "toolLine", label: "Line", group: "Sketch" }, { id: "snapToggle", label: "Snapping on / off", group: "Sketch" }, { id: "dimension", label: "Dimension", group: "Sketch" },
  { id: "extrude", label: "Push pull", group: "Shape" }, { id: "edge", label: "Fillet chamfer", group: "Shape" }, { id: "move", label: "Move", group: "Shape" }, { id: "rotate", label: "Rotate", group: "Shape" }, { id: "scale", label: "Scale", group: "Shape" }, { id: "align", label: "Align", group: "Shape" }, // (Align has no usual key yet: "a key for Align" is not decided, `dec_body_alignment`)
  { id: "ring", label: "Open the ring menu", group: "View" }, { id: "home", label: "Home view", group: "View" }, { id: "fitAll", label: "Zoom to fit", group: "View" }, { id: "lookX", label: "Look along X", group: "View" }, { id: "lookY", label: "Look along Y", group: "View" }, { id: "lookZ", label: "Look along Z", group: "View" }, { id: "lookN", label: "Look at the selection", group: "View" },
  // (the keys that move the view while game mode is on: set here as the others are, `dec_game_mode_hold_space`, `in_2698`; outside game mode they do nothing)
  { id: "flyForward", label: "Fly forward", group: "Game mode" }, { id: "flyBack", label: "Fly back", group: "Game mode" }, { id: "flyLeft", label: "Fly left", group: "Game mode" }, { id: "flyRight", label: "Fly right", group: "Game mode" },
];
export const KEY_GROUPS = [...new Set(KEY_ACTIONS.map((a) => a.group))];

/** Keys that are not for binding: numbers are typed into a bubble, Tab, Enter, the arrows and Space belong to typing and to the view, and a lone modifier is no key. */
const RESERVED = /^([0-9.\-]|Tab|Enter|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Shift|Control|Alt|Meta| |Dead|Unidentified)$/;
/** The binding a key press makes ("mod+shift+z": mod is Ctrl or Cmd), or why it cannot be one. */
export function chordOf(key: string, mods: Mods): { ok: true; spec: string } | { ok: false; why: string } {
  if (RESERVED.test(key)) return { ok: false, why: /^[0-9.\-]$/.test(key) ? "numbers are typed into the bubbles" : /^(Shift|Control|Alt|Meta)$/.test(key) ? "press a key with it" : "that key is kept for typing and moving the view" };
  const k = key.toLowerCase(); // (W A S D are keys like the others now: one set on another action is taken from the flying it had, which the page says, `dec_game_mode_hold_space`)
  return { ok: true, spec: `${mods.ctrl ? "mod+" : ""}${mods.shift ? "shift+" : ""}${mods.alt ? "alt+" : ""}${k}` };
}
const NAMES: Record<string, string> = { escape: "Esc", delete: "Delete", backspace: "Backspace", " ": "Space", mod: "Ctrl" };
/** A binding as it is read on the page: "mod+shift+z" is "Ctrl+Shift+Z". */
export const specText = (spec: string): string => spec.split("+").map((p) => NAMES[p] ?? (p.length === 1 ? p.toUpperCase() : p[0]!.toUpperCase() + p.slice(1))).join("+");
const norm = (spec: string): string => { const p = spec.toLowerCase().split("+"); const key = p[p.length - 1]!; return `${p.includes("mod") ? "mod+" : ""}${p.includes("shift") ? "shift+" : ""}${p.includes("alt") ? "alt+" : ""}${key}`; };

/** Which action already has this binding (other than `except`), or null. */
export const takenBy = (keys: Keys, spec: string, except: string): string | null => Object.entries(keys).find(([a, l]) => a !== except && l.some((s) => norm(s) === norm(spec)))?.[0] ?? null;

/** Give `action` a binding in place of the one it has at `index` (or as one more when `index` is past the end). A binding another action has is taken from it (the page says so). */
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
/** The usual bindings with the kept ones on top (anything unreadable is ignored). */
export function keysFromText(text: string | null, usual: Keys): Keys {
  const out: Keys = Object.fromEntries(Object.entries(usual).map(([a, l]) => [a, [...l]]));
  try {
    const kept = JSON.parse(text ?? "{}") as Record<string, unknown>;
    for (const [a, l] of Object.entries(kept)) if (KEY_ACTIONS.some((x) => x.id === a) && Array.isArray(l) && l.every((s) => typeof s === "string")) out[a] = l as string[];
  } catch { /* not readable: the usual */ }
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
  { id: "concentric", label: "Concentric", hint: "A circle whose centre was taken to another circle's centre, or a round edge's, keeps that centre." },
  { id: "horizontal", label: "Horizontal", hint: "A line drawn level stays level." },
  { id: "vertical", label: "Vertical", hint: "A line drawn upright stays upright." },
  { id: "parallel", label: "Parallel", hint: "A line drawn parallel to another stays parallel to it." },
  { id: "perpendicular", label: "Perpendicular", hint: "A line drawn square to another stays square to it." },
  { id: "tangent", label: "Tangent", hint: "A line, an arc or a circle taken to where it touches a circle stays touching it." },
  { id: "equalLength", label: "Equal length", hint: "A line drawn as long as another stays as long as it." },
];
/** What is kept: the kinds that are on, as a list (none on: an empty list). */
export const autoToText = (auto: Auto): string => JSON.stringify(AUTO_KINDS.filter((k) => auto[k.id]).map((k) => k.id));
/**
 * The kinds that are on, from what was kept: a list of kinds; all off when nothing was kept or it cannot be read (the default, `in_2694`). The one switch these were (`hintConstraints`, `in_1329`) kept as a
 * yes ("1" or true) is every kind on.
 */
export function autoFromText(text: string | null): Auto {
  const all = (on: boolean): Auto => Object.fromEntries(AUTO_KINDS.map((k) => [k.id, on])) as Auto;
  try {
    const kept: unknown = JSON.parse(text ?? "[]");
    if (kept === true || kept === 1) return all(true);
    if (Array.isArray(kept)) return Object.fromEntries(AUTO_KINDS.map((k) => [k.id, kept.includes(k.id)])) as Auto;
  } catch { /* not readable: all off */ }
  return all(false);
}

/** The actions whose keys fly the view in game mode: a preset never takes one of their keys (`dec_first_setup_presets`; they are W A S D unless the person set others, `dec_game_mode_hold_space`). */
const FLY_ACTIONS = ["flyForward", "flyBack", "flyLeft", "flyRight"];
/**
 * The keys a preset starts from (`dec_first_setup_presets`, `in_2693`, `in_2694`): the usual ones with the preset's added, one at a time, as if each were set by hand on the page (a key another action
 * has moves to the preset's action). A line of the table is left out when its action is not one of the Keyboard list, or when its key is Space or a key that flies the view in game mode.
 */
export function presetKeys(usual: Keys, preset: Pick<Preset, "keys">): Keys {
  let keys: Keys = Object.fromEntries(Object.entries(usual).map(([a, l]) => [a, [...l]]));
  for (const [action, specs] of Object.entries(preset.keys)) {
    if (!KEY_ACTIONS.some((x) => x.id === action)) continue;
    for (const spec of specs) {
      const owner = takenBy(keys, spec, action);
      const key = spec.toLowerCase().split("+").pop();
      if (key === " " || key === "space" || (owner !== null && FLY_ACTIONS.includes(owner))) continue;
      keys = rebind(keys, action, (keys[action] ?? []).length, spec).keys;
    }
  }
  return keys;
}
