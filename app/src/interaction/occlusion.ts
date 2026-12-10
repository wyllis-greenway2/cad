// How much of an operation is hidden from where the eye is (`dec_arrow_ghost` rule 7, second part, `in_2385`): sample points of what the operation takes or gives, each tested with a ray from the eye against the picture on the screen.
// A ghost is drawn for a hidden operation only; one the eye can see is shown by the body itself moving. Pure: points, the eye and the picture in, the share of the points that a triangle stands in front of out.
import type { Vec3 } from "../math/vec.ts";

export interface Picture { vertices: Float32Array; triangles: Uint32Array }

/** Where the picture is moved to while it stands as the stretch draws it: the points `moved` (a flag per vertex) shifted by `shift`. */
export interface Shifted { moved: Uint8Array; shift: Vec3; /** vertices of a face that is not drawn: a triangle of them hides nothing */ skip?: Uint8Array }

/** The share (0 to 1) of `points` that some triangle of the picture hides from `eye`. A triangle within `slack` of a point does not hide it (the point is on the surface). */
export function hiddenShare(eye: Vec3, points: readonly Vec3[], pic: Picture, shifted: Shifted | null, slack: number): number {
  if (!points.length) return 0;
  const v = pic.vertices, t = pic.triangles;
  const n = t.length / 3;
  // the picture as drawn: every point read once (the stretch's shift put in)
  const p = new Float64Array(v.length);
  for (let i = 0; i < v.length / 3; i++) {
    const s = shifted && shifted.moved[i] ? shifted.shift : null;
    for (let k = 0; k < 3; k++) p[3 * i + k] = v[3 * i + k]! + (s ? s[k]! : 0);
  }
  let hidden = 0;
  for (const q of points) {
    const d = [q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]] as Vec3;
    const far = Math.hypot(d[0], d[1], d[2]);
    if (far < 1e-9) continue;
    const u: Vec3 = [d[0] / far, d[1] / far, d[2] / far];
    const reach = far - slack;
    let hit = false;
    for (let f = 0; f < n && !hit; f++) {
      if (shifted?.skip && shifted.skip[t[3 * f]!] && shifted.skip[t[3 * f + 1]!] && shifted.skip[t[3 * f + 2]!]) continue;
      const [a, b, c] = [3 * t[3 * f]!, 3 * t[3 * f + 1]!, 3 * t[3 * f + 2]!];
      const e1: Vec3 = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
      const e2: Vec3 = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
      const h: Vec3 = [u[1] * e2[2] - u[2] * e2[1], u[2] * e2[0] - u[0] * e2[2], u[0] * e2[1] - u[1] * e2[0]];
      const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
      if (Math.abs(det) < 1e-12) continue;
      const s: Vec3 = [eye[0] - p[a]!, eye[1] - p[a + 1]!, eye[2] - p[a + 2]!];
      const uu = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
      if (uu < 0 || uu > 1) continue;
      const w: Vec3 = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
      const vv = (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / det;
      if (vv < 0 || uu + vv > 1) continue;
      const tt = (e2[0] * w[0] + e2[1] * w[1] + e2[2] * w[2]) / det;
      if (tt > 1e-6 && tt < reach) hit = true;
    }
    if (hit) hidden++;
  }
  return hidden / points.length;
}

/** The test is not made for a picture of more triangles than this (it is made again for a clear step of the value or the eye, and a few thousand triangles for a few dozen points is a few milliseconds). */
export const HIDDEN_MAX_TRIANGLES = 20000;
/** At least this share of the operation hidden turns the ghost on; it goes off below half of it. The AI's first guess, the human's to set (`dec_arrow_ghost` rule 7). */
export const HIDDEN_ON = 0.3;
