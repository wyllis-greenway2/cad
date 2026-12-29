// The paint tool's palette (`dec_spray_paint`): tools, colours, the recent ones, a picture to cut stickers from, and two sliders. A card that stands over the foot of the view and lowers out of the way.
import { BAR_BTN, cardCss, textButton, onPress } from "../../ui/look.ts";
import { C, LAYER, SHADOW, SPACE, fontOf } from "../../shared/style.ts";
import { createViewer } from "./picture.ts";

export type PaintTool = "spray" | "sticker" | "stretch" | "blend" | "pick";
export interface Choice {
  tool: PaintTool;
  colour: [number, number, number];
  /** the brush's radius on the screen, pixels */
  size: number;
  strength: number;
  soft: number;
  /** how far the sticker is turned, radians anticlockwise */
  angle: number;
}

const TOOLS: [PaintTool, string][] = [["spray", "Spray"], ["sticker", "Sticker"], ["stretch", "Stretch"], ["blend", "Blend"], ["pick", "Pick"]]; // i18n:ok experimental paint tool, translated if it is kept
const SWATCHES = ["#000000", "#ffffff", "#7f7f7f", "#c0392b", "#e67e22", "#f1c40f", "#27ae60", "#16a085", "#2980b9", "#8e44ad", "#d98c8c", "#f3d3b5", "#e0ac7e", "#b9825a", "#7a4a2b", "#d4af37"];

const hex = (c: readonly number[]): string => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

export const SIZE = { least: 6, most: 220, start: 40 };

export function createPalette(host: HTMLElement, say: { changed(): void; open(): void; copied(stamp: { size: number; data: Uint8ClampedArray }): void }) {
  const choice: Choice = { tool: "spray", colour: rgb("#c0392b"), size: SIZE.start, strength: 0.8, soft: 0.4, angle: 0 };
  let recent: string[] = [];
  let picture: HTMLCanvasElement | null = null;

  const el = (tag: string, css: string, ...kids: (Node | string)[]): HTMLElement => { const e = document.createElement(tag); e.style.cssText = css; e.append(...kids); return e; };
  const row = (...kids: Node[]): HTMLElement => el("div", `display:flex;flex-wrap:wrap;align-items:center;gap:${SPACE.close};margin-top:${SPACE.close}`, ...kids);

  const card = el("div", cardCss(`position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--bar-h, 56px) + ${SPACE.loose});display:none;z-index:${LAYER.window};box-shadow:${SHADOW.frame};font:${fontOf("body")};width:min(440px, calc(100vw - 16px));max-height:calc(100vh - var(--bar-h, 56px) - 80px);overflow:auto;user-select:none;-webkit-user-select:none`));
  card.setAttribute("data-paint-palette", "");
  for (const ev of ["pointerdown", "pointerup", "pointermove", "wheel", "click", "contextmenu"]) card.addEventListener(ev, (e) => e.stopPropagation()); // (the view behind does not take them)

  // the button that raises and lowers the card, standing by itself when the card is down
  const lift = textButton("Palette ▴", {}); // i18n:ok experimental paint tool
  lift.style.cssText += `;position:fixed;right:12px;bottom:calc(var(--bar-h, 56px) + 12px);display:none;z-index:${LAYER.window}`;
  onPress(lift, () => raise(card.style.display === "none"));
  host.append(card, lift);

  const toolButtons = TOOLS.map(([tool, name]) => { const b = textButton(name, {}); onPress(b, () => { choice.tool = tool; refresh(); say.changed(); }); return [tool, b] as const; });
  const now = el("div", `width:${BAR_BTN}px;height:${BAR_BTN}px;border-radius:50%;border:2px solid ${C.teal};flex:none`);
  const swatch = (colour: string): HTMLElement => {
    const b = el("div", `width:24px;height:24px;border-radius:6px;background:${colour};border:1px solid ${C.line};cursor:pointer`);
    onPress(b, () => { setColour(rgb(colour)); if (choice.tool !== "spray") choice.tool = "spray"; refresh(); say.changed(); });
    return b;
  };
  const own = document.createElement("input");
  own.type = "color"; own.style.cssText = `width:40px;height:28px;padding:0;border:0;background:none`;
  own.addEventListener("input", () => { setColour(rgb(own.value)); refresh(); say.changed(); });
  own.addEventListener("change", () => remember(rgb(own.value)));
  const recentRow = row();

  const slider = (label: string, least: number, most: number, get: () => number, set: (v: number) => void): [HTMLElement, () => void] => {
    const input = document.createElement("input");
    input.type = "range"; input.min = String(least); input.max = String(most); input.style.flex = "1";
    input.addEventListener("input", () => { set(Number(input.value)); say.changed(); });
    const box = el("label", `display:flex;align-items:center;gap:${SPACE.close};flex:1 1 45%`, el("span", "min-width:56px", label), input);
    return [box, () => { input.value = String(Math.round(get())); }];
  };
  const sliders = [
    slider("Size", SIZE.least, SIZE.most, () => choice.size, (v) => { choice.size = v; }), // i18n:ok experimental paint tool
    slider("Strength", 5, 100, () => choice.strength * 100, (v) => { choice.strength = v / 100; }), // i18n:ok experimental paint tool
    slider("Soft edge", 0, 100, () => choice.soft * 100, (v) => { choice.soft = v / 100; }), // i18n:ok experimental paint tool
    slider("Turn", -180, 180, () => (choice.angle * 180) / Math.PI, (v) => { choice.angle = (v * Math.PI) / 180; }), // i18n:ok experimental paint tool
  ];

  const openButton = textButton("Open picture…", {}); // i18n:ok experimental paint tool
  openButton.addEventListener("click", () => say.open()); // (on the click itself: a file window opens only from one)
  const inHand = document.createElement("canvas");
  inHand.width = inHand.height = 64;
  inHand.style.cssText = `width:48px;height:48px;border-radius:50%;border:1px solid ${C.line};display:none`;

  // the picture, with the brush's circle on it: a press cuts out what the circle holds
  const board = el("div", `position:relative;margin-top:${SPACE.close};display:none;line-height:0;text-align:center`);
  const shown = document.createElement("canvas");
  shown.style.cssText = "max-width:100%;max-height:48vh;touch-action:none;cursor:crosshair";
  const ring = el("div", `position:absolute;border:2px solid ${C.teal};border-radius:50%;pointer-events:none;display:none;box-sizing:border-box;box-shadow:0 0 0 1px #0008`);
  board.append(shown, ring);
  let over: [number, number] | null = null;
  const drawRing = (): void => {
    ring.style.display = over ? "block" : "none";
    if (!over) return;
    const a = shown.getBoundingClientRect(), b = board.getBoundingClientRect(), r = choice.size;
    ring.style.left = `${over[0] - b.left - r}px`; ring.style.top = `${over[1] - b.top - r}px`; ring.style.width = ring.style.height = `${2 * r}px`;
    void a;
  };
  shown.addEventListener("pointermove", (e) => { over = [e.clientX, e.clientY]; drawRing(); });
  shown.addEventListener("pointerleave", () => { over = null; drawRing(); });
  shown.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    choice.size = Math.max(SIZE.least, Math.min(SIZE.most, choice.size * Math.exp(-Math.max(-150, Math.min(150, e.deltaY)) * 0.0015)));
    refresh(); drawRing();
  }, { passive: false });
  /** What the circle holds, `r` of the picture's own pixels round `x, y`: a sticker in hand, or the colour there. */
  function take(from: HTMLCanvasElement, x: number, y: number, r: number, as: "sticker" | "pick"): void {
    if (as === "pick") {
      const d = from.getContext("2d", { willReadFrequently: true })!.getImageData(Math.max(0, Math.min(from.width - 1, x)), Math.max(0, Math.min(from.height - 1, y)), 1, 1).data;
      setColour([d[0]!, d[1]!, d[2]!]); remember(choice.colour); choice.tool = "spray"; refresh(); say.changed();
      return;
    }
    // (at the picture's own fineness, 512 across at most)
    const size = Math.max(8, Math.min(512, Math.round(2 * r)));
    const cut = document.createElement("canvas");
    cut.width = cut.height = size;
    const g = cut.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(from, x - r, y - r, 2 * r, 2 * r, 0, 0, size, size);
    const h = inHand.getContext("2d")!;
    h.clearRect(0, 0, 64, 64); h.drawImage(cut, 0, 0, 64, 64);
    inHand.style.display = "block";
    choice.tool = "sticker"; choice.angle = 0;
    say.copied({ size, data: g.getImageData(0, 0, size, size).data });
    refresh();
    raise(false); // (out of the way, to paste it)
  }
  shown.addEventListener("pointerup", (e) => {
    if (!picture) return;
    const box = shown.getBoundingClientRect(), k = picture.width / box.width;
    take(picture, (e.clientX - box.left) * k, (e.clientY - box.top) * k, Math.max(1, choice.size * k), choice.tool === "pick" ? "pick" : "sticker");
  });
  const resize = (factor: number): void => { choice.size = Math.max(SIZE.least, Math.min(SIZE.most, choice.size * factor)); refresh(); say.changed(); };
  const viewer = createViewer(host, { size: () => choice.size, resize, take });
  const full = textButton("Full screen", {}); // i18n:ok experimental paint tool
  full.style.display = "none";
  onPress(full, () => { if (picture) viewer.open(picture, choice.tool === "pick" ? "pick" : "sticker"); });

  card.append(
    row(...toolButtons.map(([, b]) => b)),
    row(now, ...SWATCHES.map(swatch), own),
    recentRow,
    row(...sliders.map(([box]) => box)),
    row(openButton, full, inHand),
    board,
  );

  function setColour(c: [number, number, number]): void { choice.colour = c; }
  function remember(c: readonly number[]): void {
    const h = hex(c);
    recent = [h, ...recent.filter((r) => r !== h)].slice(0, 12);
    recentRow.replaceChildren(el("span", "min-width:56px", "Recent"), ...recent.map(swatch)); // i18n:ok experimental paint tool
  }
  function refresh(): void {
    for (const [tool, b] of toolButtons) { const on = tool === choice.tool; b.setAttribute("aria-pressed", String(on)); b.style.outline = on ? `2px solid ${C.teal}` : "none"; }
    now.style.background = hex(choice.colour);
    own.value = hex(choice.colour);
    for (const [, set] of sliders) set();
  }
  function raise(up: boolean): void {
    card.style.display = up ? "block" : "none";
    lift.textContent = up ? "Palette ▾" : "Palette ▴"; // i18n:ok experimental paint tool
    lift.style.bottom = "calc(var(--bar-h, 56px) + 12px)";
    refresh();
  }
  remember(choice.colour);

  return {
    choice,
    refresh,
    raise,
    remember,
    pickColour(c: [number, number, number]): void { setColour(c); remember(c); refresh(); },
    setPicture(canvas: HTMLCanvasElement): void { picture = canvas; shown.width = canvas.width; shown.height = canvas.height; shown.getContext("2d")!.drawImage(canvas, 0, 0); board.style.display = "block"; full.style.display = ""; viewer.open(canvas, choice.tool === "pick" ? "pick" : "sticker"); },
    viewing: (): boolean => viewer.up,
    shutViewer(): void { viewer.shut(); },
    show(): void { lift.style.display = "inline-flex"; raise(true); },
    hide(): void { viewer.shut(); card.style.display = "none"; lift.style.display = "none"; },
  };
}
