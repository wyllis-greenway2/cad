// Throwaway (dec_scan3d): many photos through the app's own crop, surface and mesh code. `crop`: the box; `ask`: the model's inputs; `make`: surface.
import { readFileSync, writeFileSync } from "node:fs";
import { findPanel, reliefOf, panelMesh } from "../../app/src/scan3d/compiler/relief.ts";
import { inputOf, resized, fineShape, largeSide, halves } from "../../app/src/scan3d/compiler/depth.ts";
import { NO_FILTERS } from "../../app/src/scan3d/compiler/filters.ts";
const [step, dir, name, variant = "base", sharp = "0", carved = "0", ground = "0", grid = "800", ] = process.argv.slice(2) as string[];
const [w, h] = readFileSync(`${dir}/${name}.size`, "utf8").split(" ").map(Number) as [number, number];
const picture = { data: new Uint8ClampedArray(readFileSync(`${dir}/${name}.rgba`)), w, h };
const whole: [number, number, number, number] = [0, 0, w, h];
const floats = (path: string): Float32Array => new Float32Array(new Uint8Array(readFileSync(path)).buffer);
const put = (path: string, a: { data: Float32Array; w: number; h: number }): string => { writeFileSync(path, new Uint8Array(a.data.buffer)); return `${a.w} ${a.h}`; };
if (step === "crop") console.log(findPanel(picture).box.join(" "));
else if (step === "ask") {
  const out = [`a770 ${put(`${dir}/${name}.a770`, inputOf(picture, whole, 770))}`, `a1288 ${put(`${dir}/${name}.a1288`, inputOf(picture, whole, 1288))}`];
  halves(w, h).forEach((box, k) => out.push(`h${k} ${put(`${dir}/${name}.h${k}`, inputOf(picture, box, largeSide(box[2], box[3])))}`));
  writeFileSync(`${dir}/${name}.asks`, out.join("\n"));
} else {
  const sizes = new Map(readFileSync(`${dir}/${name}.asks`, "utf8").split("\n").map((l) => { const [k, a, b] = l.split(" "); return [k!, [Number(a), Number(b)] as const]; }));
  const read = (key: string, suffix = "d") => { const [dw, dh] = sizes.get(key)!; return { data: floats(`${dir}/${name}.${key}${suffix}`), w: dw, h: dh }; };
  let depth = variant === "direct" ? read("a1288") : read("a770", variant === "flip" || variant === "even" ? `d_${variant}` : "d");
  // (tried here) "s518_less": the first reading and the halves at other sizes
  const small = /^s(\d+)_(\w+)$/.exec(variant);
  const zsizes = small ? new Map(readFileSync(`${dir}/${name}.zasks`, "utf8").split("\n").map((l) => { const [k, a, b] = l.split(" "); return [k!, [Number(a), Number(b)] as const]; })) : null;
  const zread = (key: string) => { const [dw, dh] = zsizes!.get(key)!; return { data: floats(`${dir}/${name}.z${key}d`), w: dw, h: dh }; };
  if (small) depth = zread(`w${small[1]}`);
  if (Number(sharp)) {
    const full = resized(depth, w, h), shape = fineShape(full);
    halves(w, h).forEach((box, k) => shape.add(box, small ? zread(`${small[2]}${k}`) : read(`h${k}`)));
    const add = shape.done();
    depth = { ...full, data: full.data.map((v, i) => v + Number(sharp) * add[i]!) };
  }
  const t = Date.now();
  const r = reliefOf(picture, { box: whole, mask: new Uint8Array(w * h).fill(1) }, Number(grid), 0.1, depth, 0, 1, { ...NO_FILTERS, ground: Number(ground) }, Number(carved));
  const surface = Date.now() - t;
  writeFileSync(`${dir}/${name}.h`, new Uint8Array(r.height.buffer));
  let mesh = "";
  if (variant === "base" && !Number(sharp)) {
    const t2 = Date.now(), m = panelMesh(r, 300, 20, 8, 94000), took = Date.now() - t2, edges = new Map<number, number>(), count = m.positions.length / 3;
    for (let i = 0; i < m.triangles.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = m.triangles[i + k]!, b = m.triangles[i + ((k + 1) % 3)]!, key = a < b ? a * count + b : b * count + a;
      edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
    }
    mesh = ` mesh ${took} ${m.triangles.length / 3} ${[...edges.values()].filter((v) => v !== 0).length}`;
  }
  console.log(`${r.nx + 1} ${r.ny + 1} surface ${surface}${mesh}`);
}
