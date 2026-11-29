// A dev check (not a test, `in_1444`): an alignment offer shows what is tied to what (its dashed line) also when applying it would move things (`in_1755`).
import { marksFor } from "../src/interaction/marks.ts";
import { settings } from "../src/settings.ts";
import { check, failureCount } from "./lib.ts";
const S: any = {
  points: [{ id: "P", x: 0, y: 0 }, { id: "Q", x: 20, y: 1 }],
  lines: [], circles: [], constraints: [],
};
const mm = 0.5, reach = settings.helpers.reachPx * mm;
const marks = marksFor(S, ["P"], { now: 0, reach, preview: () => [{ from: [0, 0], to: [0, 1], of: "P" }] });
const lv = marks.find((m) => m.relation === "horizontal" && m.parts.includes("Q"));
check("a level offer for two points is there", !!lv, marks.map((m) => m.id).join());
check("it would move something (so it has its arrows)", !!lv?.moves?.length);
check("and it still shows its dashed line through both points", !!lv?.align, JSON.stringify(lv?.align));
process.exit(failureCount() ? 1 : 0);
