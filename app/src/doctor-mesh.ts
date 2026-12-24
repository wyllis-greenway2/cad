// The file doctor's side of a project (`dec_mesh_restore`): which mesh an import step holds, and what is asked of and answered by the thread that restores it.
import { decodeMesh } from "./compiler/kernel/occt/meshdata.mjs";
import type { Result } from "./compiler/meshrestore/restore.ts";

export interface DoctorAsk { id: number; data: string; off: number[] }
export type DoctorAnswer = { id: number; result: Result } | { id: number; error: string };

/** The mesh of an import step, its bodies together in one (`params.data`, as `importfile.ts` keeps them). */
export function meshOfStep(data: string): { vertices: number[]; triangles: number[] } {
  const vertices: number[] = [], triangles: number[] = [];
  for (const part of data.split("|")) {
    const m = decodeMesh(part), at = vertices.length / 3;
    for (const v of m.vertices) vertices.push(v);
    for (const t of m.triangles) triangles.push(t + at);
  }
  return { vertices, triangles };
}
