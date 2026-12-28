// The window of the moulding catalog (`dec_moulding_catalog`): pictures of the end of each, by what it is for, with its stock size; the person's own at the end, with a box to save the selected drawn shape.
// It draws and says what was pressed; what a press does is the page's.
import { onPress, textButton, squareButton, fieldCss, WINDOW, ROW_HOVER, ROW_LIT, windowFrame, ICON_AT } from "./look.ts";
import { plainField } from "./plainfield.ts";
import { iconSvg } from "./icons.ts";
import { C, LAYER, SPACE, TEXT_SIZE, WEIGHT } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";
import { lengthSetText } from "../shared/units.ts";

export interface Tile { id: string; name: string; points: readonly (readonly [number, number])[]; width: number; depth: number }
export interface Shelf { groups: readonly { title: string; mouldings: readonly Tile[] }[]; mine: readonly Tile[]; /** the one in use */ chosen: string; stock: boolean; /** a drawn shape is selected, so it can be saved */ canSave: boolean }
export interface Presses { pick(id: string): void; size(stock: boolean): void; sketch(): void; save(name: string): void; remove(id: string): void }

/** A section drawn as the end of a stick of it, as deep for its width as it is. */
const picture = (points: Tile["points"], ratio: number): string => {
  const wide = Math.min(44, 27 / ratio), high = wide * ratio, left = 24 - wide / 2;
  const d = points.map(([u, h]) => `${(24 + (u * wide) / 2).toFixed(1)} ${(28 - h * high).toFixed(1)}`).join("L");
  return `<svg viewBox="0 0 48 30" width="96" height="60" aria-hidden="true"><path d="M${left.toFixed(1)} 28L${d}L${(left + wide).toFixed(1)} 28Z" fill="${C.tealHover}" stroke="${C.tealStrong}" stroke-width="0.8" stroke-linejoin="round"/></svg>`;
};
/** (a name of the app's reads "Trim: ogee" on the button under the view; in the catalog it is "ogee") */
const called = (name: string): string => t(name).replace(/^[^:：]*[:：]\s*/, "");

export function createMouldings(presses: Presses) {
  const el = document.createElement("div");
  const under = ICON_AT.top + ICON_AT.size + 8; // (below the round buttons at the corners, which on a phone would lie over its title and cross)
  el.style.cssText = `position:fixed;display:none;left:50%;top:${under}px;transform:translateX(-50%);width:min(380px,calc(100vw - 16px));max-height:calc(100vh - ${under + 8}px);box-sizing:border-box;z-index:${LAYER.menu};${WINDOW}`;
  for (const kind of ["pointerdown", "wheel", "contextmenu"]) el.addEventListener(kind, (e) => e.stopPropagation());
  document.body.appendChild(el);
  const shut = (): void => { el.style.display = "none"; };
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && el.style.display !== "none") { e.stopPropagation(); shut(); } }, true);
  let name = "";

  const words = (tag: string, text: string, css: string): HTMLElement => { const x = document.createElement(tag); x.textContent = text; x.style.cssText = css; return x; };
  const grid = (): HTMLDivElement => { const g = document.createElement("div"); g.style.cssText = `display:grid;grid-template-columns:repeat(3,1fr);gap:${SPACE.tight}`; return g; };
  const tile = (art: string, label: string, note: string, fire: () => void, lit: boolean, remove?: () => void): HTMLElement => {
    const b = document.createElement("div");
    b.style.cssText = `position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:${SPACE.close};border-radius:10px;cursor:pointer;text-align:center;font-size:12px;min-width:0;background:${lit ? ROW_LIT : ""}`;
    const i = document.createElement("span"); i.innerHTML = art;
    b.append(i, words("span", label, "overflow-wrap:anywhere"), ...(note ? [words("span", note, `color:${C.faded};font-size:${TEXT_SIZE.note}`)] : []));
    b.addEventListener("pointerenter", () => { b.style.background = ROW_HOVER; });
    b.addEventListener("pointerleave", () => { b.style.background = lit ? ROW_LIT : ""; });
    onPress(b, fire);
    if (remove) {
      const x = squareButton(document.createElement("div"), { height: 24, min: 24, pad: 0 }, `position:absolute;right:0;top:0;color:${C.faded}`);
      x.innerHTML = iconSvg("trash"); x.title = t("Delete");
      onPress(x, remove);
      b.append(x);
    }
    return b;
  };
  const sizes = (m: Tile): string => `${lengthSetText(m.width)} × ${lengthSetText(m.depth)}`;

  return {
    get open() { return el.style.display !== "none"; },
    close: shut,
    /** Shown, or drawn again where it stands. */
    show(of: Shelf): void {
      const was = el.style.display !== "none" ? (el.lastElementChild as HTMLElement | null)?.scrollTop ?? 0 : 0;
      const { head, body } = windowFrame(el);
      const top = document.createElement("div");
      top.style.cssText = `display:flex;align-items:center;justify-content:space-between;gap:${SPACE.loose};padding:${SPACE.tight}`;
      const close = squareButton(document.createElement("div"), { height: 28, min: 28, pad: 0 }, "flex:none");
      close.innerHTML = iconSvg("cross"); close.title = t("Close");
      onPress(close, shut);
      top.append(words("span", t("Mouldings"), `font-weight:${WEIGHT.strong}`), close);
      const size = document.createElement("div");
      size.style.cssText = `display:flex;gap:${SPACE.tight};padding:${SPACE.tight}`;
      for (const [label, stock] of [["Fit to part", false], ["Stock size", true]] as const) size.append(textButton(label, { on: of.stock === stock, click: () => presses.size(stock) }));
      head.append(top, size);
      const shelf = (title: string, tiles: HTMLElement[]): void => {
        const g = grid(); g.append(...tiles);
        body.append(words("div", t(title), `padding:${SPACE.close} ${SPACE.tight};font-weight:${WEIGHT.strong}`), g);
      };
      for (const group of of.groups) shelf(group.title, group.mouldings.map((m) => tile(picture(m.points, m.depth / m.width), called(m.name), sizes(m), () => { shut(); presses.pick(m.id); }, m.id === of.chosen)));
      shelf("My mouldings", [
        ...of.mine.map((m) => tile(picture(m.points, m.depth / m.width), m.name, sizes(m), () => { shut(); presses.pick(m.id); }, m.id === of.chosen, () => presses.remove(m.id))),
        tile(picture([[-1, 0.2], [-0.5, 0.2], [-0.2, 0.9], [0.2, 0.5], [0.6, 1], [1, 0.3]], 0.5), t("From a sketch"), "", () => { shut(); presses.sketch(); }, false),
      ]);
      if (of.canSave) {
        const row = document.createElement("div");
        row.style.cssText = `display:flex;gap:${SPACE.tight};padding:${SPACE.tight};align-items:center`;
        const box = document.createElement("input");
        box.type = "text"; box.value = name; box.maxLength = 40; box.placeholder = t("Name"); plainField(box, "name");
        box.style.cssText = fieldCss() + ";flex:1;min-width:0";
        const save = (): void => { const n = box.value.trim(); if (!n) return box.focus(); name = ""; presses.save(n); };
        box.addEventListener("input", () => { name = box.value; });
        box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") save(); if (e.key === "Escape") shut(); });
        row.append(box, textButton("Save selected shape", { click: save }));
        body.append(row);
      } else body.append(words("div", t("Select a drawn shape, then save it here"), `padding:${SPACE.tight};color:${C.faded};font-size:${TEXT_SIZE.note}`));
      el.style.display = "flex";
      body.scrollTop = was;
    },
  };
}
