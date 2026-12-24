// The file doctor (`dec_mesh_restore`): what is asked of and answered by the thread that restores a mesh.
import type { Result } from "./compiler/meshrestore/restore.ts";

export interface DoctorAsk { id: number; data: string; off: number[] }
export type DoctorAnswer = { id: number; result: Result } | { id: number; error: string };

