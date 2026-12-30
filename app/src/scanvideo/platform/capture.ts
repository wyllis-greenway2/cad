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
  record(): Promise<void>;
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
    async record() {
      const type = ["video/webm;codecs=vp9", "video/webm", "video/mp4"].find((x) => MediaRecorder.isTypeSupported(x));
      const film = stream.getVideoTracks()[0]!.clone();
      await film.applyConstraints({ frameRate: { max: FILM_FPS } }).catch(() => {});
      chunks = [];
      recorder = new MediaRecorder(new MediaStream([film]), { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: FILM_BITS });
      recorder.ondataavailable = (e) => chunks.push(e.data);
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
      const c = document.createElement("canvas"), k = 240 / Math.max(1, video.videoWidth, video.videoHeight);
      c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
      c.getContext("2d")!.drawImage(video, 0, 0, c.width, c.height);
      return new Promise((done) => c.toBlob(done, "image/jpeg", 0.7));
    },
    off() {
      removeEventListener("deviceorientation", turned);
      if (recorder && recorder.state !== "inactive") { recorder.onstop = null; recorder.stream.getTracks().forEach((x) => x.stop()); recorder.stop(); }
      stream.getTracks().forEach((x) => x.stop());
      video.srcObject = null;
      void lock?.release().catch(() => {});
    },
  };
  return { camera };
}

export interface ScanRecord { id: string; state: "waiting" | "working" | "done" | "failed" | "stopped" | "unknown"; step: number; steps: number; why: string; scale: number; picture: boolean }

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
/** Makes the model of a scan whose videos have arrived; `long`: the long side of its page in mm, when it is not A4 or Letter. */
export async function startScan(id: string, long: number | null = null): Promise<void> {
  const r = await fetch(`/__scan/run?session=${id}${long ? `&long=${long}` : ""}`, { method: "POST" });
  if (!r.ok) throw new Error(await r.text());
}
/** The scans the server keeps, newest first, whichever device filmed them; null: the server did not answer. */
export async function listScans(): Promise<ScanRecord[] | null> {
  try { return (await (await fetch("/__scan/list")).json()) as ScanRecord[]; } catch { return null; }
}
export const pictureUrl = (id: string): string => `/__scan/thumb?session=${id}`;
export async function scanModel(id: string): Promise<Uint8Array> {
  const r = await fetch(`/__scan/model?session=${id}`);
  if (!r.ok) throw new Error(await r.text());
  return new Uint8Array(await r.arrayBuffer());
}
