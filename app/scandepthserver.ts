// The server's side of Scan to Impression (`dec_scan3d`), at `/__depth` on the dev server and on the built copy that `tools/preview.sh` serves: the
// depth model run natively, on all of the machine's processor cores, where the browser has one thread. The exchange is what a real server would
// be given later: a picture's numbers in (`w`, `h` in the address; 3 x h x w floats), the depth's numbers out (floats, their size in two
// headers). Nothing is kept or written. Where this is not there, or fails, the page reads in the browser as before.
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";

type Ort = typeof import("onnxruntime-node");

// the model takes sides in steps of 14; nothing the page asks for is near these most
const STEP = 14, SIDE = 1400, POINTS = 1_600_000;

export function depthServer(root: string): (req: IncomingMessage, res: ServerResponse) => void {
  const model = resolve(root, "src", "scan3d", "model", "depth-anything-v2-small.onnx");
  let loaded: Promise<{ ort: Ort; session: Awaited<ReturnType<Ort["InferenceSession"]["create"]>> }> | null = null;
  // (one picture at a time: each uses every core)
  let queue: Promise<void> = Promise.resolve();
  const load = () => (loaded ??= import("onnxruntime-node").then(async (got) => {
    const ort = ((got as unknown as { default?: Ort }).default ?? got) as Ort;
    return { ort, session: await ort.InferenceSession.create(model) };
  }));

  async function answer(res: ServerResponse, body: Buffer, w: number, h: number): Promise<void> {
    if (res.destroyed) return; // (the person has given up while it waited)
    try {
      const { ort, session } = await load();
      const data = new Float32Array(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength));
      const out = await session.run({ [session.inputNames[0]!]: new ort.Tensor("float32", data, [1, 3, h, w]) });
      const depth = out[session.outputNames[0]!]!;
      const floats = Float32Array.from(depth.data as Float32Array);
      res.writeHead(200, { "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "x-depth-width": String(depth.dims.at(-1)), "x-depth-height": String(depth.dims.at(-2)) });
      res.end(Buffer.from(floats.buffer));
    } catch (e) {
      console.warn("Scan to Impression: the depth model did not run here, so the browser will:", e);
      loaded = null;
      res.writeHead(501).end();
    }
  }

  return (req, res) => {
    const asked = new URL(req.url ?? "/", "http://here").searchParams;
    const w = Number(asked.get("w")), h = Number(asked.get("h"));
    const fits = (n: number): boolean => Number.isInteger(n) && n >= STEP && n <= SIDE && n % STEP === 0;
    // (the header of its own keeps other sites' pages from asking: a browser sends it across sites only when told it may)
    if (req.method !== "POST" || req.headers["x-depth"] !== "1" || !fits(w) || !fits(h) || w * h > POINTS) return void res.writeHead(400).end();
    const want = 12 * w * h, parts: Buffer[] = [];
    let have = 0;
    req.on("data", (part: Buffer) => {
      have += part.length;
      if (have > want) return void req.destroy();
      parts.push(part);
    });
    req.on("end", () => {
      if (have !== want) return void res.writeHead(400).end();
      queue = queue.then(() => answer(res, Buffer.concat(parts), w, h));
    });
  };
}
