// A lighter copy of a large mesh, drawn while the view is moving. Only which corners each triangle joins differs: the corners near each other are taken as one of them, so the corners, their facing and their colours are
// the body's own buffers. What is picked, measured and exported is never this.
import * as THREE from "three";

/** More triangles than this and the mesh is drawn lighter while the view moves. */
export const LIGHT_FROM = 200_000;
/** About as many triangles as the lighter copy has. */
const LIGHT_TO = 160_000;

/** How alike two corners' facings must be (the cosine between them) for one to stand for the other. */
const ALIKE = 0.7;

/**
 * The corners joined by cells of a grid sized so that about `LIGHT_TO` triangles stay; null when that would save little. A corner stands only for corners that face the same way (`facing`), so
 * the two sides of a thin wall are not made one, and no triangle is left turned over: its corners are given back to it. Either showed as splinters all over a bumpy mesh.
 */
export function lightIndex(v: ArrayLike<number>, index: ArrayLike<number>, facing: ArrayLike<number> | null = null): Uint32Array | null {
  let area = 0, x0 = Infinity, y0 = Infinity, z0 = Infinity;
  const was = new Float32Array(index.length); // (each triangle's own facing, three numbers each)
  const faced = (i: number, a: number, b: number, c: number, into: Float32Array, at: number): void => {
    const ux = v[b]! - v[a]!, uy = v[b + 1]! - v[a + 1]!, uz = v[b + 2]! - v[a + 2]!, wx = v[c]! - v[a]!, wy = v[c + 1]! - v[a + 1]!, wz = v[c + 2]! - v[a + 2]!;
    into[at] = uy * wz - uz * wy; into[at + 1] = uz * wx - ux * wz; into[at + 2] = ux * wy - uy * wx;
  };
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i]!, b = 3 * index[i + 1]!, c = 3 * index[i + 2]!;
    faced(i, a, b, c, was, i);
    area += Math.hypot(was[i]!, was[i + 1]!, was[i + 2]!) / 2;
    x0 = Math.min(x0, v[a]!); y0 = Math.min(y0, v[a + 1]!); z0 = Math.min(z0, v[a + 2]!);
  }
  const cell = Math.sqrt((2 * area) / LIGHT_TO) || 1;
  const cells = new Map<string, number[]>(), stands = new Int32Array(v.length / 3).fill(-1);
  const alike = (a: number, b: number): boolean => !facing || facing[3 * a]! * facing[3 * b]! + facing[3 * a + 1]! * facing[3 * b + 1]! + facing[3 * a + 2]! * facing[3 * b + 2]! > ALIKE;
  const rep = (n: number): number => {
    if (stands[n]! >= 0) return stands[n]!;
    const key = `${Math.floor((v[3 * n]! - x0) / cell)},${Math.floor((v[3 * n + 1]! - y0) / cell)},${Math.floor((v[3 * n + 2]! - z0) / cell)}`;
    let here = cells.get(key);
    if (!here) cells.set(key, (here = []));
    let r = here.find((q) => alike(q, n));
    if (r === undefined) here.push((r = n));
    return (stands[n] = r);
  };
  for (let i = 0; i < index.length; i++) rep(index[i]!);
  // a triangle turned over by the joining gets its own corners back; that can turn a neighbour, so again until none is (each pass frees corners, so it ends)
  const now = new Float32Array(3);
  for (let freed = true; freed;) {
    freed = false;
    for (let i = 0; i < index.length; i += 3) {
      const p = index[i]!, q = index[i + 1]!, r = index[i + 2]!, a = stands[p]!, b = stands[q]!, c = stands[r]!;
      if (a === b || b === c || a === c || (a === p && b === q && c === r)) continue;
      faced(i, 3 * a, 3 * b, 3 * c, now, 0);
      // (turned from how it lay, or from how its new corners are lit)
      const lit = (k: number): number => (facing ? facing[3 * a + k]! + facing[3 * b + k]! + facing[3 * c + k]! : 0);
      if (now[0]! * was[i]! + now[1]! * was[i + 1]! + now[2]! * was[i + 2]! < 0 || now[0]! * lit(0) + now[1]! * lit(1) + now[2]! * lit(2) < 0) { stands[p] = p; stands[q] = q; stands[r] = r; freed = true; }
    }
  }
  const out = new Uint32Array(index.length);
  let at = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = stands[index[i]!]!, b = stands[index[i + 1]!]!, c = stands[index[i + 2]!]!;
    if (a === b || b === c || a === c) continue;
    out[at++] = a; out[at++] = b; out[at++] = c;
  }
  return at && at < 0.7 * index.length ? out.slice(0, at) : null;
}

const made = new WeakMap<ArrayBufferView, THREE.BufferAttribute | null>(); // (by the full list, made once)

/** Draw with every large mesh under these groups lighter: they are as they were again when `draw` is done. */
export function drawLight(groups: readonly THREE.Object3D[], draw: () => void): void {
  const back: [THREE.BufferGeometry, THREE.BufferAttribute][] = [];
  for (const g of groups) g.traverse((o) => {
    const geo = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry : null, full = geo?.getIndex(), at = geo?.getAttribute("position");
    if (!geo || !full || !at || !o.visible || full.count / 3 <= LIGHT_FROM || geo.groups.length) return;
    let light = made.get(full.array);
    if (light === undefined) {
      const list = lightIndex(at.array, full.array, geo.getAttribute("normal")?.array ?? null);
      made.set(full.array, (light = list ? new THREE.BufferAttribute(list, 1) : null));
    }
    if (!light) return;
    back.push([geo, full as THREE.BufferAttribute]);
    geo.setIndex(light);
  });
  try { draw(); } finally { for (const [geo, full] of back) geo.setIndex(full); }
}
