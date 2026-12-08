// What a selected face can do when it is pushed or pulled, worked out once (`dec_edge_round_description`, `in_2241`). Readers read `Op.face`; none of them tests flag combinations.
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "./scene.ts";
import type { Part } from "./part.ts";
import { faceEdit } from "../interaction/faceedit.ts";

export type FaceKindId = "move" | "extrude" | "extend";
export type FaceClass = "flat" | "flats" | "wall" | "turned" | "ball" | "bevel";
export interface FaceCaps { kind: FaceClass; /** the choices Move / Extrude / Extend the bar offers (empty: none) */ kinds: FaceKindId[] }
export type FaceResult = { ok: true; caps: FaceCaps } | { ok: false; why: string };

type Plane = Extract<Part, { kind: "plane" }>;
const flatOfBody = (p: Part): p is Plane => p.kind === "plane" && p.origin === "body" && !p.curved && !p.rounded && !!p.mesh && p.mesh.length >= 9;

export function faceCapabilities(scene: Scene, refs: readonly Ref[]): FaceResult {
  const parts = refs.map((r) => scene.parts[r]).filter((p): p is Part => !!p);
  if (parts.length > 1) {
    if (!parts.every(flatOfBody)) return { ok: false, why: "select flat faces of the body" };
    return { ok: true, caps: { kind: "flats", kinds: ["extrude", "extend"] } };
  }
  const f = parts[0];
  if (!f || f.kind !== "plane" || f.origin !== "body" || !f.mesh || f.mesh.length < 9) return { ok: false, why: "select a flat face of the body first" };
  const edit = faceEdit(scene, f.ref);
  if (f.rounded && f.round && f.radius && edit?.kind === "radius") return { ok: true, caps: { kind: f.round.dir ? "turned" : "wall", kinds: [] } };
  if (f.rounded === "SPHERE" && f.sphere && f.radius && edit?.kind === "radius") return { ok: true, caps: { kind: "ball", kinds: [] } };
  if (f.rounded) {
    if (!edit || edit.kind !== "edgeSize") return { ok: false, why: "this curved face can be selected but not pushed or pulled yet (only round posts and holes along an axis, and fillets and chamfers)" };
    return { ok: true, caps: { kind: "bevel", kinds: [] } };
  }
  if (f.curved) return { ok: true, caps: { kind: "wall", kinds: [] } };
  if (edit?.kind === "edgeSize") return { ok: true, caps: { kind: "bevel", kinds: [] } };
  return { ok: true, caps: { kind: "flat", kinds: ["move", "extrude", "extend"] } };
}
