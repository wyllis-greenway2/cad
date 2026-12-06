// The menu (a right click, a long press, the two-finger click): a short list at the pointer. It displays what the actions service says and reports which row was chosen.
import { WINDOW, WINDOW_ROW, ROW_HOVER, ICON_AT, growFrom, shrinkInto, stay, windowScroll } from "./look.ts";
export interface Row { id: string; label: string; enabled: boolean; why: string | null; group?: string }

export function createMenu(host: HTMLElement, onChoose: (id: string) => void, onBlocked: (why: string) => void = () => {}) {
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;display:none;min-width:180px;" + WINDOW + ";z-index:10;max-height:calc(100vh - 16px);overflow-y:auto;user-select:none;-webkit-user-select:none";
  host.appendChild(el);
  windowScroll(el);
  let shut = true; // (closed, or going back into its icon)
  let fromIcon = false;
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  let rows: Row[] = [];
  return {
    show(x: number | "icon", y: number, list: Row[], extra: Row[] = []) {
      rows = [...list, ...extra];
      el.replaceChildren();
      for (const [i, r] of rows.entries()) {
        if (i > 0 && (i === list.length || (rows[i - 1]!.group ?? "") !== (r.group ?? ""))) { const hr = document.createElement("div"); hr.style.cssText = "height:1px;background:#e4e5e8;margin:4px 6px"; el.appendChild(hr); }
        const b = document.createElement("div");
        b.textContent = r.label;
        b.style.cssText = `${WINDOW_ROW};cursor:${r.enabled ? "pointer" : "default"};opacity:${r.enabled ? 1 : 0.4}`; // tap targets of about 44 px
        if (r.enabled) {
          b.addEventListener("pointerenter", () => (b.style.background = ROW_HOVER));
          b.addEventListener("pointerleave", () => (b.style.background = ""));
          b.addEventListener("pointerup", (e) => { e.stopPropagation(); onChoose(r.id); });
        } else if (r.why) b.addEventListener("pointerup", (e) => { e.stopPropagation(); onBlocked(r.why!); }); // (a dimmed row says why when it is pressed: no long tooltips, `in_541`)
        el.appendChild(b);
      }
      const was = shut;
      shut = false;
      stay(el);
      el.style.display = "block";
      if (x === "icon") { // (out of the ⋯ icon, upper right: the icon is the window's corner and its cross, `in_2000`)
        Object.assign(el.style, { left: "", right: `${ICON_AT.side}px`, top: `${ICON_AT.top}px`, paddingTop: `${ICON_AT.size + 2}px`, maxHeight: `calc(100vh - ${ICON_AT.top + 8}px)`, boxSizing: "border-box" });
        fromIcon = true;
        if (was) growFrom(el, "right");
        return;
      }
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      fromIcon = false;
      Object.assign(el.style, { right: "", paddingTop: "" });
      el.style.left = `${Math.max(4, Math.min(x, window.innerWidth - w - 4))}px`;
      el.style.top = `${Math.max(4, Math.min(y, window.innerHeight - h - 4))}px`;
    },
    hide() { if (shut) return; shut = true; if (fromIcon) shrinkInto(el, "right", () => { if (shut) el.style.display = "none"; }); else el.style.display = "none"; },
    /** Other rows in the window as it stands (a list under a row of the ⋯ list): it does not grow out of the icon again. */
    again(list: Row[], extra: Row[] = []) { shut = false; stay(el); this.show("icon", 0, list, extra); },
    get open() { return !shut; },
    element: el,
  };
}
