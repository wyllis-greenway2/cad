// The catalogue's window (`dec_picture_catalogue`): its pictures by category, one picture with what can be done with it, and Add to catalogue.
// It draws and says what was pressed; what a press does is `../start.ts`'s.
import { onPress, textButton, squareButton, fieldCss, WINDOW, ROW_HOVER, windowFrame, ICON_AT } from "../../ui/look.ts";
import { plainField } from "../../ui/plainfield.ts";
import { iconSvg } from "../../ui/icons.ts";
import { C, LAYER, SPACE, TEXT_SIZE, WEIGHT } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { CATEGORIES, type Category, type At, type Item, type Shown, type Recipe } from "../shared/item.ts";

export type Use = "sketch" | "impression";
export interface Said { name: string; category: Category; source: string; repeats: boolean }
export interface Presses {
  /** a file chosen to be added */ take(file: File): void;
  turn(): void; white(on: boolean): void; corners(to: Recipe["corners"]): void;
  add(said: Said): void;
  use(item: Shown, what: Use): void; download(item: Shown): void; remove(item: Item): void;
  /** back to the list */ list(): void;
}

export function createCatalogPanel(presses: Presses) {
  const el = document.createElement("div");
  const under = ICON_AT.top + ICON_AT.size + 8; // (below the round buttons at the corners)
  el.style.cssText = `position:fixed;display:none;left:50%;top:${under}px;transform:translateX(-50%);width:min(420px,calc(100vw - 16px));max-height:calc(100vh - ${under + 8}px);box-sizing:border-box;z-index:${LAYER.menu};${WINDOW}`;
  for (const kind of ["pointerdown", "wheel", "contextmenu"]) el.addEventListener(kind, (e) => e.stopPropagation());
  document.body.appendChild(el);
  const shut = (): void => { el.style.display = "none"; };
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && el.style.display !== "none") { e.stopPropagation(); shut(); } }, true);

  let filter: Category | "All" = "All";
  let urls: string[] = [];
  const said: Said = { name: "", category: "Carving", source: "", repeats: false };

  const words = (text: string, css = ""): HTMLElement => { const x = document.createElement("div"); x.textContent = text; x.style.cssText = css; return x; };
  const row = (...of: HTMLElement[]): HTMLElement => { const x = document.createElement("div"); x.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.tight};padding:${SPACE.tight};align-items:center`; x.append(...of); return x; };
  const faded = (text: string): HTMLElement => words(text, `padding:${SPACE.tight};color:${C.faded};font-size:${TEXT_SIZE.note}`);
  const picture = (of: Blob | string): HTMLImageElement => {
    const img = document.createElement("img");
    if (typeof of === "string") img.src = of;
    else { const url = URL.createObjectURL(of); urls.push(url); img.src = url; }
    img.style.cssText = "display:block;max-width:100%;max-height:45vh;margin:0 auto";
    return img;
  };
  const field = (label: string, value: string, set: (v: string) => void): HTMLElement => {
    const box = document.createElement("input");
    box.type = "text"; box.value = value; box.placeholder = t(label); plainField(box, "name");
    box.style.cssText = fieldCss() + ";flex:1;min-width:0";
    box.addEventListener("input", () => set(box.value));
    box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") shut(); });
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
    el.style.display = "flex";
    const { head, body } = windowFrame(el);
    const close = squareButton(document.createElement("div"), { height: 28, min: 28, pad: 0 }, "flex:none");
    close.innerHTML = iconSvg("cross"); close.title = t("Close");
    onPress(close, back ? presses.list : shut);
    const top = row(words(t(title), `flex:1;font-weight:${WEIGHT.strong}`), close);
    head.append(top);
    if (was) queueMicrotask(() => { body.scrollTop = was; }); // (drawn again where it stood)
    return body;
  };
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
      body.append(row(textButton("Add to catalogue", { tone: "primary", click: chooser })));
      body.append(row(...(["All", ...CATEGORIES] as const).map((c) => textButton(c, { on: filter === c, click: () => { filter = c; listing = null; listAt = 0; panel.list(items); } }))));
      listing = body;
      const at = listAt;
      if (at) queueMicrotask(() => { body.scrollTop = at; });
      const shown = items.filter((i) => filter === "All" || i.category === filter);
      if (!shown.length) return void body.append(faded(t("No pictures yet.")));
      const grid = document.createElement("div");
      grid.style.cssText = `display:grid;grid-template-columns:repeat(3,1fr);gap:${SPACE.tight};padding:${SPACE.tight}`;
      for (const item of shown) {
        const tile = document.createElement("div"), img = document.createElement("img");
        tile.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:2px;padding:${SPACE.close};border-radius:10px;cursor:pointer;font-size:12px;min-width:0;text-align:center`;
        img.loading = "lazy"; img.src = item.thumb; img.style.cssText = "width:100%;height:80px;object-fit:contain";
        tile.append(img, words(item.name, "overflow-wrap:anywhere"));
        tile.addEventListener("pointerenter", () => { tile.style.background = ROW_HOVER; });
        tile.addEventListener("pointerleave", () => { tile.style.background = ""; });
        onPress(tile, () => panel.one(item));
        grid.append(tile);
      }
      body.append(grid);
    },
    one(item: Shown): void {
      const body = frame("Catalogue", true);
      body.append(picture(item.picture), row(words(item.name, `font-weight:${WEIGHT.strong}`)));
      if (item.source) body.append(faded(item.source));
      body.append(row(
        textButton("Image to sketch", { click: () => presses.use(item, "sketch") }),
        textButton("Impression", { click: () => presses.use(item, "impression") }),
        textButton("Download", { click: () => presses.download(item) }),
      ));
      if (typeof item.picture !== "string") body.lastElementChild!.append(textButton("Delete", { click: () => presses.remove(item as Item) }));
    },
    /** A new picture: `file` as read, with the corners on it, and `result` as the recipe makes it. */
    adding(file: HTMLCanvasElement, result: HTMLCanvasElement, recipe: Recipe, name: string): void {
      const body = frame("Add to catalogue", true);
      said.name = said.name || name;
      result.style.cssText = "display:block;max-width:100%;max-height:30vh;margin:0 auto";
      body.append(faded(t("Drag the corners round the picture.")), cornered(file, recipe.corners));
      body.append(row(textButton("Turn", { click: presses.turn }), textButton("White paper", { on: recipe.white, click: () => presses.white(!recipe.white) })));
      body.append(result, field("Name", said.name, (v) => { said.name = v; }), field("Source and rights", said.source, (v) => { said.source = v; }));
      const kinds = row(), draw = (): void => {
        kinds.replaceChildren(...CATEGORIES.map((c) => textButton(c, { on: said.category === c, click: () => { said.category = c; draw(); } })),
          textButton("Repeats across", { on: said.repeats, click: () => { said.repeats = !said.repeats; draw(); } }));
      };
      draw();
      body.append(faded(t("Category")), kinds, row(textButton("Save", { tone: "primary", click: () => presses.add({ ...said, name: said.name.trim() || name }) })));
    },
    /** The next picture starts with no name; its source and category stay, as the next is often from the same place. */
    added(): void { said.name = ""; },
    message(text: string): void { const body = frame("Catalogue", true); body.append(faded(t(text))); },
  };
  return panel;
}
