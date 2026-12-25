// The shared pieces of the labelled panels that stand still on the left of the page (`in_685` the gear box, `in_931`, `in_932` the fastener tool): the panel itself, a titled section, a row (the name, the box, its unit, a line saying
// what it is) and the boxes in it, so every tool's settings look and sit the same. They know nothing of what a row means.
import { fieldCss, numberBoxCss, ruledRowCss, textButton, warnMark, WINDOW, windowScroll } from "./look.ts";
import { slot, rightSlot, slotCss, slotHeader } from "./slot.ts";
import { C, CONTROL, LAYER, LEADING, PAD, RADIUS, SPACE, TEXT_SIZE, WEIGHT, fontOf, lineOf } from "../shared/style.ts";
import { forDevice } from "../shared/words.ts";
import { plainField } from "./plainfield.ts";

const BORDER = C.line;
/**
 * The panel: the one window of the left (`in_2074`, `ui/slot.ts`): where the History list stands, as large, with the same corner. While it is shown it covers whatever stood there, and the corner's cross closes it with `close`.
 * `watch` is the element whose display says it is shown (the panel itself unless it stands in a page that is shown and hidden).
 */
export function panelShell(host: HTMLElement, id: string, close: () => void, watch?: HTMLElement, side: "left" | "right" = "left"): HTMLDivElement {
  const el = document.createElement("div");
  el.style.cssText = `${slotCss(side)};display:none;${WINDOW};padding:${SPACE.tight} ${SPACE.wide} ${SPACE.loose};z-index:${LAYER.window};user-select:none;-webkit-user-select:none`;
  host.appendChild(el);
  windowScroll(el);
  const seen = watch ?? el;
  let shown = false;
  new MutationObserver(() => {
    const now = seen.style.display !== "none";
    if (now === shown) return;
    shown = now;
    const w = side === "left" ? slot : rightSlot;
    if (now) w.take(id, el, close); else w.leave(id);
  }).observe(seen, { attributes: true, attributeFilter: ["style"] });
  for (const t of ["pointerdown", "pointerup", "wheel", "contextmenu", "click"]) el.addEventListener(t, (e) => { e.stopPropagation(); if (t === "contextmenu" && !(e.target instanceof HTMLInputElement)) e.preventDefault(); });
  return el;
}
/** A message above the rows: `tone` for what is wrong (with the red icon), for a suggestion, for information. */
export function noteBox(tone: "warn" | "suggest" | "info"): HTMLDivElement {
  const d = document.createElement("div");
  const bg = tone === "warn" ? C.redSelected : tone === "suggest" ? C.tealSelected : C.tealHover;
  d.dataset.tone = tone;
  d.style.cssText = `display:none;margin:${SPACE.hair} 0 ${SPACE.close};padding:${PAD.field};border-radius:${RADIUS.box};background:${bg};color:${C.ink};font-size:${TEXT_SIZE.note};line-height:${LEADING.note}`;
  return d;
}
export const setNote = (d: HTMLElement, text: string | null | undefined): void => { d.textContent = forDevice(text ?? ""); d.style.display = text ? "block" : "none"; if (text && d.dataset.tone === "warn") d.prepend(warnMark()); };
export function panelTitle(text: string, side: "left" | "right" = "left"): HTMLDivElement { // (the header row of the window, where the History list has its buttons)
  const head = slotHeader(text, side);
  head.style.marginLeft = head.style.marginRight = `-${SPACE.loose}`; // (out into the panel's wider sides, to 4 px from its edge)
  return head;
}
/** A heading over a group of rows. */
export function sectionTitle(text: string): HTMLDivElement {
  const t = document.createElement("div");
  t.textContent = text;
  t.style.cssText = `font-size:${TEXT_SIZE.small};font-weight:${WEIGHT.heavy};letter-spacing:.06em;text-transform:uppercase;color:${C.faded};margin:${SPACE.loose} 0 0`;
  return t;
}
/** Dresses a box as the one number box (`numberBoxCss`), its edge teal while it is typed in. `width` in px; `extra` is what differs (a name is read from the left). */
export function dressBox(input: HTMLInputElement, width: number = CONTROL.numberBox, extra = ""): HTMLInputElement {
  input.style.cssText = numberBoxCss({ width }, extra);
  input.addEventListener("focus", () => { input.style.borderColor = C.teal; });
  input.addEventListener("blur", () => { input.style.borderColor = BORDER; });
  return input;
}
/** The number box of a row. */
export function numberInput(o: { placeholder?: string; onInput(text: string): void; onEnter(): void; onEscape(): void }): HTMLInputElement {
  const input = document.createElement("input");
  plainField(input, "signed"); // (no ± button here: the pad that has a minus, `in_2811`)
  input.placeholder = o.placeholder ?? "";
  dressBox(input);
  input.addEventListener("focus", () => input.select());
  input.addEventListener("input", () => o.onInput(input.value));
  input.addEventListener("keydown", (ev) => {
    ev.stopPropagation(); // the keys typed here are this box's
    if (ev.key === "Enter") { ev.preventDefault(); o.onEnter(); input.blur(); } else if (ev.key === "Escape") { ev.preventDefault(); input.blur(); o.onEscape(); }
  });
  return input;
}
/** The choice box of a row: a dropdown, the width of the number box's row. */
export function choiceSelect(onChange: () => void): HTMLSelectElement {
  const s = document.createElement("select");
  s.style.cssText = fieldCss({ edge: BORDER }, `width:150px;max-width:60%;font:${fontOf("body", "strong")};outline:none;cursor:pointer`);
  s.addEventListener("change", onChange);
  s.addEventListener("keydown", (ev) => ev.stopPropagation());
  return s;
}
/** Fill a dropdown with its choices (only when they changed) and show the value. */
export function fillSelect(s: HTMLSelectElement, items: readonly { id: string; label: string }[], value: string): void {
  const sig = items.map((i) => i.id + i.label).join("|");
  if (s.dataset.sig !== sig) { s.replaceChildren(...items.map((i) => { const o = document.createElement("option"); o.value = i.id; o.textContent = i.label; return o; })); s.dataset.sig = sig; }
  if (s.value !== value) s.value = value;
}
export interface Row { el: HTMLDivElement; hint: HTMLDivElement; unit: HTMLSpanElement; label: HTMLLabelElement }
/** A row: the name, the box (a number box or a dropdown), the unit, and under them a line saying what it is. */
export function panelRow(label: string, control: HTMLElement, unit = ""): Row {
  const row = document.createElement("div");
  row.style.cssText = ruledRowCss("", true);
  const line = document.createElement("div");
  line.style.cssText = `display:flex;align-items:center;gap:${SPACE.row}`;
  const name = document.createElement("label");
  name.textContent = label;
  name.style.cssText = `flex:1;font-weight:${WEIGHT.strong}`;
  name.addEventListener("click", () => control.focus());
  const u = document.createElement("span");
  u.textContent = unit;
  u.style.cssText = `width:${unit.length > 1 ? 22 : 10}px;opacity:.65`;
  line.append(name, control, u);
  const hint = document.createElement("div");
  hint.style.cssText = `font-size:${TEXT_SIZE.hint};color:${C.faded};margin-top:${SPACE.tight};line-height:${LEADING.hint}`;
  row.append(line, hint);
  return { el: row, hint, unit: u, label: name };
}
/** The buttons at the bottom of a panel, which stay there while a long list of rows scrolls. */
export function panelButtons(left: { label: string; click(): void }, right: { label: string; click(): void }): HTMLDivElement {
  const bar = document.createElement("div");
  bar.style.cssText = `display:flex;gap:${SPACE.row};justify-content:flex-end;margin-top:${SPACE.loose};position:sticky;bottom:-${SPACE.loose};padding:${SPACE.row} 0 ${SPACE.tight};background:${C.paper};border-top:${lineOf(C.pale)}`;
  bar.append(textButton(left.label, { click: left.click }), textButton(right.label, { tone: "primary", click: right.click }));
  return bar;
}

/** A box in a row's name to type another (a double click on the name opens it): Enter or leaving it keeps what is typed, Escape the name as it was. */
export function renameBox(label: HTMLElement, began: string, keep: (to: string) => void): void {
  if (label.querySelector("input")) return;
  const input = document.createElement("input");
  input.type = "text"; input.value = began; plainField(input, "name");
  input.style.cssText = fieldCss({ edge: C.teal }, `width:100%;padding:${PAD.label};border-radius:${RADIUS.small};font:${fontOf("body")}`);
  let done = false;
  const was = Array.from(label.childNodes); // (put back as it stood, a badge with it)
  const end = (): void => { if (done) return; done = true; label.replaceChildren(...was); if (input.value.trim() !== began.trim()) keep(input.value); }; // (left as it was, nothing is renamed)
  input.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter") end(); else if (ev.key === "Escape") { done = true; label.replaceChildren(...was); } });
  input.addEventListener("blur", end);
  input.addEventListener("click", (ev) => ev.stopPropagation());
  input.addEventListener("pointerdown", (ev) => ev.stopPropagation());
  label.replaceChildren(input);
  input.focus(); input.select();
}
