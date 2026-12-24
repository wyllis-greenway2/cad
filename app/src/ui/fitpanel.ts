// The window of the surface clearance tool (`dec_clearance_tool`), on the right. Tool closed: what a selected face with a clearance measures. Open: groups, modifiers and sets.
// It shows what it is given and says what the person did; it keeps nothing.
import type { FitPanel } from "../interaction/fits.ts";
import { panelShell, panelTitle, panelRow, sectionTitle, choiceSelect, fillSelect, numberInput, dressBox } from "./panelkit.ts";
import { textButton } from "./look.ts";
import { plainField } from "./plainfield.ts";
import { C, SPACE, TEXT_SIZE, CONTROL } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";

export function createFitPanel(host: HTMLElement, h: { act(op: string, name?: string, value?: number): void; open(): void; close(): void }) {
  let openNow = false;
  const el = panelShell(host, "fits", () => { if (openNow) h.close(); else el.style.display = "none"; }, undefined, "right");
  el.addEventListener("keydown", (e) => e.stopPropagation());
  let was = "";

  const line = (...kids: (HTMLElement | string)[]): HTMLDivElement => {
    const d = document.createElement("div");
    d.style.cssText = `display:flex;align-items:center;gap:${SPACE.row};flex-wrap:wrap;margin-top:${SPACE.close}`;
    d.append(...kids);
    return d;
  };
  const note = (text: string): HTMLDivElement => {
    const d = document.createElement("div");
    d.textContent = text;
    d.style.cssText = `font-size:${TEXT_SIZE.hint};color:${C.faded};margin-top:${SPACE.close}`;
    return d;
  };
  /** A box for a new name and its button. */
  const adder = (placeholder: string, label: string, add: (name: string) => void): HTMLDivElement => {
    const box = document.createElement("input");
    box.type = "text"; box.placeholder = placeholder; plainField(box, "name");
    dressBox(box, CONTROL.numberBox, "flex:1;min-width:0;text-align:left");
    const go = (): void => { const v = box.value.trim(); if (!v) return; box.value = ""; box.blur(); add(v); };
    box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") go(); });
    return line(box, textButton(label, { click: go }));
  };
  const select = (items: readonly { id: string; label: string }[], value: string, change: (v: string) => void): HTMLSelectElement => {
    const s = choiceSelect(() => change(s.value));
    fillSelect(s, items, value);
    return s;
  };
  const number = (value: number, set: (v: number) => void): HTMLInputElement => {
    let text = String(value);
    const done = (): void => { const v = Number(text.replace(",", ".")); if (text.trim() !== "" && Number.isFinite(v) && v !== value) set(v); };
    const box = numberInput({ onInput: (x) => { text = x; }, onEnter: done, onEscape: () => { text = String(value); box.value = text; } });
    box.value = text;
    box.addEventListener("change", done);
    return box;
  };

  function body(p: FitPanel): Node[] {
    const out: Node[] = [panelTitle("Surface clearance", "right")];
    for (const l of p.lines) out.push(line(Object.assign(document.createElement("span"), { textContent: l.label, style: `flex:0 0 40%;color:${C.faded}` }), l.value));
    if (!p.open) { out.push(line(textButton("Change clearance", { click: h.open }))); return out; }
    if (!p.picked) out.push(note("Select a face. Click again for one behind."));
    else {
      const items = [...(p.group === null ? [{ id: "*", label: "Differs" }] : []), { id: "", label: "No group" }, ...p.groups.map((g) => ({ id: g.name, label: g.name }))];
      out.push(panelRow("Group", select(items, p.group ?? "*", (v) => { if (v !== "*") h.act("assign", v); })).el);
      if (p.nameless) out.push(note("A picked face cannot be kept in a group."));
    }
    out.push(sectionTitle("Groups"));
    if (p.groups.length > 1) out.push(line(textButton("Show all", { click: () => h.act("only", "") })));
    for (const g of p.groups) {
      const show = textButton(g.name, { tone: p.only === g.name ? "primary" : undefined, click: () => h.act("only", p.only === g.name ? "" : g.name) });
      const drop = textButton("Delete", { click: () => h.act("removeGroup", g.name) });
      const pick = select([{ id: "", label: "None" }, ...p.modifiers.map((m) => ({ id: m.name, label: m.name }))], g.modifier, (v) => h.act(`modifierOf:${g.name}`, v));
      pick.style.width = "90px";
      out.push(line(show, pick, drop));
      if (g.lost) out.push(note(t("{0} faces not found", g.lost)));
    }
    out.push(adder("Group name", "Add group", (v) => h.act("addGroup", v)));
    out.push(sectionTitle("Modifiers"), note("Millimetres per side. Plus adds material."));
    out.push(panelRow("Set", select(p.sets.map((s) => ({ id: s, label: s })), p.set, (v) => h.act("useSet", v))).el);
    out.push(adder("Set name", "Add set", (v) => h.act("addSet", v)));
    for (const m of p.modifiers) out.push(panelRow(m.name, number(m.mm, (v) => h.act("setValue", m.name, v)), "mm").el);
    out.push(adder("Modifier name", "Add modifier", (v) => h.act("addModifier", v, 0)));
    const thick = document.createElement("input");
    thick.type = "checkbox"; thick.checked = p.thicker;
    thick.addEventListener("change", () => h.act("thicker", "", thick.checked ? 1 : 0));
    const label = document.createElement("label");
    label.style.cssText = `display:flex;gap:${SPACE.row};align-items:center;cursor:pointer`;
    label.append(thick, "Draw ghosts thicker than true");
    out.push(line(label), note("Export does not apply clearances yet."), line(textButton("Close", { click: h.close })));
    return out;
  }

  return {
    update(p: FitPanel | null): void {
      openNow = !!p?.open;
      const now = JSON.stringify(p);
      if (now === was) return;
      was = now;
      el.style.display = p ? "block" : "none";
      el.replaceChildren(...(p ? body(p) : []));
    },
  };
}
