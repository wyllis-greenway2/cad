// THROWAWAY (`q_organic_shapes`, stage 0 of docs/mesh_body_plan.md): two lumpy balls, of about 150,000 and 500,000 triangles, to drop into the app and feel how fast it is.
import { writeFileSync } from "node:fs";
const out = process.argv[2] ?? ".";
function ball(rings, name) {
  const around = rings * 2;
  const at = (i, j) => {
    const t = (Math.PI * i) / rings, p = (2 * Math.PI * (j % around)) / around;
    const r = 40 * (1 + 0.08 * Math.sin(7 * t) * Math.sin(9 * p) + 0.02 * Math.sin(31 * t) * Math.sin(29 * p));
    return i === 0 || i === rings ? [0, 0, (i ? -40 : 40) + 40] : [r * Math.sin(t) * Math.cos(p), r * Math.sin(t) * Math.sin(p), r * Math.cos(t) + 40];
  };
  const tris = [];
  for (let i = 0; i < rings; i++) for (let j = 0; j < around; j++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    if (i < rings - 1) tris.push([a, b, c]);
    if (i > 0) tris.push([a, c, d]);
  }
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, k) => t.flat().forEach((v, n) => buf.writeFloatLE(v, 84 + k * 50 + 12 + n * 4)));
  writeFileSync(`${out}/${name}.stl`, buf);
  console.log(name, tris.length, "triangles");
}
ball(274, "ball-150k");
ball(500, "ball-500k");
