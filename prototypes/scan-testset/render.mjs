// A part drawn as a photo of it might look. Returns RGBA pixels, as the app reads a picture.
import { deflateSync } from "node:zlib";
import { random } from "./shapes.mjs";

const TAU = 2 * Math.PI;
export const W = 1100, H = 825;

export function points(loop, step = 0.5) { // a loop as close-set points, mm
  if (loop.circle) { const { c, r } = loop.circle, n = Math.ceil((TAU * r) / step); return Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos((i / n) * TAU), c[1] + r * Math.sin((i / n) * TAU)]); }
  const out = [];
  for (const e of loop.prims) {
    const length = e.p ? Math.hypot(e.q[0] - e.p[0], e.q[1] - e.p[1]) : Math.abs(e.sweep) * e.r;
    const n = Math.max(1, Math.ceil(length / step));
    for (let i = 0; i < n; i++) out.push(e.p ? [e.p[0] + ((e.q[0] - e.p[0]) * i) / n, e.p[1] + ((e.q[1] - e.p[1]) * i) / n]
      : [e.c[0] + e.r * Math.cos(e.a0 + (e.sweep * i) / n), e.c[1] + e.r * Math.sin(e.a0 + (e.sweep * i) / n)]);
  }
  return out;
}

/** How much of each pixel the loops cover (even-odd, so holes are holes). */
function coverage(loops) {
  const cover = new Float32Array(W * H), SUB = 4;
  for (let row = 0; row < H * SUB; row++) {
    const y = (row + 0.5) / SUB, xs = [];
    for (const loop of loops) for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const a = loop[j], b = loop[i];
      if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    }
    xs.sort((p, q) => p - q);
    const line = (row / SUB) | 0;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, xs[k]), to = Math.min(W, xs[k + 1]);
      for (let x = from | 0; x < to; x++) cover[line * W + x] += (Math.min(to, x + 1) - Math.max(from, x)) / SUB;
    }
  }
  return cover;
}

function blur(plane, sigma) {
  if (sigma <= 0) return plane;
  const reach = Math.ceil(sigma * 2.5), k = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * sigma * sigma)));
  const sum = k.reduce((a, b) => a + b, 0);
  let from = plane;
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const to = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = 0;
      for (let i = -reach; i <= reach; i++) v += k[i + reach] * from[Math.max(0, Math.min(H - 1, y + i * dy)) * W + Math.max(0, Math.min(W - 1, x + i * dx))];
      to[y * W + x] = v / sum;
    }
    from = to;
  }
  return from;
}

export const CONDITIONS = {
  clean: {},
  noisy: { noise: 10, blur: 1.6 },
  tilt: { tilt: 0.26 }, // 15 degrees
  shadow: { shadow: true },
  glare: { glare: true },
  wood: { wood: true },
  faint: { faint: true },
};

export function render(shape, condition, seed) {
  const how = CONDITIONS[condition], rand = random(seed * 977 + 5);
  const loops = [shape.outline, ...shape.holes].map((l) => points(l));
  const xs = loops[0].map((p) => p[0]), ys = loops[0].map((p) => p[1]);
  const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const widthMm = Math.max(...xs) - Math.min(...xs);
  // a camera over the part: turned a little on the table, and tilted when the condition says so
  const turn = rand.between(-0.14, 0.14), tilt = how.tilt ?? 0, about = rand.between(0, TAU);
  const size = Math.max(widthMm, Math.max(...ys) - Math.min(...ys)), far = size * 4;
  const view = ([x, y]) => {
    const u = (x - mid[0]) * Math.cos(turn) - (y - mid[1]) * Math.sin(turn), v = (x - mid[0]) * Math.sin(turn) + (y - mid[1]) * Math.cos(turn);
    const along = u * Math.cos(about) + v * Math.sin(about), k = far / (far - along * Math.sin(tilt)), squeeze = (Math.cos(tilt) - 1) * along;
    return [(u + squeeze * Math.cos(about)) * k, (v + squeeze * Math.sin(about)) * k];
  };
  const seen = loops.map((l) => l.map(view));
  const all = seen[0], span = (i) => Math.max(...all.map((p) => Math.abs(p[i]))) * 2;
  const scale = Math.min((W * 0.78) / span(0), (H * 0.78) / span(1));
  const pixels = seen.map((l) => l.map(([x, y]) => [W / 2 + x * scale, H / 2 - y * scale]));

  const part = coverage(pixels);
  const light = rand() < 0.75; // a dark part on a light sheet, or the other way
  let bg = light ? [218, 214, 206] : [46, 48, 52], fg = light ? [70, 66, 64] : [190, 186, 178];
  if (how.faint) fg = bg.map((c) => c + (light ? -34 : 34));
  if (how.wood) { bg = [168, 128, 86]; fg = [58, 60, 66]; }
  const cast = how.shadow ? (() => {
    const by = size * scale * 0.025, a = rand.between(0, TAU);
    return blur(coverage(pixels.map((l) => l.map(([x, y]) => [x + by * Math.cos(a), y + by * Math.sin(a)]))), 3);
  })() : null;
  const spot = how.glare ? pixels[0][rand.int(0, pixels[0].length - 1)] : null, wide = size * scale * 0.07;
  const phase = rand.between(0, TAU);
  const planes = [0, 1, 2].map((c) => {
    const p = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, m = Math.min(1, part[i]);
      let under = bg[c];
      if (how.wood) under += 22 * Math.sin(y * 0.11 + 3 * Math.sin(x * 0.006 + phase)) + 9 * Math.sin(y * 0.47 + x * 0.013);
      if (cast) under *= 1 - 0.38 * cast[i];
      let v = under * (1 - m) + fg[c] * m;
      v += 18 * ((x / W - 0.5) * Math.cos(phase) + (y / H - 0.5) * Math.sin(phase)); // no room is lit evenly
      if (spot) v += (255 - v) * 0.95 * Math.exp(-((x - spot[0]) ** 2 + (y - spot[1]) ** 2) / (wide * wide));
      p[i] = v;
    }
    return blur(p, how.blur ?? 0.7);
  });
  const data = new Uint8ClampedArray(W * H * 4), sigma = how.noise ?? 2.5;
  for (let i = 0; i < W * H; i++) {
    const n = sigma * Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(TAU * rand());
    for (let c = 0; c < 3; c++) data[i * 4 + c] = planes[c][i] + n;
    data[i * 4 + 3] = 255;
  }
  return { data, w: W, h: H, widthMm };
}

export function png({ data, w, h }) {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, body) => { const t = Buffer.concat([Buffer.from(type), body]), out = Buffer.alloc(body.length + 12); out.writeUInt32BE(body.length, 0); t.copy(out, 4); out.writeUInt32BE(crc(t), body.length + 8); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(data.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
