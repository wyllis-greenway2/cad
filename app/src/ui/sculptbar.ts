// The controls of the Sculpt tool (`dec_sculpt`): three round buttons in the operation bar at the bottom, beside its cross and its apply button. The tool button opens the brushes to choose from, the paint brush opens the brush's
// settings (sliders), and the triangle shows the triangles. The view itself is brushed (`main.ts`); how far the brush reaches is the teal disc on the surface (`view.ts`). Undo and Redo are the app's own.
import { PROTECT, SOFT, type FitChoice } from "../interaction/sculpt.ts";
import { BAR_BTN, cardCss, choiceRow, onPress, roundButton, textButton, toolWindows } from "./look.ts";
import { iconSvg } from "./icons.ts";
import { C, LAYER, SHADOW, SPACE, fontOf } from "../shared/style.ts";
import { settings } from "../shared/settings.ts";
import { t } from "../shared/i18n.ts";

type Tool = "add" | "sub" | "smooth" | "flat" | "grab" | "inflate" | "crease" | "pinch" | "fit" | "form" | "tension" | "polish" | "rebuild" | "magic" | "edge" | "line";
/** `size`: the brush's radius on the screen, px; `over`: the brush's radius over the finest edge of its triangles (more is finer). */
export interface BrushChoice { /** no brush in hand: the pointer only looks */ empty: boolean; brush: Tool; size: number; strength: number; over: number; mirror: [boolean, boolean, boolean]; wire: boolean; /** drawn in zebra stripes, to see how evenly it bends */ zebra: boolean; /** the Fit brush's own settings */ fit: FitChoice }

const TOOLS: readonly { id: Tool; icon: string; label: string }[] = [
  { id: "add", icon: "brushAdd", label: "Add material" }, { id: "sub", icon: "brushSub", label: "Remove material" },
  { id: "smooth", icon: "brushSmooth", label: "Smooth" }, { id: "flat", icon: "brushFlat", label: "Flatten" },
  { id: "fit", icon: "brushFit", label: "Smooth curve" },
  { id: "form", icon: "brushForm", label: "Smooth form" },
  { id: "tension", icon: "brushTension", label: "Surface tension" },
  { id: "polish", icon: "brushPolish", label: "Polish" },
  { id: "rebuild", icon: "brushRebuild", label: "Rebuild blend" },
  { id: "edge", icon: "brushEdge", label: "Clean edge" },
  { id: "magic", icon: "brushMagic", label: "Magic smooth" },
  { id: "grab", icon: "brushGrab", label: "Grab" }, { id: "inflate", icon: "brushInflate", label: "Inflate" },
  { id: "crease", icon: "brushCrease", label: "Crease" }, { id: "pinch", icon: "brushPinch", label: "Pinch" },
  { id: "line", icon: "brushLine", label: "Add line" },
];
/** The brushes of a smooth cage (`dec_smooth_cage`), and of a mesh. */
const CAGE_TOOLS: ReadonlySet<Tool> = new Set<Tool>(["grab", "add", "sub", "smooth", "flat", "inflate", "crease", "line"]);
const { size: SIZE, over: OVER } = settings.sculpt;
// (the slider goes from fine at the left to coarse at the right, evenly by ratio)
const overAt = (v: number): number => OVER.most * (OVER.least / OVER.most) ** (v / 100);
const valueOf = (over: number): number => (100 * Math.log(over / OVER.most)) / Math.log(OVER.least / OVER.most);

/** The button in the operation bar after a push or a pull on a sculpted body: it says what that did to the sculpting, and a press changes it. */
export function createClayButton(press: () => void) {
  const b = textButton("", {});
  b.style.display = "none"; b.style.flex = "none"; b.style.whiteSpace = "nowrap";
  b.title = "What this push does to the sculpting";
  onPress(b, press);
  let shown = "";
  return {
    el: b,
    update(cut: boolean | null): void {
      b.style.display = cut === null ? "none" : "inline-flex";
      if (cut === null) return;
      const words = cut ? "Sculpt: cut" : "Sculpt: stretched";
      if (words !== shown) { shown = words; b.textContent = words; }
    },
  };
}

export function createSculptBar(host: HTMLElement, say: { changed(): void; /** Smooth form or Polish over the whole body */ wholeBody(brush: "form" | "polish"): void; /** out of the mode, keeping what was made */ exit(): void }) {
  let picked: Tool = "add";
  const choice: BrushChoice = { empty: false, get brush() { return picked; }, set brush(v) { picked = v; this.empty = false; }, size: SIZE.start, strength: 0.4, over: OVER.start, mirror: [false, false, false], wire: false, zebra: false, fit: { shape: "auto", keep: false, round: 0, broad: 5, wave: 20 } };

  const panel = (): HTMLDivElement => {
    const el = document.createElement("div");
    el.style.cssText = cardCss(`position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--bar-h, 56px) + ${SPACE.loose});display:none;z-index:${LAYER.window};box-shadow:${SHADOW.frame};font:${fontOf("body")};max-width:calc(100vw - 16px);user-select:none;-webkit-user-select:none`);
    for (const ev of ["pointerdown", "pointerup", "pointermove", "wheel", "click", "contextmenu"]) el.addEventListener(ev, (e) => e.stopPropagation()); // (the view behind does not take them)
    host.append(el);
    return el;
  };
  const tools = panel(), set = panel();
  tools.setAttribute("data-sculpt-tools", "");
  set.setAttribute("data-sculpt-settings", "");

  const button = (icon: string, title: string, press: () => void): HTMLDivElement => {
    const b = roundButton({ icon, size: BAR_BTN, tone: "light", title });
    b.setAttribute("aria-label", title);
    b.style.display = "none"; b.style.flex = "none";
    onPress(b, press);
    return b;
  };
  const open = (which: HTMLDivElement | null): void => {
    for (const p of [tools, set]) p.style.display = p === which ? "block" : "none";
    refresh();
  };
  const opened = (p: HTMLDivElement): boolean => p.style.display !== "none";
  const toolButton = button("brushAdd", "Tools", () => open(opened(tools) ? null : tools));
  const setButton = button("paintbrush", "Brush settings", () => open(opened(set) ? null : set));
  const wireButton = button("triangles", "Show triangles", () => { choice.wire = !choice.wire; refresh(); say.changed(); });

  const exit = textButton("Exit sculpt", {});
  exit.style.display = "none"; exit.style.flex = "none"; exit.style.whiteSpace = "nowrap";
  onPress(exit, () => say.exit());

  toolWindows([tools, set], [toolButton, setButton], () => open(null));

  const lit = (el: HTMLElement, on: boolean): void => { el.setAttribute("aria-pressed", String(on)); el.style.outline = on ? `2px solid ${C.teal}` : "none"; };

  const grid = document.createElement("div");
  grid.style.cssText = `display:grid;grid-template-columns:1fr 1fr;gap:${SPACE.close}`;
  const picks = TOOLS.map((tool) => {
    const b = textButton("", {});
    b.innerHTML = iconSvg(tool.icon); // i18n:ok markup
    const name = document.createElement("span");
    name.textContent = tool.label;
    b.append(name);
    b.style.cssText += `;display:flex;align-items:center;gap:${SPACE.row};justify-content:flex-start`;
    b.addEventListener("click", () => { choice.brush = tool.id; open(null); say.changed(); });
    grid.append(b);
    return { id: tool.id, b };
  });
  tools.append(grid);

  const slider = (label: string, min: number, max: number, value: (v: number) => void): HTMLInputElement => {
    const wrap = document.createElement("label");
    wrap.style.cssText = `display:flex;align-items:center;justify-content:space-between;gap:${SPACE.loose};min-height:${BAR_BTN}px`;
    const name = document.createElement("span");
    name.textContent = label;
    const input = document.createElement("input");
    input.type = "range"; input.min = String(min); input.max = String(max); input.step = "1";
    input.style.cssText = `width:170px;accent-color:${C.teal}`;
    input.addEventListener("input", () => { value(Number(input.value)); say.changed(); });
    input.addEventListener("pointerup", () => input.blur());
    wrap.append(name, input);
    set.append(wrap);
    return input;
  };
  const size = slider("Brush size", SIZE.least, SIZE.most, (v) => { choice.size = v; });
  const strength = slider("Strength", 5, 100, (v) => { choice.strength = v / 100; });
  const detail = slider("Triangle size", 0, 100, (v) => { choice.over = overAt(v); });
  // the Fit brush's own: what surface, and whether a stroke keeps its first one
  const fitRows = document.createElement("div");
  fitRows.style.cssText = `display:none;flex-direction:column;gap:${SPACE.close};max-width:300px`;
  const shapes = document.createElement("div");
  shapes.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.close}`;
  const keep = textButton("Keep one surface per stroke", {});
  keep.addEventListener("click", () => { choice.fit.keep = !choice.fit.keep; refresh(); });
  fitRows.append(shapes, keep);
  set.append(fitRows);
  const soft = document.createElement("label");
  soft.style.cssText = `display:flex;align-items:center;justify-content:space-between;gap:${SPACE.loose};min-height:${BAR_BTN}px`;
  const softName = document.createElement("span");
  softName.textContent = "Roundness";
  const softness = document.createElement("input");
  softness.type = "range"; softness.min = "0"; softness.max = "24"; softness.step = "1"; softness.value = "0"; // (quarters of a millimetre)
  softness.style.cssText = `width:170px;accent-color:${C.teal}`;
  softness.addEventListener("input", () => { choice.fit.round = Number(softness.value) / 4; });
  softness.addEventListener("pointerup", () => softness.blur());
  soft.append(softName, softness);
  fitRows.append(soft);
  const drawShapes = (): void => {
    const names = [["auto", "Auto"], ["flat", "Flat"], ["cylinder", "Cylinder"], ["ball", "Ball"], ["sheet", "Curved sheet"], ["ridge", "Ridge"]] as const;
    choiceRow(shapes, names.map(([id, text]) => ({ id, text, title: "", on: choice.fit.shape === id })), (id) => { choice.fit.shape = id as FitChoice["shape"]; refresh(); });
  };
  // Smooth form's own: how broad the patches are, and the whole body at once
  const formRows = document.createElement("div");
  formRows.style.cssText = `display:none;flex-direction:column;gap:${SPACE.close}`;
  const wide = document.createElement("label");
  wide.style.cssText = `display:flex;align-items:center;justify-content:space-between;gap:${SPACE.loose};min-height:${BAR_BTN}px`;
  const wideName = document.createElement("span");
  wideName.textContent = "Breadth";
  const breadth = document.createElement("input");
  breadth.type = "range"; breadth.min = "2"; breadth.max = "15"; breadth.step = "1"; breadth.value = "5"; // (mm)
  breadth.style.cssText = `width:170px;accent-color:${C.teal}`;
  breadth.addEventListener("input", () => { choice.fit.broad = Number(breadth.value); });
  breadth.addEventListener("pointerup", () => breadth.blur());
  wide.append(wideName, breadth);
  const all = textButton("Smooth whole body", {});
  all.addEventListener("click", () => say.wholeBody("form"));
  formRows.append(wide, all);
  set.append(formRows);
  // Polish's own: the longest waves it takes out, and the whole body at once
  const polishRows = document.createElement("div");
  polishRows.style.cssText = `display:none;flex-direction:column;gap:${SPACE.close}`;
  const waves = document.createElement("label");
  waves.style.cssText = `display:flex;align-items:center;justify-content:space-between;gap:${SPACE.loose};min-height:${BAR_BTN}px`;
  const wavesName = document.createElement("span");
  wavesName.textContent = "Wave length";
  const wave = document.createElement("input");
  wave.type = "range"; wave.min = "5"; wave.max = "40"; wave.step = "1"; wave.value = "20"; // (mm)
  wave.style.cssText = `width:170px;accent-color:${C.teal}`;
  wave.addEventListener("input", () => { choice.fit.wave = Number(wave.value); });
  wave.addEventListener("pointerup", () => wave.blur());
  waves.append(wavesName, wave);
  const shine = textButton("Polish whole body", {});
  shine.addEventListener("click", () => say.wholeBody("polish"));
  polishRows.append(waves, shine);
  set.append(polishRows);
  // Magic, Smooth form and Polish keep sharp edges unless this is on
  const protect = slider("Ridge protection", 0, 100, (v) => { choice.fit.protect = v; refresh(); });
  protect.value = String(choice.fit.protect ?? PROTECT);
  const rounding = slider("Edge rounding", 0, 40, (v) => { choice.fit.soft = v / 10; });
  rounding.value = String(10 * (choice.fit.soft ?? SOFT));
  const mirror = document.createElement("div");
  mirror.style.cssText = `display:flex;align-items:center;gap:${SPACE.row};min-height:${BAR_BTN}px`;
  const mirrorName = document.createElement("span");
  mirrorName.textContent = "Mirror";
  mirrorName.style.flex = "1";
  // (any of the three, or all: each mirrors across the plane square to that axis)
  const axes = (["X", "Y", "Z"] as const).map((letter, k) => {
    const b = textButton(letter, {});
    b.addEventListener("click", () => { choice.mirror[k] = !choice.mirror[k]; refresh(); say.changed(); });
    return b;
  });
  mirror.append(mirrorName, ...axes);
  const zebra = textButton("Zebra stripes", {});
  zebra.addEventListener("click", () => { choice.zebra = !choice.zebra; refresh(); say.changed(); });
  const count = document.createElement("div");
  count.style.cssText = `color:${C.faded};margin-top:${SPACE.close}`;
  set.append(mirror, zebra, count);

  let drawnTool = "";
  // (each of the two tools keeps its own brush and its own "show" choice)
  let caged = false, other: { brush: Tool; wire: boolean } = { brush: "grab", wire: false };
  function refresh(): void {
    lit(toolButton, opened(tools)); lit(setButton, opened(set)); lit(wireButton, choice.wire); lit(zebra, choice.zebra);
    axes.forEach((b, k) => lit(b, choice.mirror[k]! && !b.disabled));
    for (const p of picks) lit(p.b, !choice.empty && p.id === choice.brush);
    const edges = choice.brush === "edge"; // (its one setting of its own is the ridge's roundness)
    fitRows.style.display = choice.brush === "fit" || edges ? "flex" : "none";
    shapes.style.display = edges ? "none" : "flex";
    formRows.style.display = choice.brush === "form" ? "flex" : "none";
    polishRows.style.display = choice.brush === "polish" ? "flex" : "none";
    toolButton.style.opacity = choice.empty ? "0.45" : "1"; // (dim with an empty hand: its picture is still the last brush's)
    drawShapes();
    const edged = choice.brush === "magic" || choice.brush === "form" || choice.brush === "polish";
    protect.parentElement!.style.display = edged ? "flex" : "none";
    rounding.parentElement!.style.display = edged && (choice.fit.protect ?? PROTECT) > 0 ? "flex" : "none";
    lit(keep, choice.fit.keep);
    const ridge = edges || choice.fit.shape === "ridge";
    keep.style.display = ridge ? "none" : "";
    soft.style.display = ridge ? "flex" : "none";
    if (drawnTool === choice.brush) return;
    drawnTool = choice.brush;
    strength.parentElement!.style.display = choice.brush === "grab" || choice.brush === "rebuild" ? "none" : "flex"; // (a grab follows the pointer all the way)
    const tool = TOOLS.find((x) => x.id === choice.brush)!;
    toolButton.innerHTML = iconSvg(tool.icon);
    toolButton.title = tool.label;
  }
  const buttons = [toolButton, setButton, wireButton];
  const shown = [...buttons, exit];
  let wasFull = false;
  return {
    choice,
    /** the buttons that go in the operation bar */
    els: shown as readonly HTMLElement[],
    /** the icon of the brush chosen */
    icon: (): string => TOOLS.find((x) => x.id === choice.brush)!.icon,
    /** the hand is emptied */
    putDown(): void { choice.empty = true; open(null); },
    show(cage = false, noMirror: readonly boolean[] = [], noLines = false): void {
      axes.forEach((b, k) => { b.disabled = !!noMirror[k]; b.style.opacity = b.disabled ? "0.35" : "1"; });
      if (cage !== caged) {
        const kept = { brush: choice.brush, wire: choice.wire };
        choice.brush = other.brush; choice.wire = other.wire; other = kept; caged = cage;
      }
      for (const p of picks) p.b.style.display = (cage ? CAGE_TOOLS.has(p.id) && !(noLines && p.id === "line") : p.id !== "line") ? "flex" : "none";
      if (noLines && choice.brush === "line") choice.brush = "grab";
      detail.parentElement!.style.display = cage ? "none" : "flex";
      count.style.display = cage ? "none" : "block";
      wireButton.title = t(cage ? "Show the net" : "Show triangles");
      wireButton.setAttribute("aria-label", wireButton.title);
      size.value = String(choice.size);
      strength.value = String(Math.round(choice.strength * 100));
      detail.value = String(Math.round(valueOf(choice.over)));
      for (const b of buttons) b.style.display = "flex";
      exit.style.display = "inline-flex";
      exit.textContent = t(cage ? "Exit cage" : "Exit sculpt");
      choice.empty = false;
      wasFull = false;
      open(null);
    },
    hide(): void { for (const b of shown) b.style.display = "none"; open(null); },
    /** the brush's size set from elsewhere (the F key); the answer is what it came to */
    resize(px: number): number {
      choice.size = Math.round(Math.max(SIZE.least, Math.min(SIZE.most, px)));
      size.value = String(choice.size);
      return choice.size;
    },
    /** the brush's strength a step up or down (the + and - keys); the answer is what it came to, in percent */
    strengthen(steps: number): number {
      const to = Math.max(5, Math.min(100, Math.round(choice.strength * 20 + steps) * 5));
      choice.strength = to / 100;
      strength.value = String(to);
      return to;
    },
    /** puts an open list away; whether one was open */
    /** a window of settings is open */
    busy: (): boolean => opened(tools) || opened(set),
    close(): boolean { const was = opened(tools) || opened(set); if (was) open(null); return was; },
    /** the triangles there are; `true` the first time the limit is met */
    counted(n: { triangles: number; most: number; full: boolean }): boolean {
      count.textContent = n.full ? t("triangle limit reached: the brush shapes but adds no detail") : t("{0} of {1} triangles", n.triangles.toLocaleString("en-US"), n.most.toLocaleString("en-US"));
      const first = n.full && !wasFull;
      wasFull = n.full;
      return first;
    },
  };
}
