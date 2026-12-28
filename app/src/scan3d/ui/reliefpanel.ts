// Scan 3's window (`dec_scan3d`): it asks for a picture, then holds the rows with the width, depth, thickness and the rest, beside the world view
// where the photo and the relief are drawn. It shows what it is told and says what the person did.
import { textButton, guardOpenClicks } from "../../ui/look.ts";
import { panelShell, panelTitle, panelRow, numberInput, noteBox, setNote, panelButtons } from "../../ui/panelkit.ts";
import { C, LAYER, RADIUS, SPACE, lineOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { unitName } from "../../shared/units.ts";

export interface ReliefTyped { width: string; depth: string; thickness: string }
/** How far each filter is applied, 0 to 1. */
export interface Filters { edges: number; ground: number; crisp: number; even: number }
export interface ReliefSays {
  /** look for shapes; one ticked or unticked; how far to rebuild them, 0 to 1 */ find(): void; shape(index: number, on: boolean): void; pick(index: number, choice: number): void; much(share: number): void; /** how deep the photo's lines are pressed in, 0 to 1 */ lines(share: number): void;
  choose(): void; /** a size, the smoothing, the fine detail the detail depth, the mesh detail or a filter changed */ change(typed: ReliefTyped, smoothing: number, detail: number, boost: number, share: number, filters: Filters): void;
  /** the person wants to choose the part of the photo again */ select(): void; /** the part marked is to be made */ make(): void; /** the marks go back to the corners of the photo */ whole(): void;
  /** the background cut away, or not */ cut(on: boolean): void; /** the depth model switched on or off */ useModel(on: boolean): void; /** the photo worn on the panel, or not */ colour(on: boolean): void; add(): void; save(): void; close(): void; step(which: "undo" | "redo"): void;
}
/** What there is so far: no picture; the photo, its part being marked; the flat photo while its depth is read; the panel. */
export type Stage = "none" | "marking" | "waiting" | "made";
/** A shape found on the panel (`dec_scan_rebuild`): its words, whether it is put to use, and its outlines over the photo, in shares of the width and height. */
export interface ShapeSeen { words: string; on: boolean; boxes: [number, number, number, number][]; circles: [number, number, number][]; axis: "across" | "down" | null;
  /** the carvings a border's unit may have, as small pictures, and the one chosen */ choices?: { pictures: HTMLCanvasElement[]; pick: number } }

/** `looking`: the rows of the light and of the part's finish, shown while there is a part. */
export function createReliefPanel(host: HTMLElement, say: ReliefSays, looking: { els: HTMLElement[]; sync(): void }) {
  const card = panelShell(host, "scan3d", () => say.close(), undefined, "left");
  const armed = guardOpenClicks(card);
  // (a slider or tick box holds the keys once used, so Undo and Redo are heard here; a box being typed in keeps its own)
  card.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase(), at = e.target;
    if (!(e.ctrlKey || e.metaKey) || (key !== "z" && key !== "y")) return;
    if (!(at instanceof HTMLInputElement) || (at.type !== "range" && at.type !== "checkbox")) return;
    e.preventDefault(); e.stopPropagation();
    say.step(key === "y" || e.shiftKey ? "redo" : "undo");
  });

  const note = noteBox("info");
  // where the picture is asked for: a large picture mark in a dashed box, and the button (a picture dropped anywhere on the page does the same)
  const ask = document.createElement("div");
  ask.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:${SPACE.row};margin:${SPACE.close} 0;padding:${SPACE.loose};border:${lineOf(C.teal, "heavy", "dashed")};border-radius:${RADIUS.card};text-align:center`;
  const mark = document.createElement("div");
  mark.innerHTML = '<svg viewBox="0 0 24 24" width="96" height="96" fill="none" stroke="currentColor" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3.5" width="20" height="17" rx="2"/><circle cx="8" cy="9" r="2"/><path d="M3 18.5l6-6 4 4 3-3 5 5"/></svg>';
  mark.style.color = C.faded;
  const where = document.createElement("div");
  where.textContent = t("Drag and drop a picture here");
  const hint = document.createElement("div");
  hint.textContent = t("A carving, taken straight on, on a plain background works best.");
  hint.style.color = C.faded;
  ask.append(mark, where, hint);
  const choose = textButton("Upload image", { tone: "primary", click: () => say.choose() });

  const smooth = document.createElement("input");
  smooth.type = "range"; smooth.min = "0"; smooth.max = "100"; smooth.step = "5"; smooth.value = "40";
  const fine = document.createElement("input");
  fine.type = "range"; fine.min = "0"; fine.max = "100"; fine.step = "5"; fine.value = "0";
  const deeper = document.createElement("input");
  deeper.type = "range"; deeper.min = "50"; deeper.max = "300"; deeper.step = "10"; deeper.value = "100";
  // Mesh detail: the slider goes over these shares of the triangles
  const SHARES = [5, 10, 20, 35, 50, 70, 100];
  const coarse = document.createElement("input");
  coarse.type = "range"; coarse.min = "0"; coarse.max = String(SHARES.length - 1); coarse.step = "1"; coarse.value = coarse.max;
  const shareNow = (): number => SHARES[Number(coarse.value)] ?? 100;
  const changed = (): void => say.change({ width: width.value, depth: depth.value, thickness: thickness.value }, Number(smooth.value) / 100, Number(fine.value) / 100, Number(deeper.value) / 100, shareNow(), filtersNow());
  // the filters, each from nothing to its whole strength
  const filter = (label: string): { input: HTMLInputElement; row: ReturnType<typeof panelRow>; set(amount: number): void } => {
    const input = document.createElement("input");
    input.type = "range"; input.min = "0"; input.max = "100"; input.step = "5"; input.value = "0";
    const row = panelRow(label, input, "0%");
    row.unit.style.width = "38px";
    input.addEventListener("input", () => { row.unit.textContent = `${input.value}%`; });
    input.addEventListener("change", changed);
    return { input, row, set: (amount) => { input.value = String(Math.round(amount * 100)); row.unit.textContent = `${input.value}%`; } };
  };
  const edges = filter(t("Smooth, keep edges")), ground = filter(t("Flat background")), crisp = filter(t("Crisp cuts")), even = filter(t("Even depth"));
  const filterRows = [edges.row, ground.row, crisp.row, even.row];
  const filtersNow = (): Filters => ({ edges: Number(edges.input.value) / 100, ground: Number(ground.input.value) / 100, crisp: Number(crisp.input.value) / 100, even: Number(even.input.value) / 100 });
  const box = (): HTMLInputElement => {
    const el = numberInput({ onInput: () => {}, onEnter: changed, onEscape: () => say.close() });
    el.addEventListener("change", changed);
    return el;
  };
  const width = box(), depth = box(), thickness = box();
  const sizes = [panelRow(t("Width"), width, unitName("mm")), panelRow(t("Depth"), depth, unitName("mm")), panelRow(t("Thickness"), thickness, unitName("mm"))];
  const smoothRow = panelRow(t("Smoothing"), smooth);
  smooth.addEventListener("change", changed);
  const fineRow = panelRow(t("Fine detail"), fine);
  fine.addEventListener("change", changed);
  const coarseRow = panelRow(t("Mesh detail"), coarse, "100%");
  coarseRow.unit.style.width = "38px";
  coarse.addEventListener("input", () => { coarseRow.unit.textContent = `${shareNow()}%`; });
  coarse.addEventListener("change", changed);
  const triangles = document.createElement("div");
  triangles.style.cssText = `color:${C.faded};text-align:right`;
  const cut = document.createElement("input");
  cut.type = "checkbox";
  const cutRow = panelRow(t("Remove background"), cut);
  cut.addEventListener("change", () => say.cut(cut.checked));
  const deeperRow = panelRow(t("Detail depth"), deeper, "100%");
  deeperRow.unit.style.width = "38px";
  deeper.addEventListener("input", () => { deeperRow.unit.textContent = `${deeper.value}%`; });
  deeper.addEventListener("change", changed);
  const useModel = document.createElement("input");
  useModel.type = "checkbox"; useModel.checked = true;
  const modelRow = panelRow(t("Depth model"), useModel);
  useModel.addEventListener("change", () => { fineRow.el.style.display = deeperRow.el.style.display = useModel.checked ? "" : "none"; say.useModel(useModel.checked); });
  const find = textButton("Find shapes", { click: () => say.find() });
  // the photo, small, with the outline of each shape: the one under the pointer stands out
  const drawing = document.createElement("canvas");
  drawing.style.cssText = `display:block;width:100%;border-radius:${RADIUS.card}`;
  const list = document.createElement("div");
  const rebuild = document.createElement("input");
  rebuild.type = "range"; rebuild.min = "0"; rebuild.max = "100"; rebuild.step = "5"; rebuild.value = "100";
  const rebuildRow = panelRow(t("Rebuild"), rebuild, "100%");
  rebuildRow.unit.style.width = "38px";
  rebuild.addEventListener("input", () => { rebuildRow.unit.textContent = `${rebuild.value}%`; });
  rebuild.addEventListener("change", () => say.much(Number(rebuild.value) / 100));
  const carve = document.createElement("input");
  carve.type = "range"; carve.min = "0"; carve.max = "100"; carve.step = "5"; carve.value = "50";
  const carveRow = panelRow(t("Feature lines"), carve, "50%");
  carveRow.unit.style.width = "38px";
  carve.addEventListener("input", () => { carveRow.unit.textContent = `${carve.value}%`; });
  carve.addEventListener("change", () => say.lines(Number(carve.value) / 100));
  let seenShapes: ShapeSeen[] | null = null, photoOf: HTMLCanvasElement | null = null;
  function outline(over: number): void {
    if (!seenShapes || !photoOf) return;
    const w = 320, h = Math.round((w * photoOf.height) / photoOf.width), g = drawing.getContext("2d")!;
    drawing.width = w; drawing.height = h;
    g.drawImage(photoOf, 0, 0, w, h);
    seenShapes.forEach((shape, i) => {
      if (!shape.on && i !== over) return;
      // (dark under light, so the lines show on any picture)
      for (const [colour_, wide] of [[C.ink, i === over ? 7 : 4], [i === over ? C.teal : C.paper, i === over ? 3 : 1.5]] as const) {
        g.strokeStyle = colour_; g.lineWidth = wide; g.beginPath();
        for (const [x0, y0, x1, y1] of shape.boxes) g.rect(x0 * w, y0 * h, (x1 - x0) * w, (y1 - y0) * h);
        for (const [x, y, r] of shape.circles) { g.moveTo((x + r) * w, y * h); g.arc(x * w, y * h, r * w, 0, 2 * Math.PI); }
        if (shape.axis === "across") { g.moveTo(w / 2, 0); g.lineTo(w / 2, h); }
        if (shape.axis === "down") { g.moveTo(0, h / 2); g.lineTo(w, h / 2); }
        g.stroke();
      }
    });
  }
  const colour = document.createElement("input");
  colour.type = "checkbox"; colour.checked = true;
  const colourRow = panelRow(t("Show photo"), colour);
  colour.addEventListener("change", () => say.colour(colour.checked));
  const save = textButton("Save with colour", { click: () => say.save() });
  const buttons = panelButtons({ label: "Cancel", click: () => say.close() }, { label: "Add to model", click: () => say.add() });
  const add = buttons.lastElementChild as HTMLElement;
  const reselect = textButton("Change the selection", { click: () => say.select() });
  const make = textButton("Make 3D", { tone: "primary", click: () => say.make() });
  const whole = textButton("Use the whole photo", { click: () => say.whole() });
  card.append(panelTitle(t("Scan to Impression")), note, ask, choose, reselect, make, whole, cutRow.el, ...sizes.map((r) => r.el), smoothRow.el, modelRow.el, find, drawing, list, rebuildRow.el, carveRow.el, deeperRow.el, fineRow.el, ...filterRows.map((r) => r.el), coarseRow.el, triangles, colourRow.el, ...looking.els, save, buttons);
  const ofPanel = [reselect, ...sizes.map((r) => r.el), smoothRow.el, modelRow.el, deeperRow.el, fineRow.el, ...filterRows.map((r) => r.el), coarseRow.el, triangles, colourRow.el, ...looking.els];
  // a small turning mark, in a corner, while the depth is being read
  const wait = document.createElement("div");
  wait.style.cssText = `position:fixed;right:24px;bottom:90px;z-index:${LAYER.window};width:32px;height:32px;box-sizing:border-box;border-radius:50%;border:4px solid transparent;border-top-color:${C.ink};border-left-color:${C.ink};display:none`;
  host.appendChild(wait);
  wait.animate?.([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 900, iterations: Infinity });

  return {
    open(typed: ReliefTyped): void {
      armed();
      width.value = typed.width; depth.value = typed.depth; thickness.value = typed.thickness;
      for (const r of sizes) r.unit.textContent = unitName("mm"); // (the setting may have changed since the panel was built)
      card.style.display = "block";
    },
    close(): void { card.style.display = wait.style.display = "none"; },
    /** The rows show these, after Undo or Redo. */
    set(typed: ReliefTyped, smoothing: number, detail: number, boost: number, share: number, filters: Filters, model: boolean, photo: boolean): void {
      edges.set(filters.edges); ground.set(filters.ground); crisp.set(filters.crisp); even.set(filters.even);
      coarse.value = String(Math.max(0, SHARES.indexOf(share))); coarseRow.unit.textContent = `${share}%`;
      width.value = typed.width; depth.value = typed.depth; thickness.value = typed.thickness;
      smooth.value = String(Math.round(smoothing * 100)); fine.value = String(Math.round(detail * 100)); deeper.value = String(Math.round(boost * 100));
      deeperRow.unit.textContent = `${deeper.value}%`;
      useModel.checked = model; colour.checked = photo;
    },
    /** The shapes found (null: not looked for, and the button offers to), over this photo, and how far they are rebuilt. `can`: there is a depth to look in. */
    shapes(seen: ShapeSeen[] | null, photo: HTMLCanvasElement | null, much: number, lines: number, can: boolean): void {
      seenShapes = seen; photoOf = photo;
      find.style.display = can && !seen ? "" : "none";
      drawing.style.display = list.style.display = rebuildRow.el.style.display = can && seen?.length ? "" : "none";
      rebuild.value = String(Math.round(much * 100)); rebuildRow.unit.textContent = `${rebuild.value}%`;
      carveRow.el.style.display = can && seen ? "" : "none";
      carve.value = String(Math.round(lines * 100)); carveRow.unit.textContent = `${carve.value}%`;
      list.replaceChildren(...(seen ?? []).flatMap((shape, i) => {
        const tick = document.createElement("input");
        tick.type = "checkbox"; tick.checked = shape.on;
        tick.addEventListener("change", () => say.shape(i, tick.checked));
        const row = panelRow(shape.words, tick);
        row.el.addEventListener("pointerenter", () => outline(i));
        row.el.addEventListener("pointerleave", () => outline(-1));
        if (!shape.choices || !shape.on) return [row.el];
        // the carvings the unit may have: the person knows at a glance which is the flower
        const strip = document.createElement("div");
        strip.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.close};margin:${SPACE.close} 0`;
        shape.choices.pictures.forEach((picture, choice) => {
          const chosen = choice === shape.choices!.pick;
          picture.style.cssText = `width:72px;height:72px;cursor:pointer;box-sizing:border-box;border-radius:${RADIUS.card};border:${lineOf(chosen ? C.teal : "transparent", "heavy", "solid")}`;
          picture.addEventListener("click", () => say.pick(i, choice));
          strip.appendChild(picture);
        });
        return [row.el, strip];
      }));
      outline(-1);
    },
    /** The triangles the panel has. */
    count(n: number): void { triangles.textContent = `${n.toLocaleString()} ${t("triangles")}`; },
    /** The box beside Show photo, as it is now. */
    photo(on: boolean): void { colour.checked = on; },
    sync(): void { looking.sync(); },
    show(note_: string | null, stage: Stage, cutting: boolean): void {
      setNote(note, note_);
      cut.checked = cutting;
      const panel = stage === "waiting" || stage === "made";
      if (stage !== "made") triangles.textContent = "";
      ask.style.display = stage === "none" ? "flex" : "none";
      for (const el of ofPanel) el.style.display = panel ? "" : "none";
      if (!useModel.checked) fineRow.el.style.display = deeperRow.el.style.display = "none";
      make.style.display = whole.style.display = cutRow.el.style.display = stage === "marking" ? "" : "none";
      // (nothing can be saved or added before there is a panel)
      save.style.display = add.style.display = stage === "made" ? "" : "none";
      wait.style.display = stage === "waiting" ? "block" : "none";
    },
  };
}
