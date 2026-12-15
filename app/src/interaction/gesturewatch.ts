// Gestures that nothing took (`dec_feedback_and_friction` point 3, `in_2799`): what people do from other CAD programs and apps and find nothing here. It watches the raw pointer records and how many intents the recognizer made from
// them, and names a gesture that was made and did nothing: a tap with two fingers (undo in some apps), a tap with three (redo), a double click of the middle button (zoom to fit in some programs). Pure: no browser, no clock of its
// own (the records carry theirs). A long press or a right click that opens nothing is told by the page, which knows the state (`main.ts`).
import type { RawInput } from "../shared/input.ts";

export const GESTURE_TAP_MS = 350;
export const GESTURE_SLOP_PX = 12;
export const MIDDLE_DOUBLE_MS = 450;

export type UnhandledGesture = "twofingertap" | "threefingertap" | "middledoubleclick";

export function createGestureWatch(): { /** `made`: how many intents (other than hover) the recognizer made from this record */ feed(raw: RawInput, made: number): UnhandledGesture | null } {
  const touches = new Map<number, { x: number; y: number }>();
  let start = 0, most = 0, moved = false, intents = 0; // (one touch gesture: from the first finger down to the last up)
  let middle: { x: number; y: number; t: number; intents: number } | null = null, lastMiddle = -Infinity, middleIntents = 0;
  return {
    feed(raw, made) {
      if (raw.kind !== "down" && raw.kind !== "move" && raw.kind !== "up" && raw.kind !== "cancel") return null;
      if (raw.device === "touch") {
        if (raw.kind === "down") { if (!touches.size) { start = raw.t; most = 0; moved = false; intents = 0; } touches.set(raw.id, { x: raw.x, y: raw.y }); most = Math.max(most, touches.size); }
        else if (raw.kind === "move") { const p = touches.get(raw.id); if (p && Math.hypot(raw.x - p.x, raw.y - p.y) > GESTURE_SLOP_PX) moved = true; }
        intents += made;
        if (raw.kind === "up" || raw.kind === "cancel") {
          touches.delete(raw.id);
          if (!touches.size && raw.kind === "up" && most >= 2 && !moved && intents === 0 && raw.t - start <= GESTURE_TAP_MS) return most === 2 ? "twofingertap" : "threefingertap";
        }
        return null;
      }
      if (raw.button === 1) { // the middle button of a mouse: a click with no drag; a second soon after is a double click
        if (raw.kind === "down") { middle = { x: raw.x, y: raw.y, t: raw.t, intents: 0 }; middleIntents = 0; }
        else if (middle) {
          middleIntents += made;
          if (raw.kind === "up") {
            const click = Math.hypot(raw.x - middle.x, raw.y - middle.y) <= GESTURE_SLOP_PX && raw.t - middle.t <= GESTURE_TAP_MS && middleIntents === 0;
            middle = null;
            if (click) { const double = raw.t - lastMiddle <= MIDDLE_DOUBLE_MS; lastMiddle = double ? -Infinity : raw.t; if (double) return "middledoubleclick"; }
          } else if (raw.kind === "cancel") middle = null;
        }
      }
      return null;
    },
  };
}
