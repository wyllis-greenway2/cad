// A traced trim made on a body's triangles (`dec_traced_trim`): the section run along the kept path is added to the body or taken out of it.
import type { Manifold } from "../../../../vendor/manifold/manifold.js";
import type { KernelOp } from "../adapter.ts";
import { solidFrom, type Surfaces } from "./solid.ts";
import { placedPath, trimSolid, unpackPath, unpackSection, type Place, type Profile } from "../../../math/molding.ts";

/** The body with the trim on it, as a new solid (the one given is left). Throws, saying why, when the trim no longer lies on it. */
export function trimmed(body: Manifold, op: KernelOp, surfaces: Surfaces): Manifold {
  const kept = unpackPath(String(op.path));
  if (!kept) throw new Error("the path kept in this trim is damaged");
  const given = { profile: String(op.profile) as Profile, width: Number(op.width), depth: Number(op.depth), pitch: Number(op.pitch), raised: op.mode !== "cut", shift: Number(op.shift ?? 0) || 0, rounded: !!op.rounded, section: unpackSection(String(op.shape ?? "")) ?? undefined };
  if (given.profile === "own" && !given.section) throw new Error("the shape kept in this trim is damaged");
  if (!(given.width > 0 && given.depth > 0 && given.pitch > 0)) throw new Error("the width, depth and pitch of a trim are all more than nothing");
  const { path, trim } = placedPath(kept, given, (op.places as Place[] | undefined) ?? []);
  const m = body.getMesh();
  const vertices = new Float32Array((m.vertProperties.length / m.numProp) * 3);
  for (let i = 0; i < vertices.length / 3; i++) for (let k = 0; k < 3; k++) vertices[3 * i + k] = m.vertProperties[i * m.numProp + k]!;
  const made = trimSolid(path, trim, { vertices, triangles: m.triVerts });
  if (!made) throw new Error("the surface this trim was traced on is gone");
  const tool = solidFrom(made, { kind: "mesh", op: op.id, own: true }, surfaces);
  const next = trim.raised ? body.add(tool) : body.subtract(tool);
  tool.delete();
  return next;
}
