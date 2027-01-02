// The surface detail (`dec_scan3d`): asked of the server the app came from (`app/scandetailserver.ts`), which has a surface-direction model where
// that computer can run one. The picture and its depth go there; the depth with the carving's fine shape in it comes back. There is none in the
// browser: where the server has none, or fails, the answer is null and the panel is made with the depth model alone.

// (as `compiler/relief.ts` has them: this layer does not import that one)
interface Pixels { data: Uint8ClampedArray; w: number; h: number }
interface Depth { data: Float32Array; w: number; h: number }

/** How long a panel is waited for (a graphics card takes far less; the processor, where it is allowed, some quarter of an hour). */
const PATIENCE_MS = 45 * 60 * 1000;
const ASK = { "x-detail": "1" };

export function createDetail(): { read(picture: Pixels, box: [number, number, number, number], depth: Depth, rise: number): Promise<Depth | null>; stop(): void } {
  let there: Promise<boolean> | null = null, hangUp: AbortController | null = null;
  const has = (): Promise<boolean> => (there ??= fetch("/__detail", { headers: ASK }).then((got) => got.status === 204, () => false));
  return {
    /** `depth` is the box's own depth at its own size; `rise` is the relief's depth over the panel's width. */
    async read(picture, [bx, by, bw, bh], depth, rise) {
      if (!(await has())) return null;
      const n = bw * bh, body = new Uint8Array(7 * n);
      for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
        const from = 4 * ((by + j) * picture.w + bx + i), to = 3 * (j * bw + i);
        body[to] = picture.data[from]!; body[to + 1] = picture.data[from + 1]!; body[to + 2] = picture.data[from + 2]!;
      }
      body.set(new Uint8Array(depth.data.buffer, depth.data.byteOffset, 4 * n), 3 * n);
      const asking = (hangUp = new AbortController()), timer = setTimeout(() => asking.abort(), PATIENCE_MS);
      try {
        const got = await fetch(`/__detail?w=${bw}&h=${bh}&rise=${rise}`, { method: "POST", headers: { ...ASK, "Content-Type": "application/octet-stream" }, body, signal: asking.signal });
        if (!got.ok) return null;
        const bytes = await got.arrayBuffer();
        return bytes.byteLength === 4 * n ? { data: new Float32Array(bytes), w: bw, h: bh } : null;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    },
    stop() { hangUp?.abort(); },
  };
}
