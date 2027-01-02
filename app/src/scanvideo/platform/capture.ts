// The camera, the phone's tilt, the recording and the talk with the server (`dec_scan_fresh_link`). The server's side is `app/scanserver.ts`.

// The video is recorded from the camera itself at fewer pictures a second (drawing it by way of a canvas gave only 4 a
// second on the phone). Pausing where nothing was new lost the page across each gap, and with it every low view.
const FILM_FPS = 10, FILM_BITS = 2.5e6;

export interface Tilt { /** how far the phone looks down, degrees; null: the phone says nothing */ down: number | null; /** how far it is rolled from upright */ roll: number }
export interface Small { grey: Float32Array; w: number; h: number }

export interface Camera {
  video: HTMLVideoElement;
  tilt(): Tilt;
  /** A small grey copy of what the camera sees, its longer side `size`; null before the first picture. */
  grab(size: number): Small | null;
  /** `piece`: given each second's part of the video as it is recorded. */
  record(piece?: (part: Blob) => void): Promise<void>;
  /** What kind of video `record` makes here. */
  kind(): "webm" | "mp4";
  /** The video recorded since `record`. */
  stop(): Promise<{ type: "webm" | "mp4"; data: Blob }>;
  /** A small picture of what the camera sees, for the list of scans. */
  picture(): Promise<Blob | null>;
  off(): void;
}

export type CameraFault = "insecure" | "blocked" | "none";

export async function openCamera(video: HTMLVideoElement): Promise<{ camera: Camera } | { fault: CameraFault; why: string }> {
  const tilt: Tilt = { down: null, roll: 0 };
  const turned = (e: DeviceOrientationEvent): void => {
    if (e.beta == null || e.gamma == null) return;
    const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180;
    tilt.down = Math.asin(Math.max(-1, Math.min(1, Math.cos(b) * Math.cos(g)))) * 180 / Math.PI;
    // which way is up in the camera's picture (not defined when looking nearly straight down)
    const x = -Math.cos(b) * Math.sin(g), y = Math.sin(b);
    tilt.roll = Math.hypot(x, y) < 0.35 ? 0 : Math.atan2(x, y) * 180 / Math.PI - (screen.orientation?.angle ?? 0);
  };
  // iPhones ask the person before sharing tilt, and only from a tap (this is called from one)
  const asks = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
  void asks.requestPermission?.().catch(() => {});
  if (!navigator.mediaDevices) return { fault: "insecure", why: location.origin };
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } });
  } catch (e) { return { fault: (e as Error).name === "NotAllowedError" ? "blocked" : "none", why: (e as Error).message }; }
  addEventListener("deviceorientation", turned);
  video.srcObject = stream;
  await video.play().catch(() => {});
  const lock = await navigator.wakeLock?.request("screen").catch(() => null);
  const canvases = new Map<number, CanvasRenderingContext2D>();
  let recorder: MediaRecorder | null = null, chunks: Blob[] = [];
  const camera: Camera = {
    video,
    tilt: () => tilt,
    grab(size) {
      if (!video.videoWidth) return null;
      const s = size / Math.max(video.videoWidth, video.videoHeight);
      const w = Math.round(video.videoWidth * s), h = Math.round(video.videoHeight * s);
      let ink = canvases.get(size);
      if (!ink) { ink = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!; canvases.set(size, ink); }
      if (ink.canvas.width !== w || ink.canvas.height !== h) { ink.canvas.width = w; ink.canvas.height = h; }
      ink.drawImage(video, 0, 0, w, h);
      const rgba = ink.getImageData(0, 0, w, h).data, grey = new Float32Array(w * h);
      for (let i = 0; i < grey.length; i++) grey[i] = (rgba[4 * i]! + rgba[4 * i + 1]! + rgba[4 * i + 2]!) / 3;
      return { grey, w, h };
    },
    kind: () => (MediaRecorder.isTypeSupported("video/webm") ? "webm" : "mp4"),
    async record(piece) {
      // (the picture keeps one shape for the whole film: the screen is held as it is, where the browser allows that)
      const held = window.screen.orientation as (ScreenOrientation & { lock?: (type: string) => Promise<void> }) | undefined;
      void held?.lock?.(held.type)?.catch(() => {});
      const type = ["video/webm;codecs=vp9", "video/webm", "video/mp4"].find((x) => MediaRecorder.isTypeSupported(x));
      const film = stream.getVideoTracks()[0]!.clone();
      await film.applyConstraints({ frameRate: { max: FILM_FPS } }).catch(() => {});
      chunks = [];
      recorder = new MediaRecorder(new MediaStream([film]), { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: FILM_BITS });
      recorder.ondataavailable = (e) => { chunks.push(e.data); if (e.data.size) piece?.(e.data); };
      recorder.start(1000);
    },
    stop() {
      return new Promise((done) => {
        const r = recorder!;
        r.onstop = () => { r.stream.getTracks().forEach((x) => x.stop()); done({ type: r.mimeType.includes("mp4") ? "mp4" : "webm", data: new Blob(chunks, { type: r.mimeType }) }); };
        r.stop();
      });
    },
    picture() {
      // (the middle of the picture, where the object is)
      const c = document.createElement("canvas"), part = 0.6, k = 240 / Math.max(1, part * video.videoWidth, part * video.videoHeight);
      c.width = Math.round(part * video.videoWidth * k); c.height = Math.round(part * video.videoHeight * k);
      c.getContext("2d")!.drawImage(video, (1 - part) / 2 * video.videoWidth, (1 - part) / 2 * video.videoHeight, part * video.videoWidth, part * video.videoHeight, 0, 0, c.width, c.height);
      return new Promise((done) => c.toBlob(done, "image/jpeg", 0.7));
    },
    off() {
      try { window.screen.orientation?.unlock(); } catch { /* it was not held */ }
      removeEventListener("deviceorientation", turned);
      if (recorder && recorder.state !== "inactive") { recorder.onstop = null; recorder.stream.getTracks().forEach((x) => x.stop()); recorder.stop(); }
      stream.getTracks().forEach((x) => x.stop());
      video.srcObject = null;
      void lock?.release().catch(() => {});
    },
  };
  return { camera };
}

/** Pixels (red, green, blue, strength) as a picture an `img` can show. */
export function pictureOf(pixels: Uint8ClampedArray<ArrayBuffer>, w: number, h: number): string {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d")!.putImageData(new ImageData(pixels, w, h), 0, 0);
  return c.toDataURL();
}

/** A small picture from a video file, for the list of scans; null: the browser cannot read it. */
export function firstPicture(file: Blob): Promise<Blob | null> {
  return new Promise((done) => {
    const video = document.createElement("video"), url = URL.createObjectURL(file);
    const end = (picture: Blob | null): void => { clearTimeout(late); URL.revokeObjectURL(url); done(picture); };
    const late = setTimeout(() => end(null), 5000);
    video.muted = true; video.playsInline = true; video.preload = "auto";
    video.onerror = () => end(null);
    video.onloadeddata = () => {
      const c = document.createElement("canvas"), k = 240 / Math.max(1, video.videoWidth, video.videoHeight);
      c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
      c.getContext("2d")!.drawImage(video, 0, 0, c.width, c.height);
      c.toBlob(end, "image/jpeg", 0.7);
    };
    video.src = url;
  });
}

export interface ScanRecord { id: string; state: "waiting" | "working" | "done" | "failed" | "stopped" | "unknown"; step: number; steps: number; why: string; scale: number; picture: boolean; /** a rough model is there to be looked at */ preview: boolean; /** codes of what would make a better model */ notes?: string[]; /** the name the person gave it; none: it is called by when it was filmed */ name?: string }

export const newScanId = (): string => new Date().toISOString().slice(0, 19).replace(/\D/g, "-");

/** Sends one file of a scan; `progress` is told the share sent. */
export function sendFile(id: string, name: string, data: Blob | string, progress: (share: number) => void = () => {}): Promise<void> {
  return new Promise((done, fail) => {
    const ask = new XMLHttpRequest();
    ask.open("POST", `/__scan/save?session=${id}&name=${name}`);
    ask.upload.onprogress = (e) => { if (e.lengthComputable) progress(e.loaded / e.total); };
    ask.onload = () => (ask.status === 200 ? done() : fail(new Error(ask.responseText)));
    ask.onerror = () => fail(new Error("the server did not answer")); // i18n:ok a technical reason, said inside "The scan failed: {0}"
    ask.send(data);
  });
}
/**
 * Makes the model of a scan whose videos have arrived. `long`: the long side of its page in mm, when it is not A4 or Letter. `bytes`: the
 * object's video was sent while filming, and this is its size; false is answered when it did not all arrive and has to be sent whole.
 */
export async function startScan(id: string, long: number | null = null, bytes: number | null = null): Promise<boolean> {
  const r = await fetch(`/__scan/run?session=${id}${long ? `&long=${long}` : ""}${bytes == null ? "" : `&bytes=${bytes}`}`, { method: "POST" });
  if (r.status === 409) return false;
  if (!r.ok) throw new Error(await r.text());
  return true;
}
/** Has the server find the page while the object is filmed; false: it cannot, and the video is sent afterwards. */
export async function startLive(id: string, ext: "webm" | "mp4"): Promise<boolean> {
  try { return (await fetch(`/__scan/live?session=${id}&ext=${ext}`, { method: "POST" })).ok; } catch { return false; }
}
/** The `n`th part of the object's video; answered with how often of late the page was not found. */
export async function sendPiece(id: string, n: number, part: Blob): Promise<{ missed: number }> {
  const r = await fetch(`/__scan/chunk?session=${id}&n=${n}`, { method: "POST", body: part });
  if (!r.ok) throw new Error(await r.text());
  return (await r.json()) as { missed: number };
}
/** What the server saw in the empty page's video that could be better, as codes; none when it cannot say. Takes some seconds. */
export async function bareNotes(id: string): Promise<string[]> {
  try { return ((await (await fetch(`/__scan/bare?session=${id}`)).json()) as { notes?: string[] }).notes ?? []; } catch { return []; }
}
/** A scan dropped before it was finished: the server forgets it. */
export function renameScan(id: string, name: string): void { void fetch(`/__scan/name?session=${id}&label=${encodeURIComponent(name)}`, { method: "POST" }).catch(() => {}); }
export function cancelScan(id: string): void { void fetch(`/__scan/cancel?session=${id}`, { method: "POST" }).catch(() => {}); }
/** The scans the server keeps, newest first, whichever device filmed them; null: the server did not answer. */
export async function listScans(): Promise<ScanRecord[] | null> {
  try { return (await (await fetch("/__scan/list")).json()) as ScanRecord[]; } catch { return null; }
}
export const pictureUrl = (id: string): string => `/__scan/thumb?session=${id}`;
export async function scanModel(id: string, rough = false): Promise<Uint8Array> {
  const r = await fetch(`/__scan/model?session=${id}${rough ? "&rough=1" : ""}`);
  if (!r.ok) throw new Error(await r.text());
  return new Uint8Array(await r.arrayBuffer());
}
/** The CAD recipes the server read from a scan's video (`dec_video_to_cad`, `app/scancad/README.md`), as its `/cad` answers them; `sheet`: what the model was multiplied by. */
export interface CadFile { sheet: number; plans: { recipe: unknown; misfit: { model_to_seen: number; seen_to_model: number }; fits: boolean; notes: string[] }[] }
/** "working": it is being read; null: there is none (an old server, a scan it no longer has, a failure). */
export async function scanCad(id: string): Promise<CadFile | "working" | null> {
  try {
    const r = await fetch(`/__scan/cad?session=${id}`);
    if (r.status === 202) return "working";
    if (!r.ok) return null;
    const file = (await r.json()) as CadFile;
    return Array.isArray(file.plans) ? file : null;
  } catch { return null; }
}
