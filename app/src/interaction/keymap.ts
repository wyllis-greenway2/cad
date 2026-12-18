// Which key means which action: data in settings.input.keys, parsed here (ported from the prototype's keymap.mjs). No DOM.
import type { Mods } from "../shared/input.ts";

interface KeyChord { key: string; mod: boolean; shift: boolean; alt: boolean }
/** Parse "mod+shift+z": mod = Ctrl on Windows and Linux, Cmd on Mac (either works). */
function parseKey(spec: string): KeyChord {
  const parts = spec.toLowerCase().split("+");
  return { key: parts[parts.length - 1]!, mod: parts.includes("mod"), shift: parts.includes("shift"), alt: parts.includes("alt") };
}
/** A digit of a binding ("mod+1", "shift+1") is the physical key of the top row, not the character it types: Shift with it types "!" on one keyboard and "/" on another (`in_2705`). */
const DIGIT = /^[0-9]$/;
/** The digit of the top row a key press is on, by the key's place on the keyboard (`code`, "Digit1"), or null. With no `code` told (an input that has none), the character typed if it is a digit. */
export const digitOf = (key: string, code?: string): string | null => (code ? (/^Digit[0-9]$/.test(code) ? code.slice(5) : null) : DIGIT.test(key) ? key : null);
/** The letter a key press is for. A keyboard of another script (Russian, Greek, Arabic, Thai, Hindi, Korean in Hangul mode) or an input method types a character that is not Latin, so the binding "d" would never be found: then the key's place (`code`, "KeyD") says which letter it is on a QWERTY keyboard, which is what its keycap shows beside the local letter. A Latin keyboard (AZERTY, QWERTZ too) keeps the character it types. */
export const letterOf = (key: string, code?: string): string => {
  const typed = key.toLowerCase();
  if (code === undefined || !/^Key[A-Z]$/.test(code)) return typed;
  const notLatin = typed === "process" || typed === "unidentified" || typed === "dead" || ([...key].length === 1 && /[^\u0000-\u007f]/.test(key));
  return notLatin ? code.slice(3).toLowerCase() : typed;
};
const matchKey = (key: string, mods: Mods, spec: string, code?: string): boolean => {
  const k = parseKey(spec);
  if (mods.ctrl !== k.mod || mods.shift !== k.shift || mods.alt !== k.alt) return false;
  return DIGIT.test(k.key) ? digitOf(key, code) === k.key : letterOf(key, code) === k.key;
};
/**
 * The actions that move the view in game mode, and only there (`dec_game_mode_hold_space`). They are a side of their own (`in_2702`: "allow D for dimension when space bar isnt being held down"): a key may be
 * one of these AND one other action's, the first acting only while game mode is on, the second only while it is off. Within a side a key is one action's only.
 */
export const FLY_ACTIONS: readonly string[] = ["flyForward", "flyBack", "flyLeft", "flyRight"];
export const isFlyAction = (action: string): boolean => FLY_ACTIONS.includes(action);
/** The action a key press starts, or null: never one of the flying, which is `flyAction`'s to say (a key the flying has too is this action's while game mode is off, and when it is not held to fly). */
export function keyAction(key: string, mods: Mods, keys: Record<string, string[]>, code?: string): string | null {
  for (const [action, specs] of Object.entries(keys)) if (!isFlyAction(action) && specs.some((s) => matchKey(key, mods, s, code))) return action;
  return null;
}
/** Which way a key flies the view in game mode, or null. Only the recogniser asks, and only while game mode is on. */
export function flyAction(key: string, mods: Mods, keys: Record<string, string[]>, code?: string): string | null {
  for (const action of FLY_ACTIONS) if ((keys[action] ?? []).some((s) => matchKey(key, mods, s, code))) return action;
  return null;
}
