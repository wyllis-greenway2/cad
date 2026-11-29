// scaffolding: how scale-agnostic is the engine? Every length of the human's files is multiplied by a factor (a number in inches is 25.4 times smaller than in mm, in metres 1000 times), then:
//  A  the whole recipe is built: the same steps succeed, each body's volume is factor^3 times the one at factor 1
//  B  a sketch is dragged (a pin 20% of its size away): the solved sketch is the factor times the one at 1
//  C  the offers near a selection, with the reach a screen would give at that zoom (a fixed number of pixels), are the same list
import { readFileSync, readdirSync } from "node:fs";
import { initKernel, volume } from "../../src/engine/kernel/kernel.ts";
import { open } from "../../src/engine/document.ts";
import { Engine } from "../../src/engine/engine.ts";
import { Body } from "../../src/engine/kernel/lineage.ts";
import { solveDefinition } from "../../src/engine/sketch/definition.ts";
import { nearOffers } from "../../src/interaction/offers.ts";
import { keep, viewSystem } from "../../src/interaction/drawing.ts";
await initKernel();
const dir = new URL("../../test/fixtures/", import.meta.url).pathname;
const FACTORS = (process.env.F ?? "1e-3,1e-2,0.03937,1,25.4,100,300,1e3,1e4,1e5").split(",").map(Number);
const ANGLE_KINDS = new Set(["angle"]);
/** every length in a step multiplied by f (angles, counts and ids are not lengths) */
function scaled(step: any, f: number): any {
  const s = (v: any): any => (typeof v === "number" ? v * f : Array.isArray(v) ? v.map(s) : v);
  const walk = (o: any, key = ""): any => {
    if (Array.isArray(o)) return key === "pick" || key === "points" && o.every((x) => Array.isArray(x)) ? o.map((x) => (Array.isArray(x) ? x.map(s) : x)) : o.map((x) => walk(x, key));
    if (o && typeof o === "object") {
      const out: any = {};
      for (const [k, v] of Object.entries(o)) {
        if (["x", "y", "r", "d", "size", "dist", "z"].includes(k) && typeof v === "number") out[k] = v * f;
        else if (["by", "pivot", "origin"].includes(k) && Array.isArray(v)) out[k] = v.map(s);
        else if (k === "pick" && Array.isArray(v)) out[k] = (v as any[]).map((p) => p.map(s));
        else if ((k === "value" || k === "min" || k === "max") && typeof v === "number") out[k] = o.kind && ANGLE_KINDS.has(o.kind) ? v : v * f;
        else out[k] = walk(v, k);
      }
      return out;
    }
    return o;
  };
  return walk(step);
}
const bodies = (e: Engine) => e.ids().map((id) => {
  const r = e.result(id), v = r.value as any;
  return { id, status: r.status.kind, why: (r.status as any).why ?? "", vol: v instanceof Body ? volume(v.solid) : null };
});
let bad = 0;
const say = (m: string) => { bad++; console.log("  ✗", m); };
for (const file of readdirSync(dir).filter((x) => x.endsWith(".cad"))) {
  const steps = [...open(readFileSync(dir + file, "utf8")).doc.steps] as any[];
  const base = new Engine(steps); base.build();
  const b0 = bodies(base);
  console.log(`\n${file}: ${steps.length} steps`);
  for (const f of FACTORS) {
    const e = new Engine(steps.map((s) => scaled(s, f))); const t0 = Date.now(); e.build();
    const b = bodies(e);
    const diffs: string[] = [];
    for (let i = 0; i < b0.length; i++) {
      if (b[i]!.status !== b0[i]!.status) diffs.push(`${b0[i]!.id}: ${b0[i]!.status} -> ${b[i]!.status} (${b[i]!.why.slice(0, 70)})`);
      else if (b0[i]!.vol !== null && b[i]!.vol !== null) {
        const want = b0[i]!.vol! * f ** 3, rel = Math.abs(b[i]!.vol! - want) / Math.max(Math.abs(want), 1e-300);
        if (!(rel < 1e-4)) diffs.push(`${b0[i]!.id}: volume ${b[i]!.vol!.toExponential(4)} vs ${want.toExponential(4)} (off by ${(rel * 100).toPrecision(3)}%)`);
      } else if ((b0[i]!.vol === null) !== (b[i]!.vol === null)) diffs.push(`${b0[i]!.id}: body ${b0[i]!.vol === null ? "appeared" : "vanished"}`);
    }
    console.log(`  A factor ${f}: ${diffs.length ? "" : "same, "}${Date.now() - t0} ms`);
    for (const d of diffs.slice(0, 6)) say(`${file} x${f}: ${d}`);
  }
}
// B and C on model_11's sketch (tangents, a locked length, two circles) and model_10's
for (const [file, getSketch] of [["model_11.cad", () => JSON.parse(readFileSync("/tmp/fz/model_11.cad", "utf8")).drawings["world:2"]], ["model_10.cad", () => (open(readFileSync(dir + "model_10.cad", "utf8")).doc.steps as any[]).find((s) => s.kind === "sketch").params]] as const) {
  const sk0 = getSketch();
  const sc = (f: number) => scaled({ ...sk0, frame: undefined, pick: undefined }, f);
  const solved = (f: number, pinTo?: [string, number, number]) => {
    const p = sc(f), pin = pinTo ? { [pinTo[0]]: [pinTo[1] * f, pinTo[2] * f] as [number, number] } : undefined;
    return solveDefinition(p, pin ? { pins: pin } : {});
  };
  const pt = sk0.points[0], size = Math.max(...sk0.points.map((p: any) => Math.hypot(p.x, p.y)));
  const target: [string, number, number] = [pt.id, pt.x + 0.2 * size, pt.y + 0.1 * size];
  console.log(`\n${file} sketch (B: pin ${target[0]} 20% of its size away; C: near offers)`);
  let ref: any = null, refOffers = "";
  { const p1 = sc(1), k1 = keep(p1); if (k1.ok) { const S1 = viewSystem(k1.params, k1.sol); refOffers = [...S1.lines.map((l) => l.id), ...S1.circles.map((c) => c.id)].map((id) => `${id}:` + nearOffers(S1, [id], 12, 0.04 * size).map((b) => b.id).sort().join("|")).join(" ; "); } }
  for (const f of FACTORS) {
    let r: any; try { r = solved(f, target); } catch (x) { say(`${file} x${f}: solve threw ${String(x).slice(0, 80)}`); continue; }
    const pts = r.points as Record<string, [number, number]>;
    if (f === 1) ref = pts;
  }
  for (const f of FACTORS) {
    const r = solved(f, target);
    let worst = 0;
    for (const [id, [x, y]] of Object.entries(r.points as Record<string, [number, number]>)) { const [rx, ry] = ref[id]!; worst = Math.max(worst, Math.hypot(x / f - rx, y / f - ry) / size); }
    const v = r.result.verdict;
    console.log(`  B factor ${f}: verdict ${v.kind}${v.ok ? "" : " NOT OK " + v.reason.slice(0, 50)}, worst difference from the scaled baseline ${worst.toExponential(2)} of the sketch's size`);
    if (!(worst < 1e-3)) say(`${file} x${f}: dragged sketch differs by ${worst.toExponential(2)} of its size`);
    if (!v.ok) say(`${file} x${f}: not solved: ${v.reason.slice(0, 60)}`);
    // C
    const p = sc(f), k = keep(p);
    if (!k.ok) { say(`${file} x${f}: the sketch no longer solves (${k.why.slice(0, 60)})`); continue; }
    const S = viewSystem(k.params, k.sol);
    const reach = 0.04 * size * f; // a screen zoomed to the sketch: the same number of pixels is the same fraction of its size
    const ids = [...S.lines.map((l) => l.id), ...S.circles.map((c) => c.id)].map((id) => `${id}:` + nearOffers(S, [id], 12, reach).map((b) => b.id).sort().join("|")).join(" ; ");
    if (ids !== refOffers) say(`${file} x${f}: near offers differ from x1: ${ids.slice(0, 140)}`);
    else console.log(`  C factor ${f}: the same offers (${ids.length ? ids.slice(0, 60) : "none"})`);
  }
}
console.log(`\n${bad} difference${bad === 1 ? "" : "s"} found`);
process.exit(0);
