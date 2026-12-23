// A hollow whose wall cannot be made says so, and an outward wall with a face open ends flush with that face (`dec_hollow`, `in_2321`, `in_2326`). The file is the human's `model_65` (a cylinder with two flats, a filleted rim, a hole and a D pocket, hollowed open at the top).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, run } from "../src/interaction/session.ts";

await kernel.init();
type Sess = ReturnType<typeof run>;
const open = () => (openSession(kernel, readFileSync(new URL("./fixtures/hollow-thin-in_2297.cad.json", import.meta.url), "utf8")) as unknown as { value: Sess }).value;
const withWall = (thickness: number): Sess => run(open(), { type: "setStepParams", id: "s_017", params: { thickness } } as never);
const volume = (s: Sess): number => s.outcome.kernel?.volume ?? 0;

test("[in_2321] a wall too thick for the body is refused with a message that says so, not passed on as the body unchanged", () => {
  const whole = volume(withWall(3.8)); // a wall that can be made: a hollow smaller than the body
  const bodyAlone = 7699.9; // the body before the hollow
  assert.ok(whole > 1000 && whole < bodyAlone - 100, `3.8 mm: ${whole}`);
  for (const th of [4, 6.2]) {
    // (a History edit that makes the hollow impossible is refused and keeps the old size, `solid-4`: the message is the session's, not a step error, and the body is the one before the edit)
    const s = withWall(th);
    assert.ok(s.message && /could not be made at this thickness/.test(s.message), `${th} mm: ${s.message}`);
    assert.equal(volume(s), volume(open()), `${th} mm: the old body is kept`);
  }
});

test("[in_2326] an outward wall with the top face open is made, and its top ends flush with that face", () => {
  const s = withWall(-2.3);
  assert.deepEqual(s.outcome.errors, {});
  const body = s.outcome.kernel?.bodies?.[0];
  assert.ok(body, "a body");
  assert.ok(Math.abs(body.max[2] - 20) < 1e-3, `top at ${body.max[2]}, the open face is at 20`);
  assert.ok(Math.abs(body.min[2] - -2.3) < 1e-3, `bottom at ${body.min[2]}, one wall below the old bottom`);
  assert.ok(body.min[0] < 10.43 - 2.2 && body.max[0] > 35.43 + 2.2, `grown a wall each side in x: ${body.min[0]} to ${body.max[0]}`);
  assert.ok(volume(s) > 1000 && volume(s) < 7699.9, `volume ${volume(s)} is the wall alone, less than the body's`);
});
