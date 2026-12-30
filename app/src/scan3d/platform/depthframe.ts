// The depth model (`dec_scan3d`). It is asked of the server the app came from first (`app/scandepthserver.ts`: the picture's numbers go there and
// the depth's come back); where there is none, or it fails, the model is run here in a sealed frame. The runtime is other people's code, so it is kept away from the app: an iframe with an
// origin of its own (no `allow-same-origin`: it cannot reach the projects or settings the browser keeps for the app) under a content policy
// that lets it open no connection. It is handed the runtime, the model and the picture's numbers, and hands back numbers. The work is done in a
// thread inside the frame, so the page is not held. It runs on the graphics card where the frame can reach one that can, else on the processor;
// whatever goes wrong on the card, the same picture is read again on the processor, and the card is left alone from then on (`shared/compute.ts`).

import { failureOf, runJob } from "../../shared/compute.ts";

export interface DepthAsk { data: Float32Array; w: number; h: number }
export interface DepthAnswer { data: Float32Array; w: number; h: number; /** read on the graphics card */ gpu: boolean; /** why it was not, in the browser's or the runtime's own words; empty when it was */ why: string; /** read by the server */ local?: boolean }

// the runtime's own text, exactly as published: asked for as an address the dev server would rewrite it
const runtimeText = async (): Promise<string> => (await import("../../../node_modules/onnxruntime-web/dist/ort.wasm.bundle.min.mjs?raw")).default;
const FILES = {
  wasm: new URL("../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm", import.meta.url),
  model: new URL("../model/depth-anything-v2-small.onnx", import.meta.url),
};
// the same library's build for the graphics card (twice the size, so fetched only where there is one)
const gpuRuntimeText = async (): Promise<string> => (await import("../../../node_modules/onnxruntime-web/dist/ort.webgpu.bundle.min.mjs?raw")).default;
const GPU_WASM = new URL("../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm", import.meta.url);

/** The thread inside the frame. */
const WORKER = `
let ort = null, session = null;
// whether there is a graphics card here that can run this model (it is kept in half-size numbers); a card drawn by the processor is none
const probe = async () => {
  try {
    if (!navigator.gpu) return "not offered to the sealed frame by this browser";
    const card = await Promise.race([navigator.gpu.requestAdapter({ powerPreference: "high-performance" }), new Promise((done) => setTimeout(done, 3000, null))]);
    if (!card) return "not found";
    if (card.isFallbackAdapter || (card.info && card.info.isFallbackAdapter)) return "only imitated by the processor";
    return card.features.has("shader-f16") ? "" : "without half-size numbers (shader-f16)";
  } catch (e) { return "refused: " + e; }
};
probe().then((why) => postMessage({ ready: true, gpu: !why, why }));
onmessage = async ({ data: ask }) => {
  try {
    if (ask.files) {
      ort = await import(URL.createObjectURL(new Blob([ask.files.runtime], { type: "text/javascript" })));
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmBinary = ask.files.wasm;
      session = await ort.InferenceSession.create(new Uint8Array(ask.files.model), { executionProviders: [ask.gpu ? "webgpu" : "wasm"] });
    }
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", ask.data, [1, 3, ask.h, ask.w]) });
    const depth = out[session.outputNames[0]];
    const data = new Float32Array(depth.data);
    postMessage({ id: ask.id, data, w: depth.dims[depth.dims.length - 1], h: depth.dims[depth.dims.length - 2] }, [data.buffer]);
  } catch (e) {
    postMessage({ id: ask.id, error: String(e) });
  }
};`;

const PAGE = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:">
<script>
const thread = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(WORKER)}], { type: "text/javascript" })));
thread.onmessage = (e) => parent.postMessage(e.data, "*");
thread.onerror = (e) => parent.postMessage({ error: e.message || "the depth thread stopped" }, "*");
addEventListener("message", (e) => { if (e.source === parent) thread.postMessage(e.data); });
</script>`;

/** How long an answer is waited for before the model is given up. */
const PATIENCE_MS = 240_000;

export function createDepthFrame(): { read(ask: DepthAsk): Promise<DepthAnswer | null>; /** the reading under way, and any asked for, are given up */ stop(): void } {
  let frame: Promise<{ f: HTMLIFrameElement; gpu: boolean }> | null = null, loaded = false, asked = 0, last: Promise<unknown> = Promise.resolve();
  /** counts up at each stop; and ends the wait for an answer that will not come */
  let stops = 0, giveUp: (() => void) | null = null;
  /** why this browser gives the frame no card (what a reading that failed on it says is in `shared/compute.ts`) */
  let reason = "";
  /** set once the server has not answered; and ends the asking of it */
  let noServer = false, hangUp: AbortController | null = null;
  async function served({ data, w, h }: DepthAsk): Promise<DepthAnswer | null> {
    const asking = (hangUp = new AbortController()), timer = setTimeout(() => asking.abort(), PATIENCE_MS);
    try {
      const got = await fetch(`/__depth?w=${w}&h=${h}`, { method: "POST", headers: { "x-depth": "1", "Content-Type": "application/octet-stream" }, body: data as Float32Array<ArrayBuffer>, signal: asking.signal });
      const dw = Number(got.headers.get("x-depth-width")), dh = Number(got.headers.get("x-depth-height"));
      if (!got.ok || !dw || !dh) return null;
      const depth = new Float32Array(await got.arrayBuffer());
      return depth.length === dw * dh ? { data: depth, w: dw, h: dh, gpu: false, why: "", local: true } : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  const drop = (): void => { void frame?.then(({ f }) => f.remove(), () => {}); frame = null; loaded = false; };
  /** The next message from the frame that `is` what is waited for. */
  const heard = <T>(from: () => Window | null, is: (m: Record<string, unknown>) => boolean): Promise<T> => new Promise((done, fail) => {
    const end = (): void => { removeEventListener("message", hear); clearTimeout(timer); };
    const hear = (e: MessageEvent): void => { if (e.source !== from() || !is(e.data)) return; end(); done(e.data as T); };
    const timer = setTimeout(() => { end(); fail(new Error("the depth model did not answer")); /* i18n:ok only logged */ }, PATIENCE_MS);
    giveUp = () => { end(); fail(new Error("the reading was stopped")); /* i18n:ok only logged */ };
    addEventListener("message", hear);
  });
  const open = (): Promise<{ f: HTMLIFrameElement; gpu: boolean }> => {
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts"); // (never with allow-same-origin: that would unseal it)
    f.style.display = "none";
    f.srcdoc = PAGE;
    const ready = heard<{ gpu: boolean; why?: string }>(() => f.contentWindow, (m) => m.ready === true || (m.id === undefined && typeof m.error === "string"));
    document.body.appendChild(f);
    return ready.then(({ gpu, why }) => {
      if (!gpu) reason = why ?? "";
      // (said in the browser's console, to tell why a panel was read on the processor)
      console.info(`Scan 3 depth model: graphics card ${gpu ? "usable" : why}; this page ${"gpu" in navigator ? "has" : "has no"} WebGPU`); // i18n:ok only logged
      return { f, gpu: gpu === true };
    });
  };
  const file = async (url: URL): Promise<ArrayBuffer> => {
    const got = await fetch(url);
    if (!got.ok) throw new Error(`${url.pathname}: ${got.status}`);
    return got.arrayBuffer();
  };
  function sound(data: Float32Array): boolean {
    let low = Infinity, high = -Infinity;
    for (const v of data) { if (!Number.isFinite(v)) return false; low = Math.min(low, v); high = Math.max(high, v); }
    return high > low;
  }
  /** One reading, on the card or on the processor; throws when it goes wrong. */
  async function on(card: boolean, ask: DepthAsk, stopped: () => boolean): Promise<DepthAnswer> {
    const { f } = await (frame ??= open());
    const id = ++asked;
    // (the runtime and the model are handed over once, with the first picture: the thread keeps them)
    const files = loaded ? undefined : await Promise.all([card ? gpuRuntimeText() : runtimeText(), file(card ? GPU_WASM : FILES.wasm), file(FILES.model)]).then(([runtime, wasm, model]) => ({ runtime, wasm, model }));
    if (stopped()) throw new Error("the reading was stopped"); // i18n:ok only logged
    const began = performance.now();
    const answer = heard<DepthAnswer & { error?: string }>(() => f.contentWindow, (m) => m.id === id || (m.id === undefined && typeof m.error === "string"));
    f.contentWindow!.postMessage({ id, ...ask, gpu: card, files }, "*", files ? [files.wasm, files.model] : []);
    const got = await answer;
    if (got.error !== undefined) throw new Error(got.error);
    loaded = true;
    console.info(`Scan 3 depth model: ${ask.w} x ${ask.h} read on the ${card ? "graphics card" : "processor"} in ${((performance.now() - began) / 1000).toFixed(1)} s`); // i18n:ok only logged
    const failure = failureOf("depth");
    return { ...got, gpu: card, why: card ? "" : failure ? `failed: ${failure}` : reason };
  }
  async function one(ask: DepthAsk, since: number): Promise<DepthAnswer | null> {
    const stopped = (): boolean => since !== stops;
    if (stopped()) return null;
    if (!noServer) {
      const got = await served(ask);
      if (stopped()) return null;
      if (got) return got;
      noServer = true;
    }
    let gpu = false;
    try { gpu = (await (frame ??= open())).gpu; }
    catch (e) { if (!stopped()) { console.warn("Scan 3 depth model:", e); drop(); } return null; }
    return runJob({ job: "depth", card: gpu ? () => on(true, ask, stopped) : null, processor: () => on(false, ask, stopped), sound: (a) => sound(a.data), reset: drop, stopped });
  }
  return {
    // one picture at a time, in the order asked
    read(ask) {
      const since = stops, next = last.then(() => one(ask, since));
      last = next;
      return next;
    },
    stop() {
      stops++;
      hangUp?.abort();
      // (the thread cannot be interrupted: its frame is taken away, and made again for the next picture)
      drop();
      giveUp?.();
    },
  };
}
