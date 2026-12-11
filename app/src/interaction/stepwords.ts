// What a step that could not be made says, in the words of the person and not of the kernel (`history-broken-step-message-and-cascade`, `in_2597`).

/** The kernel's own words for why a step failed, put plainly; what it does not know is left as it is. */
export function plainError(why: string | undefined): string | undefined {
  if (why === undefined) return why;
  if (/is not an edge of the body any more|line not found/.test(why)) return "an edge this step works on is not on the body any more (an earlier step changed it): open the step with its pencil and pick the edge again";
  const up = /^upstream (?:x_)?(\S+) failed$/.exec(why);
  if (up) return `waits for the step before it that could not be made (${up[1]}): put that one right and this one is made again`;
  return why;
}
