// Perfecting as seen through the whole converter (prototype: never imported by app code).
//   node prototypes/mesh-cad/check-snaps.ts [nameFilter|family] [--noise=fine,scan] [--seed=5] [--voxel=1.5] [--scale=1] [--fast] [--fresh] [-v] [--show] [--real] [--stl=file]
// For every corpus part whose truth is a recipe of round numbers (the turned and the pulled ones), under fine and scan noise, the mesh is converted and the PARAMETERS of the recipe (angles between
// sides, distances between parallel sides, radii, places of centres, levels, the axis) are laid against the truth's, twice: as the builder handed the recipe over (perfecting off) and as the
// converter gives it (perfecting on). Sizes are read in the recipe's own frame (a diameter is a diameter wherever the part lies); the truth's frame only says which side is which.
// Per row: how many parameters came nearer the truth, how many went further, how many are exact; the fit to the GIVEN mesh before and after (the guard), and to the true surface.
// --fast: the converter's way with a recipe (perfect at T, then once more with room on a rough mesh, convert.ts `tried`) is done here on the builder's recipe, kept in out/cache: the builders are
//   not run again. Without it convert() itself is asked (the numbers to report). --fresh: the cache is not read. --scale: the part (and its truth, and the scan's voxel and noise) times this.
// --real: the scanner's own meshes (scratchpad video/<part>/work/model.stl): the plans, the snaps and the time; no truth to compare numbers with. --stl=file: one mesh the same way.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { isRing, DEFAULT_KNOBS, type Recipe, type Outline, type Frame, type Knobs, type Snap, type V2, type V3, type Mesh, type Answer } from "../../app/src/meshcad/compiler/types.ts";
import { toFrame, fromFrame, dot } from "../../app/src/meshcad/compiler/kit.ts";
import { prepared, fitOf, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { tessellate } from "../../app/src/meshcad/compiler/tessellate.ts";
import { arcOf } from "../../app/src/meshcad/compiler/outline.ts";
import { resolved, edgeOf } from "../../app/src/meshcad/compiler/knobs.ts";
import { perfect } from "../../app/src/meshcad/compiler/perfect.ts";
import { turnedOf } from "../../app/src/meshcad/compiler/revolve.ts";
import { prismFit } from "../../app/src/meshcad/compiler/prism.ts";
import { convert } from "../../app/src/meshcad/compiler/convert.ts";
import { CORPUS, type Part } from "./corpus.ts";
import { noisy, scanLike } from "./noise.ts";
import { readStl } from "./stl.ts";

const args = process.argv.slice(2), flag = (name: string): string | null => { const a = args.find((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return a === undefined ? null : a.includes("=") ? a.slice(a.indexOf("=") + 1) : ""; };
const filter = args.find((a) => !a.startsWith("-")) ?? "", kinds = (flag("noise") || "fine,scan").split(","), seed = Number(flag("seed") || 5), voxel = Number(flag("voxel") || 1.5), scale = Number(flag("scale") || 1);
const fast = flag("fast") !== null, fresh = flag("fresh") !== null, loud = args.includes("-v"), show = flag("show") !== null;
const f = (x: number, d = 3): string => (Number.isFinite(x) ? x.toFixed(d) : "-");
const pad = (s: string | number, n: number): string => String(s).padEnd(n);
const clock = (): number => Number(process.hrtime.bigint()) / 1e6;
const DIR = new URL("./out/cache/", import.meta.url).pathname;
const RAD = Math.PI / 180;

// ---------- the meshes (kept on disk: a scan takes seconds to make) ----------
function scaled(mesh: Mesh, k: number): Mesh { return k === 1 ? mesh : { vertices: Float64Array.from(mesh.vertices as ArrayLike<number>, (v) => v * k), triangles: mesh.triangles }; }
function scaledRecipe(r: Recipe, k: number): Recipe {
  if (k === 1 || r.kind === "surfaces") return r;
  const p = (q: V2): V2 => [q[0] * k, q[1] * k], o = (l: Outline): Outline => (isRing(l) ? { c: p(l.c), r: l.r * k } : { start: p(l.start), sides: l.sides.map((s) => (s.kind === "curve" ? { kind: "curve", to: p(s.to), through: s.through.map(p) } : s.kind === "arc" ? { kind: "arc", to: p(s.to), bulge: s.bulge } : { kind: "line", to: p(s.to) })) });
  const frame: Frame = { ...r.frame, o: [r.frame.o[0] * k, r.frame.o[1] * k, r.frame.o[2] * k] };
  if (r.kind === "revolve") return { kind: "revolve", frame, profile: o(r.profile) as Recipe & { kind: "revolve" } extends { profile: infer L } ? L : never };
  if (r.kind === "prism") return { kind: "prism", frame, slabs: r.slabs.map((s) => ({ z0: s.z0 * k, z1: s.z1 * k, regions: s.regions.map((g) => ({ outer: o(g.outer), holes: g.holes.map(o) })) })) };
  return { kind: "loft", frame, sections: r.sections.map((s) => ({ z: s.z * k, points: s.points.map(p) })) };
}
function input(part: Part, kind: string): Mesh {
  const file = `${DIR}${part.name}-${kind}-s${seed}-v${voxel}-x${scale}.mesh`;
  if (existsSync(file)) { const b = readFileSync(file), nv = b.readUInt32LE(0), nt = b.readUInt32LE(4); return { vertices: new Float64Array(b.buffer.slice(b.byteOffset + 8, b.byteOffset + 8 + 8 * nv)), triangles: new Uint32Array(b.buffer.slice(b.byteOffset + 8 + 8 * nv, b.byteOffset + 8 + 8 * nv + 4 * nt)) }; }
  // (fine: the bench's own; with another seed the grain's seed moves too. scan: the bench's at seed 5, voxel 1.5; everything of the scanner scales with the part)
  const mesh = kind === "fine" ? noisy(scaled(part.mesh(), scale), { grain: 0.05 * scale, lumps: 0, seed: seed === 5 ? 3 : seed }) : kind === "scan" ? scanLike(scaled(part.fine(), scale), { voxel: voxel * scale, lumps: 0.3 * scale, lumpSize: 15 * scale, grain: 0.1 * scale, seed }) : scaled(part.mesh(), scale);
  const V = Float64Array.from(mesh.vertices as ArrayLike<number>), T = Uint32Array.from(mesh.triangles as ArrayLike<number>), head = Buffer.alloc(8);
  head.writeUInt32LE(V.length, 0); head.writeUInt32LE(T.length, 4);
  mkdirSync(DIR, { recursive: true }); writeFileSync(file, Buffer.concat([head, Buffer.from(V.buffer), Buffer.from(T.buffer)]));
  return { vertices: V, triangles: T };
}

// ---------- the numbers of a recipe ----------
/** One straight side or one arc (a full circle: `full`). `a`, `b`, `c`, `r`, `lvl` in the recipe's own drawing; `ta`, `tb`, `tm` (its middle), `tc`, `tl` the same said in the truth's frame
 * (a turned part: [distance from the truth's axis, height along it]). */
interface Feat { arc: boolean; full: boolean; a: V2; b: V2; c: V2; r: number; sweep: number; lvl: number; ta: V2; tb: V2; tm: V2; tc: V2; tl: number; len: number }
/** `up`: -1 when the recipe's z runs against the truth's (its drawing is then seen from behind: angles turn the other way). */
interface Read { F: Feat[]; levels: { own: number; t: number }[]; sides: string; axis: V3; up: number }
function read(r: Recipe, truth: Frame): Read {
  const out: Read = { F: [], levels: [], sides: "", axis: [0, 0, 1], up: 1 };
  if (r.kind !== "revolve" && r.kind !== "prism") return out;
  const fr = r.frame, turnedPart = r.kind === "revolve";
  out.axis = fr.z;
  const at = (p: V2, z: number): [V2, number] => { const q = toFrame(truth, fromFrame(fr, turnedPart ? [p[0], 0, p[1]] : [p[0], p[1], z])); return turnedPart ? [[Math.hypot(q[0], q[1]), q[2]], 0] : [[q[0], q[1]], q[2]]; };
  // (a turned part drawn about the same axis the other way up is the same part: its drawing is read upside down, so that a slanted side leans the way the truth's does)
  const up = turnedPart && dot(fr.z, truth.z) < 0 ? -1 : 1, own = (p: V2): V2 => (up < 0 ? [p[0], -p[1]] : p);
  out.up = dot(fr.z, truth.z) < 0 ? -1 : 1;
  let L = 0, A = 0, C = 0, R = 0;
  const outline = (o: Outline, z: number): void => {
    if (isRing(o)) { R++; const [tc, tl] = at(o.c, z); out.F.push({ arc: true, full: true, a: own(o.c), b: own(o.c), c: own(o.c), r: o.r, sweep: 2 * Math.PI, lvl: z, ta: tc, tb: tc, tm: tc, tc, tl, len: 2 * Math.PI * o.r }); return; }
    let from = o.start;
    for (const s of o.sides) {
      const len = Math.hypot(s.to[0] - from[0], s.to[1] - from[1]), a = from;
      from = s.to;
      if (s.kind === "curve") { C++; continue; }
      if (len < 1e-9) continue;
      if (turnedPart && s.kind === "line" && Math.abs(a[0]) < 1e-6 && Math.abs(s.to[0]) < 1e-6) continue; // (the side along the axis closes the drawing: it is no side of the part)
      const [ta, tl] = at(a, z), [tb] = at(s.to, z);
      if (s.kind === "arc" && Math.abs(s.bulge) > 1e-9) {
        A++;
        const c = arcOf(a, s.to, s.bulge), mid: V2 = [c.c[0] + c.r * Math.cos(c.a0 + c.sweep / 2), c.c[1] + c.r * Math.sin(c.a0 + c.sweep / 2)];
        out.F.push({ arc: true, full: false, a: own(a), b: own(s.to), c: own(c.c), r: c.r, sweep: Math.abs(c.sweep), lvl: z, ta, tb, tm: at(mid, z)[0], tc: at(c.c, z)[0], tl, len: c.r * Math.abs(c.sweep) });
      } else { L++; out.F.push({ arc: false, full: false, a: up < 0 ? own(s.to) : a, b: up < 0 ? own(a) : s.to, c: [0, 0], r: 0, sweep: 0, lvl: z, ta, tb, tm: [(ta[0] + tb[0]) / 2, (ta[1] + tb[1]) / 2], tc: [0, 0], tl, len }); }
    }
  };
  if (r.kind === "revolve") outline(r.profile, 0);
  else for (const s of r.slabs) { for (const z of [s.z0, s.z1]) out.levels.push({ own: z, t: at([0, 0], z)[1] }); for (const g of s.regions) { outline(g.outer, (s.z0 + s.z1) / 2); for (const h of g.holes) outline(h, (s.z0 + s.z1) / 2); } }
  out.sides = `${L}L${A ? A + "A" : ""}${C ? C + "C" : ""}${R ? R + "O" : ""}`;
  return out;
}
const segDist = (p: V2, a: V2, b: V2): number => { const ex = b[0] - a[0], ey = b[1] - a[1], ee = ex * ex + ey * ey, t = ee > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / ee)) : 0; return Math.hypot(p[0] - a[0] - t * ex, p[1] - a[1] - t * ey); };
const wrap = (a: number, period: number): number => a - period * Math.round(a / period);
/** For each side of the truth, the side of the recipe that stands for it (-1: none): a line near its middle running its way, an arc of about its radius through its middle. */
function matched(T: Read, G: Read, cap: number): { F: (Feat | null)[]; L: (number | null)[]; up: number } {
  const used = new Set<number>(), F = T.F.map((t): Feat | null => {
    let best = -1, least = Infinity;
    G.F.forEach((g, i) => {
      if (g.arc !== t.arc || g.full !== t.full || used.has(i) || Math.abs(g.tl - t.tl) > cap) return;
      let cost: number;
      if (!t.arc) { if (Math.abs(wrap(Math.atan2(g.tb[1] - g.ta[1], g.tb[0] - g.ta[0]) - Math.atan2(t.tb[1] - t.ta[1], t.tb[0] - t.ta[0]), Math.PI)) > 20 * RAD) return; cost = segDist(t.tm, g.ta, g.tb); }
      else if (t.full) cost = Math.hypot(g.tc[0] - t.tc[0], g.tc[1] - t.tc[1]) + Math.abs(g.r - t.r);
      else { if (Math.abs(g.r - t.r) > 0.5 * t.r + cap) return; cost = Math.hypot(g.tm[0] - t.tm[0], g.tm[1] - t.tm[1]) + 0.2 * Math.abs(g.r - t.r); }
      cost += 0.5 * Math.abs(g.tl - t.tl);
      if (cost < least && cost <= cap) { least = cost; best = i; }
    });
    if (best < 0) return null;
    used.add(best);
    return G.F[best]!;
  });
  const L = T.levels.map((t): number | null => { let best: number | null = null, least = cap; for (const g of G.levels) if (Math.abs(g.t - t.t) <= least) { least = Math.abs(g.t - t.t); best = g.own; } return best; });
  return { F, L, up: G.up };
}
/** A number of the part: how it is read from the sides that stand for the truth's (null: one of them is not there). `cls`: angle (degrees), size, radius, place (mm). */
interface Param { name: string; cls: "angle" | "size" | "radius" | "place"; get: (F: (Feat | null)[], L: (number | null)[], up: number) => number | null }
function paramsOf(T: Read, turnedPart: boolean): Param[] {
  const P: Param[] = [], F = T.F, way = (g: Feat): number => Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0]), mid = (g: Feat): V2 => [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2];
  const lines = F.map((_g, i) => i).filter((i) => !F[i]!.arc), arcs = F.map((_g, i) => i).filter((i) => F[i]!.arc);
  const off = (g: Feat, p: V2): number => { const a = way(g); return -Math.sin(a) * (p[0] - g.a[0]) + Math.cos(a) * (p[1] - g.a[1]); }; // (how far p lies to the left of the line)
  const ref = lines.reduce((b, i) => (b < 0 || F[i]!.len > F[b]!.len ? i : b), -1), ref2 = lines.reduce((b, i) => (ref >= 0 && Math.abs(Math.sin(way(F[i]!) - way(F[ref]!))) > 0.5 && (b < 0 || F[i]!.len > F[b]!.len) ? i : b), -1);
  for (const i of lines) {
    if (turnedPart) P.push({ name: `s${i}:angle`, cls: "angle", get: (G) => (G[i] ? way(G[i]!) / RAD : null) });
    else if (i !== ref) P.push({ name: `s${i}:angle:s${ref}`, cls: "angle", get: (G, _L, up) => (G[i] && G[ref] ? (up * (way(G[i]!) - way(G[ref]!))) / RAD : null) });
    if (turnedPart && Math.abs(Math.cos(way(F[i]!))) < 1e-9) P.push({ name: `s${i}:radius`, cls: "size", get: (G) => (G[i] ? Math.abs(mid(G[i]!)[0]) : null) });
  }
  // distances between parallel sides, each to the next one over (all slabs together)
  const fam = new Map<number, number[]>();
  for (const i of lines) { const a = Math.round((wrap(way(F[i]!) + 1e-7, Math.PI) / RAD) * 100); fam.set(a, [...(fam.get(a) ?? []), i]); }
  for (const list of fam.values()) {
    const h = list[0]!, s = list.map((i) => ({ i, d: off(F[h]!, mid(F[i]!)) })).sort((a, b) => a.d - b.d);
    for (let k = 1; k < s.length; k++) { const i = s[k - 1]!.i, j = s[k]!.i; P.push({ name: `s${i}:to:s${j}`, cls: "size", get: (G) => (G[i] && G[j] ? Math.abs(off(G[i]!, mid(G[j]!))) : null) }); }
  }
  for (const i of arcs) P.push({ name: `${F[i]!.full ? "o" : "a"}${i}:r`, cls: "radius", get: (G) => (G[i] ? G[i]!.r : null) });
  const big = arcs.reduce((b, i) => (b < 0 || F[i]!.len > F[b]!.len ? i : b), -1), low = lines.filter((i) => Math.abs(Math.sin(way(F[i]!))) < 1e-9).reduce((b, i) => (b < 0 || F[i]!.a[1] < F[b]!.a[1] ? i : b), -1);
  for (const i of arcs) {
    if (!F[i]!.full && F[i]!.sweep < 0.45 * Math.PI) continue; // (the centre of a shallow arc is not a number anyone reads)
    if (turnedPart) {
      P.push({ name: `a${i}:x`, cls: "place", get: (G) => (G[i] ? G[i]!.c[0] : null) });
      if (low >= 0) P.push({ name: `a${i}:z:s${low}`, cls: "place", get: (G) => (G[i] && G[low] ? Math.abs(G[i]!.c[1] - mid(G[low]!)[1]) : null) });
      else if (i !== big) P.push({ name: `a${i}:z:a${big}`, cls: "place", get: (G) => (G[i] && G[big] ? Math.abs(G[i]!.c[1] - G[big]!.c[1]) : null) });
    } else if (ref >= 0) for (const l of [ref, ref2]) { if (l >= 0) P.push({ name: `${F[i]!.full ? "o" : "a"}${i}:from:s${l}`, cls: "place", get: (G) => (G[i] && G[l] ? Math.abs(off(G[l]!, G[i]!.c)) : null) }); }
    else if (i !== big) P.push({ name: `o${i}:from:o${big}`, cls: "place", get: (G) => (G[i] && G[big] ? Math.hypot(G[i]!.c[0] - G[big]!.c[0], G[i]!.c[1] - G[big]!.c[1]) : null) });
  }
  const lv = T.levels.map((l, i) => ({ i, t: l.t })).sort((a, b) => a.t - b.t).filter((l, k, s) => !k || l.t - s[k - 1]!.t > 1e-9);
  for (let k = 1; k < lv.length; k++) { const i = lv[k - 1]!.i, j = lv[k]!.i; P.push({ name: `z${k - 1}:to:z${k}`, cls: "size", get: (_G, L) => (L[i] !== null && L[j] !== null ? Math.abs(L[j]! - L[i]!) : null) }); }
  return P;
}
const errOf = (p: Param, v: number | null, t: number): number => (v === null ? NaN : p.cls === "angle" ? Math.abs(wrap(v - t, 180)) : Math.abs(v - t));

// ---------- the converter's way with a builder's recipe, done here (convert.ts `tried`), for --fast ----------
interface Way { raw: Recipe | null; on: Recipe | null; snaps: Snap[]; T: number; first: boolean; ms: number }
function within(m: Prepared): { k: Knobs; T: number; rough: boolean } {
  const k = resolved(m, { ...DEFAULT_KNOBS, off: [] }), edge = edgeOf(m), rough = m.noise > 1e-4 * m.size && (m.noise > 0.002 * m.size || (m.nt >= 2000 && edge < 0.03 * m.size));
  return { k, T: Math.max(k.within, rough ? 3 * m.noise : 0), rough };
}
const meanTo = (m: Prepared, r: Recipe, T: number): { mean: number; p95: number } => { const fit = fitOf(m, prepared(tessellate(r, Math.min(0.2, Math.max(0.02, T / 4)))), T, 4000); return { mean: fit.mean, p95: fit.p95 }; };
function likeConvert(raw: Recipe, m: Prepared): Way {
  const { k, T, rough } = within(m), used = { ...k, within: T }, t0 = clock();
  const first = perfect(raw, m, used), a = meanTo(m, first.recipe, T);
  let on = first.recipe, snaps = first.snaps;
  if (rough) { const from = meanTo(m, raw, T); if (from.p95 > 1.3 * T) { const wide = perfect(raw, m, { ...used, within: from.p95 }), b = meanTo(m, wide.recipe, T); if (b.mean <= 1.12 * Math.min(a.mean, from.mean) + 1e-9) { on = wide.recipe; snaps = wide.snaps; } } }
  return { raw, on, snaps, T, first: true, ms: clock() - t0 };
}
function builderRaw(part: Part, kind: string, m: Prepared, family: string): Recipe | null {
  const file = `${DIR}${part.name}-${kind}-s${seed}-v${voxel}-x${scale}.raw.json`;
  if (fast && !fresh && existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as Recipe | null;
  const k = within(m).k;
  let raw: Recipe | null = null;
  try { raw = family === "revolve" ? turnedOf(m, k)?.recipe ?? null : prismFit(m, k)?.recipe ?? null; } catch { raw = null; }
  mkdirSync(DIR, { recursive: true }); writeFileSync(file, JSON.stringify(raw));
  return raw;
}

// ---------- printing a recipe ----------
function drawn(r: Recipe | null): string {
  if (!r || (r.kind !== "revolve" && r.kind !== "prism")) return "    " + (r ? r.kind : "none");
  const n = (x: number): string => String(Math.round(x * 1e4) / 1e4), p = (q: V2): string => `(${n(q[0])} ${n(q[1])})`;
  const o = (l: Outline): string => (isRing(l) ? `ring ${p(l.c)} r ${n(l.r)}` : `${p(l.start)} ` + l.sides.map((s, i) => { const from = i ? l.sides[i - 1]!.to : l.start; return s.kind === "line" ? `L${p(s.to)}` : s.kind === "arc" ? `A${p(s.to)}r${n(arcOf(from, s.to, s.bulge).r)}` : `C${s.through.length}${p(s.to)}`; }).join(" "));
  const fr = r.frame, head = `    frame o ${fr.o.map(n).join(" ")}  x ${fr.x.map(n).join(" ")}  z ${fr.z.map(n).join(" ")}`;
  return head + "\n" + (r.kind === "revolve" ? "    " + o(r.profile) : r.slabs.map((s) => `    z ${n(s.z0)}..${n(s.z1)}: ` + s.regions.map((g) => o(g.outer) + g.holes.map((h) => "\n        hole " + o(h)).join("")).join("\n      ")).join("\n"));
}

// ---------- the scanner's own meshes ----------
function real(files: { name: string; file: string }[]): void {
  console.log(`${pad("mesh", 12)}${pad("tri", 8)}${pad("size", 7)}${pad("noise", 7)}${pad("T", 7)}${pad("s", 6)}plans (level kind: mean / p95 to the given mesh, snaps on+off, notes)`);
  for (const { name, file } of files) {
    try {
      const mesh = readStl(file), t0 = clock(), ans: Answer = convert(mesh, { ...DEFAULT_KNOBS, off: [] }), s = (clock() - t0) / 1000;
      console.log(`${pad(name, 12)}${pad(mesh.triangles.length / 3, 8)}${pad(f(ans.size, 0), 7)}${pad(f(ans.noise), 7)}${pad(f(ans.knobs.within, 2), 7)}${pad(f(s, 1), 6)}` + ans.plans.map((p) => `${p.level} ${p.recipe ? p.recipe.kind : "mesh"}: ${f(p.fit.mean, 2)} / ${f(p.fit.p95, 2)}, ${p.snaps.filter((q) => q.on).length}+${p.snaps.filter((q) => !q.on).length} ${p.notes.join(" ")}`).join("  |  "));
      if (show || loud) for (const p of ans.plans) if (p.recipe && p.recipe.kind !== "loft" && p.recipe.kind !== "surfaces") { console.log(drawn(p.recipe)); if (loud) console.log("      on: " + p.snaps.filter((q) => q.on).map((q) => q.id + " " + f(q.moved, 2) + " [" + q.what.join(",") + "]").join("; ")); }
    } catch (e) { console.log(`${pad(name, 12)}THROWN ${(e as Error).message.split("\n")[0]}`); }
  }
}

// ---------- the table ----------
interface Tally { n: number; missOff: number; missOn: number; nearer: number; further: number; same: number; exact: number; sumOff: number; sumOn: number }
const CLS = ["angle", "size", "radius", "place"] as const;
const blank = (): Tally => ({ n: 0, missOff: 0, missOn: 0, nearer: 0, further: 0, same: 0, exact: 0, sumOff: 0, sumOn: 0 });
function main(): void {
  if (flag("stl")) { real([{ name: "stl", file: flag("stl")! }]); return; }
  if (flag("real") !== null) { const root = "/tmp/claude-0/s/727084007704/scratchpad/video/"; real(readdirSync(root).filter((d) => existsSync(`${root}${d}/work/model.stl`)).filter((d) => !filter || d.includes(filter)).map((d) => ({ name: d, file: `${root}${d}/work/model.stl` }))); return; }
  console.log(`${fast ? "FAST (convert.ts's way with the recipe, done here)" : "through convert()"}; seed ${seed}, voxel ${voxel}, scale ${scale}`);
  console.log(`${pad("part", 16)}${pad("noise", 6)}${pad("T", 6)}${pad("sides true/off/on", 26)}${pad("snaps", 9)}${pad("numbers", 8)}${pad("nearer", 7)}${pad("further", 8)}${pad("exact", 6)}${pad("lost", 6)}${pad("angle deg", 15)}${pad("size mm", 15)}${pad("radius mm", 15)}${pad("place mm", 15)}${pad("axis deg", 13)}${pad("given mean", 13)}${pad("given p95", 13)}${pad("truth mean", 13)}ms`);
  console.log(`${pad("", 80)}(worst error off>on of each kind; given, truth: the recipe to the mesh given and to the true surface, off>on)`);
  const sums = new Map<string, Record<string, Tally>>(), rows: string[] = [], bad: string[] = [];
  for (const part of CORPUS) {
    if (!part.truth || (part.truth.kind !== "revolve" && part.truth.kind !== "prism")) continue;
    if (filter && !part.name.includes(filter) && part.family !== filter) continue;
    const truth = scaledRecipe(part.truth, scale) as Recipe & { frame: Frame }, T = read(truth, truth.frame), P = paramsOf(T, truth.kind === "revolve"), own = matched(T, T, 1e-6), want = P.map((p) => p.get(own.F, own.L, 1)!);
    let fine: Prepared | null = null;
    for (const kind of kinds) {
      const mesh = input(part, kind), m = prepared(mesh), cap = Math.max(2, 0.03 * m.size);
      let way: Way, note = "";
      const raw = builderRaw(part, kind, m, part.family);
      if (fast) way = raw ? likeConvert(raw, m) : { raw, on: null, snaps: [], T: within(m).T, first: false, ms: 0 };
      else {
        const t0 = clock(), ans = convert(mesh, { ...DEFAULT_KNOBS, off: [] }), at = ans.plans.findIndex((p) => p.recipe?.kind === truth.kind), plan = at >= 0 ? ans.plans[at]! : null;
        way = { raw, on: plan?.recipe ?? null, snaps: plan?.snaps ?? [], T: ans.knobs.within, first: at === 0, ms: clock() - t0 };
        if (at !== 0) note = ` plan ${at} (first: ${ans.plans[0]!.recipe?.kind ?? "mesh"})`;
      }
      if (!way.raw || !way.on) { console.log(`${pad(part.name, 16)}${pad(kind, 6)}no ${truth.kind} recipe${note}`); bad.push(`${part.name} ${kind}: none`); continue; }
      const A = read(way.raw, truth.frame), B = read(way.on, truth.frame), ma = matched(T, A, cap), mb = matched(T, B, cap), tally: Record<string, Tally> = {}, worst: Record<string, [number, number]> = {};
      for (const c of CLS) { tally[c] = blank(); worst[c] = [0, 0]; }
      const lines: string[] = [];
      P.forEach((p, i) => {
        const a = errOf(p, p.get(ma.F, ma.L, ma.up), want[i]!), b = errOf(p, p.get(mb.F, mb.L, mb.up), want[i]!), t = tally[p.cls]!, eps = p.cls === "angle" ? 0.01 : 0.005;
        t.n++;
        if (a !== a) t.missOff++;
        if (b !== b) { t.missOn++; lines.push(`      ${pad(p.name, 22)}${pad(f(want[i]!), 10)}off ${pad(f(a, 4), 9)}on LOST`); return; }
        if (b < (p.cls === "angle" ? 1e-5 : 1e-6)) t.exact++;
        if (a === a) { if (b < a - eps) t.nearer++; else if (b > a + eps) t.further++; else t.same++; t.sumOff += a; t.sumOn += b; worst[p.cls]![0] = Math.max(worst[p.cls]![0], a); worst[p.cls]![1] = Math.max(worst[p.cls]![1], b); }
        lines.push(`      ${pad(p.name, 22)}${pad(f(want[i]!), 10)}off ${pad(f(a, 4), 9)}on ${pad(f(b, 4), 9)}${b < 1e-6 ? "exact" : a === a && b > a + eps ? "FURTHER" : a === a && b < a - eps ? "nearer" : ""}`);
      });
      const all = blank();
      for (const c of CLS) for (const key of Object.keys(all) as (keyof Tally)[]) all[key] += tally[c]![key];
      const axis = (z: V3): number => Math.acos(Math.min(1, Math.abs(dot(z, truth.frame.z)))) / RAD, ga = meanTo(m, way.raw, way.T), gb = meanTo(m, way.on, way.T);
      fine ??= prepared(scaled(part.fine(), scale));
      const ta = fitOf(prepared(tessellate(way.raw)), fine, 0.1).mean, tb = fitOf(prepared(tessellate(way.on)), fine, 0.1).mean;
      const cell = (c: string): string => (tally[c]!.n ? `${f(worst[c]![0], c === "angle" ? 2 : 3)}>${f(worst[c]![1], c === "angle" ? 2 : 3)}` : "-");
      const on = way.snaps.filter((s) => s.on).length, far = way.snaps.length - on, flagged = all.further > all.nearer || tb > 1.1 * ta + 1e-3 || gb.p95 > Math.max(ga.p95 + 0.5 * way.T, way.T) * 1.02 + 0.01 ? "  <<<" : "";
      const row = `${pad(part.name, 16)}${pad(kind, 6)}${pad(f(way.T, 2), 6)}${pad(`${T.sides}/${A.sides}/${B.sides}`, 26)}${pad(`${on}+${far}`, 9)}${pad(all.n, 8)}${pad(all.nearer, 7)}${pad(all.further, 8)}${pad(all.exact, 6)}${pad(`${all.missOff}>${all.missOn}`, 6)}${pad(cell("angle"), 15)}${pad(cell("size"), 15)}${pad(cell("radius"), 15)}${pad(cell("place"), 15)}${pad(`${f(axis(A.axis), 2)}>${f(axis(B.axis), 2)}`, 13)}${pad(`${f(ga.mean)}>${f(gb.mean)}`, 13)}${pad(`${f(ga.p95, 2)}>${f(gb.p95, 2)}`, 13)}${pad(`${f(ta)}>${f(tb)}`, 13)}${f(way.ms, 0)}${note}${flagged}`;
      console.log(row); rows.push(row);
      if (flagged) bad.push(`${part.name} ${kind}: nearer ${all.nearer} further ${all.further}, truth mean ${f(ta)}>${f(tb)}, given p95 ${f(ga.p95, 2)}>${f(gb.p95, 2)} (T ${f(way.T, 2)})`);
      if (loud) { for (const l of lines) console.log(l); for (const s of way.snaps) console.log(`        ${pad(s.id, 40)}${pad(s.on ? "on" : s.off ?? "", 7)}${f(s.moved)}  [${s.what.join(", ")}]`); }
      if (show) { console.log("   truth:\n" + drawn(truth)); console.log("   off:\n" + drawn(way.raw)); console.log("   on:\n" + drawn(way.on)); }
      const key = `${part.family} ${kind}`, s = sums.get(key) ?? Object.fromEntries([...CLS, "all", "rows", "truthOff", "truthOn"].map((c) => [c, blank()]));
      for (const c of CLS) for (const k2 of Object.keys(all) as (keyof Tally)[]) { s[c]![k2] += tally[c]![k2]; s.all![k2] += tally[c]![k2]; }
      s.rows!.n++; s.rows!.sumOff += ta; s.rows!.sumOn += tb; if (tb < ta / 1.1) s.rows!.nearer++; else if (tb > ta * 1.1) s.rows!.further++;
      sums.set(key, s);
    }
  }
  console.log(`\n${pad("family noise", 16)}${pad("parts", 6)}${pad("numbers", 8)}${pad("nearer", 7)}${pad("further", 8)}${pad("same", 6)}${pad("exact", 6)}${pad("lost off>on", 12)}${pad("mean error off>on: angle deg", 30)}${pad("size mm", 16)}${pad("radius mm", 16)}${pad("place mm", 16)}${pad("to truth mean off>on", 22)}parts nearer/further the true surface (by a tenth)`);
  for (const [key, s] of sums) {
    const a = s.all!, me = (c: string): string => { const t = s[c]!, k = t.n - Math.max(t.missOff, t.missOn) || 1; return `${f(t.sumOff / k, c === "angle" ? 2 : 3)}>${f(t.sumOn / k, c === "angle" ? 2 : 3)}`; };
    console.log(`${pad(key, 16)}${pad(s.rows!.n, 6)}${pad(a.n, 8)}${pad(a.nearer, 7)}${pad(a.further, 8)}${pad(a.same, 6)}${pad(a.exact, 6)}${pad(`${a.missOff}>${a.missOn}`, 12)}${pad(me("angle"), 30)}${pad(me("size"), 16)}${pad(me("radius"), 16)}${pad(me("place"), 16)}${pad(`${f(s.rows!.sumOff / s.rows!.n)}>${f(s.rows!.sumOn / s.rows!.n)}`, 22)}${s.rows!.nearer}/${s.rows!.further}`);
  }
  console.log(bad.length ? `\nrows to look at (further more often than nearer, or further from the true surface by a tenth, or over the guard):\n  ${bad.join("\n  ")}` : "\nno row went the wrong way");
}
main();
