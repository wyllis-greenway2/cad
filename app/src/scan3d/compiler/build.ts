// The heavy part of making a panel (`dec_compute_offload`, step two): the surface from the photo and the depth, the shapes and the strokes. Pure, so that it
// runs in a thread of its own (`../worker.ts`), and on the page where no thread can be had. What is worked out is kept while what it was made of is the same
// object: `../thread.ts` keeps each object the same on the other side.
import { reliefOf, panelMesh, type Found, type PanelMesh, type Depth, type Pixels, type Relief } from "./relief.ts";
import type { Filters } from "./filters.ts";
import { plateOf, findShapes, rebuilt, type Plate, type Shapes } from "./shapes.ts";
import { findLines, raised, type Line } from "./lines.ts";
import { painted, type Stroke } from "./paint.ts";

/** The first reading at the panel's own size, and what the larger ones add to it. */
export interface Fine { whole: Depth; add: Float32Array }

/** What a panel is made of. */
export interface Work {
  source: Pixels; found: Found; depth: Depth | null; fine: Fine | null; sharp: number; shapes: Shapes | null; much: number;
  smoothing: number; detail: number; boost: number; filters: Filters; carved: number; lines: Line[] | null; paint: Stroke[] | null; sizes: [number, number, number]; share: number;
}

// a mesh body holds 500,000 triangles: the panel's surface is let stray further until it has no more than these
export const TRIANGLES = 470000;

/** The panel standing upright on the ZX plane, facing the front, its lower left corner at the origin. (It is made lying flat: x right, y up, z out.) */
export function cornered(mesh: PanelMesh): PanelMesh {
  const at = mesh.positions;
  let left = Infinity, near = Infinity;
  for (let i = 0; i < at.length; i += 3) { left = Math.min(left, at[i]!); near = Math.min(near, at[i + 1]!); }
  for (let i = 0; i < at.length; i += 3) { const up = at[i + 1]! - near, out = at[i + 2]!; at[i] = at[i]! - left; at[i + 1] = -out; at[i + 2] = up; }
  return mesh;
}

export function createBuilder() {
  // the depth as measured points, and the depth with the shapes put to use: each worked out once
  const plates = new WeakMap<Depth, Plate>();
  let shaped: { depth: Depth; shapes: Shapes; full: Depth } | null = null;
  let sharpened: { fine: Fine; sharp: number; depth: Depth } | null = null;
  /** The depth with what the larger readings add. */
  function seenDepth({ depth, fine, sharp }: Work): Depth {
    if (!fine || !sharp) return depth!;
    if (sharpened?.fine !== fine || sharpened.sharp !== sharp) sharpened = { fine, sharp, depth: { ...fine.whole, data: fine.whole.data.map((v, i) => v + sharp * fine.add[i]!) } };
    return sharpened.depth;
  }
  function plate(work: Work): Plate {
    const depth = seenDepth(work);
    let p = plates.get(depth);
    if (!p) plates.set(depth, (p = plateOf(work.source, work.found, depth)));
    return p;
  }
  function depthNow(work: Work): Depth | null {
    const { shapes, much } = work;
    if (!work.depth) return null;
    const depth = seenDepth(work);
    if (!shapes || !shapes.zones.some((z) => z.on) || !much) return depth;
    if (shaped?.depth !== depth || shaped.shapes !== shapes) shaped = { depth, shapes, full: rebuilt(plate(work), shapes, 1) };
    const { full } = shaped, asRead = plate(work).z;
    return much === 1 ? full : { ...full, data: full.data.map((v, i) => asRead[i]! + much * (v - asRead[i]!)) };
  }
  /** the last surface made, kept while only the mesh or its size changes */
  let surface: { of: unknown[]; relief: Relief } | null = null;
  /** the surface with the strokes' changes in it */
  let edited: { base: Relief; lines: Line[]; relief: Relief } | null = null;
  /** and with the brush's */
  let brushed: { base: Relief; paint: Stroke[]; relief: Relief } | null = null;
  function reliefNow(work: Work, long: number): Relief {
    const made = linedNow(work, long);
    if (!work.paint?.length) return made;
    if (brushed?.base !== made || brushed.paint !== work.paint) brushed = { base: made, paint: work.paint, relief: painted(made, work.paint) };
    return brushed.relief;
  }
  function linedNow(work: Work, long: number): Relief {
    const depth = depthNow(work), of = [work.source, work.found, long, work.smoothing, depth, work.detail, work.boost, JSON.stringify(work.filters), work.carved];
    if (!surface || of.some((v, i) => v !== surface!.of[i])) surface = { of, relief: reliefOf(work.source, work.found, long, work.smoothing, depth, work.detail, work.boost, work.filters, work.carved) };
    if (!work.lines) return surface.relief;
    if (edited?.base !== surface.relief || edited.lines !== work.lines) edited = { base: surface.relief, lines: work.lines, relief: raised(surface.relief, work.lines) };
    return edited.relief;
  }
  return {
    /** The panel's surface with `long` cells on its longer side, and its mesh of no more than `limit` triangles. */
    panel(work: Work, long: number, limit = Math.round((TRIANGLES * work.share) / 100)): { relief: Relief; mesh: PanelMesh } {
      const relief = reliefNow(work, long);
      return { relief, mesh: cornered(panelMesh(relief, ...work.sizes, limit)) };
    },
    shapes: (work: Work): Shapes => findShapes(plate(work)),
    lines: (work: Work): Line[] => findLines(work.source, work.found.box),
  };
}
export type Builder = ReturnType<typeof createBuilder>;

// what is said between the page (`../thread.ts`) and its thread (`../worker.ts`)
export type Op = keyof Builder;
/** The fields of `Work` that are large, or are what the thread's kept results are known by. */
export const HELD = ["source", "found", "depth", "fine", "shapes", "lines", "paint"] as const;
export interface Ask { id: number; op: Op; long?: number; limit?: number; work: Record<string, unknown>; /** what each held field is called */ names: Partial<Record<(typeof HELD)[number], number>>; /** those not sent before */ fresh: [number, unknown][] }
export interface Reply { id: number; got?: unknown; error?: string }
