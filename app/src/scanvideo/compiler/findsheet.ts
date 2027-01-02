// Is there a scan sheet in the picture, and has it enough marks to be followed (`dec_scan_flow`)? What the processing needs is a light,
// four-cornered sheet against something darker, whole in the picture, with marks over much of it (`pages_fast.py`).
export interface Sheet { corners: [number, number][]; /** where a mark to hold on to was found */ marks: [number, number][]; good: boolean }

const ACROSS = 8, ALONG = 11, ENOUGH = 0.3, STRONG = 300;
type Point = [number, number];

/** The brightness that parts the bright from the dull (Otsu), and the brightest usual one. */
function levels(grey: Float32Array): [number, number] {
  const counts = new Array<number>(256).fill(0);
  for (const v of grey) counts[v | 0]!++;
  let all = 0;
  for (let i = 0; i < 256; i++) all += i * counts[i]!;
  let below = 0, sum = 0, best = 0, cut = 128;
  for (let i = 0; i < 256; i++) {
    below += counts[i]!; sum += i * counts[i]!;
    const above = grey.length - below;
    if (!below || !above) continue;
    const apart = below * above * (sum / below - (all - sum) / above) ** 2;
    if (apart > best) { best = apart; cut = i; }
  }
  let top = 255, seen = 0;
  while (top > 0 && seen < 0.02 * grey.length) seen += counts[top--]!;
  return [cut, top];
}

/** The largest bright patch, its holes (the marks) filled; as the outermost points of each row, and its area. */
function patch(grey: Float32Array, w: number, h: number, level: number): { edge: Point[]; area: number } {
  const label = new Int32Array(w * h), stack: number[] = [];
  // (a pixel counts only where its neighbours do: threads of glare do not join the sheet to something else)
  const on = (i: number): boolean => grey[i]! > level && grey[i - 1]! > level && grey[i + 1]! > level && grey[i - w]! > level && grey[i + w]! > level;
  let best = 0, most = 0, next = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const from = y * w + x;
      if (label[from] || !on(from)) continue;
      label[from] = ++next; stack.push(from);
      let size = 0;
      while (stack.length) {
        const i = stack.pop()!;
        size++;
        for (const j of [i - 1, i + 1, i - w, i + w]) {
          const jx = j % w, jy = (j / w) | 0;
          if (jx > 0 && jy > 0 && jx < w - 1 && jy < h - 1 && !label[j] && on(j)) { label[j] = next; stack.push(j); }
        }
      }
      if (size > most) { most = size; best = next; }
    }
  // what cannot be reached from the picture's rim without crossing the patch is inside it
  const out = new Uint8Array(w * h);
  const reach = (i: number): void => { if (!out[i] && (!best || label[i] !== best)) { out[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { reach(x); reach((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { reach(y * w); reach(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop()!, x = i % w;
    if (x > 0) reach(i - 1);
    if (x < w - 1) reach(i + 1);
    if (i >= w) reach(i - w);
    if (i < w * (h - 1)) reach(i + w);
  }
  const edge: Point[] = [];
  let area = 0;
  for (let y = 0; y < h; y++) {
    let first = -1, last = -1;
    for (let x = 0; x < w; x++)
      if (!out[y * w + x]) { area++; if (first < 0) first = x; last = x; }
    if (first >= 0) edge.push([first, y], [last, y]);
  }
  return { edge, area };
}

const cross = (o: Point, a: Point, b: Point): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const areaOf = (p: Point[]): number => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a[0] * b[1] - a[1] * b[0]; }, 0)) / 2;

function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]): Point[] => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** The outline cut down to four corners, each time dropping the one that takes the least area with it. */
function four(outline: Point[]): Point[] {
  const p = [...outline];
  while (p.length > 4) {
    let at = 0, least = Infinity;
    for (let i = 0; i < p.length; i++) {
      const lost = Math.abs(cross(p[(i + p.length - 1) % p.length]!, p[i]!, p[(i + 1) % p.length]!));
      if (lost < least) { least = lost; at = i; }
    }
    p.splice(at, 1);
  }
  return p;
}

/** In each cell of the sheet, the spot that changes most in both directions, if it changes enough to be held on to. */
function marksOf(grey: Float32Array, w: number, h: number, c: Point[], paper: number): Point[] {
  const found: Point[] = [], need = STRONG * Math.max(0.25, (paper / 200) ** 2);
  const at = (u: number, v: number): Point => [0, 1].map((k) => (1 - v) * ((1 - u) * c[0]![k]! + u * c[1]![k]!) + v * ((1 - u) * c[3]![k]! + u * c[2]![k]!)) as Point;
  for (let row = 0; row < ALONG; row++)
    for (let column = 0; column < ACROSS; column++) {
      let best = need, spot: Point | null = null;
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 8; j++) {
          const p = at(0.05 + 0.9 * (column + (i + 0.5) / 8) / ACROSS, 0.05 + 0.9 * (row + (j + 0.5) / 8) / ALONG);
          const x = Math.round(p[0]), y = Math.round(p[1]);
          if (x < 3 || y < 3 || x >= w - 3 || y >= h - 3) continue;
          let xx = 0, yy = 0, xy = 0;
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++) {
              const k = (y + dy) * w + x + dx;
              const gx = grey[k + 1]! - grey[k - 1]!, gy = grey[k + w]! - grey[k - w]!;
              xx += gx * gx; yy += gy * gy; xy += gx * gy;
            }
          const weakest = (xx + yy - Math.hypot(xx - yy, 2 * xy)) / 50;
          if (weakest > best) { best = weakest; spot = [x, y]; }
        }
      if (spot) found.push(spot);
    }
  return found;
}

/** `loose`: a thing stands on the sheet and may break into its outline, so less of the outline has to be filled. */
export function findSheet(grey: Float32Array, w: number, h: number, loose = false): Sheet | null {
  const filled = loose ? 0.68 : 0.85;
  const [cut, top] = levels(grey);
  let best: Sheet | null = null;
  // (the second, higher level finds a sheet on a pale table, which the first takes for paper too)
  for (const level of [cut, cut + 0.45 * (top - cut)]) {
    const { edge, area } = patch(grey, w, h, level);
    if (area < 0.06 * w * h || area > 0.85 * w * h) continue;
    const round = hull(edge);
    if (round.length < 4 || area < filled * areaOf(round)) continue;
    const corners = four(round);
    if (areaOf(corners) < 0.85 * areaOf(round) || corners.some(([x, y]) => x < 3 || y < 3 || x > w - 4 || y > h - 4)) continue;
    const marks = marksOf(grey, w, h, corners, level);
    if (!best || marks.length > best.marks.length) best = { corners, marks, good: marks.length >= ENOUGH * ACROSS * ALONG };
  }
  return best;
}
