// Which key means which action: data in settings.input.keys, parsed here (ported from the prototype's keymap.mjs). No DOM.
import type { Mods } from "../shared/input.ts";

interface KeyChord { key: string; mod: boolean; shift: boolean; alt: boolean }
/** Parse "mod+shift+z": mod = Ctrl on Windows and Linux, Cmd on Mac (either works). */
function parseKey(spec: string): KeyChord {
  const parts = spec.toLowerCase().split("+");
  return { key: parts[parts.length - 1]!, mod: parts.includes("mod"), shift: parts.includes("shift"), alt: parts.includes("alt") };
}
const matchKey = (key: string, mods: Mods, spec: string): boolean => {
  const k = parseKey(spec);
  return key.toLowerCase() === k.key && mods.ctrl === k.mod && mods.shift === k.shift && mods.alt === k.alt;
};
/**
 * The actions that move the view in game mode, and only there (`dec_game_mode_hold_space`). They are a side of their own (`in_2702`: "allow D for dimension when space bar isnt being held down"): a key may be
 * one of these AND one other action's, the first acting only while game mode is on, the second only while it is off. Within a side a key is one action's only.
 */
export const FLY_ACTIONS: readonly string[] = ["flyForward", "flyBack", "flyLeft", "flyRight"];
export const isFlyAction = (action: string): boolean => FLY_ACTIONS.includes(action);
/** The action a key press starts, or null: never one of the flying, which is `flyAction`'s to say (a key the flying has too is this action's while game mode is off, and when it is not held to fly). */
export function keyAction(key: string, mods: Mods, keys: Record<string, string[]>): string | null {
  for (const [action, specs] of Object.entries(keys)) if (!isFlyAction(action) && specs.some((s) => matchKey(key, mods, s))) return action;
  return null;
}
/** Which way a key flies the view in game mode, or null. Only the recogniser asks, and only while game mode is on. */
export function flyAction(key: string, mods: Mods, keys: Record<string, string[]>): string | null {
  for (const action of FLY_ACTIONS) if ((keys[action] ?? []).some((s) => matchKey(key, mods, s))) return action;
  return null;
}
