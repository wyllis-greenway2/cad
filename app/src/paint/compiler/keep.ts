// Paint as the project keeps it (`dec_spray_paint`): the colour of each corner of the finely cut body, and enough to know the body it was painted on. Corners and their order stay the same when a body is moved or turned.
import { packBytes, unpackBytes } from "../../compiler/kernel/occt/pack.mjs";
import type { Skin } from "./skin.ts";

/** A number of the way the corners are joined: another cutting of another shape has another. */
function joined(s: Skin): number {
  let h = 2166136261;
  for (const t of s.T) h = Math.imul(h ^ t, 16777619);
  return h >>> 0;
}

export function packPaint(s: Skin): string {
  const out = new Uint8Array(8 + s.C.length), head = new DataView(out.buffer);
  head.setUint32(0, s.C.length / 3, true);
  head.setUint32(4, joined(s), true);
  out.set(s.C, 8);
  return packBytes(out);
}

/** The kept colours put on the body; false (and nothing changed) when it is not the shape they were painted on, or the text is damaged. */
export function paintOnto(s: Skin, text: string): boolean {
  try {
    const bytes = unpackBytes(text), head = new DataView(bytes.buffer, bytes.byteOffset);
    if (bytes.length !== 8 + s.C.length || head.getUint32(0, true) !== s.C.length / 3 || head.getUint32(4, true) !== joined(s)) return false;
    s.C.set(bytes.subarray(8));
    return true;
  } catch { return false; }
}
