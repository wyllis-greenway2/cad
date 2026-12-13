// What the guide knows of game mode (`dec_game_mode_lesson`, `in_2707`; the mode itself is `dec_game_mode_hold_space`): whether it is on, and whether in this flight the view has been turned (the pointer, the arrow keys)
// and flown (the flying keys). Game mode is the page's, as the ring is, so the page says when it is on (`learn.ts`), and the turning and the flying are the intents the hands make there (`swivel`, `turn`, `walk`),
// counted here until they are more than a twitch. Pure: a record in, a record out. `read.ts` puts the three facts into the picture's facts, and `observe` says what a change of them shows.
import type { Intent } from "../../shared/input.ts";

export interface Flight {
  /** game mode is on */ on: boolean;
  /** in this flight the view was turned from where the eye is */ looked: boolean;
  /** in this flight the view was moved by the flying keys */ flew: boolean;
  /** how far it was turned so far, as pointer travel (px), and how long it was flown (s) */ turnPx: number;
  flySec: number;
}
export const GROUNDED: Flight = { on: false, looked: false, flew: false, turnPx: 0, flySec: 0 };

/** Game mode begins or ends. A flight that begins starts clean; one that ends keeps what was done in it until the next begins, so the picture after it can still say what the flight was. */
export function flightSet(f: Flight, on: boolean): Flight {
  return on === f.on ? f : on ? { ...GROUNDED, on: true } : { ...f, on: false };
}

/**
 * An intent made while flying. `turnPx`: how far the pointer must turn the view before it counts; `radPerPx`: what a pixel of the pointer turns the view by, so the arrow keys (which say radians) are counted
 * on the same scale; `flySec`: how long the flying keys must be held. Outside game mode, and for any other intent, nothing changes (the arrows then orbit the view: that is not looking around in game mode).
 */
export function flightDid(f: Flight, i: Intent, min: { turnPx: number; radPerPx: number; flySec: number }): Flight {
  if (!f.on) return f;
  if (i.type === "swivel" || (i.type === "turn" && i.eye)) {
    const by = i.type === "swivel" ? Math.hypot(i.dx, i.dy) : Math.hypot(i.right, i.up) / min.radPerPx,
      turnPx = f.turnPx + by;
    return f.looked ? f : { ...f, turnPx, looked: turnPx > min.turnPx };
  }
  if (i.type === "walk" && (i.forward !== 0 || i.right !== 0)) {
    const flySec = f.flySec + Math.max(0, i.dt);
    return f.flew ? f : { ...f, flySec, flew: flySec > min.flySec };
  }
  return f;
}
