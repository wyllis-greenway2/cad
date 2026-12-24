// node run.ts coarse.stl fine.stl
import { readFileSync, writeFileSync } from "node:fs";
import { parseStl, weld } from "../../app/src/compiler/meshfile.ts";
import { stlBytes, openEdges } from "../../app/src/compiler/stl.ts";
import { restore, volume } from "../../app/src/compiler/meshrestore/restore.ts";

const [from, to] = process.argv.slice(2);
if (!from || !to) throw new Error("usage: node run.ts coarse.stl fine.stl");
const read = parseStl(readFileSync(from));
if (!read.ok) throw new Error(read.error);
const { mesh } = weld(read.value);
let r = restore(mesh);
if (openEdges(r.vertices, r.triangles) > openEdges(mesh.vertices, mesh.triangles)) { console.log("the result would not be closed: the file is left as it was"); r = { ...r, vertices: Array.from(mesh.vertices), triangles: Array.from(mesh.triangles), moved: 0 }; } // (a doctor does no harm)
writeFileSync(to, stlBytes(r.vertices, r.triangles, "file doctor prototype"));
const curvedOnes = r.surfaces.filter((s) => s.text !== "plane");
console.log(`${mesh.triangles.length / 3} -> ${r.triangles.length / 3} triangles; ${r.left} left as they were; ${r.left ? "" : `${r.surfaces.length - curvedOnes.length} flat faces; `} curved: ${curvedOnes.map((s) => `${s.text} (${s.triangles})`).join(", ") || "none"}`);
console.log(`volume ${volume(mesh).toFixed(2)} -> ${volume(r).toFixed(2)} mm3; furthest a new point moved ${r.moved.toFixed(3)} mm; open edges ${openEdges(mesh.vertices, mesh.triangles)} -> ${openEdges(r.vertices, r.triangles)}`);
