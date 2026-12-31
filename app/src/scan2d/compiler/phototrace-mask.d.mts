// The types of what `sheet.ts` takes from `phototrace-mask.mjs` (`dec_scan_part`).
export function findLoops(data: Uint8ClampedArray, w: number, h: number, o?: { click?: [number, number] | null; factor?: number }): [number, number][][] | null;
export function solve(A: number[][], b: number[]): number[] | null;
export function area(loop: [number, number][]): number;
