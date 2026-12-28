// The carved lines a photo shows, to be pressed into the depth (`dec_scan_rebuild`): the depth model smooths fine cuts away. A dark line is
// taken as a cut and a bright one as a ridge; only lines that run some way are kept, so that grain and specks are not carved. Pure.

function gauss(v: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const r = Math.ceil(2.5 * sigma), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * ((i - r) / sigma) ** 2)), sum = k.reduce((a, b) => a + b, 0);
  const pass = (from: Float32Array, dx: number, dy: number): Float32Array => {
    const to = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += k[i + r]! * from[Math.min(h - 1, Math.max(0, y + i * dy)) * w + Math.min(w - 1, Math.max(0, x + i * dx))]!;
      to[y * w + x] = s / sum;
    }
    return to;
  };
  return pass(pass(v, 1, 0), 0, 1);
}

/** For each point of the doubled picture: -1 on a clear cut, up to 0.5 on a clear ridge, 0 away from any line. */
function found_(grey: Float32Array, w: number, h: number): Float32Array {
  const g = gauss(grey, w, h, 2);
  const slope = new Float32Array(w * h), bend = new Float32Array(w * h), ux = new Float32Array(w * h), uy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const xx = g[i + 1]! - 2 * g[i]! + g[i - 1]!, yy = g[i + w]! - 2 * g[i]! + g[i - w]!, xy = (g[i + w + 1]! - g[i + w - 1]! - g[i - w + 1]! + g[i - w - 1]!) / 4;
    slope[i] = ((g[i + 1]! - g[i - 1]!) ** 2 + (g[i + w]! - g[i - w]!) ** 2) / 4;
    // the way the picture bends most, and how much: across a line
    const mean = (xx + yy) / 2, part = Math.hypot((xx - yy) / 2, xy), value = mean >= 0 ? mean + part : mean - part;
    const vx = Math.abs(xy) > 1e-6 ? value - yy : Math.abs(xx) >= Math.abs(yy) ? 1 : 0, vy = Math.abs(xy) > 1e-6 ? xy : Math.abs(xx) >= Math.abs(yy) ? 0 : 1, long = Math.hypot(vx, vy) || 1;
    bend[i] = value; ux[i] = vx / long; uy[i] = vy / long;
  }
  // measured against the contrast round about, so that lines in shadow count as those in the light do
  const round = gauss(slope, w, h, 12), strength = bend.map((v, i) => v / (Math.sqrt(round[i]!) + 2.5));
  const at = (x: number, y: number): number => {
    const x0 = Math.min(w - 2, Math.max(0, x | 0)), y0 = Math.min(h - 2, Math.max(0, y | 0)), fx = x - x0, fy = y - y0, i = y0 * w + x0;
    return (Math.abs(strength[i]!) * (1 - fx) + Math.abs(strength[i + 1]!) * fx) * (1 - fy) + (Math.abs(strength[i + w]!) * (1 - fx) + Math.abs(strength[i + w + 1]!) * fx) * fy;
  };
  // a line's points: where the bending is most, going across it
  const top = new Uint8Array(w * h), found: number[] = [];
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x, s = Math.abs(strength[i]!);
    if (s > 0 && s >= at(x + ux[i]!, y + uy[i]!) && s >= at(x - ux[i]!, y - uy[i]!)) { top[i] = 1; found.push(s); }
  }
  found.sort((a, b) => a - b);
  const strong = found[(found.length * 0.75) | 0] ?? 1, weak = found[(found.length * 0.35) | 0] ?? 0.5;
  // followed from a strong point through weaker ones of the same kind; only what runs some way is a line
  const seen = new Uint8Array(w * h), out = new Float32Array(w * h), least = Math.max(14, Math.round(Math.max(w, h) / 90));
  for (let start = 0; start < w * h; start++) {
    if (!top[start] || seen[start] || Math.abs(strength[start]!) < strong) continue;
    const line = [start], cut = strength[start]! > 0; seen[start] = 1;
    for (let k = 0; k < line.length; k++) {
      const i = line[k]!;
      for (const j of [i - w - 1, i - w, i - w + 1, i - 1, i + 1, i + w - 1, i + w, i + w + 1]) {
        if (j >= 0 && j < w * h && top[j] && !seen[j] && strength[j]! > 0 === cut && Math.abs(strength[j]!) >= weak) { seen[j] = 1; line.push(j); }
      }
    }
    if (line.length < least) continue;
    // pressed in with a round profile, a ridge gentler than a cut
    for (const i of line) {
      const x = i % w, y = (i / w) | 0, deep = (cut ? -1 : 0.5) * Math.min(1, Math.abs(strength[i]!) / strong);
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const v = deep * Math.exp(-(dx * dx + dy * dy) / 10), j = yy * w + xx;
        if (Math.abs(v) > Math.abs(out[j]!)) out[j] = v;
      }
    }
  }
  return out;
}

/** The carving the photo shows, -1 cut to 1 raised, for each point of the picture: its lines, and close along them the light and shade
 *  the photo has there, so that a line reads as the edge of a form and not as a scratch. Away from any line nothing: that is grain. */
export function carvedLines(grey: Float32Array, w: number, h: number): Float32Array {
  const W = 2 * w, H = 2 * h, big = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.min(w - 1.001, x / 2), sy = Math.min(h - 1.001, y / 2), x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, i = y0 * w + x0;
    big[y * W + x] = (grey[i]! * (1 - fx) + grey[i + 1]! * fx) * (1 - fy) + (grey[i + w]! * (1 - fx) + grey[i + w + 1]! * fx) * fy;
  }
  const lines = found_(big, W, H), small = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 2 * y * W + 2 * x; small[y * w + x] = (lines[i]! + lines[i + 1]! + lines[i + W]! + lines[i + W + 1]!) / 4; }
  const near = gauss(small.map((v) => Math.abs(v)), w, h, 3), broad = gauss(grey, w, h, 6), part = grey.map((v, i) => v - broad[i]!), power = gauss(part.map((v) => v * v), w, h, 9);
  const shade = gauss(part.map((v, i) => Math.tanh((1.3 * v) / (Math.sqrt(power[i]!) + 6))), w, h, 0.8);
  return small.map((v, i) => Math.max(-1, Math.min(1, 0.7 * v + 0.6 * shade[i]! * Math.min(1, 3 * near[i]!))));
}
