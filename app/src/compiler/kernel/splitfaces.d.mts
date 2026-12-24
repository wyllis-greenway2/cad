/** The record of which step divided a face, on the face's name (`splitfaces.mjs`, `dec_split_face_both_pieces`). */
export interface SplitName { name: string; kind?: string; n: number[]; c: number[]; also?: string[]; split?: [string, string][] }
export function piecesOf<T extends SplitName>(names: readonly T[] | undefined, name: string, cuts: readonly string[], order: ReadonlyMap<string, number> | undefined): { faces: T[]; unsure: boolean };
