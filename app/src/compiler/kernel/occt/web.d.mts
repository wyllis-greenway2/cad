export function initWeb(): Promise<unknown>;
export function heapBytes(): number;
export function learnedWays(): [string, string][];
export function seedWays(entries: readonly (readonly [string, string])[]): void;
export function waysChanged(): number;
