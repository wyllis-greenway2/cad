// The window that sets the front and side pictures level (`dec_scan_views`): the two objects side by side at one height, with level lines that
// are dragged, in each picture, to the same feature. It only says where the lines were put.
import { textButton, WINDOW } from "../../ui/look.ts";
import { LAYER, SPACE, V } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import type { Slot } from "./viewspanel.ts";

type Lines = [number, number][];
// the pictures' height on the screen at most, the gap between them, the room beside them for the lines' numbers, how near a line a press takes
// it (all px), and how close two lines may come (a share of the height)
const TALL = 560, GAP = 60, SIDE = 24, REACH = 22, APART = 0.04;

export function createLineUp(host: HTMLElement) {
  const back = document.createElement("div");
  back.style.cssText = `position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:${LAYER.dialog}`;
  const card = document.createElement("div");
  card.style.cssText = `${WINDOW};display:flex;flex-direction:column;align-items:center;gap:${SPACE.row};padding:${SPACE.wide};user-select:none;-webkit-user-select:none`;
  const hint = document.createElement("div");
  hint.textContent = t("Drag each line to the same feature in both pictures.");
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "touch-action:none;cursor:ns-resize";
  const bar = document.createElement("div");
  bar.style.cssText = `display:flex;gap:${SPACE.row};align-self:flex-end`;
  let lines: Lines = [], done: ((lines: Lines) => void) | null = null;
  let pictures: { image: HTMLCanvasElement; x: number; w: number }[] = [], tall = TALL, wide = 0;
  const close = (): void => { back.style.display = "none"; done = null; removeEventListener("keydown", key, true); };
  const key = (e: KeyboardEvent): void => { if (e.key !== "Escape") return; e.stopPropagation(); close(); };
  bar.append(
    textButton("Reset", { click: () => { lines = lines.map(([s]): [number, number] => [s, s]); draw(); } }),
    textButton("Cancel", { click: close }),
    textButton("Done", { tone: "primary", click: () => { const say = done; close(); say?.(lines); } }),
  );
  card.append(hint, canvas, bar);
  back.append(card);
  host.appendChild(back);
  for (const type of ["pointerdown", "pointerup", "wheel", "contextmenu", "click"]) back.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu" || type === "wheel") e.preventDefault(); });

  /** a picture's object alone, what is around it faded */
  function cut({ picture, box, mask }: Slot): HTMLCanvasElement {
    const [bx, by, bw, bh] = box!, out = document.createElement("canvas");
    out.width = bw; out.height = bh;
    const g = out.getContext("2d")!;
    g.drawImage(picture, bx, by, bw, bh, 0, 0, bw, bh);
    const pixels = g.getImageData(0, 0, bw, bh);
    for (let i = 0; i < mask!.length; i++) if (!mask![i]) pixels.data[4 * i + 3] = 40;
    g.putImageData(pixels, 0, 0);
    return out;
  }
  function draw(): void {
    const g = canvas.getContext("2d")!, ratio = canvas.width / wide;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, wide, tall);
    for (const p of pictures) g.drawImage(p.image, p.x, 0, p.w, tall);
    const [a, b] = pictures;
    if (!a || !b) return;
    g.font = "bold 13px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    lines.forEach(([s, v], i) => {
      // (slanted between the pictures: a level line says the two already agree there)
      for (const [colour, width] of [[V.paper, 5], [V.teal, 2]] as const) {
        g.strokeStyle = colour; g.lineWidth = width; g.beginPath();
        g.moveTo(a.x, s * tall); g.lineTo(a.x + a.w, s * tall); g.lineTo(b.x, v * tall); g.lineTo(b.x + b.w, v * tall);
        g.stroke();
      }
      g.fillStyle = V.teal;
      g.fillText(String(i + 1), a.x - SIDE / 2, s * tall);
      g.fillText(String(i + 1), b.x + b.w + SIDE / 2, v * tall);
    });
  }
  // the line being dragged, and in which picture (0 front, 1 side)
  let held: [number, 0 | 1] | null = null;
  const at = (e: PointerEvent): [number, number] => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener("pointerdown", (e) => {
    const [x, y] = at(e), side = x > pictures[1]!.x - GAP / 2 ? 1 : 0;
    let best = -1, near = REACH;
    lines.forEach((line, i) => { const off = Math.abs(line[side] * tall - y); if (off < near) { near = off; best = i; } });
    if (best < 0) return;
    held = [best, side];
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!held) return;
    const [i, side] = held, lowest = (lines[i - 1]?.[side] ?? -APART) + APART, highest = (lines[i + 1]?.[side] ?? 1 + APART) - APART;
    lines[i]![side] = Math.min(highest, Math.max(lowest, Math.min(1, Math.max(0, at(e)[1] / tall))));
    draw();
  });
  for (const type of ["pointerup", "pointercancel"] as const) canvas.addEventListener(type, () => { held = null; });

  return {
    open(front: Slot, side: Slot, from: Lines, say: (lines: Lines) => void): void {
      lines = from.map(([s, v]): [number, number] => [s, v]); done = say; held = null;
      const images = [cut(front), cut(side)], across = images.reduce((sum, i) => sum + i.width / i.height, 0);
      tall = Math.round(Math.min(TALL, innerHeight - 180, (innerWidth - 4 * SIDE - GAP) / across));
      let x = SIDE;
      pictures = images.map((image) => { const p = { image, x, w: (tall * image.width) / image.height }; x += p.w + GAP; return p; });
      wide = Math.ceil(x - GAP + SIDE);
      const ratio = Math.min(2, devicePixelRatio || 1);
      canvas.width = wide * ratio; canvas.height = tall * ratio;
      canvas.style.width = `${wide}px`; canvas.style.height = `${tall}px`;
      back.style.display = "flex";
      addEventListener("keydown", key, true);
      draw();
    },
    close,
  };
}
