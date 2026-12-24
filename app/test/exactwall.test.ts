// A figure snapped to the cut face's wall edge and turned about the centre line leaves no skin and is not an invalid body (`in_2245`, after `in_2238` to `in_2243`): the cut face of a cylinder is the kernel's own section, so its wall edge lies on the wall to the last digit.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";

await kernel.init();
// the file: a cylinder (radius 16.46751, 31.7 long, on its axis at x 26.04, y 23.27), the sheet that cuts it at y 23.27, the centre line `e_008.s0`, and a rectangle `e_009` whose outer side is the wall's own edge on the cut face
const text = readFileSync(new URL("./fixtures/cut-wall-rectangle-in_2245.cad.json", import.meta.url), "utf8");
const R = 16.46751, inner = 35.7 - 26.04, height = 5.75, length = 31.7;
const volumeOf = (s: Session): number => Object.values(scene(s).parts).reduce((t, p) => t + (p.kind === "body" ? (p.volume ?? 0) : 0), 0);

test("the figure on the wall edge closes and turns through the quarter, half, three quarters and whole turn, a valid body each time", () => {
  const s = (openSession(kernel, text) as unknown as { value: Session }).value;
  const sc = scene(s);
  const face = Object.values(sc.parts).find((p) => p.kind === "face" && p.origin === "drawn" && /^d\/loop@e_009\.s1\+e_009\.s2\+e_009\.s3\+/.test(p.ref))?.ref;
  assert.ok(face, "the figure closes on the wall edge of the cut face");
  const st = startOp(sc, [face, "d/e_008.s0"] as never, "revolve");
  assert.ok(st.ok);
  const ring = Math.PI * (R * R - inner * inner) * height; // the whole turn's groove
  for (const turns of [90, 180, 270, 360]) {
    const q = runOp(s, { ...(st as { op: object }).op, value: turns, auto: false } as never) as { session?: Session };
    assert.ok(q.session, `${turns}`);
    assert.equal(q.session.message ?? "", "", `${turns}: no refusal`);
    // the turn is cut out of the cylinder, and no skin of the wall is left behind (a hair of 1e-5 mm would show in the fourth decimal)
    assert.ok(Math.abs(volumeOf(q.session) - (Math.PI * R * R * length - ring * turns / 360)) < 2e-3, `${turns}: volume ${volumeOf(q.session)}`);
  }
});

test("a revolve about a line a few ten millionths off the wall's axis leaves no skin of the wall (`in_2250`)", () => {
  // the axis of this file's revolve was snapped to the middle of a face of the mesh: x 25.5300002 for a wall about 25.53
  const s = (openSession(kernel, readFileSync(new URL("./fixtures/axis-near-wall-in_2250.cad.json", import.meta.url), "utf8")) as unknown as { value: Session }).value;
  assert.deepEqual(s.outcome.errors, {});
  const faces = ((s.outcome as unknown as { kernel: { faces: { type?: string; convex?: boolean }[] } }).kernel.faces);
  assert.equal(faces.filter((f) => f.type === "cyl" && f.convex === false).length, 0, "no hollow wall face, which is the skin");
  const R = 16.435343014369977, r = 36.68 - 25.53;
  assert.ok(Math.abs(volumeOf(s) - (Math.PI * R * R * 23.3 - Math.PI * (R * R - r * r) * 3.76)) < 1e-4);
});
