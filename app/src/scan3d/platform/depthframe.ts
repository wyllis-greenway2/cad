// The depth model run in a sealed frame (`dec_scan3d`). The runtime is other people's code, so it is kept away from the app: an iframe with an
// origin of its own (no `allow-same-origin`: it cannot reach the projects or settings the browser keeps for the app) under a content policy
// that lets it open no connection. It is handed the runtime, the model and the picture's numbers, and hands back numbers. The work is done in a
// thread inside the frame, so the page is not held.

export interface DepthAsk { data: Float32Array; w: number; h: number }
export interface DepthAnswer { data: Float32Array; w: number; h: number }

// the runtime's own text, exactly as published: asked for as an address the dev server would rewrite it
const runtimeText = async (): Promise<string> => (await import("../../../node_modules/onnxruntime-web/dist/ort.wasm.bundle.min.mjs?raw")).default;
const FILES = {
  wasm: new URL("../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm", import.meta.url),
  model: new URL("../model/depth-anything-v2-small.onnx", import.meta.url),
};

/** The thread inside the frame. */
const WORKER = `
let ort = null, session = null;
onmessage = async ({ data: ask }) => {
  try {
    if (ask.files) {
      ort = await import(URL.createObjectURL(new Blob([ask.files.runtime], { type: "text/javascript" })));
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmBinary = ask.files.wasm;
      session = await ort.InferenceSession.create(new Uint8Array(ask.files.model), { executionProviders: ["wasm"] });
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
parent.postMessage({ ready: true }, "*");
</script>`;

/** How long an answer is waited for before the model is given up. */
const PATIENCE_MS = 240_000;

export function createDepthFrame(): { read(ask: DepthAsk): Promise<DepthAnswer | null>; /** the reading under way, and any asked for, are given up */ stop(): void } {
  let frame: Promise<HTMLIFrameElement> | null = null, loaded = false, asked = 0, last: Promise<unknown> = Promise.resolve();
  /** counts up at each stop; and ends the wait for an answer that will not come */
  let stops = 0, giveUp: (() => void) | null = null;
  const drop = (): void => { void frame?.then((f) => f.remove(), () => {}); frame = null; loaded = false; };
  /** The next message from the frame that `is` what is waited for. */
  const heard = <T>(from: () => Window | null, is: (m: Record<string, unknown>) => boolean): Promise<T> => new Promise((done, fail) => {
    const end = (): void => { removeEventListener("message", hear); clearTimeout(timer); };
    const hear = (e: MessageEvent): void => { if (e.source !== from() || !is(e.data)) return; end(); done(e.data as T); };
    const timer = setTimeout(() => { end(); fail(new Error("the depth model did not answer")); /* i18n:ok only logged */ }, PATIENCE_MS);
    giveUp = () => { end(); fail(new Error("the reading was stopped")); /* i18n:ok only logged */ };
    addEventListener("message", hear);
  });
  const open = (): Promise<HTMLIFrameElement> => {
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts"); // (never with allow-same-origin: that would unseal it)
    f.style.display = "none";
    f.srcdoc = PAGE;
    const ready = heard(() => f.contentWindow, (m) => m.ready === true);
    document.body.appendChild(f);
    return ready.then(() => f);
  };
  const file = async (url: URL): Promise<ArrayBuffer> => {
    const got = await fetch(url);
    if (!got.ok) throw new Error(`${url.pathname}: ${got.status}`);
    return got.arrayBuffer();
  };
  async function one(ask: DepthAsk, since: number): Promise<DepthAnswer | null> {
    if (since !== stops) return null;
    try {
      const f = await (frame ??= open());
      const id = ++asked;
      // (the runtime and the model are handed over once, with the first picture: the thread keeps them)
      const files = loaded ? undefined : await Promise.all([runtimeText(), file(FILES.wasm), file(FILES.model)]).then(([runtime, wasm, model]) => ({ runtime, wasm, model }));
      if (since !== stops) return null;
      const answer = heard<DepthAnswer & { error?: string }>(() => f.contentWindow, (m) => m.id === id || (m.id === undefined && typeof m.error === "string"));
      f.contentWindow!.postMessage({ id, ...ask, files }, "*", files ? [files.wasm, files.model] : []);
      const got = await answer;
      if (got.error !== undefined) throw new Error(got.error);
      loaded = true;
      return got;
    } catch (e) {
      if (since === stops) { console.warn("Scan 3 depth model:", e); drop(); }
      return null;
    }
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
      // (the thread cannot be interrupted: its frame is taken away, and made again for the next picture)
      drop();
      giveUp?.();
    },
  };
}
