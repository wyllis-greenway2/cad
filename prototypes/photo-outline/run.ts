// THROWAWAY. The measurement behind README.md: draws a known plate as a noisy, tilted "photo", runs the page's core on it,
// and reads the DXF back through the app's importer. `node prototypes/photo-outline/run.ts` from the repository root.
import { readFileSync } from "node:fs";
import { parseDxf } from "../../app/src/compiler/flatparse.ts";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const module_ = { exports: {} as any };
new Function("module", html.split('<script id="core">')[1]!.split("</script>")[0]!)(module_);
const Core = module_.exports;

// The truth, in mm on an A4 sheet lying landscape: a 120 x 80 plate, corners rounded 12, four 8 mm holes, one slot 40 x 14.
const CX = 148.5, CY = 105;
const box = (x: number, y: number, hw: number, hh: number, r: number) => {
  const dx = Math.abs(x) - hw + r, dy = Math.abs(y) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
};
const onPart = (X: number, Y: number) => {
  const x = X - CX, y = Y - CY;
  if (box(x, y, 60, 40, 12) > 0) return false;
  for (const sx of [-45, 45]) for (const sy of [-26, 26]) if (Math.hypot(x - sx, y - sy) < 4) return false;
  return box(x, y, 20, 7, 7) > 0;
};

function photo(w: number, h: number, sheetPx: number[][], turn: number, noise: number) {
  const toMm = Core.homography(sheetPx, [[0, 0], [297, 0], [297, 210], [0, 210]]);
  let seed = 1;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const col = [0, 0, 0];
    for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 3; sx++) {
      const [X, Y] = toMm([x + (sx - 1) / 3, y + (sy - 1) / 3]);
      let c = [70, 60, 50]; // table
      if (X > 0 && X < 297 && Y > 0 && Y < 210) {
        const rx = CX + (X - CX) * Math.cos(turn) - (Y - CY) * Math.sin(turn), ry = CY + (X - CX) * Math.sin(turn) + (Y - CY) * Math.cos(turn);
        c = onPart(rx, ry) ? [55, 65, 80] : [235, 233, 228];
      }
      for (let k = 0; k < 3; k++) col[k]! += c[k]! / 9;
    }
    const shade = 1 - 0.12 * (x / w); // uneven light
    for (let k = 0; k < 3; k++) data[(y * w + x) * 4 + k] = col[k]! * shade + (rand() - 0.5) * noise;
  }
  return Core.blur(data, w, h);
}

const w = 1600, h = 1200;
const tilted = [[230, 160], [1390, 140], [1560, 1080], [50, 1100]];
const cases: [string, number[][], number, number][] = [
  ["straight on", [[60, 70], [1540, 70], [1540, 1117], [60, 1117]], 0.05, 10],
  ["tilted camera", tilted, 0.3, 10],
  ["tilted, noisy", tilted, -0.5, 45],
];
for (const [name, sheet, turn, noise] of cases) {
  const planes = photo(w, h, sheet, turn, noise);
  const t0 = performance.now();
  const used = Core.run({ planes, w, h, click: [800, 450], corners: sheet, sheet: [210, 297] });
  const ms = performance.now() - t0;
  for (const level of [1, 2, 3]) {
    const reach = Core.reach(level, used.tol), t = performance.now();
    const found = Core.snap(used.shapes, used.tol, { shape: reach, size: reach, position: reach });
    const done = Core.build(used.shapes, found, used.tol);
    console.log(`${name}, slider ${level}: ${found.length} changes -> ${done.length} pieces, moved ${Core.deviation(used.pieces, done).toFixed(2)} mm, ${(performance.now() - t).toFixed(0)} ms`);
  }
  const back = parseDxf(Core.dxf(used.pieces));
  const n = (k: string) => used.pieces.filter((e: any) => e.k === k).length;
  const segs = used.pieces.filter((e: any) => e.k === "seg").map((e: any) => Math.hypot(e.q[0] - e.p[0], e.q[1] - e.p[1]).toFixed(2));
  const radii = (k: string) => used.pieces.filter((e: any) => e.k === k).map((e: any) => e.r.toFixed(2));
  console.log(`${name}: ${n("seg")} lines [${segs}], ${n("arc")} arcs r [${radii("arc")}], ${n("circle")} circles r [${radii("circle")}], tol ${used.tol.toFixed(2)} mm, ${ms.toFixed(0)} ms, app import ${back.ok ? `${back.pieces.length} pieces` : back.error}`);
  const ends = used.pieces.filter((e: any) => e.k !== "circle").flatMap((e: any) => [e.p, e.q]);
  const open = ends.filter((p: number[]) => ends.filter((q: number[]) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!) < 1e-6).length !== 2).length;
  console.log(`  open ends: ${open}; truth: straights 96, 56 and slot 26; corners r 12, slot ends r 7, holes r 4`);
}
