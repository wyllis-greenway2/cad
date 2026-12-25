// Whether compiling a scene reads nothing that an earlier compile of it made (`interaction/session.ts`, `throughAnswered`): the kernel's answers about several through cuts may then be written in with one
// derive. A list of what is known to be so, not of what is not: anything this does not know (a new kind of step, number, record or mark) is answered no, and the answers are written one at a time.
// One thing of the body is read even here, by the kernel's graph: a drawn corner on a rim of the body is put on it (`graph.ts`, `ontoRim`). `history.amendAtOnce` sees to that by comparing the parts. Pure.
import type { Scene, Step } from "./scene.ts";
import type { Ref } from "../shared/ref.ts";
import type { Part } from "./part.ts";
import { holeOfStep, screwOfStep } from "./fasteners.ts";

/** What a scene may hold: no relations, and no record of any other kind (gears, projections, texts, repeats, parameters, mates' bodies, ...). */
const SCENE = new Set(["parts", "relations", "steps", "counter", "names", "sketchNames", "sketchCount", "cutOf", "cutReach"]);
/** The numbers of a step that say nothing of the body: a straight extrusion or a revolve of drawn figures. */
const PARAMS = new Set(["label", "depth", "mode", "holes", "also", "alsoDepth", "both", "angle", "advance", "ax", "ay", "az", "dx", "dy", "dz", "through"]);

/** A drawn part that stays where it is drawn: on a world plane, or on a plane of the drawing's own that is on no face of a body and is no cross section. */
function ownPart(s: Scene, p: Part): boolean {
  if (p.origin === "world" || p.origin === "body") return true;
  if (p.origin !== "drawn") return false;
  if (p.kind === "plane") return !p.onBody && p.face === undefined && p.faceCuts === undefined && p.body === undefined && p.from === undefined && !p.section && !p.cut;
  if (p.kind !== "corner" && p.kind !== "line" && p.kind !== "circle" && p.kind !== "face") return false;
  if ((p.kind === "line" || p.kind === "circle") && p.reference) return false;
  const plane = p.plane ? s.parts[p.plane] : undefined;
  return plane?.kind === "plane" && plane.origin !== "body";
}

function ownStep(s: Scene, st: Step): boolean {
  if (st.type !== "extrude" && st.type !== "revolve") return false;
  if (!Object.keys(st.params).every((k) => PARAMS.has(k)) || holeOfStep(st) || screwOfStep(st)) return false;
  if (JSON.stringify(st).includes("b/")) return false; // (an edge or a face of a body named anywhere in it)
  return st.parts.every((r: Ref) => { const p = s.parts[r]; return !!p && p.origin === "drawn" && !!p.plane; });
}

export const standsAlone = (s: Scene): boolean => Object.keys(s).every((k) => SCENE.has(k)) && s.relations.length === 0 && Object.values(s.parts).every((p) => ownPart(s, p)) && s.steps.every((st) => ownStep(s, st));
