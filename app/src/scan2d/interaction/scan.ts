// The Scan screen (`dec_scan_part`, `dec_scan_line_art`): a picture becomes an ordinary sketch. A flat part first: The photo is traced once; the Cleanup dial lays changes
// over the trace, and what they made true is written as the sketch's own constraints. Nothing here touches the page.
import { sketchLabel } from "../../operation/sketchnames.ts";
import { photoTrace } from "./enginefiles.ts";
import type { ScanPiece, ScanResult, LineResult, RepeatResult, Sheet } from "./enginefiles.ts";
import { planeForDrawing } from "../../interaction/tools.ts";
import { apply } from "../../operation/commands.ts";
import { liftOf, normalOfPlane, splineStored, type Plane } from "../../operation/part.ts";
import { nextId } from "../../operation/scene.ts";
import { sketchCommand, importPlane } from "../../interaction/importfile.ts";
import { run, scene as sceneOf, selection, type Session } from "../../interaction/session.ts";
import type { Command } from "../../operation/commands.ts";
import type { Relation } from "../../operation/scene.ts";
import { drawnRef, formatId, worldRef, type Ref } from "../../shared/ref.ts";

type V = [number, number];
/** The dial's steps: 0 is as measured. */
export const CLEANUPS = ["As measured", "Tidy", "Designed", "Idealized"] as const;
export type { ScanResult, LineResult, RepeatResult, Sheet };

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
const dist = (a: V, b: V): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ends = (p: ScanPiece): V[] => (p.k === "circle" ? [] : [p.p, p.q]);

/** The constraints the cleaned drawing already satisfies: level, upright, smooth joins, equal radii, holes in line. */
function constraintsOf(pieces: ScanPiece[], refs: Ref[], centres: (Ref | undefined)[], first: number): Relation[] {
  const out: Relation[] = [];
  const add = (kind: string, ...parts: Ref[]): void => { out.push({ id: formatId("r", first + out.length), kind, parts } as Relation); };
  pieces.forEach((e, i) => {
    if (e.k !== "seg") return;
    if (near(e.p[1], e.q[1])) add("horizontal", refs[i]!);
    if (near(e.p[0], e.q[0])) add("vertical", refs[i]!);
    pieces.forEach((f, j) => {
      if (f.k !== "arc" || !ends(f).some((v) => dist(v, e.p) < 1e-6 || dist(v, e.q) < 1e-6)) return;
      const way: V = [e.q[0] - e.p[0], e.q[1] - e.p[1]];
      const away = Math.abs((f.c[0] - e.p[0]) * way[1] - (f.c[1] - e.p[1]) * way[0]) / Math.hypot(...way);
      if (Math.abs(away - f.r) < 1e-3) add("tangent", refs[i]!, refs[j]!);
    });
  });
  pieces.forEach((e, i) => {
    if (e.k === "seg") return;
    const same = pieces.findIndex((f, j) => j < i && f.k !== "seg" && near(f.r, e.r));
    if (same >= 0) add("equalRadius", refs[same]!, refs[i]!);
  });
  // slanted sides: parallel to the first that runs their way, and that one square to the first it is square to
  const leads: { i: number; way: V }[] = [];
  pieces.forEach((e, i) => {
    if (e.k !== "seg" || near(e.p[1], e.q[1]) || near(e.p[0], e.q[0])) return;
    const len = dist(e.p, e.q), way: V = [(e.q[0] - e.p[0]) / len, (e.q[1] - e.p[1]) / len];
    const along = leads.find((l) => Math.abs(l.way[0] * way[1] - l.way[1] * way[0]) < 1e-6);
    if (along) return add("parallel", refs[along.i]!, refs[i]!);
    const across = leads.find((l) => Math.abs(l.way[0] * way[0] + l.way[1] * way[1]) < 1e-6);
    if (across) add("perpendicular", refs[across.i]!, refs[i]!);
    leads.push({ i, way });
  });
  for (const [axis, kind] of [[0, "sameAcross"], [1, "sameHeight"]] as const) {
    pieces.forEach((e, i) => {
      if (e.k !== "circle") return;
      const same = pieces.findIndex((f, j) => j < i && f.k === "circle" && near(f.c[axis], e.c[axis]) && !near(f.c[1 - axis]!, e.c[1 - axis]!));
      if (same >= 0) add(kind, centres[same]!, centres[i]!);
    });
  }
  return out;
}

/** The longest straight distance between any two of the points, which a turn does not change. */
function longest(points: V[]): number {
  // only the points of the outer hull can be furthest apart
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const side = (from: V[]): V[] => {
    const out: V[] = [];
    for (const p of from) {
      while (out.length > 1) {
        const a = out[out.length - 2]!, b = out[out.length - 1]!;
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out;
  };
  const hull = [...side(sorted), ...side([...sorted].reverse())];
  let far = 0;
  for (const a of hull) for (const b of hull) far = Math.max(far, dist(a, b));
  return far;
}

/** The plane a scan is drawn on: the plane or face selected, else ZX, where its picture stood (`dec_scan_world`). */
function scanPlane(scene: ReturnType<typeof sceneOf>, picked: readonly Ref[]): Ref {
  const chosen = importPlane(scene, picked);
  return chosen === worldRef("XY") && picked[0] !== chosen ? worldRef("XZ") : chosen;
}

/** The parts of a sketch that was made before. */
const partsOfSketch = (scene: ReturnType<typeof sceneOf>, sketch: string): Ref[] => Object.values(scene.parts).flatMap((p) => ("sketch" in p && p.sketch === sketch ? [p.ref] : []));

/**
 * Where a scan's lower left corner goes along ZX, when no plane or face is selected (`dec_scan_placing`): the origin, else to the right of
 * what is drawn there already. A scan opened again (`replace`) stays where its sketch was.
 */
export function scanSpot(s: Session, width: number, replace: string | null): number {
  const scene = sceneOf(s), zx = worldRef("XZ");
  let right = -Infinity, own = Infinity;
  for (const p of Object.values(scene.parts)) {
    if ((p.kind !== "corner" && p.kind !== "circle") || p.plane !== zx) continue;
    const at = p.kind === "corner" ? p.at : (scene.parts[p.center] as { at?: readonly number[] } | undefined)?.at;
    if (!at) continue;
    const r = p.kind === "circle" ? p.radius : 0;
    if (replace && p.sketch === replace) own = Math.min(own, at[0]! - r);
    else right = Math.max(right, at[0]! + r);
  }
  return own < Infinity ? own : right > -Infinity ? right + Math.max(5, width * 0.15) : 0;
}

/** A scan opened again takes its old sketch out first, unless a step is built on it: then that one stays and this is another. */
function replaced(s: Session, sketch: string | null): Session {
  if (!sketch) return s;
  const scene = sceneOf(s), refs = partsOfSketch(scene, sketch);
  const built = scene.steps.some((st) => st.parts.some((r) => { const f = scene.parts[r]; return f?.kind === "face" && refs.includes(f.disk ?? f.loop[0]!); }));
  if (built || !refs.length) return s;
  return run(s, { type: "deleteParts", refs });
}

/** A sketch made anew in place of another goes by the other's name. */
function named(before: Session, done: Session, replace: string | null, sketch: string | null): Session {
  if (!replace || !sketch || sketch === replace || partsOfSketch(sceneOf(done), replace).length) return done;
  return run(done, { type: "rename", id: sketch, name: sketchLabel(replace, sceneOf(before)) });
}

/** Where a trace goes: the plane, and the way from its own numbers (a part's millimetres, line art's pixels) to places on that plane. */
export function scanPlacing(before: Session, result: ScanResult | LineResult, mm: number, replace: string | null = null): { plane: Plane; free: boolean; chosen: Ref; k: number; to: (p: V) => V } | null {
  // (a scan opened again stays on its sketch's plane)
  const scene = sceneOf(before), own = replace ? Object.values(scene.parts).find((p) => p.kind === "corner" && p.sketch === replace) : undefined;
  const chosen = (own?.kind === "corner" && own.plane) || scanPlane(scene, selection(before)), free = chosen === worldRef("XZ") && selection(before)[0] !== chosen;
  const plane = scene.parts[chosen] as Plane | undefined;
  const all = ("curves" in result ? result.lines.flat() : result.pieces.flatMap((p) => photoTrace.sample(p, 64))) as V[];
  if (!plane || plane.kind !== "plane" || !all.length) return null;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of all) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const k = "curves" in result ? mm / (x1 - x0 || 1) : mm / longest(all);
  const left = free ? scanSpot(before, (x1 - x0) * k, replace) : 0, up = "curves" in result ? -1 : 1, foot = up < 0 ? y1 : y0; // (a picture's y runs down)
  const to = free ? ([x, y]: V): V => [left + (x - x0) * k, (y - foot) * up * k] : ([x, y]: V): V => [(x - (x0 + x1) / 2) * k, (y - (y0 + y1) / 2) * up * k];
  return { plane, free, chosen, k, to };
}

/** The sketch a made scan began: the one its first new corner is of. */
const sketchOfNew = (done: Session, commands: readonly Command[]): string | null => {
  const first = commands.find((c) => c.type === "addPart" && c.part.kind === "corner");
  const part = first?.type === "addPart" ? sceneOf(done).parts[first.part.ref] : undefined;
  return part && "sketch" in part ? part.sketch ?? null : null;
};

/** The traced drawing as a sketch, its longest length `lengthMm`, its lower left corner on the origin of ZX or beside what is there (`scanSpot`); with a plane or face selected, on that, middle at its origin.
 *  (Not its width: the trace is turned so that long sides lie level, so "across" is not what the person measured on a slanted part.) */
export interface Kept { /** the scan, to be opened again from the sketch */ scan?: string; /** the sketch it was opened from */ replace?: string | null }

export function makeScanSketch(before: Session, result: ScanResult, lengthMm: number, keep: Kept = {}): { session: Session; made: boolean; sketch?: string | null } {
  const placing = scanPlacing(before, result, lengthMm, keep.replace ?? null);
  if (!placing) return { session: before, made: false };
  // (a scan begins a sketch of its own, also beside another on the same plane)
  const s: Session = { ...replaced(before, keep.replace ?? null), sketchNow: null };
  const { k, to: at, chosen } = placing;
  const pieces = result.pieces.map((p): ScanPiece => (p.k === "seg" ? { ...p, p: at(p.p), q: at(p.q) } : p.k === "circle" ? { ...p, c: at(p.c), r: p.r * k } : { ...p, c: at(p.c), r: p.r * k, p: at(p.p), q: at(p.q) }));
  const scene = sceneOf(s);
  const drawing = sketchCommand(scene, pieces, chosen);
  if (!drawing || drawing.type !== "batch") return { session: before, made: false };
  const first0 = drawing.commands.find((c) => c.type === "addPart" && c.part.kind === "corner");
  const command = keep.scan && first0?.type === "addPart" ? { ...drawing, commands: [...drawing.commands, { type: "sketchScan" as const, ref: first0.part.ref, scan: keep.scan }] } : drawing;
  const added = command.commands.flatMap((c) => (c.type === "addPart" ? [c.part] : []));
  const drawn = added.filter((p) => p.kind === "line" || p.kind === "circle");
  const refs = drawn.map((p) => p.ref);
  if (refs.length !== pieces.length) return { session: before, made: false }; // (two corners fell together: nothing is guessed about which piece is which)
  const arcs = command.commands.flatMap((c) => (c.type === "addRelation" ? [c.relation] : []));
  const first = Math.max(scene.counter, ...arcs.map((r) => Number(/\d+$/.exec(r.id)?.[0] ?? 0))) + 1;
  const held = result.level ? constraintsOf(pieces, refs, drawn.map((p) => ("center" in p ? p.center : undefined)), first) : [];
  const adding = (relations: Relation[]): Command[] => relations.map((relation) => ({ type: "addRelation", relation }));
  const count = (x: Session): number => Object.keys(sceneOf(x).parts).length;
  // The drawing with its constraints. If the model refuses them together, the drawing goes in and they follow in halves, so that
  // one it cannot hold costs only itself.
  let done = run(s, { type: "batch", commands: [...command.commands, ...adding(held)] });
  if (count(done) === count(s)) {
    done = run(s, command);
    const add = (relations: Relation[]): void => {
      if (!relations.length || count(done) === count(s)) return;
      const next = run(done, { type: "batch", commands: adding(relations) });
      if (sceneOf(next).relations.length > sceneOf(done).relations.length) done = next;
      else if (relations.length > 1) { add(relations.slice(0, relations.length >> 1)); add(relations.slice(relations.length >> 1)); }
    };
    add(held);
  }
  if (count(done) === count(s)) return { session: before, made: false };
  const sketch = sketchOfNew(done, command.commands);
  return { session: named(before, done, keep.replace ?? null, sketch), made: true, sketch };
}

/** Line art as a sketch, `widthMm` wide, placed as a part's is: each curve is one spline through its points (two points, a
 *  straight line). Nothing is constrained. */
export function makeLineSketch(before: Session, result: LineResult, widthMm: number, keep: Kept = {}): { session: Session; made: boolean; sketch?: string | null } {
  const placing = scanPlacing(before, result, widthMm, keep.replace ?? null);
  if (!placing) return { session: before, made: false };
  const { chosen } = placing;
  const s: Session = { ...replaced(before, keep.replace ?? null), sketchNow: null };
  const scene = sceneOf(s);
  const draw = planeForDrawing(scene, chosen);
  const withPlane = draw.command ? apply(scene, draw.command) : null;
  const sc = withPlane && withPlane.ok ? withPlane.value : scene;
  const pl = sc.parts[draw.plane] as Plane | undefined;
  if (!pl || pl.kind !== "plane") return { session: before, made: false };
  const id = nextId(sc, "e");
  const base = { origin: "drawn" as const, plane: draw.plane, movable: true };
  const commands: Command[] = draw.command ? [draw.command] : [];
  const at = new Map<string, Ref>();
  const lift = (p: V) => liftOf(pl, placing.to(p));
  const corner = (p: V): Ref => {
    const key = `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;
    const known = at.get(key);
    if (known) return known;
    const ref = drawnRef(`${id}.p${at.size}`);
    at.set(key, ref);
    commands.push({ type: "addPart", part: { ...base, ref, kind: "corner", at: lift(p) } });
    return ref;
  };
  let n = 0;
  for (const curve of result.curves) {
    const a = corner(curve[0]!), b = corner(curve[curve.length - 1]!);
    if (a === b) continue;
    const spline = curve.length > 2 ? splineStored(curve.map(lift), normalOfPlane(pl)) : null;
    commands.push({ type: "addPart", part: { ...base, ref: drawnRef(`${id}.s${n++}`), kind: "line", a, b, ...(spline ? { spline } : {}) } });
  }
  if (!n) return { session: before, made: false };
  const first = commands.find((c) => c.type === "addPart" && c.part.kind === "corner");
  if (keep.scan && first?.type === "addPart") commands.push({ type: "sketchScan", ref: first.part.ref, scan: keep.scan });
  const done = run(s, { type: "batch", commands });
  const count = (x: Session): number => Object.keys(sceneOf(x).parts).length;
  if (count(done) === count(s)) return { session: before, made: false };
  const sketch = sketchOfNew(done, commands);
  return { session: named(before, done, keep.replace ?? null, sketch), made: true, sketch };
}
