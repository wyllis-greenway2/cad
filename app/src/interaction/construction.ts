// Construction geometry (`dec_feature_construction_geometry`, `in_2704`): which of what is selected can be made construction or ordinary again, and the command that does it. One answer for the bubble beside the
// selection, the switch on a drawing tool's bar and the keyboard action "Construction". Pure: the scene in, facts and a command out.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { sourcesOf } from "../operation/ownership.ts";
import { madeByAGear } from "../operation/gearscene.ts";
import type { ToolKind } from "./tools.ts";

/** The drawing tools that have the Construction switch: what each draws is lines, arcs, splines or a circle of a sketch. (A gear, a cam and a model are made from their numbers, and Trim draws nothing.) */
const DRAWING_TOOLS: ReadonlySet<ToolKind> = new Set<ToolKind>(["rect", "circle", "polygon", "line", "arc", "spline"]);
export const drawsConstruction = (kind: ToolKind): boolean => DRAWING_TOOLS.has(kind);

/** The words of the switch and of the bubble, in one place. */
export const CONSTRUCTION_WORDS = {
  label: "Construction",
  toolOn: "Construction is on: what you draw now is construction geometry (dashed, for reference; it never closes a profile and is not extruded or exported). Press to draw ordinary lines again",
  toolOff: "Construction: press to draw construction geometry (dashed lines for reference, which never close a profile and are not extruded or exported)",
  makeOn: "Construction: make what is selected construction geometry (dashed, for reference; it never closes a profile and is not extruded or exported)",
  makeOff: "Construction: what is selected is construction geometry. Press to make it ordinary lines again, which close profiles",
  nothing: "Construction: select lines, arcs or circles of a sketch first, or start a drawing tool",
} as const;

/**
 * The drawn lines, arcs, splines and circles the selection stands for: each one selected, the line a selected piece was cut from, and the sides (or the circle) of a selected closed figure. Corners, the parts of a
 * body and of the world, the copies of a mirror and what a gear is made of are left out: they are not the person's own lines to change.
 */
export function constructionTargets(scene: Scene, sel: readonly Ref[]): Ref[] {
  const out = new Set<Ref>();
  const own = (r: Ref): void => {
    const p = scene.parts[r];
    if (!p || p.origin !== "drawn" || (p.kind !== "line" && p.kind !== "circle")) return;
    if (p.derived) { if (p.kind === "line") for (const q of sourcesOf(scene, r)) if (q !== r) own(q); return; } // (a piece of a line that others cross: the whole line)
    if (p.movable && !madeByAGear(scene, r)) out.add(r);
  };
  for (const r of sel) {
    const p = scene.parts[r];
    if (p?.kind === "face" && p.origin === "drawn") { if (p.disk) own(p.disk); else p.loop.forEach(own); }
    else own(r);
  }
  return [...out];
}

/** What the selection offers: the parts, whether all of them are construction now (the switch then turns them back), and where its bubble stands (the middle of the first). Null when nothing selected can be construction, or something else is selected with it. */
export function constructionOf(scene: Scene, sel: readonly Ref[]): { refs: Ref[]; on: boolean; at: Vec3 } | null {
  if (!sel.length || sel.some((r) => scene.parts[r]?.origin !== "drawn")) return null;
  const refs = constructionTargets(scene, sel);
  const first = refs[0] ? scene.parts[refs[0]] : undefined;
  if (!first) return null;
  const point = (r: Ref): Vec3 | null => { const c = scene.parts[r]; return c?.kind === "corner" ? c.at : null; };
  const [a, b] = first.kind === "line" ? [point(first.a), point(first.b)] : first.kind === "circle" ? [point(first.center), point(first.center)] : [null, null];
  if (!a || !b) return null;
  const on = refs.every((r) => { const p = scene.parts[r]; return (p?.kind === "line" || p?.kind === "circle") && !!p.construction; });
  return { refs, on, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] };
}

/** The command of the switch for a selection: construction when any of it is not yet, ordinary again when all of it is. */
export function constructionCommand(scene: Scene, sel: readonly Ref[]): { command: Command; refs: Ref[]; on: boolean } | null {
  const of = constructionOf(scene, sel);
  return of ? { command: { type: "setConstruction", refs: of.refs, on: !of.on }, refs: of.refs, on: !of.on } : null;
}
