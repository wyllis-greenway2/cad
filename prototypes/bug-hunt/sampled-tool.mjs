import { readFileSync } from "node:fs";
import { S, openText } from "./nk.mjs"; // the sampled tool of model_97's wall (the else-branch of toolOf in frame.ts, copied), its bounds printed: they must stay inside the body (z 10 to 25)
const APP = "/home/user/cad/app/src/interaction/";
const { prismBase, prismTool } = await import(APP + "toolpreview.ts");
const { sweepOf } = await import(APP + "lean.ts");
const { neighbourSurfaces, surfacePoint } = await import(APP + "neighbours.ts");
const { surfaceTriangles } = await import(APP + "surfaces.ts");
const { lookup } = await import("/home/user/cad/app/src/operation/scene.ts");
const { startOp } = await import(APP + "operations.ts");
const o = openText(readFileSync(new URL("./model_97.json", import.meta.url), "utf8"));
function tool(session, value, label) {
  const sc = S.scene(session), k = session.outcome.kernel;
  const wall = Object.values(sc.parts).filter((p) => p.kind === "plane" && String(p.ref).startsWith("b/") && p.mesh).map((p) => { const st = startOp(sc, [p.ref], "pushpull"); return st.ok ? st.op : null; }).filter((op) => op && op.normal && Math.abs(op.normal[2]) < 0.1 && !op.curved && op.face?.kind !== "wall");
  for (const op of wall) {
    const part = sc.parts[op.parts[0]];
    const tris = surfaceTriangles(lookup(sc), part) ?? [];
    const sw = sweepOf(k.mesh, tris, op.normal, true);
    const faceTris = sw ? sw.tris : tris;
    const pb = prismBase(faceTris, op.normal);
    const sf0 = pb && k.faces ? neighbourSurfaces(k.mesh, k.faces, pb.pts, pb.edges) : null;
    const sf = sf0 && sf0.some((l) => l.length) ? sf0 : null;
    const pts = pb && sw?.lean ? Array.from({ length: pb.pts.length / 3 }, (_, p) => sw.lean.get(`${Math.round(pb.pts[3 * p] * 1e3)},${Math.round(pb.pts[3 * p + 1] * 1e3)},${Math.round(pb.pts[3 * p + 2] * 1e3)}`) ?? null) : null;
    const lean = pts && pts.some((d) => d) ? (p) => pts[p] ?? null : null;
    const slide = sf ? (p, h) => (sf[p].length ? surfacePoint([pb.pts[3 * p], pb.pts[3 * p + 1], pb.pts[3 * p + 2]], h, pb.n, pb.out[p], sf[p]) : null) : null;
    const curved = !!sf && sf.some((l) => l.some((q) => q.kind === "cyl"));
    const sh = pb ? prismTool(pb, value, 0.02, lean, 0.02 / Math.max(0.25, sw?.minDot ?? 1), slide, curved ? 16 : 1) : null;
    if (0) console.log("faces", JSON.stringify(k.faces.map((f) => ({ ...f, tris: undefined, triangles: undefined })), (kk, v) => typeof v === "number" ? +v.toFixed(3) : ArrayBuffer.isView(v) ? `[${v.length}]` : v).slice(0, 1800));
    for (let p = 0; p < pb.pts.length / 3; p++) { const q = [pb.pts[3 * p], pb.pts[3 * p + 1], pb.pts[3 * p + 2]]; const r = slide ? slide(p, value) : null; const l = lean ? lean(p) : null; if (value === 2 && ((r ?? [q[0] + pb.n[0] * value])[0] < 13.7)) console.log("pt", p, q.map((x) => +x.toFixed(2)), "out", pb.out[p].map((x) => +x.toFixed(2)), "slide", r && r.map((x) => +x.toFixed(1)), "lean", l && l.map((x) => +x.toFixed(2)), "surf", JSON.stringify(sf[p], (kk, v) => typeof v === "number" ? +v.toFixed(2) : v)); }
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    if (sh) for (let i = 0; i < sh.positions.length; i++) { lo[i % 3] = Math.min(lo[i % 3], sh.positions[i]); hi[i % 3] = Math.max(hi[i % 3], sh.positions[i]); }
    console.log(label, op.parts[0], "n", op.normal.map((x) => +x.toFixed(2)).join(","), "v", value, "sweep", !!sw, "slope", sw?.slope, "faces", k.faces?.length, "tris", k.mesh.triangles.length / 3, "surf kinds", sf ? [...new Set(sf.flat().map((q) => q.kind))].join("/") : null, "tool", sh ? `${sh.kind} ${lo.map((x) => +x.toFixed(1))} .. ${hi.map((x) => +x.toFixed(1))}` : null);
  }
}
for (const v of [-0.5, -2, -5, 0.5, 1, 1.5, 2, 4]) tool(o.session, v, "first");
