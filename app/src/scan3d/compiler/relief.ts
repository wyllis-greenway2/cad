// A picture of a carved panel made into a solid relief (`dec_scan3d`). Pure: pixels in, triangles out.
// The depth is a guess from light and shade (bright stands out, dark is cut in): one picture holds no measure of depth.

export interface Pixels { data: Uint8ClampedArray; w: number; h: number }
/** The panel found in the picture: its box in the picture's pixels, and which pixels of the box are panel (1). */
export interface Found { box: [number, number, number, number]; mask: Uint8Array }

/** The plain background round the panel is what can be reached from the picture's border in nearly the border's colour. */
export function findPanel({ data, w, h }: Pixels): Found {
  const n = w * h, border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const ground = [0, 1, 2].map((c) => border.map((i) => data[4 * i + c]!).sort((a, b) => a - b)[border.length >> 1]!);
  const like = (i: number): boolean => Math.hypot(data[4 * i]! - ground[0]!, data[4 * i + 1]! - ground[1]!, data[4 * i + 2]! - ground[2]!) < 36;
  const out = new Uint8Array(n), stack: number[] = [];
  const reach = (i: number): void => { if (!out[i] && like(i)) { out[i] = 1; stack.push(i); } };
  border.forEach(reach);
  while (stack.length) {
    const i = stack.pop()!, x = i % w;
    if (x > 0) reach(i - 1);
    if (x < w - 1) reach(i + 1);
    if (i >= w) reach(i - w);
    if (i < n - w) reach(i + w);
  }
  // the largest thing left is the panel: a thin shadow line or a speck is not
  const seen = new Uint8Array(n);
  let best: number[] = [];
  for (let s = 0; s < n; s++) {
    if (out[s] || seen[s]) continue;
    const part = [s]; seen[s] = 1;
    for (let k = 0; k < part.length; k++) {
      const i = part[k]!, x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !out[j] && !seen[j]) { seen[j] = 1; part.push(j); }
    }
    if (part.length > best.length) best = part;
  }
  if (best.length < n * 0.05) return { box: [0, 0, w, h], mask: new Uint8Array(n).fill(1) }; // (no plain background: the whole picture)
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const i of best) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, mask = new Uint8Array(bw * bh);
  if (best.length > bw * bh * 0.96) mask.fill(1); // (a rectangle, but for a ragged edge)
  else for (const i of best) mask[(((i / w) | 0) - y0) * bw + (i % w) - x0] = 1;
  return { box: [x0, y0, bw, bh], mask };
}

/** The mean over a square of side 2r+1 round each point (the edge's value carried on past the edge). */
function blur(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (from: Float32Array, count: number, length: number, step: number, next: number): Float32Array => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < count; line++) {
      const at = (k: number): number => from[line * next + Math.min(length - 1, Math.max(0, k)) * step]!;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += at(k);
      for (let k = 0; k < length; k++) { to[line * next + k * step] = sum / (2 * r + 1); sum += at(k + r + 1) - at(k - r); }
    }
    return to;
  };
  return r < 1 ? a : pass(pass(a, h, w, 1, w), w, h, w, 1);
}

/** The panel sampled on a grid of cells: a height (0 to 1) and whether it is panel, at each corner of a cell. */
export interface Relief { nx: number; ny: number; height: Float32Array; inside: Uint8Array }

export function reliefOf(picture: Pixels, found: Found, long: number, smoothing: number): Relief {
  const [bx, by, bw, bh] = found.box;
  const k = Math.min(1, long / Math.max(bw, bh));
  const nx = Math.max(2, Math.round(bw * k)), ny = Math.max(2, Math.round(bh * k)), w = nx + 1, n = w * (ny + 1);
  const light = new Float32Array(n), inside = new Uint8Array(n);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    // the mean of the picture's pixels round this corner
    const cx = (i / nx) * (bw - 1), cy = (j / ny) * (bh - 1), half = 0.5 / k;
    let sum = 0, count = 0;
    for (let y = Math.max(0, Math.floor(cy - half + 0.5)); y <= Math.min(bh - 1, Math.floor(cy + half)); y++) for (let x = Math.max(0, Math.floor(cx - half + 0.5)); x <= Math.min(bw - 1, Math.floor(cx + half)); x++) {
      const p = 4 * ((by + y) * picture.w + bx + x);
      sum += 0.2126 * picture.data[p]! + 0.7152 * picture.data[p + 1]! + 0.0722 * picture.data[p + 2]!; count++;
    }
    const at = j * w + i;
    light[at] = count ? sum / count / 255 : 0;
    inside[at] = found.mask[Math.round(cy) * bw + Math.round(cx)]!;
  }
  // form is the light over a few pixels, less half of the light over a wide patch (so a side lit more than the other does not stand higher); grain is what is finer than the form
  const side = Math.max(nx, ny);
  const near = blur(light, w, ny + 1, Math.max(1, Math.round(side / 160))), wide = blur(light, w, ny + 1, Math.round(side / 12));
  const grain = 0.5 * (1 - smoothing);
  let height: Float32Array = new Float32Array(n);
  for (let i = 0; i < n; i++) height[i] = near[i]! - 0.5 * wide[i]! + grain * (light[i]! - near[i]!);
  height = blur(height, w, ny + 1, Math.round(smoothing * side / 200));
  const sorted = height.filter((_, i) => inside[i] === 1).sort();
  const lo = sorted[Math.floor(sorted.length * 0.02)] ?? 0, hi = sorted[Math.floor(sorted.length * 0.98)] ?? 1;
  for (let i = 0; i < n; i++) height[i] = inside[i] ? Math.min(1, Math.max(0, (height[i]! - lo) / Math.max(1e-6, hi - lo))) : 0;
  return { nx, ny, height, inside };
}

/** A closed surface: x to the picture's right, y to its top, z out of it, millimetres, standing on z = 0 and centred. `uv` is each corner's place in the panel's picture. */
export interface PanelMesh { positions: Float32Array; uvs: Float32Array; triangles: Uint32Array }

export function panelMesh(r: Relief, width: number, depth: number, thickness: number): PanelMesh {
  const { nx, ny } = r, w = nx + 1, step = width / nx, tall = step * ny;
  const cell = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * w + i; cell[j * nx + i] = r.inside[a]! + r.inside[a + 1]! + r.inside[a + w]! + r.inside[a + w + 1]! >= 3 ? 1 : 0; }
  const on = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < nx && j < ny && cell[j * nx + i] === 1;
  // two cells touching only at a corner would leave the surface pinched there: one of the other two is filled
  for (let again = true; again;) {
    again = false;
    for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
      if (on(i, j) === on(i + 1, j + 1) && on(i + 1, j) === on(i, j + 1) && on(i, j) !== on(i + 1, j)) { cell[on(i, j) ? j * nx + i + 1 : j * nx + i] = 1; again = true; }
    }
  }
  const positions: number[] = [], uvs: number[] = [], triangles: number[] = [];
  const made = new Int32Array(2 * w * (ny + 1)).fill(-1);
  const corner = (i: number, j: number, top: boolean): number => {
    const key = 2 * (j * w + i) + (top ? 1 : 0);
    if (made[key]! < 0) {
      made[key] = positions.length / 3;
      positions.push(i * step - width / 2, tall / 2 - j * step, top ? thickness + depth * r.height[j * w + i]! : 0);
      uvs.push(i / nx, j / ny);
    }
    return made[key]!;
  };
  const quad = (a: number, b: number, c: number, d: number): void => { triangles.push(a, b, c, a, c, d); };
  const whole = cell.every((c) => c === 1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!on(i, j)) continue;
    quad(corner(i, j, true), corner(i, j + 1, true), corner(i + 1, j + 1, true), corner(i + 1, j, true));
    if (!whole) quad(corner(i, j, false), corner(i + 1, j, false), corner(i + 1, j + 1, false), corner(i, j + 1, false));
    // a wall on each side with no neighbour
    const wall = (ai: number, aj: number, bi: number, bj: number): void => quad(corner(ai, aj, true), corner(bi, bj, true), corner(bi, bj, false), corner(ai, aj, false));
    if (!on(i, j - 1)) wall(i, j, i + 1, j);
    if (!on(i + 1, j)) wall(i + 1, j, i + 1, j + 1);
    if (!on(i, j + 1)) wall(i + 1, j + 1, i, j + 1);
    if (!on(i - 1, j)) wall(i, j + 1, i, j);
  }
  if (whole) { // (a rectangle's back is a fan from its middle: as many triangles as its rim, not as its face)
    const rim: number[] = [];
    for (let i = 0; i < nx; i++) rim.push(corner(i, 0, false));
    for (let j = 0; j < ny; j++) rim.push(corner(nx, j, false));
    for (let i = nx; i > 0; i--) rim.push(corner(i, ny, false));
    for (let j = ny; j > 0; j--) rim.push(corner(0, j, false));
    const middle = positions.length / 3;
    positions.push(0, 0, 0); uvs.push(0.5, 0.5);
    rim.forEach((a, k) => triangles.push(middle, a, rim[(k + 1) % rim.length]!));
  }
  return { positions: Float32Array.from(positions), uvs: Float32Array.from(uvs), triangles: Uint32Array.from(triangles) };
}
