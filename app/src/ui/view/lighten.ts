// A lighter copy of a large mesh, drawn while the view is moving. Only which corners each triangle joins differs: the corners are some of the body's own, so their facing and their colours are
// the body's own buffers. What is picked, measured and exported is never this.
import * as THREE from "three";
import { MeshoptSimplifier } from "meshoptimizer";

/** More triangles than this and the mesh is drawn lighter while the view moves. */
export const LIGHT_FROM = 200_000;
/** About as many triangles as the lighter copy has. */
const LIGHT_TO = 160_000;
/** How much a turn of the facing counts beside a shift of the surface when choosing what to take out. */
const FACING_COUNTS = 0.5;

let ready = false; // (the simplifier is WebAssembly: a mesh is drawn in full until it has been made ready, a moment after the page opens)
void MeshoptSimplifier.ready.then(() => { ready = true; });

/**
 * Triangles taken out where the surface bends least (meshoptimizer), so rims and carved edges keep their shape; null when that would save little, or the simplifier is not ready.
 * (Corners joined by cells of a grid, as before, turned triangles over and notched edges.)
 */
export function lightIndex(v: Float32Array, index: Uint32Array, facing: Float32Array | null = null): Uint32Array | null {
  if (!ready) return null;
  const target = 3 * LIGHT_TO; // (no limit on how far the surface may move: the count decides)
  const [out] = facing
    ? MeshoptSimplifier.simplifyWithAttributes(index, v, 3, facing, 3, [FACING_COUNTS, FACING_COUNTS, FACING_COUNTS], null, target, 1)
    : MeshoptSimplifier.simplify(index, v, 3, target, 1);
  return out.length && out.length < 0.7 * index.length ? out : null;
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
      if (!ready) return;
      const list = lightIndex(at.array as Float32Array, Uint32Array.from(full.array), (geo.getAttribute("normal")?.array as Float32Array | undefined) ?? null);
      made.set(full.array, (light = list ? new THREE.BufferAttribute(list, 1) : null));
    }
    if (!light) return;
    back.push([geo, full as THREE.BufferAttribute]);
    geo.setIndex(light);
  });
  try { draw(); } finally { for (const [geo, full] of back) geo.setIndex(full); }
}
