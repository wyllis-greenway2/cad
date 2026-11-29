// What the info bar says of its subject (`dec_three_surfaces`): one row below the subject, what is so of it and what could be added (the kinds of a pick on a body, the number of an operation). The offers of a sketch are marks, not the bar's (`offers.ts`, `marks.ts`).
import type { Bubble } from "./bubbles.ts";

/** one button or word of the bar: a bubble's id, icon, words and tone */
export type BarItem = Pick<Bubble, "id" | "icon" | "title" | "tone">;

/** what the info bar says of its subject */
export interface Info {
  /** a constraint that touches the subject, or a number (live with an open padlock, locked with a closed one) */ facts: Bubble[];
  suggestions: BarItem[];
}
