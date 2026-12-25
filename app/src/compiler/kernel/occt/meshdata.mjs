// A triangle mesh as text that a step can keep (`dec_import_mesh`): the corner points as 32 bit floats and the triangles as 32 bit numbers, behind a small header, in base64. Plain JavaScript: the importer and the kernel both read it.

const CHUNK = 0x8000;
/** The mesh as one string: [number of points, number of triangles] then the points (x y z each) then the triangles (three point numbers each). */
export function encodeMesh(mesh) {
  const nv = mesh.vertices.length / 3, nt = mesh.triangles.length / 3;
  const bytes = new Uint8Array(8 + mesh.vertices.length * 4 + mesh.triangles.length * 4);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, nv, true); view.setUint32(4, nt, true);
  mesh.vertices.forEach((v, i) => view.setFloat32(8 + 4 * i, v, true));
  mesh.triangles.forEach((t, i) => view.setUint32(8 + 4 * mesh.vertices.length + 4 * i, t, true));
  let out = "";
  for (let i = 0; i < bytes.length; i += CHUNK) out += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(out);
}

/** The mesh a string made by `encodeMesh` holds; throws when it is not one. */
export function decodeMesh(text) {
  const bin = atob(text);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (bytes.length < 8) throw new Error("the mesh this step imported is damaged");
  const view = new DataView(bytes.buffer);
  const [nv, nt] = [view.getUint32(0, true), view.getUint32(4, true)];
  if (bytes.length !== 8 + nv * 12 + nt * 12) throw new Error("the mesh this step imported is damaged");
  const vertices = new Float32Array(nv * 3), triangles = new Uint32Array(nt * 3);
  for (let i = 0; i < vertices.length; i++) vertices[i] = view.getFloat32(8 + 4 * i, true);
  for (let i = 0; i < triangles.length; i++) triangles[i] = view.getUint32(8 + 4 * vertices.length + 4 * i, true);
  return { vertices, triangles };
}

/** The closed surfaces a body's mesh is made of, the outer one first: after it, its sealed cavities (which face inward in the mesh and are given facing outward, to be built as solids and taken out). */
export function surfacesOfMesh({ vertices, triangles }) {
  const up = new Map(), top = (v) => { while (up.has(v)) v = up.get(v); return v; };
  for (let i = 0; i < triangles.length; i += 3) for (const k of [1, 2]) { const a = top(triangles[i]), b = top(triangles[i + k]); if (a !== b) up.set(a, b); }
  const pieces = new Map();
  for (let i = 0; i < triangles.length; i += 3) {
    const key = top(triangles[i]);
    const piece = pieces.get(key) ?? pieces.set(key, { vertices: [], triangles: [], at: new Map(), volume: 0 }).get(key);
    const c = [0, 1, 2].map((k) => triangles[i + k]);
    const [p, q, r] = c.map((v) => [vertices[3 * v], vertices[3 * v + 1], vertices[3 * v + 2]]);
    piece.volume += p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
    for (const v of c) {
      let n = piece.at.get(v);
      if (n === undefined) { piece.at.set(v, (n = piece.at.size)); piece.vertices.push(vertices[3 * v], vertices[3 * v + 1], vertices[3 * v + 2]); }
      piece.triangles.push(n);
    }
  }
  return [...pieces.values()].sort((a, b) => b.volume - a.volume).map(({ vertices: v, triangles: t, volume }) => {
    if (volume < 0) for (let i = 0; i < t.length; i += 3) [t[i + 1], t[i + 2]] = [t[i + 2], t[i + 1]];
    return { vertices: v, triangles: t, cavity: volume < 0 };
  });
}
