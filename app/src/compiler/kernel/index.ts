// The one place the app gets a kernel from. To switch kernels, change this file (and the worker entry), nothing else.
import type { Kernel } from "./adapter.ts";
import { evaluateWithMesh, exportWithMesh, stepGraph, hasMeshBodies } from "./mesh/interpret.ts";
import { loadMeshLibrary } from "./mesh/lib.ts";
import type { KernelGraph } from "./adapter.ts";
import { KERNEL_NAME, init, evaluate, exportMesh, exportStep, exportViews } from "./occt/evaluate.mjs";

type Tess = Parameters<Kernel["evaluate"]>[1];
const exact = { evaluate: (graph: KernelGraph, tess?: Tess) => evaluate(graph, kernel.draft || kernel.lite ? { tolerance: 0.05, angular: 0.3, ...tess, ...(kernel.draft ? { draft: true } : {}), ...(kernel.lite ? { lite: true } : {}) } : tess) };

// A model with no mesh body goes straight to the exact kernel; one with mesh bodies goes through `mesh/` (`dec_mesh_bodies`), which asks the exact kernel for everything exact.
export const kernel: Kernel = {
  name: KERNEL_NAME,
  init: async (options) => { const [done] = await Promise.all([init(options), loadMeshLibrary()]); return done; },
  draft: false,
  lite: false,
  evaluate: (graph, tess) => (hasMeshBodies(graph) ? evaluateWithMesh(exact, graph, tess) : exact.evaluate(graph, tess)),
  exportMesh: (graph, quality) => Promise.resolve(hasMeshBodies(graph) ? exportWithMesh(exact, exportMesh, graph, quality) : exportMesh(graph, quality)),
  exportStep: async (graph, bodies, unit, schema, names) => {
    if (!hasMeshBodies(graph)) return exportStep(graph, bodies, unit, schema, names);
    const only = stepGraph(exact, graph, bodies);
    return "ok" in only ? only : exportStep(only.graph, only.bodies, unit, schema, names);
  },
  exportViews: (graph, requests) => Promise.resolve(hasMeshBodies(graph) ? { ok: false, error: "drawings are made of exact bodies: this model has mesh bodies, which cannot be drawn yet" } : exportViews(graph, requests)),
};
