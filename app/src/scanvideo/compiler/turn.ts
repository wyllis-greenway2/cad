// How far the sheet has turned between two small grey pictures, whether the sheet or the phone was moved (`dec_scan_fresh_link`).
// Marks are followed from one picture to the next, laid back onto the table using the camera's downward tilt,
// and the rotation most of them agree on is returned (radians, 0 when nothing can be said).
const HALF = 4, REACH = 14, CELL = 12;
type Point = [number, number];
type Laid = [number, number, number];

function marks(g: Float32Array, w: number, h: number): Point[] {
  const found: Point[] = [];
  for (let cy = REACH + HALF; cy < h - REACH - HALF - CELL; cy += CELL)
    for (let cx = REACH + HALF; cx < w - REACH - HALF - CELL; cx += CELL) {
      let best = 300, at: Point | null = null;
      for (let y = cy; y < cy + CELL; y += 2)
        for (let x = cx; x < cx + CELL; x += 2) {
          // a mark must change in both directions, or it could slide along an edge unnoticed
          let xx = 0, yy = 0, xy = 0;
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++) {
              const i = (y + dy) * w + x + dx;
              const gx = g[i + 1]! - g[i - 1]!, gy = g[i + w]! - g[i - w]!;
              xx += gx * gx; yy += gy * gy; xy += gx * gy;
            }
          const weakest = (xx + yy - Math.hypot(xx - yy, 2 * xy)) / 50;
          if (weakest > best) { best = weakest; at = [x, y]; }
        }
      if (at) found.push(at);
    }
  return found;
}

function follow(a: Float32Array, b: Float32Array, w: number, x: number, y: number): Point | null {
  const cost = (dx: number, dy: number): number => {
    let s = 0;
    for (let v = -HALF; v <= HALF; v++)
      for (let u = -HALF; u <= HALF; u++) s += Math.abs(a[(y + v) * w + x + u]! - b[(y + v + dy) * w + x + u + dx]!);
    return s;
  };
  let best = Infinity, bx = 0, by = 0;
  for (let dy = -REACH; dy <= REACH; dy++)
    for (let dx = -REACH; dx <= REACH; dx++) {
      const c = cost(dx, dy);
      if (c < best) { best = c; bx = dx; by = dy; }
    }
  if (best / (2 * HALF + 1) ** 2 > 18 || Math.abs(bx) === REACH || Math.abs(by) === REACH) return null;
  const fine = (l: number, r: number): number => (l + r - 2 * best > 0 ? (l - r) / (2 * (l + r - 2 * best)) : 0);
  return [bx + fine(cost(bx - 1, by), cost(bx + 1, by)), by + fine(cost(bx, by - 1), cost(bx, by + 1))];
}

/** `rollDegrees`: how far the phone is rolled from upright (90 when held on its side with screen rotation locked). */
export function turnBetween(before: Float32Array, after: Float32Array, w: number, h: number, downDegrees: number, rollDegrees = 0): number {
  const f = 0.5 * Math.max(w, h); // the lens of the phone tried (695 px of 1440): a longer one here halved low turns
  const d = Math.max(8, downDegrees) * Math.PI / 180, r = rollDegrees * Math.PI / 180;
  const onTable = (x: number, y: number): Laid | null => {
    const u = (x - w / 2) / f, v = (y - h / 2) / f;
    const a = u * Math.cos(r) + v * Math.sin(r), b = v * Math.cos(r) - u * Math.sin(r);
    const fall = Math.sin(d) + b * Math.cos(d);
    if (fall < 0.12) return null; // at or above the horizon
    return [a / fall, (Math.cos(d) - b * Math.sin(d)) / fall, 1 / fall];
  };
  const pairs: [Laid, Laid][] = [];
  for (const [x, y] of marks(before, w, h)) {
    const move = follow(before, after, w, x, y);
    if (!move || Math.hypot(...move) < 2) continue; // marks that hardly moved are the table and wall round a turning sheet
    const p = onTable(x, y), q = onTable(x + move[0], y + move[1]);
    if (p && q) pairs.push([p, q]);
  }
  if (pairs.length < 6) return 0;

  let inliers: [Laid, Laid][] = [];
  const any = (): [Laid, Laid] => pairs[(Math.random() * pairs.length) | 0]!;
  for (let trial = 0; trial < 150; trial++) {
    const [p1, q1] = any(), [p2, q2] = any();
    if (Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) < 0.1) continue;
    const turn = Math.atan2(q2[1] - q1[1], q2[0] - q1[0]) - Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
    const c = Math.cos(turn), s = Math.sin(turn);
    const tx = q1[0] - c * p1[0] + s * p1[1], ty = q1[1] - s * p1[0] - c * p1[1];
    // (a picture's error grows with distance across the view, and with its square along it: from low down the far marks are that much less sure)
    const agree = pairs.filter(([p, q]) => Math.hypot(c * p[0] - s * p[1] + tx - q[0], (s * p[0] + c * p[1] + ty - q[1]) / Math.max(1, p[2])) < 1.5 * p[2] / f);
    if (agree.length > inliers.length) inliers = agree;
  }
  if (inliers.length < 6 || inliers.length < 0.25 * pairs.length) return 0;

  // (the near marks, which are surer, count for more)
  const weigh = ([p]: [Laid, Laid]): number => 1 / Math.max(1, p[2] * p[2]);
  const whole = inliers.reduce((s, pair) => s + weigh(pair), 0);
  const mean = (k: 0 | 1, i: 0 | 1): number => inliers.reduce((s, pair) => s + weigh(pair) * pair[k][i], 0) / whole;
  const px = mean(0, 0), py = mean(0, 1), qx = mean(1, 0), qy = mean(1, 1);
  let dot = 0, cross = 0;
  for (const pair of inliers) {
    const [p, q] = pair, m = weigh(pair);
    dot += m * ((p[0] - px) * (q[0] - qx) + (p[1] - py) * (q[1] - qy));
    cross += m * ((p[0] - px) * (q[1] - qy) - (p[1] - py) * (q[0] - qx));
  }
  const angle = Math.atan2(cross, dot);
  return Math.abs(angle) < 0.35 ? angle : 0; // a bigger jump between two pictures is a mistake
}
