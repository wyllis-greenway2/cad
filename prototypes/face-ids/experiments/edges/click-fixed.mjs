// harness.clickEdge, but picking with the fixed engine
import * as E from "./engine-fixed.mjs";
import { edgeInfo } from "../../harness.mjs";
export function clickEdge(model, pred) {
  const hits = [];
  for (const [b, body] of Object.entries(model.bodies)) for (const le of E.logicalEdges(body)) if (pred(edgeInfo(le.es), le)) hits.push({ b, le });
  if (hits.length !== 1) throw new Error("click hit " + hits.length);
  return JSON.parse(JSON.stringify(E.pickEdge(model, hits[0].b, hits[0].le)));
}
