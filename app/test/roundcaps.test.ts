// What can be rounded or bevelled on an edge (`operation/roundcaps.ts`, `dec_edge_round_description`).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { roundCapabilities, roundNeighbour, meetsSmoothly } from "../src/operation/roundcaps.ts";
import type { Part } from "../src/operation/part.ts";

await kernel.init();
const open = (f: string) => (openSession(kernel, readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8")) as unknown as { value: Session }).value;

// a post (radius 12.5) cut flat on one side (`in_2254`, the human's model_61): the chord the flat cut makes across the top has the post's wall at both its ends, but it runs through the inside of the post and is no side of the wall
test("a chord cut across a post is an edge with a corner: it can be rounded or bevelled, and the wall is not its neighbour (`in_2254`)", () => {
  const sc = scene(open("chord-cut-post-in_2254.cad.json"));
  const chords = (Object.values(sc.parts) as Part[]).filter((p): p is Extract<Part, { kind: "line" }> => {
    if (p.kind !== "line" || p.origin !== "body" || p.circle || p.mid) return false;
    const [a, b] = [sc.parts[p.a] as unknown as { at: number[] }, sc.parts[p.b] as unknown as { at: number[] }];
    return Math.abs(a.at[0]! - 34.94) < 1e-3 && Math.abs(b.at[0]! - 34.94) < 1e-3 && Math.abs(a.at[2]! - b.at[2]!) < 1e-3 && Math.abs(a.at[1]! - b.at[1]!) > 1;
  });
  assert.equal(chords.length, 2, "the chord at the top of the cut and the one at its foot");
  for (const c of chords) {
    assert.equal(roundNeighbour(sc, c.ref), null, "no round face has the chord as a side");
    assert.equal(meetsSmoothly(sc, c.ref), false);
    const r = roundCapabilities(sc, [c.ref]);
    assert.ok(r.ok, r.ok ? "" : r.why);
  }
});

test("an edge where a fillet's round leaves a flat face without a corner is still refused (the round is its neighbour)", () => {
  const sc = scene(open("block-fillet-in_405.cad.json"));
  const seam = (Object.values(sc.parts) as Part[]).find((p) => p.kind === "line" && p.origin === "body" && !p.circle && !p.mid && meetsSmoothly(sc, p.ref));
  assert.ok(seam, "a smooth seam is found");
  assert.equal(roundCapabilities(sc, [seam!.ref]).ok, false);
});
