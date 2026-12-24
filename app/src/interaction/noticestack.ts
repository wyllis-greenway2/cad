/**
 * The bottom line's messages fold away by themselves (`in_3190`): the newest one stands open for a while, then it goes behind the message button of the bar, which opens every message that holds for the state the
 * app is in. A lesson's line (and a message marked `keep`) never folds: the tutorial does not go silent (`in_3020`). Only the timing and the choosing are here; `ui/notices.ts` draws.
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

export function createStack() {
  const came = new Map<string, number>(), read = new Set<string>();
  let all = false, shut = "", held = false;
  return {
    /** `list`: every message that holds now. */
    fold(list: readonly Notice[], now: number): Folding {
      const said = list.filter((n, i) => n.kind === "status" && !!(n.text || [n.action, n.also].some((a) => !!a && !a.icon && !a.bar)) && list.findIndex((m) => m.kind === "status" && m.text === n.text) === i);
      for (const k of [...came.keys()]) if (!said.some((n) => n.text === k)) { came.delete(k); read.delete(k); } // (one that went and comes again is new)
      for (const n of said) if (!came.has(n.text)) came.set(n.text, now);
      if (!said.length) all = false;
      const pinned = said.filter((n) => n.lesson || n.keep);
      const newest = said.filter((n) => !n.lesson && !n.keep).reduce<Notice | null>((a, n) => (!a || came.get(n.text)! > came.get(a.text)! ? n : a), null);
      const until = newest ? came.get(newest.text)! + openFor(newest.text) : 0;
      const open = newest && newest.text !== shut && (held || now < until) ? newest : null;
      const shown = all ? said : pinned.length ? pinned : open ? [open] : [];
      for (const n of shown) read.add(n.text);
      const hidden = said.filter((n) => !shown.includes(n));
      return {
        shown, all, button: all || hidden.length > 0, dot: hidden.some((n) => !read.has(n.text)),
        warn: hidden.some((n) => [n.action, n.also].some((a) => a?.pulse === "warn")),
        next: !all && !held && open && !pinned.length ? until : null,
      };
    },
    /** The message button: every message is opened, or all are shut. */
    toggle(list: readonly Notice[]): void { if (all) this.shut(list); else all = true; },
    /** The cross: folded now, the newest too. */
    shut(list: readonly Notice[]): void {
      all = false; held = false;
      const newest = list.filter((n) => n.kind === "status" && !n.lesson && !n.keep).reduce<string>((a, n) => (a === "" || (came.get(n.text) ?? 0) > (came.get(a) ?? 0) ? n.text : a), "");
      shut = newest;
    },
    /** The pointer is on the line: the open message does not fold under it. */
    hold(on: boolean): void { held = on; },
    /** The same words said again (a refusal, the tool pressed once more): they are new. */
    again(text: string): void { came.delete(text); if (shut === text) shut = ""; },
  };
}
