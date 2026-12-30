// Paint as the project keeps it (`dec_spray_paint`): the dots of the triangles that carry any paint, and enough to know the body it was painted on. Corners and their order stay the same when a body is
// moved or turned. Paint kept as a colour a corner (the first way of keeping it) is still read.
import { packBytes, unpackBytes } from "../../compiler/kernel/occt/pack.mjs";
import type { Skin } from "./skin.ts";
import type { Texels } from "./texels.ts";

/** "PNT2" */
const MARK = 0x32544e50;

/** A number of the way the corners are joined: another cutting of another shape has another. */
function joined(s: Skin): number {
  let h = 2166136261;
  for (const t of s.T) h = Math.imul(h ^ t, 16777619);
  return h >>> 0;
}

/** `bare`: the colour of what is not painted; a triangle all of it is not kept. */
export function packPaint(x: Texels, bare: readonly number[]): string {
  const painted: number[] = [];
  for (let t = 0; t < x.count; t++) {
    for (let at = 4 * x.per * t, end = at + 4 * x.per; at < end; at += 4) if (x.C[at] !== bare[0] || x.C[at + 1] !== bare[1] || x.C[at + 2] !== bare[2]) { painted.push(t); break; }
  }
  const out = new Uint8Array(20 + 4 * painted.length + 3 * x.per * painted.length), head = new DataView(out.buffer);
  head.setUint32(0, MARK, true); head.setUint32(4, x.count, true); head.setUint32(8, joined(x.skin), true); head.setUint32(12, x.n, true); head.setUint32(16, painted.length, true);
  let at = 20 + 4 * painted.length;
  painted.forEach((t, i) => {
    head.setUint32(20 + 4 * i, t, true);
    for (let k = 0, from = 4 * x.per * t; k < x.per; k++, from += 4) { out[at++] = x.C[from]!; out[at++] = x.C[from + 1]!; out[at++] = x.C[from + 2]!; }
  });
  return packBytes(out);
}

/** The kept colours put on the body; false (and nothing changed) when it is not the shape they were painted on, or the text is damaged. */
export function paintOnto(x: Texels, text: string): boolean {
  try {
    const bytes = unpackBytes(text), head = new DataView(bytes.buffer, bytes.byteOffset);
    if (bytes.length >= 20 && head.getUint32(0, true) === MARK) {
      const n = head.getUint32(12, true), painted = head.getUint32(16, true), per = ((n + 1) * (n + 2)) / 2;
      if (n !== x.n || head.getUint32(4, true) !== x.count || head.getUint32(8, true) !== joined(x.skin) || bytes.length !== 20 + painted * (4 + 3 * per)) return false;
      let at = 20 + 4 * painted;
      for (let i = 0; i < painted; i++) {
        const t = head.getUint32(20 + 4 * i, true);
        for (let k = 0, to = 4 * per * t; k < per; k++, to += 4) { x.C[to] = bytes[at++]!; x.C[to + 1] = bytes[at++]!; x.C[to + 2] = bytes[at++]!; }
      }
      return true;
    }
    // (the first way: a colour a corner of the skin, spread between the corners)
    const corners = x.skin.P.length / 3, T = x.skin.T;
    if (bytes.length !== 8 + 3 * corners || head.getUint32(0, true) !== corners || head.getUint32(4, true) !== joined(x.skin)) return false;
    for (let t = 0; t < x.count; t++) for (let k = 0; k < x.per; k++) {
      const u = x.uv[2 * k]!, v = x.uv[2 * k + 1]!;
      for (let c = 0; c < 3; c++) x.C[4 * (x.per * t + k) + c] = (1 - u - v) * bytes[8 + 3 * T[3 * t]! + c]! + u * bytes[8 + 3 * T[3 * t + 1]! + c]! + v * bytes[8 + 3 * T[3 * t + 2]! + c]! + 0.5;
    }
    return true;
  } catch { return false; }
}
