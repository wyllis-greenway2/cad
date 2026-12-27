export function stepOfCut(cut: string): string;
export function bounds(root: string, cuts: readonly string[]): (face: string) => boolean;
export function sameSide(kept: string | null | undefined, now: string | null | undefined, cuts?: readonly string[]): "same" | "other" | null;
export function samePiece(kept: string | null | undefined, now: string | null | undefined, cuts?: readonly string[]): "same" | "other" | null;
export function edgeFits(kept: { name: string; beside?: string }, now: { name: string; beside?: string }, cuts?: readonly string[]): "same" | "other" | null;
export function withoutSides<T extends Record<string, number | string>>(params: T): T;
export function packSides(list: readonly string[]): string;
export function unpackSides(text: unknown): string[];
