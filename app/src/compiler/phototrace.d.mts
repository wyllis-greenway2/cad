// The types of `phototrace.mjs` (`dec_scan_part`).
export type P2 = [number, number];
/** A piece of the drawing, millimetres, y up. An arc runs from p to q about c, counterclockwise if ccw. */
export type ScanPiece = { k: "seg"; p: P2; q: P2 } | { k: "arc"; c: P2; r: number; p: P2; q: P2; ccw: boolean } | { k: "circle"; c: P2; r: number };
export interface Traced { shapes: unknown; pieces: ScanPiece[]; /** the closed edges found, photo pixels */ loops: P2[][]; /** a photo pixel to the drawing */ toSketch(p: P2): P2; tol: number }
export function blur(data: Uint8ClampedArray, w: number, h: number): Float32Array[];
export function run(o: { planes: Float32Array[]; w: number; h: number; click?: P2 | null; widthMm: number; thrFactor?: number; tolPx?: number }): Traced | null;
export function build(shapes: unknown, ops: unknown[], tol: number): ScanPiece[];
export function snap(shapes: unknown, tol: number, allow: { shape: number; size: number; position: number }): unknown[];
export function reach(level: number, tol: number): number;
export function sample(piece: ScanPiece, count?: number): P2[];
export function deviation(a: ScanPiece[], b: ScanPiece[]): number;
