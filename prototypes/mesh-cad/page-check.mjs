// A page check of Make CAD (`app/src/meshcad/`, `dec_mesh_to_cad`): one run, against a dev server that is already up.
//
//   (in app/)  npx vite --port 5231 --strictPort
//   URL=http://localhost:5231/ node prototypes/mesh-cad/page-check.mjs
//
// What it does, as a person would but for the two places marked (the selection and the ring's choice go through `window.__cad`, by the same intents a click and a ring pick make):
//   1. a noisy cylinder (an STL of a scan's roughness: it comes in as a mesh body) and a plate with four holes (an exact STL: a faceted solid) are each dropped on the page and imported;
//   2. the body is selected, Make CAD is chosen (`runAction mesh:cad`), the plans are waited for, the window and the view are photographed;
//   3. Make CAD is pressed: the history must now hold a sketch plane and a revolve (the cylinder) or an extrude (the plate), and the import must be suppressed; one Undo must bring the import back;
//   4. Repair mesh is chosen on the exact plate: its bar must open (that tool is not to be broken by this one).
//   5. a scan with CAD read from its video (the server's answer stood in for): the video's row comes first and Make CAD adds an extrude, Undo brings the mesh back; with the server answering 404 the
//      window is as for any mesh.
// Pictures go to OUT (default: the session's scratch folder). Exit code 1 when a check fails.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { tessellate } from "../../app/src/meshcad/compiler/tessellate.ts";
import { CORPUS } from "./corpus.ts";
import { noisy } from "./noise.ts";
import { stlBytes } from "./stl.ts";

const { chromium } = createRequire(import.meta.url)("playwright");
const URL_ = process.env.URL ?? "http://localhost:5231/";
const OUT = process.env.OUT ?? "/tmp/claude-0/s/727084007704/scratchpad/shots/";
mkdirSync(OUT, { recursive: true });

const part = (name) => { const p = CORPUS.find((x) => x.name === name); if (!p) throw new Error(`no part ${name} in the corpus`); return p; };
const FILES = {
  cylinder: { name: "noisy-cylinder.stl", bytes: stlBytes(noisy(part("cylinder").mesh(), { grain: 0.03, lumps: 0.05, seed: 3 })), wants: "revolve" },
  plate: { name: "plate-4-holes.stl", bytes: stlBytes(part("plate-4-holes").mesh()), wants: "extrude" },
};

const failures = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failures.push(what); };

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
const log = [];
page.on("console", (m) => { if (m.type() === "error") log.push(`[console] ${m.text().slice(0, 300)}`); });
page.on("pageerror", (e) => log.push(`[pageerror] ${String(e).slice(0, 300)}`));

const ev = (f, a) => page.evaluate(f, a);
const steps = () => ev(() => window.__cad.state.session.history.scene.steps.map((s) => ({ id: s.id, type: s.type, suppressed: !!s.suppressed, mesh: !!s.params.mesh, restore: !!s.params.restore })));
const message = () => ev(() => window.__cad.state.session.message);
const shot = (name) => page.screenshot({ path: `${OUT}${name}.png` });
const until = async (what, f, a, ms = 90000) => { try { await page.waitForFunction(f, a, { timeout: ms }); return true; } catch { check(false, `timed out waiting for ${what}`); return false; } };

/** A fresh page: the app up, what stands over it at a first visit put away. */
async function fresh() {
  await page.goto(URL_);
  await page.waitForFunction(() => !!window.__cad?.state, null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(200); }
}

/** A file dropped on the page and taken in through the import question as it stands; the answer is the import step's id, or null. */
async function importFile(file) {
  const before = (await steps()).length;
  await ev(({ name, bytes }) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(bytes)], name));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
  }, { name: file.name, bytes: [...file.bytes] });
  // the import question: its own button, else Enter
  await page.waitForTimeout(1500);
  const button = page.locator("button", { hasText: /^Import$/ }).first();
  if (await button.isVisible().catch(() => false)) await button.click(); else await page.keyboard.press("Enter");
  if (!(await until(`the import of ${file.name}`, (n) => window.__cad.state.session.history.scene.steps.length > n, before))) { await shot(`import-stuck-${file.name}`); return null; }
  const made = (await steps()).at(-1);
  check(made.type === "importMesh", `${file.name} came in as an import step (${made.id}, ${made.mesh ? "a mesh body" : "a faceted solid"})`);
  // (the kernel builds the body in its own thread)
  await until(`the body of ${made.id}`, (id) => Object.values(window.__cad.state.session.history.scene.parts).some((p) => p.kind === "body" && (p.id === `x_${id}` || String(p.id).startsWith(`x_${id}.`))), made.id);
  await page.waitForTimeout(800);
  return made.id;
}
const selectBodyOf = (id) => ev((id) => {
  const body = Object.values(window.__cad.state.session.history.scene.parts).find((p) => p.kind === "body" && (p.id === `x_${id}` || String(p.id).startsWith(`x_${id}.`)));
  if (body) window.__cad.select([body.ref]);
  return body?.ref ?? null;
}, id);

async function makeCad(key) {
  const file = FILES[key];
  await fresh();
  const id = await importFile(file);
  if (!id) return;
  check(!!(await selectBodyOf(id)), `${key}: the imported body is selected`);
  await page.waitForTimeout(300);
  await ev(() => window.__cad.dispatch({ type: "runAction", id: "mesh:cad" })); // (what the ring's item does)
  if (!(await until(`${key}: the plans`, () => document.querySelectorAll("[data-plan]").length > 0, null, 180000))) { await shot(`${key}-no-plans`); console.log("   message:", await message()); return; }
  await page.waitForTimeout(1200); // (the preview drawn)
  const rows = await ev(() => [...document.querySelectorAll("[data-plan]")].map((r) => ({ level: r.dataset.level, on: r.getAttribute("aria-checked"), words: r.innerText.replace(/\n+/g, " | ") })));
  console.log(`   ${key}: plans offered:`); for (const r of rows) console.log(`     ${r.on === "true" ? "(x)" : "( )"} ${r.words}`);
  check(rows.length >= 1 && rows.at(-1).level === "4", `${key}: the last row is "Stays a mesh"`);
  check(rows[0].level !== "4", `${key}: a plan better than "Stays a mesh" is offered first`);
  await shot(`${key}-1-plans`);
  // Show mesh: the import's own bodies back in view over the preview
  await page.locator('input[data-knob="mesh"]').check().catch(() => {});
  await page.waitForTimeout(600);
  await shot(`${key}-2-show-mesh`);
  await page.locator('input[data-knob="mesh"]').uncheck().catch(() => {});
  const before = await steps(), cursor = await ev(() => window.__cad.state.session.history.cursor);
  const make = page.locator('button[data-act="make"]');
  check(await make.isEnabled().catch(() => false), `${key}: Make CAD can be pressed`);
  await make.click().catch(() => {});
  await page.waitForTimeout(1500);
  const after = await steps(), added = after.filter((s) => !before.some((b) => b.id === s.id));
  console.log(`   ${key}: steps added: ${added.map((s) => `${s.id}:${s.type}`).join(", ") || "none"}; message: ${await message()}`);
  const planes = await ev(() => Object.values(window.__cad.state.session.history.scene.parts).filter((p) => p.kind === "plane" && p.origin === "drawn").length);
  const exactFaces = after.find((s) => s.id === id)?.restore; // (the "exact faces" kind changes the import itself instead of adding steps)
  if (exactFaces) check(true, `${key}: made as exact faces (the import step itself is now exact)`);
  else {
    check(added.some((s) => s.type === file.wants), `${key}: the history has a ${file.wants} step`);
    check(planes >= 1, `${key}: a sketch plane was drawn (${planes})`);
    check(after.find((s) => s.id === id)?.suppressed === true, `${key}: the import is suppressed`);
  }
  check((await ev(() => window.__cad.state.session.history.cursor)) === cursor + 1, `${key}: it is one command of the history`);
  check((await ev(() => document.querySelectorAll("[data-plan]").length > 0 && !!document.querySelector("[data-plan]").offsetParent)) === false, `${key}: the window closed`);
  await page.waitForTimeout(6000); // (the kernel builds the part)
  await shot(`${key}-3-made`);
  console.log(`   ${key}: after the kernel: ${await message()}`);
  await ev(() => window.__cad.dispatch({ type: "undo" }));
  await page.waitForTimeout(1500);
  const undone = await steps();
  check(undone.length === before.length && undone.find((s) => s.id === id)?.suppressed === false && !undone.find((s) => s.id === id)?.restore === !before.find((s) => s.id === id)?.restore, `${key}: one Undo brings the mesh back`);
  await page.waitForTimeout(2500);
  await shot(`${key}-4-undone`);
}

/** A scan whose video gave a recipe (check C of docs/video_to_cad_plan.md). The server is stood in for; the step is told which scan it is by hand. */
async function videoRows(found) {
  const word = found ? "video" : "video 404";
  await fresh();
  const given = JSON.parse(readFileSync(new URL("./fixtures/video-block.json", import.meta.url), "utf8"));
  await page.unroute("**/__scan/cad**");
  await page.route("**/__scan/cad**", (route) => (found ? route.fulfill({ json: given }) : route.fulfill({ status: 404, body: "no CAD" })));
  const id = await importFile({ name: "scan.stl", bytes: stlBytes(tessellate(given.plans[0].recipe, 0.1)) });
  if (!id) return;
  await ev((id) => { window.__cad.state.session.history.scene.steps.find((s) => s.id === id).params.videoScan = "20270101-000000"; }, id);
  await selectBodyOf(id);
  await page.waitForTimeout(300);
  await ev(() => window.__cad.dispatch({ type: "runAction", id: "mesh:cad" }));
  if (!(await until(`${word}: the plans`, () => document.querySelectorAll("[data-plan]").length > 0, null, 180000))) return;
  await page.waitForTimeout(2000);
  const first = await ev(() => document.querySelector("[data-plan]").innerText);
  await shot(`${found ? "video" : "video-404"}-plans`);
  check(/From the video/.test(first) === found, `${word}: the first row is ${found ? "" : "not "}the video's`);
  if (!found) return;
  const before = await steps();
  await page.locator('button[data-act="make"]').click().catch(() => {});
  await page.waitForTimeout(1500);
  const added = (await steps()).filter((s) => !before.some((b) => b.id === s.id));
  check(added.some((s) => s.type === "extrude"), `${word}: the history has an extrude step`);
  await ev(() => window.__cad.dispatch({ type: "undo" }));
  await page.waitForTimeout(1500);
  check((await steps()).length === before.length, `${word}: one Undo brings the mesh back`);
}

async function repairStillOpens() {
  await fresh();
  const id = await importFile(FILES.plate);
  if (!id) return;
  await selectBodyOf(id);
  await page.waitForTimeout(300);
  await ev(() => window.__cad.dispatch({ type: "runAction", id: "mesh:repair" }));
  // its bar: the floating pill with Before and After (`ui/doctorbar.ts`); a mesh with nothing to restore says so instead
  const up = await page.waitForFunction(() => [...document.querySelectorAll("button, span, div")].some((e) => /^(Before|After)$/.test((e.textContent ?? "").trim()) && e.offsetParent), null, { timeout: 60000 }).then(() => true, () => false);
  const said = await message();
  await shot("repair-bar");
  check(up || /No curves to restore/.test(said ?? ""), `Repair mesh still answers (${up ? "its bar is open" : `said: ${said}`})`);
  await page.keyboard.press("Escape");
}

try {
  await makeCad("cylinder");
  await makeCad("plate");
  await videoRows(true);
  await videoRows(false);
  await repairStillOpens();
} catch (e) { check(false, `the script stopped: ${String(e).slice(0, 300)}`); await shot("stopped").catch(() => {}); }
if (log.length) { console.log("page errors:"); for (const l of [...new Set(log)].slice(0, 20)) console.log("  " + l); }
await browser.close();
console.log(failures.length ? `\n${failures.length} FAILED` : "\nall passed");
process.exit(failures.length ? 1 : 0);
