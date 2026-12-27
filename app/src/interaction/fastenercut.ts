// A cut of the Fastener tool after it is made (`dec_fastener_holes_special`): what it was made from is kept on its steps, so that the icon on one of its holes can open the tool again on it or put the fasteners in,
// and its walls are put into a clearance group (`dec_clearance_tool`), so that the extra room for a material is one number for all of them.
import { sameSide } from "./engine.ts";
import type { Scene, Step } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { apply } from "../operation/commands.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { dot, cross } from "../math/vec.ts";
import { normalOfPlane } from "../operation/part.ts";
import type { Plane } from "../operation/part.ts";
import { noFits, addGroup, addClearance, assign } from "../operation/fits.ts";
import { holeOfStep, screwFor, isoClearance, isoHole, CLEARANCE_FIT_LIST } from "../operation/fasteners.ts";
import type { ClearanceFit, FastenerSize } from "../operation/fasteners.ts";
import { holeOfFace } from "./screwin.ts";
import { cutMates } from "./panels.ts";
import { t } from "../shared/i18n.ts";
import type { ReceiverValues } from "./addpart.ts";

/** What a Cut was made from: the tool's answers, what was selected, and the face (its lasting name, and the first hole's mouth and the way out of it, for when the name no longer answers). */
export interface CutRecord { v: ReceiverValues; sel: Ref[]; face: string; /** what bounded that face, where it was a piece of a divided one, and what had divided it */ side?: string; cuts?: string[]; at: Vec3; out: Vec3 }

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
  let faces = Object.values(sc.parts).filter((p): p is Plane => p.kind === "plane" && p.origin === "body" && !p.cap);
  if (r.side) { // (the name may be on another piece now: the one that is bounded as the picked one was, and never one that is not)
    const same = faces.filter((f) => sameSide(r.side, f.beside, r.cuts) === "same");
    if (same.length === 1) return same[0]!.ref;
    faces = faces.filter((f) => sameSide(r.side, f.beside, r.cuts) !== "other");
  }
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

/**
 * The clearance parameters. A screw's hole is drawn at the screw's size, so the room round it is its wall's clearance: one parameter for each size and fit, the ISO 273 amount plus `hole_clearance`, the one number
 * that loosens or tightens them all for a material (mm on the face, positive adds material, so below zero is looser). A nut pocket is drawn at the nut's size and no standard says its room: `nut_clearance`.
 */
export const HOLE_EXTRA = "hole_clearance", NUT_CLEARANCE = { name: "nut_clearance", start: "-0.1" };

/**
 * The command that puts the walls of the Cut marked `key` into the clearance groups, given the scene the Cut leaves; null when there is nothing to put. A face is named after the step that made it and the side of the
 * outline that turned into it (`x_<step>:side:<line>`). Only the wall of the screw's hole goes in: a countersink's cone and a counterbore are made to their sizes, and a floor, a tapped hole and a hole whose diameter
 * was typed take no room. `gone`: the steps of a Cut this one replaces, whose names leave the groups.
 */
export function clearanceCommand(after: Scene, key: string, gone: readonly string[] = []): Command | null {
  const holes = new Map<string, { size: FastenerSize; fit: ClearanceFit; faces: string[] }>(), pockets: string[] = [];
  for (const st of after.steps) {
    if (st.params.fcut !== key || st.params.mode !== "cut") continue;
    const side = (i: number): string[] => (st.parts[i] ? [`x_${st.id}:side:${st.parts[i]}`] : []);
    const hole = holeOfStep(st);
    if (hole && st.params.hnom === 1) {
      const fit = st.params.hfit as ClearanceFit, k = `${hole.size}_${fit}`;
      if (!CLEARANCE_FIT_LIST.includes(fit)) continue;
      if (!holes.has(k)) holes.set(k, { size: hole.size, fit, faces: [] });
      holes.get(k)!.faces.push(...side(hole.kind === "countersunk" || hole.kind === "counterbore" ? 3 : 1));
    } else if (st.params.hpocket === 1) pockets.push(...st.parts.flatMap((_, i) => side(i)));
  }
  const stale = (n: string): boolean => gone.some((id) => n.startsWith(`x_${id}:`));
  const before = after.fits ?? noFits();
  let fits = gone.length ? { ...before, groups: before.groups.map((g) => ({ ...g, faces: g.faces.filter((f) => !stale(f)) })) } : before;
  const commands: Command[] = [];
  const has = (name: string): boolean => name in (after.parameters ?? {}) || commands.some((c) => c.type === "setParameter" && c.name === name);
  const put = (faces: readonly string[], name: string, start: string, group: string): void => {
    if (!has(name)) commands.push({ type: "setParameter", name, expr: start });
    fits = addClearance(fits, name);
    let g = fits.groups.find((x) => x.clearance === name);
    if (!g) { let as = group; for (let n = 2; fits.groups.some((x) => x.name === as); n++) as = `${group} ${n}`; fits = addGroup(fits, as, name); g = fits.groups.find((x) => x.name === as)!; }
    fits = assign(fits, faces, g.name);
  };
  if (holes.size) { if (!has(HOLE_EXTRA)) commands.push({ type: "setParameter", name: HOLE_EXTRA, expr: "0" }); fits = addClearance(fits, HOLE_EXTRA); }
  for (const [k, h] of holes) put(h.faces, `hole_${k}`, `${isoClearance(h.size, h.fit)} + ${HOLE_EXTRA}`, `${t("Fastener holes")} ${h.size} (${isoHole(h.size, h.fit)})`);
  if (pockets.length) put(pockets, NUT_CLEARANCE.name, NUT_CLEARANCE.start, t("Nut pockets"));
  if (fits === before) return null;
  const all: Command = { type: "batch", commands: [...commands, { type: "setFits", fits }] };
  return apply(after, all).ok ? all : null;
}

/** The way out of a face at a spot with the two ways `u` and `v` across it. */
export const outOfSpot = (u: Vec3, v: Vec3): Vec3 => { const n = cross(u, v), l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
