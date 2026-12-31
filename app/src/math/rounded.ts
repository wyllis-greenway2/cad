// A sculpted sheet's triangles made to lie on gradual curves (`dec_sculpt`): where the sheet bends, each triangle is cut in four and the corners are placed by Loop's rules, twice over. The brushed triangles stay what is kept
// and edited; this is what is drawn and what is put on the body. Flat places, the open rim and sharp creases stay as they are. Pure numbers.

export interface Rounded { vertices: Float32Array; triangles: Uint32Array; normals: Float32Array }

const BEND = Math.cos((2 * Math.PI) / 180), CREASE = Math.cos((50 * Math.PI) / 180);
const LEVELS = 1; // (two made four times the triangles for little more to see, and the model slow)

interface Edge { a: number; b: number; tris: number[]; far: number[]; mid: number }

function once(P: number[], T: number[]): { P: number[]; T: number[] } {
  const n = P.length / 3, edges = new Map<number, Edge>();
  const key = (a: number, b: number): number => (a < b ? a * n + b : b * n + a);
  const normal: number[] = [];
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [3 * T[t]!, 3 * T[t + 1]!, 3 * T[t + 2]!];
    const x = [P[b]! - P[a]!, P[b + 1]! - P[a + 1]!, P[b + 2]! - P[a + 2]!], y = [P[c]! - P[a]!, P[c + 1]! - P[a + 1]!, P[c + 2]! - P[a + 2]!];
    const m = [x[1]! * y[2]! - x[2]! * y[1]!, x[2]! * y[0]! - x[0]! * y[2]!, x[0]! * y[1]! - x[1]! * y[0]!], l = Math.hypot(m[0]!, m[1]!, m[2]!) || 1;
    normal.push(m[0]! / l, m[1]! / l, m[2]! / l);
    for (let k = 0; k < 3; k++) {
      const u = T[t + k]!, v = T[t + ((k + 1) % 3)]!, id = key(u, v);
      let e = edges.get(id);
      if (!e) edges.set(id, (e = { a: u, b: v, tris: [], far: [], mid: -1 }));
      e.tris.push(t); e.far.push(T[t + ((k + 2) % 3)]!);
    }
  }
  const bent = new Uint8Array(n), held = new Uint8Array(n), crease = (e: Edge): boolean => {
    if (e.tris.length !== 2) return true;
    const [s, t] = [e.tris[0]!, e.tris[1]!];
    return normal[s]! * normal[t]! + normal[s + 1]! * normal[t + 1]! + normal[s + 2]! * normal[t + 2]! < CREASE;
  };
  const around: number[][] = Array.from({ length: n }, () => []);
  for (const e of edges.values()) {
    around[e.a]!.push(e.b); around[e.b]!.push(e.a);
    if (crease(e)) { held[e.a] = 1; held[e.b] = 1; continue; }
    const [s, t] = [e.tris[0]!, e.tris[1]!];
    if (normal[s]! * normal[t]! + normal[s + 1]! * normal[t + 1]! + normal[s + 2]! * normal[t + 2]! < BEND) { bent[e.a] = 1; bent[e.b] = 1; }
  }
  const out = P.slice();
  for (let v = 0; v < n; v++) {
    const near = around[v]!, k = near.length;
    if (!bent[v] || held[v] || k < 3) continue;
    const share = k === 3 ? 3 / 16 : 3 / (8 * k);
    for (let i = 0; i < 3; i++) out[3 * v + i] = (1 - k * share) * P[3 * v + i]! + share * near.reduce((sum, u) => sum + P[3 * u + i]!, 0);
  }
  for (const e of edges.values()) {
    if (!bent[e.a] && !bent[e.b]) continue;
    e.mid = out.length / 3;
    const straight = crease(e);
    for (let i = 0; i < 3; i++) out.push(straight ? (P[3 * e.a + i]! + P[3 * e.b + i]!) / 2 : 0.375 * (P[3 * e.a + i]! + P[3 * e.b + i]!) + 0.125 * (P[3 * e.far[0]! + i]! + P[3 * e.far[1]! + i]!));
  }
  const tris: number[] = [];
  const far = (a: number, b: number): number => Math.hypot(out[3 * a]! - out[3 * b]!, out[3 * a + 1]! - out[3 * b + 1]!, out[3 * a + 2]! - out[3 * b + 2]!);
  for (let t = 0; t < T.length; t += 3) {
    const c = [T[t]!, T[t + 1]!, T[t + 2]!];
    const m = [0, 1, 2].map((k) => edges.get(key(c[k]!, c[(k + 1) % 3]!))!.mid);
    const cut = m.filter((x) => x >= 0).length;
    if (cut === 0) tris.push(...c);
    else if (cut === 3) tris.push(c[0]!, m[0]!, m[2]!, m[0]!, c[1]!, m[1]!, m[2]!, m[1]!, c[2]!, m[0]!, m[1]!, m[2]!);
    else {
      // (turned so that the first cut side is a-b, and with two, the other is b-c)
      const r = cut === 1 ? m.findIndex((x) => x >= 0) : (m.findIndex((x) => x < 0) + 1) % 3;
      const [a, b, d] = [c[r]!, c[(r + 1) % 3]!, c[(r + 2) % 3]!], ab = m[r]!, bd = m[(r + 1) % 3]!;
      if (cut === 1) tris.push(a, ab, d, ab, b, d);
      else if (far(a, bd) < far(ab, d)) tris.push(ab, b, bd, a, ab, bd, a, bd, d);
      else tris.push(ab, b, bd, a, ab, d, ab, bd, d);
    }
  }
  return { P: out, T: tris };
}

/** The mesh rounded, with a normal for each corner. A mesh too large to be cut finer within `most` triangles is left as it is. */
export function rounded(vertices: ArrayLike<number>, triangles: ArrayLike<number>, most = 500_000): Rounded {
  let m = { P: Array.from(vertices), T: Array.from(triangles) };
  for (let i = 0; i < LEVELS && (m.T.length / 3) * 4 <= most; i++) m = once(m.P, m.T);
  const v = new Float32Array(m.P), t = new Uint32Array(m.T), normals = new Float32Array(v.length);
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [3 * t[i]!, 3 * t[i + 1]!, 3 * t[i + 2]!];
    const x = [v[b]! - v[a]!, v[b + 1]! - v[a + 1]!, v[b + 2]! - v[a + 2]!], y = [v[c]! - v[a]!, v[c + 1]! - v[a + 1]!, v[c + 2]! - v[a + 2]!];
    const n = [x[1]! * y[2]! - x[2]! * y[1]!, x[2]! * y[0]! - x[0]! * y[2]!, x[0]! * y[1]! - x[1]! * y[0]!];
    for (const at of [a, b, c]) { normals[at]! += n[0]!; normals[at + 1]! += n[1]!; normals[at + 2]! += n[2]!; }
  }
  return { vertices: v, triangles: t, normals };
}

const SHARP = Math.cos((25 * Math.PI) / 180); // (a crease is some 44 degrees from side to side: at a wider angle it is shaded sharp in some places and soft in others, and looks saw-toothed)

/** On a mesh from outside (a scan) a bend of 25 to 45 degrees between two triangles is its roughness, not an edge: drawn hard it shows as teeth along every shallow ridge. */
export const ROUGH_SHARP = Math.cos((45 * Math.PI) / 180);

/** For drawing: a corner on a sharp edge is given once for each side, each with that side's own normal, so the light does not run on over the edge (the rim of a round wall, the edge of a block). */
export function sharpEdged(vertices: ArrayLike<number>, triangles: ArrayLike<number>, sharp = SHARP): Rounded {
  // (on flat arrays and making nothing per corner: it runs after every touch of a sculpt brush)
  const count = triangles.length / 3, n = vertices.length / 3;
  const face = new Float64Array(3 * count), size = new Float64Array(count), start = new Int32Array(n + 1);
  for (let t = 0; t < count; t++) {
    const a = 3 * triangles[3 * t]!, b = 3 * triangles[3 * t + 1]!, c = 3 * triangles[3 * t + 2]!;
    const ux = vertices[b]! - vertices[a]!, uy = vertices[b + 1]! - vertices[a + 1]!, uz = vertices[b + 2]! - vertices[a + 2]!;
    const wx = vertices[c]! - vertices[a]!, wy = vertices[c + 1]! - vertices[a + 1]!, wz = vertices[c + 2]! - vertices[a + 2]!;
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; // (as long as twice the area: a sliver weighs little)
    face[3 * t] = x; face[3 * t + 1] = y; face[3 * t + 2] = z; size[t] = Math.sqrt(x * x + y * y + z * z);
    for (let k = 0; k < 3; k++) start[triangles[3 * t + k]! + 1]!++;
  }
  for (let v = 0; v < n; v++) start[v + 1]! += start[v]!;
  const round = new Int32Array(triangles.length), filled = start.slice(0, n);
  for (let t = 0; t < count; t++) for (let k = 0; k < 3; k++) round[filled[triangles[3 * t + k]!]!++] = t;
  const V: number[] = [], N: number[] = [], T = new Uint32Array(triangles.length);
  // (the sides of the corner in hand: the way the first triangle of each faces, and where each is in V)
  const way: number[] = [], at: number[] = [];
  for (let v = 0; v < n; v++) {
    const from = start[v]!, to = start[v + 1]!;
    for (let i = from + 1; i < to; i++) { // (the largest triangle first)
      const t = round[i]!;
      let j = i - 1;
      for (; j >= from && size[round[j]!]! < size[t]!; j--) round[j + 1] = round[j]!;
      round[j + 1] = t;
    }
    way.length = 0; at.length = 0;
    for (let i = from; i < to; i++) {
      const t = round[i]!, x = face[3 * t]!, y = face[3 * t + 1]!, z = face[3 * t + 2]!, l = size[t]! || 1;
      let s = 0;
      while (s < at.length && !(way[3 * s]! * (x / l) + way[3 * s + 1]! * (y / l) + way[3 * s + 2]! * (z / l) > sharp)) s++;
      if (s === at.length) {
        way.push(x / l, y / l, z / l); at.push(V.length / 3);
        V.push(vertices[3 * v]!, vertices[3 * v + 1]!, vertices[3 * v + 2]!); N.push(0, 0, 0);
      }
      const here = at[s]!;
      N[3 * here]! += x; N[3 * here + 1]! += y; N[3 * here + 2]! += z;
      for (let k = 0; k < 3; k++) if (triangles[3 * t + k] === v) T[3 * t + k] = here;
    }
  }
  return { vertices: new Float32Array(V), triangles: T, normals: new Float32Array(N) };
}
