// The simplifier's worker (a browser's Web Worker): `coarsen` of `simplify.ts`, off the page's thread. It holds nothing between requests.
import { coarsen } from "./simplify.ts";
import type { SimplifyReply, SimplifyRequest } from "./simplifier.ts";

self.onmessage = (e: MessageEvent<SimplifyRequest>) => {
  const { key, positions, indices, target } = e.data;
  const surface = coarsen(positions, indices, target);
  const reply: SimplifyReply = { key, surface };
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(
    reply,
    surface ? [surface.positions.buffer, surface.normals.buffer, surface.indices.buffer] : [],
  );
};
