// THROWAWAY (stage 0 of docs/photo_to_sketch_plan.md). Can the app's solver hold a traced, cleaned-up outline as a real sketch?
// `node prototypes/photo-solve/run.ts [raw.bin width height]` from the repository root; with no picture it uses a drawn plate.
import { readFileSync } from "node:fs";
import { kernel } from "../../app/src/compiler/kernel/index.ts";
import { worldRef } from "../../app/src/shared/ref.ts";
import { createSession, run, scene } from "../../app/src/interaction/session.ts";
import { sketchCommand } from "../../app/src/interaction/importfile.ts";
import { solveScene } from "../../app/src/compiler/solve.ts";
import { apply } from "../../app/src/operation/commands.ts";
import { pointOf } from "../../app/src/operation/part.ts";
import { lookup } from "../../app/src/operation/scene.ts";

const html = readFileSync(new URL("../photo-outline/index.html", import.meta.url), "utf8");
const module_ = { exports: {} as any };
new Function("module", html.split('<script id="core">')[1]!.split("</script>")[0]!)(module_);
const C = module_.exports;

// The drawn plate: 120 x 80, corners 12, four 8 mm holes 15 in from the ends and 14 from the sides, a slot 40 x 14.
function drawn() {
  const w = 720, h = 480, data = new Uint8ClampedArray(w * h * 4);
  const box = (x: number, y: number, hw: number, hh: number, r: number) => {
    const dx = Math.abs(x) - hw + r, dy = Math.abs(y) - hh + r;
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let cover = 0;
    for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 3; sx++) {
      const X = (x + (sx - 1) / 3 - 360) / 5, Y = (y + (sy - 1) / 3 - 240) / 5;
      const hole = [-45, 45].some((a) => [-26, 26].some((b) => Math.hypot(X - a, Y - b) < 4));
      if (box(X, Y, 60, 40, 12) <= 0 && !hole && box(X, Y, 20, 7, 7) > 0) cover += 1 / 9;
    }
    for (let k = 0; k < 3; k++) data[(y * w + x) * 4 + k] = 230 - 170 * cover;
    data[(y * w + x) * 4 + 3] = 255;
  }
  return { data, w, h, widthMm: 120 };
}

const [file, W, H] = process.argv.slice(2);
const pic = file ? { data: new Uint8ClampedArray(readFileSync(file)), w: Number(W), h: Number(H), widthMm: 100 } : drawn();
const traced = C.run({ planes: C.blur(pic.data, pic.w, pic.h), w: pic.w, h: pic.h, widthMm: pic.widthMm });
await kernel.init();

type V = [number, number];
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const dist = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1]);

for (const level of [0, 1, 2]) {
  const reach = C.reach(level, traced.tol);
  const ops = level ? C.snap(traced.shapes, traced.tol, { shape: reach, size: reach, position: reach }) : [];
  const pieces = C.build(traced.shapes, ops, traced.tol);

  // The pieces as a sketch, by the path an imported drawing takes.
  let s = createSession(kernel);
  const flat = pieces.map((e: any) => ({ ...e }));
  const command: any = sketchCommand(scene(s), flat, worldRef("XY"));
  s = run(s, command);
  const refs: string[] = command.commands.filter((c: any) => c.type === "addPart" && c.part.kind !== "corner" && c.part.kind !== "plane").map((c: any) => c.part.ref);
  const centre = new Map<string, string>(command.commands.filter((c: any) => c.type === "addPart" && c.part.center).map((c: any) => [c.part.ref, c.part.center]));

  // What the cleanup made true, said as the app's own relations.
  const wanted: { kind: string; parts: string[] }[] = [];
  if (level) {
    pieces.forEach((e: any, i: number) => {
      if (e.k === "seg" && near(e.p[1], e.q[1])) wanted.push({ kind: "horizontal", parts: [refs[i]!] });
      if (e.k === "seg" && near(e.p[0], e.q[0])) wanted.push({ kind: "vertical", parts: [refs[i]!] });
    });
    pieces.forEach((e: any, i: number) => pieces.forEach((f: any, j: number) => {
      if (e.k === "seg" && f.k === "arc" && [f.p, f.q].some((v: V) => dist(v, e.p) < 1e-6 || dist(v, e.q) < 1e-6)) {
        const d = [e.q[0] - e.p[0], e.q[1] - e.p[1]], m = Math.hypot(d[0], d[1]);
        const gap = Math.abs(Math.abs((f.c[0] - e.p[0]) * d[1] - (f.c[1] - e.p[1]) * d[0]) / m - f.r);
        if (gap < 1e-3) wanted.push({ kind: "tangent", parts: [refs[i]!, refs[j]!] });
      }
    }));
    const round = pieces.map((e: any, i: number) => ({ e, i })).filter(({ e }: any) => e.k !== "seg");
    for (const kind of ["circle", "arc"]) {
      const same = round.filter(({ e }: any) => e.k === kind);
      same.slice(1).forEach(({ e, i }: any, n: number) => {
        const first = same.slice(0, n + 1).find((o: any) => near(o.e.r, e.r));
        if (first) wanted.push({ kind: "equalRadius", parts: [refs[first.i]!, refs[i]!] });
      });
    }
    const holes = pieces.map((e: any, i: number) => ({ e, i })).filter(({ e }: any) => e.k === "circle");
    for (const [axis, kind] of [[0, "sameAcross"], [1, "sameHeight"]] as const) holes.forEach(({ e, i }: any, n: number) => {
      const first = holes.slice(0, n).find((o: any) => near(o.e.c[axis], e.c[axis]));
      if (first) { // the centres are corners of the sketch
        const centreOf = (k: number) => command.commands.find((c: any) => c.type === "addPart" && c.part.ref === refs[k]).part.center;
        wanted.push({ kind, parts: [centreOf(first.i), centreOf(i)] });
      }
    });
  }
  let sc: any = scene(s);
  wanted.forEach((r, n) => {
    const done = apply(sc, { type: "addRelation", relation: { id: `r_t${n}`, ...r } } as any);
    if (done.ok) sc = done.value; else console.log("  refused:", r.kind, (done as any).error);
  });

  const report = (title: string, before: any) => {
    const t = performance.now(), out: any = solveScene(before), ms = performance.now() - t;
    let after = before;
    for (const c of out.moves) { const done = apply(after, c); if (done.ok) after = done.value; }
    const [a, b] = [lookup(before), lookup(after)];
    let moved = 0;
    for (const p of Object.values(before.parts) as any[]) if (p.kind === "corner" && p.origin === "drawn") moved = Math.max(moved, Math.hypot(...pointOf(a, p.ref)!.map((v: number, k: number) => v - pointOf(b, p.ref)![k]!) as [number, number, number]));
    const plane = out.planes[0];
    console.log(`  ${title}: ${plane?.status}, free ${plane?.dof}, redundant ${plane?.redundant.length}, conflicts ${plane?.conflicts.length}, ${ms.toFixed(0)} ms, moved ${moved.toFixed(4)} mm`);
    return after;
  };
  const count = wanted.reduce((t: any, r) => ((t[r.kind] = (t[r.kind] ?? 0) + 1), t), {});
  console.log(`level ${level}: ${pieces.length} pieces, relations added ${JSON.stringify(count)} on top of ${sc.relations.length - wanted.length} arc ties`);
  const solved = report("as made", sc);
  const arcs = pieces.map((e: any, i: number) => ({ e, i })).filter(({ e }: any) => e.k === "arc").sort((x: any, y: any) => x.e.r - y.e.r);
  // Then a person's correction: make the longest straight side 2 mm longer.
  const sides = pieces.map((e: any, i: number) => ({ e, i })).filter(({ e }: any) => e.k === "seg").sort((x: any, y: any) => dist(y.e.p, y.e.q) - dist(x.e.p, x.e.q));
  const long = sides[0]!;
  const edited = apply(solved, { type: "addRelation", relation: { id: "r_edit", kind: "length", parts: [refs[long.i]!], value: dist(long.e.p, long.e.q) + 2 } } as any);
  if (edited.ok) {
    const after: any = report("side +2 mm", edited.value), at = lookup(after), xy = (ref: string): V => { const v = pointOf(at, ref)!; return [v[0], v[1]]; };
    const radii = arcs.map(({ i }: any) => { const l: any = after.parts[refs[i]!]; return dist(xy(l.a), xy(l.center)).toFixed(2); });
    let bent = 0; // how far a smooth join has stopped being one
    for (const r of wanted.filter((x) => x.kind === "tangent")) {
      const [line, arc]: any = r.parts.map((x) => after.parts[x]);
      const [a, b, c] = [xy(line.a), xy(line.b), xy(arc.center)], d = [b[0] - a[0], b[1] - a[1]], m = Math.hypot(d[0]!, d[1]!);
      bent = Math.max(bent, Math.abs(Math.abs((c[0] - a[0]) * d[1]! - (c[1] - a[1]) * d[0]!) / m - dist(xy(arc.a), c)));
    }
    console.log(`     arc radii after: ${radii.join(" ")}; worst broken tangent ${bent.toFixed(4)} mm`);
  }
  // Does equal radius bind arcs at all? Ask two unlike arcs to be equal and see whether anything moves.
  const [small, large] = [arcs[0]!, arcs[arcs.length - 1]!];
  const tried = apply(scene(s), { type: "addRelation", relation: { id: "r_arcs", kind: "equalRadius", parts: [refs[small.i]!, refs[large.i]!] } } as any);
  if (tried.ok) report(`equalRadius on arcs ${small.e.r.toFixed(2)} and ${large.e.r.toFixed(2)}`, tried.value);
}
