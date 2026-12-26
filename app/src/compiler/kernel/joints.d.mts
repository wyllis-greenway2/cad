export interface Joint { on(p: number[]): boolean; to2d(p: number[]): number[]; from2d(at: number[]): number[]; way(p: number[]): number[] }
export interface Piece { holes: Cylinder[]; boxes: number[][][]; move: number[] }
export interface Cylinder { r: number; len: number; from: number[]; d: number[] }
export interface Join<P> { from: P; to: P; joint: Joint; face?: "from" | "to"; pair?: boolean; lines?: Set<number> }
export function flatJoint(o: number[], n: number[], within?: (p: number[]) => boolean): Joint;
export function roundJoint(a: number, centre: number[], radius: number, mid: number, half: number): Joint;
export function strokeCuts(draw: unknown[], min: number[], long: number): { quads: number[][][]; normals: number[][]; filled: Set<number>; planes: { joint: Joint; lines: Set<number> }[]; unit(p: number[]): number[] };
export function inStages(draw: unknown[]): [unknown[], unknown[][]];
export function heldPieces<P>(seam: unknown[], min: number[], pieces: P[], has: (piece: P, p: number[]) => boolean): Set<P>;
export function fanOf(rim: number[][], n: number[]): number[][][];
export function placeDowels<P extends Piece>(joins: Join<P>[], dowel: { dia: number; depth: number; clearance: number; wall: number } | undefined, how: { meshOf(p: P): { vertices: ArrayLike<number>; triangles: ArrayLike<number> }; solidRound(p: number[], d: number[], room: number, depth: number): boolean; trials?: [number, number] }): { placed: Cylinder[]; used: Set<number>; unkeyed: number };
