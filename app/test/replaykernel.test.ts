// `in_2093`, `in_2100` (model_48): the same file opened in the page made another model than in a test: the page's kernel is on a thread of its own and had no answer yet, so a relation to an edge of the body
// (`r_013`, command 12: the centre of a circle 15 from the top edge) found no edge and was left unsolved, and the moves after it carried that on. A project whose steps read the body is made again by the kernel's own
// thread (`kernel.replay`), where the answers are at hand: it opens as the model that was made, whatever the page's kernel has answered by then.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import type { Kernel, KernelResult } from "../src/compiler/kernel/adapter.ts";
import { compile } from "../src/compiler/compile.ts";
import { replayText } from "../src/kernel-replay.ts";
import { goToCursor, needsKernelReplay, openReplayed, openSession, run, saveText, scene, settleSession, toggleInserting, undoUser, redoUser } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";

await kernel.init();
const text = readFileSync(new URL("./fixtures/relation-to-body-edge-in_2091.cad.json", import.meta.url), "utf8");
const NOTHING: KernelResult = { ops: [], finalId: null, volume: null, bbox: null, mesh: null, faces: null, edges: null, vertices: null, totalMs: 0 };
/** a page's kernel the moment a file is opened: it has answered nothing yet; its thread's replay is the real kernel's */
const cold: Kernel = { ...kernel, lagging: true, evaluate: () => NOTHING, replay: async (t) => replayText(kernel, t) };
const centre = (s: Session) => (scene(s).parts["d/e_012.c"] as unknown as { at: number[] }).at[2]!;
const value = (r: unknown) => (r as { value: Session }).value;

test("made in the page's way, with no answer yet, the file opens as another model (what the fault was)", () => {
  assert.ok(Math.abs(centre(value(openSession(cold, text))) - 14.03) < 1e-6, "the relation was left unsolved: the centre stands 8.7 mm too high");
});

test("a file that reads the body is made again by the kernel's thread and opens as the model that was made", async () => {
  assert.ok(needsKernelReplay(cold, text));
  const made = await cold.replay!(text);
  assert.ok(made.ok);
  const s = value(openReplayed(cold, text, made.ok ? made.snapshots : []));
  assert.ok(s.outcome, "the session has the outcome of its scene (the page reads it)");
  assert.ok(Math.abs(centre(s) - 5.3) < 1e-6, "the relation is solved against the body");
  const o = compile(scene(s), kernel); // (the scene opened, made by the kernel with its answer)
  assert.ok(Math.abs(o.kernel!.volume! - 3900.954) < 0.01);
  assert.match(o.errors["s_029"] ?? "", /not a face of the body any more/);
});

test("the scenes after each command are the ones a kernel that answers at once makes", async () => {
  const made = await cold.replay!(text);
  const s = value(openReplayed(cold, text, made.ok ? made.snapshots : []));
  const warm = value(openSession(kernel, text));
  const own = (sc: { parts: Record<string, { origin: string; ref?: string }> }) => JSON.stringify(Object.values(sc.parts).filter((p) => p.origin !== "body").sort((a, b) => ((a.ref ?? "") < (b.ref ?? "") ? -1 : 1)));
  assert.equal(s.history.snapshots.length, warm.history.snapshots.length);
  s.history.snapshots.forEach((sc, i) => assert.equal(own(sc), own(warm.history.snapshots[i]!), `after command ${i}`));
});

test("undo and redo go on from the opened history", async () => {
  const made = await cold.replay!(text);
  let s = value(openReplayed(kernel, text, made.ok ? made.snapshots : []));
  const at = s.history.cursor;
  s = undoUser(s);
  assert.equal(s.history.cursor, at - 1);
  s = redoUser(s);
  assert.equal(s.history.cursor, at);
});

test("a file that does not read the body is opened where it is, as before", () => {
  assert.equal(needsKernelReplay(cold, '{"format":"cad-project","version":1,"base":{},"commands":[],"cursor":0}'), false);
  assert.equal(needsKernelReplay(kernel, text), false, "a kernel that answers at once has no replay to ask for");
});

test("a file that is not a project is refused as it is here", async () => {
  const made = await cold.replay!("not json");
  assert.ok(!made.ok && made.file);
});

test("going to a step as old as the first ones of a long history has a session with its outcome (the page stopped on it)", () => {
  const g = goToCursor(value(openSession(cold, text)), 8);
  assert.ok(g.outcome, "a scene made whole is the one the compiler made, not a copy of it");
  assert.equal(g.history.cursor, 8);
});

test("steps made again over a change in the middle that read the body are asked of the kernel's thread, and its scenes are taken in", async () => {
  const made = await cold.replay!(text);
  let s = value(openReplayed(cold, text, made.ok ? made.snapshots : []));
  s = toggleInserting(goToCursor(s, 8));
  type Cmd = { type: string; part?: { kind: string; ref: string; at: number[] }; commands?: Cmd[] };
  const flat = (cs: Cmd[]): Cmd[] => cs.flatMap((c) => (c.commands ? flat(c.commands) : [c]));
  const corner = flat(JSON.parse(text).commands as Cmd[]).find((c) => c.type === "addPart" && c.part?.kind === "corner")!.part!;
  s = run(s, { type: "movePart", ref: corner.ref as never, to: [corner.at[0]! + 1e-4, corner.at[1]!, corner.at[2]!] });
  assert.ok(s.history.unsettled, "the steps after the change read the body: they were made again here");
  const sent = saveText(s);
  const again = await cold.replay!(sent);
  const t = settleSession(s, sent, again.ok ? again.snapshots : []);
  assert.ok(t && !t.history.unsettled, "the thread's scenes are in");
  assert.equal(t!.history.cursor, s.history.cursor);
  assert.ok(t!.history.inserting, "it is still inserting");
  assert.ok(t!.outcome, "and has the outcome of its scene");
  assert.equal(settleSession(undoUser(s), sent, again.ok ? again.snapshots : []), null, "a history changed meanwhile is left as it is");
});
