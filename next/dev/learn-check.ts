// A dev check (not a test, `in_1444`) that the guide stays in step with the app (`dec_learn_guide`): every lesson waits for an action that exists, every observed action can be seen by `observe`, every real part a lesson points at is still in the code under the name
// it is pointed at by, every ring item a demonstration shows is in the real ring, every demonstration draws without a broken number, and the order of teaching hands out the lessons as written.
//   node --experimental-strip-types dev/learn-check.ts
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ACTIONS, NOTHING, observe, type ActionId, type Facts } from "../src/learn/facts.ts";
import { MOUSE, type Lesson } from "../src/learn/lessons.ts";
import { did, fresh, known, load, pick, save, setMark, skip, teachable } from "../src/learn/progress.ts";
import { drawDemo } from "../src/ui/demodraw.ts";
import { menuItems } from "../src/interaction/menuitems.ts";
import { moreItems } from "../src/interaction/moremenu.ts";
import { toolOf } from "../src/interaction/toolspec.ts";
import { check, failureCount } from "./lib.ts";

const src = fileURLToPath(new URL("../src/", import.meta.url));
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(dir + e.name + "/") : e.name.endsWith(".ts") ? [dir + e.name] : []));
const code = files(src).map((f) => readFileSync(f, "utf8")).join("\n");

// ---- lessons and actions ----
const ids = MOUSE.map((l) => l.id);
check("lesson ids are unique", new Set(ids).size === ids.length);
for (const l of MOUSE) {
  check(`${l.id}: waits for known actions`, l.done.length > 0 && l.done.every((a) => a in ACTIONS), l.done.join(", "));
  check(`${l.id}: its prerequisites come earlier`, (l.after ?? []).every((a) => ids.indexOf(a) >= 0 && ids.indexOf(a) < ids.indexOf(l.id)));
  check(`${l.id}: has words`, l.title.length > 0 && l.say.length > 0);
}
const used = new Set<string>(MOUSE.flatMap((l) => l.done));
for (const a of Object.keys(ACTIONS)) check(`action ${a} is waited for by a lesson`, used.has(a));

// ---- every observed action is seen when the page changes the way it says ----
const f = (o: Partial<Facts>): Facts => ({ ...NOTHING, ...o });
const witnesses: Partial<Record<ActionId, [Facts, Facts]>> = {
  "ring.open": [f({}), f({ ring: { open: true, level: "root" } })],
  "ring.sketch": [f({ ring: { open: true, level: "root" } }), f({ ring: { open: true, level: "group:sketch" } })],
  "tool.circle": [f({}), f({ tool: "circle" })],
  "circle.drawn": [f({}), f({ circles: 1 })],
  "face.circle": [f({}), f({ circles: 1, faceCircles: 1 })],
  "region.picked": [f({}), f({ region: true })],
  "extrude.made": [f({}), f({ steps: [{ id: "e", kind: "extrude" }] })],
  "extrude.face": [f({ faceCircles: 1 }), f({ faceCircles: 1, steps: [{ id: "e", kind: "extrude" }] })],
  "face.pulled": [f({}), f({ steps: [{ id: "p", kind: "push" }] })],
  "rim.rounded": [f({}), f({ steps: [{ id: "r", kind: "round", mode: "fillet" }] })],
  "face.sketch": [f({}), f({ facePlanes: 1 })],
  "history.open": [f({}), f({ history: true })],
  "body.picked": [f({}), f({ pick: { whole: true, faces: 0, edges: 0 } })],
  "body.moved": [f({}), f({ steps: [{ id: "m", kind: "move" }] })],
  "body.turned": [f({}), f({ steps: [{ id: "t", kind: "turn" }] })],
};
for (const [a, how] of Object.entries(ACTIONS)) {
  if (how.how !== "observed") continue;
  const w = witnesses[a as ActionId];
  check(`observed ${a} has a witness here`, !!w);
  if (w) check(`observe sees ${a}`, observe(w[0], w[1]).includes(a as ActionId));
}
check("the first picture says nothing (a model that is opened is not something done)", observe(null, f({ circles: 3, history: true })).length === 0);

// ---- real parts the lessons point at ----
const ring = menuItems(false),
  ringIds = new Set(ring.flatMap((i) => [i.id, ...(i.children?.map((c) => c.id) ?? [])]));
const selectors: Record<string, string> = {
  '[data-more="list"] [data-item="history"]': 'data-item',
  '[data-more="button"]': 'dataset.more = "button"',
  ".cadbtn": "cadbtn",
  "[data-step] [data-number]": "dataset.number",
};
for (const l of MOUSE)
  for (const t of l.target ?? []) {
    if ("ringItem" in t) check(`${l.id}: ring item ${t.ringItem} is in the ring`, ringIds.has(t.ringItem));
    if ("dom" in t) for (const s of t.dom) check(`${l.id}: ${s} is in the page's code`, code.includes(selectors[s] ?? "\u0000"), selectors[s] ? "" : "no marker known for this selector: add it to the check");
    if ("stepNumber" in t) check(`${l.id}: the step list marks its steps and numbers`, code.includes("dataset.step") && code.includes("dataset.number"));
  }
check("the ring's buttons carry data-menu-item (what the guide pulses)", code.includes("dataset.menuItem"));
check("the circle tool is a tool of the registry", toolOf("circle") !== undefined);
check("the More menu lists Learn mode", moreItems({ hasModel: false, hasBody: false, history: false, learn: false }).some((i) => i.id === "learn"));

// ---- the demonstrations: the ring they show is the real ring, and every picture draws ----
const ringOf = (level: string) => (level === "root" ? ring : (ring.find((i) => i.id === level)?.children ?? []));
for (const l of MOUSE) {
  const s = l.demo.scene;
  if (s.kind === "ring") check(`${l.id}: the ring level ${s.level} has ${s.pick ?? "(no pick)"}`, ringOf(s.level).length > 0 && (!s.pick || ringOf(s.level).some((i) => i.id === s.pick)));
  let broken = "";
  for (let k = 0; k < 40; k++) {
    const svg = drawDemo({ ring: ringOf }, l.demo, k * 90);
    if (!svg.length || /NaN|undefined|Infinity/.test(svg)) broken = `at ${k * 90} ms`;
  }
  check(`${l.id}: the demonstration draws`, broken === "", broken);
}

// ---- the order of teaching ----
let p = fresh();
const on = (x: Partial<Facts> = {}) => f(x);
check("a new person is first told how to rotate", pick(p, MOUSE, on())?.id === "orbit");
p = did(p, MOUSE, "view.orbit");
check("then to pan", pick(p, MOUSE, on())?.id === "pan");
p = skip(p, "pan");
check("a lesson put away with the x is passed over", pick(p, MOUSE, on())?.id === "zoom");
check("nothing is said in the middle of a tool", pick(p, MOUSE, on({ tool: "circle" }))?.id === "drawCircle");
p = did(p, MOUSE, "circle.drawn");
check("a circle drawn first means the plane, ring, pencil and circle button are known", ["plane", "ring", "sketch", "circleTool", "drawCircle"].every((i) => p.learned.includes(i)));
check("a lesson that needs a body waits for one", pick(p, MOUSE, on({ circles: 1 }))?.id !== "diameter");
check("the redo lesson waits for the undo lesson", pick(p, MOUSE, on({ steps: [{ id: "a", kind: "sketch" }] }))?.id !== "redo");
const learnedAll = MOUSE.reduce((q, l) => ({ ...q, learned: [...q.learned, l.id] }), fresh());
p = known(fresh(), MOUSE, on({ history: true }));
check("a history that is open already is known", p.learned.includes("history"));
p = setMark(learnedAll, MOUSE, 2);
check("the bar dragged to 2 leaves two learned, in order", p.learned.length === 2 && p.learned[0] === "orbit" && p.learned[1] === "pan");
check("the bar dragged to the left end forgets everything", setMark(learnedAll, MOUSE, 0).learned.length === 0);
check("the bar dragged to the right end learns all that can be taught", setMark(fresh(), MOUSE, 999).learned.length === teachable(MOUSE).length);
const round = load(save({ ...fresh(), env: "mouse", learned: ["orbit"], tag: { x: 3, y: 4 } }));
check("the record survives the storage", round.env === "mouse" && round.learned[0] === "orbit" && round.tag?.x === 3);
check("a broken record is a new one", load("{nope").learned.length === 0);
const missing: Lesson[] = MOUSE.filter((l) => l.missing);
console.log(`  (not taught yet, the page lacks what they need: ${missing.map((l) => l.id).join(", ") || "none"})`);
console.log(failureCount() ? `${failureCount()} failed` : "all ok");
process.exit(failureCount() ? 1 : 0);
