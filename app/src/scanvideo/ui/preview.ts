// The rough model of a scan that is still being made (`dec_scan_fresh_link`), turning slowly on a small canvas of its own; a drag turns it
// by hand. Only for looking: it is coarsened and drawn flat-shaded, and nothing of it is added to the work.
import { V, parts, RADIUS, SPACE } from "../../shared/style.ts";

const GRID = 48, SIZE = 320;

/** The triangles of a binary STL with their corners drawn together onto a coarse grid, centred and fitted to a unit ball. */
function coarsen(stl: Uint8Array): number[][] {
  const data = new DataView(stl.buffer, stl.byteOffset, stl.byteLength), count = Math.min(data.getUint32(80, true), (stl.byteLength - 84) / 50 | 0);
  const corner = (i: number, k: number): number[] => [0, 1, 2].map((axis) => data.getFloat32(84 + 50 * i + 12 + 12 * k + 4 * axis, true));
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) corner(i, 0).forEach((v, axis) => { low[axis] = Math.min(low[axis]!, v); high[axis] = Math.max(high[axis]!, v); });
  const mid = low.map((v, axis) => (v + high[axis]!) / 2), reach = Math.hypot(...high.map((v, axis) => v - low[axis]!)) / 2 || 1;
  const cell = (2 * reach) / GRID, seen = new Set<string>(), out: number[][] = [];
  for (let i = 0; i < count; i++) {
    const corners = [0, 1, 2].map((k) => corner(i, k).map((v, axis) => Math.round((v - mid[axis]!) / cell)));
    const keys = corners.map((c) => c.join(","));
    if (new Set(keys).size < 3) continue;
    const key = [...keys].sort().join(";");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(corners.flatMap((c) => c.map((v) => (v * cell) / reach)));
  }
  return out;
}

export function createPreview(stl: Uint8Array): HTMLCanvasElement {
  const triangles = coarsen(stl), canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE * 2;
  canvas.style.cssText = `width:100%;max-width:${SIZE}px;aspect-ratio:1;align-self:center;margin:${SPACE.row} auto;border-radius:${RADIUS.card};touch-action:none;cursor:grab`;
  const ink = canvas.getContext("2d")!, teal = parts(V.teal);
  let turn = 0.6, held: number | null = null, drawn = false;
  const draw = (): void => {
    const c = Math.cos(turn), s = Math.sin(turn), lean = 0.45, cl = Math.cos(lean), sl = Math.sin(lean), r = SIZE * 0.92;
    // z is up in the model: turn about it, then tip the view down on it
    const faces = triangles.map((p) => {
      const q: number[] = [];
      for (let k = 0; k < 9; k += 3) {
        const x = c * p[k]! - s * p[k + 1]!, y = s * p[k]! + c * p[k + 1]!, z = p[k + 2]!;
        q.push(x, z * cl - y * sl, y * cl + z * sl); // across, up, towards the far side
      }
      const ux = q[3]! - q[0]!, uy = q[4]! - q[1]!, uz = q[5]! - q[2]!, vx = q[6]! - q[0]!, vy = q[7]! - q[1]!, vz = q[8]! - q[2]!;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, long = Math.hypot(nx, ny, nz) || 1;
      return { q, depth: q[2]! + q[5]! + q[8]!, light: Math.abs(0.35 * nx + 0.5 * ny - 0.8 * nz) / long };
    }).sort((a, b) => b.depth - a.depth);
    ink.clearRect(0, 0, canvas.width, canvas.height);
    for (const { q, light } of faces) {
      const k = 0.35 + 0.75 * Math.min(1, light);
      ink.fillStyle = ink.strokeStyle = `rgb(${teal.slice(0, 3).map((v) => Math.min(255, Math.round(v * k))).join(",")})`;
      ink.beginPath();
      for (let i = 0; i < 9; i += 3) ink.lineTo(SIZE + r * q[i]!, SIZE - r * q[i + 1]!);
      ink.closePath(); ink.fill(); ink.stroke();
    }
  };
  const spin = (): void => {
    if (canvas.isConnected && canvas.offsetParent) { drawn = true; if (held == null) turn += 0.05; draw(); }
    else if (drawn && !canvas.isConnected) { setTimeout(spin, 1000); return; } // (the list is being drawn again, or the page is shut)
    setTimeout(spin, 80);
  };
  canvas.addEventListener("pointerdown", (e) => { held = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (held != null) { turn += (e.clientX - held) / 80; held = e.clientX; } });
  canvas.addEventListener("pointerup", () => { held = null; });
  canvas.addEventListener("pointercancel", () => { held = null; });
  draw();
  spin();
  return canvas;
}
