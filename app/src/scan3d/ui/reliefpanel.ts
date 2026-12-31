// Scan 3's window (`dec_scan3d`): it asks for a picture, then holds the rows with the width, depth, thickness and the rest, beside the world view
// where the photo and the relief are drawn. It shows what it is told and says what the person did.
import { textButton, guardOpenClicks } from "../../ui/look.ts";
import { panelShell, panelTitle, sectionTitle, panelRow, numberInput, noteBox, setNote, panelButtons } from "../../ui/panelkit.ts";
import { C, RADIUS, SPACE, lineOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { iconSvg } from "../../ui/icons.ts";
import { unitName, typedLength, lengthTypedText } from "../../shared/units.ts";

export interface ReliefTyped { width: string; depth: string; thickness: string }
/** How far each filter is applied, 0 to 1. */
export interface Filters { edges: number; ground: number; crisp: number; even: number }
export type Brushing = "push" | "pull" | "smooth" | "local" | "vee" | "gouge";
/** The sliders that can be brushed onto part of the carving. */
export type Setting = "depth" | "boost" | "detail" | "smoothing" | "mesh" | "sharp" | "carved" | "even" | "ground" | "crisp" | "edges";
export interface ReliefSays {
  carved(amount: number): void;
  /** the brush taken out or put away, or its doing, size or strength changed; its strokes all taken off */ brush(change: { on?: boolean; kind?: Brushing; setting?: Setting; sign?: 1 | -1; size?: number; strength?: number; /** the chisels', in mm */ width?: number; deep?: number; taper?: boolean; along?: boolean }): void; brushClear(): void;
  /** the strokes shown to be edited, or put away; the width of the chosen one (or all); the chosen one taken away, or put back flat */ lines(on: boolean): void; lineWidth(width: number): void; lineGone(): void; lineFlat(): void;
  /** look for shapes; one ticked or unticked; how far to rebuild them, 0 to 1 */ find(): void; shape(index: number, on: boolean): void; pick(index: number, choice: number): void; much(share: number): void; /** how strongly the close-ups' fine shape is used, 0 to 2 */ sharp(amount: number): void;
  choose(): void; /** a size, the smoothing, the fine detail the detail depth, the mesh detail or a filter changed */ change(typed: ReliefTyped, smoothing: number, detail: number, boost: number, share: number, filters: Filters): void;
  /** the person wants to choose the part of the photo again */ select(): void; /** the part marked is to be made */ make(): void;
  /** the background cut away, or not */ cut(on: boolean): void; /** the photo worn on the panel, or not */ colour(on: boolean): void; add(): void; save(): void; close(): void; step(which: "undo" | "redo"): void;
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

  // the sliders that can be brushed onto part of the carving, each with its button
  const brushable = new Map<Setting, { row: HTMLElement; button: HTMLButtonElement }>();
  let brushOut = false, brushed: Setting | null = null;
  /** A slider's row, its value said beside it; `say_` is told when it is let go. `local`: it can be brushed. */
  const slider = (label: string, min: number, max: number, step: number, words: (v: number) => string, done: () => void, local?: Setting) => {
    const input = document.createElement("input");
    input.type = "range"; input.min = String(min); input.max = String(max); input.step = String(step);
    const row = panelRow(label, input, " ");
    row.unit.style.cssText += ";width:8ch;flex:none;white-space:nowrap"; // (the longest value on one line, so the row keeps its height and the slider its length as it changes)
    const show_ = (): void => { row.unit.textContent = words(Number(input.value)); };
    input.addEventListener("input", show_);
    input.addEventListener("change", done);
    if (local) {
      const button = textButton("", { click: () => say.brush(brushOut && brushed === local ? { on: false } : { on: true, kind: "local", setting: local }) });
      button.innerHTML = iconSvg("paintbrush"); // i18n:ok markup
      button.title = `${t("Brush this setting")}: ${label}`;
      button.setAttribute("aria-label", button.title);
      button.style.cssText += ";flex:none;padding:2px 4px;min-width:0;display:none";
      row.unit.after(button);
      brushable.set(local, { row: row.el, button });
    }
    return { input, row, now: () => Number(input.value), set: (v: number) => { input.value = String(v); show_(); } };
  };
  const percent = (v: number): string => `${v}%`;
  // Mesh detail: the slider goes over these shares of the triangles
  const SHARES = [5, 10, 20, 35, 50, 70, 100];
  const changed = (): void => say.change({ width: width.value, depth: lengthTypedText(deep.now()), thickness: thickness.value }, smooth.now() / 100, fine.now() / 100, deeper.now() / 100, SHARES[coarse.now()] ?? 100, filtersNow());
  const deep = slider(t("Depth"), 1, 100, 0.5, (v) => `${lengthTypedText(v)} ${unitName("mm")}`, () => changed(), "depth");
  const smooth = slider(t("Smooth all"), 0, 100, 5, percent, () => changed(), "smoothing");
  const fine = slider(t("Fine detail"), 0, 200, 10, percent, () => changed(), "detail");
  const deeper = slider(t("Detail depth"), 50, 300, 10, percent, () => changed(), "boost");
  const coarse = slider(t("Mesh detail"), 0, SHARES.length - 1, 1, (v) => `${SHARES[v] ?? 100}%`, () => changed(), "mesh");
  // the filters, each from nothing to its whole strength
  const filter = (label: string, local: Setting) => slider(label, 0, 100, 5, percent, () => changed(), local);
  const edges = filter(t("Smooth features"), "edges"), ground = filter(t("Flat background"), "ground"), crisp = filter(t("Steep cuts"), "crisp"), even = filter(t("Even depth"), "even");
  const sharper = slider(t("Sharp detail"), 0, 200, 10, percent, () => say.sharp(sharper.now() / 100), "sharp");
  sharper.set(100);
  const lines = slider(t("Carved lines"), 0, 200, 10, percent, () => say.carved(lines.now() / 100), "carved");
  lines.set(0);
  // the strokes drawn on the panel, edited one at a time
  let editing = false;
  const edit = textButton("Edit lines", { click: () => say.lines(!editing) });
  const editHelp = document.createElement("div");
  editHelp.textContent = t("Drag a line up to pull it out, down to push it in.");
  editHelp.style.color = C.faded;
  // (the slider is half a stroke's width, in thousandths of the panel's longer side; `across` is that side in millimetres)
  let across = 300;
  const wide = slider(t("Line width"), 1, 20, 1, (v) => `${lengthTypedText(Math.round((2 * v * across) / 100) / 10)} ${unitName("mm")}`, () => say.lineWidth(wide.now() / 1000));
  const flatLine = textButton("Reset line", { click: () => say.lineFlat() }), goneLine = textButton("Remove line", { click: () => say.lineGone() });
  const editRows = [editHelp, wide.row.el, flatLine, goneLine];
  // the brush, as the Sculpt tool's: what it does, how wide and how strong
  const brush = textButton("Brush", { click: () => say.brush({ on: !brushOut }) });
  const brushHelp = document.createElement("div");
  brushHelp.textContent = t("Drag on the carving to brush, beside it to turn.");
  brushHelp.style.color = C.faded;
  const kinds = document.createElement("div");
  kinds.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.close}`;
  const picks = ([["push", "brushSub", "Push in"], ["pull", "brushAdd", "Pull out"], ["smooth", "brushSmooth", "Smooth"], ["vee", "brushCrease", "V chisel"], ["gouge", "brushFlat", "Round gouge"]] as const).map(([id, icon, label]) => {
    const b = textButton("", { click: () => say.brush({ kind: id }) });
    b.innerHTML = iconSvg(icon); // i18n:ok markup
    const name = document.createElement("span");
    name.textContent = t(label);
    b.append(name);
    b.style.cssText += `;display:flex;flex:1 1 30%;flex-direction:column;align-items:center`;
    kinds.append(b);
    return { id, b };
  });
  // a slider's brush: more of the setting where painted, or less
  const signs = document.createElement("div");
  signs.style.cssText = `display:flex;gap:${SPACE.close}`;
  const more_ = textButton("Brush more", { click: () => say.brush({ sign: 1 }) }), less_ = textButton("Brush less", { click: () => say.brush({ sign: -1 }) });
  signs.append(more_, less_);
  const size = slider(t("Brush size"), 5, 200, 1, (v) => `${v}`, () => {});
  size.input.addEventListener("input", () => say.brush({ size: size.now() }));
  const strength = slider(t("Strength"), 5, 100, 5, (v) => `${v}%`, () => {});
  strength.input.addEventListener("input", () => say.brush({ strength: strength.now() / 100 }));
  size.set(40); strength.set(50);
  const clear = textButton("Clear brush strokes", { click: () => say.brushClear() });
  const mm = (v: number): string => `${lengthTypedText(v)} ${unitName("mm")}`;
  const cutWide = slider(t("Cut width"), 0.5, 15, 0.5, mm, () => {});
  cutWide.input.addEventListener("input", () => say.brush({ width: cutWide.now() }));
  const cutDeep = slider(t("Cut depth"), 0.2, 8, 0.2, mm, () => {});
  cutDeep.input.addEventListener("input", () => say.brush({ deep: cutDeep.now() }));
  cutWide.set(3); cutDeep.set(1.4);
  const tick = (label: string, on: boolean, say_: (on: boolean) => void): HTMLElement => {
    const el = document.createElement("input");
    el.type = "checkbox"; el.checked = on;
    el.addEventListener("change", () => say_(el.checked));
    return panelRow(label, el).el;
  };
  const taper = tick(t("Tapered ends"), true, (on) => say.brush({ taper: on })), along = tick(t("Only along the photo's lines"), false, (on) => say.brush({ along: on }));
  const brushRows = [brushHelp, signs, kinds, cutWide.row.el, cutDeep.row.el, taper, along, size.row.el, strength.row.el, clear];
  const filtersNow = (): Filters => ({ edges: edges.now() / 100, ground: ground.now() / 100, crisp: crisp.now() / 100, even: even.now() / 100 });
  /** The depth's slider goes to this, further than usual if it has to. */
  const setDepth = (typed: string): void => { const mm = typedLength(typed) ?? 20; deep.input.max = String(Math.max(100, Math.ceil(mm))); deep.set(mm); };
  const box = (): HTMLInputElement => {
    const el = numberInput({ onInput: () => {}, onEnter: changed, onEscape: () => say.close() });
    el.addEventListener("change", changed);
    return el;
  };
  const width = box(), thickness = box();
  const sizes = [panelRow(t("Width"), width, unitName("mm")), panelRow(t("Thickness"), thickness, unitName("mm"))];
  smooth.set(10); fine.set(0); deeper.set(100); coarse.set(SHARES.indexOf(20));
  for (const f of [edges, ground, crisp, even]) f.set(0);
  const triangles = document.createElement("div");
  triangles.style.cssText = `color:${C.faded};text-align:right`;
  const cut = document.createElement("input");
  cut.type = "checkbox";
  const cutRow = panelRow(t("Remove background"), cut);
  cut.addEventListener("change", () => say.cut(cut.checked));
  const find = textButton("Repair", { click: () => say.find() });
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
  const buttons = panelButtons({ label: "Cancel", click: () => say.close() }, { label: "Done", click: () => say.add() });
  const add = buttons.lastElementChild as HTMLElement;
  const reselect = textButton("Adjust photo", { click: () => say.select() });
  const make = textButton("Make 3D", { tone: "primary", click: () => say.make() });
  // the rows of the part, by what they change; they stay below the photo's own while the part's photo is adjusted
  // the rows used less, folded away until asked for
  const rest = document.createElement("div");
  rest.style.display = "none";
  let unfolded = false;
  const more = textButton("More", { click: () => { unfolded = !unfolded; more.textContent = unfolded ? t("Less") : t("More"); rest.style.display = unfolded ? "" : "none"; } });
  rest.append(sharper.row.el, lines.row.el, even.row.el, ground.row.el, crisp.row.el, edges.row.el, find, drawing, list, rebuildRow.el);
  const ofPanel = [
    sectionTitle(t("Size")), ...sizes.map((r) => r.el),
    sectionTitle(t("Shape")), deep.row.el, deeper.row.el, fine.row.el, smooth.row.el, brush, ...brushRows, edit, ...editRows, coarse.row.el, triangles,
    more, rest,
    sectionTitle(t("View")), colourRow.el, ...looking.els,
  ];
  card.append(panelTitle(t("Scan to Impression")), note, ask, choose, cutRow.el, make, reselect, ...ofPanel, save, buttons);
  return {
    open(typed: ReliefTyped): void {
      armed();
      width.value = typed.width; setDepth(typed.depth); thickness.value = typed.thickness;
      for (const r of sizes) r.unit.textContent = unitName("mm"); // (the setting may have changed since the panel was built)
      card.style.display = "block";
    },
    close(): void { card.style.display = "none"; },
    /** The rows show these, after Undo or Redo. */
    set(typed: ReliefTyped, smoothing: number, detail: number, boost: number, share: number, filters: Filters, photo: boolean): void {
      edges.set(Math.round(filters.edges * 100)); ground.set(Math.round(filters.ground * 100)); crisp.set(Math.round(filters.crisp * 100)); even.set(Math.round(filters.even * 100));
      coarse.set(Math.max(0, SHARES.indexOf(share)));
      width.value = typed.width; setDepth(typed.depth); thickness.value = typed.thickness;
      smooth.set(Math.round(smoothing * 100)); fine.set(Math.round(detail * 100)); deeper.set(Math.round(boost * 100));
      colour.checked = photo;
    },
    /** The Carved lines slider shows this. */
    carved(amount: number): void { lines.set(Math.round(amount * 100)); },
    /** The rows of the strokes' editing: whether they are shown, the width beside the slider, and whether one is chosen. */
    editing(on: boolean, width: number, one: boolean, side: number): void {
      editing = on; across = side;
      edit.textContent = on ? t("Hide lines") : t("Edit lines");
      wide.set(Math.round(width * 1000));
      for (const el of editRows) el.style.display = on ? "" : "none";
      flatLine.style.display = goneLine.style.display = on && one ? "" : "none";
    },
    /** The brush's rows: whether it is out, what it does, and whether there are strokes to clear. */
    brushing(on: boolean, kind: Brushing, alongLines: boolean, strokes: boolean, setting: Setting, sign: 1 | -1): void {
      brushOut = on;
      const local = kind === "local" ? brushable.get(setting) : undefined;
      brushed = kind === "local" ? setting : null;
      // (the brush's rows stand under the slider being brushed, else under the Brush button)
      const after = local?.row ?? brush;
      if (after.nextElementSibling !== brushRows[0]) after.after(...brushRows);
      for (const [key, { button }] of brushable) {
        const chosen = on && brushed === key;
        button.setAttribute("aria-pressed", String(chosen));
        button.style.outline = chosen ? `2px solid ${C.teal}` : "none";
      }
      for (const [b, s] of [[more_, 1], [less_, -1]] as const) { b.setAttribute("aria-pressed", String(sign === s)); b.style.outline = sign === s ? `2px solid ${C.teal}` : "none"; }
      brush.textContent = on ? t("Put the brush away") : t("Brush");
      for (const el of brushRows) el.style.display = on && brush.style.display !== "none" ? "" : "none";
      kinds.style.display = on && !local && brush.style.display !== "none" ? "flex" : "none";
      signs.style.display = on && local && brush.style.display !== "none" ? "flex" : "none";
      for (const p of picks) { p.b.setAttribute("aria-pressed", String(p.id === kind)); p.b.style.outline = p.id === kind ? `2px solid ${C.teal}` : "none"; }
      const cutting = kind === "vee" || kind === "gouge";
      if (on) {
        if (!cutting) for (const el of [cutWide.row.el, cutDeep.row.el, taper, along]) el.style.display = "none";
        else strength.row.el.style.display = "none";
        // (a chisel is as wide as its cut; the brush's size says only where the lines are taken from)
        if (cutting && !alongLines) size.row.el.style.display = "none";
      }
      if (!strokes) clear.style.display = "none";
    },
    /** The Sharp detail slider shows this. */
    sharp(amount: number): void { sharper.set(Math.round(amount * 100)); },
    /** The shapes found (null: not looked for, and the button offers to), over this photo, and how far they are rebuilt. `can`: there is a depth to look in. */
    shapes(seen: ShapeSeen[] | null, photo: HTMLCanvasElement | null, much: number, can: boolean): void {
      seenShapes = seen; photoOf = photo;
      find.style.display = can && !seen ? "" : "none";
      drawing.style.display = list.style.display = rebuildRow.el.style.display = can && seen?.length ? "" : "none";
      rebuild.value = String(Math.round(much * 100)); rebuildRow.unit.textContent = `${rebuild.value}%`;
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
    /** `part`: there is a panel, and its rows are shown (also while its photo is adjusted). */
    show(note_: string | null, stage: Stage, cutting: boolean, part: boolean): void {
      setNote(note, note_);
      cut.checked = cutting;
      if (!part) triangles.textContent = "";
      ask.style.display = stage === "none" ? "flex" : "none";
      for (const el of ofPanel) el.style.display = part ? "" : "none";
      rest.style.display = part && unfolded ? "" : "none";
      edit.style.display = brush.style.display = part && stage === "made" ? "" : "none";
      for (const { button } of brushable.values()) button.style.display = part && stage === "made" ? "" : "none";
      if (!(editing && stage === "made")) for (const el of editRows) el.style.display = "none";
      make.style.display = cutRow.el.style.display = stage === "marking" ? "" : "none";
      reselect.style.display = part && stage !== "marking" ? "" : "none";
      // (nothing can be saved or added before there is a panel)
      save.style.display = add.style.display = part && stage !== "waiting" ? "" : "none";
    },
  };
}
