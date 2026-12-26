// A trial (`q_photo_to_cad`): the screen that takes a scan's pictures by itself. It says what is wrong with the view, shows which sides
// have been taken, and gives the pictures back when the person is done.
import { textButton, guardOpenClicks } from "./look.ts";
import { C, LAYER, SPACE, fontOf } from "../shared/style.ts";
import type { Camera, FrameRead, Look } from "../shared/camera.ts";

export interface Shot { blob: Blob; t: number; sharp: number }
const ENOUGH = 20, MOST = 100, ROUND = 12;

/** How far apart two ways of looking are, in degrees. */
function apart(a: Look, b: Look): number {
  const way = (l: Look): [number, number, number] => { const r = (l.round * Math.PI) / 180, d = (l.down * Math.PI) / 180; return [Math.cos(d) * Math.sin(r), Math.cos(d) * Math.cos(r), Math.sin(d)]; };
  const p = way(a), q = way(b);
  return (Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * 180) / Math.PI;
}

/** What to say about the view now; null: it is good to take. */
function fault(read: FrameRead): string | null {
  if (read.light < 45) return "Too dark: add light"; // i18n:ok a trial
  if (read.moved > 14) return "Slower: hold steadier"; // i18n:ok a trial
  if (read.detail < 0.2) return "Too plain: put newspaper under it"; // i18n:ok a trial
  return null;
}

export function runScanCamera(host: HTMLElement, camera: Camera): Promise<Shot[] | null> {
  const veil = document.createElement("div");
  veil.style.cssText = `position:fixed;inset:0;background:${C.paper};z-index:${LAYER.topButton};display:flex;flex-direction:column;font:${fontOf("page")};touch-action:none`;
  const top = document.createElement("div");
  top.style.cssText = `padding:${SPACE.loose};text-align:center`;
  const says = document.createElement("div"), count = document.createElement("div");
  top.append(says, count);
  camera.video.style.cssText = "flex:1;min-height:0;width:100%;object-fit:contain";
  const ring = document.createElement("canvas");
  ring.width = ring.height = 240;
  ring.style.cssText = "width:120px;height:120px;align-self:center";
  const bar = document.createElement("div");
  bar.style.cssText = `display:flex;gap:${SPACE.loose};justify-content:center;padding:${SPACE.loose}`;
  const shots: Shot[] = [], looks: Look[] = [];
  const began = performance.now();
  let over = false, last = 0, timer = 0;

  return new Promise((done) => {
    const armed = guardOpenClicks(veil);
    const finish = (result: Shot[] | null): void => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey, true);
      camera.stop();
      veil.remove();
      done(result);
    };
    const onKey = (e: KeyboardEvent): void => { e.stopPropagation(); if (e.key === "Escape") finish(null); };
    const use = textButton("Use these", { click: () => finish(shots) }); // i18n:ok a trial
    bar.append(textButton("Cancel", { click: () => finish(null) }), use);
    use.style.display = "none";
    veil.append(top, camera.video, ring, bar);
    for (const type of ["pointerdown", "wheel", "contextmenu"]) veil.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });
    host.appendChild(veil);
    window.addEventListener("keydown", onKey, true);
    armed();

    /** Twelve sides round, low and high, and the middle for straight down. */
    const draw = (now: Look | null): void => {
      const g = ring.getContext("2d")!;
      const colour = (c: string): string => getComputedStyle(veil).getPropertyValue(c.slice(4, -1)) || "gray";
      g.clearRect(0, 0, 240, 240);
      if (!looks.length && !now) return;
      const have = (from: number, down: (d: number) => boolean): boolean => looks.some((l) => down(l.down) && Math.floor(l.round / (360 / ROUND)) === from);
      g.lineWidth = 22;
      for (let i = 0; i < ROUND; i++) {
        const a = (i / ROUND) * 2 * Math.PI - Math.PI / 2, b = a + (2 * Math.PI) / ROUND - 0.08;
        for (const [radius, down] of [[104, (d: number) => d < 40], [74, (d: number) => d >= 40 && d < 70]] as const) {
          g.strokeStyle = colour(C.teal);
          g.globalAlpha = have(i, down) ? 1 : 0.18;
          g.beginPath(); g.arc(120, 120, radius, a, b); g.stroke();
        }
      }
      g.globalAlpha = looks.some((l) => l.down >= 70) ? 1 : 0.18;
      g.fillStyle = colour(C.teal);
      g.beginPath(); g.arc(120, 120, 40, 0, 7); g.fill();
      g.globalAlpha = 1;
      if (!now) return;
      const a = (now.round / 360) * 2 * Math.PI - Math.PI / 2, radius = now.down >= 70 ? 0 : now.down >= 40 ? 74 : 104;
      g.strokeStyle = colour(C.teal); g.lineWidth = 6;
      g.beginPath(); g.arc(120 + radius * Math.cos(a), 120 + radius * Math.sin(a), 14, 0, 7); g.stroke();
    };
    const missing = (): string => {
      const low = new Set(looks.filter((l) => l.down < 40).map((l) => Math.floor(l.round / (360 / ROUND)))).size;
      const high = new Set(looks.filter((l) => l.down >= 40 && l.down < 70).map((l) => Math.floor(l.round / (360 / ROUND)))).size;
      if (low < ROUND - 1) return "Circle slowly, low"; // i18n:ok a trial
      if (high < ROUND - 1) return "Now circle higher up"; // i18n:ok a trial
      if (!looks.some((l) => l.down >= 70)) return "Now look straight down"; // i18n:ok a trial
      return "All sides taken"; // i18n:ok a trial
    };

    const tick = async (): Promise<void> => {
      const read = camera.read(), now = camera.look();
      let note = "Starting the camera…"; // i18n:ok a trial
      if (read) {
        const wrong = fault(read);
        note = wrong ?? (now ? missing() : "Move slowly round the object"); // i18n:ok a trial
        if (!wrong && read.glare > 0.04) note = `${note} (strong glare)`; // i18n:ok a trial
        // a new way of looking; where the phone does not say which way, one picture a second while the view changes
        const fresh = now ? looks.every((l) => apart(l, now) >= 9) : performance.now() - last > 1000 && read.moved > 1.5;
        // (a blurred view is passed by: much less detail than the pictures already taken)
        const usual = shots.length > 4 ? [...shots].map((s) => s.sharp).sort((a, b) => a - b)[shots.length >> 1]! : 0;
        if (!wrong && fresh && shots.length < MOST && read.sharp >= 0.4 * usual) {
          const blob = await camera.take();
          if (over) return;
          if (blob) {
            last = performance.now();
            shots.push({ blob, t: (last - began) / 1000, sharp: read.sharp });
            if (now) looks.push(now);
          }
        }
      }
      says.textContent = note;
      count.textContent = shots.length >= MOST ? `${shots.length} pictures: that is all it takes` : `${shots.length} pictures${shots.length < ENOUGH ? `, at least ${ENOUGH}` : ""}`; // i18n:ok a trial
      use.style.display = shots.length >= ENOUGH ? "" : "none";
      draw(now);
      timer = window.setTimeout(() => void tick(), 200);
    };
    void tick();
  });
}
