export interface MeshData { vertices: Float32Array; triangles: Uint32Array }
export function encodeMesh(mesh: MeshData): string;
export function decodeMesh(text: string): MeshData;
export function surfacesOfMesh(mesh: { vertices: ArrayLike<number>; triangles: ArrayLike<number> }): { vertices: number[]; triangles: number[]; cavity: boolean }[];
