// The window of Views to 3D model (`dec_scan_views`): six places for pictures, the size and two dials, beside the world view where the solid
// is drawn. It shows what it is told and says what the person did.
import { textButton, guardOpenClicks } from "../../ui/look.ts";
import { panelShell, panelTitle, panelRow, numberInput, noteBox, setNote, panelButtons } from "../../ui/panelkit.ts";
import { C, RADIUS, SPACE, lineOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { unitName } from "../../shared/units.ts";

export type Which = "front" | "side" | "back" | "other" | "top" | "bottom";
export const WHICH: readonly Which[] = ["front", "side", "back", "other", "top", "bottom"];
const NAMES: Record<Which, string> = { front: "Front", side: "Side", back: "Back (optional)", other: "Other side (optional)", top: "Top (optional)", bottom: "Bottom (optional)" };
/** A place's picture: the whole of it, the object's box in it and the mask of the box; null box: nothing was told apart. */
export interface Slot { picture: HTMLCanvasElement; box: [number, number, number, number] | null; mask: Uint8Array | null; tolerance: number }
export interface ViewsSays {
  choose(which: Which): void; remove(which: Which): void; tolerance(which: Which, value: number): void;
  /** the height, as typed */ height(text: string): void; round(value: number): void; detail(value: number): void; flip(on: boolean): void;
  /** setting up: a picture is chosen to be worked on; "Make 3D", and back again */ pick(which: Which): void; make(): void; setup(): void;
  /** degrees, clockwise */ turn(which: Which, deg: number): void; reset(which: Which): void;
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
  const grid = document.createElement("div");
  grid.style.cssText = `display:grid;grid-template-columns:1fr 1fr;gap:${SPACE.row};margin:${SPACE.close} 0`;

  const places = WHICH.map((which) => {
    const el = document.createElement("div");
    el.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.tight};min-width:0`;
    const name = document.createElement("div");
    name.textContent = t(NAMES[which]);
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
    grid.append(el);
    return { which, canvas, cut, gone };
  });

  function draw(canvas: HTMLCanvasElement, slot: Slot | null, tall: number | null): void {
    const g = canvas.getContext("2d")!;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!slot) {
      g.strokeStyle = C.faded; g.lineWidth = 2; g.beginPath();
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
    g.strokeStyle = C.teal; g.lineWidth = 1; g.beginPath();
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
    textButton("Change picture", { click: () => { if (chosen) say.choose(chosen); } }),
    textButton("Start over", { click: () => { if (chosen) say.reset(chosen); } }),
  );
  own.append(hint, straightRow.el, row);
  const makeIt = textButton("Make 3D", { click: () => say.make() }), setUp = textButton("Set up pictures", { click: () => say.setup() });
  const height = numberInput({ onInput: () => {}, onEnter: () => say.height(height.value), onEscape: () => {} });
  height.addEventListener("change", () => say.height(height.value));
  const heightRow = panelRow(t("Height"), height, unitName("mm"));
  const slider = (label: string, done: (v: number) => void) => {
    const input = document.createElement("input");
    input.type = "range"; input.min = "0"; input.max = "100"; input.step = "5";
    const row = panelRow(t(label), input, " ");
    row.unit.style.width = "38px";
    input.addEventListener("input", () => { row.unit.textContent = `${input.value}%`; });
    input.addEventListener("change", () => done(Number(input.value)));
    return { el: row.el, set: (v: number): void => { input.value = String(v); row.unit.textContent = `${v}%`; } };
  };
  const round = slider("Rounding", (v) => say.round(v)), detail = slider("Surface detail", (v) => say.detail(v));
  const flip = document.createElement("input");
  flip.type = "checkbox";
  flip.addEventListener("change", () => say.flip(flip.checked));
  const flipRow = panelRow(t("Side picture: front on the right"), flip);
  const buttons = panelButtons({ label: "Cancel", click: () => say.close() }, { label: "Done", click: () => say.add() });
  const add = buttons.lastElementChild as HTMLElement;
  card.append(panelTitle(t("Views to 3D model")), note, help, own, makeIt, setUp, grid, flipRow.el, heightRow.el, round.el, detail.el, buttons);
  return {
    open(): void { armed(); card.style.display = "block"; },
    close(): void { card.style.display = "none"; },
    show(slots: Record<Which, Slot | null>, typed: { height: string; round: number; detail: number; flip: boolean }, words: string | null, made: boolean, stage: Stage): void {
      chosen = stage.chosen; turned = stage.turn;
      own.style.display = stage.setup && chosen ? "flex" : "none";
      const fine = turned - quarters();
      if (document.activeElement !== straight) { straight.value = String(fine); straightRow.unit.textContent = `${Math.round(fine * 2) / 2}°`; }
      round.el.style.display = detail.el.style.display = stage.setup ? "none" : "";
      makeIt.style.display = stage.setup && stage.can ? "" : "none";
      setUp.style.display = !stage.setup && Object.values(slots).some(Boolean) ? "" : "none";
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
      if (document.activeElement !== height) height.value = typed.height;
      heightRow.unit.textContent = unitName("mm");
      round.set(typed.round); detail.set(typed.detail); flip.checked = typed.flip;
      setNote(note, words);
      add.style.display = made ? "" : "none";
    },
  };
}
