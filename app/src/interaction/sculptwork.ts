// The heavy sculpting brushes off the page's thread: a stroke's touches go to a thread that holds a copy of the mesh, pictures come back as it works, and at the end what the stroke changed, which the page's mesh takes as it
// takes a Redo. The page keeps each stroke's touches until then, so it can always work them itself (`sculpt.ts`).
import { beginStroke, buffers, dab, endStroke, polish, undoStroke, MAX_SCULPT_TRIANGLES, type Brush, type Detail, type FitChoice, type Point, type SculptMesh, type Stroke } from "../math/sculptmesh.ts";
import { ROUGH_SHARP, sharpEdged } from "../math/rounded.ts";

/** The brushes heavy enough to be worked off the page's thread. */
export const THREADED: ReadonlySet<Brush> = new Set<Brush>(["magic", "form", "polish"]);
export interface Touch { brush: Brush; at: Point; radius: number; strength: number; detail: Detail; choice: FitChoice | undefined }
export type MeshData = Pick<SculptMesh, "P" | "T" | "vt" | "freeV" | "freeT" | "live" | "capped" | "up">;
export interface Picture { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array }
export type ToThread = { mesh: MeshData; rough: boolean } | { id: number; touch: Touch } | { id: number; end: true };
export type FromThread = { id: number; picture: Picture; live: number; capped: boolean; done?: { stroke: Stroke | null } };

export const meshData = (m: SculptMesh): MeshData => ({ P: m.P, T: m.T, vt: m.vt, freeV: m.freeV, freeT: m.freeT, live: m.live, capped: m.capped, ...(m.up ? { up: m.up } : {}) });
export function touch(m: SculptMesh, t: Touch): void { dab(m, t.brush, t.at, t.radius, t.strength, t.detail, MAX_SCULPT_TRIANGLES, t.choice); }

/** The thread's side: takes what the page sends, answers through `post`. */
export function sculptThread(post: (answer: FromThread) => void): (ask: ToThread) => void {
  let m: SculptMesh | null = null, rough = false, at = 0, open = false, due = false;
  const answer = (done?: FromThread["done"]): void => {
    if (!m) return;
    const b = buffers(m), picture = sharpEdged(b.vertices, b.triangles, rough ? ROUGH_SHARP : undefined);
    post({ id: at, picture, live: m.live, capped: m.capped, ...(done ? { done } : {}) });
  };
  return (ask) => {
    if ("mesh" in ask) { m = { ...ask.mesh, journal: null }; rough = ask.rough; open = false; return; }
    if (!m) return;
    if (!open) { beginStroke(m); open = true; }
    at = ask.id;
    if ("touch" in ask) {
      touch(m, ask.touch);
      // (one picture for all the touches waiting, not one for each)
      if (!due) { due = true; setTimeout(() => { due = false; if (open) answer(); }, 0); }
      return;
    }
    polish(m);
    const journal = endStroke(m);
    open = false;
    let stroke: Stroke | null = null;
    if (journal && journal.P.size) { stroke = undoStroke(m, journal); undoStroke(m, stroke); } // (what a Redo of it would need: the page applies that)
    answer({ stroke });
  };
}

export interface Thread { send(ask: ToThread): void; close(): void }
type Spawn = (hear: (answer: FromThread) => void, failed: () => void) => Thread | null;
let spawn: Spawn | null = null;
/** Told by the page how a thread is had; without one everything is worked on the page. */
export function setSculptThread(how: Spawn | null): void { spawn = how; }
export const openSculptThread: Spawn = (hear, failed) => spawn?.(hear, failed) ?? null;
