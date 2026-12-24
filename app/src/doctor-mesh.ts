// The file doctor (`dec_mesh_restore`): what is asked of and answered by the thread that restores a mesh.
import type { Result } from "./compiler/meshrestore/restore.ts";

export interface DoctorAsk { id: number; data: string; off: number[] }
/** What goes back to the page: the faces are left out, since their surfaces carry functions, which cannot be sent between threads (the whole answer was then lost). */
export type DoctorResult = Omit<Result, "faces"> & { /** how many of the faces recognised are curved */ curved: number };
export type DoctorAnswer = { id: number; result: DoctorResult } | { id: number; error: string };

