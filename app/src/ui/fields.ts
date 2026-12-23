// How one field of a dialog description is drawn and how it answers (`interaction/transfer.ts`): choices as radio buttons, cards with a drawing or chips, a picture, text and numbers. Shared by the modal dialog (`dialog.ts`) and the
// options panel that stands beside the model view (`optionspanel.ts`, `dec_parts_tool`), so the two cannot differ. Knows nothing of what the choices mean.
import type { Field, FieldValue } from "../interaction/transfer.ts";
import { panelRow, choiceSelect } from "./panelkit.ts";
import { C, LEADING, RADIUS, SPACE, TEXT_SIZE, WEIGHT, fontOf, lineOf } from "../shared/style.ts";
import { plainField } from "./plainfield.ts";
import { t, translateText } from "../shared/i18n.ts";
import { attachKeypad } from "./keypad.ts";
import { pillCss } from "./look.ts";

export type Values = Record<string, FieldValue>;
export const line = (text: string, css: string): HTMLElement => { const d = document.createElement("div"); d.textContent = text; d.style.cssText = css; return d; };

/** One field as an element. `redraw` draws the description again (a choice can change what else is asked); `live`: a typed answer draws it again when it is finished (a picture follows it); `compact`: cards in as many columns as fit a narrow panel. */
function fieldRow(f: Field, values: Values, redraw: () => void, live = false, compact = false): HTMLElement {
  const r = document.createElement("div");
  r.style.cssText = "margin:10px 0";
  const label = line(f.label, `font-size:${TEXT_SIZE.note};color:${C.textLabel};margin-bottom:4px`);
  r.appendChild(label);
  if (f.type === "picture") { // (a drawing the program made of the answers so far: not editable)
    label.remove();
    const box = document.createElement("div");
    box.style.cssText = `display:flex;justify-content:center;padding:8px;background:${C.fillFieldStage};border-radius:${RADIUS.card}`;
    box.innerHTML = String(f.value);
    r.appendChild(box);
  } else if (f.readonly) r.appendChild(line(String(values[f.id] ?? f.value), f.multiline ? "padding:2px 0;white-space:pre-wrap;word-break:break-word;max-height:260px;overflow-y:auto;user-select:text;-webkit-user-select:text" : "padding:2px 0;word-break:break-all"));
  else if (f.type === "choice" && f.layout) { // cards with a drawing each, or chips in a row
    const cards = f.layout === "cards";
    const grid = document.createElement("div");
    grid.style.cssText = cards ? (compact ? `display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:${SPACE.close}` : `display:grid;grid-template-columns:repeat(${Math.min(f.choices!.length, 5)},1fr);gap:${SPACE.row}`) : `display:flex;flex-wrap:wrap;gap:${SPACE.close}`;
    for (const c of f.choices!) {
      const on = values[f.id] === c.value;
      const b = document.createElement("button");
      b.type = "button";
      b.disabled = !!c.disabled;
      if (c.disabled) b.title = c.disabled;
      b.setAttribute("aria-pressed", String(on));
      const card = `font:inherit;cursor:${c.disabled ? "default" : "pointer"};opacity:${c.disabled ? 0.45 : 1};border:${on ? lineOf(C.tealDark, "bold") : lineOf(C.line)};background:${on ? C.tealChoiceFill : C.paper};border-radius:${cards ? RADIUS.card : RADIUS.tag};padding:${cards ? "6px 6px 8px" : "4px 12px"};display:flex;flex-direction:column;align-items:center;gap:${SPACE.tight};color:${C.inkDeep}`;
      b.style.cssText = cards ? card : pillCss(on ? "accent" : "light", undefined, !c.disabled); // (a choice with words is the one button with words; a card with a picture keeps its own look, `in_2965`)
      if (cards && c.image) { const im = document.createElement("div"); im.innerHTML = c.image; b.appendChild(im); }
      const t = document.createElement("div");
      t.textContent = c.label;
      t.style.cssText = cards ? `font-size:${TEXT_SIZE.note};text-align:center;line-height:${LEADING.card}` : `font-size:${TEXT_SIZE.body}`;
      b.appendChild(t);
      b.addEventListener("click", () => { values[f.id] = c.value; redraw(); });
      grid.appendChild(b);
    }
    r.appendChild(grid);
  } else if (f.type === "choice") {
    for (const c of f.choices!) {
      const l = document.createElement("label");
      l.style.cssText = `display:flex;gap:${SPACE.row};align-items:center;padding:6px 4px;border-radius:${RADIUS.small};cursor:${c.disabled ? "default" : "pointer"};opacity:${c.disabled ? 0.45 : 1}`;
      if (c.disabled) l.title = c.disabled;
      const i = document.createElement("input");
      i.type = "radio"; i.name = f.id; i.checked = values[f.id] === c.value; i.disabled = !!c.disabled;
      i.addEventListener("change", () => { values[f.id] = c.value; redraw(); });
      l.append(i, document.createTextNode(c.label));
      r.appendChild(l);
    }
  } else if (f.type === "check") {
    const l = document.createElement("label");
    l.style.cssText = `display:flex;gap:${SPACE.row};align-items:center;cursor:pointer`;
    const i = document.createElement("input");
    i.type = "checkbox"; i.checked = !!values[f.id];
    i.addEventListener("change", () => { values[f.id] = i.checked; });
    l.append(i, document.createTextNode(f.note ?? f.label));
    r.appendChild(l);
    label.remove();
    return r;
  } else {
    const i = document.createElement("input");
    i.type = f.type === "number" ? "number" : "text";
    i.dataset.field = f.id; // (so a panel that draws again can put the cursor back)
    if (f.type === "number") i.step = "any";
    plainField(i, f.type === "number" ? "signed" : "name", f.type === "number" ? { keepType: true } : {}); // (`in_2811`)
    i.value = String(values[f.id] ?? f.value);
    i.style.cssText = `width:100%;box-sizing:border-box;padding:8px 10px;border:${lineOf(C.line)};border-radius:${RADIUS.box};font:inherit`;
    i.addEventListener("input", () => { values[f.id] = f.type === "number" ? Number(i.value) : i.value; });
    i.addEventListener("change", () => { if (live) redraw(); }); // (the picture follows a number once it is typed)
    r.appendChild(i);
  }
  if (f.note && f.type !== "check") r.appendChild(line(f.note, `font-size:${TEXT_SIZE.note};color:${C.textHint};margin-top:3px`));
  return r;
}

/**
 * One field as a row of the panel that stands on the left of the page (`ui/panelkit.ts`, `in_933`): a text, a number or a plain list of choices is the row's name and a box or a dropdown with its note under it; cards, chips, a picture,
 * a tick and a shown value are as `fieldRow` draws them, as wide as the panel.
 */
export function panelFieldRow(f: Field, values: Values, redraw: () => void, live = false): HTMLElement {
  const row = panelFieldRowPlain(f, values, redraw, live);
  if (f.error) { // (what is wrong with the answer, in red under the field, and the box edged red: `helpChecked`)
    row.appendChild(line(f.error, `font-size:${TEXT_SIZE.note};color:${C.dangerInk};margin-top:3px;font-weight:${WEIGHT.strong}`));
    row.querySelectorAll<HTMLElement>("input,textarea").forEach((b) => { b.style.borderColor = C.danger; b.setAttribute("aria-invalid", "true"); b.addEventListener("blur", () => { b.style.borderColor = C.danger; }); });
  }
  return row;
}
function panelFieldRowPlain(f: Field, values: Values, redraw: () => void, live = false): HTMLElement {
  if (f.type === "picture" || f.type === "check" || f.readonly || (f.type === "choice" && f.layout)) { const r = fieldRow(f, values, redraw, live, true); r.style.margin = "8px 0"; return r; }
  if (f.type === "choice") {
    const sel = choiceSelect(() => { values[f.id] = sel.value; redraw(); });
    sel.style.width = "170px";
    for (const c of f.choices!) { const o = document.createElement("option"); o.value = c.value; o.textContent = c.label; o.disabled = !!c.disabled; if (c.disabled) o.title = c.disabled; sel.appendChild(o); }
    sel.value = String(values[f.id] ?? f.value);
    // long words: the closed box shows the chosen name alone ("STEP", not "STEP: for other CAD programs and shops (exact)") over a box as wide as the panel: the words were cut off in the middle; the list and the line under it keep them whole
    const long = f.choices!.some((c) => t(c.label).length > 18), box = document.createElement("span"), face = document.createElement("span");
    box.style.cssText = "position:relative;flex:0 0 100%;display:flex";
    if (long) { sel.style.cssText += ";width:100%;max-width:100%;-webkit-text-fill-color:transparent"; for (const o of Array.from(sel.querySelectorAll("option"))) o.style.setProperty("-webkit-text-fill-color", C.ink); }
    const chosenWords = f.choices!.find((c) => c.value === sel.value)?.label ?? "";
    face.textContent = (translateText(chosenWords) ?? chosenWords).split(/\s*[:：](?![^()（）]*[)）])/)[0]!;
    face.style.cssText = `position:absolute;left:11px;right:28px;top:0;bottom:0;display:block;line-height:32px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:${fontOf("body", "strong")};line-height:32px;color:${C.ink};pointer-events:none`;
    if (long) box.append(sel, face);
    const row = panelRow(f.label, long ? box : sel); // (short words stand beside the name as before)
    if (long) { box.parentElement!.style.flexWrap = "wrap"; row.unit.style.display = "none"; }
    // what the box is too narrow to show is said under it, in a text area that scrolls when it is long: the whole of the chosen words, and why each choice that cannot be chosen cannot (`in_2673`)
    const chosen = f.choices!.find((c) => c.value === sel.value);
    // choices that cannot be chosen for the same reason are said in one line ("SVG and DXF are not offered: ..."), and the area holds eight whole lines before it scrolls: three long lines were cut in the middle of a sentence (`in_2689`, `sw-export-panel-clipped-and-default-name`)
    const why = new Map<string, string[]>();
    for (const c of f.choices!) if (c.disabled) why.set(c.disabled, [...(why.get(c.disabled) ?? []), c.label.split(":")[0]!]);
    const together = (n: string[], reason: string): string => (n.length === 1 ? `${n[0]} is not offered: ${reason}` : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]} are not offered: ${reason}`);
    const lines = [f.note ?? "", chosen && chosen.label.length > 20 ? chosen.label : "", ...[...why].map(([reason, names]) => together(names, reason))].filter(Boolean);
    row.hint.textContent = lines.join("\n");
    row.hint.style.cssText += ";white-space:pre-wrap;max-height:124px;overflow-y:auto;user-select:text;-webkit-user-select:text";
    return row.el;
  }
  if (f.multiline) { // (a message of several lines: a box of its own under the name, `dec_feedback_and_friction`)
    const t = document.createElement("textarea");
    t.dataset.field = f.id; t.rows = 4; t.value = String(values[f.id] ?? f.value);
    t.style.cssText = `width:100%;box-sizing:border-box;padding:6px 8px;border:${lineOf(C.line)};border-radius:${RADIUS.box};font:inherit;resize:vertical`;
    attachKeypad(t, "name"); // (the app's keypad on a finger, its Enter a new line, `in_2961`)
    t.addEventListener("focus", () => { t.style.borderColor = C.teal; });
    t.addEventListener("blur", () => { t.style.borderColor = C.line; });
    t.addEventListener("input", () => { values[f.id] = t.value; });
    const r = document.createElement("div");
    r.style.cssText = `padding:6px 0;border-top:${lineOf(C.rule)}`;
    const name = document.createElement("div"); name.textContent = f.label; name.style.cssText = `font-weight:${WEIGHT.strong};margin-bottom:4px`;
    r.append(name, t);
    if (f.note) r.appendChild(line(f.note, `font-size:${TEXT_SIZE.note};color:${C.textHint};margin-top:3px`));
    return r;
  }
  const i = document.createElement("input");
  i.type = f.type === "number" ? "number" : "text";
  i.dataset.field = f.id; // (so a panel that draws again can put the cursor back)
  if (f.type === "number") i.step = "any";
  plainField(i, f.type === "number" ? "signed" : "name", f.type === "number" ? { keepType: true } : {}); // (`in_2811`)
  i.value = String(values[f.id] ?? f.value);
  i.style.cssText = `width:${f.type === "number" ? 84 : 170}px;box-sizing:border-box;padding:6px 8px;border:${lineOf(C.line)};border-radius:${RADIUS.box};font:${fontOf("page", "strong")};${f.type === "number" ? "text-align:right;" : ""}outline:none;user-select:text;-webkit-user-select:text`;
  i.addEventListener("focus", () => { i.style.borderColor = C.teal; });
  i.addEventListener("blur", () => { i.style.borderColor = C.line; });
  i.addEventListener("input", () => { values[f.id] = f.type === "number" ? Number(i.value) : i.value; });
  i.addEventListener("change", () => { if (live) redraw(); });
  const row = panelRow(f.label, i);
  row.hint.textContent = f.note ?? "";
  return row.el;
}
