// A TOOL IN HAND (`dec_tools_in_hand`): Sculpt, a smooth cage, Deform cage, Mesh detail, Slash and Traced trim keep their own work between being chosen and Done. What the bar's two buttons, the keys, Undo, the
// ring and the ⋯ list do with such a tool is said here, once; a tool says only what is its own (`Hand`). The page asks which one is in hand and hands everything to these.
import type { Intent, RawInput } from "../shared/input.ts";
import type { Command } from "../operation/commands.ts";

/** A MODE'S OWN TOOL (`dec_tools_in_hand`): a mode that stays (Sculpt, Spray paint) has tools of its own, taken up and put down inside it. A right click, a long press, Esc, Enter or a click beside
 * what is worked on puts the tool down, keeping what it made, and the mode goes on with an empty hand, which only looks. The tool's icon goes with the pointer. */
export interface Held {
  holding(): boolean;
  /** the icon beside the pointer */
  icon(): string;
  /** the pointer is on what is worked on (or a card of the mode's is open, which a press beside it only closes) */
  over(x: number, y: number): boolean;
  /** what is still being placed is made, and the hand is empty */
  putDown(): void;
}

export interface Hand {
  readonly held?: Held;
  /** its name and icon in the bar, which has its cross and its apply button */
  bar(): { kind: string; label: string };
  /** it draws the model its own way: the model is not picked or lit, and the model's other buttons are put away */
  readonly covers: boolean;
  /** a mode, as a sketch is: a right click, a long press, Esc and Enter do not leave it; its own button does */
  readonly stays?: boolean;
  /** Done: what was made is kept and the tool put down. False when it was refused: the tool stays in hand with all of it. */
  done(): boolean;
  /** the cross: the model is as it was (it may ask first) */
  cancel(): void;
  /** put down with no question and no step: the project is being left */
  drop(): void;
  /** there is work that no History step holds yet */
  changed(): boolean;
  /** Esc, where it does something before cancelling (a list of the tool's own to close) */
  escape?(): void;
  /** the tool's own Undo and Redo; without them they are the app's (each thing done is a step already) */
  step?(which: "undo" | "redo"): void;
  canStep?(): { undo: boolean; redo: boolean };
  /** the step Done would make now, kept in the saved project after each stroke (`dec_tool_drafts`) */
  draft?(): Command | null;
  /** a stroke is under the pointer: no draft is taken of half of it */
  busy?(): boolean;
  /** the pointer and the other keys; true when taken, and the view is not to have it */
  input?(raw: RawInput): boolean;
  /** the ⋯ list or a view action was chosen with the tool still in hand */
  chosen?(): void;
}

/** What a tool in hand lets by: looking, and the page's own small things. */
const PASSES: ReadonlySet<Intent["type"]> = new Set<Intent["type"]>(["orbit", "pan", "zoom", "swivel", "turn", "walk", "look", "fit", "fitAll", "home", "resetView", "standardView", "dragEnd", "hoverEnd", "menuTurn", "fieldFocus", "cancelWork", "learnRestart"]);
/** What would pick or light the model, which is not drawn while a tool covers it. */
const HELD: ReadonlySet<Intent["type"]> = new Set<Intent["type"]>(["hover", "click", "tapAim", "latch", "hold", "holdFlash", "holdHidden", "learnHold", "typed"]);

/** Only looking: it leaves a tool in hand (and the model as it is, for Scan 3 too). */
export const looking = (i: Intent): boolean => PASSES.has(i.type) || i.type === "escape" || i.type === "menu" || (i.type === "runAction" && /^(view:|world:|say:)/.test(i.id));

const escape = (hand: Hand): void => (hand.escape ? hand.escape() : hand.cancel());
/** The mode's tool is put down; false when the hand was empty. */
const emptied = (hand: Hand): boolean => { if (!hand.held?.holding()) return false; hand.held.putDown(); return true; };
/** a press beside what is worked on: a click if it is let go where it was (a drag turns the view) */
let beside: { id: number; x: number; y: number } | null = null;
/** how far the pointer may wander and still have clicked, px */
const CLICK = 5;

/** An intent while `hand` is in hand. True: it is used up; false: the page goes on with it. */
export function handIntent(hand: Hand, i: Intent, listOpen: boolean): boolean {
  if (i.type === "undo" || i.type === "redo") {
    if (!hand.step) return false;
    hand.step(i.type);
    return true;
  }
  if (i.type === "escape" && !listOpen) { escape(hand); return true; }
  if (i.type === "menu" && !i.button && !listOpen) { if (!emptied(hand) && !hand.stays) hand.done(); return true; } // (a right click, or a long press beside the model: the tool is put down and what was made is kept)
  if (HELD.has(i.type)) return hand.covers;
  // (the ⋯ list opens with the tool still in hand, and looking goes on; anything else chosen puts the tool down, keeping what was made, and is then done)
  if (!looking(i)) return !hand.done();
  if (i.type === "menu" || i.type === "runAction") hand.chosen?.();
  return false;
}

/** The pointer and the keys of the view while `hand` is in hand. True: taken. */
export function handRaw(hand: Hand, raw: RawInput, listOpen: boolean): boolean {
  if (raw.kind === "key" && raw.down && !listOpen) { // (an open list takes its own keys)
    if (raw.key === "Escape") { escape(hand); return true; }
    if (raw.key === "Enter") { if (!emptied(hand) && !hand.stays) hand.done(); return true; }
  }
  if (raw.kind === "down") beside = raw.button === 0 && !listOpen && hand.held?.holding() && !hand.held.over(raw.x, raw.y) ? { id: raw.id, x: raw.x, y: raw.y } : null;
  else if ((raw.kind === "up" || raw.kind === "cancel") && beside?.id === raw.id) {
    if (raw.kind === "up" && Math.hypot(raw.x - beside.x, raw.y - beside.y) <= CLICK) emptied(hand);
    beside = null;
  } else if (raw.kind === "move" && beside?.id === raw.id && Math.hypot(raw.x - beside.x, raw.y - beside.y) > CLICK) beside = null;
  return hand.input?.(raw) ?? false;
}
