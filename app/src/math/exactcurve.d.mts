export function expandKnots(knots: readonly number[], mults: readonly number[]): number[];
export function splineAt(e: { degree: number; poles: [number, number][]; weights?: number[] }, U: readonly number[], u: number): [number, number];
export function nativeAt(e: { first: number; last: number }, tau: number): number;
export function exactAt(e: import("../operation/part.ts").ExactSide, tau: number): [number, number];
