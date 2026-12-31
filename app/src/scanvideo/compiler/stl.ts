// A model the server made (a binary STL), as the corners the world view draws (`dec_scan_fresh_link`), for looking at before it is added.
export interface Seen { positions: Float32Array; uvs: Float32Array; triangles: Uint32Array; /** the middle and the radius of what holds it */ at: [number, number, number]; radius: number }

export function readStl(stl: Uint8Array, scale: number): Seen {
  const data = new DataView(stl.buffer, stl.byteOffset, stl.byteLength), count = Math.max(0, Math.min(data.getUint32(80, true), Math.floor((stl.byteLength - 84) / 50)));
  const positions = new Float32Array(count * 9), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count * 9; i++) {
    const v = data.getFloat32(84 + 50 * Math.floor(i / 9) + 12 + 4 * (i % 9), true) * scale, axis = i % 3;
    positions[i] = v;
    if (v < low[axis]!) low[axis] = v;
    if (v > high[axis]!) high[axis] = v;
  }
  const at = [0, 1, 2].map((k) => (low[k]! + high[k]!) / 2) as [number, number, number];
  const radius = Math.hypot(high[0]! - low[0]!, high[1]! - low[1]!, high[2]! - low[2]!) / 2;
  return { positions, uvs: new Float32Array(count * 6), triangles: Uint32Array.from({ length: count * 3 }, (_, i) => i), at, radius };
}

/** A model as a binary STL, for the app's own import. */
export function writeStl(vertices: Float32Array, triangles: Uint32Array): Uint8Array {
  const count = triangles.length / 3, out = new Uint8Array(84 + 50 * count), data = new DataView(out.buffer);
  data.setUint32(80, count, true);
  triangles.forEach((v, i) => { for (let k = 0; k < 3; k++) data.setFloat32(84 + 50 * Math.floor(i / 3) + 12 + 12 * (i % 3) + 4 * k, vertices[3 * v + k]!, true); });
  return out;
}
