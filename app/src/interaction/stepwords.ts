// What a step that could not be made says, in the words of the person and not of the kernel (`history-broken-step-message-and-cascade`, `in_2598`).

/** `plainError` for a step that stands broken, on its row and when the row is chosen: a lost edge also says how to put it right. */
export function brokenError(why: string | undefined): string | undefined {
  const said = plainError(why);
  return said === "an edge this step works on is not on the body any more" ? "an edge this step works on is not on the body any more (an earlier step changed it): delete this step and make it again, or change the earlier step back" : said;
}

/** The kernel's own words for why a step failed, put plainly; what it does not know is left as it is. */
export function plainError(why: string | undefined): string | undefined {
  if (why === undefined) return why;
  if (/is not an edge of the body any more|line not found/.test(why)) return "an edge this step works on is not on the body any more"; // (no advice here: a refused change has nothing to put right, and a step left out is given its own; `brokenError` adds it)
  const up = /^upstream (?:x_)?(\S+) failed$/.exec(why);
  if (up) return `waits for the step before it that could not be made (${up[1]}): put that one right and this one is made again`;
  if (/invalid solid/i.test(why)) return "the shape it would make is not a solid: parts of it touch or cross each other"; // (the kernel's own words said nothing to the person, `in_2689`, `change-kernel-words-on-refused-sketch-edit`)
  return why;
}
