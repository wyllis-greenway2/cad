// A small picture of a scanned model, for the list of scans: seen from above and a corner, lit from the front, nothing behind it.
const TURN = Math.PI / 4, DOWN = 30 * Math.PI / 180;

/** `positions`: x, y, z per vertex with z up; `triangles`: three vertices each. Answers w * h pixels of red, green, blue, strength. */
export function modelPicture(positions: Float32Array, triangles: Uint32Array, w: number, h: number): Uint8ClampedArray<ArrayBuffer> {
  const n = positions.length / 3, flat = new Float32Array(3 * n);
  const ct = Math.cos(TURN), st = Math.sin(TURN), cd = Math.cos(DOWN), sd = Math.sin(DOWN);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = positions[3 * i]!, y = positions[3 * i + 1]!, z = positions[3 * i + 2]!;
    const across = ct * x - st * y, away = st * x + ct * y;
    const u = across, v = -(z * cd + away * sd);
    flat[3 * i] = u; flat[3 * i + 1] = v; flat[3 * i + 2] = away * cd - z * sd; // (the last: how far from the eye)
    left = Math.min(left, u); right = Math.max(right, u); top = Math.min(top, v); bottom = Math.max(bottom, v);
  }
  const scale = 0.9 * Math.min(w / Math.max(1e-9, right - left), h / Math.max(1e-9, bottom - top));
  for (let i = 0; i < n; i++) {
    flat[3 * i] = (flat[3 * i]! - (left + right) / 2) * scale + w / 2;
    flat[3 * i + 1] = (flat[3 * i + 1]! - (top + bottom) / 2) * scale + h / 2;
    flat[3 * i + 2] = flat[3 * i + 2]! * scale;
  }
  const out = new Uint8ClampedArray(4 * w * h), depth = new Float32Array(w * h).fill(Infinity);
  for (let t = 0; t < triangles.length; t += 3) {
    const a = 3 * triangles[t]!, b = 3 * triangles[t + 1]!, c = 3 * triangles[t + 2]!;
    const ax = flat[a]!, ay = flat[a + 1]!, az = flat[a + 2]!;
    const ux = flat[b]! - ax, uy = flat[b + 1]! - ay, uz = flat[b + 2]! - az;
    const vx = flat[c]! - ax, vy = flat[c + 1]! - ay, vz = flat[c + 2]! - az;
    const area = ux * vy - uy * vx;
    if (Math.abs(area) < 1e-9) continue;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz;
    const shade = 90 + 150 * Math.abs(area) / Math.hypot(nx, ny, area);
    for (let y = Math.max(0, Math.floor(Math.min(ay, ay + uy, ay + vy))); y <= Math.min(h - 1, Math.ceil(Math.max(ay, ay + uy, ay + vy))); y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, ax + ux, ax + vx))); x <= Math.min(w - 1, Math.ceil(Math.max(ax, ax + ux, ax + vx))); x++) {
        const px = x + 0.5 - ax, py = y + 0.5 - ay;
        const p = (px * vy - py * vx) / area, q = (ux * py - uy * px) / area;
        if (p < -0.001 || q < -0.001 || p + q > 1.001) continue;
        const z = az + p * uz + q * vz, i = y * w + x;
        if (z >= depth[i]!) continue;
        depth[i] = z;
        out[4 * i] = out[4 * i + 1] = out[4 * i + 2] = shade; out[4 * i + 3] = 255;
      }
  }
  return out;
}
