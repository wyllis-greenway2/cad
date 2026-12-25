// The mesh library (Manifold, `app/vendor/manifold/`), loaded once. Only this folder imports it (`inv_kernel_boundary`, `dec_mesh_bodies`).
import Module from "../../../../vendor/manifold/manifold.js";
import type { ManifoldToplevel } from "../../../../vendor/manifold/manifold.js";

let lib: ManifoldToplevel | null = null;
let loading: Promise<ManifoldToplevel> | null = null;

export function loadMeshLibrary(): Promise<ManifoldToplevel> {
  loading ??= (Module as () => Promise<ManifoldToplevel>)().then((m) => { m.setup(); lib = m; return m; });
  return loading;
}
export function meshLibrary(): ManifoldToplevel {
  if (!lib) throw new Error("the mesh library is not loaded yet"); // i18n:ok only a fault in the app raises it: every start of the kernel loads it first
  return lib;
}
