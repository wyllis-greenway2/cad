// The types of `phototrace.mjs` (`dec_scan_part`).
export type P2 = [number, number];
/** A piece of the drawing, millimetres, y up. An arc runs from p to q about c, counterclockwise if ccw. */
export type ScanPiece = { k: "seg"; p: P2; q: P2 } | { k: "arc"; c: P2; r: number; p: P2; q: P2; ccw: boolean } | { k: "circle"; c: P2; r: number };
export interface Traced { shapes: unknown; pieces: ScanPiece[]; /** the closed edges found, photo pixels */ loops: P2[][]; /** a point of the drawing to the photo */ toPhoto(p: P2): P2; /** the camera's slant was found and taken out */ tilted: boolean; /** the part is hardly told from what it lies on */ faint: boolean; /** a depth reading changed which pixels are the part */ deeper?: boolean; tol: number }
export function run(o: { data: Uint8ClampedArray; w: number; h: number; click?: P2 | null; widthMm: number; thrFactor?: number; tolPx?: number; tilt?: boolean; depth?: Float32Array | null }): Traced | null;
export function build(shapes: unknown, ops: unknown[], tol: number): ScanPiece[];
export function snap(shapes: unknown, tol: number, allow: { shape: number; size: number; position: number }): unknown[];
export function reach(level: number, tol: number): number;
export function sample(piece: ScanPiece, count?: number): P2[];
export function deviation(a: ScanPiece[], b: ScanPiece[]): number;
