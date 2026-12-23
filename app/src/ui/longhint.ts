// LONG INSTRUCTIONS MADE TOLERANT (`in_2808`, `in_2809` item 3): the one place that draws a line of instruction (the bottom bar's words, the bottom line's message, a one-line prompt). A long line WRAPS (it is never cut off at either side); on a
// finger a line longer than SHORT_HINT letters shows its FIRST SENTENCE with a small "more" control that opens the rest and "less" that closes it again; the open or closed state starts over (closed) when the words change; a short line is shown
// whole with no control. The whole text stays in the page (the rest is only not displayed), so a test or a screen reader reads all of it. The words are said for the device in use by `shared/words.ts` and otherwise never changed here. On a mouse the line is shown whole, wrapping when it must.
import { COARSE, TOUCH_MIN } from "./look.ts";
import { RADIUS, SPACE, fontOf } from "../shared/style.ts";
import { forDevice } from "../shared/words.ts";

/** A line this many letters long or shorter is shown whole, with no control (`in_2809` item 3). */
const SHORT_HINT = 60;
/** The tallest a line stands, as a share of the page, before it scrolls inside itself: it never covers the model (`in_2809` item 3). */
const HINT_MAX_HEIGHT = "22vh";
/** Words that end in a full stop without ending the sentence ("e.g. Enter", "vs. the other"). */
const NOT_AN_END = /(?:^|[\s(])(?:e\.g|i\.e|vs|approx|etc|fig|no|cf)$/i;

/**
 * The first sentence of a text and the rest (the rest keeps its leading space, so first + rest is the text). A sentence ends at a stop, question or exclamation mark followed by a space and an upper-case letter (or a digit or a quote
 * and a capital), outside any parenthesis; a stop in "e.g.", a decimal ("0.5 mm": no space after it) or "i.e." is not an end. A text with no such end is all first sentence.
 */
function splitFirstSentence(text: string): { first: string; rest: string } {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "(" || ch === "[") depth++;
    else if ((ch === ")" || ch === "]") && depth > 0) depth--;
    else if (depth === 0 && (ch === "." || ch === "!" || ch === "?") && /\s/.test(text[i + 1] ?? "")) {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j]!)) j++;
      if (j >= text.length) return { first: text, rest: "" }; // (the stop at the very end: nothing follows)
      if (!/^["'(‘“]*[A-Z]/.test(text.slice(j, j + 3))) continue; // (a lower-case word after the stop: the sentence goes on)
      if (ch === "." && NOT_AN_END.test(text.slice(0, i))) continue;
      return { first: text.slice(0, i + 1), rest: text.slice(i + 1) };
    }
  }
  return { first: text, rest: "" };
}

let toggled: () => void = () => {};
/** The page says what to do when a line is opened or closed (its height changes, so the bar's height is published again). */
export function onLongHintToggle(fn: () => void): void { toggled = fn; }

export interface LongHint {
  /** the element to put in the page */
  el: HTMLElement;
  /** Show these words. `collapse`: a long line shows its first sentence and the control (a finger); otherwise the whole line wraps. The same words again change nothing; other words close the line. */
  set(text: string, collapse: boolean): void;
}

/** One line of instruction (see the head of this file). `grow`: let the line take the room of a flex row (the bar's words). */
export function createLongHint(grow = false): LongHint {
  const el = document.createElement("span");
  el.style.cssText = `display:${grow ? "block" : "inline"};white-space:normal;overflow-wrap:anywhere;min-width:0;max-width:100%;${grow ? `flex:0 1 auto;max-height:${HINT_MAX_HEIGHT};overflow-y:auto;` : ""}`;
  const first = document.createElement("span");
  const rest = document.createElement("span");
  rest.style.display = "none";
  const more = document.createElement("button");
  more.type = "button";
  more.style.cssText = `display:none;align-items:center;justify-content:center;margin-left:${SPACE.close};padding:0 ${COARSE ? SPACE.loose : SPACE.row};${COARSE ? `min-height:${TOUCH_MIN}px;min-width:${TOUCH_MIN}px;` : ""}border:0;border-radius:${RADIUS.card};background:transparent;color:inherit;text-decoration:underline;font:${fontOf("body", "strong")};cursor:pointer;vertical-align:middle;touch-action:manipulation`; // (a finger's size, `in_2809` item 3)
  more.addEventListener("pointerdown", (e) => e.stopPropagation());
  let text = "", mode = false, open = false, canOpen = false;
  const draw = (): void => {
    rest.style.display = !canOpen || open ? "inline" : "none";
    more.style.display = canOpen ? "inline-flex" : "none";
    more.textContent = !canOpen ? "" : open ? "less ▴" : "more ▾"; // (no label in the page when there is no control: a mouse line reads as its words only)
    more.setAttribute("aria-expanded", open ? "true" : "false");
    more.setAttribute("aria-label", open ? "Show only the first sentence of the instruction" : "Show the whole instruction");
  };
  more.addEventListener("click", (e) => { e.stopPropagation(); open = !open; draw(); toggled(); });
  el.append(first, rest, more);
  return {
    el,
    set(said: string, collapse: boolean): void {
      const next = forDevice(said); // (the words of the device in use: a finger says tap, the check and the cross where a mouse says click, Enter and Esc; a mouse keeps its words as they are, `in_2809` item 4)
      if (next === text && collapse === mode) return;
      if (next !== text) open = false; // (other words: closed again)
      text = next; mode = collapse;
      const cut = collapse && next.length > SHORT_HINT ? splitFirstSentence(next) : { first: next, rest: "" };
      first.textContent = cut.first;
      rest.textContent = cut.rest; // (the whole text is in the page: the rest is only not displayed while closed)
      canOpen = cut.rest.trim() !== "";
      draw();
    },
  };
}
