// A SMALL PICTURE OF A MODEL'S OUTLINE (`dec_drawings`): the model seen straight on, as the lines a person would draw of it (its edge against the paper, its creases and its steps), for the block of a view.
// It is made from the mesh the screen already has, looked at pixel by pixel, so it costs little on a big model and hidden lines do not show. Not the drawing's lines: those are the kernel's, exact.
import type { Frame } from "./drawing.ts";
import { cross, dot } from "../math/vec.ts";

/** How much of each pixel is line (0 or 255), `w` by `h`, rows from the top; null when the mesh shows nothing. */
export function outlineOf(vertices: Float32Array, triangles: Uint32Array, f: Frame, w: number, h: number): Uint8Array | null {
  const x = f.x, up = cross(f.n, f.x), n = f.n;
  const count = vertices.length / 3, P = new Float32Array(count * 3); // (each vertex as the view sees it: right, up, toward the eye)
  for (let i = 0; i < count; i++) { const p = [vertices[3 * i]!, vertices[3 * i + 1]!, vertices[3 * i + 2]!] as const; P[3 * i] = dot(p, x); P[3 * i + 1] = dot(p, up); P[3 * i + 2] = dot(p, n); }
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const t of triangles) { const u = P[3 * t]!, v = P[3 * t + 1]!; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
  if (!Number.isFinite(u0)) return null;
  const pad = 3, extent = Math.max(u1 - u0, v1 - v0, 1e-9), k = Math.min((w - 2 * pad) / Math.max(u1 - u0, 1e-9), (h - 2 * pad) / Math.max(v1 - v0, 1e-9));
  const ox = (w - (u1 - u0) * k) / 2, oy = (h - (v1 - v0) * k) / 2;
  const depth = new Float32Array(w * h).fill(-Infinity), normal = new Float32Array(w * h * 3);
  for (let t = 0; t + 2 < triangles.length; t += 3) {
    const a = 3 * triangles[t]!, b = 3 * triangles[t + 1]!, c = 3 * triangles[t + 2]!;
    const ax = ox + (P[a]! - u0) * k, ay = h - oy - (P[a + 1]! - v0) * k, bx = ox + (P[b]! - u0) * k, by = h - oy - (P[b + 1]! - v0) * k, cx = ox + (P[c]! - u0) * k, cy = h - oy - (P[c + 1]! - v0) * k;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue; // (seen edge on)
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    if (x0 > x1 || y0 > y1) continue;
    const e1 = [P[b]! - P[a]!, P[b + 1]! - P[a + 1]!, P[b + 2]! - P[a + 2]!] as const, e2 = [P[c]! - P[a]!, P[c + 1]! - P[a + 1]!, P[c + 2]! - P[a + 2]!] as const;
    const m = cross(e1, e2), len = (Math.hypot(m[0], m[1], m[2]) || 1) * (m[2] < 0 ? -1 : 1);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const px = i + 0.5, py = j + 0.5;
      const wa = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area, wb = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area, wc = 1 - wa - wb;
      if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
      const d = wa * P[a + 2]! + wb * P[b + 2]! + wc * P[c + 2]!, q = j * w + i;
      if (d <= depth[q]!) continue;
      depth[q] = d; normal[3 * q] = m[0] / len; normal[3 * q + 1] = m[1] / len; normal[3 * q + 2] = m[2] / len;
    }
  }
  const ink = new Uint8Array(w * h), step = 0.04 * extent; // (a nearer face this far in front of the next is a step, drawn)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const q = j * w + i;
    if (depth[q] === -Infinity) continue;
    if (i === 0 || j === 0 || i === w - 1 || j === h - 1 || depth[q - 1] === -Infinity || depth[q + 1] === -Infinity || depth[q - w] === -Infinity || depth[q + w] === -Infinity) { ink[q] = 255; continue; }
    for (const r of [q + 1, q + w]) {
      const jump = depth[q]! - depth[r]!;
      if (Math.abs(jump) > step) ink[jump > 0 ? q : r] = 255;
      else if (normal[3 * q]! * normal[3 * r]! + normal[3 * q + 1]! * normal[3 * r + 1]! + normal[3 * q + 2]! * normal[3 * r + 2]! < 0.85) ink[q] = 255;
    }
  }
  return ink;
}
