// Matching the sections of a loft (`dec_loft_sketches`, `dec_operation_drivers`; the old prototype's `compiler/loftmatch.ts`, for straight sides): a loft joins the outlines side to side, so they must have as
// many sides as one another. Where they do not, the ones with fewer are split to match when the step says so (`split`): a straight side cut in two at its middle, the longest first, the shape not changing. The
// corner each outline starts at and the way it goes round are the person's (`shift`, `rev`, one for each section): the match goes from start to start. Pure: points in, points out, and for the first section
// which side of the line it was each side comes from, so the faces of the loft keep names a later step can use.
import type { RV3 } from "../../geometry/vec.ts";

/** where a side of a section came from: the line of the sketch (its place in the sketch's lines) and which half of it, when it was cut in two */
export interface Origin {
  line: number;
  half: 0 | 1;
}
export interface Matched {
  sections: RV3[][];
  /** for the first section as matched: the line each side comes from */
  origin: Origin[];
}

const mid = (a: RV3, b: RV3): RV3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const len = (a: RV3, b: RV3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** the section with its longest sides cut in two at their middle, until it has `n` sides; the origins follow */
function split(pts: readonly RV3[], origin: readonly Origin[], n: number): { pts: RV3[]; origin: Origin[] } {
  const p = [...pts],
    o = [...origin];
  while (p.length < n) {
    let best = 0,
      most = -1;
    for (let i = 0; i < p.length; i++) {
      const l = len(p[i]!, p[(i + 1) % p.length]!);
      if (l > most + 1e-12) {
        best = i;
        most = l;
      }
    }
    p.splice(best + 1, 0, mid(p[best]!, p[(best + 1) % p.length]!));
    o.splice(best + 1, 0, { line: o[best]!.line, half: 1 });
  }
  return { pts: p, origin: o };
}

/** the section going the other way (its first corner stays first), then starting `shift` corners further on */
function reorder(pts: readonly RV3[], origin: readonly Origin[], shift: number, rev: boolean): { pts: RV3[]; origin: Origin[] } {
  const n = pts.length;
  let p = [...pts],
    o = [...origin];
  if (rev) {
    p = p.map((_, j) => pts[(n - j) % n]!);
    o = o.map((_, j) => origin[(n - j - 1 + n) % n]!);
  }
  const s = ((shift % n) + n) % n;
  return { pts: p.map((_, j) => p[(j + s) % n]!), origin: o.map((_, j) => o[(j + s) % n]!) };
}

/** the sections ready to loft, or why not */
export function matchSections(
  sections: readonly (readonly RV3[])[],
  opts: { split?: boolean; shift?: readonly number[]; rev?: readonly boolean[] } = {},
): Matched | { why: string } {
  const counts = sections.map((s) => s.length),
    most = Math.max(...counts);
  const made = sections.map((s, i) => {
    let o: Origin[] = s.map((_, k) => ({ line: k, half: 0 as const })),
      p: RV3[] = [...s];
    if (s.length < most && opts.split) ({ pts: p, origin: o } = split(p, o, most));
    return { ...reorder(p, o, opts.shift?.[i] ?? 0, !!opts.rev?.[i]) };
  });
  if (counts.some((c) => c !== most) && !opts.split)
    return { why: `the sketches have different numbers of sides (${counts.join(", ")}): turn on Split to match, or draw them with the same number of sides` };
  return { sections: made.map((m) => m.pts), origin: made[0]!.origin };
}
