// Normals for a mesh with sharp edges: a corner is lit by the faces round it that lie within `CREASE` of its own face, and is given twice where the faces round it part further. A plain average
// smeared a steep wall's darkness across the large flat triangles beside it (the model's own picture of a body keeps such edges sharp too).

/** Faces further apart than this make a sharp edge. */
const CREASE = Math.PI / 6;

/** `index` with its corners split at sharp edges: the new index, which old corner each new one is (`from`), and each new corner's normal. Corners past the old count are the added ones. */
export function creased(positions: Float32Array, index: Uint32Array): { index: Uint32Array; from: Uint32Array; normals: Float32Array } {
  const corners = positions.length / 3, faces = index.length / 3, within = Math.cos(CREASE);
  const face = new Float32Array(3 * faces), long = new Float32Array(faces); // (each face's normal as long as twice its area, and that length)
  const start = new Uint32Array(corners + 1);
  for (let f = 0; f < faces; f++) {
    const a = 3 * index[3 * f]!, b = 3 * index[3 * f + 1]!, c = 3 * index[3 * f + 2]!;
    const ux = positions[b]! - positions[a]!, uy = positions[b + 1]! - positions[a + 1]!, uz = positions[b + 2]! - positions[a + 2]!;
    const vx = positions[c]! - positions[a]!, vy = positions[c + 1]! - positions[a + 1]!, vz = positions[c + 2]! - positions[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    face[3 * f] = x; face[3 * f + 1] = y; face[3 * f + 2] = z;
    long[f] = Math.hypot(x, y, z);
    for (let k = 0; k < 3; k++) start[index[3 * f + k]! + 1]!++;
  }
  for (let i = 0; i < corners; i++) start[i + 1]! += start[i]!;
  const round = new Uint32Array(index.length), at = start.slice(0, corners); // (the places in `index` that use each corner)
  for (let i = 0; i < index.length; i++) round[at[index[i]!]!++] = i;
  const out = new Uint32Array(index.length), from: number[] = [], normals: number[] = new Array(3 * corners).fill(0);
  for (let i = 0; i < corners; i++) from.push(i);
  const made: number[] = []; // (the corners this one has become)
  for (let v = 0; v < corners; v++) {
    made.length = 0;
    for (let j = start[v]!; j < start[v + 1]!; j++) {
      const f = (round[j]! / 3) | 0;
      let x = 0, y = 0, z = 0;
      for (let k = start[v]!; k < start[v + 1]!; k++) {
        const g = (round[k]! / 3) | 0;
        if (face[3 * f]! * face[3 * g]! + face[3 * f + 1]! * face[3 * g + 1]! + face[3 * f + 2]! * face[3 * g + 2]! >= within * long[f]! * long[g]!) { x += face[3 * g]!; y += face[3 * g + 1]!; z += face[3 * g + 2]!; }
      }
      const l = Math.hypot(x, y, z) || 1;
      x /= l; y /= l; z /= l;
      let n = made.find((m) => normals[3 * m]! * x + normals[3 * m + 1]! * y + normals[3 * m + 2]! * z > 0.999);
      if (n === undefined) {
        n = made.length ? from.push(v) - 1 : v;
        normals[3 * n] = x; normals[3 * n + 1] = y; normals[3 * n + 2] = z;
        made.push(n);
      }
      out[round[j]!] = n;
    }
  }
  return { index: out, from: Uint32Array.from(from), normals: Float32Array.from(normals) };
}
