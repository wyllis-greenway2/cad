// The simplified surfaces, made off the page's thread (`dec_render_ladder`, step 4): the page asks for a body's lower surface and goes on drawing; the answer comes when the worker has made it, and until then the body is drawn as its proxy. One answer for a name until it is forgotten; a late answer for a name that was forgotten is dropped. The worker is given (`Spawn`), so a test can stand a function in for it.
import type { Surface } from "./simplify.ts";

export interface SimplifyRequest {
  key: string;
  positions: Float32Array;
  indices: Uint32Array;
  /** the triangles wanted (about) */ target: number;
}
export interface SimplifyReply {
  key: string;
  /** null: nothing to simplify (it has no more than the target) */ surface: Surface | null;
}
export interface SimplifyTransport {
  post(m: SimplifyRequest): void;
  onMessage(cb: (r: SimplifyReply) => void): void;
  terminate(): void;
}
export type SimplifySpawn = () => SimplifyTransport;

export function createSimplifier(spawn: SimplifySpawn) {
  let w: SimplifyTransport | null = null;
  const done = new Map<string, Surface | null>(),
    asked = new Set<string>();
  const start = (): SimplifyTransport => {
    if (w) return w;
    w = spawn();
    w.onMessage((r) => {
      if (asked.has(r.key)) done.set(r.key, r.surface);
    });
    return w;
  };
  return {
    /** the surface for a name: `undefined` while it is being made (it is asked for the first time this is called), `null` when there is nothing to make of it */
    get(key: string, positions: Float32Array, indices: Uint32Array, target: number): Surface | null | undefined {
      if (done.has(key)) return done.get(key);
      if (!asked.has(key)) {
        asked.add(key);
        start().post({ key, positions, indices, target });
      }
      return undefined;
    },
    /** the body this name was for is gone */
    forget(key: string): void {
      done.delete(key);
      asked.delete(key);
    },
    /** how many are being made now */
    pending: (): number => [...asked].filter((k) => !done.has(k)).length,
    dispose(): void {
      w?.terminate();
      w = null;
      done.clear();
      asked.clear();
    },
  };
}
