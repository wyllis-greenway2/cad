/** The record of which step divided a face, on the face's name (`splitfaces.mjs`, `dec_split_face_both_pieces`). */
export interface SplitName { name: string; kind?: string; n: number[]; c: number[]; also?: string[]; lo?: number[]; hi?: number[]; split?: [string, string][] }
export function piecesOf<T extends SplitName>(names: readonly T[] | undefined, name: string, cuts: readonly string[], order: ReadonlyMap<string, number> | undefined): { faces: T[]; unsure: boolean; kin: T[] };
export function pieceUnder<T extends SplitName>(got: { faces: T[]; unsure: boolean; kin: T[] }, n: readonly number[], points: readonly (readonly number[])[], level: number, sidesIn?: (m: T) => [number[], number[]][] | null): { follow?: T; apart?: true; stay?: true } | null;
export const TURNED_BACK: string;
export const MOVED_SKETCH: string;
export function stepOfCut(cut: string): string;
export function isRecount(cut: string, cuts: readonly string[]): boolean;
export function turnedBack<T extends SplitName>(names: readonly T[] | undefined, name: string, n: readonly number[] | undefined, at?: readonly number[], of?: string): string | null;
export function wallPlace<T extends { name: string; also?: readonly string[] }>(names: readonly T[] | undefined, name: string): { list: T[]; at: number } | null;
export function sidesSaid(names: readonly SplitName[] | undefined, edges: readonly { name: string; pairs?: string[] }[] | undefined): (name: string) => string | undefined;
export function sameSide(kept: string | null | undefined, now: string | null | undefined, cuts?: readonly string[]): "same" | "other" | null;
export function pieceBeside<T extends SplitName>(names: readonly T[], edges: readonly { name: string; pairs?: string[] }[], side: string, cuts: readonly string[], own: T | undefined, n: readonly number[]): { pieces?: T[]; unsure?: boolean; whole?: boolean; joined?: boolean; gone?: boolean } | null;
export function withHalves<T extends SplitName>(names: readonly T[], pieces: readonly T[], cuts: readonly string[], order?: ReadonlyMap<string, number>): T[];
export function faceSideSaid(names: readonly SplitName[] | undefined, edges: readonly { name: string; pairs?: string[] }[] | undefined): (name: string) => string;
export function edgeSidesSaid(names: readonly SplitName[] | undefined, edges: readonly { name: string; pairs?: string[] }[] | undefined): (name: string) => string | undefined;
export function faceNow(names: readonly SplitName[] | undefined, edges: readonly { name: string; pairs?: string[] }[], face: string, side: string | undefined, cuts: readonly string[], order?: ReadonlyMap<string, number>): { names?: string[] | null; gone?: boolean; unsure?: boolean };
