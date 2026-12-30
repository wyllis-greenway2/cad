// The paint tool's palette (`dec_spray_paint`): tools, colours, the recent ones, a picture to cut stickers from, and sliders. A window of the left, where the History list stands; its button and the one that
// leaves painting stand in the bar.
import { BAR_BTN, textButton, onPress } from "../../ui/look.ts";
import { panelShell, panelTitle } from "../../ui/panelkit.ts";
import { C, SPACE } from "../../shared/style.ts";
import { createViewer } from "./picture.ts";

export type PaintTool = "spray" | "sticker" | "cage" | "stretch" | "blend" | "pick";
export type Reach = "all" | "raised" | "hollow";
export type Effect = "fill" | "age" | "light" | "fade";
export interface Choice {
  /** which places the brush and Fill paint, and how much only the most marked of them */
  reach: Reach;
  picky: number;
  tool: PaintTool;
  colour: [number, number, number];
  /** the brush's radius on the screen, pixels */
  size: number;
  strength: number;
  soft: number;
  /** passing again adds more, as an airbrush does */
  build: boolean;
  /** how far the blend smears, 0 to 1: how many times over each dab averages a corner with its neighbours */
  spread: number;
  /** how far the sticker is turned, radians anticlockwise */
  angle: number;
}

const TOOLS: [PaintTool, string][] = [["spray", "Spray"], ["sticker", "Sticker"], ["cage", "Cage"], ["stretch", "Stretch"], ["blend", "Blend"], ["pick", "Pick"]]; // i18n:ok experimental paint tool, translated if it is kept
const SWATCHES = ["#000000", "#ffffff", "#7f7f7f", "#c0392b", "#e67e22", "#f1c40f", "#27ae60", "#16a085", "#2980b9", "#8e44ad", "#d98c8c", "#f3d3b5", "#e0ac7e", "#b9825a", "#7a4a2b", "#d4af37"];

const hex = (c: readonly number[]): string => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

/** brushes to start from: size on the screen (radius), how blurred the edge is, how much it covers */
const BRUSHES: [name: string, size: number, soft: number, opacity: number, build: boolean][] = [["Pencil", 2, 0, 1, false], ["Marker", 12, 0.08, 1, false], ["Brush", 40, 0.45, 1, false], ["Airbrush", 70, 1, 0.8, true]]; // i18n:ok experimental paint tool

export const SIZE = { least: 1, most: 220, start: 40 };

export function createPalette(host: HTMLElement, say: { effect(which: Effect): void; changed(): void; open(): void; exit(): void; copied(stamp: { size: number; data: Uint8ClampedArray }): void }) {
  // (each tool keeps its own strength and edge: a sticker goes on in full colour with a clean rim)
  const worked: Record<PaintTool, [strength: number, soft: number]> = { spray: [0.8, 0.4], sticker: [1, 0.06], cage: [1, 0], stretch: [1, 0], blend: [0.6, 0.5], pick: [1, 0] };
  const choice: Choice = {
    tool: "spray", colour: rgb("#c0392b"), size: SIZE.start, angle: 0, build: false, reach: "all", picky: 0.3, spread: 0.35,
    get strength() { return worked[this.tool][0]; }, set strength(v) { worked[this.tool][0] = v; },
    get soft() { return worked[this.tool][1]; }, set soft(v) { worked[this.tool][1] = v; },
  };
  let recent: string[] = [];
  let picture: HTMLCanvasElement | null = null;

  const el = (tag: string, css: string, ...kids: (Node | string)[]): HTMLElement => { const e = document.createElement(tag); e.style.cssText = css; e.append(...kids); return e; };
  const row = (...kids: Node[]): HTMLElement => el("div", `display:flex;flex-wrap:wrap;align-items:center;gap:${SPACE.close};margin-top:${SPACE.close}`, ...kids);

  const card = panelShell(host, "paint", () => raise(false)); // (the corner's cross lowers it; painting goes on)
  card.setAttribute("data-paint-palette", "");
  card.addEventListener("pointermove", (e) => e.stopPropagation());

  // in the bar: the palette up or down, and the way out of painting
  const lift = textButton("Palette", {}), exit = textButton("Exit paint", {}); // i18n:ok experimental paint tool
  for (const b of [lift, exit]) { b.style.display = "none"; b.style.flex = "none"; b.style.whiteSpace = "nowrap"; }
  onPress(lift, () => raise(card.style.display === "none"));
  onPress(exit, () => say.exit());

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
    const box = el("label", `display:flex;align-items:center;gap:${SPACE.close};flex:1 1 100%`, el("span", "min-width:56px", label), input);
    return [box, () => { input.value = String(Math.round(get())); }];
  };
  const sliders = [
    slider("Size", SIZE.least, SIZE.most, () => choice.size, (v) => { choice.size = v; }), // i18n:ok experimental paint tool
    slider("Opacity", 1, 100, () => choice.strength * 100, (v) => { choice.strength = v / 100; }), // i18n:ok experimental paint tool
    slider("Soft edge", 0, 100, () => choice.soft * 100, (v) => { choice.soft = v / 100; }), // i18n:ok experimental paint tool
    slider("Turn", -180, 180, () => (choice.angle * 180) / Math.PI, (v) => { choice.angle = (v * Math.PI) / 180; }), // i18n:ok experimental paint tool
  ];

  const brushes = BRUSHES.map(([name, size, soft, opacity, build]) => {
    const b = textButton(name, {});
    onPress(b, () => { choice.tool = "spray"; choice.size = size; choice.soft = soft; choice.strength = opacity; choice.build = build; refresh(); say.changed(); });
    return b;
  });

  const reaches = ([["all", "Everywhere"], ["raised", "Raised"], ["hollow", "Hollows"]] as [Reach, string][]).map(([reach, name]) => { // i18n:ok experimental paint tool
    const b = textButton(name, {});
    onPress(b, () => { choice.reach = reach; refresh(); say.changed(); });
    return [reach, b] as const;
  });
  const [pickyBox, setPicky] = slider("Only the most", 0, 100, () => choice.picky * 100, (v) => { choice.picky = v / 100; }); // i18n:ok experimental paint tool
  const [spreadBox, setSpread] = slider("Spread", 0, 100, () => choice.spread * 100, (v) => { choice.spread = v / 100; }); // i18n:ok experimental paint tool
  const effects = ([["fill", "Fill"], ["age", "Age"], ["light", "Top light"], ["fade", "Height fade"]] as [Effect, string][]).map(([which, name]) => { // i18n:ok experimental paint tool
    const b = textButton(name, {});
    onPress(b, () => say.effect(which));
    return b;
  });
  const heading = (text: string): HTMLElement => el("div", `margin-top:${SPACE.loose}`, text);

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
    panelTitle("Spray paint"), // i18n:ok experimental paint tool
    row(...toolButtons.map(([, b]) => b)),
    row(...brushes),
    row(now, ...SWATCHES.map(swatch), own),
    recentRow,
    row(...sliders.map(([box]) => box), spreadBox),
    heading("Paint on"), // i18n:ok experimental paint tool
    row(...reaches.map(([, b]) => b)),
    row(pickyBox),
    heading("Whole model, at this opacity"), // i18n:ok experimental paint tool
    row(...effects),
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
    for (const [reach, b] of reaches) { const on = reach === choice.reach; b.setAttribute("aria-pressed", String(on)); b.style.outline = on ? `2px solid ${C.teal}` : "none"; }
    setSpread();
    spreadBox.style.display = choice.tool === "blend" ? "flex" : "none";
    setPicky();
    pickyBox.style.display = choice.reach === "all" ? "none" : "flex";
  }
  function raise(up: boolean): void {
    card.style.display = up ? "block" : "none"; // (the window takes its place or leaves it by this, `panelShell`)
    lift.setAttribute("aria-pressed", String(up));
    refresh();
  }
  remember(choice.colour);

  return {
    els: [lift, exit],
    /** the colour used before this one: the far end of a fade */
    other(): [number, number, number] { const h = recent.find((r) => r !== hex(choice.colour)); return h ? rgb(h) : [255, 255, 255]; },
    choice,
    refresh,
    raise,
    remember,
    pickColour(c: [number, number, number]): void { setColour(c); remember(c); refresh(); },
    setPicture(canvas: HTMLCanvasElement): void { picture = canvas; shown.width = canvas.width; shown.height = canvas.height; shown.getContext("2d")!.drawImage(canvas, 0, 0); board.style.display = "block"; full.style.display = ""; viewer.open(canvas, choice.tool === "pick" ? "pick" : "sticker"); },
    viewing: (): boolean => viewer.up,
    shutViewer(): void { viewer.shut(); },
    show(): void { lift.style.display = exit.style.display = "inline-flex"; raise(true); },
    hide(): void { viewer.shut(); card.style.display = "none"; lift.style.display = exit.style.display = "none"; },
  };
}
