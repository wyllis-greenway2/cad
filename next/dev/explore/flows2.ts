// scaffolding: drag parts and type numbers on arcs, the way a user would; after each step the sketch must hold what it says (every constraint met), keep its parts, show no page error; undo puts it back
import type { V2 } from "../../src/geometry/vec.ts";
import { S, evalIn, pxIn, clickIn } from "../page-lib.ts";
import { systemOf } from "../../src/engine/sketch/definition.ts";
import { residualsOf } from "../../src/engine/sketch/solver.ts";
const problems: string[] = [];
try {
  const { page, errors, close } = await S.open("?boxes=3");
  const ev = evalIn(page), px = pxIn(ev), click = clickIn(page, px, 120);
  const def = () => ev<any>(`() => window.__sketch.debug().sketches[0]?.[1] ?? null`);
  const stop = () => ev(`() => window.__sketch.stop()`);
  const tool = async (t: string) => { await stop(); await ev(`() => window.__tool(${JSON.stringify(t)})`); };
  const P = (d: any, id: string) => d.points.find((q: any) => q.id === id);
  const arcR = (d: any, a: any) => { const c = P(d, a.c), p = P(d, a.a); return Math.hypot(p.x - c.x, p.y - c.y); };
  const say = (m: string) => { console.log("  PROBLEM:", m); problems.push(m); };
  let e0 = 0;
  function sketchOk(label: string, d: any) {
    if (errors.length > e0) { say(`${label}: page error ${errors.slice(e0).join(" | ").slice(0, 240)}`); e0 = errors.length; }
    const sys: any = { ...systemOf(d), constraints: d.constraints ?? [] };
    for (const c of d.constraints ?? []) {
      let r: number[] = [];
      try { r = residualsOf(sys, c); } catch (x) { say(`${label}: constraint ${c.id} (${c.kind} ${c.parts}) cannot be read: ${String(x).slice(0, 80)}`); continue; }
      const worst = Math.max(0, ...r.map(Math.abs));
      if (!(worst < 1e-3)) say(`${label}: constraint ${c.id} ${c.kind} ${c.parts.join(",")} is off by ${worst}`);
    }
    const ids = new Set([...d.points, ...d.lines, ...d.circles, ...(d.arcs ?? [])].map((q: any) => q.id));
    for (const c of d.constraints ?? []) if (c.parts.some((x: string) => !ids.has(x))) say(`${label}: stale constraint ${c.id}`);
    for (const l of d.lines) if (!P(d, l.a) || !P(d, l.b)) say(`${label}: line ${l.id} lost an end`);
    for (const p of d.points) if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) say(`${label}: point ${p.id} is not a number`);
    for (const k of d.circles) if (!(k.r > 0) || !Number.isFinite(k.r)) say(`${label}: circle ${k.id} radius ${k.r}`);
  }
  const same = (a: any, b: any) => JSON.stringify(a.points.map((p: any) => [p.id, +p.x.toFixed(4), +p.y.toFixed(4)])) === JSON.stringify(b.points.map((p: any) => [p.id, +p.x.toFixed(4), +p.y.toFixed(4)])) && JSON.stringify(a.circles.map((k: any) => +k.r.toFixed(4))) === JSON.stringify(b.circles.map((k: any) => +k.r.toFixed(4)));
  async function drag(label: string, from: V2, to: V2) {
    await stop();
    const before = await def();
    const a = await px2(from), b = await px2(to);
    await page.mouse.move(a[0], a[1]); await page.waitForTimeout(60);
    await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 6 }); await page.mouse.move(b[0], b[1], { steps: 6 }); await page.mouse.up();
    await page.waitForTimeout(200);
    const after = await def();
    const moved = !same(before, after);
    console.log(`drag ${label}: ${moved ? "changed" : "nothing changed"}; parts ${before.points.length}->${after.points.length} pts, ${after.constraints.length} constraints`);
    sketchOk(`drag ${label}`, after);
    if (after.points.length !== before.points.length || after.lines.length !== before.lines.length || after.circles.length !== before.circles.length || (after.arcs ?? []).length !== (before.arcs ?? []).length) say(`drag ${label}: the parts changed in number`);
    if (!moved) return { before, after, moved };
    await page.keyboard.press("Control+z"); await page.waitForTimeout(250);
    const back = await def();
    if (!back) { say(`drag ${label}: undo emptied the sketch`); return { before, after, moved }; }
    if (!same(before, back)) say(`drag ${label}: undo did not put it back`);
    sketchOk(`undo ${label}`, back);
    if (moved) { await page.keyboard.press("Control+Shift+z"); await page.waitForTimeout(250); const again = await def(); if (!same(after, again)) say(`drag ${label}: redo did not give the same sketch`); sketchOk(`redo ${label}`, again); await page.keyboard.press("Control+z"); await page.waitForTimeout(250); }
    return { before, after, moved };
  }
  /** a point on the arc itself (the half-way point, or the other side of the circle when the arc runs the other way): the one a click selects the arc at */
  async function arcMid(d: any, a: any): Promise<V2> {
    const c = P(d, a.c), p = P(d, a.a), q = P(d, a.b), r = arcR(d, a);
    const a0 = Math.atan2(p.y - c.y, p.x - c.x), a1 = Math.atan2(q.y - c.y, q.x - c.x), ccw = ((a1 - a0) + 2 * Math.PI) % (2 * Math.PI);
    for (const t of [a0 + ccw / 2, a0 + ccw / 2 + Math.PI]) {
      const m: V2 = [c.x + r * Math.cos(t), c.y + r * Math.sin(t)];
      await stop(); await click(70, -28); await page.waitForTimeout(80); await click(m[0], m[1]); await page.waitForTimeout(150);
      const sel = await ev<any>(`() => window.__sketch.debug().selection`);
      await stop();
      if (sel.ids.includes(a.id)) return m;
    }
    say(`no click selects arc ${a.id}`); return [c.x + r, c.y];
  }
  const px2 = async (p: V2) => (await ev<number[]>(`() => window.__px([${p[0]}, ${p[1]}])`)) as [number, number];
  const circle = async (c: V2, e: V2) => { await tool("circle"); await click(...c); await click(...e); await stop(); };

  if (process.env.MODEL11) {
    const doc = JSON.parse((await import("node:fs")).readFileSync("/tmp/fz/model_11.cad", "utf8"));
    void doc;
    const pg: any = page;
    await pg.click("[data-more='button']"); await page.waitForTimeout(150);
    const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click("[data-item='open']")]);
    await fc.setFiles("/tmp/fz/model_11.cad"); await page.waitForTimeout(1500);
    await tool("line"); await stop(); await page.waitForTimeout(600);
    await page.mouse.move(1000, 600); for (let i = 0; i < 2; i++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(100); } await page.waitForTimeout(800);
    const d = await def(); sketchOk("model_11 as loaded", d);
    const spots: [string, V2][] = [];
    for (const p of d.points) spots.push([`point ${p.id}`, [p.x, p.y]]);
    for (const l of d.lines) { const a = P(d, l.a), b = P(d, l.b); spots.push([`line ${l.id}`, [(a.x + b.x) / 2, (a.y + b.y) / 2]]); }
    for (const k of d.circles) { const c = P(d, k.c); spots.push([`circle ${k.id} edge`, [c.x + k.r * Math.cos(2.2), c.y + k.r * Math.sin(2.2)]]); }
    for (const [name, at] of spots) for (const by of [[4, 3], [-7, 2], [0, -6]] as V2[]) await drag(`${name} by ${by}`, at, [at[0] + by[0], at[1] + by[1]]);
    console.log("\nPROBLEMS:", problems.length); problems.forEach((x) => console.log("  ", x)); console.log("errors", errors.slice(0, 3));
    await close(); process.exit(0);
  }
  // the scene: a circle, a second over it trimmed to an arc, a line, an arc by the arc tool
  await circle([-20, 0], [-8, 0]); await circle([-5, 8], [4, 8]);
  await tool("trim"); await page.waitForTimeout(300); await click(-12.94, 3.76); await page.waitForTimeout(300); await stop();
  await tool("line"); await click(15, 5); await click(45, 12); await stop();
  await tool("arc"); await click(20, -18); await click(30, -13); await click(24, -25); await stop();
  let d = await def();
  console.log("scene:", JSON.stringify({ circles: d.circles.length, arcs: d.arcs, lines: d.lines.length, points: d.points.length, cons: d.constraints.length }));
  sketchOk("scene", d);

  // ---- drags
  const arcs = d.arcs ?? [];
  const lineL = d.lines[0], la = P(d, lineL.a), lb = P(d, lineL.b);
  await drag("a free line end", [la.x, la.y], [la.x - 6, la.y + 4]);
  await drag("the line's middle", [(la.x + lb.x) / 2, (la.y + lb.y) / 2], [(la.x + lb.x) / 2 + 5, (la.y + lb.y) / 2 - 7]);
  const k1 = d.circles[0], c1 = P(d, k1.c);
  await drag("a circle's edge", [c1.x + k1.r, c1.y], [c1.x + k1.r + 5, c1.y]);
  await drag("a circle's centre", [c1.x, c1.y], [c1.x - 4, c1.y + 5]);
  for (const a of arcs) {
    const c = P(d, a.c), p = P(d, a.a), q = P(d, a.b), m = await arcMid(d, a);
    const mid = Math.atan2(m[1] - c.y, m[0] - c.x);
    await drag(`arc ${a.id} edge outwards`, m, [m[0] + 4 * Math.cos(mid), m[1] + 4 * Math.sin(mid)]);
    await drag(`arc ${a.id} edge inwards`, m, [m[0] - 3 * Math.cos(mid), m[1] - 3 * Math.sin(mid)]);
    await drag(`arc ${a.id} end ${a.a}`, [p.x, p.y], [p.x + 3, p.y - 4]);
    await drag(`arc ${a.id} end ${a.b}`, [q.x, q.y], [q.x - 3, q.y + 4]);
    await drag(`arc ${a.id} centre`, [c.x, c.y], [c.x + 3, c.y + 3]);
  }

  // ---- typed numbers on arcs
  async function typeOn(label: string, id: string, text: string, expectR?: number) {
    await stop(); d = await def();
    const a = (d.arcs ?? []).find((q: any) => q.id === id); if (!a) { say(`${label}: no arc ${id}`); return; }
    const r = arcR(d, a), m = await arcMid(d, a), c = P(d, a.c);
    await click(m[0], m[1]); await page.waitForTimeout(250);
    const sel = await ev<any>(`() => window.__sketch.debug().selection`);
    if (!sel.ids.includes(id)) { say(`${label}: the arc was not selected (${JSON.stringify(sel)})`); return; }
    await page.keyboard.type(text); await page.waitForTimeout(100); await page.keyboard.press("Enter"); await page.waitForTimeout(250); if (text === "0" || text === "1000" || text === "200") await page.screenshot({ path: `/tmp/typed-${text}.png` });
    await page.waitForTimeout(100);
    const after = await def();
    const a2 = (after.arcs ?? []).find((q: any) => q.id === id)!, r2 = arcR(after, a2);
    const dims = after.constraints.filter((c: any) => c.parts.includes(id) && ["radius", "diameter", "length"].includes(c.kind));
    console.log(`type "${text}" on ${id}: radius ${r.toFixed(3)} -> ${r2.toFixed(3)}; dimension constraints on it: ${JSON.stringify(dims.map((c: any) => [c.kind, c.value]))}`);
    sketchOk(`type ${text}`, after);
    console.log("   notice:", JSON.stringify(await ev(`() => document.body.innerText.split('\\n').filter((t) => /must|cannot|hold|refus|more than|no room|too/i.test(t)).slice(0, 3)`)));
    if (0) console.log("   page says:", JSON.stringify(await ev(`() => [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && e.textContent && e.textContent.trim().length > 12 && getComputedStyle(e).position !== 'static' || (e.getAttribute && e.getAttribute('role') === 'status')).map((e) => e.textContent.trim().slice(0, 80)).slice(0, 4)`)));
    { const other = (after.arcs ?? []).find((q: any) => q.id !== id); if (other) { const n = problems.length; const m = await arcMid(after, other); if (problems.length > n) { console.log(`   (after typing ${text}: ${other.id} cannot be selected any more)`); } else console.log(`   (after typing ${text}: ${other.id} still selectable)`); } }
    if (expectR !== undefined && Math.abs(r2 - expectR) > 1e-3) say(`${label}: typed ${text}, the radius is ${r2}`);
    return after;
  }
  const first = (d.arcs ?? [])[0]?.id, second = (d.arcs ?? [])[1]?.id;
  if (first && process.env.TYPES) { for (const v of process.env.TYPES.split(",")) { await typeOn("v", first, v); } console.log("PROBLEMS:", problems.length); await close(); process.exit(0); }
  if (first) {
    await typeOn("radius 12", first, "12", 12);
    await typeOn("radius again 9 (a locked one is retyped)", first, "9", 9);
    await typeOn("zero", first, "0");
    await typeOn("negative", first, "-4");
    await typeOn("a huge number", first, "100000");
    await typeOn("decimals", first, "7.25", 7.25);
    d = await def(); { const a = d.arcs.find((q: any) => q.id === first), c = P(d, a.c), m = await arcMid(d, a), t = Math.atan2(m[1] - c.y, m[0] - c.x), r0 = arcR(d, a);
      const r = await drag(`the arc ${first} edge out after its radius is typed`, m, [m[0] + 4 * Math.cos(t), m[1] + 4 * Math.sin(t)]);
      const a2 = r.after.arcs.find((q: any) => q.id === first); if (a2 && Math.abs(arcR(r.after, a2) - r0) > 1e-3) say(`a drag of the edge changed a typed radius: ${r0} -> ${arcR(r.after, a2)}`); }
  }
  if (second) { await typeOn("second arc 6", second, "6", 6); await typeOn("second arc 40", second, "40", 40); }
  if (first) {     await typeOn("letters", first, "abc");     console.log("after letters: inputs", await ev(`() => [...document.querySelectorAll('input')].map((i) => i.value + '|' + (i === document.activeElement))`), "active", await ev(`() => document.activeElement?.tagName`));  }
  console.log("\nPROBLEMS:", problems.length); problems.forEach((x) => console.log("  ", x));
  console.log("errors", errors.slice(0, 3));
  await close();
} finally { await S.stop(); }
