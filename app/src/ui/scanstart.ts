// The start page of Scan Part (`dec_scan_menu`): a full screen with one card for each kind of scan: a picture, its name and what it takes.
// It only reports which card was chosen; each scan has its own code.
import { guardOpenClicks, windowScroll } from "./look.ts";
import { iconSvg } from "./icons.ts";
import { C, LAYER, RADIUS, SHADOW, SPACE, fontOf, lineOf } from "../shared/style.ts";
import type { AppRow } from "../interaction/appmenu.ts";

/** A card's title, its two pictures (the light and the dark theme's) and its line of words. */
const CARDS: Record<string, { title: string; light: URL; dark: URL; takes: string }> = {
  "scan:part": { title: "Sketch", light: new URL("./scancards/sketch-light.webp", import.meta.url), dark: new URL("./scancards/sketch-dark.webp", import.meta.url), takes: "One photo of a flat part makes a sketch." },
  "scan:three": { title: "Impression", light: new URL("./scancards/impression-light.webp", import.meta.url), dark: new URL("./scancards/impression-dark.webp", import.meta.url), takes: "One photo of a carving makes a 3D panel." },
  "scan:views": { title: "Cross Impression", light: new URL("./scancards/views-light.webp", import.meta.url), dark: new URL("./scancards/views-dark.webp", import.meta.url), takes: "Front and side photos make a simple solid." },
  "scan:fresh": { title: "Full Model", light: new URL("./scancards/video-light.webp", import.meta.url), dark: new URL("./scancards/video-dark.webp", import.meta.url), takes: "A video of an object on a printed page." },
};

export function createScanStart(host: HTMLElement, say: { pick(id: string): void; blocked(why: string): void }): { open(rows: AppRow[], dark: boolean): void; close(): void; readonly active: boolean } {
  const page = document.createElement("div");
  page.style.cssText = `position:fixed;inset:0;display:none;overflow-y:auto;background:${C.paper};color:${C.ink};font:${fontOf("page")};z-index:${LAYER.page};user-select:none;-webkit-user-select:none`;
  windowScroll(page);
  page.tabIndex = -1; // (it takes the keys when opened, with no card looking chosen)
  page.style.outline = "none";
  host.appendChild(page);
  const armed = guardOpenClicks(page); // (the press that opened the page does not choose a card)
  let active = false;
  const close = (): void => { active = false; page.style.display = "none"; };
  for (const type of ["pointerdown", "pointerup", "wheel", "contextmenu", "click"]) page.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });
  page.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); close(); } }); // (Tab goes from card to card, Enter chooses)

  function card(row: AppRow, dark: boolean): HTMLButtonElement {
    const art = CARDS[row.id]!;
    const b = document.createElement("button");
    b.type = "button";
    b.style.cssText = `display:flex;flex-direction:column;padding:0;overflow:hidden;text-align:left;border:${lineOf(C.line)};border-radius:${RADIUS.window};background:${C.paper};color:${C.ink};font:inherit;cursor:${row.enabled ? "pointer" : "default"};opacity:${row.enabled ? 1 : 0.5}`;
    const picture = document.createElement("img");
    picture.src = (dark ? art.dark : art.light).href;
    picture.alt = "";
    picture.draggable = false;
    picture.style.cssText = "display:block;width:100%;aspect-ratio:800/520;object-fit:cover";
    const words = document.createElement("span");
    words.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.tight};padding:${SPACE.loose};text-align:center`;
    const takes = document.createElement("span");
    takes.textContent = art.takes;
    takes.style.color = C.faded;
    words.append(takes);
    const title = document.createElement("span");
    title.textContent = art.title;
    title.style.font = fontOf("page", "strong");
    const name = document.createElement("span");
    name.textContent = row.label;
    name.style.color = C.faded;
    const head = document.createElement("span");
    head.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:${SPACE.tight};text-align:center;padding:${SPACE.loose}`;
    head.append(title, name);
    b.append(head, picture, words);
    if (row.enabled) {
      b.addEventListener("pointerenter", () => { b.style.borderColor = C.teal; b.style.boxShadow = SHADOW.frame; });
      b.addEventListener("pointerleave", () => { b.style.borderColor = C.line; b.style.boxShadow = ""; });
      b.addEventListener("click", () => { close(); say.pick(row.id); });
    } else b.addEventListener("click", () => { if (row.why) { close(); say.blocked(row.why); } });
    return b;
  }

  return {
    open(rows, dark): void {
      page.textContent = "";
      const column = document.createElement("div");
      column.style.cssText = `box-sizing:border-box;max-width:900px;margin:0 auto;padding:${SPACE.wide}`;
      const head = document.createElement("div");
      head.style.cssText = `display:flex;align-items:center;justify-content:space-between;margin-bottom:${SPACE.loose}`;
      const title = document.createElement("div");
      title.textContent = "Scan Part";
      title.style.font = fontOf("page", "strong");
      const cross = document.createElement("button");
      cross.type = "button";
      cross.title = "Close";
      cross.innerHTML = iconSvg("cross");
      cross.style.cssText = `display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border:0;background:none;color:${C.ink};cursor:pointer`;
      cross.addEventListener("click", close);
      head.append(title, cross);
      const grid = document.createElement("div");
      grid.style.cssText = `display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:${SPACE.wide}`;
      const cards = rows.filter((r) => CARDS[r.id]).map((r) => card(r, dark));
      grid.append(...cards);
      column.append(head, grid);
      page.append(column);
      armed();
      active = true;
      page.style.display = "block";
      page.focus({ preventScroll: true });
    },
    close,
    get active(): boolean { return active; },
  };
}
