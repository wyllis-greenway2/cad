// The mesh an import step keeps (`params.data`: a closed shell for each body, `importfile.ts`) as one mesh: what the file doctor looks at, so its surfaces have the same numbers on the page and in the kernel.
import { decodeMesh } from "../kernel/occt/meshdata.mjs";

export function mergedShells(data: string): { vertices: number[]; triangles: number[]; /** for each triangle, its shell */ shell: number[] } {
  const vertices: number[] = [], triangles: number[] = [], shell: number[] = [];
  data.split("|").filter(Boolean).forEach((part, n) => {
    const m = decodeMesh(part), at = vertices.length / 3;
    for (const v of m.vertices) vertices.push(v);
    for (const t of m.triangles) triangles.push(t + at);
    for (let i = 0; i < m.triangles.length; i += 3) shell.push(n);
  });
  return { vertices, triangles, shell };
}
