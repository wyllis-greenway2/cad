// The menu (a right click, a long press, the two-finger click): a short list at the pointer. It displays what the actions service says and reports which row was chosen.
import { windowFrame, squareCss, WINDOW, WINDOW_ROW, ROW_HOVER, ROW_LIT, ICON_AT, growFrom, shrinkInto, stay, badge } from "./look.ts";
import { C, LAYER, TEXT_SIZE, WEIGHT, SPACE } from "../shared/style.ts";
import { t as tr } from "../shared/i18n.ts";
import { iconSvg } from "./icons.ts";
import { rightSlot } from "./slot.ts";
export interface Row { id: string; label: string; enabled: boolean; why: string | null; group?: string; /** the id a small trash can at the row's end reports (the row's own press opens it as before) */ trash?: string; /** an icon of the app's set at the row's start; `detail`: words at its end; `warn`: the icon stands on the amber warning badge and the words are strong (`in_2759`) */ icon?: string; detail?: string; warn?: boolean }

export function createMenu(host: HTMLElement, onChoose: (id: string) => void, onBlocked: (why: string) => void = () => {}, iconOf: (id: string) => string | undefined = () => undefined, artOf: (id: string) => string | undefined = () => undefined, onClose: () => void = () => {}) {
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;display:none;min-width:180px;" + WINDOW + `;z-index:${LAYER.menu};max-height:calc(100vh - 16px);user-select:none;-webkit-user-select:none`;
  host.appendChild(el);
  let shut = true; // (closed, or going back into its icon)
  let fromIcon = false;
  // the list out of the ⋯ icon takes its turn in the right's place with the windows that stand there (`ui/slot.ts`): one opened over it (Light and quality) folds it to a bar, it does not open behind it
  let slotted = false;
  const unslot = (): void => { if (slotted) { slotted = false; rightSlot.leave("list"); } };
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  let rows: Row[] = [];
  // the row the arrow keys are on (`in_2689`, `laptop-keyboard-only-stops-at-first-point`): none until an arrow is pressed
  let els: HTMLElement[] = [];
  let lit = -1;
  const light = (to: number): void => { if (lit >= 0 && els[lit]) els[lit]!.style.background = ""; lit = to; const b = els[lit]; if (b) { b.style.background = ROW_LIT; (b as { scrollIntoView?: HTMLElement["scrollIntoView"] }).scrollIntoView?.({ block: "nearest" }); } };
  return {
    show(x: number | "icon", y: number, list: Row[], extra: Row[] = []) {
      rows = [...list, ...extra];
      els = []; lit = -1;
      const { head, body } = windowFrame(el); // (the same frame as the History list: a header that stays, the rows scrolling under it, `in_2123`)
      for (const [i, r] of rows.entries()) {
        if (i > 0 && (i === list.length || (rows[i - 1]!.group ?? "") !== (r.group ?? ""))) { const hr = document.createElement("div"); hr.style.cssText = `height:1px;background:${C.line};margin:${SPACE.tight} ${SPACE.close}`; body.appendChild(hr); }
        const b = document.createElement("div");
        const icon = r.icon ?? iconOf(r.id), anyIcon = rows.some((x) => (x.icon ?? iconOf(x.id)) !== undefined);
        const art = artOf(r.id);
        if (art) { // (a picture of what the row does, before its words)
          b.style.display = "flex"; b.style.alignItems = "center"; b.style.gap = SPACE.loose;
          const i = document.createElement("span"); i.style.cssText = `display:inline-flex;flex:none;color:${C.ink}`; i.innerHTML = art;
          const t = document.createElement("span"); t.textContent = tr(r.label); t.style.cssText = "flex:1;min-width:0";
          b.append(i, t);
        } else if (anyIcon || r.detail) { // (an icon at the start of every row of a list that has any, so the words line up; the words of the row's state at its end)
          b.style.display = "flex"; b.style.alignItems = "center"; b.style.gap = SPACE.loose;
          const i = document.createElement("span");
          i.style.cssText = `display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;flex:none;color:${C.ink}`;
          if (r.warn) i.append(badge("amber", { icon: icon ?? "warn" })); // (the warning's mark is the one amber badge, as on the ⋯ button: a bare amber icon on the white window is too faint)
          else if (icon) i.innerHTML = iconSvg(icon);
          const t = document.createElement("span"); t.textContent = tr(r.label); t.style.cssText = "flex:1;min-width:0";
          b.append(...(anyIcon ? [i] : []), t);
          if (r.detail) { const d = document.createElement("span"); d.textContent = r.detail; d.style.cssText = `flex:none;font-size:${TEXT_SIZE.note};color:${r.warn ? C.ink : C.faded};${r.warn ? `font-weight:${WEIGHT.strong}` : ""}`; b.append(d); }
        } else b.textContent = tr(r.label);
        b.style.cssText += `;${WINDOW_ROW};cursor:${r.enabled ? "pointer" : "default"};opacity:${r.enabled ? 1 : 0.4}`; // tap targets of about 44 px
        if (r.enabled) {
          b.addEventListener("pointerenter", () => (b.style.background = ROW_HOVER));
          b.addEventListener("pointerleave", () => (b.style.background = ""));
          b.addEventListener("pointerup", (e) => { e.stopPropagation(); onChoose(r.id); });
        } else if (r.why) b.addEventListener("pointerup", (e) => { e.stopPropagation(); onBlocked(r.why!); }); // (a dimmed row says why when it is pressed: no long tooltips, `in_541`)
        if (r.trash) { // (a trash can at the end of the row: the app's own icon, `in_2752`)
          b.style.display = "flex"; b.style.alignItems = "center"; b.style.justifyContent = "space-between"; b.style.gap = SPACE.loose;
          const t = document.createElement("div");
          t.innerHTML = iconSvg("trash"); t.title = "Delete";
          t.style.cssText = squareCss({ height: 24, min: 24, pad: 0 }, `flex:none;color:${C.faded}`); // (a row's icon: the squarer control)
          t.addEventListener("pointerenter", () => (t.style.background = ROW_LIT));
          t.addEventListener("pointerleave", () => (t.style.background = ""));
          t.addEventListener("pointerup", (e) => { e.stopPropagation(); onChoose(r.trash!); });
          b.appendChild(t);
        }
        body.appendChild(b);
        els.push(b);
      }
      const was = shut;
      shut = false;
      stay(el);
      el.style.display = "flex";
      if (x === "icon") { // (out of the ⋯ icon, upper right: the icon is the window's corner and its cross, `in_2000`)
        Object.assign(el.style, { left: "", right: `${ICON_AT.side}px`, top: `${ICON_AT.top}px`, maxHeight: `calc(100vh - ${ICON_AT.top + 8}px)`, boxSizing: "border-box" });
        head.style.height = `${ICON_AT.size + 2}px`; // (the room of the icon at the corner, which is the cross)
        fromIcon = true;
        if (was) growFrom(el, "right");
        if (!slotted) { slotted = true; rightSlot.take("list", el, () => onClose()); } // (once while it is up: rows drawn again do not put it back over a window opened since)
        return;
      }
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      fromIcon = false;
      unslot();
      Object.assign(el.style, { right: "" });
      el.style.left = `${Math.max(4, Math.min(x, window.innerWidth - w - 4))}px`;
      el.style.top = `${Math.max(4, Math.min(y, window.innerHeight - h - 4))}px`;
    },
    hide() { if (shut) return; shut = true; unslot(); if (fromIcon) shrinkInto(el, "right", () => { if (shut) el.style.display = "none"; }); else el.style.display = "none"; },
    /** Other rows in the window as it stands (a list under a row of the ⋯ list): it does not grow out of the icon again. */
    again(list: Row[], extra: Row[] = []) { shut = false; stay(el); this.show("icon", 0, list, extra); },
    /** The arrow keys: the next row that can be chosen (`d` 1 down, -1 up, round at the ends) is lit. */
    step(d: 1 | -1) { if (shut || !rows.some((r) => r.enabled)) return; let i = lit < 0 && d < 0 ? 0 : lit; do { i = (i + d + rows.length) % rows.length; } while (!rows[i]!.enabled); light(i); },
    /** Enter: the lit row is chosen. False when none is lit. */
    pickLit(): boolean { const r = shut ? undefined : rows[lit]; if (!r?.enabled) return false; onChoose(r.id); return true; },
    get open() { return !shut; },
    element: el,
  };
}
