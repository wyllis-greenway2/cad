// The mesh an import step keeps (`params.data`: a closed shell for each body, `importfile.ts`) as one mesh: what the file doctor looks at, so its surfaces have the same numbers on the page and in the kernel.
import { decodeMesh, surfacesOfMesh } from "../kernel/occt/meshdata.mjs";

export function mergedShells(data: string): { vertices: number[]; triangles: number[]; /** for each triangle, its shell */ shell: number[]; /** for each shell, the body it belongs to, and whether it is a cavity of it */ body: number[]; cavity: boolean[] } {
  const vertices: number[] = [], triangles: number[] = [], shell: number[] = [];
  const body: number[] = [], cavity: boolean[] = [];
  data.split("|").filter(Boolean).forEach((part, n) => {
    // (a body with a sealed cavity is two surfaces: each is a shell of its own here)
    for (const m of surfacesOfMesh(decodeMesh(part))) {
      const at = vertices.length / 3, k = body.push(n) - 1;
      cavity.push(m.cavity);
      for (const v of m.vertices) vertices.push(v);
      // (a cavity faces into its hollow, as it does in the mesh)
      for (let i = 0; i < m.triangles.length; i += 3) { triangles.push(m.triangles[i]! + at, m.triangles[i + (m.cavity ? 2 : 1)]! + at, m.triangles[i + (m.cavity ? 1 : 2)]! + at); shell.push(k); }
    }
  });
  return { vertices, triangles, shell, body, cavity };
}
