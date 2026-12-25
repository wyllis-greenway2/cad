// THE ONE NOTIFICATION DESCRIPTION (`in_665`, `dec_ui_unification`): everything the app tells the person while they work, as one list that one renderer (`ui/notices.ts`) draws. A message of the status line, a refused
// change with its way through, the help on an arrow and the "working" sign are all `Notice`s: what each is (its kind), what it says, where it stands, and the button it offers (what it sends back is an intent).
// The interaction layer makes them; nothing draws a message of its own any more.
import type { Vec3 } from "../math/vec.ts";
import type { Intent } from "../shared/input.ts";

export type NoticeKind =
  | "status" // a sentence about what just happened or why something cannot be done: the bottom line
  | "refusal" // a change that was refused, beside the constraint that stopped it, with a button that goes through (`in_366`)
  | "help" // a few words on an arrow ("pull to copy", `in_236`)
  | "done" // something the app did by itself, said with a button that takes it back ("Sketch hidden after extrude", Show; `in_1997`)
  | "busy"; // the kernel is working
export interface NoticeAction { label: string; /** the button stands in the bar's row with the others, with its words (Link, Edit "Sketch 1", the screw), not after the words of the status line (`in_2979`) */ bar?: true; title: string; /** an icon key: the button is only the round icon, the label its tooltip's name (the cross section plane's one button, `in_2816`) */ icon?: string; /** what pressing it sends */ intent?: Intent; /** or what pressing it runs (a question the page itself waits on, `in_2725`) */ run?: () => void; /** what the pointer being on the notice sends, to keep it from fading */ hold?: Intent; /** the button breathes yellow: something is not saved (`in_3019`) */ pulse?: "warn" }
export interface Notice { kind: NoticeKind; text: string; /** a lesson's line on a phone: never folded away by itself, the tutorial's words stay on the page while it runs (`in_3033`) */ lesson?: true; /** never folded away by itself: its words and its button are one sentence (the tutorial's "your model is hidden") */ keep?: true; /** said whole, with no "more" control on a finger (a lesson's words) */ whole?: true; /** a `done` notice that stands by the ⋯ button (right) instead of the History icon (left): the arrow points at it; `env`: under the guide bar's button of the way of working, the arrow pointing up at it (`in_2875`) */ side?: "menu" | "env"; /** a place on the page (pixels) it slides in from, when it did not come from a place in the scene */ fromPage?: [number, number]; /** a place in the scene it stands at (help) */ at?: Vec3; /** the constraint whose bubble it stands beside (a refusal) */ beside?: string; action?: NoticeAction; /** a second button of a refusal, or of a `done` notice (a move the mates refused: "Move the mated bodies with it", `in_2691` question 18 b) */ also?: NoticeAction; /** a busy notice for the picture of an operation being dragged (`dec_arrow_ghost`): shown only after a longer wait than the working sign, and after a shorter one when the kernel's last answer was slow */ soon?: boolean; /** the kernel's last answer took long, so this one will too: the sign shows sooner */ slow?: boolean }

/** The notices of a frame, in the order they are drawn. At most one of each kind. */
/** A kernel answer that took longer than this (ms) makes the next one of the same drag be announced sooner (`dec_arrow_ghost`). */
export const SLOW_ANSWER_MS = 400;
export function noticesOf(f: { message: string; refusal: { text: string; button: string; beside: string; second?: string; readOnly?: "button" | "second" } | null; helper: { at: Vec3; text: string } | null; busy: boolean; refining?: boolean; slow?: boolean; /** what the app did by itself, and the button that takes it back */ done?: Notice | null; /** what the working sign says (a model made in pieces says how far it is) */ busyText?: string }, cont: Notice | null = null): Notice[] {
  const out: Notice[] = [];
  if (f.refusal) {
    const r = f.refusal, hold = { type: "holdFlash" } as const, readOnly = { title: "Add as a number that follows the drawing", intent: { type: "addReadOnly" }, hold } as const;
    const also = r.second ? (r.readOnly === "second" ? { label: r.second, ...readOnly } : { label: r.second, title: "Move mated bodies together; the mates stay", intent: { type: "moveMated" } as const, hold }) : null;
    out.push({ kind: "refusal", text: r.text, beside: r.beside, action: r.readOnly === "button" ? { label: r.button, ...readOnly } : { label: r.button, title: "Delete the blocking constraints and make the change", intent: { type: "overrideRefusal" }, hold }, ...(also ? { also } : {}) });
  }
  else if (f.message) { out.push({ kind: "status", text: f.message }); if (cont) out.push(cont); } // (the message has the line; what is selected keeps its buttons in the bar's row, the pencil and the eye of a sketch, `in_3185`)
  else if (cont) out.push(cont); // (a sketch is selected: the bottom line says which and offers to go on in it, `in_2143`)
  if (f.done) out.push(f.done);
  if (f.helper) out.push({ kind: "help", text: f.helper.text, at: f.helper.at });
  if (f.busy) out.push({ kind: "busy", text: f.busyText ?? "Working…", action: { label: "Cancel", title: "Stop and take it back (Esc)", intent: { type: "cancelWork" } }, ...(f.refining && !f.busyText ? { soon: true, ...(f.slow ? { slow: true } : {}) } : {}) });
  return out;
}
