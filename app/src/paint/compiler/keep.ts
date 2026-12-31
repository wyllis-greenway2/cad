// Paint as the project keeps it (`dec_spray_paint`): the dots of the triangles that carry any paint, and enough to know the body it was painted on. Corners and their order stay the same when a body is
// moved or turned. Paint kept as a colour a corner (the first way of keeping it) is still read.
import { packBytes, unpackBytes } from "../../compiler/kernel/occt/pack.mjs";
import type { Skin } from "./skin.ts";
import { refine, setSteps, type Texels } from "./texels.ts";

/** "PNT4": each triangle with its own steps, each dot a colour and how much of it is paint. "PNT3" (colour alone) and "PNT2" (that, the same steps for all) are read too. */
const MARK = 0x34544e50, COLOURS = 0x33544e50, SAME_STEPS = 0x32544e50;
const per = (n: number): number => ((n + 1) * (n + 2)) / 2;

/** A number of the way the corners are joined: another cutting of another shape has another. */
function joined(s: Skin): number {
  let h = 2166136261;
  for (const t of s.T) h = Math.imul(h ^ t, 16777619);
  return h >>> 0;
}

/** A triangle none of which is paint is not kept. One all alike is kept as one dot, with no steps. `bare`: the colour paint is mixed with while worked. */
export function packPaint(x: Texels, bare: readonly number[]): string {
  const painted: number[] = [], steps: number[] = [];
  let dots = 0;
  for (let t = 0; t < x.count; t++) {
    const from = 4 * x.at[2 * t]!, end = from + 4 * per(x.at[2 * t + 1]!);
    let one = true;
    for (let at = from + 4; at < end && one; at += 4) one = x.C[at] === x.C[from] && x.C[at + 1] === x.C[from + 1] && x.C[at + 2] === x.C[from + 2] && x.C[at + 3] === x.C[from + 3];
    if (one && !x.C[from + 3] && x.C[from] === bare[0] && x.C[from + 1] === bare[1] && x.C[from + 2] === bare[2]) continue;
    painted.push(t); steps.push(one ? 0 : x.at[2 * t + 1]!);
    dots += one ? 1 : per(x.at[2 * t + 1]!);
  }
  const out = new Uint8Array(20 + 5 * painted.length + 4 * dots), head = new DataView(out.buffer);
  head.setUint32(0, MARK, true); head.setUint32(4, x.count, true); head.setUint32(8, joined(x.skin), true); head.setUint32(16, painted.length, true);
  let at = 20 + 5 * painted.length;
  painted.forEach((t, i) => {
    head.setUint32(20 + 4 * i, t, true);
    out[20 + 4 * painted.length + i] = steps[i]!;
    for (let k = 0, from = 4 * x.at[2 * t]!, n = steps[i] ? per(steps[i]!) : 1; k < n; k++, from += 4) { out[at++] = x.C[from]!; out[at++] = x.C[from + 1]!; out[at++] = x.C[from + 2]!; out[at++] = x.C[from + 3]!; }
  });
  return packBytes(out);
}

/** The kept colours put on the body; false (and nothing changed) when it is not the shape they were painted on, or the text is damaged. */
export function paintOnto(x: Texels, text: string): boolean {
  try {
    const bytes = unpackBytes(text), head = new DataView(bytes.buffer, bytes.byteOffset), mark = bytes.length >= 20 ? head.getUint32(0, true) : 0;
    if (mark === MARK || mark === COLOURS || mark === SAME_STEPS) {
      const size = mark === MARK ? 4 : 3;
      const painted = head.getUint32(16, true);
      if (head.getUint32(4, true) !== x.count || head.getUint32(8, true) !== joined(x.skin)) return false;
      const stepsOf = (i: number): number => (mark !== SAME_STEPS ? bytes[20 + 4 * painted + i]! : head.getUint32(12, true));
      const begin = 20 + (mark !== SAME_STEPS ? 5 : 4) * painted;
      let dots = 0;
      for (let i = 0; i < painted; i++) { dots += stepsOf(i) ? per(stepsOf(i)) : 1; if (head.getUint32(20 + 4 * i, true) >= x.count) return false; }
      if (bytes.length !== begin + size * dots) return false;
      let at = begin;
      // (a dot kept as a colour alone counts as paint where it is not what the body had before: `to` holds that still)
      const put = (to: number, from: number): void => {
        const paint = size === 4 ? bytes[from + 3]! : x.C[to] === bytes[from] && x.C[to + 1] === bytes[from + 1] && x.C[to + 2] === bytes[from + 2] ? 0 : 255;
        x.C[to] = bytes[from]!; x.C[to + 1] = bytes[from + 1]!; x.C[to + 2] = bytes[from + 2]!; x.C[to + 3] = paint;
      };
      for (let i = 0; i < painted; i++) {
        const t = head.getUint32(20 + 4 * i, true), kept = stepsOf(i), own = x.at[2 * t + 1]!;
        if (!kept) {
          for (let k = 0, to = 4 * x.at[2 * t]!; k < per(own); k++, to += 4) put(to, at);
          at += size;
          continue;
        }
        const fits = setSteps(x, t, kept); // (no room: the body holds as much as it may, and this triangle's paint is left out)
        for (let k = 0, to = 4 * x.at[2 * t]!; k < per(kept); k++, to += 4, at += size) if (fits) put(to, at);
        if (fits && kept < own) refine(x, t, Math.ceil(own / kept) * kept);
      }
      return true;
    }
    // (the first way: a colour a corner of the skin, spread between the corners)
    const corners = x.skin.P.length / 3, T = x.skin.T;
    if (bytes.length !== 8 + 3 * corners || head.getUint32(0, true) !== corners || head.getUint32(4, true) !== joined(x.skin)) return false;
    for (let t = 0; t < x.count; t++) {
      const n = x.at[2 * t + 1]!;
      for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n - j; i++, k++) {
        const u = i / n, v = j / n;
        const to = 4 * (x.at[2 * t]! + k), had = [x.C[to]!, x.C[to + 1]!, x.C[to + 2]!];
        for (let c = 0; c < 3; c++) x.C[4 * (x.at[2 * t]! + k) + c] = (1 - u - v) * bytes[8 + 3 * T[3 * t]! + c]! + u * bytes[8 + 3 * T[3 * t + 1]! + c]! + v * bytes[8 + 3 * T[3 * t + 2]! + c]! + 0.5;
        x.C[to + 3] = had.some((v0, c) => x.C[to + c] !== v0) ? 255 : 0;
      }
    }
    return true;
  } catch { return false; }
}
