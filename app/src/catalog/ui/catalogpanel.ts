// The catalogue's window (`dec_picture_catalogue`): its pictures by category, one picture with what can be done with it, and Add to catalogue.
// It draws and says what was pressed; what a press does is `../start.ts`'s.
import { onPress, textButton, squareButton, fieldCss, guardOpenClicks, windowFrame } from "../../ui/look.ts";
import { plainField } from "../../ui/plainfield.ts";
import { iconSvg } from "../../ui/icons.ts";
import { C, LAYER, RADIUS, SPACE, TEXT_SIZE, WEIGHT, fontOf, lineOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { createViewer, type Part } from "./viewer.ts";
import { CATEGORIES, TYPES, STYLES, type Category, type At, type Item, type Shown, type Recipe } from "../shared/item.ts";

export type Use = "sketch" | "impression";
export interface Said { name: string; category: Category; type: string; style: string; source: string; repeats: boolean }
export interface Presses {
  /** a file chosen to be added */ take(file: File): void;
  turn(): void; white(on: boolean): void; corners(to: Recipe["corners"]): void;
  add(said: Said): void;
  /** each takes the marked part of the picture, or null for all of it */
  use(item: Shown, what: Use, part: Part | null): void; download(item: Shown, part: Part | null): void; keepPart(item: Shown, part: Part): void;
  remove(item: Item): void;
  /** back to the list */ list(): void;
}

export function createCatalogPanel(presses: Presses) {
  const el = document.createElement("div"); // (the whole screen, over everything, as the Settings page is)
  el.style.cssText = `position:fixed;inset:0;display:none;box-sizing:border-box;z-index:${LAYER.page};background:${C.page};color:${C.ink};font:${fontOf("page")};padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);outline:none;user-select:none;-webkit-user-select:none`;
  el.tabIndex = -1; // (it takes the keys, so that none of them works the model behind it)
  for (const kind of ["pointerdown", "pointerup", "click", "wheel", "contextmenu"]) el.addEventListener(kind, (e) => e.stopPropagation());
  el.addEventListener("keydown", (e) => e.stopPropagation());
  document.body.appendChild(el);
  const armed = guardOpenClicks(el); // (the press that opened it does not choose a picture)
  /** On a picture or on Add to catalogue: Escape goes back to the list, not out. */
  let inner = false;
  const shut = (): void => { el.style.display = "none"; };
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || el.style.display === "none") return;
    e.stopPropagation();
    if (inner) presses.list(); else shut();
  }, true);

  /** What the list is narrowed to; "" is any. */
  const wanted: { category: Category | ""; type: string; style: string; repeats: boolean } = { category: "", type: "", style: "", repeats: false };
  let urls: string[] = [];
  const said: Said = { name: "", category: "Ornaments", type: "", style: "", source: "", repeats: false };

  const words = (text: string, css = ""): HTMLElement => { const x = document.createElement("div"); x.textContent = text; x.style.cssText = css; return x; };
  const row = (...of: HTMLElement[]): HTMLElement => { const x = document.createElement("div"); x.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.tight};padding:${SPACE.tight};align-items:center`; x.append(...of); return x; };
  const faded = (text: string): HTMLElement => words(text, `padding:${SPACE.tight};color:${C.faded};font-size:${TEXT_SIZE.note}`);
  const picture = (of: Blob | string): HTMLImageElement => {
    const img = document.createElement("img");
    if (typeof of === "string") img.src = of;
    else { const url = URL.createObjectURL(of); urls.push(url); img.src = url; }
    return img;
  };
  const field = (label: string, value: string, set: (v: string) => void): HTMLElement => {
    const box = document.createElement("input");
    box.type = "text"; box.value = value; box.placeholder = t(label); plainField(box, "name");
    box.style.cssText = fieldCss() + ";flex:1;min-width:0";
    box.addEventListener("input", () => set(box.value));
    box.addEventListener("keydown", (e) => e.stopPropagation());
    box.style.userSelect = "text";
    return row(box);
  };
  let titled = "";
  /** The list while it is on screen, and where it stood when it was left. */
  let listing: HTMLDivElement | null = null, listAt = 0;
  const frame = (title: string, back: boolean): HTMLDivElement => {
    const was = el.style.display !== "none" && titled === title ? (el.lastElementChild as HTMLElement | null)?.scrollTop ?? 0 : 0;
    titled = title;
    if (listing?.isConnected) listAt = listing.scrollTop;
    listing = null;
    urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
    if (el.style.display === "none") armed();
    el.style.display = "flex";
    inner = back;
    const { head, body } = windowFrame(el);
    el.focus({ preventScroll: true });
    const close = squareButton(document.createElement("div"), { height: 28, min: 28, pad: 0 }, "flex:none");
    close.innerHTML = iconSvg("cross"); close.title = t("Close");
    onPress(close, back ? presses.list : shut);
    head.append(row(words(t(title), `flex:1;font-size:${TEXT_SIZE.title};font-weight:${WEIGHT.strong}`), close));
    if (was) queueMicrotask(() => { body.scrollTop = was; }); // (drawn again where it stood)
    return body;
  };
  /** A column in the middle, for one picture and what goes with it. */
  const column = (body: HTMLElement): HTMLElement => { const x = document.createElement("div"); x.style.cssText = "max-width:900px;margin:0 auto"; body.append(x); return x; };
  const chooser = (): void => {
    const input = document.createElement("input");
    input.type = "file"; input.accept = "image/*";
    input.addEventListener("change", () => { const file = input.files?.[0]; if (file) presses.take(file); });
    input.click();
  };

  /** The picture with its four corners, each to be dragged. */
  const cornered = (canvas: HTMLCanvasElement, corners: Recipe["corners"]): HTMLElement => {
    const holder = document.createElement("div");
    holder.style.cssText = "position:relative;width:fit-content;margin:0 auto;touch-action:none;padding:0";
    canvas.style.cssText = "display:block;max-width:100%;max-height:40vh";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 1 1"); svg.setAttribute("preserveAspectRatio", "none");
    svg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none";
    const line = document.createElementNS(svg.namespaceURI, "polygon");
    line.setAttribute("fill", "none"); line.setAttribute("stroke", C.tealStrong); line.setAttribute("stroke-width", "2"); line.setAttribute("vector-effect", "non-scaling-stroke");
    svg.append(line);
    const now = corners.map((c) => [...c]) as Recipe["corners"];
    const handles = now.map(() => document.createElement("div"));
    const place = (): void => {
      line.setAttribute("points", now.map((c) => c.join(",")).join(" "));
      handles.forEach((h, i) => { h.style.left = `${now[i]![0] * 100}%`; h.style.top = `${now[i]![1] * 100}%`; });
    };
    handles.forEach((handle, i) => {
      handle.style.cssText = `position:absolute;width:24px;height:24px;margin:-12px;border-radius:50%;border:2px solid ${C.tealStrong};background:${C.tealHover};opacity:.85;cursor:grab;touch-action:none;box-sizing:border-box`;
      handle.addEventListener("pointerdown", (e) => { e.preventDefault(); handle.setPointerCapture(e.pointerId); });
      handle.addEventListener("pointermove", (e) => {
        if (!handle.hasPointerCapture(e.pointerId)) return;
        const box = canvas.getBoundingClientRect(), unit = (v: number): number => Math.min(1, Math.max(0, v));
        now[i] = [unit((e.clientX - box.left) / box.width), unit((e.clientY - box.top) / box.height)] as At;
        place();
      });
      handle.addEventListener("pointerup", () => presses.corners(now));
    });
    place();
    holder.append(canvas, svg, ...handles);
    return holder;
  };

  const panel = {
    get open() { return el.style.display !== "none"; },
    close: shut,
    list(items: readonly Shown[]): void {
      const body = frame("Catalogue", false);
      const narrow = (to: Partial<typeof wanted>): void => { Object.assign(wanted, to); listing = null; listAt = 0; panel.list(items); };
      /** One line of choices, moved sideways where it does not fit. */
      const line = (...of: HTMLElement[]): HTMLElement => {
        const x = row(...of);
        x.style.flexWrap = "nowrap"; x.style.overflowX = "auto";
        of.forEach((b) => { b.style.flex = "none"; });
        return x;
      };
      const chip = (label: string, on: boolean, to: Partial<typeof wanted>): HTMLElement => textButton(label, { on, click: () => narrow(to) });
      el.firstElementChild!.append(line(
        textButton("Add to catalogue", { tone: "primary", click: chooser }),
        chip("All", !wanted.category, { category: "", type: "", style: "" }),
        ...CATEGORIES.map((c) => chip(c, wanted.category === c, { category: c, type: "", style: "" })),
      ));
      const inPurpose = items.filter((i) => (wanted.category ? i.category === wanted.category : i.category !== "Inspiration"));
      // only the kinds and styles that have pictures are offered
      const types = wanted.category ? TYPES[wanted.category].filter((k) => inPurpose.some((i) => i.type === k)) : [];
      if (types.length > 1) el.firstElementChild!.append(line(...types.map((k) => chip(k, wanted.type === k, { type: wanted.type === k ? "" : k, style: "" }))));
      const inType = inPurpose.filter((i) => !wanted.type || i.type === wanted.type);
      el.firstElementChild!.append(line(
        chip("Repeats across", wanted.repeats, { repeats: !wanted.repeats }),
        ...STYLES.filter((y) => wanted.style === y || inType.some((i) => i.style === y)).map((y) => chip(y, wanted.style === y, { style: wanted.style === y ? "" : y })),
      ));
      listing = body;
      const at = listAt;
      if (at) queueMicrotask(() => { body.scrollTop = at; });
      const shown = inType.filter((i) => (!wanted.style || i.style === wanted.style) && (!wanted.repeats || i.repeats));
      if (!shown.length) return void body.append(faded(t("No pictures yet.")));
      const grid = document.createElement("div");
      grid.style.cssText = `display:grid;grid-template-columns:repeat(auto-fill,minmax(min(260px,44vw),1fr));gap:${SPACE.row};padding:${SPACE.row}`;
      for (const item of shown) {
        const tile = document.createElement("div");
        const img = picture(typeof item.picture === "string" ? item.thumb : item.picture); // (one added here has only a very small `thumb`)
        tile.style.cssText = `aspect-ratio:1;border:${lineOf(C.line)};border-radius:${RADIUS.card};background:${C.paper};padding:${SPACE.close};cursor:pointer;min-width:0;min-height:0;overflow:hidden`;
        tile.setAttribute("aria-label", item.name); // (the name is shown once the picture is pressed, `in_4236`)
        img.loading = "lazy"; img.alt = ""; img.draggable = false;
        img.style.cssText = "display:block;width:100%;height:100%;object-fit:contain";
        tile.append(img);
        tile.addEventListener("pointerenter", () => { tile.style.borderColor = C.teal; });
        tile.addEventListener("pointerleave", () => { tile.style.borderColor = C.line; });
        onPress(tile, () => panel.one(item));
        grid.append(tile);
      }
      body.append(grid);
    },
    one(item: Shown): void {
      const body = column(frame("Catalogue", true));
      let part: Part | null = null, picking = false;
      const tools = row(), does = row();
      const viewer = createViewer(picture(item.picture), (p) => { part = p; draw(); });
      const draw = (): void => {
        tools.replaceChildren(
          textButton("Select a part", { on: picking, click: () => { picking = !picking; viewer.pick(picking); draw(); } }),
          textButton("Whole picture", { click: () => { picking = false; viewer.pick(false); viewer.whole(); draw(); } }),
        );
        does.replaceChildren();
        if (item.category !== "Inspiration") does.append(
          textButton("Image to sketch", { click: () => presses.use(item, "sketch", part) }),
          textButton("Impression", { click: () => presses.use(item, "impression", part) }),
        );
        does.append(textButton("Download", { click: () => presses.download(item, part) }));
        const marked = part;
        if (marked) does.append(textButton("Add to catalogue", { click: () => presses.keepPart(item, marked) }));
        if (typeof item.picture !== "string") does.append(textButton("Delete", { click: () => presses.remove(item as Item) }));
      };
      draw();
      body.append(viewer.el, tools, row(words(item.name, `font-weight:${WEIGHT.strong}`)));
      if (item.source) body.append(faded(item.source));
      body.append(does);
    },
    /** A new picture: `file` as read, with the corners on it, and `result` as the recipe makes it. */
    adding(file: HTMLCanvasElement, result: HTMLCanvasElement, recipe: Recipe, name: string): void {
      const body = column(frame("Add to catalogue", true));
      said.name = said.name || name;
      result.style.cssText = "display:block;max-width:100%;max-height:30vh;margin:0 auto";
      body.append(faded(t("Drag the corners round the picture.")), cornered(file, recipe.corners));
      body.append(row(textButton("Turn", { click: presses.turn }), textButton("White paper", { on: recipe.white, click: () => presses.white(!recipe.white) })));
      body.append(result, field("Name", said.name, (v) => { said.name = v; }), field("Source and rights", said.source, (v) => { said.source = v; }));
      const kinds = row(), types = row(), styles = row(), draw = (): void => {
        kinds.replaceChildren(...CATEGORIES.map((c) => textButton(c, { on: said.category === c, click: () => { said.category = c; said.type = ""; draw(); } })),
          textButton("Repeats across", { on: said.repeats, click: () => { said.repeats = !said.repeats; draw(); } }));
        types.replaceChildren(...TYPES[said.category].map((k) => textButton(k, { on: said.type === k, click: () => { said.type = said.type === k ? "" : k; draw(); } })));
        styles.replaceChildren(...STYLES.map((y) => textButton(y, { on: said.style === y, click: () => { said.style = said.style === y ? "" : y; draw(); } })));
      };
      draw();
      body.append(faded(t("Category")), kinds, types, faded(t("Style")), styles, row(textButton("Save", { tone: "primary", click: () => presses.add({ ...said, name: said.name.trim() || name }) })));
    },
    /** The next picture starts with no name; its category stays, and its source unless one comes with it, as the next is often from the same place. */
    added(source = ""): void { said.name = ""; if (source) said.source = source; },
    message(text: string): void { const body = frame("Catalogue", true); body.append(faded(t(text))); },
  };
  return panel;
}
