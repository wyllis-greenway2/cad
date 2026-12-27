export function spin(v: readonly number[], axis: readonly number[], deg: number): [number, number, number];
export function turnsOf(a: readonly number[], b: readonly number[], twist: number): { axis: number[]; deg: number }[];
export type PlaceMode = "c" | "lo" | "hi";
export interface PlaceSpec { x: { mode: PlaceMode; d: number }; y: { mode: PlaceMode; d: number }; deg: number }
export function placeOn(outline: readonly (readonly (readonly number[])[])[], profile: readonly (readonly number[])[], spec: PlaceSpec): { at: [number, number]; e1: [number, number]; e2: [number, number]; t: [number, number]; big: [[number, number], [number, number]]; small: [[number, number], [number, number]] };
export function placeText(s: PlaceSpec): string;
export function placeOfText(text: string): PlaceSpec;
export function stretched(offsets: readonly (readonly [number, number])[], was: readonly number[], now: readonly number[]): [number, number][];
