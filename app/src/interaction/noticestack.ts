/**
 * The bottom line's messages fold away by themselves (`in_3190`): the newest one stands open for a while, then it goes behind the message button of the bar, which opens every message that holds for the state the
 * app is in. A lesson's line (and a message marked `keep`) never folds by itself: the tutorial does not go silent (`in_3020`). Every message has a cross that dismisses it (`in_3488`): one that only informs is gone until
 * it is said again; one the person still needs (a lesson's words, a message that holds a button or is marked `keep`) is put away behind the message button. Only the timing and the choosing are here; `ui/notices.ts` draws.
 */
import type { Notice } from "./notice.ts";

/** How long a new message stands open: longer for a long one (ms). */
export const openFor = (text: string): number => Math.max(6000, text.length * 80);

export interface Folding {
  /** the messages to draw, in order */
  shown: Notice[];
  /** there is something for the message button to open or shut */
  button: boolean;
  /** all of them are open (the button was pressed) */
  all: boolean;
  /** a message has come that was never on the page */
  dot: boolean;
  /** one not on the page has a button that asks to be pressed (the unsaved work) */
  warn: boolean;
  /** when to draw again (the open one folds then), or null */
  next: number | null;
}

/** The person still needs it after its cross: a lesson's words, or a message with a button of its own after the words (those of the bar's row stay in the row whatever happens to the words). */
export const stillNeeded = (n: Notice): boolean => !!(n.lesson || n.keep || [n.action, n.also].some((a) => !!a && !a.icon && !a.bar));

/** The presses that do something: a message still on the line after one was said by it, so it is shown again though folded or dismissed. Looking about, hovering and holding say nothing. */
const SAYS: ReadonlySet<string> = new Set(["click", "runAction", "undo", "redo", "delete", "dragEnd", "relation", "panelRow", "panelAction", "stepSet", "stepMove", "stepInsert", "stepLink", "paramSet", "paramRemove", "rename", "overrideRefusal", "addReadOnly", "moveMated"]);
export const saysAgain = (intent: string): boolean => SAYS.has(intent);

export function createStack() {
  const came = new Map<string, number>(), read = new Set<string>(), gone = new Set<string>(), put = new Set<string>();
  let all = false, shut = "", held = false, lessonPut = ""; // (the lesson's line that was put away is remembered while a refusal stands in its place: only other words of the lesson bring the line back)
  const isPut = (n: Notice): boolean => (n.lesson ? n.text === lessonPut : put.has(n.text));
  const newestOf = (list: readonly Notice[]): Notice | null => list.filter((n) => n.kind === "status" && !n.lesson && !n.keep && came.has(n.text)).reduce<Notice | null>((a, n) => (!a || came.get(n.text)! > came.get(a.text)! ? n : a), null);
  return {
    /** `list`: every message that holds now. */
    fold(list: readonly Notice[], now: number): Folding {
      const holding = list.filter((n, i) => n.kind === "status" && !!(n.text || [n.action, n.also].some((a) => !!a && !a.icon && !a.bar)) && list.findIndex((m) => m.kind === "status" && m.text === n.text) === i);
      for (const k of [...came.keys()]) if (!holding.some((n) => n.text === k)) { came.delete(k); read.delete(k); gone.delete(k); put.delete(k); } // (one that went and comes again is new)
      for (const n of holding) if (!came.has(n.text)) came.set(n.text, now);
      if (holding.some((n) => n.lesson && n.text !== lessonPut)) lessonPut = "";
      const said = holding.filter((n) => !gone.has(n.text));
      if (all && !said.some((n) => !isPut(n))) all = false;
      const pinned = said.filter((n) => (n.lesson || n.keep) && !isPut(n));
      const newest = newestOf(holding); // (the dismissed one too: an older message does not come up in its place)
      const until = newest ? came.get(newest.text)! + openFor(newest.text) : 0;
      const open = newest && !gone.has(newest.text) && !isPut(newest) && newest.text !== shut && (held || now < until) ? newest : null;
      const shown = all ? said.filter((n) => !isPut(n)) : pinned.length ? pinned : open ? [open] : [];
      for (const n of shown) read.add(n.text);
      const hidden = said.filter((n) => !shown.includes(n));
      return {
        shown, all, button: all || hidden.length > 0, dot: hidden.some((n) => !read.has(n.text)),
        warn: hidden.some((n) => [n.action, n.also].some((a) => a?.pulse === "warn")),
        next: !all && !held && open && !pinned.length ? until : null,
      };
    },
    /** The message button: every message is opened (those put away with their cross too), or all are shut. */
    toggle(list: readonly Notice[]): void { if (all) this.shut(list); else { all = true; put.clear(); lessonPut = ""; } },
    /** All are folded now, the newest too. */
    shut(list: readonly Notice[]): void {
      all = false; held = false;
      shut = newestOf(list)?.text ?? "";
    },
    /** The cross of one message. */
    dismiss(n: Notice, list: readonly Notice[]): void {
      held = false;
      shut = newestOf(list)?.text ?? "";
      if (!stillNeeded(n)) gone.add(n.text);
      else if (n.lesson) lessonPut = n.text;
      else put.add(n.text);
    },
    /** The pointer is on the line: the open message does not fold under it. */
    hold(on: boolean): void { held = on; },
    /** The same words said again (a refusal, the tool pressed once more): they are new. */
    again(text: string): void { came.delete(text); gone.delete(text); put.delete(text); if (lessonPut === text) lessonPut = ""; if (shut === text) shut = ""; },
  };
}

/** The cross of a message that stands by itself (the refusal's pill, a `done` notice): it stays away while the same one holds; another one, or the same after it went, is shown. */
export function createDismissal() {
  let now: string | null = null, away: string | null = null;
  return {
    /** `key`: what holds now (null: nothing). Returns whether it was dismissed. */
    hidden(key: string | null): boolean { now = key; if (key !== away) away = null; return away !== null; },
    dismiss(): void { away = now; },
    /** The same thing happened again. */
    again(): void { away = null; },
  };
}
