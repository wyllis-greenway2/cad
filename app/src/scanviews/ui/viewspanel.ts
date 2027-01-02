// The window of Views to 3D model (`dec_scan_views`): six places for pictures, the size and two dials, beside the world view where the solid
// is drawn. It shows what it is told and says what the person did.
import { textButton, guardOpenClicks } from "../../ui/look.ts";
import { createUploadBox } from "../../ui/uploadbox.ts";
import { panelShell, panelTitle, panelRow, numberInput, noteBox, setNote, panelButtons } from "../../ui/panelkit.ts";
import { C, RADIUS, SPACE, lineOf, V } from "../../shared/style.ts";
import { t, inContext } from "../../shared/i18n.ts";
import { unitName } from "../../shared/units.ts";
import { createBrushRows, type BrushSays, type BrushState } from "./brushrows.ts";

export type Which = "front" | "side" | "back" | "other" | "top" | "bottom";
export const WHICH: readonly Which[] = ["front", "side", "back", "other", "top", "bottom"];
const NAMES: Record<Which, string> = { front: "Front", side: "Side", back: "Back", other: "Other side", top: "Top", bottom: "Bottom" };
/** A place's picture: the whole of it, the object's box in it and the mask of the box; null box: nothing was told apart. */
export interface Slot { picture: HTMLCanvasElement; box: [number, number, number, number] | null; mask: Uint8Array | null; tolerance: number }
export interface ViewsSays extends BrushSays {
  /** a picture given, for the first empty place */ upload(file: File): void; choose(which: Which): void; remove(which: Which): void; tolerance(which: Which, value: number): void;
  /** the height, as typed */ height(text: string): void; round(value: number): void; knob(which: "deep" | "fine" | "boost" | "smooth" | "carved", value: number): void; flip(on: boolean): void;
  /** setting up: a picture is chosen to be worked on; "Make 3D", and back again */ pick(which: Which): void; make(): void; setup(): void;
  /** degrees, clockwise */ turn(which: Which, deg: number): void; reset(which: Which): void;
  /** the window that sets the front and side pictures level */ lineUp(): void;
  add(): void; close(): void;
}
/** Where the window stands: setting the pictures up (with the one worked on, or none yet), or looking at the model. */
export interface Stage { setup: boolean; chosen: Which | null; /** how much the chosen picture is turned */ turn: number; /** there is enough to make a model */ can: boolean }

// a place's small picture: its size, and the lines the object is stood between
const W = 130, H = 120, TOP = 10, FOOT = 110;

export function createViewsPanel(host: HTMLElement, say: ViewsSays) {
  const card = panelShell(host, "scanviews", () => say.close(), undefined, "left");
  const armed = guardOpenClicks(card);
  const note = noteBox("info");
  const help = document.createElement("div");
  help.textContent = t("Straight-on pictures of one object, on a plain background.");
  help.style.color = C.faded;
  const upload = createUploadBox({ take: (file) => say.upload(file), more: "Add image" });
  const grid = document.createElement("div");
  grid.style.cssText = `display:grid;grid-template-columns:1fr 1fr;gap:${SPACE.row};margin:${SPACE.close} 0`;

  const places = WHICH.map((which) => {
    const el = document.createElement("div");
    el.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.tight};min-width:0`;
    const name = document.createElement("div");
    name.textContent = which === "back" ? inContext(NAMES.back, "Back view", t) : t(NAMES[which]); // ("Back" alone is also "go back")
    const canvas = document.createElement("canvas");
    canvas.width = W * 2; canvas.height = H * 2;
    canvas.style.cssText = `width:100%;border:${lineOf(C.teal, "heavy", "dashed")};border-radius:${RADIUS.card};cursor:pointer`;
    canvas.addEventListener("click", () => (canvas.dataset.full ? say.pick(which) : say.choose(which)));
    const cut = document.createElement("input");
    cut.type = "range"; cut.min = "5"; cut.max = "120"; cut.step = "5";
    cut.title = t("How much of the background is cut away");
    cut.style.width = "100%";
    cut.addEventListener("change", () => say.tolerance(which, Number(cut.value)));
    cut.addEventListener("pointerdown", () => say.pick(which));
    const gone = textButton("Remove", { click: () => say.remove(which) });
    el.append(name, canvas, cut, gone);
    if (which === "back") { // (front and side are needed; the rest sharpen the shape)
      const more = document.createElement("div");
      more.textContent = t("Optional images (extra detail)");
      more.style.cssText = `grid-column:1/-1;border-top:${lineOf(C.line)};padding-top:${SPACE.close};color:${C.faded}`;
      grid.append(more);
    }
    grid.append(el);
    return { which, canvas, cut, gone };
  });

  function draw(canvas: HTMLCanvasElement, slot: Slot | null, tall: number | null): void {
    const g = canvas.getContext("2d")!;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!slot) {
      g.strokeStyle = V.faded; g.lineWidth = 2; g.beginPath();
      g.moveTo(W / 2 - 10, H / 2); g.lineTo(W / 2 + 10, H / 2); g.moveTo(W / 2, H / 2 - 10); g.lineTo(W / 2, H / 2 + 10); g.stroke();
      return;
    }
    const { picture, box, mask } = slot;
    if (!box || !mask) {
      const k = Math.min(W / picture.width, H / picture.height);
      g.drawImage(picture, (W - picture.width * k) / 2, (H - picture.height * k) / 2, picture.width * k, picture.height * k);
      return;
    }
    // the object alone, stood between the same two lines in every upright view, so that their parts can be seen to line up
    const [bx, by, bw, bh] = box, k = tall === null ? Math.min((W - 6) / bw, (FOOT - TOP) / bh) : tall / bh;
    const own = document.createElement("canvas");
    own.width = bw; own.height = bh;
    const o = own.getContext("2d")!;
    o.drawImage(picture, bx, by, bw, bh, 0, 0, bw, bh);
    const pixels = o.getImageData(0, 0, bw, bh);
    for (let i = 0; i < mask.length; i++) if (!mask[i]) pixels.data[4 * i + 3] = 40;
    o.putImageData(pixels, 0, 0);
    const top = tall === null ? (H - bh * k) / 2 : FOOT - tall;
    g.drawImage(own, (W - bw * k) / 2, top, bw * k, bh * k);
    if (tall === null) return;
    g.strokeStyle = V.teal; g.lineWidth = 1; g.beginPath();
    for (const y of [top, FOOT]) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
  }

  // the chosen picture's own controls
  const own = document.createElement("div");
  own.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.tight};margin-bottom:${SPACE.close}`;
  const hint = document.createElement("div");
  hint.textContent = t("Drag the corners to keep only the object.");
  hint.style.color = C.faded;
  const straight = document.createElement("input");
  straight.type = "range"; straight.min = "-45"; straight.max = "45"; straight.step = "0.5";
  const straightRow = panelRow(t("Straighten"), straight, " ");
  straightRow.unit.style.width = "38px";
  let chosen: Which | null = null, turned = 0;
  const quarters = (): number => Math.round(turned / 90) * 90;
  straight.addEventListener("input", () => { straightRow.unit.textContent = `${straight.value}°`; });
  straight.addEventListener("change", () => { if (chosen) say.turn(chosen, quarters() + Number(straight.value)); });
  const row = document.createElement("div");
  row.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.tight}`;
  row.append(
    textButton("Quarter turn", { click: () => { if (chosen) say.turn(chosen, ((turned + 90 + 180) % 360) - 180); } }),
    textButton("Change image", { click: () => { if (chosen) say.choose(chosen); } }),
    textButton("Start over", { click: () => { if (chosen) say.reset(chosen); } }),
  );
  own.append(hint, straightRow.el, row);
  const setUp = textButton("Set up pictures", { click: () => say.setup() });
  const level = textButton("Line up pictures", { click: () => say.lineUp() });
  const height = numberInput({ onInput: () => {}, onEnter: () => say.height(height.value), onEscape: () => {} });
  height.addEventListener("change", () => say.height(height.value));
  const heightRow = panelRow(t("Height"), height, unitName("mm"));
  const slider = (label: string, min: number, max: number, step: number, done: (v: number) => void, words = (v: string): string => `${v}%`) => {
    const input = document.createElement("input");
    input.type = "range"; input.min = String(min); input.max = String(max); input.step = String(step);
    const row = panelRow(t(label), input, " ");
    row.unit.style.cssText += ";width:8ch;flex:none;white-space:nowrap";
    input.addEventListener("input", () => { row.unit.textContent = words(input.value); });
    input.addEventListener("change", () => done(Number(input.value)));
    return { el: row.el, set: (v: number, text?: string): void => { input.value = String(v); row.unit.textContent = text ?? words(input.value); } };
  };
  const round = slider("Rounding", 0, 100, 5, (v) => say.round(v));
  // (Impression's knobs, by its names and over its ranges)
  const deep = slider("Depth", 0, 60, 1, (v) => say.knob("deep", v), (v) => `${v} ${unitName("mm")}`);
  const deeper = slider("Detail depth", 50, 300, 10, (v) => say.knob("boost", v / 100));
  const fineness = slider("Fine detail", 0, 200, 10, (v) => say.knob("fine", v / 100));
  const smooth = slider("Smooth all", 0, 100, 5, (v) => say.knob("smooth", v / 100));
  const lines = slider("Carved lines", 0, 200, 10, (v) => say.knob("carved", v / 100));
  const knobs = [round, deep, deeper, fineness, smooth, lines];
  const flip = document.createElement("input");
  flip.type = "checkbox";
  flip.addEventListener("change", () => say.flip(flip.checked));
  const flipRow = panelRow(t("Side picture: front on the right"), flip);
  const buttons = panelButtons({ label: "Cancel", click: () => say.close() }, { label: "Done", click: () => say.add() });
  const add = buttons.lastElementChild as HTMLElement;
  // (the last button says what it will do: while the pictures are set up it makes the model, afterwards it adds it)
  let making = false;
  add.addEventListener("click", (e) => { if (making) { e.stopImmediatePropagation(); say.make(); } }, true);
  const brushes = createBrushRows(say);
  card.append(panelTitle(t("Views to 3D model")), note, upload.el, help, own, setUp, level, grid, flipRow.el, heightRow.el, ...knobs.map((k) => k.el), brushes.el, buttons);
  return {
    open(): void { armed(); card.style.display = "block"; },
    close(): void { card.style.display = "none"; },
    show(slots: Record<Which, Slot | null>, typed: { height: string; round: number; deep: number; deepText: string; boost: number; fine: number; smooth: number; carved: number; flip: boolean }, words: string | null, made: boolean, stage: Stage, brush: BrushState): void {
      chosen = stage.chosen; turned = stage.turn;
      own.style.display = stage.setup && chosen ? "flex" : "none";
      const fine = turned - quarters();
      if (document.activeElement !== straight) { straight.value = String(fine); straightRow.unit.textContent = `${Math.round(fine * 2) / 2}°`; }
      for (const k of knobs) k.el.style.display = stage.setup ? "none" : "";
      setUp.style.display = !stage.setup && Object.values(slots).some(Boolean) ? "" : "none";
      level.style.display = stage.setup && stage.can ? "" : "none";
      // (one height for the object in all the upright views: the widest of them sets it)
      const tall = Math.min(FOOT - TOP, ...(["front", "side", "back", "other"] as const).flatMap((w) => { const b = slots[w]?.box; return b ? [((W - 6) * b[3]) / b[2]] : []; }));
      for (const p of places) {
        const slot = slots[p.which];
        p.canvas.dataset.full = slot ? "1" : "";
        p.canvas.style.borderStyle = stage.setup && p.which === chosen ? "solid" : "dashed";
        draw(p.canvas, slot, p.which === "top" || p.which === "bottom" ? null : tall);
        p.cut.style.display = p.gone.style.display = slot ? "" : "none";
        if (slot) p.cut.value = String(slot.tolerance);
      }
      upload.set(Object.values(slots).some(Boolean));
      upload.el.style.display = !stage.setup || WHICH.every((w) => slots[w]) ? "none" : "";
      if (document.activeElement !== height) height.value = typed.height;
      heightRow.unit.textContent = unitName("mm");
      round.set(typed.round); deep.set(typed.deep, typed.deepText); flip.checked = typed.flip;
      deeper.set(Math.round(typed.boost * 100)); fineness.set(Math.round(typed.fine * 100)); smooth.set(Math.round(typed.smooth * 100)); lines.set(Math.round(typed.carved * 100));
      setNote(note, words);
      brushes.el.style.display = made ? "flex" : "none";
      brushes.show(brush);
      making = stage.setup;
      add.textContent = t(making ? "Make 3D" : "Done");
      add.style.display = (making ? stage.can : made) ? "" : "none";
    },
  };
}
