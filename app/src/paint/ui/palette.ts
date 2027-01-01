// The paint tool's controls (`dec_spray_paint`), laid out as Sculpt's are (`ui/sculptbar.ts`): round buttons in the operation bar, each opening a card above it. The tool, the brush's settings,
// the colour (with the ones used before, stickers among them), the picture to copy from, and a switch that lets the shape show through the paint.
import { BAR_BTN, cardCss, onPress, roundButton, textButton, toolWindows } from "../../ui/look.ts";
import { iconSvg } from "../../ui/icons.ts";
import { C, LAYER, SHADOW, SPACE, fontOf } from "../../shared/style.ts";
import { createViewer } from "./picture.ts";

export type PaintTool = "spray" | "sticker" | "pin" | "cage" | "stretch" | "blend" | "pick";
export type Effect = "fill" | "age" | "light" | "fade";
type Sticker = { size: number; data: Uint8ClampedArray };
export interface Choice {
  /** how strongly a sticker is shown before it is set, 0 to 1 */
  placing: number;
  /** how finely the whole body holds its paint: 0 standard, 1 fine, 2 finest */
  detail: number;
  /** no tool in hand: the pointer only looks */
  empty: boolean;
  /** which places the paint favours, -1 the hollows .. 0 all alike .. 1 the raised ones */
  depth: number;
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
  /** the paint is faded and the body lit from the side, so that its shape is what is seen */
  /** the shadows glow through the paint */
  neon: boolean;
  see: boolean;
}

const TOOLS: [id: PaintTool, icon: string, name: string, what: string][] = [
  ["spray", "spray", "Spray", "Paint in the colour in hand"], // i18n:ok experimental paint tool
  ["sticker", "paintSticker", "Sticker", "Lay a piece of a picture on"], // i18n:ok experimental paint tool
  ["pin", "paintPin", "Pin picture", "Match points on a picture to the body"], // i18n:ok experimental paint tool
  ["cage", "paintCage", "Cage", "Pull a net to stretch paint"], // i18n:ok experimental paint tool
  ["stretch", "paintStretch", "Stretch", "Drag paint along the surface"], // i18n:ok experimental paint tool
  ["blend", "paintBlend", "Blend", "Smear colours together"], // i18n:ok experimental paint tool
  ["pick", "paintPick", "Pick", "Take a colour off the model"], // i18n:ok experimental paint tool
];
const SWATCHES = ["#000000", "#ffffff", "#7f7f7f", "#c0392b", "#e67e22", "#f1c40f", "#27ae60", "#16a085", "#2980b9", "#8e44ad", "#d98c8c", "#f3d3b5", "#e0ac7e", "#b9825a", "#7a4a2b", "#d4af37"];
/** how many colours and stickers used before are kept */
const KEPT = 16;

const hex = (c: readonly number[]): string => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

/** brushes to start from: size on the screen (radius), how blurred the edge is, how much it covers */
const BRUSHES: [name: string, size: number, soft: number, opacity: number, build: boolean][] = [["Pencil", 2, 0, 1, false], ["Marker", 12, 0.08, 1, false], ["Brush", 40, 0.45, 1, false], ["Airbrush", 70, 1, 0.8, true]]; // i18n:ok experimental paint tool

export const SIZE = { least: 1, most: 220, start: 40 };

export function createPalette(host: HTMLElement, say: { effect(which: Effect): void; changed(): void; open(): void; exit(): void; /** the choice of Detail was changed */ detail(): void; copied(stamp: Sticker): void; /** the picture is to be pinned to the model */ pin(): void; /** one of the pictures held is to be seen full screen, or let go */ look(k: number): void; discard(k: number): void }) {
  // (each tool keeps its own strength and edge: a sticker goes on in full colour with a clean rim)
  const worked: Record<PaintTool, [strength: number, soft: number]> = { spray: [0.8, 0.4], sticker: [1, 0.06], pin: [1, 0.06], cage: [1, 0], stretch: [1, 0], blend: [0.6, 0.5], pick: [1, 0] };
  let inHand: PaintTool = "spray";
  const choice: Choice = {
    empty: false, get tool() { return inHand; }, set tool(v) { inHand = v; this.empty = false; }, colour: rgb("#c0392b"), size: SIZE.start, angle: 0, build: false, depth: 0, spread: 0.35, see: false, neon: false, detail: 0, placing: 0.5,
    get strength() { return worked[this.tool][0]; }, set strength(v) { worked[this.tool][0] = v; },
    get soft() { return worked[this.tool][1]; }, set soft(v) { worked[this.tool][1] = v; },
  };
  /** used before, the latest first: a colour, or a sticker with its small picture */
  let recent: { key: string; sticker?: Sticker }[] = [];
  let picture: HTMLCanvasElement | null = null;

  const el = (tag: string, css: string, ...kids: (Node | string)[]): HTMLElement => { const e = document.createElement(tag); e.style.cssText = css; e.append(...kids); return e; };
  const row = (...kids: Node[]): HTMLElement => el("div", `display:flex;flex-wrap:wrap;align-items:center;gap:${SPACE.close};margin-top:${SPACE.close}`, ...kids);
  const lit = (e: HTMLElement, on: boolean): void => { e.setAttribute("aria-pressed", String(on)); e.style.outline = on ? `2px solid ${C.teal}` : "none"; };

  const panel = (...kids: Node[]): HTMLDivElement => {
    const p = document.createElement("div");
    p.style.cssText = cardCss(`position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--bar-h, 56px) + ${SPACE.loose});display:none;z-index:${LAYER.window};box-shadow:${SHADOW.frame};font:${fontOf("body")};width:320px;max-width:calc(100vw - 16px);max-height:70vh;overflow-y:auto;box-sizing:border-box;user-select:none;-webkit-user-select:none`);
    for (const ev of ["pointerdown", "pointerup", "pointermove", "wheel", "click", "contextmenu"]) p.addEventListener(ev, (e) => e.stopPropagation()); // (the view behind does not take them)
    p.append(...kids);
    host.append(p);
    return p;
  };
  const button = (icon: string, title: string, press: () => void): HTMLDivElement => {
    const b = roundButton({ ...(icon ? { icon } : {}), size: BAR_BTN, tone: "light", title });
    b.setAttribute("aria-label", title);
    b.style.display = "none"; b.style.flex = "none";
    onPress(b, press);
    return b;
  };

  // ---------- the tool ----------
  const tools = TOOLS.map(([id, icon, name, what]) => {
    const b = textButton("", {});
    b.innerHTML = iconSvg(icon); // i18n:ok markup
    b.append(el("span", "display:flex;flex-direction:column;align-items:flex-start;text-align:left", el("span", "", name), el("span", `color:${C.faded};font-size:12px`, what)));
    b.style.cssText += `;display:flex;align-items:center;gap:${SPACE.row};justify-content:flex-start;width:100%;height:auto;margin-top:${SPACE.close}`;
    onPress(b, () => { choice.tool = id; open(null); say.changed(); });
    return { id, icon, name, b };
  });
  const effects = ([["fill", "Fill"], ["age", "Age"], ["light", "Top light"], ["fade", "Height fade"]] as [Effect, string][]).map(([which, name]) => { // i18n:ok experimental paint tool
    const b = textButton(name, {});
    onPress(b, () => { open(null); say.effect(which); });
    return b;
  });
  const toolPanel = panel(...tools.map((x) => x.b), el("div", `margin-top:${SPACE.loose}`, "Whole model, at this opacity"), row(...effects)); // i18n:ok experimental paint tool

  // ---------- the brush ----------
  const slider = (label: string, least: number, most: number, get: () => number, set: (v: number) => void): [HTMLElement, () => void] => {
    const input = document.createElement("input");
    input.type = "range"; input.min = String(least); input.max = String(most); input.style.cssText = `flex:1;accent-color:${C.teal}`;
    input.addEventListener("input", () => { set(Number(input.value)); say.changed(); });
    input.addEventListener("pointerup", () => input.blur());
    const box = el("label", `display:flex;align-items:center;gap:${SPACE.close};min-height:${BAR_BTN}px`, el("span", "min-width:72px", label), input);
    return [box, () => { input.value = String(Math.round(get())); }];
  };
  const sliders = [
    slider("Size", SIZE.least, SIZE.most, () => choice.size, (v) => { choice.size = v; }), // i18n:ok experimental paint tool
    slider("Opacity", 1, 100, () => choice.strength * 100, (v) => { choice.strength = v / 100; }), // i18n:ok experimental paint tool
    slider("Soft edge", 0, 100, () => choice.soft * 100, (v) => { choice.soft = v / 100; }), // i18n:ok experimental paint tool
    slider("Turn", -180, 180, () => (choice.angle * 180) / Math.PI, (v) => { choice.angle = (v * Math.PI) / 180; }), // i18n:ok experimental paint tool
    // (near the middle it rests on the middle: every place alike)
    slider("Low / High", -100, 100, () => choice.depth * 100, (v) => { choice.depth = Math.abs(v) < 6 ? 0 : v / 100; }), // i18n:ok experimental paint tool
  ];
  const [spreadBox, setSpread] = slider("Spread", 0, 100, () => choice.spread * 100, (v) => { choice.spread = v / 100; }); // i18n:ok experimental paint tool
  const [placingBox, setPlacing] = slider("While placing", 5, 100, () => choice.placing * 100, (v) => { choice.placing = v / 100; }); // i18n:ok experimental paint tool
  const brushes = BRUSHES.map(([name, size, soft, opacity, build]) => {
    const b = textButton(name, {});
    onPress(b, () => { choice.tool = "spray"; choice.size = size; choice.soft = soft; choice.strength = opacity; choice.build = build; refresh(); say.changed(); });
    return b;
  });
  const details = ["Standard", "Fine", "Finest"].map((name, level) => { // i18n:ok experimental paint tool
    const b = textButton(name, {});
    onPress(b, () => { choice.detail = level; refresh(); say.detail(); });
    return b;
  });
  const keys = el("div", `color:${C.faded};font-size:12px`, "Ctrl + scroll changes the size. R + scroll turns a sticker."); // i18n:ok experimental paint tool
  const brushPanel = panel(row(...brushes), ...sliders.map(([box]) => box), keys, spreadBox, placingBox, el("div", `margin-top:${SPACE.loose}`, "Detail of the whole model"), row(...details)); // i18n:ok experimental paint tool

  // ---------- the colour ----------
  const disc = (css: string): HTMLElement => el("div", `width:26px;height:26px;border-radius:6px;border:1px solid ${C.line};cursor:pointer;box-sizing:border-box;${css}`);
  const swatch = (colour: string): HTMLElement => {
    const b = disc(`background:${colour}`);
    onPress(b, () => { choice.colour = rgb(colour); if (choice.tool !== "spray") choice.tool = "spray"; refresh(); say.changed(); });
    return b;
  };
  const stickerSwatch = (key: string, sticker: Sticker): HTMLElement => {
    const b = disc(`background:center / cover url(${key})`);
    onPress(b, () => hold(sticker));
    return b;
  };
  const own = document.createElement("input");
  own.type = "color"; own.style.cssText = "width:40px;height:28px;padding:0;border:0;background:none";
  own.addEventListener("input", () => { choice.colour = rgb(own.value); refresh(); say.changed(); });
  own.addEventListener("change", () => remember(rgb(own.value)));
  const recentRow = row();
  const openButton = textButton("+ Add pictures…", {}); // i18n:ok experimental paint tool
  openButton.addEventListener("click", () => say.open()); // (on the click itself: a file window opens only from one)
  const held = row(); // (the pictures held: a click shows one full screen)
  const colourPanel = panel(row(...SWATCHES.map(swatch), own), el("div", `margin-top:${SPACE.loose}`, "Recent"), recentRow, el("div", `margin-top:${SPACE.loose}`, "Pictures"), held, row(openButton)); // i18n:ok experimental paint tool

  // ---------- the bar ----------
  const panels = [toolPanel, brushPanel, colourPanel];
  const opened = (p: HTMLDivElement): boolean => p.style.display !== "none";
  const open = (which: HTMLDivElement | null): void => { for (const p of panels) p.style.display = p === which ? "block" : "none"; refresh(); };
  const toggle = (p: HTMLDivElement) => (): void => open(opened(p) ? null : p);
  const toolButton = button("spray", "Tools", toggle(toolPanel)); // i18n:ok experimental paint tool
  const brushButton = button("paintbrush", "Brush settings", toggle(brushPanel)); // i18n:ok experimental paint tool
  const colourButton = button("", "Colour", toggle(colourPanel)); // i18n:ok experimental paint tool
  const colourNow = el("div", "width:60%;height:60%;border-radius:50%;box-shadow:0 0 0 1px #0004");
  colourButton.append(colourNow);
  const pictureButton = button("", "Pin picture to model", () => { open(null); if (picture) say.pin(); }); // i18n:ok experimental paint tool
  const thumb = document.createElement("canvas");
  thumb.width = thumb.height = 48; thumb.style.cssText = "width:70%;height:70%;border-radius:4px";
  pictureButton.append(thumb);
  const seeButton = button("paintSee", "Show the shape through the paint", () => { choice.see = !choice.see; refresh(); say.changed(); }); // i18n:ok experimental paint tool
  const exit = textButton("Exit paint", {}); // i18n:ok experimental paint tool
  exit.style.display = "none"; exit.style.flex = "none"; exit.style.whiteSpace = "nowrap";
  onPress(exit, () => say.exit());
  const neonButton = button("paintNeon", "Neon shadows", () => { choice.neon = !choice.neon; refresh(); say.changed(); }); // i18n:ok experimental paint tool
  const buttons = [toolButton, brushButton, colourButton, seeButton, neonButton];
  toolWindows(panels, [toolButton, brushButton, colourButton], () => open(null));

  /** What the circle holds, `r` of the picture's own pixels round `x, y`: a sticker in hand, or the colour there. */
  function take(from: HTMLCanvasElement, x: number, y: number, r: number, as: "sticker" | "pick"): void {
    if (as === "pick") {
      const d = from.getContext("2d", { willReadFrequently: true })!.getImageData(Math.max(0, Math.min(from.width - 1, x)), Math.max(0, Math.min(from.height - 1, y)), 1, 1).data;
      choice.colour = [d[0]!, d[1]!, d[2]!]; remember(choice.colour); choice.tool = "spray"; refresh(); say.changed();
      return;
    }
    // (at the picture's own fineness, 1024 across at most)
    const size = Math.max(8, Math.min(1024, Math.round(2 * r)));
    const cut = document.createElement("canvas");
    cut.width = cut.height = size;
    const g = cut.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(from, x - r, y - r, 2 * r, 2 * r, 0, 0, size, size);
    const small = document.createElement("canvas");
    small.width = small.height = 52;
    small.getContext("2d")!.drawImage(cut, 0, 0, 52, 52);
    const sticker = { size, data: g.getImageData(0, 0, size, size).data };
    keep({ key: small.toDataURL(), sticker });
    hold(sticker);
  }
  function hold(sticker: Sticker): void {
    choice.tool = "sticker"; choice.angle = 0;
    say.copied(sticker);
    open(null); // (out of the way, to paste it)
    say.changed();
  }
  const resize = (factor: number): void => { choice.size = Math.max(SIZE.least, Math.min(SIZE.most, choice.size * factor)); refresh(); say.changed(); };
  const viewer = createViewer(host, { size: () => choice.size, resize, take, pin: () => say.pin() });

  function keep(one: { key: string; sticker?: Sticker }): void {
    recent = [one, ...recent.filter((r) => r.key !== one.key)].slice(0, KEPT);
    recentRow.replaceChildren(...recent.map((r) => (r.sticker ? stickerSwatch(r.key, r.sticker) : swatch(r.key))));
  }
  function remember(c: readonly number[]): void { keep({ key: hex(c) }); }
  function refresh(): void {
    const tool = tools.find((x) => x.id === choice.tool)!;
    if (toolButton.dataset.tool !== tool.id) { toolButton.dataset.tool = tool.id; toolButton.innerHTML = iconSvg(tool.icon); toolButton.title = tool.name; }
    for (const x of tools) lit(x.b, !choice.empty && x.id === choice.tool);
    lit(toolButton, opened(toolPanel)); lit(brushButton, opened(brushPanel)); lit(colourButton, opened(colourPanel)); lit(seeButton, choice.see); lit(neonButton, choice.neon);
    toolButton.style.opacity = choice.empty ? "0.45" : "1"; // (dim with an empty hand)
    details.forEach((b, level) => lit(b, level === choice.detail));
    colourNow.style.background = hex(choice.colour);
    own.value = hex(choice.colour);
    for (const [, set] of sliders) set();
    setSpread();
    spreadBox.style.display = choice.tool === "blend" ? "flex" : "none";
    setPlacing();
    placingBox.style.display = choice.tool === "sticker" || choice.tool === "pin" ? "flex" : "none";
  }
  remember(choice.colour);

  return {
    els: [...buttons.slice(0, 3), pictureButton, seeButton, neonButton, exit] as HTMLElement[],
    /** the colour used before this one: the far end of a fade */
    /** the icon of the tool chosen */
    icon: (): string => TOOLS.find(([id]) => id === choice.tool)![1],
    /** some card or the picture is open */
    busy: (): boolean => viewer.up || panels.some(opened),
    other(): [number, number, number] { const h = recent.find((r) => !r.sticker && r.key !== hex(choice.colour)); return h ? rgb(h.key) : [255, 255, 255]; },
    choice,
    refresh,
    /** `true`: the card of colours and the picture is opened; `false`: any open card is put away, and the answer is whether one was */
    raise(up: boolean): boolean { const was = panels.some(opened); if (up) open(colourPanel); else if (was) open(null); return was; },
    remember,
    pickColour(c: [number, number, number]): void { choice.colour = c; remember(c); refresh(); },
    picture: (): HTMLCanvasElement | null => picture,
    /** The pictures held (their small ones), which is current, and it in full. */
    setLibrary(small: readonly string[], now: number, current: HTMLCanvasElement | null): void {
      picture = current;
      held.replaceChildren(...small.map((src, k) => {
        const box = el("div", `position:relative;padding:2px;border-radius:6px;border:2px solid ${k === now ? C.teal : "transparent"};cursor:pointer`);
        const img = document.createElement("img"), off = el("div", `position:absolute;top:-6px;right:-6px;width:18px;height:18px;border-radius:9px;background:${C.faded};color:#fff;display:flex;align-items:center;justify-content:center;font:bold 13px sans-serif`, "×");
        img.src = src; img.alt = String(k + 1); img.style.cssText = "width:52px;height:52px;object-fit:contain;display:block";
        off.setAttribute("role", "button"); off.setAttribute("aria-label", "Delete picture"); // i18n:ok experimental paint tool
        onPress(img, () => { open(null); say.look(k); });
        onPress(off, () => say.discard(k));
        box.append(img, off);
        return box;
      }));
      pictureButton.style.display = picture && buttons[0]!.style.display !== "none" ? "flex" : "none";
      if (!picture) return;
      const g = thumb.getContext("2d")!, k = 48 / Math.min(picture.width, picture.height);
      g.clearRect(0, 0, 48, 48);
      g.drawImage(picture, (48 - picture.width * k) / 2, (48 - picture.height * k) / 2, picture.width * k, picture.height * k);
    },
    /** The current picture, full screen, to cut from or to pick a colour. */
    view(): void { if (picture) viewer.open(picture, choice.tool === "pick" ? "pick" : "sticker"); },
    viewing: (): boolean => viewer.up,
    shutViewer(): void { viewer.shut(); },
    show(): void { choice.empty = false; for (const b of buttons) b.style.display = "flex"; pictureButton.style.display = picture ? "flex" : "none"; exit.style.display = "inline-flex"; open(null); },
    hide(): void { viewer.shut(); open(null); for (const b of [...buttons, pictureButton, exit]) b.style.display = "none"; },
  };
}
