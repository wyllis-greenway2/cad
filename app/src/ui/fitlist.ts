// The list of the surface clearances (`dec_clearance_tool`): a drop down of groups; under it the chosen group's surfaces and a drop down of clearances. Rows as the History list's, the last one a dashed socket that makes a new one.
// It only draws and says what was pressed; what a press does is `interaction/fits.ts`.
import { COARSE, WINDOW_ROW, ROW_HOVER, ROW_LIT, ROW_ICONS, squareButton, pillShape, squareHover, fieldCss } from "./look.ts";
import { textButton } from "./look.ts";
import { sectionTitle, renameBox } from "./panelkit.ts";
import { settings } from "../shared/settings.ts";
import { plainField } from "./plainfield.ts";
import { iconSvg } from "./icons.ts";
import { C, CONTROL, PAD, RADIUS, SPACE, TEXT_SIZE, WEIGHT, fontOf, lineOf } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";
import { exprTyped } from "../shared/units.ts";

export interface FitData {
  lines: { label: string; value: string }[];
  ask: { group: string; count: number } | null;
  focus: string | null;
  cleared: boolean;
  members: { key: string; label: string; active: boolean }[] | null;
  adding: boolean;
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
  rest(true);
}
/** what stands under the groups' drop down: out of the way while it is open */
function rest(shown: boolean): void {
  document.querySelectorAll<HTMLElement>("[data-fitrest]").forEach((el) => (el.style.display = shown ? "flex" : "none")); // ("flex", not "": emptied, the column was lost, and a button under it moved away under the press)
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
    if (open) { opened = key; rows.style.display = "flex"; rows.scrollTop = scrolled[key] ?? 0; if (key === "groups") rest(false); }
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

/** how long a click on a name waits for the second click of a double click, ms */
const DOUBLE_CLICK_MS = 300;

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
/** a row's name: a click on it is a click on the row; a double click, or a finger held on it, opens the box that renames it, as in the History list */
function nameOf(text: string, rename: ((to: string) => void) | null, press: (() => void) | null = null): HTMLSpanElement {
  const label = document.createElement("span");
  label.textContent = text;
  label.style.cssText = "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
  if (!rename || !press) return label;
  label.title = COARSE ? "Double tap to rename" : "Double click to rename";
  let wait: ReturnType<typeof setTimeout> | null = null, hold: ReturnType<typeof setTimeout> | null = null, held = false;
  const open = (): void => { if (wait !== null) clearTimeout(wait); wait = null; renameBox(label, text, rename); };
  const letGo = (): void => { if (hold !== null) clearTimeout(hold); hold = null; };
  // (choosing shuts the list, so it waits to see whether a second click follows)
  label.addEventListener("click", (e) => {
    e.stopPropagation();
    if (held) { held = false; return; }
    if (wait !== null) clearTimeout(wait);
    wait = e.detail > 1 ? null : setTimeout(press, DOUBLE_CLICK_MS);
  });
  label.addEventListener("dblclick", (e) => { e.stopPropagation(); open(); });
  label.addEventListener("pointerdown", (e) => { held = false; if (e.pointerType === "touch") hold = setTimeout(() => { held = true; open(); }, settings.input.longPressMs); });
  for (const kind of ["pointerup", "pointercancel", "pointerleave"] as const) label.addEventListener(kind, letGo);
  label.addEventListener("contextmenu", (e) => e.preventDefault());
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

/** the surfaces of the group chosen: one row each, and the socket that adds the next one clicked */
function memberRows(fit: FitData, h: FitListHandlers): HTMLElement[] {
  if (!fit.members) return [];
  const el = list("members");
  for (const m of fit.members) {
    const row = rowOf(m.active, () => h.fit("member", m.key));
    row.append(nameOf(m.label, null), trash(() => h.fit("removeMember", m.key)));
    el.appendChild(row);
  }
  const add = squareButton(document.createElement("div"), { state: fit.adding ? "chosen" : "plain", height: CONTROL.small }, `display:flex;flex:none;margin:${SPACE.hair} 0 0;cursor:pointer`);
  add.textContent = fit.adding ? "Click a surface to add" : "+ Add surface";
  add.addEventListener("click", () => h.fit("addMember"));
  el.appendChild(add);
  return [el];
}

type Choose = (press: () => void) => () => void;

/** every group, and the socket that makes another */
function groupList(fit: FitData, h: FitListHandlers, choose: Choose): HTMLDivElement {
  const groups = list("groups");
  for (const g of fit.groupRows.filter((q) => !q.active)) { // (the chosen one is the head over the list)
    const id = `fitg:${g.name}`;
    const press = choose(() => h.row(id, "select"));
    const row = rowOf(false, press);
    row.title = t("Faces: {0}", g.faces);
    row.append(nameOf(g.name, (to) => h.rename(id, to), press), trash(() => h.row(id, "remove")));
    groups.appendChild(row);
  }
  groups.appendChild(socket("+ New group", choose(() => h.fit("newGroup"))));
  return groups;
}
/** the clearance of the group, as a drop down of those there are */
function clearanceDrop(fit: FitData, h: FitListHandlers, choose: Choose): HTMLDivElement {
  const clearances = list("clearances");
  if (fit.cleared) { const none = rowOf(false, choose(() => h.fit("noClearance"))); none.append(nameOf("No clearance", null)); clearances.appendChild(none); }
  for (const c of fit.clearanceRows) {
    const id = `fitc:${c.name}`;
    const press = choose(() => h.row(id, "select"));
    const row = rowOf(c.active, press);
    row.append(valueBox(c, h), ...unitOf(c), nameOf(c.label, c.own ? (to) => h.rename(id, to) : null, press));
    if (c.own) row.appendChild(trash(() => h.row(id, "remove")));
    clearances.appendChild(row);
  }
  clearances.appendChild(socket("+ New clearance", choose(() => h.fit("newClearance"))));
  const clearance = fit.clearanceRows.find((c) => c.active);
  const chosen = clearance ? [valueBox(clearance, h), ...unitOf(clearance), nameOf(clearance.label, null)] : [nameOf("No clearance", null)];
  if (clearance?.own && fit.focus === clearance.name) { const value = chosen[0] as HTMLInputElement; queueMicrotask(() => { value.focus(); value.select(); }); } // (a new one: its number is typed at once)
  return dropdown("clearances", chosen, clearances);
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
  const group = fit.groupRows.find((g) => g.active);
  // the group is chosen from its drop down, whose head is the chosen group's own row; under it, that group's surfaces and clearance
  const face: HTMLElement[] = [];
  if (group) {
    const id = `fitg:${group.name}`;
    const name = nameOf(group.name, (to) => h.rename(id, to), () => (name.parentElement as HTMLElement).click());
    face.push(name, trash(() => h.row(id, "remove")));
  } else face.push(nameOf("Choose a group", null));
  const drop = dropdown("groups", face, groupList(fit, h, choose));
  const under = document.createElement("div"); // (all the rest, hidden while the groups are open)
  under.dataset.fitrest = "1";
  under.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.close}`;
  if (opened === "groups") under.style.display = "none";
  box.append(drop, under);
  if (group) under.append(...memberRows(fit, h), sectionTitle("Clearance"), clearanceDrop(fit, h, choose));
  for (const l of fit.lines) {
    const line = document.createElement("div");
    line.style.cssText = `display:flex;gap:${SPACE.row};font-size:${TEXT_SIZE.note}`;
    const a = document.createElement("span"); a.textContent = l.label; a.style.cssText = `flex:0 0 40%;color:${C.faded}`;
    const b = document.createElement("span"); b.textContent = l.value;
    line.append(a, b);
    under.appendChild(line);
  }
  const done = textButton("Done", { tone: "primary", click: () => h.fit("done") }); // (each change is made as it is chosen: this only puts the list away)
  under.appendChild(done);
  return box;
}
