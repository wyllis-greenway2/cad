// The ordered pick list (`interaction/picklist.ts`): pure, no page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { add, begin, current, next, ready, say, type ListNeed, type Taken } from "../src/interaction/picklist.ts";

const region = (ref: string): Taken => ({ kind: "region", ref }),
  line = (ref: string): Taken => ({ kind: "line", ref });
const sweep: ListNeed[] = [
  { pick: "region", ask: "Pick the shape to carry" },
  { pick: "line", ask: "Pick the lines of the path", many: true },
];
const loft: ListNeed[] = [{ pick: "region", ask: "Pick the shapes, in order", many: true, min: 2 }];
const revolve: ListNeed[] = [
  { pick: "region", ask: "Pick the shape to turn" },
  { pick: "line", ask: "Pick a line as the axis (or use the orb)", optional: true },
];

test("[K95] the pick list takes picks in the order of the needs, and says when it may be made", () => {
  // a need that takes one moves on at once; one that takes many stays until it has its least and is told it is done
  let l = begin(sweep);
  assert.equal(ready(l), false);
  const r = add(l, line("a"));
  assert.ok("why" in r, "a line before the shape is not what is asked");
  l = (add(l, region("r1")) as { list: typeof l }).list;
  assert.equal(current(l)?.pick, "line");
  l = (add(l, line("a")) as { list: typeof l }).list;
  l = (add(l, line("b")) as { list: typeof l }).list;
  assert.equal(current(l)?.pick, "line", "a need that takes many stays");
  assert.equal(ready(l), true);
  assert.ok("why" in add(l, line("a")), "the same pick twice is said");
  assert.equal(current((next(l) as { list: typeof l }).list), null);
  // a least
  let f = begin(loft);
  f = (add(f, region("r1")) as { list: typeof f }).list;
  assert.equal(ready(f), false, "two shapes at least");
  const early = next(f);
  assert.ok("why" in early && /1 of at least 2/.test(early.why));
  f = (add(f, region("r2")) as { list: typeof f }).list;
  assert.equal(ready(f), true);
  // an optional need: the first is enough, and a pick of its kind is still taken after
  let v = begin(revolve, [region("r1")]);
  assert.equal(ready(v), true, "the orb is the axis when no line is picked");
  v = (add(v, line("axis")) as { list: typeof v }).list;
  assert.deepEqual(v.picks[1]!.map((p) => p.ref), ["axis"]);
  // what was selected when the tool was armed fills the first need it fits
  const pre = begin(sweep, [region("r9"), line("p1"), line("p2")]);
  assert.deepEqual(pre.picks.map((ps) => ps.length), [1, 2]);
  // a pick that is a whole body stands in for a need that says so
  const whole = begin([{ pick: "face", ask: "Pick faces", many: true, orWhole: true }]);
  assert.ok("list" in add(whole, { kind: "body", ref: "b" }));
  assert.ok("why" in add(begin(loft), { kind: "body", ref: "b" }));
  // the sentence
  assert.match(say(begin(loft), "Loft"), /^Loft: Pick the shapes, in order \(0 of at least 2; Enter when done\)$/);
  const done = (next(begin(revolve, [region("r1")])) as { list: ReturnType<typeof begin> }).list;
  assert.equal(say(done, "Revolve"), "Revolve: ready", "an optional need the person says is done");
});
