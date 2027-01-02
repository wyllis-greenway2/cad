// Check B of docs/video_to_cad_plan.md: a recipe read from a scan's video (`fixtures/video-*.json`, written by app/scancad/cad.py on the rig's parts) made a row of Make CAD (`compiler/video.ts`), put into
// history and built by the real kernel. A test: run only when a testing session asks for it.
// Run: node prototypes/mesh-cad/check-video.ts
// The mesh of each case is the recipe's own skin, standing in for the scan.
import { readFileSync } from "node:fs";
import { kernel } from "../../app/src/compiler/kernel/index.ts";
import { createSession, scene, run, undoUser } from "../../app/src/interaction/session.ts";
import type { Session } from "../../app/src/interaction/session.ts";
import { importAny, IMPORT_DEFAULTS } from "../../app/src/interaction/importfile.ts";
import { exportFile } from "../../app/src/interaction/exportfile.ts";
import { meshOfStep } from "../../app/src/interaction/meshcadtarget.ts";
import { commandsOf } from "../../app/src/meshcad/interaction/history.ts";
import { videoPlan } from "../../app/src/meshcad/compiler/video.ts";
import { prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { tessellate, volumeOfMesh } from "../../app/src/meshcad/compiler/tessellate.ts";
import { DEFAULT_KNOBS, type Mesh, type Recipe, type VideoFile, type V3 } from "../../app/src/meshcad/compiler/types.ts";
import { stlBytes } from "./stl.ts";

await kernel.init();

let failed = 0;
const say = (good: boolean, what: string): void => { if (!good) failed++; console.log(`${good ? "ok  " : "FAIL"} ${what}`); };
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body");
const place = { sheet: 1, k: 1, move: (p: V3): V3 => p };
const fixture = (name: string): VideoFile => JSON.parse(readFileSync(new URL(`./fixtures/video-${name}.json`, import.meta.url), "utf8")) as VideoFile;
const grown = (m: Mesh, k: number): Mesh => ({ vertices: Array.from(m.vertices, (x) => x * k), triangles: m.triangles });

for (const name of ["block", "bracket", "shaft", "nut"]) {
  const given = fixture(name).plans[0]!;
  const imported = await importAny(createSession(kernel), `${name}.stl`, stlBytes(tessellate(given.recipe as Recipe, 0.1)), { ...IMPORT_DEFAULTS, as: "mesh", place: "floor" });
  if (!imported.ok) { say(false, `${name}: import: ${imported.error}`); continue; }
  const s1 = imported.session, step = scene(s1).steps[0]!, mesh = meshOfStep(step)!;
  const plan = videoPlan(given, mesh, prepared(mesh), place, DEFAULT_KNOBS);
  if (typeof plan === "string" || !plan.recipe) { say(false, `${name}: no row (${String(plan)})`); continue; }
  const made = commandsOf(scene(s1), plan.recipe, { replace: step.id, name });
  if ("error" in made) { say(false, `${name}: commands: ${made.error}`); continue; }
  const s2 = run(s1, made.command), b = bodies(s2), got = b[0]?.volume ?? NaN, want = Math.abs(volumeOfMesh(tessellate(plan.recipe, 0.02)));
  say(b.length === 1 && Math.abs(got / want - 1) < 0.01 && !Object.keys(s2.outcome.errors).length, `${name}: ${b.length} body, volume ${got.toFixed(1)}, recipe ${want.toFixed(1)}`);
  const file = await exportFile(s2, kernel, "step"), text = file.ok ? new TextDecoder().decode(file.bytes) : "";
  const faces = text.split("ADVANCED_FACE").length - 1;
  say(faces > 0 && faces < 200 && /PLANE\(|CYLINDRICAL_SURFACE/.test(text), `${name}: STEP of ${faces} exact faces`);
  const back = undoUser(s2);
  say(scene(back).steps.length === 1 && !scene(back).steps[0]!.suppressed && bodies(back).length === bodies(s1).length, `${name}: one Undo brings the mesh back`);
  const large = grown(mesh, 1.1);
  say(videoPlan(given, large, prepared(large), place, DEFAULT_KNOBS) === "apart", `${name}: no row beside a mesh 10 % larger`);
}

// an outline that crosses itself gives no row
const bow: Recipe = { kind: "prism", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, slabs: [{ z0: 0, z1: 5, regions: [{ outer: { start: [0, 0], sides: [{ kind: "line", to: [10, 10] }, { kind: "line", to: [10, 0] }, { kind: "line", to: [0, 10] }, { kind: "line", to: [0, 0] }] }, holes: [] }] }] };
const box = tessellate({ ...bow, slabs: [{ z0: 0, z1: 5, regions: [{ outer: { start: [0, 0], sides: [{ kind: "line", to: [10, 0] }, { kind: "line", to: [10, 10] }, { kind: "line", to: [0, 10] }, { kind: "line", to: [0, 0] }] }, holes: [] }] }] });
const crossed = videoPlan({ recipe: bow, misfit: { model_to_seen: 1, seen_to_model: 1 }, fits: true, notes: [] }, box, prepared(box), place, DEFAULT_KNOBS);
say(typeof crossed === "string", `a crossing outline gives no row (${String(crossed)})`);

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
