// THE DRAWING'S PANEL (`dec_drawings`, `in_2711`): the set-up of a drawing (its views, sheet and title block) as a labelled panel that stands on the left of the page, the same window as the gear box: the History list
// gives way to it while it is shown. It displays what the interaction layer says (`interaction/drawingtools.ts`) and reports each change; it knows nothing of what a sheet or a view is. The rows are made once for a
// description of the same shape and only their values are put in again, so a box being typed in keeps the cursor.
import type { PanelDesc, PanelRow } from "../interaction/drawingtools.ts";
import { panelShell, noteBox, setNote, panelTitle, panelRow, choiceSelect, sectionTitle } from "./panelkit.ts";
import { textButton } from "./look.ts";
import { C, RADIUS, SPACE, TEXT_SIZE, fontOf, lineOf } from "../shared/style.ts";

export interface DrawingBoxHandlers {
  change(id: string, value: string | boolean): void;
  button(id: string): void;
  pick(view: string): void;
  say(text: string): void;
  close(): void;
}

const shape = (d: PanelDesc): string => JSON.stringify(d.sections.map((s) => [s.title, s.rows.map((r) => (r.kind === "choice" ? [r.kind, r.id, r.label, r.choices, r.note] : r.kind === "text" || r.kind === "check" ? [r.kind, r.id, r.label] : r.kind === "list" ? [r.kind, r.id, r.items, r.empty] : [r.kind, r.buttons])) ]));

export function createDrawingBox(host: HTMLElement, h: DrawingBoxHandlers) {
  const el = panelShell(host, "drawing", () => h.close());
  let sig = "";
  let title: HTMLElement | null = null;
  const setters: ((r: PanelRow) => void)[] = []; // (one for each row, in order: puts a row's value into what was made for it)
  let warn: HTMLElement | null = null, info: HTMLElement | null = null;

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
      setters.push((n) => { if (n.kind === "list") for (const [v, b] of rows) { const on = v === n.value; b.style.background = on ? C.rowLit : ""; b.style.fontWeight = on ? "600" : ""; } });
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
        info = noteBox("info");
        title = panelTitle(desc.title);
        el.append(warn, title, info);
        for (const s of desc.sections) { if (s.title) el.appendChild(sectionTitle(s.title)); for (const r of s.rows) el.appendChild(rowEl(r)); }
        el.scrollTop = top;
      }
      if (title && title.textContent !== desc.title) title.textContent = desc.title; // (a name typed: the header follows without the rows being made again)
      let k = 0;
      for (const s of desc.sections) for (const r of s.rows) setters[k++]?.(r);
      if (warn) setNote(warn, desc.warn);
      if (info) setNote(info, desc.info);
      el.style.display = "block";
    },
  };
}
