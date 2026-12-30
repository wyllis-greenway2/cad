// The body's own triangles lent to what is drawn over it (the highlight): a mesh body has hundreds of thousands, and a copy of them at every hover was a stutter.
import * as THREE from "three";

/** Triangles of a mesh that is already loaded: its corners, and which of them (three to a triangle). */
export interface Borrowed { vertices: Float32Array; index: Uint32Array }

const corners = new WeakMap<Float32Array, THREE.BufferAttribute>(), orders = new WeakMap<Uint32Array, THREE.BufferAttribute>(), flats = new WeakMap<readonly number[], THREE.BufferAttribute>();
const made = <K extends object>(kept: WeakMap<K, THREE.BufferAttribute>, key: K, make: () => THREE.BufferAttribute): THREE.BufferAttribute => kept.get(key) ?? (kept.set(key, make()), kept.get(key)!);

/** A mesh of triangles that borrows its buffers: `giveBack` before it is disposed, or the disposal would take the buffers from the body too. */
export function borrowedMesh(b: Borrowed, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", made(corners, b.vertices, () => new THREE.BufferAttribute(b.vertices, 3)));
  g.setIndex(made(orders, b.index, () => new THREE.BufferAttribute(b.index, 1)));
  g.userData.borrowed = true;
  return new THREE.Mesh(g, mat);
}
/** Loose triangles (flat xyz) of a face that stays the same: made into a buffer once. */
export function keptMesh(tris: readonly number[], mat: THREE.Material): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", made(flats, tris, () => new THREE.Float32BufferAttribute(tris as number[], 3)));
  g.userData.borrowed = true;
  return new THREE.Mesh(g, mat);
}
export function giveBack(g: THREE.BufferGeometry): void {
  if (!g.userData.borrowed) return;
  g.deleteAttribute("position");
  g.setIndex(null);
}

/** The triangles of these ranges of the index list (the whole list itself when that is all of them); the same array for the same ranges. */
const cuts = new WeakMap<Uint32Array, Map<string, Uint32Array>>();
export function rangesOf(triangles: Uint32Array, ranges: readonly (readonly [number, number])[]): Uint32Array {
  if (ranges.length === 1 && ranges[0]![0] === 0 && ranges[0]![1] >= triangles.length) return triangles;
  const key = ranges.map((r) => r.join(":")).join();
  const mine = cuts.get(triangles) ?? (cuts.set(triangles, new Map()), cuts.get(triangles)!);
  let out = mine.get(key);
  if (!out) {
    out = new Uint32Array(ranges.reduce((a, [, n]) => a + n, 0));
    let at = 0;
    for (const [start, n] of ranges) { out.set(triangles.subarray(start, start + n), at); at += n; }
    mine.set(key, out);
  }
  return out;
}
