export function initWeb(): Promise<unknown>;
export function heapBytes(): number;
export function seedWays(entries: readonly (readonly [string, string])[]): void;
export function takeNewWays(): [string, string][];
