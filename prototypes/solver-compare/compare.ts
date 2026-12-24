// A head-to-head run of the two sketch solvers on the same sketches (`in_1896`, `dec_refactor_old_app` item 4).
// Old: app/src/compiler/solver/solver.mjs. New: next/src/engine/sketch/solver.ts. The cores only: neither app's layer above (the old soft holds, the new offers) is run.
// Run from the repository root:  node --experimental-strip-types prototypes/solver-compare/compare.ts
import { solve as oldSolve } from "../../app/src/compiler/solver/solver.mjs";
import { solve as newSolve } from "../../next/src/engine/sketch/solver.ts";
import type { System, Constraint } from "../../next/src/engine/sketch/solver.ts";

type P = [number, number];
/** A sketch in neither solver's own words. */
interface Case { name: string; points: Record<string, P>; lines: Record<string, [string, string]>; circles: Record<string, { c: string; r: number }>; cons: Con[]; expect: "ok" | "conflict"; pin?: { p: string; to: P } }
type Con =
  | { id: string; k: "fixed"; p: string; at: P }
  | { id: string; k: "horizontal" | "vertical"; l: string }
  | { id: string; k: "parallel" | "perpendicular"; l: string; m: string }
  | { id: string; k: "length"; l: string; v: number }
  | { id: string; k: "distance"; p: string; q: string; v: number }
  | { id: string; k: "radius"; c: string; v: number }
  | { id: string; k: "onLine"; p: string; l: string }
  | { id: string; k: "onCircle"; p: string; c: string }
  | { id: string; k: "tangent"; l: string; c: string }
  | { id: string; k: "coincident"; p: string; q: string };

// a small fixed random sequence: the same sketches every run
let seed = 12345;
const rnd = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const noise = (s: number): number => (rnd() * 2 - 1) * s;

/** How far each constraint is from holding at these places (lengths in mm; a direction as the sine of its angle off). */
function violation(c: Case, pts: Record<string, P>, rad: Record<string, number>): number {
  const L = (l: string): [P, P] => [pts[c.lines[l]![0]]!, pts[c.lines[l]![1]]!];
  const dir = (l: string): P => { const [a, b] = L(l); const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / n, (b[1] - a[1]) / n]; };
  const offLine = (p: P, l: string): number => { const [a] = L(l); const d = dir(l); return Math.abs(d[0] * (p[1] - a[1]) - d[1] * (p[0] - a[0])); };
  let worst = 0;
  for (const k of c.cons) {
    let e = 0;
    if (k.k === "fixed") e = Math.hypot(pts[k.p]![0] - k.at[0], pts[k.p]![1] - k.at[1]);
    else if (k.k === "horizontal") e = Math.abs(L(k.l)[0][1] - L(k.l)[1][1]);
    else if (k.k === "vertical") e = Math.abs(L(k.l)[0][0] - L(k.l)[1][0]);
    else if (k.k === "parallel") { const [u, v] = [dir(k.l), dir(k.m)]; e = Math.abs(u[0] * v[1] - u[1] * v[0]); }
    else if (k.k === "perpendicular") { const [u, v] = [dir(k.l), dir(k.m)]; e = Math.abs(u[0] * v[0] + u[1] * v[1]); }
    else if (k.k === "length") { const [a, b] = L(k.l); e = Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - k.v); }
    else if (k.k === "distance") e = Math.abs(Math.hypot(pts[k.q]![0] - pts[k.p]![0], pts[k.q]![1] - pts[k.p]![1]) - k.v);
    else if (k.k === "radius") e = Math.abs(rad[k.c]! - k.v);
    else if (k.k === "onLine") e = offLine(pts[k.p]!, k.l);
    else if (k.k === "onCircle") { const m = pts[c.circles[k.c]!.c]!; e = Math.abs(Math.hypot(pts[k.p]![0] - m[0], pts[k.p]![1] - m[1]) - rad[k.c]!); }
    else if (k.k === "tangent") e = Math.abs(offLine(pts[c.circles[k.c]!.c]!, k.l) - rad[k.c]!);
    else if (k.k === "coincident") e = Math.hypot(pts[k.q]![0] - pts[k.p]![0], pts[k.q]![1] - pts[k.p]![1]);
    worst = Math.max(worst, e);
  }
  return worst;
}
/** A length that came out as nothing: a collapse, which is no answer. */
const collapsed = (c: Case, pts: Record<string, P>, rad: Record<string, number>): boolean =>
  Object.values(c.lines).some(([a, b]) => Math.hypot(pts[b]![0] - pts[a]![0], pts[b]![1] - pts[a]![1]) < 1e-6) || Object.keys(c.circles).some((k) => rad[k]! < 1e-6);

interface Out { ok: boolean; conflict: string[]; pts: Record<string, P>; rad: Record<string, number>; ms: number; threw?: string }
function runOld(c: Case): Out {
  const points: Record<string, P> = { ...c.points }; const scalars: Record<string, number> = {};
  for (const [id, k] of Object.entries(c.circles)) scalars[id] = k.r;
  const cons: Record<string, unknown>[] = c.cons.map((k) => {
    const ab = (l: string) => ({ a: c.lines[l]![0], b: c.lines[l]![1] });
    switch (k.k) {
      case "fixed": return { id: k.id, type: "fixed", p: k.p, at: k.at };
      case "horizontal": case "vertical": return { id: k.id, type: k.k, ...ab(k.l) };
      case "parallel": case "perpendicular": return { id: k.id, type: k.k, ...ab(k.l), c: c.lines[k.m]![0], d: c.lines[k.m]![1] };
      case "length": return { id: k.id, type: "distance", ...ab(k.l), d: k.v };
      case "distance": return { id: k.id, type: "distance", a: k.p, b: k.q, d: k.v };
      case "radius": return { id: k.id, type: "radius", r: k.c, value: k.v };
      case "onLine": return { id: k.id, type: "ptOnLine", p: k.p, ...ab(k.l) };
      case "onCircle": return { id: k.id, type: "ptOnCircle", p: k.p, c: c.circles[k.c]!.c, r: k.c };
      case "tangent": return { id: k.id, type: "tangentCircle", ...ab(k.l), c: c.circles[k.c]!.c, r: k.c };
      case "coincident": return { id: k.id, type: "coincident", a: k.p, b: k.q };
    }
  });
  if (c.pin) { points[c.pin.p] = c.pin.to; cons.push({ id: "pin", type: "fixed", p: c.pin.p, at: c.pin.to }); } // (as the old app drags: the point is put there and fixed, `settledWith`)
  const t0 = performance.now();
  try {
    const r = (oldSolve as (s: unknown, k: unknown) => { status: string; points: Record<string, P>; scalars: Record<string, number>; conflicts: string[] })({ points, scalars }, cons);
    return { ok: r.status === "ok", conflict: r.conflicts ?? [], pts: r.points, rad: r.scalars ?? {}, ms: performance.now() - t0 };
  } catch (e) { return { ok: false, conflict: [], pts: points, rad: scalars, ms: performance.now() - t0, threw: String(e) }; }
}
function runNew(c: Case): Out {
  const S: System = {
    points: Object.entries(c.points).map(([id, p]) => ({ id, x: p[0], y: p[1] })),
    lines: Object.entries(c.lines).map(([id, l]) => ({ id, a: l[0], b: l[1] })),
    circles: Object.entries(c.circles).map(([id, k]) => ({ id, c: k.c, r: k.r })),
    constraints: c.cons.map((k): Constraint => {
      switch (k.k) {
        case "fixed": return { id: k.id, kind: "fixed", parts: [k.p], at: k.at };
        case "horizontal": case "vertical": return { id: k.id, kind: k.k, parts: [k.l] };
        case "parallel": case "perpendicular": return { id: k.id, kind: k.k, parts: [k.l, k.m] };
        case "length": return { id: k.id, kind: "length", parts: [k.l], value: k.v };
        case "distance": return { id: k.id, kind: "distance", parts: [k.p, k.q], value: k.v };
        case "radius": return { id: k.id, kind: "radius", parts: [k.c], value: k.v };
        case "onLine": return { id: k.id, kind: "on", parts: [k.p, k.l] };
        case "onCircle": return { id: k.id, kind: "on", parts: [k.p, k.c] };
        case "tangent": return { id: k.id, kind: "tangent", parts: [k.l, k.c] };
        case "coincident": return { id: k.id, kind: "coincident", parts: [k.p, k.q] };
      }
    }),
  };
  const t0 = performance.now();
  try {
    const r = newSolve(S, c.pin ? { pins: { [c.pin.p]: c.pin.to } } : {});
    return { ok: r.verdict.ok, conflict: r.verdict.conflict, pts: r.solution.points, rad: r.solution.circles, ms: performance.now() - t0 };
  } catch (e) { return { ok: false, conflict: [], pts: c.points, rad: {}, ms: performance.now() - t0, threw: String(e) }; }
}

// ---------------------------------------------------------------- the sketches
const jig = (pts: Record<string, P>, s: number): Record<string, P> => Object.fromEntries(Object.entries(pts).map(([k, p]) => [k, [p[0] + noise(s), p[1] + noise(s)] as P]));
function rect(n: string, w: number, h: number, s: number): Case {
  const exact: Record<string, P> = { a: [0, 0], b: [w, 0], c: [w, h], d: [0, h] };
  return { name: n, points: { ...jig(exact, s), a: [0, 0] }, lines: { ab: ["a", "b"], bc: ["b", "c"], cd: ["c", "d"], da: ["d", "a"] }, circles: {}, expect: "ok",
    cons: [{ id: "fx", k: "fixed", p: "a", at: [0, 0] }, { id: "h1", k: "horizontal", l: "ab" }, { id: "v1", k: "vertical", l: "bc" }, { id: "h2", k: "horizontal", l: "cd" }, { id: "v2", k: "vertical", l: "da" }, { id: "lw", k: "length", l: "ab", v: w }, { id: "lh", k: "length", l: "bc", v: h }] };
}
function triangle(s: number): Case {
  const exact: Record<string, P> = { a: [0, 0], b: [40, 0], c: [20, 30] };
  return { name: "triangle of three lengths", points: { ...jig(exact, s), a: [0, 0] }, lines: { ab: ["a", "b"], bc: ["b", "c"], ca: ["c", "a"] }, circles: {}, expect: "ok",
    cons: [{ id: "fx", k: "fixed", p: "a", at: [0, 0] }, { id: "h", k: "horizontal", l: "ab" }, { id: "l1", k: "length", l: "ab", v: 40 }, { id: "l2", k: "length", l: "bc", v: Math.hypot(20, 30) }, { id: "l3", k: "length", l: "ca", v: Math.hypot(20, 30) }] };
}
/** A staircase of lines, each square to the one before, by parallel and perpendicular only (no level or upright). `turned`: one line starts a quarter turn off. */
function stairs(steps: number, s: number, turned: boolean): Case {
  const exact: Record<string, P> = {}; const lines: Record<string, [string, string]> = {}; const cons: Con[] = [];
  let x = 0, y = 0; exact.p0 = [0, 0];
  for (let i = 0; i < steps; i++) { if (i % 2 === 0) x += 10; else y += 10; exact[`p${i + 1}`] = [x, y]; lines[`l${i}`] = [`p${i}`, `p${i + 1}`]; cons.push({ id: `len${i}`, k: "length", l: `l${i}`, v: 10 }); if (i > 0) cons.push({ id: `sq${i}`, k: "perpendicular", l: `l${i - 1}`, m: `l${i}` }); if (i > 1) cons.push({ id: `par${i}`, k: "parallel", l: `l${i - 2}`, m: `l${i}` }); }
  cons.push({ id: "fx", k: "fixed", p: "p0", at: [0, 0] }, { id: "h", k: "horizontal", l: "l0" });
  const pts = { ...jig(exact, s), p0: [0, 0] as P };
  if (turned) { const k = Math.floor(steps / 2); const a = pts[`p${k}`]!; const e = exact[`p${k + 1}`]!, f = exact[`p${k}`]!; pts[`p${k + 1}`] = [a[0] - (e[1] - f[1]), a[1] + (e[0] - f[0])]; } // (that line drawn a quarter turn from where it must end up)
  return { name: `staircase of ${steps}${turned ? ", one line a quarter turn off" : ""}`, points: pts, lines, circles: {}, cons, expect: "ok" };
}
function tangent(s: number): Case {
  const exact: Record<string, P> = { m: [0, 0], a: [-30, 10], b: [30, 10] };
  return { name: "line tangent to a circle", points: { ...jig(exact, s), m: [0, 0] }, lines: { ab: ["a", "b"] }, circles: { k: { c: "m", r: 10 + noise(s) * 0.3 } }, expect: "ok",
    cons: [{ id: "fx", k: "fixed", p: "m", at: [0, 0] }, { id: "r", k: "radius", c: "k", v: 10 }, { id: "t", k: "tangent", l: "ab", c: "k" }, { id: "h", k: "horizontal", l: "ab" }, { id: "len", k: "length", l: "ab", v: 60 }] };
}
function onThings(s: number): Case {
  const exact: Record<string, P> = { m: [0, 0], a: [-40, 0], b: [40, 0], p: [0, 20], q: [10, 0] };
  return { name: "points on a circle and on a line", points: { ...jig(exact, s), m: [0, 0] }, lines: { ab: ["a", "b"] }, circles: { k: { c: "m", r: 20 } }, expect: "ok",
    cons: [{ id: "fx", k: "fixed", p: "m", at: [0, 0] }, { id: "fa", k: "fixed", p: "a", at: [-40, 0] }, { id: "fb", k: "fixed", p: "b", at: [40, 0] }, { id: "r", k: "radius", c: "k", v: 20 }, { id: "oc", k: "onCircle", p: "p", c: "k" }, { id: "ol", k: "onLine", p: "q", l: "ab" }, { id: "d", k: "distance", p: "p", q: "q", v: Math.hypot(10, 20) }, { id: "dm", k: "distance", p: "q", q: "m", v: 10 }] };
}
/** A rectangle whose diagonal is asked to be a length it cannot be. */
function conflict(): Case { const c = rect("rectangle with an impossible diagonal", 40, 25, 1); return { ...c, cons: [...c.cons, { id: "diag", k: "distance", p: "a", q: "c", v: 90 }], expect: "conflict" }; }
/** A rectangle said twice: opposite sides also parallel (adds nothing). */
function redundant(): Case { const c = rect("rectangle with a constraint that adds nothing", 40, 25, 2); return { ...c, cons: [...c.cons, { id: "extra", k: "parallel", l: "ab", m: "cd" }] }; }
/** A row of n rectangles, each sharing a side with the next. */
function row(n: number, s: number): Case {
  const exact: Record<string, P> = {}; const lines: Record<string, [string, string]> = {}; const cons: Con[] = [];
  for (let i = 0; i <= n; i++) { exact[`b${i}`] = [i * 10, 0]; exact[`t${i}`] = [i * 10, 8]; lines[`v${i}`] = [`b${i}`, `t${i}`]; cons.push({ id: `cv${i}`, k: "vertical", l: `v${i}` }, { id: `ch${i}`, k: "length", l: `v${i}`, v: 8 }); }
  for (let i = 0; i < n; i++) { lines[`lo${i}`] = [`b${i}`, `b${i + 1}`]; lines[`hi${i}`] = [`t${i}`, `t${i + 1}`]; cons.push({ id: `hl${i}`, k: "horizontal", l: `lo${i}` }, { id: `hh${i}`, k: "horizontal", l: `hi${i}` }, { id: `w${i}`, k: "length", l: `lo${i}`, v: 10 }); }
  cons.push({ id: "fx", k: "fixed", p: "b0", at: [0, 0] });
  return { name: `row of ${n} rectangles (${Object.keys(exact).length} points, ${cons.length} constraints)`, points: { ...jig(exact, s), b0: [0, 0] }, lines, circles: {}, cons, expect: "ok" };
}
/** Dragging: a rectangle with its two sizes locked and nothing fixed, one corner taken 15 across and 9 up. It should go as a whole. */
function dragWhole(): Case { const c = rect("drag a corner of a sized rectangle that is free to move", 40, 25, 0); return { ...c, cons: c.cons.filter((k) => k.id !== "fx"), pin: { p: "c", to: [55, 34] } }; }
/** Dragging: a rectangle level and upright with one corner fixed and no sizes, the far corner taken away. Only that corner's two neighbours should follow. */
function dragStretch(): Case { const c = rect("drag the far corner of an unsized rectangle with one corner fixed", 40, 25, 0); return { ...c, cons: c.cons.filter((k) => k.id !== "lw" && k.id !== "lh"), pin: { p: "c", to: [60, 10] } }; }
/** Dragging to where the constraints do not allow: a corner of a fully sized, fixed rectangle. */
function dragHeld(): Case { const c = rect("drag a corner of a rectangle that cannot move", 40, 25, 0); return { ...c, pin: { p: "c", to: [60, 40] } }; }

// ---------------------------------------------------------------- the runs
interface Tally { name: string; n: number; okOld: number; okNew: number; msOld: number; msNew: number; moveOld: number; moveNew: number; notes: string[] }
const rows: Tally[] = [];
function many(name: string, make: () => Case, n: number): void {
  const t: Tally = { name, n, okOld: 0, okNew: 0, msOld: 0, msNew: 0, moveOld: 0, moveNew: 0, notes: [] };
  for (let i = 0; i < n; i++) {
    const c = make();
    const move = (o: Out) => Object.keys(c.points).reduce((m, k) => m + Math.hypot(o.pts[k]![0] - c.points[k]![0], o.pts[k]![1] - c.points[k]![1]), 0);
    for (const [who, o] of [["old", runOld(c)], ["new", runNew(c)]] as const) {
      const really = c.expect === "ok" ? o.ok && violation(c, o.pts, o.rad) < 1e-5 && !collapsed(c, o.pts, o.rad) : !o.ok;
      if (o.threw && !t.notes.includes(`${who} threw: ${o.threw}`)) t.notes.push(`${who} threw: ${o.threw}`);
      if (c.expect === "ok" && o.ok && !really && !t.notes.includes(`${who} said solved but was not`)) t.notes.push(`${who} said solved but was not`);
      if (who === "old") { t.okOld += really ? 1 : 0; t.msOld += o.ms; if (really) t.moveOld += move(o); } else { t.okNew += really ? 1 : 0; t.msNew += o.ms; if (really) t.moveNew += move(o); }
    }
  }
  rows.push(t);
}
// warm both up, so the first timed run is not paying for loading
for (let i = 0; i < 20; i++) { const c = rect("warm", 40, 25, 2); runOld(c); runNew(c); }

for (const s of [1, 8, 30]) many(`rectangle 40 by 25, drawn ${s} mm off`, () => rect("r", 40, 25, s), 200);
for (const s of [1, 8, 30]) many(`triangle of three lengths, drawn ${s} mm off`, () => triangle(s), 200);
for (const s of [0.5, 3]) many(`staircase of 8 lines by parallel and square, drawn ${s} mm off`, () => stairs(8, s, false), 200);
many("staircase of 8, one line drawn a quarter turn off", () => stairs(8, 0.5, true), 200);
for (const s of [1, 6]) many(`line tangent to a circle, drawn ${s} mm off`, () => tangent(s), 200);
for (const s of [1, 6]) many(`points on a circle and on a line, drawn ${s} mm off`, () => onThings(s), 200);
many("rectangle with a constraint that adds nothing", redundant, 100);
many("impossible: rectangle with a diagonal it cannot have (right = says conflict)", conflict, 50);
for (const n of [10, 40, 100]) many(`row of ${n} rectangles, drawn 1 mm off`, () => row(n, 1), n > 40 ? 3 : 10);

for (const n of [20, 60]) many(`row of ${n} rectangles, drawn 1 mm off`, () => row(n, 1), 5);
many("staircase of 8 lines by parallel and square, drawn 10 mm off (as far as a step is long)", () => stairs(8, 10, false), 200);
many("staircase of 20, drawn 3 mm off", () => stairs(20, 3, false), 50);
many("impossible: a row of 20 rectangles with one width that cannot be (right = says conflict)", () => { const c = row(20, 1); return { ...c, cons: [...c.cons, { id: "bad", k: "distance", p: "b3", q: "b5", v: 55 }], expect: "conflict" }; }, 5);
const pad = (s: string | number, n: number) => String(s).padEnd(n);
console.log(`${pad("sketch", 72)}${pad("runs", 6)}${pad("old right", 11)}${pad("new right", 11)}${pad("old ms", 9)}${pad("new ms", 9)}${pad("old moved", 11)}new moved`);
for (const t of rows) {
  console.log(`${pad(t.name, 72)}${pad(t.n, 6)}${pad(t.okOld, 11)}${pad(t.okNew, 11)}${pad((t.msOld / t.n).toFixed(2), 9)}${pad((t.msNew / t.n).toFixed(2), 9)}${pad(t.okOld ? (t.moveOld / t.okOld).toFixed(1) : "-", 11)}${t.okNew ? (t.moveNew / t.okNew).toFixed(1) : "-"}`);
  for (const n of t.notes) console.log(`    ${n}`);
}

// what each names in a conflict, and whether it names the same thing twice
console.log("\nThe impossible rectangle: what each says cannot hold together (three runs each)");
for (let i = 0; i < 3; i++) { seed = 777; const c = conflict(); console.log(`  old: [${runOld(c).conflict.join(", ")}]   new: [${runNew(c).conflict.join(", ")}]`); }

{ seed = 99; const c = row(20, 1); const k: Case = { ...c, cons: [...c.cons, { id: "bad", k: "distance", p: "b3", q: "b5", v: 55 }], expect: "conflict" }; console.log(`\nThe row of 20 with one impossible width: old names ${runOld(k).conflict.length}: [${runOld(k).conflict.join(", ")}]   new names ${runNew(k).conflict.length}: [${runNew(k).conflict.join(", ")}]`); }
{ const c = row(100, 1); try { newSolve({ points: Object.entries(c.points).map(([id, p]) => ({ id, x: p[0], y: p[1] })), lines: Object.entries(c.lines).map(([id, l]) => ({ id, a: l[0], b: l[1] })), circles: [], constraints: [] }); } catch (e) { console.log("no constraints threw", String(e)); } const o = runNew(c); if (o.threw) { try { throw 0; } catch { /* */ } } }
console.log("\nDragging (old: the point is put there and fixed, as the old app does; new: its own pin)");
for (const c of [dragWhole(), dragStretch(), dragHeld()]) {
  console.log(`  ${c.name}: corner c from [${c.points.c}] to [${c.pin!.to}]`);
  for (const [who, o] of [["old", runOld(c)], ["new", runNew(c)]] as const) console.log(`    ${who}: ${o.ok ? "solved" : "refused"}${o.threw ? ` (threw ${o.threw})` : ""}  ${Object.entries(o.pts).map(([k, p]) => `${k}[${p[0].toFixed(2)}, ${p[1].toFixed(2)}]`).join(" ")}  ${o.ms.toFixed(1)} ms`);
}
