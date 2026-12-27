// Scan 3's window (`dec_scan3d`): the screen where the part of a photo is chosen, and the rows with the width, depth, thickness and the rest, which
// stay beside the world view where the relief is drawn. It shows what it is told and says what the person did.
import { textButton, guardOpenClicks } from "../../ui/look.ts";
import { panelShell, panelTitle, panelRow, numberInput, noteBox, setNote, panelButtons } from "../../ui/panelkit.ts";
import { C, HEX, LAYER, fontOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { unitName } from "../../shared/units.ts";

export interface ReliefTyped { width: string; depth: string; thickness: string }
/** Four places in the photo, in its pixels: top left, top right, bottom right, bottom left. */
type Corners = [[number, number], [number, number], [number, number], [number, number]];
export interface ReliefSays { choose(): void; /** a file dropped on the screen */ dropped(file: File): void; /** go on with the picture chosen before */ again(): void; /** a size, the smoothing, the fine detail or the detail depth changed */ change(typed: ReliefTyped, smoothing: number, detail: number, boost: number): void; /** the person wants to choose the part of the photo again */ select(): void; /** the depth model switched on or off */ useModel(on: boolean): void; /** the photo worn on the panel, or not */ colour(on: boolean): void; add(): void; save(): void; close(): void }

export function createReliefPanel(host: HTMLElement, say: ReliefSays) {
  const veil = document.createElement("div");
  veil.style.cssText = `position:fixed;inset:0;display:none;background:${C.paper};z-index:${LAYER.dialog};font:${fontOf("page")}`;
  const card = panelShell(host, "scan3d", () => say.close(), undefined, "left");
  const armed = guardOpenClicks(card);
  host.appendChild(veil);

  const note = noteBox("info");
  const choose = textButton("Choose photo…", { click: () => say.choose() });
  const smooth = document.createElement("input");
  smooth.type = "range"; smooth.min = "0"; smooth.max = "100"; smooth.step = "5"; smooth.value = "40";
  const fine = document.createElement("input");
  fine.type = "range"; fine.min = "0"; fine.max = "100"; fine.step = "5"; fine.value = "0";
  const deeper = document.createElement("input");
  deeper.type = "range"; deeper.min = "50"; deeper.max = "300"; deeper.step = "10"; deeper.value = "100";
  const changed = (): void => say.change({ width: width.value, depth: depth.value, thickness: thickness.value }, Number(smooth.value) / 100, Number(fine.value) / 100, Number(deeper.value) / 100);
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
  const cut = document.createElement("input");
  cut.type = "checkbox";
  const cutRow = panelRow(t("Remove background"), cut);
  cut.addEventListener("change", () => { shade(); paint(); });
  const deeperRow = panelRow(t("Detail depth"), deeper, "100%");
  deeperRow.unit.style.width = "38px";
  deeper.addEventListener("input", () => { deeperRow.unit.textContent = `${deeper.value}%`; });
  deeper.addEventListener("change", changed);
  const useModel = document.createElement("input");
  useModel.type = "checkbox"; useModel.checked = true;
  const modelRow = panelRow(t("Depth model"), useModel);
  useModel.addEventListener("change", () => { fineRow.el.style.display = deeperRow.el.style.display = useModel.checked ? "" : "none"; say.useModel(useModel.checked); });
  const colour = document.createElement("input");
  colour.type = "checkbox"; colour.checked = true;
  const colourRow = panelRow(t("Colour"), colour);
  colour.addEventListener("change", () => say.colour(colour.checked));
  const save = textButton("Save with colour", { click: () => say.save() });
  const buttons = panelButtons({ label: "Cancel", click: () => say.close() }, { label: "Add to model", click: () => say.add() });
  const setCorners = textButton("Change the selection", { click: () => say.select() });
  const useCorners = textButton("Make 3D", { click: () => picked() });
  const autoCorners = textButton("Use the whole photo", { click: () => {
    if (!pick) return;
    const x = pick.photo.width - 1, y = pick.photo.height - 1;
    pick.corners = [[0, 0], [x, 0], [x, y], [0, y]];
    shade(); paint();
  } });
  card.append(panelTitle(t("Scan 3")), note, choose, setCorners, useCorners, autoCorners, cutRow.el, ...sizes.map((r) => r.el), smoothRow.el, modelRow.el, deeperRow.el, fineRow.el, colourRow.el, save, buttons);
  /** what is put away while the corners are being set, and before there is a panel */
  const ofPanel = [setCorners, ...sizes.map((r) => r.el), smoothRow.el, modelRow.el, deeperRow.el, fineRow.el, colourRow.el, save, buttons.lastElementChild as HTMLElement];
  // a small turning mark, in a corner, while the depth is being read
  const wait = document.createElement("div");
  wait.style.cssText = `position:fixed;right:24px;bottom:90px;z-index:${LAYER.window};width:32px;height:32px;box-sizing:border-box;border-radius:50%;border:4px solid transparent;border-top-color:${C.ink};border-left-color:${C.ink};display:none`;
  host.appendChild(wait);
  wait.animate?.([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 900, iterations: Infinity });
  // the first screen: a large picture mark behind, the upload button, and the whole screen takes a picture that is dropped on it
  const start = document.createElement("div");
  start.style.cssText = `position:absolute;inset:0;display:none;align-items:center;justify-content:center`;
  const mark = document.createElement("div");
  mark.innerHTML = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="0.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3.5" width="20" height="17" rx="2"/><circle cx="8" cy="9" r="2"/><path d="M3 18.5l6-6 4 4 3-3 5 5"/></svg>';
  mark.style.cssText = `position:absolute;width:min(80vw,80vh,560px);height:min(80vw,80vh,560px);color:${C.line};pointer-events:none`;
  const front = document.createElement("div");
  front.style.cssText = "position:relative;display:flex;flex-direction:column;align-items:center;gap:12px;padding:16px;text-align:center";
  const heading = document.createElement("div");
  heading.textContent = t("Drag and drop a picture here");
  heading.style.cssText = `font:${fontOf("large", "strong")};color:${C.ink}`;
  const hint = document.createElement("div");
  hint.textContent = t("A carving, taken straight on, on a plain background works best.");
  hint.style.cssText = `color:${C.faded};max-width:320px`;
  const trouble = noteBox("warn");
  const again = textButton("Use the last picture", { click: () => say.again() });
  front.append(heading, hint, trouble, textButton("Upload image", { tone: "primary", click: () => say.choose() }), again, textButton("Cancel", { click: () => say.close() }));
  start.append(mark, front);
  veil.append(start);
  let starting = false;
  const carries = (e: DragEvent): boolean => !!e.dataTransfer?.types.includes("Files");
  // (while this screen or the corners are up a dropped file is a picture for them, not a model to import)
  veil.addEventListener("dragover", (e) => { if (!carries(e)) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer!.dropEffect = "copy"; mark.style.color = C.teal; });
  veil.addEventListener("dragleave", (e) => { if (!veil.contains(e.relatedTarget as Node | null)) mark.style.color = C.line; });
  veil.addEventListener("drop", (e) => {
    if (!carries(e)) return;
    e.preventDefault(); e.stopPropagation(); mark.style.color = C.line;
    const file = e.dataTransfer!.files[0];
    if (file) say.dropped(file);
  });

  const showing = (made: boolean, corners: boolean, waiting = false): void => {
    starting = false;
    start.style.display = "none";
    card.style.display = "block";
    for (const el of ofPanel) el.style.display = (made || waiting) && !corners ? "" : "none";
    // (nothing can be saved or added before there is a panel)
    if (waiting) save.style.display = (buttons.lastElementChild as HTMLElement).style.display = "none";
    wait.style.display = waiting && !corners ? "block" : "none";
    if (!useModel.checked) fineRow.el.style.display = deeperRow.el.style.display = "none";
    useCorners.style.display = autoCorners.style.display = cutRow.el.style.display = corners ? "" : "none";
    // (the setup covers the page; with the relief made, the world view is what is seen)
    veil.style.display = flat.style.display = corners ? "block" : "none";
    card.style.zIndex = corners ? LAYER.dialogCard : LAYER.window;
  };

  // the photo with its four corner marks, to drag
  const flat = document.createElement("canvas");
  flat.style.cssText = "position:absolute;right:0;top:0;width:calc(100% - 320px);height:100%;display:none;touch-action:none;cursor:crosshair";
  veil.append(flat);
  let pick: { photo: HTMLCanvasElement; corners: Corners; removed: (corners: Corners) => [number, number][][]; done: (set: Corners, cut: boolean) => void } | null = null,
    patches: [number, number][][] = [], place = { x: 0, y: 0, k: 1 }, dragged = -1;
  // (a canvas cannot read the page's colour names: the numbers themselves)
  const dark = `#${HEX.ink.toString(16).padStart(6, "0")}`, pale = `#${HEX.paper.toString(16).padStart(6, "0")}`;
  /** What the background tick would take away, worked out anew (not while a mark is being dragged). */
  function shade(): void { patches = pick && cut.checked ? pick.removed(pick.corners) : []; }
  function paint(): void {
    if (!pick || veil.style.display === "none") return;
    const { clientWidth: w, clientHeight: h } = flat, ratio = window.devicePixelRatio, g = flat.getContext("2d")!;
    flat.width = w * ratio; flat.height = h * ratio;
    g.scale(ratio, ratio);
    const k = Math.min((w - 48) / pick.photo.width, (h - 48) / pick.photo.height);
    place = { k, x: (w - pick.photo.width * k) / 2, y: (h - pick.photo.height * k) / 2 };
    g.drawImage(pick.photo, place.x, place.y, pick.photo.width * k, pick.photo.height * k);
    g.beginPath();
    for (const patch of patches) { patch.forEach(([x, y], i) => (i ? g.lineTo(place.x + x * k, place.y + y * k) : g.moveTo(place.x + x * k, place.y + y * k))); g.closePath(); }
    g.globalAlpha = 0.65; g.fillStyle = dark; g.fill(); g.globalAlpha = 1;
    const at = pick.corners.map(([x, y]) => [place.x + x * k, place.y + y * k] as const);
    g.beginPath();
    at.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    // (dark under light, so the lines show on any picture)
    for (const [colour_, thick] of [[dark, 4], [pale, 2]] as const) { g.strokeStyle = colour_; g.lineWidth = thick; g.stroke(); }
    for (const [x, y] of at) {
      g.beginPath(); g.arc(x, y, 10, 0, 2 * Math.PI);
      for (const [colour_, thick] of [[dark, 5], [pale, 2]] as const) { g.strokeStyle = colour_; g.lineWidth = thick; g.stroke(); }
    }
  }
  const spot = (e: PointerEvent): [number, number] => {
    const r = flat.getBoundingClientRect();
    return [Math.min(pick!.photo.width - 1, Math.max(0, (e.clientX - r.left - place.x) / place.k)), Math.min(pick!.photo.height - 1, Math.max(0, (e.clientY - r.top - place.y) / place.k))];
  };
  flat.addEventListener("pointerdown", (e) => {
    if (!pick) return;
    const [x, y] = spot(e), far = pick.corners.map(([cx, cy]) => Math.hypot(cx - x, cy - y) * place.k);
    const nearest = far.indexOf(Math.min(...far));
    if (far[nearest]! > 40) return;
    dragged = nearest; flat.setPointerCapture(e.pointerId);
  });
  flat.addEventListener("pointermove", (e) => { if (pick && dragged >= 0) { pick.corners[dragged] = spot(e); patches = []; paint(); } });
  for (const type of ["pointerup", "pointercancel"]) flat.addEventListener(type, () => { if (dragged < 0) return; dragged = -1; shade(); paint(); });
  function picked(): void {
    const was = pick;
    pick = null;
    was?.done(was.corners, cut.checked);
  }

  // while the photo's setup is up its keys and pointers are its own: nothing reaches the model
  const onKey = (e: KeyboardEvent): void => {
    if (!pick && !starting) return; // (beside the world view the keys are the view's: looking round, game mode, Esc)
    e.stopPropagation();
    if (e.type === "keydown" && e.key === "Escape") { e.preventDefault(); say.close(); }
    else if (pick && e.type === "keydown" && e.key === "Enter" && !e.repeat) { e.preventDefault(); picked(); }
  };
  for (const type of ["pointerdown", "wheel", "contextmenu"]) veil.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });
  window.addEventListener("resize", paint);

  return {
    open(typed: ReliefTyped): void {
      armed();
      width.value = typed.width; depth.value = typed.depth; thickness.value = typed.thickness;
      for (const r of sizes) r.unit.textContent = unitName("mm"); // (the setting may have changed since the panel was built)
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("keyup", onKey, true);
    },
    close(): void {
      veil.style.display = card.style.display = wait.style.display = "none";
      pick = null;
      starting = false;
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
    },
    /** The first screen; `before`: a picture was chosen earlier and can be gone on with; `wrong`: what went wrong with the last one. */
    start(before: boolean, wrong: string | null = null): void {
      pick = null; starting = true;
      card.style.display = wait.style.display = flat.style.display = "none";
      veil.style.display = "block"; start.style.display = "flex"; mark.style.color = C.line;
      again.style.display = before ? "" : "none";
      setNote(trouble, wrong);
    },
    /** Show the photo, to choose the part by four corners and whether to remove the background; `done` when the person says to make it. */
    pick(photo: HTMLCanvasElement, from: Corners, cutting: boolean, removed: (corners: Corners) => [number, number][][], done: (set: Corners, cut: boolean) => void): void {
      pick = { photo, corners: from.map((c) => [...c]) as Corners, removed, done };
      cut.checked = cutting;
      showing(false, true);
      shade(); paint();
    },
    /** `made`: whether there is a panel, `waiting` while its depth is still being read; null before there is one. */
    show(note_: string | null, made: { waiting: boolean } | null): void {
      setNote(note, note_);
      showing(!!made && !made.waiting, !!pick, !!made?.waiting);
    },
  };
}
