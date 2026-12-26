// A cut of the Fastener tool after it is made (`dec_fastener_holes_special`): what it was made from is kept on its steps, so that the icon on one of its holes can open the tool again on it or put the fasteners in,
// and its walls are put into a clearance group (`dec_clearance_tool`), so that the extra room for a material is one number for all of them.
import type { Scene, Step } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { apply } from "../operation/commands.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { dot, cross } from "../math/vec.ts";
import { normalOfPlane } from "../operation/part.ts";
import type { Plane } from "../operation/part.ts";
import { noFits, addGroup, addClearance, assign } from "../operation/fits.ts";
import { holeOfStep, screwFor } from "../operation/fasteners.ts";
import { holeOfFace } from "./screwin.ts";
import { cutMates } from "./panels.ts";
import { t } from "../shared/i18n.ts";
import type { ReceiverValues } from "./addpart.ts";

/** What a Cut was made from: the tool's answers, what was selected, and the face (its lasting name, and the first hole's mouth and the way out of it, for when the name no longer answers). */
export interface CutRecord { v: ReceiverValues; sel: Ref[]; face: string; at: Vec3; out: Vec3 }

/** The record a hole's step keeps, or null (a cut made before the record was kept, or any other step). */
export function recordOfStep(st: Step): CutRecord | null {
  const text = st.params.fset;
  if (typeof text !== "string") return null;
  try {
    const r = JSON.parse(text) as CutRecord;
    return r && typeof r.v?.kind === "string" && Array.isArray(r.sel) && typeof r.face === "string" && Array.isArray(r.at) && Array.isArray(r.out) ? r : null;
  } catch { return null; }
}

/** The face a record's Cut was made on, as the model is now. */
export function faceOfRecord(sc: Scene, r: CutRecord): Ref | null {
  const faces = Object.values(sc.parts).filter((p): p is Plane => p.kind === "plane" && p.origin === "body" && !p.cap);
  const named = r.face ? faces.filter((f) => f.stable === r.face || !!f.stableAlso?.includes(r.face)) : [];
  const holds = (f: Plane): boolean => {
    const m = f.mesh;
    if (!m || f.curved || f.rounded || f.round) return false;
    if (dot(normalOfPlane(f), r.out) < 1 - 1e-6 || Math.abs(dot(r.out, [f.at[0] - r.at[0], f.at[1] - r.at[1], f.at[2] - r.at[2]])) > 1e-4) return false;
    return [0, 1, 2].every((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < m.length; i += 3) { lo = Math.min(lo, m[i]!); hi = Math.max(hi, m[i]!); } return r.at[k]! >= lo - 1e-3 && r.at[k]! <= hi + 1e-3; });
  };
  return (named.length === 1 ? named[0] : named.find(holds) ?? faces.find(holds) ?? named[0])?.ref ?? null;
}

/** The Cut a step is of: its steps, and what it was made from. */
export function cutOfStep(sc: Scene, step: string): { mates: string[]; record: CutRecord | null } {
  const mates = cutMates(sc, step);
  const record = sc.steps.filter((s) => mates.includes(s.id)).map(recordOfStep).find((r) => !!r) ?? null;
  return { mates, record };
}

/** The values that put the fasteners into a Cut that has none, or why not. */
export function withFasteners(sc: Scene, mates: readonly string[], r: CutRecord): { ok: true; v: ReceiverValues } | { ok: false; why: string } {
  const has = r.v.insert === "screw" || sc.steps.some((s) => mates.includes(s.id) && typeof s.params.fastener === "string");
  return has ? { ok: false, why: "these holes have their fasteners already" } : { ok: true, v: { ...r.v, insert: "screw" } };
}

/** The little icon of a selected fastener hole and what a click on it offers; null when no face of a hole is selected. `part` is the face. */
export function holeChipOf(sc: Scene, sel: readonly Ref[]): { part: Ref; at: Vec3; icon: string; title: string; items: { id: string; label: string; icon: string; enabled: boolean; why: string | null }[] } | null {
  for (const ref of sel) {
    const hole = holeOfFace(sc, ref);
    if (!hole) continue;
    const { mates, record } = cutOfStep(sc, hole.step);
    const old = record ? null : "this cut was made before its settings were kept: delete it in History and cut it again";
    const put = record ? withFasteners(sc, mates, record) : null;
    const nuts = !screwFor(hole.record.kind);
    return { part: ref, at: hole.at, icon: "fastener", title: "Fastener hole: edit it or add a fastener", items: [
      { id: "fastener:edit", label: "Edit fastener holes", icon: "fastener", enabled: !old, why: old },
      { id: "fastener:put", label: nuts ? "Put nuts in these holes" : "Put screws in these holes", icon: "screwin", enabled: !!put?.ok, why: old ?? (put && !put.ok ? put.why : null) },
    ] };
  }
  return null;
}

/** The extra room of the holes and of the nut pockets: a parameter each, in mm, positive adds material (so below zero is looser). The holes start at none, their sizes being ISO 273 already; a nut pocket is drawn at the nut's own size, so it starts a little loose. */
export const HOLE_CLEARANCE = { name: "hole_clearance", start: "0" }, NUT_CLEARANCE = { name: "nut_clearance", start: "-0.1" };

/**
 * The command that puts the walls of the Cut marked `key` into the clearance groups, given the scene the Cut leaves; null when there is nothing to put. A face is named after the step that made it and the side of the
 * outline that turned into it (`x_<step>:side:<line>`). A countersink's cone and wall and a counterbore's wall go in; a floor, a tapped hole and the tapped end of a hole do not. `gone`: the steps of a Cut this one
 * replaces, whose names leave the groups.
 */
export function clearanceCommand(after: Scene, key: string, gone: readonly string[] = []): Command | null {
  const walls: string[] = [], pockets: string[] = [];
  for (const st of after.steps) {
    if (st.params.fcut !== key || st.params.mode !== "cut") continue;
    const side = (i: number): string[] => (st.parts[i] ? [`x_${st.id}:side:${st.parts[i]}`] : []);
    const hole = holeOfStep(st);
    if (hole) walls.push(...(hole.kind === "tapped" ? [] : hole.kind === "countersunk" ? [...side(2), ...side(3)] : hole.kind === "counterbore" ? [...side(1), ...side(3)] : side(1)));
    else if (st.type === "extrude") pockets.push(...st.parts.flatMap((_, i) => side(i))); // (the hexagon of a nut pocket)
  }
  const stale = (n: string): boolean => gone.some((id) => n.startsWith(`x_${id}:`));
  const before = after.fits ?? noFits();
  let fits = gone.length ? { ...before, groups: before.groups.map((g) => ({ ...g, faces: g.faces.filter((f) => !stale(f)) })) } : before;
  const commands: Command[] = [];
  for (const [faces, c, group] of [[walls, HOLE_CLEARANCE, t("Fastener holes")], [pockets, NUT_CLEARANCE, t("Nut pockets")]] as const) {
    if (!faces.length) continue;
    if (!(c.name in (after.parameters ?? {}))) commands.push({ type: "setParameter", name: c.name, expr: c.start });
    fits = addClearance(fits, c.name);
    let g = fits.groups.find((x) => x.clearance === c.name);
    if (!g) { let name = group; for (let n = 2; fits.groups.some((x) => x.name === name); n++) name = `${group} ${n}`; fits = addGroup(fits, name, c.name); g = fits.groups.find((x) => x.name === name)!; }
    fits = assign(fits, faces, g.name);
  }
  if (fits === before) return null;
  const all: Command = { type: "batch", commands: [...commands, { type: "setFits", fits }] };
  return apply(after, all).ok ? all : null;
}

/** The way out of a face at a spot with the two ways `u` and `v` across it. */
export const outOfSpot = (u: Vec3, v: Vec3): Vec3 => { const n = cross(u, v), l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
