// A trial (`q_photo_to_cad`): a video of a flat part, turned into one straight-down picture of it. Here the video's frames are picked and sent
// to the computer that serves the app (`vite.config.ts`, `/__scan`), which works out where the camera was (`prototypes/scan-3d`). Only the dev
// server and the `BUILD=1` preview have that; the app offers it nowhere else.

export interface VideoFrame { blob: Blob; t: number; sharp: number }
export interface VideoFrames { frames: VideoFrame[]; meta: { duration: number; width: number; height: number } }
export interface ScanJob { state: "running" | "done" | "failed" | "none"; log: string }

const FRAMES = 100, TRIES = 3, LONG_SIDE = 1920;

/** Call from a press: the browser opens its picker only then. */
export function pickVideo(): Promise<File | null> {
  const input = document.createElement("input");
  input.type = "file"; input.accept = "video/*";
  return new Promise((done) => {
    input.onchange = () => done(input.files?.[0] ?? null);
    input.oncancel = () => done(null);
    input.click();
  });
}

const once = (target: EventTarget, event: string, ms: number): Promise<void> => new Promise((done, fail) => {
  const finish = (ok: boolean): void => { clearTimeout(timer); target.removeEventListener(event, good); target.removeEventListener("error", bad); if (ok) done(); else fail(new Error(event)); };
  const good = (): void => finish(true), bad = (): void => finish(false);
  const timer = setTimeout(bad, ms);
  target.addEventListener(event, good);
  target.addEventListener("error", bad);
});

/** How much fine detail a picture has: a blurred frame has little. */
function sharpness(video: HTMLVideoElement, small: HTMLCanvasElement): number {
  const k = 480 / Math.max(video.videoWidth, video.videoHeight);
  const w = (small.width = Math.round(video.videoWidth * k)), h = (small.height = Math.round(video.videoHeight * k));
  const g = small.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(video, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, v = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) v[i] = d[i * 4]! * 0.3 + d[i * 4 + 1]! * 0.6 + d[i * 4 + 2]! * 0.1;
  let sum = 0, square = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, l = 4 * v[i]! - v[i - 1]! - v[i + 1]! - v[i - w]! - v[i + w]!;
    sum += l; square += l * l; n++;
  }
  return square / n - (sum / n) ** 2;
}

/** The sharpest of a few moments in each slice of the video. Null: given up, as `wanted` asked. */
export async function videoFrames(file: File, step: (done: number, of: number) => void, wanted: () => boolean): Promise<VideoFrames | null> {
  const video = document.createElement("video"), small = document.createElement("canvas"), full = document.createElement("canvas");
  video.muted = true; video.playsInline = true; video.preload = "auto";
  video.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none"; // (some phones decode only what is on the page)
  document.body.appendChild(video);
  const src = URL.createObjectURL(file);
  try {
    const ready = once(video, "loadeddata", 20000);
    video.src = src;
    video.play().then(() => video.pause(), () => {});
    await ready;
    video.pause();
    if (!Number.isFinite(video.duration)) { const d = once(video, "durationchange", 8000); video.currentTime = 1e9; await d; }
    const long = video.duration;
    if (!(long > 0) || !video.videoWidth) throw new Error("video");
    const count = Math.min(FRAMES, Math.max(10, Math.floor(long * 10)));
    const k = Math.min(1, LONG_SIDE / Math.max(video.videoWidth, video.videoHeight));
    full.width = Math.round(video.videoWidth * k); full.height = Math.round(video.videoHeight * k);
    const frames: VideoFrame[] = [];
    for (let i = 0; i < count; i++) {
      let best: VideoFrame | null = null;
      for (let j = 0; j < TRIES; j++) {
        if (!wanted()) return null;
        const t = Math.max(0, Math.min(long - 0.05, ((i + (j + 0.5) / TRIES) / count) * long));
        if (Math.abs(video.currentTime - t) >= 0.001) { const done = once(video, "seeked", 8000); video.currentTime = t; await done; }
        const sharp = sharpness(video, small);
        if (best && sharp <= best.sharp) continue;
        full.getContext("2d")!.drawImage(video, 0, 0, full.width, full.height);
        const blob = await new Promise<Blob | null>((done) => full.toBlob(done, "image/jpeg", 0.95));
        if (!blob) throw new Error("frame");
        best = { blob, t, sharp };
      }
      frames.push(best!);
      step(i + 1, count);
    }
    return { frames, meta: { duration: long, width: video.videoWidth, height: video.videoHeight } };
  } finally {
    URL.revokeObjectURL(src);
    video.removeAttribute("src"); video.load(); video.remove();
  }
}

/** Sends the frames, then their list, which starts the work there. Gives the scan's name; null: given up. */
export async function sendScan({ frames, meta }: VideoFrames, step: (done: number, of: number) => void, wanted: () => boolean): Promise<string | null> {
  const name = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const put = async (file: string, body: BodyInit, type: string): Promise<void> => {
    const answer = await fetch(`/__scan/${name}/${file}`, { method: "PUT", headers: { "Content-Type": type }, body });
    if (!answer.ok) throw new Error(String(answer.status));
  };
  for (const [i, f] of frames.entries()) {
    if (!wanted()) return null;
    await put(`f${String(i).padStart(3, "0")}.jpg`, f.blob, "image/jpeg");
    step(i + 1, frames.length);
  }
  await put("scan.json", JSON.stringify({ video: meta, frames: frames.map((f, i) => ({ n: i, t: +f.t.toFixed(3), sharp: Math.round(f.sharp) })) }), "application/json");
  return name;
}

/** How the work on a scan stands; null: the computer did not answer. */
export async function scanJob(name: string): Promise<ScanJob | null> {
  try { return (await (await fetch(`/__scan/${name}/status`, { cache: "no-store" })).json()) as ScanJob; } catch { return null; }
}

const made = async (name: string, file: string): Promise<Uint8Array | null> => {
  try {
    const answer = await fetch(`/__scan/${name}/${file}`, { cache: "no-store" });
    return answer.ok ? new Uint8Array(await answer.arrayBuffer()) : null;
  } catch { return null; }
};
/** The straight-down picture the work ends with. */
export const scanTopView = (name: string): Promise<Uint8Array | null> => made(name, "top.jpg");
/** The rough solid it made (an STL whose longest side is 100), where it could. */
export const scanSolid = (name: string): Promise<Uint8Array | null> => made(name, "solid.stl");

/** The camera's path and the points, on a page of their own. */
export const openScanPoints = (name: string): void => { window.open(`/__scan/${name}/view.html`, "_blank"); };
