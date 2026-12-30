// The panel as files (`dec_scan3d`): STL for the app's own import and for making it, GLB to keep the picture's colour on it.
import type { PanelMesh } from "./relief.ts";

export function stlOf({ positions, triangles }: PanelMesh): Uint8Array {
  const count = triangles.length / 3, out = new Uint8Array(84 + 50 * count), view = new DataView(out.buffer);
  view.setUint32(80, count, true);
  for (let t = 0; t < count; t++) for (let k = 0; k < 9; k++) view.setFloat32(84 + 50 * t + 12 + 4 * k, positions[3 * triangles[3 * t + ((k / 3) | 0)]! + (k % 3)]!, true);
  return out;
}

/** A binary glTF with the picture (PNG or JPEG bytes) on the panel. The panel comes standing with z up; glTF is in metres with y up, the viewer
 *  towards +z, so it stands there too, facing the viewer. */
export function glbOf({ positions, uvs, triangles }: PanelMesh, picture: Uint8Array, type: string): Uint8Array {
  const points = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) { points[i] = positions[i]! / 1000; points[i + 1] = positions[i + 2]! / 1000; points[i + 2] = -positions[i + 1]! / 1000; }
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  points.forEach((v, i) => { low[i % 3] = Math.min(low[i % 3]!, v); high[i % 3] = Math.max(high[i % 3]!, v); });
  const parts = [new Uint8Array(points.buffer), new Uint8Array(uvs.buffer, uvs.byteOffset, uvs.byteLength), new Uint8Array(triangles.buffer, triangles.byteOffset, triangles.byteLength), picture];
  const round = (x: number): number => Math.ceil(x / 4) * 4;
  let size = 0;
  const bufferViews = parts.map((p) => { const v = { buffer: 0, byteOffset: size, byteLength: p.byteLength }; size += round(p.byteLength); return v; });
  const json = {
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.8 } }],
    textures: [{ source: 0 }], images: [{ bufferView: 3, mimeType: type }],
    accessors: [{ bufferView: 0, componentType: 5126, count: points.length / 3, type: "VEC3", min: low, max: high }, { bufferView: 1, componentType: 5126, count: uvs.length / 2, type: "VEC2" }, { bufferView: 2, componentType: 5125, count: triangles.length, type: "SCALAR" }],
    bufferViews, buffers: [{ byteLength: size }],
  };
  const text = new TextEncoder().encode(JSON.stringify(json)), head = round(text.length);
  const out = new Uint8Array(12 + 8 + head + 8 + size), view = new DataView(out.buffer);
  [0x46546c67, 2, out.length, head, 0x4e4f534a].forEach((v, i) => view.setUint32(4 * i, v, true));
  out.fill(32, 20, 20 + head); out.set(text, 20);
  view.setUint32(20 + head, size, true); view.setUint32(24 + head, 0x004e4942, true);
  parts.forEach((p, i) => out.set(p, 28 + head + bufferViews[i]!.byteOffset));
  return out;
}
