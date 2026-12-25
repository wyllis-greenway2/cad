// The Scan part screen (`dec_scan_part`): the picture with what was traced drawn over it, and a panel with what to make of it, its dial
// (Cleanup for a part, Detail for line art, Darkness for filled shapes, `dec_scan_line_art`, `dec_scan_area_filled`), the area, the width and the way out. It shows what it is told and says what the person did.
import { textButton, guardOpenClicks } from "./look.ts";
import { panelShell, panelTitle, panelRow, choiceSelect, fillSelect, numberInput, noteBox, setNote, panelButtons } from "./panelkit.ts";
import { C, LAYER, SPACE, fontOf } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";
import { unitName } from "../shared/units.ts";

export type ScanAs = "part" | "photo" | "drawing" | "filled";
export type ScanBox = [number, number, number, number];
export interface ScanSays { choose(): void; as(what: ScanAs): void; cleanup(level: number): void; detail(value: number): void; dark(value: number): void; /** only this box of the picture is traced (left, top, width, height, its pixels); null: all of it */ area(box: ScanBox | null): void; /** a dab of the eraser, in the picture's pixels */ erase(x: number, y: number, r: number): void; unerase(): void; make(width: string): void; close(): void }
export interface ScanShown { picture: HTMLCanvasElement | null; lines: [number, number][][]; note: string | null; as: ScanAs; erased: boolean; area: ScanBox | null }

export function createScanPanel(host: HTMLElement, steps: readonly string[], say: ScanSays) {
  const veil = document.createElement("div");
  veil.style.cssText = `position:fixed;inset:0;display:none;background:${C.paper};z-index:${LAYER.dialog};font:${fontOf("page")}`;
  const view = document.createElement("canvas");
  view.style.cssText = `position:absolute;right:${SPACE.loose};top:50%;transform:translateY(-50%);max-width:calc(100% - 340px);max-height:90%`;
  const card = panelShell(veil, "scan", () => say.close(), veil, "left");
  card.style.zIndex = LAYER.dialogCard;
  const armed = guardOpenClicks(veil);
  host.appendChild(veil);
  veil.append(view);

  const note = noteBox("info");
  const choose = textButton("Choose photo…", { click: () => say.choose() });
  const dial = document.createElement("input");
  dial.type = "range"; dial.min = "0"; dial.max = String(steps.length - 1); dial.step = "1";
  const dialRow = panelRow(t("Cleanup"), dial);
  dial.addEventListener("input", () => { dialRow.hint.textContent = t(steps[Number(dial.value)]!); });
  dial.addEventListener("change", () => say.cleanup(Number(dial.value)));
  const kind = choiceSelect(() => say.as(kind.value as ScanAs));
  const kindRow = panelRow(t("Scan as"), kind);
  const detail = document.createElement("input");
  detail.type = "range"; detail.min = "0"; detail.max = "100"; detail.step = "5";
  const detailRow = panelRow(t("Detail"), detail);
  detail.addEventListener("change", () => say.detail(Number(detail.value)));
  const dark = document.createElement("input");
  dark.type = "range"; dark.min = "0"; dark.max = "100"; dark.step = "5";
  const darkRow = panelRow(t("Darkness"), dark);
  dark.addEventListener("change", () => say.dark(Number(dark.value)));
  // the area: once asked for, the next drag on the picture is the box
  let boxing = false, corner: [number, number] | null = null, box: ScanBox | null = null, shownNow: ScanShown | null = null;
  const areaPick = textButton("Choose area", { click: () => { boxing = true; box = null; view.style.cursor = "crosshair"; view.style.touchAction = "none"; setNote(note, t("Drag a box on the picture.")); } });
  const areaAll = textButton("Whole picture", { click: () => say.area(null) });
  const unerase = textButton("Undo erasing", { click: () => say.unerase() });
  // in line art the picture is painted over to erase
  let erasing = false, painting = false, last: [number, number] | null = null;
  const onPicture = (e: PointerEvent): [number, number] => {
    const q = view.getBoundingClientRect(), k = view.width / q.width;
    return [Math.round(Math.min(view.width, Math.max(0, (e.clientX - q.left) * k))), Math.round(Math.min(view.height, Math.max(0, (e.clientY - q.top) * k)))];
  };
  const paint = (e: PointerEvent): void => {
    const box = view.getBoundingClientRect(), k = view.width / box.width, x = (e.clientX - box.left) * k, y = (e.clientY - box.top) * k, r = 12 * k;
    const steps = last ? Math.max(1, Math.ceil(Math.hypot(x - last[0], y - last[1]) / (r / 2))) : 1; // (a quick drag leaves no gaps)
    const from = last ?? [x, y];
    for (let i = 1; i <= steps; i++) say.erase(from[0] + (x - from[0]) * i / steps, from[1] + (y - from[1]) * i / steps, r);
    last = [x, y];
  };
  const stop = (): void => { if (painting) { painting = false; last = null; say.detail(Number(detail.value)); } };
  view.addEventListener("pointerdown", (e) => { if (boxing && e.button === 0) { corner = onPicture(e); view.setPointerCapture(e.pointerId); return; } if (!erasing || e.button !== 0) return; painting = true; view.setPointerCapture(e.pointerId); paint(e); });
  view.addEventListener("pointermove", (e) => {
    if (!corner || !shownNow) return;
    const at = onPicture(e);
    box = [Math.min(corner[0], at[0]), Math.min(corner[1], at[1]), Math.abs(at[0] - corner[0]), Math.abs(at[1] - corner[1])];
    draw(shownNow);
  });
  view.addEventListener("pointerup", () => {
    if (!corner) return;
    corner = null; boxing = false;
    const picked = box; box = null;
    if (picked && picked[2] >= 16 && picked[3] >= 16) say.area(picked); else if (shownNow) show(shownNow);
  });
  view.addEventListener("pointermove", (e) => { if (painting) { paint(e); const g = view.getContext("2d")!; g.fillStyle = "rgba(128,128,128,.25)"; const box = view.getBoundingClientRect(), k = view.width / box.width; g.beginPath(); g.arc((e.clientX - box.left) * k, (e.clientY - box.top) * k, 12 * k, 0, 7); g.fill(); } });
  view.addEventListener("pointerup", stop);
  view.addEventListener("pointercancel", () => { stop(); corner = null; box = null; boxing = false; if (shownNow) show(shownNow); });
  const width = numberInput({ onInput: () => {}, onEnter: () => say.make(width.value), onEscape: () => say.close() });
  const widthRow = panelRow(t("Width"), width, unitName("mm"));
  const setUnit = (): void => { widthRow.unit.textContent = unitName("mm"); }; // (the setting may have changed since the panel was built)
  const buttons = panelButtons({ label: "Cancel", click: () => say.close() }, { label: "Make sketch", click: () => say.make(width.value) });
  card.append(panelTitle(t("Scan part")), note, choose, kindRow.el, areaPick, areaAll, dialRow.el, detailRow.el, darkRow.el, unerase, widthRow.el, buttons);

  // while the screen is open its keys and pointers are its own: nothing reaches the model
  const onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.type === "keydown" && e.key === "Escape") { e.preventDefault(); say.close(); }
    // (Enter is answered here: a key stopped at the window never reaches the box)
    else if (e.type === "keydown" && e.key === "Enter" && !e.repeat && !(e.target instanceof HTMLButtonElement) && widthRow.el.style.display !== "none") { e.preventDefault(); say.make(width.value); }
  };
  for (const type of ["pointerdown", "wheel", "contextmenu"]) veil.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });

  function show(v: ScanShown): void {
    shownNow = v;
    setNote(note, v.note);
    view.style.display = v.picture ? "block" : "none";
    const art = v.as !== "part", filled = v.as === "filled", ready = !!v.picture && v.lines.length > 0;
    kind.value = v.as;
    kindRow.el.style.display = v.picture ? "block" : "none";
    areaPick.style.display = v.picture ? "block" : "none";
    areaAll.style.display = v.picture && v.area ? "block" : "none";
    dialRow.el.style.display = ready && !art ? "block" : "none";
    detailRow.el.style.display = v.picture && art && !filled ? "block" : "none";
    detailRow.hint.textContent = ready ? String(v.lines.length) : "";
    darkRow.el.style.display = v.picture && filled ? "block" : "none";
    unerase.style.display = art && v.erased ? "block" : "none";
    widthRow.el.style.display = ready ? "block" : "none";
    erasing = art && ready;
    view.style.cursor = erasing || boxing ? "crosshair" : "default";
    view.style.touchAction = erasing || boxing ? "none" : "auto";
    draw(v);
  }
  function draw(v: ScanShown): void {
    if (!v.picture) return;
    const art = v.as !== "part";
    view.width = v.picture.width;
    view.height = v.picture.height;
    const g = view.getContext("2d")!;
    g.globalAlpha = art ? 0.25 : 1; // (line art is judged by its own lines: the picture stays faint behind)
    g.drawImage(v.picture, 0, 0);
    g.globalAlpha = 1;
    g.lineJoin = "round";
    const wide = art ? Math.max(1, v.picture.width / 700) : Math.max(2, v.picture.width / 350);
    const paintColour = (colour: string): string => (colour.startsWith("var(") ? getComputedStyle(veil).getPropertyValue(colour.slice(4, -1)) : colour);
    for (const [colour, extra] of [[C.paper, 2], [C.teal, 0]] as const) {
      g.strokeStyle = paintColour(colour);
      g.lineWidth = wide + (art ? extra / 2 : extra);
      for (const line of v.lines) { g.beginPath(); line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
    }
    const framed = box ?? v.area;
    if (framed) { g.strokeStyle = paintColour(C.teal); g.lineWidth = wide; g.setLineDash([wide * 5, wide * 4]); g.strokeRect(...framed); g.setLineDash([]); }
  }

  return {
    show,
    open(level: number, detailValue: number, darkValue: number, widthText: string): void {
      armed();
      fillSelect(kind, [{ id: "part", label: t("Part outline") }, { id: "photo", label: t("Line art from a photo") }, { id: "drawing", label: t("Line art from a drawing") }, { id: "filled", label: t("Filled shapes") }], kind.value || "part");
      detail.value = String(detailValue);
      dark.value = String(darkValue);
      boxing = false; corner = null; box = null;
      dial.value = String(level);
      dialRow.hint.textContent = t(steps[level]!);
      width.value = widthText;
      setUnit();
      veil.style.display = card.style.display = "block";
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("keyup", onKey, true);
    },
    close(): void {
      veil.style.display = card.style.display = "none";
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
    },
  };
}
