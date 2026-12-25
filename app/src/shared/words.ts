// WORDS THAT SUIT THE DEVICE (`in_2808`, `in_2809` item 4): ONE place decides the words by the input device. The code writes its instructions once, in the words of a mouse and a keyboard ("click", "right click", "Enter", "Esc",
// "Ctrl+Z"); the place that SHOWS a line (the bottom line, the bar's words, a tooltip, a panel note) hands it to `forDevice`, which says it again for a finger when the hand in use is a finger. The mouse words are never changed: with
// the device "mouse" (the default, and what every test sees) `forDevice` returns its text as it came, byte for byte. Pure (no DOM): `shared/` may be imported by every layer.

/** The input device last used (`main.ts` `lastDevice`: the pointer that came last, so a laptop with a touch screen follows the hand in use). */
export type Device = "mouse" | "touch" | "pen";

let current: Device = "mouse";
/** `main.ts` calls this whenever the device of the last pointer changes. */
export function setDevice(d: Device): void { current = d; }
export function device(): Device { return current; }
/** A finger is the pointer. A pen keeps the mouse words (the same choice the frame and the chips make: `lastDevice === "touch"`). */
export function isTouch(): boolean { return current === "touch"; }

/** One of two texts by the device: `say("click here", "tap here")`. */
export function say<T = string>(mouse: T, touch: T): T { return isTouch() ? touch : mouse; }

/**
 * The repeated words of a mouse and keyboard, and what a finger says in their place (`in_2809` item 4). Only things the screen really has are named: the check and the cross of the full width bar, the Undo button, the Paste item
 * of the Repeat ring, a press and hold for the ring. A key that has no control on a touch screen (Shift, Tab) is not in the table and is left as it is.
 */
export const VERBS = {
  click: { mouse: "click", touch: "tap" },
  clicks: { mouse: "clicks", touch: "taps" },
  clicked: { mouse: "clicked", touch: "tapped" },
  clicking: { mouse: "clicking", touch: "tapping" },
  rightClick: { mouse: "right click", touch: "press and hold" },
  doubleClick: { mouse: "double click", touch: "double tap" },
  enter: { mouse: "Enter", touch: "the pulsing button" },
  esc: { mouse: "Esc", touch: "the cross" },
  undo: { mouse: "Ctrl+Z", touch: "Undo" },
  paste: { mouse: "Ctrl+V", touch: "Paste in the Repeat ring" },
  copy: { mouse: "Ctrl+C", touch: "Copy in the Repeat ring" },
  delete: { mouse: "Delete", touch: "Delete" },
} as const;
export type Verb = keyof typeof VERBS;
/** One word of the table for the device in use (`verb("click")`), or for a device already known (`verb("click", touch)`). */
export function verb(name: Verb, touch: boolean = isTouch()): string { return VERBS[name][touch ? "touch" : "mouse"]; }

/** A rule of the rewrite: the mouse words it finds, what a finger says. `keep`: the result is a name (a button, a ring item) and keeps its capital wherever it stands. */
interface Rule { re: RegExp; to: string; keep?: true }
const V_ = VERBS;
// The order matters: the longest phrase first, the single word last. Each `to` is written in lower case; a capital is given back where the found words began a sentence with one.
const RULES: readonly Rule[] = [
  // what goes: a key with no control on a touch screen and nothing to say in its place
  { re: /\s\(Esc (?:cancels|does the same)\)/g, to: "" },
  { re: /\s\(Tab goes between them\)/g, to: "" },
  { re: /,\s*Tab steps through its options,\s*Shift\+Enter flips a switch/g, to: "" },
  // Enter and Esc become the check and the cross of the bar
  { re: /\bEnter or (?:a |the )?right[- ]click\b/g, to: V_.enter.touch },
  { re: /\bEnter or the pulsing button\b/g, to: V_.enter.touch },
  { re: /\bthe pulsing button or Enter\b/g, to: V_.enter.touch },
  { re: /\bEsc or the cross\b/g, to: V_.esc.touch },
  { re: /\bthe cross on its bar, or Esc\b/g, to: "the cross on its bar" },
  { re: /\bEnter or Esc\b/g, to: `${V_.enter.touch} or ${V_.esc.touch}` },
  { re: /\bEsc to leave\b/g, to: `${V_.esc.touch} leaves` },
  { re: /\b[Pp]ress Enter\b/g, to: `tap ${V_.enter.touch}` },
  { re: /\bEnter\b/g, to: V_.enter.touch },
  { re: /\bEsc\b/g, to: V_.esc.touch },
  { re: /\b[Pp]ress (the check|the cross)\b/g, to: "tap $1" },
  // keys that have a button
  { re: /\bCtrl\+Z undoes it\b/g, to: "Undo takes it back", keep: true },
  { re: /\bCtrl\+Z\b/g, to: V_.undo.touch, keep: true },
  { re: /\bpress Ctrl\+C\b/g, to: `choose ${V_.copy.touch}`, keep: true },
  { re: /\bCtrl\+V\b/g, to: V_.paste.touch, keep: true },
  { re: /\b[Pp]ress [Dd]elete\b/g, to: `choose ${V_.delete.touch}`, keep: true },
  // the mouse's buttons
  { re: /\bthe ring of the right click\b/g, to: "the ring (press and hold)" },
  { re: /\b[Rr]ight[- ]click\b/g, to: V_.rightClick.touch },
  { re: /\b[Dd]ouble[- ]click\b/g, to: V_.doubleClick.touch },
  { re: /\b[Cc]licking\b/g, to: V_.clicking.touch },
  { re: /\b[Cc]licked\b/g, to: V_.clicked.touch },
  { re: /\b[Cc]licks\b/g, to: V_.clicks.touch },
  { re: /\b[Cc]lick\b/g, to: V_.click.touch },
  { re: /\b[Pp]ress(?= to\b| again\b| for\b)/g, to: "tap" },
];

const KEEP = "\u0001kept\u0001"; // (marks a "click" the rewrite must leave alone)
/** Rewrite a text for a finger, always (the caller knows a finger is the pointer: a long press that shows a tooltip). */
export function touchWords(text: string): string {
  let out = text.replace(/Shift ?\+ ?click/g, (m) => m.replace("click", KEEP)); // (a Shift click has no touch way: it is kept as it is, and given back at the end)
  for (const r of RULES) {
    out = out.replace(r.re, (found: string, ...args: unknown[]) => {
      const at = args.find((a): a is number => typeof a === "number") ?? 0;
      const groups = args.filter((a): a is string => typeof a === "string").slice(0, -1); // (the capture groups, not the whole text)
      let to = r.to.replace(/\$(\d)/g, (_m, i: string) => groups[Number(i) - 1] ?? "");
      if (r.keep) return to;
      const startsSentence = at === 0 || /[.!?]\s+$/.test(out.slice(0, at)); // (`out` still holds the text this rule is reading: `at` is a place in it)
      if (to !== "" && /^[A-Z]/.test(found) && startsSentence) to = to.charAt(0).toUpperCase() + to.slice(1);
      return to;
    });
  }
  return out.split(KEEP).join("click");
}

/** The words as the device in use says them: the text as it came for a mouse (identical, byte for byte), rewritten for a finger. Every place that shows a line of instruction goes through this. */
export function forDevice(text: string): string { return isTouch() && text ? touchWords(text) : text; }

/** A message starts with a capital (`in_2671`), but not when it starts with a file's name: "dk-model.stl importiert" keeps the name as the person has it. */
export function capitalFirst(text: string): string { return /^\S+\.[a-z][a-z0-9]{1,7}(?=[\s:,;]|$)/i.test(text) ? text : text.charAt(0).toUpperCase() + text.slice(1); }
