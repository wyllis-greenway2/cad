/** The outline of a picked flat face (`faceoutline.mjs`). */
export type Sides = [number[], number[]][];
export function flatten(n: readonly number[], p: readonly number[]): number[];
export function inside(sides: Sides, p: readonly number[], rim: boolean): boolean;
export function outlineText(mesh: readonly number[] | undefined, n: readonly number[]): string | undefined;
export function sidesOf(text: string | undefined): Sides | null;
export function piecesWithin<T extends { kind?: string; n: number[] }>(text: string | undefined, n: readonly number[], point: readonly number[] | undefined, kin: readonly T[], sidesIn: (m: T) => Sides | null): { inside: T[]; partial: boolean } | null;
