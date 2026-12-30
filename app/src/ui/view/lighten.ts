// A lighter copy of a large mesh, drawn while the view is moving. Only which corners each triangle joins differs: the corners near each other are taken as one of them, so the corners, their facing and their colours are
// the body's own buffers. What is picked, measured and exported is never this.
import * as THREE from "three";

/** More triangles than this and the mesh is drawn lighter while the view moves. */
export const LIGHT_FROM = 150_000;
/** About as many triangles as the lighter copy has. */
const LIGHT_TO = 80_000;

/** The corners joined by cells of a grid sized so that about `LIGHT_TO` triangles stay; the list given back when that would save little. */
export function lightIndex(v: ArrayLike<number>, index: ArrayLike<number>): Uint32Array | null {
  let area = 0, x0 = Infinity, y0 = Infinity, z0 = Infinity;
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i]!, b = 3 * index[i + 1]!, c = 3 * index[i + 2]!;
    const ux = v[b]! - v[a]!, uy = v[b + 1]! - v[a + 1]!, uz = v[b + 2]! - v[a + 2]!, wx = v[c]! - v[a]!, wy = v[c + 1]! - v[a + 1]!, wz = v[c + 2]! - v[a + 2]!;
    area += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
    x0 = Math.min(x0, v[a]!); y0 = Math.min(y0, v[a + 1]!); z0 = Math.min(z0, v[a + 2]!);
  }
  const cell = Math.sqrt((2 * area) / LIGHT_TO) || 1;
  const first = new Map<string, number>(), stands = new Int32Array(v.length / 3).fill(-1);
  const rep = (n: number): number => {
    if (stands[n]! >= 0) return stands[n]!;
    const key = `${Math.floor((v[3 * n]! - x0) / cell)},${Math.floor((v[3 * n + 1]! - y0) / cell)},${Math.floor((v[3 * n + 2]! - z0) / cell)}`;
    let r = first.get(key);
    if (r === undefined) first.set(key, (r = n));
    return (stands[n] = r);
  };
  const out = new Uint32Array(index.length);
  let at = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = rep(index[i]!), b = rep(index[i + 1]!), c = rep(index[i + 2]!);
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
      const list = lightIndex(at.array, full.array);
      made.set(full.array, (light = list ? new THREE.BufferAttribute(list, 1) : null));
    }
    if (!light) return;
    back.push([geo, full as THREE.BufferAttribute]);
    geo.setIndex(light);
  });
  try { draw(); } finally { for (const [geo, full] of back) geo.setIndex(full); }
}
