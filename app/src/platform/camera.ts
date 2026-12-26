// A trial (`q_photo_to_cad`): the live camera for Scan part. Frames are judged as they come (moved, blurred, dark, glare, surface detail) and
// the way the phone is turned says which side of the object it looks from. A browser gives a page the camera only over https or on localhost.
import type { Camera, Look } from "../shared/camera.ts";

export async function openCamera(): Promise<Camera | "insecure" | "refused"> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return "insecure";
  // (an iPhone gives the way it is turned only when asked from a press)
  const ask = (window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined)?.requestPermission;
  if (ask) await ask().catch(() => "denied");
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); } catch (e) { console.warn(e); return "refused"; }
  const video = document.createElement("video");
  video.muted = true; video.playsInline = true; video.autoplay = true;
  video.srcObject = stream;
  video.play().catch((e) => console.warn(e));
  let turned: Look | null = null;
  const onTurn = (e: DeviceOrientationEvent): void => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    const a = (e.alpha * Math.PI) / 180, b = (e.beta * Math.PI) / 180, g = (e.gamma * Math.PI) / 180;
    // the back camera looks along the phone's -z
    const x = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g));
    const y = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g));
    const z = -(Math.cos(b) * Math.cos(g));
    turned = { round: ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360, down: (Math.asin(Math.max(-1, Math.min(1, -z))) * 180) / Math.PI };
  };
  window.addEventListener("deviceorientation", onTurn);
  const small = document.createElement("canvas"), full = document.createElement("canvas");
  let before: Float32Array | null = null;
  return {
    video,
    read() {
      if (!video.videoWidth) return null;
      const k = 320 / Math.max(video.videoWidth, video.videoHeight);
      const w = (small.width = Math.round(video.videoWidth * k)), h = (small.height = Math.round(video.videoHeight * k));
      const c = small.getContext("2d", { willReadFrequently: true })!;
      c.drawImage(video, 0, 0, w, h);
      const d = c.getImageData(0, 0, w, h).data, v = new Float32Array(w * h);
      let light = 0, glare = 0, moved = 0, sum = 0, square = 0, n = 0;
      for (let i = 0; i < w * h; i++) {
        v[i] = d[i * 4]! * 0.3 + d[i * 4 + 1]! * 0.6 + d[i * 4 + 2]! * 0.1;
        light += v[i]!;
        if (v[i]! > 250) glare++;
        if (before?.length === v.length) moved += Math.abs(v[i]! - before[i]!);
      }
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x, l = 4 * v[i]! - v[i - 1]! - v[i + 1]! - v[i - w]! - v[i + w]!;
        sum += l; square += l * l; n++;
      }
      // surface detail: the share of small squares that are not one even tone
      let busy = 0, squares = 0;
      for (let y0 = 0; y0 + 16 <= h; y0 += 16) for (let x0 = 0; x0 + 16 <= w; x0 += 16) {
        let s = 0, q = 0;
        for (let y = y0; y < y0 + 16; y++) for (let x = x0; x < x0 + 16; x++) { const p = v[y * w + x]!; s += p; q += p * p; }
        squares++;
        if (q / 256 - (s / 256) ** 2 > 40) busy++;
      }
      const read = { moved: before?.length === v.length ? moved / v.length : 255, sharp: square / n - (sum / n) ** 2, light: light / v.length, glare: glare / v.length, detail: busy / squares };
      before = v;
      return read;
    },
    look: () => turned,
    take() {
      full.width = video.videoWidth; full.height = video.videoHeight;
      full.getContext("2d")!.drawImage(video, 0, 0);
      return new Promise((done) => full.toBlob(done, "image/jpeg", 0.95));
    },
    stop() {
      window.removeEventListener("deviceorientation", onTurn);
      for (const track of stream.getTracks()) track.stop();
      video.srcObject = null;
    },
  };
}
