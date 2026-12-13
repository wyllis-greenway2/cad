// THE PAGES OF A DRAWING PROJECT (`in_2745`): a strip in the full width bottom bar while a sheet is open: one tab for each sheet (a click opens it, the open one is lit), arrows to step through them, and a plus that adds another page like the open one.
// It only shows and reports (`inv_no_logic_in_ui`): which sheets there are and which is open come from the page.
import { textButton, roundButton, onPress } from "./look.ts";
import { C, SPACE } from "../shared/style.ts";

export interface PagesBarHandlers { open(id: string): void; step(delta: number): void; add(): void }
export interface PagesInfo { pages: { id: string; name: string }[]; current: string | null }

export function createPagesBar(host: HTMLElement, h: PagesBarHandlers) {
  const bar = document.createElement("div");
  bar.style.cssText = `display:none;align-items:center;gap:${SPACE.row};min-width:0;color:${C.ink};user-select:none;-webkit-user-select:none`;
  const tabs = document.createElement("div");
  tabs.style.cssText = `display:flex;gap:${SPACE.tight};align-items:center;flex:1;min-width:0;overflow-x:auto;scrollbar-width:thin`;
  const arrow = (icon: string, title: string, delta: number): HTMLElement => { const b = roundButton({ icon, size: 30, tone: "light", title }); onPress(b, () => h.step(delta)); return b; };
  const add = textButton("+ Page", { click: () => h.add() });
  add.title = "Add a page like this one (the same paper, projection and title block, no views)";
  add.style.cssText += ";padding:5px 12px;min-height:30px;white-space:nowrap";
  bar.append(arrow("back", "Previous page", -1), tabs, arrow("forward", "Next page", 1), add);
  host.appendChild(bar);
  let shown = "";
  return {
    update(info: PagesInfo | null): void {
      bar.style.display = info ? "flex" : "none";
      if (!info) { shown = ""; return; }
      const sig = JSON.stringify([info.pages, info.current]);
      if (sig === shown) return;
      shown = sig;
      tabs.replaceChildren(...info.pages.map((p, i) => {
        const b = textButton(`${i + 1}  ${p.name}`, { on: p.id === info.current, click: () => h.open(p.id) });
        b.style.cssText += ";padding:5px 12px;min-height:30px;white-space:nowrap;flex:none";
        b.title = `Open ${p.name}`;
        if (p.id === info.current) queueMicrotask(() => b.scrollIntoView({ inline: "nearest", block: "nearest" }));
        return b;
      }));
    },
  };
}
