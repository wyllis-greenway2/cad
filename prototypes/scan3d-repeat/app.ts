// Throwaway (dec_scan3d), as the app's code was before the close-ups were taken out (its close-up way no longer compiles): a photo through the app's own surface and mesh code. `ask`: the model's input; `make`: the mesh from the reading.
import { readFileSync, writeFileSync } from "node:fs";
import { reliefOf, panelMesh, blur, type Relief, type Pixels } from "../../app/src/scan3d/compiler/relief.ts";
import { inputOf, closeUps, resized, fineShape } from "../../app/src/scan3d/compiler/depth.ts";
/** Where the photo is darker than round it in a thin line, the surface is cut a little. */
function grooves(r: Relief, picture: Pixels, strong: number, carving: boolean): void {
  const w = r.nx + 1, h = r.ny + 1, light = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const at = 4 * (Math.min(picture.h - 1, Math.round((j * (picture.h - 1)) / r.ny)) * picture.w + Math.min(picture.w - 1, Math.round((i * (picture.w - 1)) / r.nx)));
    light[j * w + i] = 0.3 * picture.data[at]! + 0.6 * picture.data[at + 1]! + 0.1 * picture.data[at + 2]!;
  }
  const side = Math.max(r.nx, r.ny), near = blur(light, w, h, 1), round = blur(blur(light, w, h, Math.round(side / 130)), w, h, Math.round(side / 130));
  const dark = near.map((v, i) => Math.max(0, (round[i]! - v) / (round[i]! + 20)));
  const high = Float32Array.from(dark).sort()[Math.floor(dark.length * 0.97)]! || 1;
  let lines = dark.map((v) => Math.min(1, Math.max(0, (v / high - 0.3) / 0.7)));
  if (carving) { // (specks taken out, and the flat ground left alone)
    const from = lines;
    lines = from.map((v, i) => {
      const x = i % w, y = (i / w) | 0;
      if (x < 1 || y < 1 || x > w - 2 || y > h - 2) return v;
      return [-w - 1, -w, -w + 1, -1, 0, 1, w - 1, w, w + 1].map((d) => from[i + d]!).sort((a, b) => a - b)[4]!;
    });
    const sorted = Float32Array.from(r.height).sort(), ground = sorted[Math.floor(sorted.length * 0.3)]!;
    lines = lines.map((v, i) => v * Math.min(1, Math.max(0, (r.height[i]! - ground - 0.03) / 0.1)));
  }
  const cut = blur(lines, w, h, 1);
  for (let i = 0; i < w * h; i++) r.height[i] = r.height[i]! - strong * cut[i]!;
}
const [step, dir, name, long = "770", fine = "0", tris = "94000", sharp = "0", tag = ""] = process.argv.slice(2) as string[];
const [w, h] = readFileSync(`${dir}/${name}.size`, "utf8").split(" ").map(Number) as [number, number];
const picture = { data: new Uint8ClampedArray(readFileSync(`${dir}/${name}.rgba`)), w, h };
// as the app does once the corners are placed: the whole crop, nothing cut away
const found = { box: [0, 0, w, h] as [number, number, number, number], mask: new Uint8Array(w * h).fill(1) };
if (step === "ask") {
  const a = inputOf(picture, found.box, Number(long));
  writeFileSync(`${dir}/${name}.ask`, new Uint8Array(a.data.buffer)); writeFileSync(`${dir}/${name}.asksize`, `${a.w} ${a.h}`);
  writeFileSync(`${dir}/${name}.close`, closeUps(w, h).map((box, k) => { const c = inputOf(picture, box, 518); writeFileSync(`${dir}/${name}.close${k}`, new Uint8Array(c.data.buffer)); return `${c.w} ${c.h}`; }).join("\n"));
} else {
  const [dw, dh] = readFileSync(`${dir}/${name}.asksize`, "utf8").split(" ").map(Number) as [number, number];
  const depth = { data: new Float32Array(new Uint8Array(readFileSync(`${dir}/${name}.depth`)).buffer), w: dw, h: dh };
  let used = depth;
  if (Number(sharp)) {
    const whole = resized(depth, w, h), shape = fineShape(whole);
    readFileSync(`${dir}/${name}.close`, "utf8").split("\n").forEach((line, k) => {
      const [cw, ch] = line.split(" ").map(Number) as [number, number];
      shape.add(closeUps(w, h)[k]!, { data: new Float32Array(new Uint8Array(readFileSync(`${dir}/${name}.closed${k}`)).buffer), w: cw, h: ch });
    });
    const add = shape.done();
    used = { ...whole, data: whole.data.map((v, i) => v + Number(sharp) * add[i]!) };
  }
  let t = Date.now();
  const r = reliefOf(picture, found, 800, 0.1, used, Number(fine));
  // (tried here only) thin dark lines of the photo cut in as shallow grooves
  if (tag === "cut") grooves(r, picture, 0.07, false);
  if (tag === "both" || tag === "many") grooves(r, picture, 0.045, true);
  const surface = Date.now() - t; t = Date.now();
  const [, , bw, bh] = found.box, m = panelMesh(r, 300, 20, 8, Number(tris));
  const meshed = Date.now() - t;
  const edges = new Map<string, number>();
  for (let i = 0; i < m.triangles.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = m.triangles[i + k]!, b = m.triangles[i + ((k + 1) % 3)]!, key = a < b ? `${a},${b}` : `${b},${a}`;
    edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
  }
  console.log(name, tag, "box", found.box.join(","), "surface", surface, "ms; mesh", meshed, "ms;", m.triangles.length / 3, "triangles; unpaired edges", [...edges.values()].filter((v) => v !== 0).length);
  writeFileSync(`${dir}/${name}${tag}.pos`, new Uint8Array(m.positions.buffer)); writeFileSync(`${dir}/${name}${tag}.tri`, new Uint8Array(m.triangles.buffer));
  writeFileSync(`${dir}/${name}.box`, found.box.join(" "));
}
