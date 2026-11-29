// Moving bodies, the orb's ball, the "..." menu and files, undo and the step list, box select and Esc, in a real page: the rows of docs/rebuild/sketching_requirements.md that need the whole page.
// (The page checks `dev/*-browser.ts` drive the same scenes; each test here shares one page, opened and closed in the test.)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start, type Session } from "./harness.ts";

let session: Session;
before(async () => {
  session = await start();
});
after(async () => {
  await session.stop();
});

type P = Awaited<ReturnType<Session["open"]>>["page"];
/** run a function given as text in the page (as the dev checks do) */
const ev = <T>(page: P, src: string): Promise<T> =>
  page.evaluate((s: string) => new Function(`return (${s})`)()(), src) as Promise<T>;
const px = (page: P, x: number, y: number) => ev<[number, number]>(page, `() => window.__px([${x}, ${y}])`);
const p3 = (page: P, v: number[]) => ev<[number, number]>(page, `() => window.__proj3([${v}])`);
const click = async (page: P, x: number, y: number) => {
  const [a, b] = await px(page, x, y);
  await page.mouse.click(a, b);
  await page.waitForTimeout(120);
};
const settle = async (page: P) => {
  await ev(page, `() => window.__studio.settled()`);
  await page.waitForTimeout(400);
};
const BOX = `[{ id: "s1", kind: "sketchPolygon", params: { points: [[0, 0], [40, 0], [40, 25], [0, 25]] }, inputs: [] }, { id: "e1", kind: "extrude", params: { d: 10 }, inputs: ["s1"] }]`;
const makeBox = async (page: P, record = false) => {
  await ev(page, `() => { window.__studio.change(${BOX}); ${record ? 'window.__record("Extrude");' : ""} return 1; }`);
  await settle(page);
  await page.waitForTimeout(300);
};
const steps = (page: P) => ev<string[]>(page, `() => window.__studio.state().steps.map((x) => x.kind)`);
const notices = (page: P) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-notice]")].map((e) => e.textContent ?? ""));
const sel = (page: P) => ev<any>(page, `() => window.__bodies.debug().sel`);
const cam = (page: P) => page.evaluate(() => JSON.stringify((window as any).__cad.cam));
type Download = { saveAs(p: string): Promise<void>; suggestedFilename(): string };
type Waits = { waitForEvent(n: string): Promise<any> };

/** the body picked whole, the way a double click does it, and its orb up */
async function pickWhole(page: P, at: number[]) {
  const [x, y] = await p3(page, at);
  await page.mouse.click(x, y);
  await page.waitForTimeout(500);
  await page.mouse.click(x, y, { clickCount: 2 });
  await page.waitForTimeout(700);
}
const orb = (page: P) => ev<any>(page, `() => window.__orb()`);
const ballAt = async (page: P) => {
  const o = await orb(page), b = o.handles.find((h: any) => h.kind === "ball").points[0] as number[];
  return { world: b, screen: await p3(page, b) };
};

// ---------------------------------------------------------------- K15
test("[K15] a click inside a closed figure, with no tool, picks it and shows its extrude arrow on it; a click elsewhere puts it away", async () => {
  const { page, errors, close } = await session.open("");
  await ev(page, `() => window.__tool("rect")`);
  await page.waitForTimeout(900);
  await click(page, 0, 0);
  await click(page, 40, 25);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  assert.equal(await ev(page, `() => window.__sketch.tool()`), null, "no tool is on");
  assert.equal((await ev<any>(page, `() => window.__ext.debug().pull`)), null);
  const [cx, cy] = await px(page, 30, 5);
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(900);
  const pull = await ev<any>(page, `() => window.__ext.debug().pull`);
  assert.equal(pull?.mode, "extrude", "the click inside picked the figure");
  const b = pull.arrow.base as number[];
  assert.ok(b[0]! > 0 && b[0]! < 40 && b[1]! > 0 && b[1]! < 25, `the arrow stands on the figure: ${b}`);
  await page.mouse.click(1000, 600);
  await page.waitForTimeout(500);
  assert.equal(await ev(page, `() => window.__ext.debug().pull`), null, "a click elsewhere puts it away");
  assert.deepEqual(errors, []);
  await close();
});

test("[K15] the Extrude tool of the ring waits for a click inside a closed part of the drawing and picks that region", async () => {
  const { page, close } = await session.open("");
  await ev(page, `() => window.__tool("rect")`);
  await page.waitForTimeout(900);
  await click(page, 0, 0);
  await click(page, 40, 25);
  await ev(page, `() => window.__sketch.stop()`);
  await ev(page, `() => window.__startExtrude()`);
  assert.ok((await ev<any>(page, `() => window.__ext.debug()`)).armed, "the tool is on and waits");
  await click(page, 20, 12);
  await page.waitForTimeout(900);
  const d = await ev<any>(page, `() => window.__ext.debug()`);
  assert.ok(d.pull && d.pull.d === 0, "a click inside the rectangle picks it: the arrow stands on it");
  await close();
});

// ---------------------------------------------------------------- K18 K19
test("[K18 K19] a number typed in the step list makes a new recipe; undo and redo (Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y) go back and forward through it", async () => {
  const { page, errors, close } = await session.open("");
  await makeBox(page, true);
  await page.click("[data-more='button']");
  await page.waitForTimeout(150);
  await page.click("[data-item='history']");
  await page.waitForTimeout(250);
  const rows = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-step]")].filter((e) => e.offsetParent !== null).length);
  assert.equal(rows, 2, "the step list shows the sketch and the extrude");
  const dist = () => ev<number>(page, `() => window.__studio.state().steps.find((s) => s.id === "e1")?.params.d ?? -1`);
  assert.equal(await dist(), 10);
  await page.click("[data-number='e1:d']");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("20");
  await page.keyboard.press("Enter");
  await settle(page);
  assert.equal(await dist(), 20, "the number typed is the new recipe");
  const top = () => ev<number>(page, `() => { const m = window.__studio.state().meshes[0]; return m ? Math.max(...Array.from({ length: m.positions.length / 3 }, (_, i) => m.positions[3 * i + 2])) : 0; }`);
  assert.ok(Math.abs((await top()) - 20) < 1e-6, "and the engine made the body again");
  await page.keyboard.press("Control+z");
  await settle(page);
  assert.equal(await dist(), 10, "undo puts the number back");
  await page.keyboard.press("Control+z");
  await settle(page);
  assert.deepEqual(await steps(page), [], "undo again: the recipe before it");
  await page.keyboard.press("Control+Shift+z");
  await settle(page);
  assert.equal(await dist(), 10, "redo (Shift)");
  await page.keyboard.press("Control+y");
  await settle(page);
  assert.equal(await dist(), 20, "redo (Y) brings the number back");
  await page.keyboard.press("Control+z");
  await settle(page);
  await ev(page, `() => { window.__studio.change(${BOX.replace('d: 10', 'd: 7')}); window.__record("Extrude 7"); return 1; }`);
  await settle(page);
  await page.keyboard.press("Control+y");
  await settle(page);
  assert.equal(await dist(), 7, "a change after an undo drops the redo: Ctrl+Y finds nothing to redo");
  assert.deepEqual(errors, []);
  await close();
});

test("[K19] a step whose new number cannot be made is flagged with the reason and the rest passes through; undo puts it right", async () => {
  const { page, close } = await session.open("");
  await makeBox(page, true);
  await page.click("[data-more='button']");
  await page.waitForTimeout(150);
  await page.click("[data-item='history']");
  await page.waitForTimeout(250);
  await page.click("[data-number='e1:d']");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("0");
  await page.keyboard.press("Enter");
  await settle(page);
  const st = await ev<any>(page, `() => ({ problem: window.__studio.state().problem, e1: window.__studio.state().snapshot.find((s) => s.id === "e1")?.status, s1: window.__studio.state().snapshot.find((s) => s.id === "s1")?.status })`);
  assert.equal(st.e1.kind, "flagged");
  assert.match(st.problem, /distance is nothing/, "said in words");
  assert.equal(st.s1.kind, "ok", "the steps before it are fine");
  await page.keyboard.press("Control+z");
  await settle(page);
  const back = await ev<any>(page, `() => ({ problem: window.__studio.state().problem, d: window.__studio.state().steps.find((s) => s.id === "e1").params.d })`);
  assert.deepEqual(back, { problem: "", d: 10 }, "undo puts it right");
  await close();
});

// ---------------------------------------------------------------- K23
test("[K23] Sketch on a face turns the view straight to its plane, what is drawn lands on it, and an extrude from it is a boss (out) or a pocket (in)", async () => {
  const { page, errors, close } = await session.open("");
  await makeBox(page);
  const [fx, fy] = await p3(page, [20, 12, 10]);
  await page.mouse.click(fx, fy);
  await page.waitForTimeout(250);
  await ev(page, `() => window.__tool("sketch-face")`);
  await page.waitForTimeout(1000);
  assert.ok(await page.evaluate(() => (window as any).__cad.cam.ortho !== null), "the view is straight to the face");
  await ev(page, `() => window.__tool("rect")`);
  await page.waitForTimeout(900);
  await click(page, -8, -5);
  await click(page, 8, 5);
  await ev(page, `() => window.__sketch.stop()`);
  const sk = await ev<Record<string, { lines: unknown[] }>>(page, `() => window.__sketch.snapshot()`);
  const key = Object.keys(sk).find((k) => k.startsWith("face:"));
  assert.ok(key && sk[key]!.lines.length === 4, `the rectangle is on the face's plane: ${Object.keys(sk)}`);
  const pull = async (n: string) => {
    await ev(page, `() => window.__startExtrude()`);
    await click(page, 0, 0);
    await page.waitForTimeout(900);
    const num = await page.evaluate(() => {
      const e = [...document.querySelectorAll<HTMLElement>("[data-fact='d'] span")].find((s) => /^-?[\d.]+$/.test(s.textContent ?? ""))!;
      const r = e.getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    });
    await page.mouse.click(num[0]!, num[1]!);
    await page.keyboard.press("Control+a");
    await page.keyboard.type(n);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await settle(page);
  };
  const state = () => ev<{ steps: string[]; problem: string; top: number }>(page, `() => { const s = window.__studio.state(), m = s.meshes[0]; return { steps: s.steps.map((x) => x.kind), problem: s.problem, top: m ? Math.max(...Array.from({ length: m.positions.length / 3 }, (_, i) => m.positions[3 * i + 2])) : 0 }; }`);
  await pull("5");
  let s = await state();
  assert.deepEqual(s.steps, ["sketchPolygon", "extrude", "sketch", "extrude", "combine"]);
  assert.equal(s.problem, "");
  assert.ok(Math.abs(s.top - 15) < 1e-4, `a boss 5 high on top: ${s.top}`);
  await page.keyboard.press("Control+z");
  await settle(page);
  await pull("-3");
  s = await state();
  assert.equal(s.steps.at(-1), "combine");
  assert.equal(s.problem, "");
  assert.ok(Math.abs(s.top - 10) < 1e-4, `a pocket cut into the top: ${s.top}`);
  assert.deepEqual(errors, []);
  await close();
});

// ---------------------------------------------------------------- K26 K27
test("[K26] the '...' button opens a short list; a choice that cannot be made is dimmed with the reason in its tooltip; Esc closes it, and so does a click elsewhere", async () => {
  const { page, close } = await session.open("");
  const list = () => page.evaluate(() => (document.querySelector("[data-more='list']") as HTMLElement).style.display);
  const items = () =>
    page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-item]")].map((e) => ({ id: e.dataset.item!, dim: e.style.opacity === "0.4", title: e.title })));
  assert.notEqual(await list(), "flex");
  await page.click("[data-more='button']");
  await page.waitForTimeout(150);
  assert.equal(await list(), "flex", "a click on the button opens the list");
  const empty = await items();
  for (const id of ["new", "open", "save", "export:stl", "export:step"]) assert.ok(empty.some((i) => i.id === id), `${id} is in the list`);
  assert.deepEqual(empty.filter((i) => !i.dim).map((i) => i.id), ["open"], "nothing made yet: only Open can be chosen");
  for (const i of empty.filter((x) => x.dim)) assert.ok(i.title.length > 5, `${i.id} says why in its tooltip: "${i.title}"`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  assert.notEqual(await list(), "flex", "Esc closes it");
  await page.click("[data-more='button']");
  await page.waitForTimeout(150);
  await page.mouse.click(600, 400);
  await page.waitForTimeout(150);
  assert.notEqual(await list(), "flex", "a click elsewhere closes it");
  await makeBox(page, true);
  await page.click("[data-more='button']");
  await page.waitForTimeout(150);
  assert.ok((await items()).every((i) => !i.dim), "with a body made every choice can be made");
  await close();
});

test("[K27] Save gives model.cad (the document's text with the drawings and the planes), Export gives an STL of the body (to print) and a STEP file (to another CAD program)", async () => {
  const { page, errors, close } = await session.open("");
  const dir = mkdtempSync(join(tmpdir(), "cad-moving-"));
  await makeBox(page, true);
  const choose = async (id: string) => {
    await page.click("[data-more='button']");
    await page.waitForTimeout(150);
    await page.click(`[data-item='${id}']`);
  };
  const w = page as unknown as Waits;
  let [dl] = (await Promise.all([w.waitForEvent("download"), choose("save")])) as [Download, unknown];
  await dl.saveAs(join(dir, "model.cad"));
  const text = readFileSync(join(dir, "model.cad"), "utf8");
  assert.equal(dl.suggestedFilename(), "model.cad");
  assert.ok(text.startsWith('{"format":"cad-document"') && text.includes('"id":"e1"') && text.includes('"drawings"') && text.includes('"faces"'), text.slice(0, 80));
  [dl] = (await Promise.all([w.waitForEvent("download"), choose("export:stl")])) as [Download, unknown];
  await dl.saveAs(join(dir, "m.stl"));
  const stl = readFileSync(join(dir, "m.stl"));
  assert.equal(stl.length, 84 + 50 * 12, "a box: 12 triangles");
  assert.equal(stl.readUInt32LE(80), 12);
  [dl] = (await Promise.all([w.waitForEvent("download"), choose("export:step")])) as [Download, unknown];
  await dl.saveAs(join(dir, "m.step"));
  assert.ok(readFileSync(join(dir, "m.step"), "utf8").startsWith("ISO-10303"));
  assert.deepEqual(errors, []);
  await close();
});

test("[K27] New clears everything and undo brings it back; Open reads a saved file back; a file that is not one is said in words and nothing changes", async () => {
  const { page, close } = await session.open("");
  const dir = mkdtempSync(join(tmpdir(), "cad-moving-"));
  const w = page as unknown as Waits;
  await makeBox(page, true);
  const choose = async (id: string) => {
    await page.click("[data-more='button']");
    await page.waitForTimeout(150);
    await page.click(`[data-item='${id}']`);
  };
  const [dl] = (await Promise.all([w.waitForEvent("download"), choose("save")])) as [Download, unknown];
  await dl.saveAs(join(dir, "model.cad"));
  const count = () => ev<{ steps: number; meshes: number; problem: string }>(page, `() => { const s = window.__studio.state(); return { steps: s.steps.length, meshes: s.meshes.length, problem: s.problem }; }`);
  await choose("new");
  await settle(page);
  assert.deepEqual(await count(), { steps: 0, meshes: 0, problem: "" }, "New: nothing is left");
  await page.keyboard.press("Control+z");
  await settle(page);
  assert.deepEqual(await count(), { steps: 2, meshes: 1, problem: "" }, "undo brings it back");
  await choose("new");
  await settle(page);
  const open = async (file: string) => {
    await page.click("[data-more='button']");
    await page.waitForTimeout(150);
    const [fc] = await Promise.all([w.waitForEvent("filechooser"), page.click("[data-item='open']")]);
    await fc.setFiles(file);
  };
  await open(join(dir, "model.cad"));
  await settle(page);
  assert.deepEqual(await count(), { steps: 2, meshes: 1, problem: "" }, "Open: the same recipe makes the body again");
  writeFileSync(join(dir, "not-a-model.cad"), "hello");
  await open(join(dir, "not-a-model.cad"));
  await page.waitForTimeout(500);
  const msg = await page.evaluate(() => [...document.querySelectorAll("div")].map((d) => d.textContent ?? "").find((t) => /not-a-model/.test(t) && t.length < 200) ?? "");
  assert.match(msg, /not a document/, "said in words");
  assert.equal((await count()).steps, 2, "nothing changed");
  await close();
});

// ---------------------------------------------------------------- K39 K68 K74 the body carried, the ball
test("[K39] a press on a body picked whole, and a drag, moves it freely across the view, and it is one move step when let go", async () => {
  const { page, errors, close } = await session.open("");
  await makeBox(page);
  await pickWhole(page, [32, 6, 10]);
  assert.ok(await ev(page, `() => window.__bmove.debug()`), "the body is picked whole: its orb is up");
  const before = (await ev<any>(page, `() => window.__bmove.debug()`)).now.origin as number[];
  // the ball pressed once: free move (the ball is lit)
  const ball = await ballAt(page);
  await page.mouse.click(ball.screen[0], ball.screen[1]);
  await page.waitForTimeout(600);
  assert.equal((await orb(page)).free, true, "free move");
  const [x, y] = await p3(page, [32, 6, 10]);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 70, y + 10, { steps: 8 });
  await page.mouse.move(x + 90, y + 25, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const now = (await ev<any>(page, `() => window.__bmove.debug()`)).now.origin as number[];
  assert.ok(Math.hypot(now[0]! - before[0]!, now[1]! - before[1]!, now[2]! - before[2]!) > 3, `the body was carried: ${before} -> ${now}`);
  assert.equal((await steps(page)).length, 2, "nothing is made while it is carried");
  await page.mouse.click(700, 560, { button: "right" });
  await settle(page);
  assert.deepEqual(await steps(page), ["sketchPolygon", "extrude", "move"], "one step when let go");
  assert.deepEqual(errors, []);
  await close();
});

test("[K68] a press on the orb's ball that goes nowhere goes free move (teal), then orient (blue), then normal again; in normal a drag on the body does not carry it", async () => {
  const { page, close } = await session.open("");
  await makeBox(page);
  await pickWhole(page, [32, 6, 10]);
  const modes = async () => { const o = await orb(page); return [o.free, o.orient]; };
  assert.deepEqual(await modes(), [false, false], "normal");
  const press = async () => {
    const b = await ballAt(page);
    await page.mouse.click(b.screen[0], b.screen[1]);
    await page.waitForTimeout(600);
  };
  await press();
  assert.deepEqual(await modes(), [true, false], "free move");
  await press();
  assert.deepEqual(await modes(), [false, true], "orient");
  await press();
  assert.deepEqual(await modes(), [false, false], "normal again");
  const before = (await ev<any>(page, `() => window.__bmove.debug()`)).now.origin as number[];
  const [x, y] = await p3(page, [32, 6, 10]);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 30, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const after = (await ev<any>(page, `() => window.__bmove.debug()`))?.now.origin as number[] | undefined;
  assert.deepEqual(after ?? before, before, "in normal only the arrows and rings move the body");
  await close();
});

test("[K74] free move shows the pan arrows over the ball; a click in orient mode on a corner puts the orb there and leaves the pick as it was", async () => {
  const { page, close } = await session.open("");
  await makeBox(page);
  await pickWhole(page, [32, 6, 10]);
  const badge = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-badge='move4']")].some((e) => e.style.display !== "none"));
  assert.equal(await badge(), false, "normal: no pan arrows");
  let b = await ballAt(page);
  await page.mouse.click(b.screen[0], b.screen[1]);
  await page.waitForTimeout(600);
  assert.equal(await badge(), true, "free move: the pan arrows are over the ball");
  b = await ballAt(page);
  await page.mouse.click(b.screen[0], b.screen[1]);
  await page.waitForTimeout(600);
  assert.equal((await orb(page)).orient, true);
  assert.equal(await badge(), false, "orient: no pan arrows");
  const pick = JSON.stringify((await sel(page)).whole);
  const [cx, cy] = await p3(page, [40, 25, 10]);
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(600);
  const at = (await ballAt(page)).world;
  assert.ok(Math.hypot(at[0]! - 40, at[1]! - 25, at[2]! - 10) < 0.5, `the orb is at the corner: ${at}`);
  assert.equal(JSON.stringify((await sel(page)).whole), pick, "the pick is as it was");
  assert.equal((await steps(page)).length, 2, "the body did not move");
  await close();
});

// ---------------------------------------------------------------- K52 K60 K53 box select
const SLAB = `[{ id: "s1", kind: "sketchPolygon", params: { points: [[-20, -10], [20, -10], [20, 10], [-20, 10]] }, inputs: [] }, { id: "e1", kind: "extrude", params: { d: 20 }, inputs: ["s1"] }]`;
const slab = async (page: P) => {
  await ev(page, `() => { window.__studio.change(${SLAB}); return 1; }`);
  await settle(page);
  await page.waitForTimeout(300);
};
const topCorners = async (page: P) => {
  const ps = await Promise.all([[-20, -10, 20], [20, -10, 20], [20, 10, 20], [-20, 10, 20]].map((q) => p3(page, q)));
  const xs = ps.map((q) => q[0]), ys = ps.map((q) => q[1]);
  return { x0: Math.min(...xs) - 12, y0: Math.min(...ys) - 12, x1: Math.max(...xs) + 12, y1: Math.max(...ys) + 12 };
};
const clear = async (page: P) => {
  await page.mouse.click(1000, 600);
  await page.waitForTimeout(400);
};

test("[K52] from the ring's Select section the next drag draws a dashed teal box and picks what is wholly in it: edges first, a body gone over whole is picked whole", async () => {
  const { page, errors, close } = await session.open("");
  await slab(page);
  const t = await topCorners(page);
  await ev(page, `() => { window.__box.arm(); return 1; }`);
  await page.mouse.move(t.x0, t.y0);
  await page.mouse.down();
  await page.mouse.move((t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2, { steps: 4 });
  const dashed = await page.evaluate(() => {
    const e = [...document.querySelectorAll<HTMLElement>("div")].find((d) => d.style.display === "block" && d.style.border.includes("dashed"));
    return e ? e.style.border : null;
  });
  assert.ok(dashed, "a dashed box is drawn while dragging");
  assert.match(dashed!, /26, 184, 179|#1ab8b3/i, `and it is teal: ${dashed}`);
  await page.mouse.move(t.x1, t.y1, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  let s = await sel(page);
  assert.equal(s?.edges.length, 4, "the four edges of the top face (edges first)");
  assert.equal(s.faces.length, 0);
  await clear(page);
  await ev(page, `() => { window.__box.arm(); return 1; }`);
  await page.mouse.move(40, 40);
  await page.mouse.down();
  await page.mouse.move(1050, 660, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  s = await sel(page);
  assert.equal(s?.whole.length, 1, "a box over the whole body picks it whole");
  await clear(page);
  // a small box on the middle of the top face: no edge or corner is in it, so the face whose middle is in it
  const [mx, my] = await p3(page, [0, 0, 20]);
  await ev(page, `() => { window.__box.arm(); return 1; }`);
  await page.mouse.move(mx - 15, my - 15);
  await page.mouse.down();
  await page.mouse.move(mx + 15, my + 15, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  s = await sel(page);
  assert.equal(s?.faces.length, 1, "a face whose middle is in the box");
  assert.equal(s.edges.length, 0);
  assert.deepEqual(errors, []);
  await close();
});

test("[K52] a box picks the parts of a drawing wholly in it, on any plane", async () => {
  const { page, close } = await session.open("");
  const sk = (cs: [number, number][]) => ({ arcs: [], circles: cs.map((_, i) => ({ c: `P${i + 1}`, id: `K${i + 1}`, r: 4 })), constraints: [], lines: [], points: cs.map(([x, y], i) => ({ id: `P${i + 1}`, x, y })) });
  await ev(page, `() => { window.__restore({ sketches: ${JSON.stringify({ "world:2": sk([[0, 0], [14, 0], [60, 40]]) })}, steps: [], faces: new Map() }); return 1; }`);
  await page.waitForTimeout(900);
  const [ax, ay] = await p3(page, [-8, -8, 0]), [bx, by] = await p3(page, [22, 8, 0]);
  await ev(page, `() => { window.__box.arm(); return 1; }`);
  await page.mouse.move(Math.min(ax, bx) - 45, Math.min(ay, by) - 45);
  await page.mouse.down();
  await page.mouse.move(Math.max(ax, bx) + 45, Math.max(ay, by) + 45, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const s = await ev<any>(page, `() => window.__selection.get()`);
  assert.equal(s?.kind, "sketch");
  assert.equal(s.ids.length, 2, "the two circles in the box, not the third");
  await close();
});

test("[K52] All faces / edges / corners take every one of the body and say how many", async () => {
  const { page, close } = await session.open("");
  await slab(page);
  for (const [part, n, words] of [["faces", 6, "6 faces selected"], ["edges", 12, "12 edges selected"], ["vertices", 8, "8 corners selected"]] as const) {
    await ev(page, `() => { window.__bodies.selectAll(${JSON.stringify(part)}); return 1; }`);
    await page.waitForTimeout(500);
    const s = await sel(page);
    assert.equal(s[part].length, n, part);
    assert.ok((await notices(page)).some((t) => t.includes(words)), `it says "${words}": ${JSON.stringify(await notices(page))}`);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await clear(page);
  }
  await close();
});

test("[K60] both mouse buttons down and dragged draw a box with nothing armed and do not turn the view; a right drag alone turns it", async () => {
  const { page, close } = await session.open("");
  await slab(page);
  const t = await topCorners(page), c0 = await cam(page);
  await page.mouse.move(t.x0, t.y0);
  await page.mouse.down();
  await page.mouse.down({ button: "right" });
  await page.mouse.move(t.x1, t.y1, { steps: 6 });
  await page.mouse.up({ button: "right" });
  await page.mouse.up();
  await page.waitForTimeout(500);
  assert.equal((await sel(page))?.edges.length, 4, "the box took the four edges");
  assert.equal(await cam(page), c0, "and the view did not turn");
  await clear(page);
  await page.mouse.move(900, 500);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(800, 480, { steps: 6 });
  await page.mouse.up({ button: "right" });
  await page.waitForTimeout(300);
  assert.notEqual(await cam(page), c0, "a right drag alone turns the view");
  await close();
});

test("[K53] Esc lets go one step at a time, the nearest first: a box waited for before the selection", async () => {
  const { page, close } = await session.open("");
  await slab(page);
  const [fx, fy] = await p3(page, [12, 4, 20]);
  await page.mouse.click(fx, fy);
  await page.waitForTimeout(600);
  assert.equal((await sel(page))?.faces.length, 1, "a face is picked");
  await ev(page, `() => { window.__box.arm(); return 1; }`);
  assert.equal(await ev(page, `() => window.__box.armed()`), true);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  assert.equal(await ev(page, `() => window.__box.armed()`), false, "the first Esc puts the box away");
  assert.ok(await sel(page), "and the pick is still there");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  if (await sel(page)) {
    await page.keyboard.press("Escape"); // (an arrow that was shown goes first, `K53`: its draft, then the pick)
    await page.waitForTimeout(200);
  }
  assert.equal(await sel(page), null, "then the selection");
  await close();
});

// ---------------------------------------------------------------- K78
test("[K78] no step is made on a picture that is not yet of the steps before it: a move cannot begin while the last change is being made, and the next move takes the body that move made", async () => {
  const { page, errors, close } = await session.open("");
  await ev(page, `() => { window.__restore({ sketches: {}, steps: ${BOX}, faces: new Map() }); return 1; }`);
  await settle(page);
  await page.waitForTimeout(500);
  const move = (cur: string) =>
    ev<boolean>(page, `() => { const ok = window.__bmove.start(${JSON.stringify(cur)}, []); if (!ok) return false; const t = window.__bmove.target().frame; window.__bmove.set({ ...t, origin: [t.origin[0], t.origin[1] + 5, t.origin[2]] }); window.__bmove.commit(); return true; }`);
  assert.equal(await move("e1"), true, "a move begins when nothing is being made");
  assert.equal(await move("e1"), false, "a second move cannot begin at once");
  assert.ok((await notices(page)).some((t) => t.includes("Still making the last change")), "and it says so");
  await settle(page);
  assert.equal(await ev(page, `() => window.__studio.state().current`), "m1", "the body is the first move's");
  assert.equal(await move("m1"), true, "then the next move begins");
  await settle(page);
  const inputs = await ev<string[][]>(page, `() => window.__studio.state().steps.filter((s) => s.kind === "move").map((s) => s.inputs)`);
  assert.deepEqual(inputs, [["e1"], ["m1"]], "the second takes the first's body");
  assert.deepEqual(errors, []);
  await close();
});
