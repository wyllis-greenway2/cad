// The triangles of a big mesh put in boxes, so a ray is worked against the few near it and not all of them (a sculpted mesh of 340,000 triangles was asked whole at every move of the pointer).
// Two levels: the triangles in the order of where they are (a Morton curve: one sort of numbers), cut into runs, and the runs' boxes into runs again.
const RUN = 32, GROUP = 32;
export interface Chunks { order: Uint32Array; /** six numbers a run: low corner, high corner */ runs: Float64Array; groups: Float64Array }

const spread = (x: number): number => { x = (x | (x << 16)) & 0x030000ff; x = (x | (x << 8)) & 0x0300f00f; x = (x | (x << 4)) & 0x030c30c3; return (x | (x << 2)) & 0x09249249; };
const emptyBoxes = (n: number): Float64Array => Float64Array.from({ length: 6 * n }, (_, i) => (i % 6 < 3 ? Infinity : -Infinity));
const grow = (boxes: Float64Array, b: number, from: ArrayLike<number>, at: number, high: number): void => {
  for (let k = 0; k < 3; k++) { boxes[b + k] = Math.min(boxes[b + k]!, from[at + k]!); boxes[b + 3 + k] = Math.max(boxes[b + 3 + k]!, from[at + high + k]!); }
};

export function chunksFor(m: ArrayLike<number>, box: ArrayLike<number>): Chunks {
  const n = Math.floor(m.length / 9), SHIFT = 2 ** 22; // (up to four million triangles: the key is the place and then the triangle's number, both exact in one number)
  const scale = [0, 1, 2].map((k) => 1023 / (box[k + 3]! - box[k]! || 1));
  const keys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let code = 0;
    for (let k = 0; k < 3; k++) code += spread(Math.round(((m[9 * i + k]! + m[9 * i + 3 + k]! + m[9 * i + 6 + k]!) / 3 - box[k]!) * scale[k]!)) * (1 << k);
    keys[i] = code * SHIFT + i;
  }
  keys.sort();
  const order = Uint32Array.from(keys, (key) => key % SHIFT);
  const runs = emptyBoxes(Math.ceil(n / RUN)), groups = emptyBoxes(Math.ceil(n / RUN / GROUP));
  for (let j = 0; j < n; j++) for (let v = 0; v < 3; v++) grow(runs, 6 * Math.floor(j / RUN), m, 9 * order[j]! + 3 * v, 0);
  for (let r = 0; r * 6 < runs.length; r++) grow(groups, 6 * Math.floor(r / GROUP), runs, 6 * r, 3);
  return { order, runs, groups };
}

/** `visit` for every triangle whose run's box the ray (from `o` along `d`, forwards) meets: the triangle's number. */
export function onRay(c: Chunks, o: ArrayLike<number>, d: ArrayLike<number>, visit: (triangle: number) => void): void {
  const meets = (boxes: Float64Array, b: number): boolean => {
    let t0 = 0, t1 = Infinity;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]!) < 1e-12) { if (o[k]! < boxes[b + k]! - 1e-9 || o[k]! > boxes[b + 3 + k]! + 1e-9) return false; continue; }
      let a = (boxes[b + k]! - 1e-9 - o[k]!) / d[k]!, z = (boxes[b + 3 + k]! + 1e-9 - o[k]!) / d[k]!;
      if (a > z) { const s = a; a = z; z = s; }
      if (a > t0) t0 = a;
      if (z < t1) t1 = z;
      if (t0 > t1) return false;
    }
    return true;
  };
  for (let g = 0; g * 6 < c.groups.length; g++) {
    if (!meets(c.groups, 6 * g)) continue;
    for (let r = g * GROUP; r < (g + 1) * GROUP && r * 6 < c.runs.length; r++) {
      if (!meets(c.runs, 6 * r)) continue;
      for (let j = r * RUN; j < (r + 1) * RUN && j < c.order.length; j++) visit(c.order[j]!);
    }
  }
}
