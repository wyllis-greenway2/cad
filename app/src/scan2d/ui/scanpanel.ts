// The Scan part screen (`dec_scan_part`): the picture with what was traced drawn over it, and a panel with what to make of it, its dial
// (Cleanup for a part, Detail for line art, Darkness for filled shapes, `dec_scan_line_art`, `dec_scan_area_filled`), the area, the width and the way out. It shows what it is told and says what the person did.
import { textButton, guardOpenClicks } from "../../ui/look.ts";
import { createUploadBox } from "../../ui/uploadbox.ts";
import { panelShell, panelTitle, panelRow, choiceSelect, fillSelect, numberInput, noteBox, setNote, panelButtons } from "../../ui/panelkit.ts";
import { C, LAYER, SPACE, fontOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { unitName } from "../../shared/units.ts";

export type ScanAs = "part" | "photo" | "drawing" | "filled" | "repeat";
type Grey = { data: Uint8Array; w: number; h: number };
/** What came of a repeated shape: the copies found, one of them and the combined one, with its outlines (in the box's own pixels, `size` wide and high). */
export interface ScanRepeat { copies: { box: ScanBox; used: boolean }[]; combined: boolean; count: number; one: Grey; unit: Grey; lines: [number, number][][]; size: [number, number] }
export type ScanBox = [number, number, number, number];
/** A found pattern as the screen lists it: how much of the picture bears it out, and whether it is used. */
export interface PatternSeen { kind: "repeat" | "mirror" | "turn"; axis: string; order: number; share: number; on: boolean }
export interface ScanSays { /** a picture given */ take(file: File): void; as(what: ScanAs): void; cleanup(level: number): void; /** take the camera's slant out, or leave it */ tilt(on: boolean): void; /** the sheet of paper under the part, or none */ sheet(size: "a4" | "letter" | null): void; detail(value: number): void; dark(value: number): void; /** only this box of the picture is traced (left, top, width, height, its pixels); null: all of it */ area(box: ScanBox | null): void; /** a dab of the eraser, in the picture's pixels */ erase(x: number, y: number, r: number): void; unerase(): void; /** a press on the picture, to leave a copy out or put it back */ press(x: number, y: number): void; make(width: string): void; close(): void; /** look for what repeats and mirrors */ find(): void; pattern(i: number, on: boolean): void; perfect(value: number): void; strict(value: number): void }
export interface ScanShown { picture: HTMLCanvasElement | null; lines: [number, number][][]; note: string | null; as: ScanAs; erased: boolean; area: ScanBox | null; repeat: ScanRepeat | null; /** null: not looked for */ patterns: PatternSeen[] | null; perfect: number; strict: number; /** null: no slant was found; else whether it is taken out */ tilt: boolean | null; sheet: "a4" | "letter" | null; /** the length measured against the sheet, as typed; null: none */ measured: string | null }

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
  const upload = createUploadBox({ take: (file) => say.take(file) });
  const dial = document.createElement("input");
  dial.type = "range"; dial.min = "0"; dial.max = String(steps.length - 1); dial.step = "1";
  const dialRow = panelRow(t("Cleanup"), dial);
  dial.addEventListener("input", () => { dialRow.hint.textContent = t(steps[Number(dial.value)]!); });
  dial.addEventListener("change", () => say.cleanup(Number(dial.value)));
  const slant = document.createElement("label"), level = document.createElement("input"), slantSays = document.createElement("span");
  slant.style.cssText = `display:flex;gap:${SPACE.loose};align-items:center;cursor:pointer`;
  level.type = "checkbox";
  level.addEventListener("change", () => say.tilt(level.checked));
  slantSays.textContent = t("Correct camera tilt");
  slant.append(level, slantSays);
  const kind = choiceSelect(() => say.as(kind.value as ScanAs));
  const kindRow = panelRow(t("Scan as"), kind);
  const paper = choiceSelect(() => say.sheet(paper.value === "none" ? null : (paper.value as "a4" | "letter")));
  const paperRow = panelRow(t("Sheet under the part"), paper);
  let measured: string | null = null; // (put in the length box once, so what is typed over it stays)
  const detail = document.createElement("input");
  detail.type = "range"; detail.min = "0"; detail.max = "100"; detail.step = "5";
  const detailRow = panelRow(t("Detail"), detail);
  detail.addEventListener("change", () => say.detail(Number(detail.value)));
  const dark = document.createElement("input");
  dark.type = "range"; dark.min = "0"; dark.max = "100"; dark.step = "5";
  const darkRow = panelRow(t("Darkness"), dark);
  dark.addEventListener("change", () => say.dark(Number(dark.value)));
  // what repeats and mirrors (`dec_scan_compose`): looked for when asked, each tick a pattern, and how far to follow them
  const find = textButton("Find patterns", { click: () => say.find() });
  const list = document.createElement("div");
  const none = noteBox("info");
  const slider = (label: string, step: number, moved: (v: number) => void) => {
    const s = document.createElement("input");
    s.type = "range"; s.min = "0"; s.max = "100"; s.step = String(step);
    const row = panelRow(t(label), s);
    s.addEventListener("input", () => { row.hint.textContent = `${s.value}%`; });
    s.addEventListener("change", () => moved(Number(s.value)));
    return { el: row.el, set: (v: number): void => { s.value = String(v); row.hint.textContent = `${v}%`; } };
  };
  const perfect = slider("Perfect", 10, (v) => say.perfect(v)), strict = slider("Strictness", 5, (v) => say.strict(v));
  const nameOf = (p: PatternSeen): string => p.kind === "turn" ? t("Turns {0} times", p.order) : p.kind === "repeat" ? t(p.axis === "across" ? "Repeats across" : "Repeats down") : p.axis === "upright" ? t("Left-right mirror") : p.axis === "level" ? t("Top-bottom mirror") : `${t("Slanted mirror")} ${p.axis === "falling" ? "\u2572" : "\u2571"}`;
  const listPatterns = (seen: PatternSeen[]): void => {
    list.replaceChildren(...seen.map((p, i) => {
      const row = document.createElement("label"), tick = document.createElement("input"), says = document.createElement("span");
      row.style.cssText = `display:flex;gap:${SPACE.loose};align-items:center;cursor:pointer`;
      tick.type = "checkbox"; tick.checked = p.on;
      tick.addEventListener("change", () => say.pattern(i, tick.checked));
      says.textContent = `${nameOf(p)} · ${Math.round(p.share * 100)}%`;
      row.append(tick, says);
      return row;
    }));
  };
  // the area: once asked for, the next drag on the picture is the box
  let boxing = false, corner: [number, number] | null = null, box: ScanBox | null = null, shownNow: ScanShown | null = null;
  const areaPick = textButton("Choose area", { click: () => { boxing = true; box = null; view.style.cursor = "crosshair"; view.style.touchAction = "none"; setNote(note, t("Drag a box on the picture.")); } });
  const areaAll = textButton("Whole picture", { click: () => say.area(null) });
  const unerase = textButton("Undo erasing", { click: () => say.unerase() });
  // a repeated shape: one copy beside the combined one, so it is clear what was made
  const pair = document.createElement("div");
  pair.style.cssText = `display:flex;gap:${SPACE.loose};justify-content:center;text-align:center`;
  const shot = (): { el: HTMLElement; canvas: HTMLCanvasElement; says: HTMLElement } => {
    const el = document.createElement("div"), canvas = document.createElement("canvas"), says = document.createElement("div");
    canvas.style.cssText = "display:block;width:120px;height:auto";
    el.append(canvas, says); pair.append(el);
    return { el, canvas, says };
  };
  const single = shot(), merged = shot();
  const paintShot = (to: HTMLCanvasElement, from: Grey, lines: [number, number][][], size: [number, number]): void => {
    to.width = from.w; to.height = from.h;
    const g = to.getContext("2d")!, im = g.createImageData(from.w, from.h);
    from.data.forEach((v, i) => im.data.set([v, v, v, 255], 4 * i));
    g.putImageData(im, 0, 0);
    g.strokeStyle = getComputedStyle(veil).getPropertyValue(C.teal.slice(4, -1)) || C.teal;
    g.lineWidth = Math.max(1, from.w / 120);
    const kx = from.w / size[0], ky = from.h / size[1];
    for (const line of lines) { g.beginPath(); line.forEach(([x, y], i) => (i ? g.lineTo(x * kx, y * ky) : g.moveTo(x * kx, y * ky))); g.stroke(); }
  };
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
  view.addEventListener("pointerdown", (e) => { if (boxing && e.button === 0) { corner = onPicture(e); view.setPointerCapture(e.pointerId); return; } if (shownNow?.repeat && e.button === 0) { say.press(...onPicture(e)); return; } if (!erasing || e.button !== 0) return; painting = true; view.setPointerCapture(e.pointerId); paint(e); });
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
  card.append(panelTitle(t("Scan to Sketch")), note, upload.el, kindRow.el, paperRow.el, areaPick, areaAll, dialRow.el, slant, find, list, none, perfect.el, strict.el, detailRow.el, darkRow.el, pair, unerase, widthRow.el, buttons);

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
    upload.set(!!v.picture);
    const art = v.as !== "part", filled = v.as === "filled", ready = !!v.picture && v.lines.length > 0;
    kind.value = v.as;
    kindRow.el.style.display = v.picture ? "block" : "none";
    areaPick.style.display = v.picture ? "block" : "none";
    areaAll.style.display = v.picture && v.area ? "block" : "none";
    dialRow.el.style.display = ready && !art ? "block" : "none";
    paperRow.el.style.display = art ? "none" : "block";
    paper.value = v.sheet ?? "none";
    if (v.measured !== null && v.measured !== measured) width.value = v.measured;
    measured = v.measured;
    const repeat = v.as === "repeat";
    slant.style.display = v.tilt !== null ? "flex" : "none";
    level.checked = !!v.tilt;
    detailRow.el.style.display = v.picture && art && !filled && !repeat ? "block" : "none";
    detailRow.hint.textContent = ready ? String(v.lines.length) : "";
    darkRow.el.style.display = v.picture && (filled || (repeat && !!v.repeat)) ? "block" : "none";
    pair.style.display = v.repeat ? "flex" : "none";
    if (v.repeat) {
      paintShot(single.canvas, v.repeat.one, v.repeat.combined ? [] : v.repeat.lines, v.repeat.size);
      paintShot(merged.canvas, v.repeat.unit, v.repeat.lines, v.repeat.size);
      single.says.textContent = t("One copy");
      merged.says.textContent = v.repeat.combined ? t("{0} copies combined", v.repeat.count) : "";
      merged.el.style.display = v.repeat.combined ? "block" : "none";
    }
    const lineArt = v.as === "photo" || v.as === "drawing", seen = lineArt ? v.patterns : null;
    find.style.display = v.picture && lineArt && !v.patterns ? "block" : "none";
    listPatterns(seen ?? []);
    setNote(none, seen && !seen.length ? t("No patterns were found.") : null);
    perfect.el.style.display = strict.el.style.display = seen?.length ? "block" : "none";
    perfect.set(v.perfect); strict.set(v.strict);
    unerase.style.display = art && !repeat && v.erased ? "block" : "none";
    widthRow.el.style.display = ready ? "block" : "none";
    widthRow.label.textContent = art ? t("Width") : t("Longest length"); // (a part's trace is turned, line art is not)
    erasing = art && !repeat && ready;
    view.style.cursor = erasing || boxing ? "crosshair" : v.repeat ? "pointer" : "default";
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
    // the copies of a repeated shape: framed in teal, those left out in dashes of grey
    for (const [i, copy] of (v.repeat?.copies ?? []).entries()) {
      if (!i) continue;
      g.strokeStyle = copy.used ? paintColour(C.teal) : "rgba(128,128,128,.9)"; g.lineWidth = wide * 1.5; g.setLineDash(copy.used ? [] : [wide * 3, wide * 3]); g.strokeRect(...copy.box); g.setLineDash([]);
    }
    const framed = box ?? v.area;
    if (framed) { g.strokeStyle = paintColour(C.teal); g.lineWidth = wide; g.setLineDash([wide * 5, wide * 4]); g.strokeRect(...framed); g.setLineDash([]); }
  }

  return {
    show,
    open(level: number, detailValue: number, darkValue: number, widthText: string): void {
      armed();
      fillSelect(kind, [{ id: "part", label: t("Part outline") }, { id: "photo", label: t("Line art from a photo") }, { id: "drawing", label: t("Line art from a drawing") }, { id: "filled", label: t("Filled shapes") }, { id: "repeat", label: t("Repeated shape") }], kind.value || "part");
      fillSelect(paper, [{ id: "none", label: t("No sheet") }, { id: "a4", label: t("A4") }, { id: "letter", label: t("US Letter") }], paper.value || "none");
      measured = null;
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
