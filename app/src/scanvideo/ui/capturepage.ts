// The camera page (`dec_scan_fresh_link`): the camera's picture over the whole window, one line saying what to do, a see-through dome
// that fills as the object is filmed, and the buttons. It shows what it is told and says what the person did.
import { textButton, pillShape, guardOpenClicks } from "../../ui/look.ts";
import { C, LAYER, RADIUS, SPACE, fontOf } from "../../shared/style.ts";

export interface PageSays { main(): void; height(): void; add(): void; close(): void }
export interface Cell { row: number; sector: number; count: number }
export interface Dome { cells: Cell[]; turned: number; now: { row: number; sector: number } | null; words: string }

export interface PageView {
  /** the line at the top */ say: string;
  /** the words under it, while there is no camera picture to look at */ help: string;
  /** the main button's words; null: no button */ main: string | null;
  /** the height's button, for a phone that says no tilt; null: hidden */ height: string | null;
  /** "Add the last scan"; null: hidden */ add: string | null;
  /** 0 to 1, the bar over the buttons; null: none */ bar: number | null;
  dome: Dome | null;
}

export function createCapturePage(host: HTMLElement, say: PageSays) {
  const page = document.createElement("div");
  page.style.cssText = `position:fixed;inset:0;display:none;background:${C.page};z-index:${LAYER.page};font:${fontOf("page")};color:${C.ink};touch-action:manipulation`;
  host.appendChild(page);
  const armed = guardOpenClicks(page);
  for (const type of ["pointerdown", "pointerup", "wheel", "contextmenu", "click"]) page.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });

  const video = document.createElement("video");
  video.playsInline = true; video.muted = true;
  video.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain";
  const float = (extra: string): HTMLDivElement => {
    const d = document.createElement("div");
    d.style.cssText = `position:absolute;left:50%;transform:translateX(-50%);box-sizing:border-box;width:max-content;max-width:calc(100% - 24px);text-align:center;${extra}`;
    return d;
  };
  const line = float(`top:max(${SPACE.loose}, env(safe-area-inset-top));${pillShape({ shadow: true, bare: false, edge: C.line }, "height:auto;min-height:40px;white-space:normal;padding-top:6px;padding-bottom:6px")}`);
  line.setAttribute("role", "status");
  const help = float(`top:30%;padding:${SPACE.loose};border-radius:${RADIUS.card};background:${C.paper}`);
  const dome = document.createElement("div");
  dome.style.cssText = `position:absolute;right:${SPACE.close};bottom:76px;width:min(46vw, 46vh);pointer-events:none`;
  const bar = float(`bottom:64px;width:min(70vw, 420px);height:8px;border-radius:${RADIUS.small};background:${C.paper};overflow:hidden`);
  const fill = document.createElement("div");
  fill.style.cssText = `height:100%;background:${C.teal}`;
  bar.appendChild(fill);
  const foot = float(`bottom:max(${SPACE.loose}, env(safe-area-inset-bottom));display:flex;gap:${SPACE.row};justify-content:center`);
  const close = textButton("Close", { click: () => say.close() });
  const height = textButton("Low", { click: () => say.height() });
  const add = textButton("Add the last scan", { click: () => say.add() });
  const main = textButton("Start", { tone: "primary", click: () => say.main() });
  foot.append(close, height, add, main);
  page.append(video, line, help, dome, bar, foot);
  // while the page is up the keys are its own: Escape leaves, and none reaches the model behind it
  const keys = (e: KeyboardEvent): void => { e.stopPropagation(); if (e.key === "Escape") say.close(); };

  const set = (el: HTMLElement, text: string | null): void => { el.style.display = text ? "" : "none"; if (text && el.textContent !== text) el.textContent = text; };
  let drawn = "";
  return {
    video,
    open(): void { armed(); page.style.display = "block"; addEventListener("keydown", keys, true); },
    close(): void { page.style.display = "none"; removeEventListener("keydown", keys, true); },
    show(v: PageView): void {
      set(line, v.say); set(help, v.help); set(main, v.main); set(height, v.height); set(add, v.add);
      bar.style.display = v.bar == null ? "none" : "block";
      if (v.bar != null) fill.style.width = `${Math.round(100 * Math.min(1, v.bar))}%`;
      const svg = v.dome ? domeSvg(v.dome) : "";
      if (svg !== drawn) { dome.innerHTML = svg; drawn = svg; }
    },
  };
}

/** A see-through dome over the object, the person at the front. It turns as the card turns. */
function domeSvg(d: Dome): string {
  const lean = 40 * Math.PI / 180, edge = [0, 28, 52, 84];
  const at = (turn: number, up: number): [number, number, number] => {
    const a = (turn - 90) * Math.PI / 180, e = up * Math.PI / 180;
    const x = Math.cos(e) * Math.cos(a), y = Math.cos(e) * Math.sin(a), z = Math.sin(e);
    return [x * 90, -(y * Math.sin(lean) + z * Math.cos(lean)) * 90, z * Math.sin(lean) - y * Math.cos(lean)];
  };
  const patches = d.cells.map(({ row, sector, count }) => {
    const to = d.turned - sector * 30, from = to - 30;
    const ring: [number, number, number][] = [];
    for (let i = 0; i <= 4; i++) ring.push(at(from + i * 7.5, edge[row]!));
    for (let i = 4; i >= 0; i--) ring.push(at(from + i * 7.5, edge[row + 1]!));
    const depth = ring.reduce((sum, q) => sum + q[2], 0) / ring.length;
    const now = d.now?.row === row && d.now.sector === sector;
    const fill = count >= 2 ? C.teal : count ? C.amber : C.faded;
    return { depth: now ? 9 : depth, svg: `<path d="M${ring.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join("L")}Z" style="fill:${fill};stroke:${now ? C.amber : C.paper}" fill-opacity="${count ? (depth > 0 ? 0.8 : 0.45) : depth > 0 ? 0.25 : 0.12}" stroke-width="${now ? 4 : 0.7}"/>` };
  });
  patches.sort((a, b) => a.depth - b.depth);
  const words = d.words.replace(/[&<>]/g, "");
  return `<svg viewBox="-100 -96 200 176" width="100%" aria-hidden="true">${patches.map((p) => p.svg).join("")}<text y="76" font-size="15" text-anchor="middle" style="fill:${C.ink};stroke:${C.paper};paint-order:stroke" stroke-width="3">${words}</text></svg>`;
}
