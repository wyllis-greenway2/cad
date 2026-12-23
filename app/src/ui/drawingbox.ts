// THE DRAWING'S PANEL (`dec_drawings`, `in_2711`): the set-up of a drawing (its views, sheet and title block) as a labelled panel that stands on the left of the page, the same window as the gear box: the History list
// gives way to it while it is shown. It displays what the interaction layer says (`interaction/drawingtools.ts`) and reports each change; it knows nothing of what a sheet or a view is. The rows are made once for a
// description of the same shape and only their values are put in again, so a box being typed in keeps the cursor.
import type { PanelDesc, PanelRow } from "../interaction/drawingtools.ts";
import { panelShell, noteBox, setNote, panelTitle, panelRow, choiceSelect, sectionTitle } from "./panelkit.ts";
import { textButton, pillCss, ROW_HOVER } from "./look.ts";
import { iconSvg } from "./icons.ts";
import { cube, outline } from "./viewtiles.ts";
import { C, RADIUS, SPACE, TEXT_SIZE, WEIGHT, fontOf, lineOf } from "../shared/style.ts";
import { plainField } from "./plainfield.ts";

export interface DrawingBoxHandlers {
  change(id: string, value: string | boolean): void;
  button(id: string): void;
  pick(view: string): void;
  say(text: string): void;
  close(): void;
}

const keys = new WeakMap<Uint8Array, number>();
let made = 0;
/** A number for a picture: whether it is the one shown, without reading it through. */
const keyOf = (p: Uint8Array): number => keys.get(p) ?? (keys.set(p, ++made), made);
const shape = (d: PanelDesc): string => JSON.stringify(d.sections.map((s) => [s.title, s.rows.map((r) => (r.kind === "choice" ? [r.kind, r.id, r.label, r.choices, r.note] : r.kind === "text" || r.kind === "check" ? [r.kind, r.id, r.label] : r.kind === "sheets" ? [r.kind, r.views, r.adding, r.tiles.map((t) => [t.dir, t.on, t.enabled, t.picture ? keyOf(t.picture) : 0])] : r.kind === "list" ? [r.kind, r.id, r.items, r.empty] : [r.kind, r.buttons])) ]));

export function createDrawingBox(host: HTMLElement, h: DrawingBoxHandlers) {
  const el = panelShell(host, "drawing", () => h.close());
  let sig = "";
  let title: HTMLElement | null = null;
  const setters: ((r: PanelRow) => void)[] = []; // (one for each row, in order: puts a row's value into what was made for it)
  let warn: HTMLElement | null = null;

  const rowEl = (r: PanelRow): HTMLElement => {
    if (r.kind === "choice") {
      const sel = choiceSelect(() => h.change(r.id, sel.value));
      sel.style.width = "170px";
      for (const c of r.choices) { const o = document.createElement("option"); o.value = c.value; o.textContent = c.label; sel.appendChild(o); }
      const row = panelRow(r.label, sel);
      row.hint.textContent = r.note ?? "";
      setters.push((n) => { if (n.kind === "choice") sel.value = n.value; });
      return row.el;
    }
    if (r.kind === "text") {
      const input = document.createElement("input");
      input.type = "text";
      plainField(input, "name");
      input.dataset.field = r.id;
      input.style.cssText = `width:170px;box-sizing:border-box;padding:6px 8px;border:${lineOf(C.line)};border-radius:${RADIUS.box};font:${fontOf("page", "strong")}`;
      input.addEventListener("focus", () => { input.style.borderColor = C.teal; });
      input.addEventListener("blur", () => { input.style.borderColor = C.line; });
      input.addEventListener("change", () => h.change(r.id, input.value)); // (made when the box is left or Enter is pressed, not at each key)
      input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") input.blur(); });
      setters.push((n) => { if (n.kind === "text" && document.activeElement !== input) input.value = n.value; });
      return panelRow(r.label, input).el;
    }
    if (r.kind === "check") {
      const l = document.createElement("label");
      l.style.cssText = `display:flex;gap:${SPACE.row};align-items:center;padding:8px 0;cursor:pointer;border-top:${lineOf(C.rule)}`;
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.addEventListener("change", () => h.change(r.id, cb.checked));
      l.append(cb, document.createTextNode(r.label));
      setters.push((n) => { if (n.kind === "check") cb.checked = n.value; });
      return l;
    }
    if (r.kind === "sheets") { // (the selected sheet's views; then the slot that opens the blocks of the views, each on while its view is on the sheet)
      const box = document.createElement("div");
      box.style.cssText = "padding:2px 0 6px";
      const rows = r.views.map((v) => { // (the views of the sheet, a row each, with its bin)
          const k = document.createElement("div");
          k.style.cssText = `display:flex;align-items:center;gap:${SPACE.row};padding:3px 8px;margin-bottom:1px;border-radius:${RADIUS.row};cursor:pointer;font-size:${TEXT_SIZE.note}`;
          const kn = document.createElement("div");
          kn.textContent = v.label;
          kn.style.cssText = "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
          const kb = document.createElement("div");
          kb.innerHTML = iconSvg("trash");
          kb.title = "Delete this view";
          kb.style.cssText = `display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:${RADIUS.row}`;
          kb.addEventListener("pointerenter", () => (kb.style.background = ROW_HOVER));
          kb.addEventListener("pointerleave", () => (kb.style.background = ""));
          kb.addEventListener("click", (e) => { e.stopPropagation(); h.button(`deleteview:${v.value}`); });
          k.addEventListener("click", () => h.pick(v.value));
          k.append(kn);
          if (v.exploded !== undefined) { // (each view is drawn apart or assembled on its own)
            const ke = document.createElement("button"); // (a button with its words: the icon alone was not seen, so the menu seemed to have no way to do it)
            ke.type = "button";
            ke.textContent = "Exploded view";
            ke.title = v.exploded ? "Assembled view" : "Exploded view";
            ke.setAttribute("aria-pressed", String(v.exploded));
            ke.style.cssText = `${pillCss(v.exploded ? "accent" : "light")};flex:none;height:24px;min-width:0;padding:0 9px;font-size:${TEXT_SIZE.note}`;
            ke.addEventListener("click", (e) => { e.stopPropagation(); h.button(`explodeview:${v.value}`); });
            k.append(ke);
          }
          k.append(kb);
          box.appendChild(k);
          return [v.value, k] as const;
      });
      const more = document.createElement("div");
      more.textContent = "+ Add view";
      more.style.cssText = `margin:2px 0 4px;padding:6px 10px;border-radius:${RADIUS.row};border:${lineOf(C.line, "hair", "dashed")};color:${C.textMuted};cursor:pointer;font-size:${TEXT_SIZE.note};text-align:center`;
      more.addEventListener("click", () => h.button("addview"));
      box.appendChild(more);
      if (r.adding) {
            const grid = document.createElement("div");
            grid.style.cssText = `display:grid;grid-template-columns:repeat(3,1fr);gap:${SPACE.tight};margin:0 0 8px`;
            for (const t of r.tiles) {
              const k = document.createElement("button");
              k.type = "button";
              k.disabled = !t.enabled;
              k.dataset.tile = t.dir;
              k.setAttribute("aria-pressed", String(t.on));
              k.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:${SPACE.tight};padding:${SPACE.tight};border-radius:${RADIUS.card};border:${lineOf(t.on ? C.tealDark : C.line)};background:${t.on ? C.tealChoiceFill : C.paper};color:${t.enabled ? C.ink : C.textOff};opacity:${t.enabled ? "1" : "0.45"};cursor:${t.enabled ? "pointer" : "default"};font:${fontOf("note", t.on ? "strong" : "plain")}`;
              k.append(t.picture ? outline(t.picture, 144, 120) : cube(t.dir), document.createTextNode(t.label));
              k.addEventListener("click", () => h.button(`view:${t.dir}`));
              grid.appendChild(k);
            }
            box.appendChild(grid);
      }
      setters.push((n) => { if (n.kind === "sheets") for (const [v, k] of rows) k.style.background = v === n.view ? C.rowLit : ""; });
      return box;
    }
    if (r.kind === "list") {
      const box = document.createElement("div");
      box.style.cssText = `padding:4px 0;border-top:${lineOf(C.rule)}`;
      const rows = r.items.map((it) => {
        const b = document.createElement("div");
        b.textContent = it.label;
        b.dataset.view = it.value;
        b.style.cssText = `padding:8px 10px;border-radius:${RADIUS.small};cursor:pointer;font-size:${TEXT_SIZE.body}`;
        b.addEventListener("click", () => h.pick(it.value));
        box.appendChild(b);
        return [it.value, b] as const;
      });
      if (!rows.length) box.appendChild(Object.assign(document.createElement("div"), { textContent: r.empty, style: `padding:8px 10px;color:${C.textHint};font-size:${TEXT_SIZE.note}` }));
      setters.push((n) => { if (n.kind === "list") for (const [v, b] of rows) { const on = v === n.value; b.style.background = on ? C.rowLit : ""; b.style.fontWeight = on ? WEIGHT.strong : ""; } });
      return box;
    }
    const bar = document.createElement("div");
    bar.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.row};padding:8px 0;border-top:${lineOf(C.rule)}`;
    const made = r.buttons.map((b) => { const t = textButton(b.label, { tone: b.primary ? "primary" : "plain", click: () => { if (current?.kind === "buttons" && current.buttons.find((x) => x.id === b.id)?.enabled === false) h.say(b.why ?? "that cannot be done now"); else h.button(b.id); } }); t.style.cssText += ";padding:6px 12px;min-height:34px"; bar.appendChild(t); return [b.id, t] as const; });
    let current: PanelRow | null = r;
    setters.push((n) => { current = n; if (n.kind === "buttons") for (const [id, t] of made) { const b = n.buttons.find((x) => x.id === id); t.style.opacity = b && !b.enabled ? "0.5" : "1"; } });
    return bar;
  };

  return {
    rect(): DOMRect | null { return el.style.display === "none" ? null : el.getBoundingClientRect(); },
    /** `desc`: what to show (null hides the panel). */
    update(desc: PanelDesc | null): void {
      if (!desc) { el.style.display = "none"; sig = ""; return; }
      const now = shape(desc);
      if (now !== sig) {
        sig = now;
        const top = el.scrollTop;
        el.replaceChildren();
        setters.length = 0;
        warn = noteBox("warn");
        title = panelTitle(desc.title);
        el.append(title, warn); // (under the header, so a message never covers its cross)
        for (const s of desc.sections) { if (s.title) el.appendChild(sectionTitle(s.title)); for (const r of s.rows) el.appendChild(rowEl(r)); }
        el.scrollTop = top;
      }
      if (title && title.textContent !== desc.title) title.textContent = desc.title; // (a name typed: the header follows without the rows being made again)
      let k = 0;
      for (const s of desc.sections) for (const r of s.rows) setters[k++]?.(r);
      if (warn) setNote(warn, desc.warn);
      el.style.display = "block";
    },
  };
}
