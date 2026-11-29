// scaffolding: build sketches the way a user would, select every part of each, and flag odd marks (an offer that repeats a locked mark, two marks on one spot, an offer of a part's own ends, errors)
import type { V2 } from "../../src/geometry/vec.ts";
import { S, dir, evalIn, pxIn, clickIn } from "../page-lib.ts";
import { writeFileSync } from "node:fs";
const flagged: string[] = [];
try {
  const { page, errors, close } = await S.open("?boxes=3");
  const ev = evalIn(page), px = pxIn(ev), click = clickIn(page, px, 120);
  const def = () => ev<any>(`() => window.__sketch.debug().sketches[0]?.[1] ?? null`);
  const stop = () => ev(`() => window.__sketch.stop()`);
  const tool = async (t: string) => { await stop(); await ev(`() => window.__tool(${JSON.stringify(t)})`); };
  const marks = () => ev<any[]>(`() => [...document.querySelectorAll("[data-mark]")].map((b) => { const r = b.getBoundingClientRect(), c = b.querySelector("[data-fact],[data-bar]"); return { state: b.dataset.mark, id: c?.dataset.fact ?? c?.dataset.bar ?? "", title: c?.title ?? b.textContent, x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; })`);
  const reset = async () => { await ev(`() => window.__sketch.clear?.()`); };
  async function inspect(name: string, pairs = false) {
    await stop();
    const d = await def();
    const P = (id: string) => d.points.find((q: any) => q.id === id);
    const spots: [string, V2][] = [];
    for (const l of d.lines) { const a = P(l.a), b = P(l.b); spots.push([l.id, [(a.x * 0.6 + b.x * 0.4), (a.y * 0.6 + b.y * 0.4)]]); }
    for (const c of d.circles) { const o = P(c.c); spots.push([c.id, [o.x + c.r * Math.cos(0.7), o.y + c.r * Math.sin(0.7)]]); }
    for (const a of d.arcs ?? []) {
      const c = P(a.c), p = P(a.a), q = P(a.b), r = Math.hypot(p.x - c.x, p.y - c.y), a0 = Math.atan2(p.y - c.y, p.x - c.x), sw = ((Math.atan2(q.y - c.y, q.x - c.x) - a0) + 2 * Math.PI) % (2 * Math.PI);
      spots.push([a.id, [c.x + r * Math.cos(a0 + sw / 2), c.y + r * Math.sin(a0 + sw / 2)]]);
    }
    for (const p of d.points) spots.push([p.id, [p.x, p.y]]);
    for (const [id, at] of spots) {
      await click(at[0], at[1]); await page.waitForTimeout(150);
      const sel = await ev<any>(`() => window.__sketch.debug().selection ?? null`);
      const m = await marks();
      const locked = m.filter((q) => q.state === "locked"), offers = m.filter((q) => q.state === "offer");
      const key = (q: any) => q.title.replace(/ \(click to.*$/, "");
      const note: string[] = [];
      for (const o of offers) if (locked.some((l) => key(l) === key(o))) note.push(`offer repeats a locked mark: ${key(o)}`);
      for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) if (Math.hypot(m[i].x - m[j].x, m[i].y - m[j].y) < 14) note.push(`marks on one spot: ${key(m[i])} / ${key(m[j])}`);
      const scopeIds = new Set<string>(sel?.ids ?? []);
      for (const sid of sel?.ids ?? []) { const l = d.lines.find((q: any) => q.id === sid), c = [...d.circles, ...(d.arcs ?? [])].find((q: any) => q.id === sid); if (l) { scopeIds.add(l.a); scopeIds.add(l.b); } if (c) { scopeIds.add(c.c); if (c.a) { scopeIds.add(c.a); scopeIds.add(c.b); } } }
      const known = new Set([...d.points, ...d.lines, ...d.circles, ...(d.arcs ?? [])].map((q: any) => q.id));
      for (const o of offers) { const ps = (/^near:[A-Za-z]+:([^:]+)/.exec(o.id)?.[1] ?? "").split(",").filter(Boolean); if (ps.some((x) => !known.has(x))) note.push(`offer names a part that is not there: ${o.id}`); if (ps.length && ps.every((x) => !scopeIds.has(x))) note.push(`offer is not about the selection: ${o.id}`); }
      console.log(`[${name}] ${id}: sel=${JSON.stringify(sel)} locked=${locked.length} offers=${offers.length} ${m.map((q) => q.state[0] + ":" + key(q).slice(0, 30)).join(" | ")}${note.length ? "  <<< " + note.join("; ") : ""}`);
      if (note.length) flagged.push(`${name} ${id}: ${note.join("; ")}`);
      await stop();
    }
    // pairs of parts (shift-click): the marks of two selected, and no errors
    const big = pairs ? spots.filter(([id]) => !/^P/.test(id) && !/_cut/.test(id)) : [];
    let e0 = errors.length;
    for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) {
      await click(big[i]![1][0], big[i]![1][1]); await page.keyboard.down("Shift"); await click(big[j]![1][0], big[j]![1][1]); await page.keyboard.up("Shift"); await page.waitForTimeout(120);
      const m = await marks(), key = (q: any) => q.title.replace(/ \(click to.*$/, "");
      const locked = m.filter((q) => q.state === "locked"), offers = m.filter((q) => q.state === "offer");
      const note: string[] = [];
      for (const o of offers) if (locked.some((l) => key(l) === key(o))) note.push(`offer repeats a locked mark: ${key(o)}`);
      for (let a = 0; a < m.length; a++) for (let b = a + 1; b < m.length; b++) if (Math.hypot(m[a].x - m[b].x, m[a].y - m[b].y) < 14) note.push(`marks on one spot: ${key(m[a])} / ${key(m[b])}`);
      if (errors.length > e0) { note.push("page error: " + errors.slice(e0).join(" | ").slice(0, 200)); e0 = errors.length; }
      if (note.length) { console.log(`[${name}] pair ${big[i]![0]}+${big[j]![0]} <<< ${note.join("; ")}`); flagged.push(`${name} pair ${big[i]![0]}+${big[j]![0]}: ${note.join("; ")}`); }
      await stop();
    }
    writeFileSync(`${dir}/flow-${name}.png`, await page.screenshot());
  }
  const circle = async (c: V2, e: V2) => { await tool("circle"); await click(...c); await click(...e); await stop(); };
  const line = async (a: V2, b: V2) => { await tool("line"); await click(...a); await click(...b); await stop(); };

  // 1 a rectangle
  await tool("rect"); await page.waitForTimeout(900); await click(-80, -15); await click(-50, 5); await stop();
  await inspect("rect");
  // 2 two circles, trimmed inside
  await circle([-20, 0], [-8, 0]); await circle([-8, 3], [2, 3]);
  await tool("trim"); await click(-18, 3); await stop(); // (the second circle's left side, inside the first)
  await inspect("circles-trim");
  // 3 a line across a circle, trimmed inside the circle
  await circle([30, 0], [42, 0]); await line([15, 5], [50, 5]);
  await tool("trim"); await click(30, 5); await stop();
  await inspect("line-circle-trim");
  // 4 an arc by the arc tool, then a line from its end, then a circle over a line's end
  await tool("arc"); await click(-40, -25); await click(-30, -20); await click(-25, -28); await stop();
  await inspect("arc");
  await line([-25, -28], [-5, -26]); await tool("circle"); await click(-5, -26); await click(2, -26); await stop();
  await inspect("arc-line-circle");
  await tool("trim"); await click(-1, -22); await stop();
  await inspect("after-trim-2", true);
  // 5 undo the trim, redo; delete a part: nothing stale
  await ev(`() => window.__studio && 0`);
  await page.keyboard.press("Control+z"); await page.waitForTimeout(300);
  await inspect("undo");
  await page.keyboard.press("Control+Shift+z"); await page.waitForTimeout(300);
  await inspect("redo");
  const dd = await def(); const first = dd.lines[0];
  if (first) { const a = dd.points.find((q: any) => q.id === first.a), b = dd.points.find((q: any) => q.id === first.b); await stop(); await click((a.x + b.x) / 2, (a.y + b.y) / 2); await page.keyboard.press("Delete"); await page.waitForTimeout(300); }
  await inspect("after-delete");
  { const d = await def(), seen = new Map<string, string>(); for (const c of d.constraints) { const k = c.kind + ":" + [...c.parts].sort().join(","); if (seen.has(k)) { console.log("DUPLICATE constraint", c.id, "repeats", seen.get(k), k); flagged.push("duplicate constraint " + k); } else seen.set(k, c.id); }
    const ids = new Set([...d.points, ...d.lines, ...d.circles, ...(d.arcs ?? [])].map((q: any) => q.id)); for (const c of d.constraints) if (c.parts.some((x: string) => !ids.has(x))) { console.log("STALE constraint", c.id, c.parts); flagged.push("stale constraint " + c.id); } }
  console.log("circles:", JSON.stringify((await def()).circles), "arcs:", JSON.stringify((await def()).arcs));
  console.log("\nFLAGGED:", flagged.length); flagged.forEach((f) => console.log("  ", f));
  console.log("errors", errors);
  await close();
} finally { await S.stop(); }
