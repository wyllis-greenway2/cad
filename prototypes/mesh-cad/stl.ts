// Binary STL in and out for the Mesh to CAD test bed (prototype: never imported by app code). Corners with the very same numbers are made one on reading.
import { readFileSync, writeFileSync } from "node:fs";
import type { Mesh } from "../../app/src/meshcad/compiler/types.ts";

/** The mesh in the bytes of an STL file (binary, or the text kind). */
export function parseStl(bytes: Uint8Array): Mesh {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), known = new Map<string, number>(), vertices: number[] = [], triangles: number[] = [];
  const corner = (x: number, y: number, z: number): number => {
    const key = `${x},${y},${z}`;
    let at = known.get(key);
    if (at === undefined) { at = vertices.length / 3; known.set(key, at); vertices.push(x, y, z); }
    return at;
  };
  const three = (a: number, b: number, c: number): void => { if (a !== b && b !== c && a !== c) triangles.push(a, b, c); };
  const count = bytes.byteLength >= 84 ? view.getUint32(80, true) : -1;
  if (count >= 0 && 84 + 50 * count === bytes.byteLength) {
    for (let t = 0; t < count; t++) {
      const at = 84 + 50 * t + 12, c: number[] = [];
      for (let k = 0; k < 3; k++) c.push(corner(view.getFloat32(at + 12 * k, true), view.getFloat32(at + 12 * k + 4, true), view.getFloat32(at + 12 * k + 8, true)));
      three(c[0]!, c[1]!, c[2]!);
    }
  } else {
    const text = new TextDecoder().decode(bytes), found = text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g);
    let c: number[] = [];
    for (const m of found) { c.push(corner(Number(m[1]), Number(m[2]), Number(m[3]))); if (c.length === 3) { three(c[0]!, c[1]!, c[2]!); c = []; } }
  }
  return { vertices: Float64Array.from(vertices), triangles: Uint32Array.from(triangles) };
}
export const readStl = (file: string): Mesh => parseStl(readFileSync(file));

/** The mesh as the bytes of a binary STL file. */
export function stlBytes(mesh: Mesh): Uint8Array {
  const V = mesh.vertices, T = mesh.triangles, count = Math.floor(T.length / 3), bytes = new Uint8Array(84 + 50 * count), view = new DataView(bytes.buffer);
  view.setUint32(80, count, true);
  for (let t = 0; t < count; t++) {
    const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!, at = 84 + 50 * t;
    const ux = V[b]! - V[a]!, uy = V[b + 1]! - V[a + 1]!, uz = V[b + 2]! - V[a + 2]!, vx = V[c]! - V[a]!, vy = V[c + 1]! - V[a + 1]!, vz = V[c + 2]! - V[a + 2]!;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
    view.setFloat32(at, nx / l, true); view.setFloat32(at + 4, ny / l, true); view.setFloat32(at + 8, nz / l, true);
    [a, b, c].forEach((p, k) => { for (let i = 0; i < 3; i++) view.setFloat32(at + 12 + 12 * k + 4 * i, V[p + i]!, true); });
  }
  return bytes;
}
export const writeStl = (file: string, mesh: Mesh): void => writeFileSync(file, stlBytes(mesh));
