// The two drop downs of the surface clearances (`dec_clearance_tool`): closed, each says the group and the clearance of what is at hand; open, its rows as the History list's, the last one a dashed socket that makes a new one.
// It only draws and says what was pressed; what a press does is `interaction/fits.ts`.
import { COARSE, WINDOW_ROW, ROW_HOVER, ROW_LIT, ROW_ICONS, squareButton, pillShape, squareHover, fieldCss } from "./look.ts";
import { textButton } from "./look.ts";
import { sectionTitle } from "./panelkit.ts";
import { plainField } from "./plainfield.ts";
import { iconSvg } from "./icons.ts";
import { C, CONTROL, PAD, RADIUS, SPACE, TEXT_SIZE, WEIGHT, fontOf, lineOf } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";
import { exprTyped } from "../shared/units.ts";

export interface FitData {
  lines: { label: string; value: string }[];
  ask: { group: string; count: number } | null;
  focus: string | null;
  grouped: boolean;
  cleared: boolean;
  groupRows: { name: string; faces: number; active: boolean }[];
  clearanceRows: { name: string; label: string; expr: string; shown: string; unit: string; own: boolean; active: boolean }[];
}
export interface FitListHandlers { fit(op: string, name?: string): void; row(id: string, act: "select" | "remove"): void; rename(id: string, name: string): void; param(name: string, expr: string): void }

/** the drop down that is open, kept over the panel being drawn again; a press anywhere else shuts it */
let opened: "groups" | "clearances" | null = null;
let watching = false;
function watch(): void {
  if (watching) return;
  watching = true;
  document.addEventListener("pointerdown", (e) => { if (!(e.target as Element).closest?.("[data-fitdrop]")) shut(); }, true);
}
function shut(): void {
  opened = null;
  document.querySelectorAll<HTMLElement>("[data-fitlist]").forEach((el) => (el.style.display = "none"));
}
/** A drop down: the box that says what is chosen, and the list it opens under it. */
function dropdown(key: "groups" | "clearances", face: readonly HTMLElement[], rows: HTMLDivElement): HTMLDivElement {
  const wrap = document.createElement("div");
  wrap.dataset.fitdrop = key;
  wrap.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.tight}`;
  const head = document.createElement("div");
  head.style.cssText = `display:flex;align-items:center;gap:${SPACE.close};box-sizing:border-box;cursor:pointer;border:${lineOf(C.line)};${WINDOW_ROW}`;
  const arrow = document.createElement("span");
  arrow.textContent = "▾";
  arrow.style.cssText = `flex:none;color:${C.faded}`;
  head.append(...face, arrow);
  rows.dataset.fitlist = key;
  rows.style.display = opened === key ? "flex" : "none";
  head.addEventListener("click", () => {
    const open = opened !== key;
    shut();
    if (open) { opened = key; rows.style.display = "flex"; rows.scrollTop = scrolled[key] ?? 0; }
  });
  wrap.append(head, rows);
  return wrap;
}
/** the number of a clearance, typed where it stands; a parameter that is not yet a clearance is only shown */
function valueBox(c: FitData["clearanceRows"][number], h: FitListHandlers): HTMLInputElement {
  const value = document.createElement("input");
  value.type = "text"; value.value = c.shown; plainField(value, "text");
  value.title = "the number, or a formula of other parameters";
  value.readOnly = !c.own;
  value.style.cssText = fieldCss({}, `width:${COARSE ? 64 : 56}px;flex:none;padding:${PAD.label};border-radius:${RADIUS.small};font:${fontOf("body")}${c.own ? "" : `;color:${C.faded}`}`);
  if (c.own) {
    const commit = (): void => { const to = value.value.trim(); if (to && to !== c.shown) h.param(c.name, exprTyped(to)); };
    value.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { commit(); value.blur(); } });
    value.addEventListener("change", commit);
    for (const kind of ["click", "pointerdown"] as const) value.addEventListener(kind, (e) => e.stopPropagation());
  }
  return value;
}

/** the unit after a clearance's box, while inches are in use */
function unitOf(c: FitData["clearanceRows"][number]): HTMLElement[] {
  if (!c.unit) return [];
  const u = document.createElement("span");
  u.textContent = c.unit;
  u.style.cssText = `flex:none;color:${C.faded};font-size:${TEXT_SIZE.small}`;
  return [u];
}

/** how far each list was scrolled, kept over the panel being drawn again */
const scrolled: Record<string, number> = {};

function list(key: string): HTMLDivElement {
  const el = document.createElement("div");
  el.style.cssText = `display:flex;flex-direction:column;max-height:168px;overflow-y:auto;border:${lineOf(C.pale)};border-radius:${RADIUS.card};padding:${SPACE.tight};flex:none`;
  el.addEventListener("scroll", () => (scrolled[key] = el.scrollTop));
  queueMicrotask(() => (el.scrollTop = scrolled[key] ?? 0));
  return el;
}
function rowOf(active: boolean, press: () => void): HTMLDivElement {
  const row = document.createElement("div");
  row.style.cssText = `display:flex;align-items:center;gap:${SPACE.close};box-sizing:border-box;flex:none;cursor:pointer;${WINDOW_ROW}${active ? `;background:${ROW_LIT}` : ""}`;
  if (!active) { row.addEventListener("pointerenter", () => (row.style.background = ROW_HOVER)); row.addEventListener("pointerleave", () => (row.style.background = "")); }
  row.addEventListener("click", press);
  return row;
}
/** a row's name: a click on it puts a box there to type another (Enter keeps it, Escape leaves it) */
function nameOf(text: string, rename: ((to: string) => void) | null): HTMLSpanElement {
  const label = document.createElement("span");
  label.textContent = text;
  label.style.cssText = "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
  if (!rename) return label;
  label.style.cursor = "text";
  label.title = "Click to rename";
  label.addEventListener("click", (e) => {
    e.stopPropagation();
    if (label.querySelector("input")) return;
    const input = document.createElement("input");
    input.type = "text"; input.value = text; plainField(input, "name");
    input.style.cssText = fieldCss({ edge: C.teal }, `width:100%;padding:${PAD.label};border-radius:${RADIUS.small};font:${fontOf("body")}`);
    let done = false;
    const keep = (): void => { if (done) return; done = true; label.textContent = text; if (input.value.trim() !== text) rename(input.value); };
    input.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter") keep(); else if (ev.key === "Escape") { done = true; label.textContent = text; } });
    input.addEventListener("blur", keep);
    for (const kind of ["click", "pointerdown"] as const) input.addEventListener(kind, (ev) => ev.stopPropagation());
    label.replaceChildren(input);
    input.focus(); input.select();
  });
  return label;
}
function trash(press: () => void): HTMLElement {
  const b = squareButton(document.createElement("div"), { height: ROW_ICONS.height, pad: 0 }, `min-width:${ROW_ICONS.width}px;flex:none`);
  b.innerHTML = iconSvg("trash");
  b.title = "Delete";
  b.addEventListener("click", (e) => { e.stopPropagation(); press(); });
  return b;
}
/** the dashed socket at the end of a list: a new one */
function socket(text: string, press: () => void): HTMLDivElement {
  const el = document.createElement("div");
  el.textContent = text;
  el.style.cssText = pillShape({ size: "small", height: CONTROL.small, ink: C.faded }, `display:flex;flex:none;margin:${SPACE.hair} 0 0;border-style:dashed;cursor:pointer`);
  squareHover(el);
  el.addEventListener("click", press);
  return el;
}

export function fitLists(fit: FitData, h: FitListHandlers): HTMLDivElement {
  const box = document.createElement("div");
  box.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.close};padding:${SPACE.close} ${SPACE.row}`;
  if (fit.ask) {
    const q = document.createElement("div");
    q.textContent = t("Change clearance for all {0} of group {1}?", fit.ask.count, fit.ask.group);
    q.style.cssText = `font-weight:${WEIGHT.strong};font-size:${TEXT_SIZE.note}`;
    box.append(q, textButton("Yes", { on: true, click: () => h.fit("askYes") }), textButton("No, start as new group", { click: () => h.fit("askNew") }));
  }

  watch();
  // a press on a row chooses it and shuts the list
  const choose = (press: () => void) => (): void => { shut(); press(); };
  const groups = list("groups");
  if (fit.grouped) { const none = rowOf(false, choose(() => h.fit("noGroup"))); none.append(nameOf("No group", null)); groups.appendChild(none); }
  for (const g of fit.groupRows) {
    const id = `fitg:${g.name}`;
    const row = rowOf(g.active, choose(() => h.row(id, "select")));
    row.title = t("Faces: {0}", g.faces);
    row.append(nameOf(g.name, (to) => h.rename(id, to)), trash(() => h.row(id, "remove")));
    groups.appendChild(row);
  }
  groups.appendChild(socket("+ New group", choose(() => h.fit("newGroup"))));

  const clearances = list("clearances");
  if (fit.cleared) { const none = rowOf(false, choose(() => h.fit("noClearance"))); none.append(nameOf("No clearance", null)); clearances.appendChild(none); }
  for (const c of fit.clearanceRows) {
    const id = `fitc:${c.name}`;
    const row = rowOf(c.active, choose(() => h.row(id, "select")));
    row.append(valueBox(c, h), ...unitOf(c), nameOf(c.label, c.own ? (to) => h.rename(id, to) : null));
    if (c.own) row.appendChild(trash(() => h.row(id, "remove")));
    clearances.appendChild(row);
  }
  clearances.appendChild(socket("+ New clearance", choose(() => h.fit("newClearance"))));

  const group = fit.groupRows.find((g) => g.active), clearance = fit.clearanceRows.find((c) => c.active);
  const chosen = clearance ? [valueBox(clearance, h), ...unitOf(clearance), nameOf(clearance.label, null)] : [nameOf("No clearance", null)];
  if (clearance?.own && fit.focus === clearance.name) { const value = chosen[0] as HTMLInputElement; queueMicrotask(() => { value.focus(); value.select(); }); } // (a new one: its number is typed at once)
  box.append(sectionTitle("Group"), dropdown("groups", [nameOf(group?.name ?? "No group", null)], groups), sectionTitle("Clearance"), dropdown("clearances", chosen, clearances));
  for (const l of fit.lines) {
    const line = document.createElement("div");
    line.style.cssText = `display:flex;gap:${SPACE.row};font-size:${TEXT_SIZE.note}`;
    const a = document.createElement("span"); a.textContent = l.label; a.style.cssText = `flex:0 0 40%;color:${C.faded}`;
    const b = document.createElement("span"); b.textContent = l.value;
    line.append(a, b);
    box.appendChild(line);
  }
  return box;
}
