// The Scan part window (`dec_scan_part`): the picture with what was traced drawn over it, stood in the world view (`dec_scan_world`), and a panel with what to make of it, its dial
// (Cleanup for a part, Detail for line art, Darkness for filled shapes, `dec_scan_line_art`, `dec_scan_area_filled`), the area, the width and the way out. It shows what it is told and says what the person did.
import { textButton, guardOpenClicks } from "../../ui/look.ts";
import { createUploadBox } from "../../ui/uploadbox.ts";
import { panelShell, panelTitle, panelRow, choiceSelect, fillSelect, numberInput, noteBox, setNote, panelButtons } from "../../ui/panelkit.ts";
import { C, SPACE } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { unitName } from "../../shared/units.ts";

export type ScanAs = "part" | "photo" | "drawing" | "filled" | "repeat";
type Grey = { data: Uint8Array; w: number; h: number };
/** What came of a repeated shape: the copies found, one of them and the combined one, with its outlines (in the box's own pixels, `size` wide and high). */
export interface ScanRepeat { copies: { box: ScanBox; used: boolean }[]; combined: boolean; count: number; one: Grey; unit: Grey; lines: [number, number][][]; size: [number, number] }
export type ScanBox = [number, number, number, number];
/** A found pattern as the screen lists it: how much of the picture bears it out, and whether it is used. */
export interface PatternSeen { kind: "repeat" | "mirror" | "turn"; axis: string; order: number; share: number; on: boolean }
export interface ScanSays { /** a picture given */ take(file: File): void; as(what: ScanAs): void; cleanup(level: number): void; /** take the camera's slant out, or leave it */ tilt(on: boolean): void; /** the sheet of paper under the part, or none */ sheet(size: "a4" | "letter" | null): void; detail(value: number): void; dark(value: number): void; /** only this box of the picture is traced (left, top, width, height, its pixels); null: all of it */ area(box: ScanBox | null): void; /** a dab of the eraser, in the picture's pixels */ erase(x: number, y: number, r: number): void; unerase(): void; /** a press on the picture, to leave a copy out or put it back */ press(x: number, y: number): void; /** the typed length changed */ sized(width: string): void; /** a press in the view may have chosen a part of the sketch */ picked(): void; /** a size typed for the chosen part: the whole is scaled to it */ sizedBy(text: string): void; /** Done: the sketch stays */ make(width: string): void; /** Cancel: as before the window */ close(): void; /** the question about hand edits answered */ keep(): void; replace(): void; /** look for what repeats and mirrors */ find(): void; pattern(i: number, on: boolean): void; perfect(value: number): void; strict(value: number): void; /** the picture as it is to stand in the world, with the size typed, how much of it is seen and whether over the sketch; null: nothing stands */ world(picture: HTMLCanvasElement | null, typed: string, seen: { opacity: number; front: boolean }): void; /** the picture's pixel under a place on the page, also beyond its edges; null: the view is edge on */ spot(x: number, y: number): [number, number] | null; /** the press is on the world view itself */ inView(target: EventTarget | null): boolean }
export interface ScanShown { picture: HTMLCanvasElement | null; lines: [number, number][][]; note: string | null; as: ScanAs; erased: boolean; area: ScanBox | null; repeat: ScanRepeat | null; /** null: not looked for */ patterns: PatternSeen[] | null; perfect: number; strict: number; /** null: no slant was found; else whether it is taken out */ tilt: boolean | null; sheet: "a4" | "letter" | null; /** the length measured against the sheet, as typed; null: none */ measured: string | null; /** the lines are a real sketch over the picture: not drawn on it */ sketched: boolean; /** a change waits: the sketch was edited by hand */ asks: boolean; /** the longest length (or width) as it stands */ length: string; /** the part of the sketch chosen to size it by, and its size; null: sized by the longest length */ by: { what: "Diameter" | "Radius" | "Length"; text: string } | null }

export function createScanPanel(host: HTMLElement, steps: readonly string[], say: ScanSays) {
  const card = panelShell(host, "scan", () => say.close(), undefined, "left");
  const armed = guardOpenClicks(card);
  // the picture with what was traced over it: drawn here, and worn by a flat piece standing in the world
  let view = document.createElement("canvas"), open = false;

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
  let measured: string | null = null, byHand = ""; // (put in the length box once, so what is typed over it stays; `byHand`: what stood there before it, `in_4151`)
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
  const areaPick = textButton("Choose area", { click: () => { boxing = true; box = null; setNote(note, t("Drag a box on the picture.")); } });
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
    g.strokeStyle = getComputedStyle(card).getPropertyValue(C.teal.slice(4, -1)) || C.teal;
    g.lineWidth = Math.max(1, from.w / 120);
    const kx = from.w / size[0], ky = from.h / size[1];
    for (const line of lines) { g.beginPath(); line.forEach(([x, y], i) => (i ? g.lineTo(x * kx, y * ky) : g.moveTo(x * kx, y * ky))); g.stroke(); }
  };
  // how the picture shows under the real sketch (`dec_scan_picture_seen`): how strongly, whether over the lines; the wheel held down all but takes it away
  let peeking = false;
  const strength = document.createElement("input");
  strength.type = "range"; strength.min = "0"; strength.max = "100"; strength.step = "5"; strength.value = "50";
  const strengthRow = panelRow(t("Picture"), strength);
  const over = document.createElement("label"), onTop = document.createElement("input"), overSays = document.createElement("span");
  over.style.cssText = `display:flex;gap:${SPACE.loose};align-items:center;cursor:pointer`;
  onTop.type = "checkbox";
  overSays.textContent = t("Picture over the sketch");
  over.append(onTop, overSays);
  const seen = (): { opacity: number; front: boolean } => (shownNow?.sketched ? { opacity: peeking ? Math.min(0.08, Number(strength.value) / 100) : Number(strength.value) / 100, front: onTop.checked } : { opacity: 1, front: false });
  const look = (): void => { strengthRow.hint.textContent = `${strength.value}%`; redraw(); };
  strength.addEventListener("input", look);
  onTop.addEventListener("change", look);
  const peek = (on: boolean): void => { if (peeking === on) return; peeking = on; redraw(); };
  // in line art the picture is painted over to erase
  let erasing = false, painting = false, last: [number, number] | null = null;
  /** The picture's pixel under the pointer, held inside the picture; `on`: it was on the picture. */
  const onPicture = (e: PointerEvent): { at: [number, number]; on: boolean } | null => {
    const p = say.spot(e.clientX, e.clientY);
    if (!p) return null;
    const at: [number, number] = [Math.round(Math.min(view.width, Math.max(0, p[0]))), Math.round(Math.min(view.height, Math.max(0, p[1])))];
    return { at, on: p[0] >= 0 && p[1] >= 0 && p[0] <= view.width && p[1] <= view.height };
  };
  /** The eraser's dabs of the stroke being painted, shown until the trace is made again without them. */
  let dabs: [number, number, number][] = [], due = 0;
  const redraw = (): void => { due ||= requestAnimationFrame(() => { due = 0; if (shownNow && open) draw(shownNow); }); };
  const paint = (e: PointerEvent): void => {
    const here = say.spot(e.clientX, e.clientY), beside = say.spot(e.clientX + 12, e.clientY);
    if (!here || !beside) return;
    const [x, y] = here, r = Math.hypot(beside[0] - x, beside[1] - y); // (12 points of the screen, in the picture's pixels)
    const steps = last ? Math.max(1, Math.ceil(Math.hypot(x - last[0], y - last[1]) / (r / 2))) : 1; // (a quick drag leaves no gaps)
    const from = last ?? [x, y];
    for (let i = 1; i <= steps; i++) { const px = from[0] + (x - from[0]) * i / steps, py = from[1] + (y - from[1]) * i / steps; say.erase(px, py, r); dabs.push([px, py, r]); }
    last = [x, y];
    redraw();
  };
  // a drag that starts on the picture is the picture's, while there is something to do with it; any other turns the view as ever
  let held: number | null = null;
  const take = (e: PointerEvent): void => { e.preventDefault(); e.stopImmediatePropagation(); };
  const onDown = (e: PointerEvent): void => {
    pressed = [e.clientX, e.clientY];
    if (e.button === 1 && say.inView(e.target)) return peek(true); // (not taken: the view still has it, to move by)
    if (held !== null || e.button !== 0 || !e.isPrimary || !say.inView(e.target) || !(boxing || erasing || shownNow?.repeat)) return;
    const got = onPicture(e);
    if (!got?.on) return;
    take(e);
    if (boxing) corner = got.at;
    else if (shownNow?.repeat) return say.press(...got.at);
    else { painting = true; paint(e); }
    held = e.pointerId;
  };
  const onMove = (e: PointerEvent): void => {
    if (e.pointerId !== held) return;
    take(e);
    if (painting) return paint(e);
    const got = onPicture(e);
    if (!corner || !got) return;
    box = [Math.min(corner[0], got.at[0]), Math.min(corner[1], got.at[1]), Math.abs(got.at[0] - corner[0]), Math.abs(got.at[1] - corner[1])];
    redraw();
  };
  let pressed: [number, number] | null = null;
  const onUp = (e: PointerEvent): void => {
    // (a click, not a drag that turns the view: what it chose is looked at once the app has taken it)
    if (e.type === "pointerup" && e.button === 0 && held === null && pressed && Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) < 6 && say.inView(e.target)) setTimeout(() => { if (open) say.picked(); }, 50);
    if (e.button === 1 || e.type === "pointercancel") peek(false);
    if (e.pointerId !== held) return;
    take(e);
    held = null;
    if (painting) { painting = false; last = null; return say.detail(Number(detail.value)); }
    const picked = box; corner = null; boxing = false; box = null;
    if (picked && picked[2] >= 16 && picked[3] >= 16 && e.type === "pointerup") say.area(picked); else if (shownNow) show(shownNow);
  };
  // a sketch edited by hand is not replaced unasked (`dec_scan_live_sketch`)
  const question = noteBox("info"), answers = document.createElement("div");
  answers.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.loose}`;
  answers.append(textButton("Keep my edits", { click: () => say.keep() }), textButton("Replace with new trace", { click: () => say.replace() }));
  // in line art the eraser is taken up with a button: otherwise a drag on the picture is the sketch's
  let eraser = false;
  const erase = textButton("Erase", { click: () => { eraser = !eraser; if (shownNow) show(shownNow); } });
  const pointers: [string, (e: PointerEvent) => void][] = [["pointerdown", onDown], ["pointermove", onMove], ["pointerup", onUp], ["pointercancel", onUp]];
  // (a chosen part's size is taken when it is finished being typed: the sketch is made anew, and half a number would size it)
  const width = numberInput({ onInput: () => { if (shownNow?.by) return; measured = null; say.sized(width.value); }, onEnter: () => width.blur(), onEscape: () => width.blur() });
  width.addEventListener("change", () => { if (shownNow?.by) { measured = null; say.sizedBy(width.value); } });
  const widthRow = panelRow(t("Width"), width, unitName("mm"));
  const setUnit = (): void => { widthRow.unit.textContent = unitName("mm"); }; // (the setting may have changed since the panel was built)
  const buttons = panelButtons({ label: "Cancel", click: () => say.close() }, { label: "Done", click: () => say.make(shownNow?.by ? shownNow.length : width.value) });
  card.append(panelTitle(t("Scan to Sketch")), note, question, answers, upload.el, kindRow.el, paperRow.el, areaPick, areaAll, dialRow.el, slant, strengthRow.el, over, find, list, none, perfect.el, strict.el, detailRow.el, darkRow.el, pair, erase, unerase, widthRow.el, buttons);

  // keys typed in the window stay in it; the rest are the sketch's. Only Done and Cancel end the scan: a key never does
  const onKey = (e: KeyboardEvent): void => { if (e.target instanceof Node && card.contains(e.target)) e.stopPropagation(); };
  function show(v: ScanShown): void {
    const chose = !!shownNow?.by;
    shownNow = v;
    if (!painting) dabs = [];
    setNote(note, v.note);
    setNote(question, v.asks ? t("You edited this sketch. Replace it with the new trace?") : null);
    answers.style.display = v.asks ? "flex" : "none";
    upload.set(!!v.picture);
    const art = v.as !== "part", filled = v.as === "filled", ready = !!v.picture && v.lines.length > 0;
    kind.value = v.as;
    kindRow.el.style.display = v.picture ? "block" : "none";
    areaPick.style.display = v.picture ? "block" : "none";
    areaAll.style.display = v.picture && v.area ? "block" : "none";
    dialRow.el.style.display = ready && !art ? "block" : "none";
    paperRow.el.style.display = art ? "none" : "block";
    paper.value = v.sheet ?? "none";
    if (v.measured !== null && v.measured !== measured) { if (measured === null) byHand = width.value; width.value = v.measured; }
    else if (v.measured === null && measured !== null && width.value === measured) width.value = byHand; // (the measure is gone: so is its number, `in_4151`)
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
    widthRow.label.textContent = v.by ? t(v.by.what) : art ? t("Width") : t("Longest length"); // (a part's trace is turned, line art is not)
    widthRow.hint.textContent = ready && v.sketched && !v.by ? t("Or click a circle or line.") : "";
    if (v.by) { if (document.activeElement !== width) width.value = v.by.text; } else if (chose) width.value = v.length;
    erase.style.display = art && !repeat && ready ? "block" : "none";
    erase.textContent = t(eraser ? "Stop erasing" : "Erase");
    erasing = eraser && art && !repeat && ready;
    over.style.display = v.picture && v.sketched ? "flex" : "none";
    strengthRow.el.style.display = v.picture && v.sketched ? "block" : "none";
    strengthRow.hint.textContent = `${strength.value}%`;
    draw(v);
  }
  function draw(v: ScanShown): void {
    if (!v.picture) return say.world(null, width.value, seen());
    const art = v.as !== "part";
    view = document.createElement("canvas"); // (a new one each time: the world takes a canvas it has not seen)
    view.width = v.picture.width;
    view.height = v.picture.height;
    const g = view.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, view.width, view.height);
    g.globalAlpha = art && !v.sketched ? 0.25 : 1; // (line art is judged by its own lines; under a real sketch the slider says how faint)
    g.drawImage(v.picture, 0, 0);
    g.globalAlpha = 1;
    g.lineJoin = "round";
    const wide = art ? Math.max(1, v.picture.width / 700) : Math.max(2, v.picture.width / 350);
    const paintColour = (colour: string): string => (colour.startsWith("var(") ? getComputedStyle(card).getPropertyValue(colour.slice(4, -1)) : colour);
    for (const [colour, extra] of v.sketched ? [] : [[C.paper, 2], [C.teal, 0]] as const) {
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
    g.fillStyle = "rgba(128,128,128,.25)";
    for (const [x, y, r] of dabs) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    say.world(view, width.value, seen());
  }

  return {
    show,
    /** On a narrow screen the window lies over the middle: how far down the page it reaches. Beside it there is room: 0. */
    covers(): number { return card.offsetWidth > window.innerWidth * 0.5 ? card.offsetTop + card.offsetHeight : 0; }, // (its laid-out size: it may still be growing open)
    open(level: number, detailValue: number, darkValue: number, widthText: string): void {
      armed();
      fillSelect(kind, [{ id: "part", label: t("Part outline") }, { id: "photo", label: t("Line art from a photo") }, { id: "drawing", label: t("Line art from a drawing") }, { id: "filled", label: t("Filled shapes") }, { id: "repeat", label: t("Repeated shape") }], kind.value || "part");
      fillSelect(paper, [{ id: "none", label: t("No sheet") }, { id: "a4", label: t("A4") }, { id: "letter", label: t("US Letter") }], paper.value || "none");
      measured = null;
      detail.value = String(detailValue);
      dark.value = String(darkValue);
      boxing = false; corner = null; box = null; eraser = false; peeking = false;
      dial.value = String(level);
      dialRow.hint.textContent = t(steps[level]!);
      width.value = widthText;
      setUnit();
      card.style.display = "block";
      if (!open) for (const [type, heard] of pointers) window.addEventListener(type, heard as EventListener, true);
      open = true;
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("keyup", onKey, true);
    },
    close(): void {
      card.style.display = "none";
      open = false; held = null; painting = false; dabs = [];
      for (const [type, heard] of pointers) window.removeEventListener(type, heard as EventListener, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
    },
  };
}
