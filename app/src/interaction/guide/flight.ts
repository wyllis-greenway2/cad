// What the guide knows of game mode (`dec_game_mode_lesson`, `in_2707`; the mode itself is `dec_game_mode_hold_space`): whether it is on, and whether in this flight the view has been turned (the pointer, the arrow keys)
// and flown (the flying keys). Game mode is the page's, as the ring is, so the page says when it is on (`learn.ts`), and the turning and the flying are the intents the hands make there (`swivel`, `turn`, `walk`),
// counted here until they are more than a twitch. Each is counted only while the step that asks for it is on show (`Counted`): Space goes down a second before a tag can come, and a hand on the mouse turns the
// view in that second, so counting from Space would pass "Look around" before it was ever read. Pure: a record in, a record out. `read.ts` puts the three facts into the picture's facts, and `observe` says what a change of them shows.
import type { Intent } from "../../shared/input.ts";

export interface Flight {
  /** game mode is on */ on: boolean;
  /** Space has been held for a moment in this flight (a tap is not a hold), or game mode is switched on: said by the page, which has the clock */ held: boolean;
  /** in this flight the view was turned from where the eye is */ looked: boolean;
  /** in this flight the view was moved by each of the four flying keys (forward, left, back, right: the order of `FLY_ORDER`), and for how long (s) */ keys: readonly [boolean, boolean, boolean, boolean]; keySec: readonly [number, number, number, number];
  /** in this flight the view was moved by every one of the flying keys */ flew: boolean;
  /** how far it was turned so far, as pointer travel (px), and how long it was flown (s) */ turnPx: number;
  flySec: number;
}
/** what of a flight is counted now: turning the view while the step that asks for it ("Look around") is on show, flying while its step ("Fly with the keys") is; with neither on show nothing is counted */
export interface Counted { look: boolean; fly: boolean }
export const GROUNDED: Flight = { on: false, held: false, looked: false, keys: [false, false, false, false], keySec: [0, 0, 0, 0], flew: false, turnPx: 0, flySec: 0 };

/** Game mode begins or ends. A flight that begins starts clean; one that ends keeps what was done in it until the next begins, so the picture after it can still say what the flight was. */
export function flightSet(f: Flight, on: boolean): Flight {
  return on === f.on ? f : on ? { ...GROUNDED, on: true } : { ...f, on: false };
}

/**
 * An intent made while flying. `turnPx`: how far the pointer must turn the view before it counts; `radPerPx`: what a pixel of the pointer turns the view by, so the arrow keys (which say radians) are counted
 * on the same scale; `flySec`: how long the flying keys must be held. `count`: what is counted now (the step on show). Outside game mode, and for any other intent, nothing changes (the arrows then orbit the view:
 * that is not looking around in game mode); what is not counted now changes nothing either, so the travel and the time begin when the step that asks for them is shown.
 */
export function flightDid(f: Flight, i: Intent, min: { turnPx: number; radPerPx: number; flySec: number }, count: Counted): Flight {
  if (!f.on) return f;
  if (i.type === "swivel" || (i.type === "turn" && i.eye)) {
    if (!count.look) return f;
    const by = i.type === "swivel" ? Math.hypot(i.dx, i.dy) : Math.hypot(i.right, i.up) / min.radPerPx,
      turnPx = f.turnPx + by;
    return f.looked ? f : { ...f, turnPx, looked: turnPx > min.turnPx };
  }
  if (i.type === "walk" && (i.forward !== 0 || i.right !== 0)) {
    if (!count.fly || f.flew) return f;
    // each flying key is counted by itself (`in_2897`: any one of the four used to count as all of them); the eased speeds are 0 to 1, so past a third is the key being down
    const dirs = [i.forward > 0.3, i.right < -0.3, i.forward < -0.3, i.right > 0.3],
      keySec = f.keySec.map((s, k) => s + (dirs[k] ? Math.max(0, i.dt) : 0)) as unknown as Flight["keySec"],
      keys = keySec.map((s) => s > min.flySec) as unknown as Flight["keys"];
    return { ...f, keySec, keys, flySec: f.flySec + Math.max(0, i.dt), flew: keys.every(Boolean) };
  }
  return f;
}
