// The list card opened from the ⋯ menu (`in_132`): the bodies with their names, or the history of steps. It displays what the interaction layer says and reports which row was chosen.
import { t } from "../shared/i18n.ts";
import { choiceSelect, fillSelect, sectionTitle } from "./panelkit.ts";
import { textButton } from "./look.ts";
import { exitIsolationButton } from "./isolatebutton.ts";
import { iconSvg } from "./icons.ts";
import { slot, slotHeader, SLOT } from "./slot.ts";
import { COARSE, windowFrame, WINDOW, WINDOW_ROW, ROW_HOVER, ROW_LIT, ICON_AT, ROW_ICONS, ROW_DRAG, SUPPRESSED_LOOK, shrinkInto, stay, warnMark, pillShape, squareButton, setSquare, squareHover, fieldCss, badge, MENU, MENU_ROW, type SquareShape } from "./look.ts";
import { SUPPRESS_WORDS } from "../interaction/suppress.ts";
import { REORDER_WORDS } from "../interaction/reorder.ts";
import { settings } from "../shared/settings.ts";
import { forDevice } from "../shared/words.ts";
import { C, CONTROL, LAYER, PAD, RADIUS, SHADOW, SPACE, SPACE_PX, TEXT_SIZE, WEIGHT, fontOf, halfOf, lineOf } from "../shared/style.ts";
import { dressBox } from "./panelkit.ts";
import { plainField } from "./plainfield.ts";

export interface PanelData { fit?: { picked: number; group: string; groups: string[]; clearance: string; clearances: string[]; lines: { label: string; value: string }[]; thicker: boolean; all: boolean; ask: { group: string; count: number } | null }; kind: string; title: string; /** the project's name, shown beside the corner's cross on the three lists, and edited by a click on it (`in_2752`) */ file?: string; rows: { heading?: string; doctor?: true; /** the step a sketch's or a body's row links and unlinks (`in_3191`) */ linkStep?: string; /** the row has the Exit Isolation button (`in_3093`) */ unisolate?: boolean; /** what the pencil of a row says on the pointer, when it is not about a step's numbers */ pencil?: string; /** a step's row that can be dragged to another place in the list (`dec_feature_history_rows`, `in_2705`) */ move?: boolean; /** a suppressed step (`dec_feature_history_rows`): its name is dimmed and struck through */ suppressed?: boolean; /** the row has the suppress icon */ suppress?: boolean; /** an extrusion's sketch row: the link icon, lit when the body is linked to its sketch (`dec_sketch_body_link`) */ link?: boolean; linked?: boolean; /** a step's row: it made the one face or edge selected in the view (`dec_feature_face_to_step`): lit with a mark on its left, and brought into view */ made?: boolean; /** its thing was just changed: it flashes once */ flash?: boolean; /** a step that is also the one body it made (`in_2029`): the body */ body?: string; pickId?: string; child?: "select" | "sketch" | "pick"; detail?: string; param?: { name: string; expr: string; value: number | null }; id: string; label: string; active: boolean; removable: boolean; edit?: boolean; /** a step with no number that its pencil opens again as it was made (a Subtract, an Intersect): the pencil's words */ reopen?: string; error?: string; unsure?: string; repick?: string; sketch?: boolean; draw?: boolean; numbers?: boolean; rename?: string; hidden?: boolean; future?: boolean; current?: boolean; fields?: { key: string; label: string; value: number; expr?: string }[]; open?: boolean }[]; note?: string; actions?: { id: string; label: string; title: string }[]; tabs?: { id: string; label: string; on: boolean; more?: true }[]; insert?: { on: boolean }; sections?: { title: string; lines: { label: string; value: string }[] }[] }
export interface PanelHandlers { /** a press in the clearance list (`dec_clearance_tool`) */ fit(op: string, name?: string): void; /** the project was given this name by a click on it in the corner (`in_2752`) */ renameFile(name: string): void; /** the row under the pointer (null: none), by what it is about: its sketch or body is lit in the view (`in_3179`) */ hover(key: string | null): void; row(id: string, act: "select" | "remove" | "sketch" | "edit" | "hide" | "pick" | "suppress" | "link" | "unisolate" | "doctor" | "repick", /** with Shift, Ctrl or Cmd: add to the selection */ add?: boolean): void; action(id: string): void; go(id: string, /** to just before the step is made; or to the very beginning */ before?: boolean | "start"): void; tab(id: string): void; insert(): void; edit(id: string): void; /** a number of a step was given in its box; `entered`: with Enter, which also closes the step's numbers (the box left by a click elsewhere keeps them open for the next one, `in_3017`) */ set(id: string, key: string, value: number, entered?: boolean): void; link(id: string, key: string, expr: string, entered?: boolean): void; param(name: string, expr: string): void; rename(id: string, name: string): void; unparam(name: string): void; undo(): void; redo(): void; close(): void; /** a step's row was dragged and let go before the step `before` (null: at the end of the list): it is moved there, or why not is said (`dec_feature_history_rows`, `in_2705`) */ move(id: string, before: string | null): void; /** asked while a row is held: may it be let go there (`why` when it may not), which steps go with it (`ids`), and would anything change (`same` when it stands there already) */ moveAsk(id: string, before: string | null): RowMoveAsk }
/** What the list is told about a place a dragged row is held over. */
export interface RowMoveAsk { why: string | null; ids: string[]; same: boolean }

/** The name a number box of an open step is found again by when the list is built anew: its step and which of the step's numbers it is. */
const fieldName = (step: string, key: string): string => `${step}|${key}`;
/** The number box of an open step that has the keyboard now, in the list `el`: which one, the text in it and where the caret or the marked text stands; null when the keys are elsewhere. */
function heldBox(el: HTMLElement): { field: string; text: string; from: number; to: number } | null {
  const at = el.ownerDocument?.activeElement as HTMLInputElement | null | undefined;
  const field = at && el.contains(at) ? at.dataset?.stepField : undefined;
  return at && field ? { field, text: at.value, from: at.selectionStart ?? at.value.length, to: at.selectionEnd ?? at.value.length } : null;
}

/** The top of the clearance list: a drop down and a button for the group, the same for the clearance, and what the picked faces measure. */
function fitHead(fit: NonNullable<PanelData["fit"]>, h: PanelHandlers): HTMLDivElement {
  const box = document.createElement("div");
  box.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.close};padding:${SPACE.close} ${SPACE.row}`;
  if (fit.ask) {
    const q = document.createElement("div");
    q.textContent = t("Change clearance for all {0} of group {1}?", fit.ask.count, fit.ask.group);
    q.style.cssText = `font-weight:${WEIGHT.strong};font-size:${TEXT_SIZE.note}`;
    box.append(q, textButton("Yes", { on: true, click: () => h.fit("askYes") }), textButton("No, start as new group", { click: () => h.fit("askNew") }));
  }
  const pick = (label: string, none: string, items: readonly string[], value: string, op: string, button: string, make: string): void => {
    const s = choiceSelect(() => h.fit(op, s.value));
    fillSelect(s, [{ id: "", label: none }, ...items.map((x) => ({ id: x, label: x }))], value);
    s.style.width = "100%";
    s.style.maxWidth = "100%";
    const name = document.createElement("div"); name.textContent = label; name.style.cssText = `font-weight:${WEIGHT.strong};font-size:${TEXT_SIZE.note}`;
    box.append(name, s, textButton(button, { click: () => h.fit(make) }));
  };
  pick("Group", "No group", fit.groups, fit.group, "group", "Create group", "newGroup");
  pick("Clearance", "No clearance", fit.clearances, fit.clearance, "clearance", "Create clearance", "newClearance");
  box.appendChild(textButton("Show all parameters", { on: fit.all, click: () => h.fit("all") }));
  for (const l of fit.lines) {
    const line = document.createElement("div");
    line.style.cssText = `display:flex;gap:${SPACE.row};font-size:${TEXT_SIZE.note}`;
    const a = document.createElement("span"); a.textContent = l.label; a.style.cssText = `flex:0 0 40%;color:${C.faded}`;
    const b = document.createElement("span"); b.textContent = l.value;
    line.append(a, b);
    box.appendChild(line);
  }
  box.appendChild(textButton("Thick ghosts", { on: fit.thicker, click: () => h.fit("thicker") }));
  return box;
}

export function createPanel(host: HTMLElement, h: PanelHandlers) {
  const el = document.createElement("div");
  el.style.cssText = `position:fixed;left:${SLOT.left}px;top:${SLOT.top}px;display:none;width:${SLOT.width}px;max-width:calc(100vw - ${SLOT.left + SLOT.clear}px);max-height:${SLOT.maxHeight};` + WINDOW + `;z-index:${LAYER.window};user-select:none;-webkit-user-select:none`; // (every window on the left is this one, `in_2074`)
  host.appendChild(el);
  let sig = "";
  let madeWas = ""; // (the row last brought into view as the step that made the selected face or edge)
  /** The mark of a row that is shown as the maker of the selection, not chosen: a line down its left edge (`dec_feature_face_to_step`). */
  const MADE_MARK = `inset 3px 0 0 ${C.teal}`; // i18n:ok a CSS shadow
  let shut = true, wasList = false;
  // (`in_2689`, `sw-history-panel-fold-and-scroll-reset`: the list is built again whenever what it says changes; the body that scrolls now, the list it was built for and the step whose numbers were open are kept, so the new one stands where the old one stood)
  let live: HTMLElement | null = null, kindWas = "", openWas = "";
  /** ends the drag of a row that is under way, or armed, without moving anything: the list is built again under it, or closed (`dec_feature_history_rows`, `in_2705`) */
  let dragOff: (() => void) | null = null;
  let drop: (() => void) | null = null; // (the list dropped from the "…" tab, while it is open)
  const closeDrop = (): void => { drop?.(); drop = null; };
  /** A squarer button of the list: an icon of a row, or a tab (`shape`, `extra`). */
  const btn = (text: string, title: string, on: () => void, shape: SquareShape = {}, extra = ""): HTMLElement => {
    const b = squareButton(document.createElement("div"), { height: ROW_ICONS.height, pad: 0, ...shape }, extra);
    b.innerHTML = text;
    b.title = title;
    b.addEventListener("click", (e) => { e.stopPropagation(); on(); });
    b.dataset.rowButton = "1"; // (a press that begins on a button of a row does not drag the row)
    return b;
  };
  /** A button with words in the header of a list: the small round pill; `lit` while what it says is on. */
  const wordPill = (text: string, title: string, on: () => void, lit = false): HTMLElement => {
    const b = document.createElement("div");
    b.textContent = text;
    b.title = title;
    b.style.cssText = pillShape({ size: "small", height: CONTROL.small, ...(lit ? { fill: C.tealSelected } : {}) }, `cursor:pointer;touch-action:manipulation${lit ? `;font-weight:${WEIGHT.strong}` : ""}`);
    b.dataset.look = lit ? "lit" : "plain"; // (the same tint under the pointer as the squarer buttons, and its own fill back after)
    squareHover(b);
    b.addEventListener("click", (e) => { e.stopPropagation(); on(); });
    return b;
  };
  return {
    update(p: PanelData | null) {
      if (!p) { // (the History list goes back into its icon, `in_2002`)
        closeDrop();
        dragOff?.();
        if (!shut) { h.hover(null); shut = true; sig = ""; openWas = ""; madeWas = ""; slot.leave("list"); if (wasList) shrinkInto(el, "left", () => { if (shut) el.style.display = "none"; }); else el.style.display = "none"; }
        return;
      }
      const wasShut = shut;
      if (shut) { shut = false; stay(el); }
      const now = JSON.stringify(p);
      if (now === sig) return;
      sig = now;
      dragOff?.(); // (the rows a drag was begun on are about to be replaced)
      // a number box of an open step that has the keyboard keeps it, with what is typed in it and where the caret stands, when the list is built again under it (the flash of a changed row ends and the rows are
      // made anew): the box was replaced by one without the keyboard, and the digits typed next went to the page, where they moved the body (`in_3017`, rows 9 and 16 of `docs/reviews/modelling_session_2026-12-17.md`)
      const typing = heldBox(el);
      const top = !wasShut && live && kindWas === p.kind ? live.scrollTop : 0; // (a row clicked far down the list stays under the pointer: the list jumped back to its top, `in_2689`)
      const { head, body } = windowFrame(el); // (a header that stays and a body that scrolls under it, `in_2123`: the cross and the tabs do not scroll over the rows)
      live = body; kindWas = p.kind;
      // there is more below what is seen (`in_2689`, `sw-history-panel-fold-and-scroll-reset`): the bottom of the list fades out, since the thin scroll bar alone did not say so
      const fade = document.createElement("div");
      fade.style.cssText = `position:absolute;left:4px;right:14px;bottom:4px;height:22px;border-radius:0 0 ${RADIUS.window} ${RADIUS.window};background:linear-gradient(transparent,${C.paper});pointer-events:none;display:none`;
      el.appendChild(fade);
      const more = (): void => { fade.style.display = body.scrollHeight - body.scrollTop - body.clientHeight > 2 ? "block" : "none"; };
      body.addEventListener("scroll", more);
      if (p.kind === "history" || p.kind === "bodies" || p.kind === "sketches") { // (one pair of listeners for the list, so a row that is built again needs none, `in_3179`)
        body.addEventListener("pointerover", (e) => h.hover(((e.target as HTMLElement).closest?.("[data-hl]") as HTMLElement | null)?.dataset.hl ?? null));
        body.addEventListener("pointerleave", () => h.hover(null));
      }
      let barEl: HTMLElement | null = null, seen: HTMLElement | null = null, madeRow: HTMLElement | null = null, madeId = "", typeIn: HTMLInputElement | null = null, keptBox: HTMLInputElement | null = null;
      const lists = p.kind === "history" || p.kind === "bodies" || p.kind === "sketches" || p.kind === "parameters"; // (the History list has its three buttons at the top and nothing else: no title, no undo and redo, no cross; its icon closes it, `in_1988`)
      // the History list keeps one width, with room kept for its scroll bar, and has no words above its rows (`in_1991`): it stood wider and narrower as a line of words came and went and as the scroll bar showed
      el.style.width = `${SLOT.width}px`;
      // the History list stands where its icon stood (`in_2000`): the icon is its corner and its cross, and its three buttons are beside it. The other lists (opened from ⋯) stand in the same place with a title there instead (`in_2074`).
      Object.assign(el.style, { left: `${SLOT.left}px`, top: `${SLOT.top}px`, maxHeight: SLOT.maxHeight });
      el.style.boxSizing = "border-box";
      wasList = lists;
      if (!lists) head.appendChild(slotHeader(p.title)); // (the corner's cross closes it)
      if (lists && p.file !== undefined) { // (the file's name stands to the right of the corner's cross; a click makes it a box to type in, Enter or leaving it keeps the name, Esc gives it up; the three buttons are under it, `in_2752`)
        const name = document.createElement("div");
        name.style.cssText = `box-sizing:border-box;height:${ICON_AT.size + 2}px;padding:0 ${SPACE.loose} 0 ${ICON_AT.size + 2}px;display:flex;align-items:center`;
        const label = document.createElement("div");
        label.textContent = p.file; label.title = "The project's name: click to change it";
        label.style.cssText = `flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:text;padding:${PAD.label};border-radius:${RADIUS.small};font-weight:${WEIGHT.strong}`;
        label.addEventListener("pointerenter", () => (label.style.background = ROW_HOVER));
        label.addEventListener("pointerleave", () => (label.style.background = ""));
        label.addEventListener("click", (e) => {
          e.stopPropagation();
          const box = document.createElement("input");
          box.type = "text"; plainField(box, "name"); // (the file's name: the app's keypad on a finger, `in_2961`)
          box.value = p.file!; box.style.cssText = fieldCss({}, `flex:1;min-width:0;font-weight:${WEIGHT.strong};padding:${PAD.label};border-radius:${RADIUS.small}`);
          let done = false;
          const end = (keep: boolean): void => { if (done) return; done = true; const v = box.value.trim(); if (keep && v && v !== p.file) h.renameFile(v); else box.replaceWith(label); };
          box.addEventListener("keydown", (k) => { k.stopPropagation(); if (k.key === "Enter") end(true); else if (k.key === "Escape") end(false); });
          box.addEventListener("blur", () => end(true));
          box.addEventListener("pointerdown", (k) => k.stopPropagation());
          label.replaceWith(box); box.focus(); box.select();
        });
        name.appendChild(label);
        head.appendChild(name);
      }
      closeDrop();
      if (p.tabs?.length) {
        const bar = document.createElement("div");
        bar.style.cssText = `display:flex;flex-wrap:nowrap;gap:${SPACE.tight};align-items:center;box-sizing:border-box;min-height:${ICON_AT.size - 2}px;padding:0 ${SPACE.tight} ${SPACE.tight} ${lists && p.file === undefined ? `${ICON_AT.size + 2}px` : SPACE.tight}`;
        for (const t of p.tabs.filter((x) => !x.more)) { const b = btn(t.label, ({ history: "Every step, with the sketches and the bodies it is made of", sketches: "Only the sketches", bodies: "Only the bodies" } as Record<string, string>)[t.id] ?? "" /* (they had no words on the pointer, `in_2689`, `onshape-history-names-duplicate-and-cut-called-extrude`) */, () => { if (!t.on) h.tab(t.id); }, { state: t.on ? "lit" : "plain", height: CONTROL.square, min: 0, pad: SPACE_PX.tight }, "flex:1 1 0;overflow:hidden;text-overflow:ellipsis"); b.dataset.guidePart = `tab:${t.id}`; bar.appendChild(b); }
        const rest = p.tabs.filter((x) => x.more);
        if (rest.length) { // (the lists that are not looked at as often stand under one button, in a list that drops from it)
          const lit = rest.some((t) => t.on);
          const more = btn("…", "More lists", () => {
            if (drop) { closeDrop(); return; }
            const list = document.createElement("div");
            const at = more.getBoundingClientRect();
            list.style.cssText = `position:fixed;top:${Math.round(at.bottom + 4)}px;left:${Math.round(at.left)}px;display:flex;flex-direction:column;min-width:96px;z-index:${LAYER.menu};${MENU}`;
            for (const t of rest) {
              const b = document.createElement("div");
              b.textContent = t.label;
              b.style.cssText = `${MENU_ROW};box-sizing:border-box;height:${CONTROL.square}px`;
              setSquare(b, t.on ? "lit" : "plain");
              squareHover(b);
              b.addEventListener("click", (e) => { e.stopPropagation(); closeDrop(); if (!t.on) h.tab(t.id); });
              b.dataset.guidePart = `tab:${t.id}`;
              list.appendChild(b);
            }
            for (const e of ["pointerdown", "pointerup", "click", "wheel"]) list.addEventListener(e, (ev) => ev.stopPropagation());
            document.body.appendChild(list);
            const away = (ev: Event): void => { if (!list.contains(ev.target as Node) && !more.contains(ev.target as Node)) closeDrop(); };
            addEventListener("pointerdown", away, true);
            drop = () => { list.remove(); removeEventListener("pointerdown", away, true); };
          }, { state: lit ? "lit" : "plain", height: CONTROL.square, min: CONTROL.square }, "flex:none");
          bar.appendChild(more);
        }
        head.appendChild(bar);
      }
      if (p.actions?.length) {
        const bar = document.createElement("div");
        bar.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.tight};padding:0 ${SPACE.tight} ${SPACE.close}`;
        for (const a of p.actions) bar.appendChild(wordPill(a.label, a.title, () => h.action(a.id)));
        head.appendChild(bar);
      }
      if (p.insert) {
        const bar = document.createElement("div");
        bar.style.cssText = `display:flex;gap:${SPACE.tight};padding:0 ${SPACE.tight} ${SPACE.close}`;
        bar.appendChild(wordPill(p.insert.on ? "Inserting here: stop" : "Insert here", p.insert.on ? "Go back to dropping the faded steps when something is made here" : "What is made now goes in at this step, and the faded steps after it are made again", h.insert, p.insert.on));
        head.appendChild(bar);
      }
      const listKind = p.kind === "history" || p.kind === "bodies" || p.kind === "sketches";
      if (p.fit) body.appendChild(fitHead(p.fit, h));
      const drawSections = () => {
      for (const sec of p.sections ?? []) {
          const box = document.createElement("div");
          box.style.cssText = `padding:${SPACE.tight} ${SPACE.row} ${SPACE.row}`;
          const h2 = document.createElement("div"); h2.textContent = sec.title; h2.style.cssText = `font-weight:${WEIGHT.strong};font-size:${TEXT_SIZE.note};padding-bottom:${SPACE.tight};color:${C.ink}`; box.appendChild(h2);
          for (const l of sec.lines) {
            const line = document.createElement("div");
            line.style.cssText = `display:flex;gap:${SPACE.row};font-size:${TEXT_SIZE.note};padding:${SPACE.hair} 0;user-select:text;-webkit-user-select:text`;
            const a = document.createElement("span"); a.textContent = l.label; a.style.cssText = `flex:0 0 38%;color:${C.faded}`;
            const b = document.createElement("span"); b.textContent = l.value; b.style.cssText = "flex:1";
            if (l.label) line.append(a, b); else { b.style.color = C.faded; line.append(b); }
            box.appendChild(line);
          }
          body.appendChild(box);
        }
      };
      if (!listKind) drawSections();
      if (p.note && (!lists || p.kind === "parameters")) { const note = document.createElement("div"); note.textContent = forDevice(p.note); note.style.cssText = `padding:0 ${SPACE.row} ${SPACE.close};font-size:${TEXT_SIZE.note};color:${C.faded}`; body.appendChild(note); }
      // the bar of the history (`in_1986`): it lies under the step the model is at; dragged up or down the list, the model goes to the step it is let over
      const bar = (): HTMLElement => {
        const b = document.createElement("div");
        barEl = b;
        b.title = "Drag up or down: the model goes to the step the bar is under";
        b.style.cssText = `height:${COARSE ? 28 : 10}px;margin:${SPACE.hair} ${SPACE.tight};display:flex;align-items:center;cursor:ns-resize;touch-action:none`;
        const line = document.createElement("div"); line.style.cssText = `flex:1;height:4px;border-radius:${halfOf(4)};background:${C.teal}`; b.appendChild(line);
        b.addEventListener("pointerdown", (e) => {
          e.preventDefault(); e.stopPropagation();
          let last = "";
          let at: { x: number; y: number } | null = null;
          const pick = (x: number, y: number) => {
            const hit = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest?.("[data-step],[data-before]") as HTMLElement | null;
            // (over a step's row: the model at that step. Over a sketch's row: just before the first step made from it, so the bar can be taken back up to the sketch, `in_1999`)
            const id = hit?.dataset.step, before = hit?.dataset.before;
            if (id && id !== last) { last = id; h.go(id); }
            else if (!id && before && `<${before}` !== last) { last = `<${before}`; h.go(before, true); }
            else if (!hit && last !== "^") { // (above the first row: the very beginning, before anything was drawn, `in_2001`)
              const first = (live ?? body).querySelector("[data-step],[data-before]") as HTMLElement | null; // (the list as it stands now: it is built again as the bar goes over the steps)
              if (first && y < first.getBoundingClientRect().top) { last = "^"; h.go("", "start"); }
            }
          };
          const move = (ev: PointerEvent) => { at = { x: ev.clientX, y: ev.clientY }; pick(at.x, at.y); };
          // held at the top or the bottom edge of a long list, the list scrolls on under the bar and the model follows the row that comes under it (`in_2689`, `change-rollback-bar-and-badge-in-a-long-list`: the rows past the edge could not be reached in one drag)
          const edge = setInterval(() => {
            const l = live;
            if (!at || !l) return;
            const r = l.getBoundingClientRect(), by = at.y > r.bottom - 24 ? 12 : at.y < r.top + 24 ? -12 : 0;
            if (!by) return;
            const was = l.scrollTop;
            l.scrollTop = was + by;
            if (l.scrollTop !== was) pick(at.x, Math.max(r.top + 2, Math.min(r.bottom - 2, at.y)));
          }, 50);
          const up = () => { clearInterval(edge); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
          try { b.setPointerCapture(e.pointerId); } catch { /* (no capture: the window listeners do it) */ } // (a finger on the bar stays on it while it moves over the rows, `touch-history-bar-not-draggable`)
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", up);
          window.addEventListener("pointercancel", up);
        });
        return b;
      };
      // the rows of each step that is made, top to bottom, with the rows that stand with it (its sketches above it, its figures, bodies and open numbers under it): where a dragged row may be let go is between two of these
      const blocks: { id: string; els: HTMLElement[] }[] = [];
      let block: { id: string; els: HTMLElement[] } | null = null;
      /**
       * A step's row is moved by pressing on it and dragging (`dec_feature_history_rows`, `in_2705`: "ordinary drag for reorder"). With a mouse or a pen the press must move `rowDragPx` first, so a click still
       * chooses the row and a double click still renames it; a finger presses and holds still for `longPressMs` first, so a swipe still scrolls the list. While it is held the rows that move are dimmed, a line
       * shows where they would land, and where they may not land the line is in the colour of a refusal with why under it, before the row is let go. Let go, the list is told (`h.move`); Escape, or the
       * list built again under the drag, gives it up. There is no key and no menu for it.
       */
      const dragRow = (row: HTMLElement, id: string): void => {
        row.addEventListener("pointerdown", (e) => {
          if (e.button !== 0 || dragOff || (e.target as HTMLElement | null)?.closest?.("input,[data-row-button]")) return;
          const I = settings.input, touch = e.pointerType === "touch";
          const x0 = e.clientX, y0 = e.clientY;
          let going = false, at = { x: x0, y: y0 };
          let target: { before: string | null; same: boolean } | null = null;
          let alone: string | null = null; // (why this row cannot be moved at all: said at the row itself)
          const dimmed: { el: HTMLElement; was: string }[] = [];
          const asked = new Map<string, RowMoveAsk>(); // (the model does not change while the row is held)
          const ask = (before: string | null): RowMoveAsk => { const k = before ?? ""; let a = asked.get(k); if (!a) { a = h.moveAsk(id, before); asked.set(k, a); } return a; };
          const line = document.createElement("div"), note = document.createElement("div");
          line.style.cssText = `position:fixed;display:none;height:${ROW_DRAG.line}px;border-radius:${halfOf(ROW_DRAG.line)};pointer-events:none;z-index:${LAYER.window}`;
          note.style.cssText = `position:fixed;display:none;box-sizing:border-box;padding:${ROW_DRAG.notePad};border:${lineOf(C.red)};border-radius:${RADIUS.small};background:${C.paper};color:${C.ink};font:${fontOf("note")};box-shadow:${SHADOW.knob};pointer-events:none;white-space:normal;z-index:${LAYER.window}`;
          const say = (why: string, y: number, box: DOMRect): void => {
            note.textContent = why;
            note.prepend(warnMark());
            Object.assign(note.style, { display: "block", left: `${box.left + 4}px`, maxWidth: `${Math.max(0, box.width - 8)}px`, top: `${y + ROW_DRAG.noteGap}px` });
            const tall = note.offsetHeight;
            if (y + ROW_DRAG.noteGap + tall > window.innerHeight) note.style.top = `${Math.max(0, y - ROW_DRAG.line - ROW_DRAG.noteGap - tall)}px`; // (no room under the line: over it)
          };
          const place = (): void => {
            const list = live;
            if (!list || !blocks.length) return;
            const box = list.getBoundingClientRect();
            if (alone !== null) { line.style.display = "none"; say(alone, row.getBoundingClientRect().bottom, box); return; }
            const spans = blocks.map((b) => ({ id: b.id, top: b.els[0]!.getBoundingClientRect().top, bottom: b.els[b.els.length - 1]!.getBoundingClientRect().bottom }));
            const k = spans.findIndex((q) => at.y < (q.top + q.bottom) / 2); // (over the upper half of a step's rows: before it; under the last: at the end)
            const before = k < 0 ? null : spans[k]!.id;
            const a = ask(before);
            target = { before, same: a.same };
            if (a.same) { line.style.display = "none"; note.style.display = "none"; return; }
            const y = Math.max(box.top, Math.min(box.bottom, k < 0 ? spans[spans.length - 1]!.bottom : spans[k]!.top));
            Object.assign(line.style, { display: "block", left: `${box.left + 4}px`, width: `${Math.max(0, box.width - 8)}px`, top: `${y - ROW_DRAG.line / 2}px`, background: a.why ? C.red : C.teal });
            if (a.why) say(a.why, y + ROW_DRAG.line / 2, box); else note.style.display = "none";
          };
          const begin = (): void => {
            going = true;
            const first = ask(id); // (let go on itself nothing moves: this asks only which steps go with it, or why it cannot be moved at all)
            alone = first.why;
            const moving = new Set(first.ids);
            for (const b of blocks) if (moving.has(b.id)) for (const q of b.els) { dimmed.push({ el: q, was: q.style.opacity }); q.style.opacity = ROW_DRAG.opacity; }
            row.style.cursor = "grabbing";
            el.append(line, note);
            try { row.setPointerCapture(e.pointerId); } catch { /* (no capture: the window listeners do it) */ }
            place();
          };
          const hold = touch ? setTimeout(() => { if (!going) begin(); }, I.longPressMs) : null;
          // held at the top or the bottom edge of a long list, the list scrolls on under the row and the line follows (as the bar of the history does)
          const edge = setInterval(() => {
            const l = live;
            if (!going || !l) return;
            const r = l.getBoundingClientRect(), by = at.y > r.bottom - I.rowDragEdgePx ? I.rowDragScrollPx : at.y < r.top + I.rowDragEdgePx ? -I.rowDragScrollPx : 0;
            if (!by) return;
            const was = l.scrollTop;
            l.scrollTop = was + by;
            if (l.scrollTop !== was) place();
          }, I.rowDragScrollMs);
          const swallowClick = (): void => { // (the click that follows a drag is not a choice of the row)
            const stop = (ev: Event): void => { ev.stopPropagation(); ev.preventDefault(); };
            window.addEventListener("click", stop, { capture: true, once: true });
            setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 0);
          };
          const move = (ev: PointerEvent): void => {
            if (ev.pointerId !== e.pointerId) return;
            at = { x: ev.clientX, y: ev.clientY };
            if (!going) {
              const far = Math.hypot(at.x - x0, at.y - y0);
              if (touch) { if (far > I.touchSlopPx) end(); return; } // (a finger that moves before the hold is up is scrolling the list)
              if (far < I.rowDragPx) return;
              begin();
              return;
            }
            ev.preventDefault();
            place();
          };
          const up = (ev: PointerEvent): void => {
            if (ev.pointerId !== e.pointerId) return;
            const was = going, t = target, lone = alone;
            end();
            if (!was) return;
            swallowClick();
            if (lone !== null) h.move(id, null); // (it cannot be moved at all: why is said on the message line too)
            else if (t && !t.same) h.move(id, t.before); // (a place it may not go to is told as well: the refusal is said, nothing is moved)
          };
          const cancel = (ev: PointerEvent): void => { if (ev.pointerId === e.pointerId) end(); };
          const key = (ev: KeyboardEvent): void => {
            if (!going || ev.key !== "Escape") return;
            ev.stopPropagation(); ev.preventDefault();
            end();
            window.addEventListener("pointerup", swallowClick, { once: true }); // (the button is still down: letting it go is not a click on the row)
          };
          const noScroll = (ev: Event): void => { if (going) ev.preventDefault(); }; // (a finger that drags a row does not scroll the list, and its long press opens no menu of the browser's)
          function end(): void {
            if (hold !== null) clearTimeout(hold);
            clearInterval(edge);
            window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel); window.removeEventListener("keydown", key, true);
            row.removeEventListener("touchmove", noScroll); row.removeEventListener("contextmenu", noScroll);
            for (const d of dimmed) d.el.style.opacity = d.was;
            row.style.cursor = "pointer";
            line.remove(); note.remove();
            try { row.releasePointerCapture(e.pointerId); } catch { /* (it was not held) */ }
            going = false;
            dragOff = null;
          }
          dragOff = end;
          window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", cancel); window.addEventListener("keydown", key, true);
          row.addEventListener("touchmove", noScroll, { passive: false }); row.addEventListener("contextmenu", noScroll);
        });
      };
      let lastStep = "";
      let waiting: HTMLElement[] = []; // (the sketch rows that stand before the next step's row)
      let barPut = p.kind !== "history" || !p.rows.some((r) => !r.child && !r.pickId);
      for (const r of p.rows) {
        if (!barPut && r.future) { body.appendChild(bar()); barPut = true; }
        if (r.heading) body.appendChild(sectionTitle(r.heading));
        const row = document.createElement("div");
        const isBody = r.hidden !== undefined && !r.body; // (a step's row that is also its one body is the step's row, `in_2029`) // (a body's row looks and works the same in every list, `in_1993`)
        if (p.kind === "history" && r.future && r.id.startsWith("later:")) { if (lastStep) row.dataset.step = lastStep; } // (a body to come: the bar over it is the bar over its step)
        else if (p.kind === "history" && !r.child && !r.pickId && !isBody && !r.id.startsWith("sk:")) { row.dataset.step = r.id; row.dataset.stepKind = r.label.split(" ")[0]!.toLowerCase(); lastStep = r.id; for (const w of waiting) w.dataset.before = r.id; if (r.future) block = null; else { block = { id: r.id, els: [...waiting, row] }; blocks.push(block); } waiting = []; }
        else if (p.kind === "history" && (r.pickId?.startsWith("sk:") || (r.future && r.id.startsWith("sk:")))) { waiting.push(row); block = null; }
        else if (p.kind === "history" && block && !r.future) block.els.push(row); // (what stands under a step's row goes with it: its figures, the bodies it made)
        if (!r.future) row.dataset.hl = r.pickId ?? r.body ?? r.id;
        row.style.cssText = `display:flex;align-items:center;gap:${SPACE.close};box-sizing:border-box;${WINDOW_ROW};cursor:${p.kind === "bodies" || p.kind === "groups" || p.kind === "history" || p.kind === "sketches" || p.kind === "constraints" ? "pointer" : "default"};background:${r.active || r.current || r.made ? ROW_LIT : ""};${r.made && !r.active ? `box-shadow:${MADE_MARK};` : ""}opacity:${r.future ? ".45" : "1"}`;
        if (r.made) { madeRow = row; madeId = r.id; }
        if (listKind && !(r.active || r.current || r.made)) { row.addEventListener("pointerenter", () => (row.style.background = ROW_HOVER)); row.addEventListener("pointerleave", () => (row.style.background = "")); } // (as a row of the ⋯ list is, `in_2000`)
        if (p.kind === "bodies" && r.hidden !== undefined && !r.id.startsWith("sk:")) row.dataset.guidePart = "bodyRow";
        if (r.id.startsWith("sk:")) row.dataset.guidePart = "sketchRow"; // (the guide points at it on a finger: the row is tapped before its icons show)
        const label = document.createElement("span");
        label.textContent = r.label;
        label.style.flex = "1";
        if (r.detail && listKind && !r.child) row.title = r.detail; // (a row of the History list is its name and its icons, always the same height: what else there is to say is on the pointer, `in_2011`)
        else if (r.detail) { label.textContent = ""; const a = document.createElement("div"); a.textContent = r.label; const d = document.createElement("div"); d.textContent = r.detail; d.style.cssText = `font-size:${TEXT_SIZE.small};color:${C.faded};font-weight:${WEIGHT.plain}`; label.append(a, d); }
        if (r.error) { label.style.color = C.red; row.title = r.error; label.textContent = `${r.label} ✕`; } // a step that could not be made: red, the reason on hover
        else if (r.unsure) label.append(" ", badge("amber", { text: "?", css: "vertical-align:middle" })); // (made, but which face or edge it means is not sure: an amber badge, the name stays in ink to be read on the light theme; the reason is put on the pointer below)
        if (r.suppressed) { label.style.textDecoration = SUPPRESSED_LOOK.decoration; label.style.opacity = SUPPRESSED_LOOK.opacity; } // (`dec_feature_history_rows`: it stays in the list, drawn dimmed and struck)
        row.appendChild(label);
        if (r.rename) { // (a body or a sketch: a double click on its name puts a box there to type another; Enter keeps it, Escape leaves it, an empty name gives the number back, `in_1994`)
          label.title = p.kind === "fits" ? "Click to rename" : COARSE ? "Double tap to rename" : "Double click to rename";
          label.addEventListener(p.kind === "fits" ? "click" : "dblclick", (e) => { // (a clearance or its group is renamed by one click on the name, as the project is, `dec_clearance_tool`)
            if (label.querySelector("input")) return;
            e.stopPropagation();
            const input = document.createElement("input");
            input.type = "text"; input.value = r.label.split(" · ")[0]!; plainField(input, "name");
            input.style.cssText = fieldCss({ edge: C.teal }, `width:100%;padding:${PAD.label};border-radius:${RADIUS.small};font:${fontOf("body")}`);
            let done = false;
            const began = input.value, was = Array.from(label.childNodes); // (put back as it stood, the "?" badge with it)
            const keep = () => { if (done) return; done = true; label.replaceChildren(...was); if (input.value.trim() !== began.trim()) h.rename(r.rename!, input.value); /* (left as it was, nothing is renamed: Enter on the untouched name put a rename of the thing to its own name in the undo list, `in_2689`, `change-no-reorder-suppress-or-row-menu`. The row says its old name until the list is built again with the new one: a name that is refused is not shown, `history-8`) */ };
            input.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter") keep(); else if (ev.key === "Escape") { done = true; label.replaceChildren(...was); } });
            input.addEventListener("blur", keep);
            input.addEventListener("click", (ev) => ev.stopPropagation());
            input.addEventListener("pointerdown", (ev) => ev.stopPropagation());
            label.replaceChildren(input);
            input.focus(); input.select();
          });
        }
        if (r.param) {
          label.textContent = "";
          const nm = document.createElement("div"); nm.textContent = r.param.name; nm.style.fontWeight = WEIGHT.strong;
          /* (a parameter is a bare number: the list does not know whether a length or an angle will follow it, and its value is said in full so that a formula can be checked by eye; it does not follow the Decimals choice) */ const val = document.createElement("div"); val.textContent = r.param.value === null ? "no value" : `= ${Math.round(r.param.value * 1e6) / 1e6}`; val.style.cssText = `font-size:${TEXT_SIZE.small};color:${r.error ? C.red : C.faded}`;
          if (r.detail) val.textContent += ` · ${r.detail}`;
          label.append(nm, val);
          const input = document.createElement("input");
          input.type = "text"; input.value = r.param.expr; plainField(input, "text"); input.title = r.error ?? "the number, or a formula of other parameters";
          dressBox(input, 106, "flex:none"); // (wider than a step's number: a formula stands here)
          const commit = () => { const t = input.value.trim(); if (t && t !== r.param!.expr) h.param(r.param!.name, t); };
          input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { commit(); input.blur(); } });
          input.addEventListener("change", commit);
          input.addEventListener("click", (e) => e.stopPropagation());
          row.appendChild(input);
        }
        // the icons of a row of the History list stand in three places that never change, an eye, a pencil and a cross, so they line up down the list; a row that has not got one leaves its place empty.
        // They are there to press on the row that is chosen (or open, or under the pointer); on the others only what says something stays (a closed eye, a pencil that is on) (`in_2005`)
        const places: ({ b: HTMLElement; always: boolean } | null)[] = Array.from({ length: ROW_ICONS.places }, () => null);
        const put = (place: 0 | 1 | 2 | 3, b: HTMLElement, always = false): void => { if (listKind && !r.child) places[place] = { b, always }; else row.appendChild(b); };
        const flush = (): void => {
          if (!listKind || r.child) return;
          const lit = r.active || !!r.current || !!r.open || !!r.made; // (the row of the step that made the selected face has its pencil showing, `dec_feature_face_to_step`)
          const shown = (on: boolean) => { for (const q of places) if (q && !q.always) q.b.style.visibility = on ? "" : "hidden"; /* ("", not "visible": a list folded under another window is hidden as a whole, and "visible" showed its row's icons through it, `advanced-12`) */ };
          const icons = document.createElement("span"); // (the places stand together, with no gap between them: the row's gap is only before the first, `ROW_ICONS`)
          icons.style.cssText = "display:inline-flex;align-items:center;flex:none";
          for (const q of places) { if (q) { q.b.style.minWidth = `${ROW_ICONS.width}px`; q.b.style.flex = "none"; icons.appendChild(q.b); } else { const gap = document.createElement("span"); gap.style.cssText = `display:inline-block;min-width:${ROW_ICONS.width}px;height:${ROW_ICONS.height}px;flex:none`; icons.appendChild(gap); } }
          row.appendChild(icons);
          shown(lit);
          if (!lit) { row.addEventListener("pointerenter", () => shown(true)); row.addEventListener("pointerleave", () => shown(false)); }
        };
        if (r.hidden !== undefined) { label.style.opacity = r.hidden ? ".45" : "1"; const b = btn(iconSvg(r.hidden ? "eyeOff" : "eye"), r.hidden ? "Hidden: show this body" : "Shown: hide this body", () => h.row(r.body ?? r.id, "hide")); if (p.kind === "bodies") b.dataset.guidePart = "bodyEye"; put(0, b, r.hidden); }
        if (r.sketch !== undefined) { const b = btn(iconSvg(r.sketch ? "eye" : "eyeOff"), r.sketch ? "Shown: put the sketch away" : r.id.startsWith("sk:") ? "Hidden: show this sketch" : "Hidden: show the sketch this extrusion was made from", () => h.row(r.id, "sketch")); b.dataset.guidePart = "sketchEye"; put(0, b); } // (an eye, as a body has; the pencil is for editing, `in_1987`)
        if (r.link) { const b = btn(iconSvg(r.linked ? "link" : "unlink"), r.linked ? "Linked: edits of the body or the sketch inform each other. Click to unlink" : "Not linked: the sketch and the body are independent. Click to link", () => h.row(r.linkStep ?? r.id, "link")); b.dataset.guidePart = "link"; if (r.linked) setSquare(b, "lit"); b.style.flex = "none"; row.appendChild(b); /* (before the row's icons, not in the pencil's place: the step's own pencil was put over it, `in_3189`) */ }
        if (r.draw !== undefined) { const b = btn(iconSvg("pencil"), r.draw ? "This sketch is open: what is drawn belongs to it (Exit sketch closes it)" : "Edit this sketch: the view goes to its plane and what is drawn belongs to it", () => h.row(r.id, "edit")); if (r.draw) setSquare(b, "lit"); else b.dataset.guidePart = "sketchEdit"; put(1, b, r.draw); }
        if (r.numbers) { const nb = btn(iconSvg("pencil"), r.pencil ?? "Change the numbers of the step that made this body", () => h.row(r.body ?? r.id, "edit")); nb.dataset.guidePart = "numbers"; put(1, nb); }
        if (r.edit) put(1, btn(iconSvg("linear"), "Change the numbers of this repeat", () => h.row(r.id, "edit")));
        if (r.reopen && !r.fields?.length) { const b = btn(iconSvg("pencil"), r.reopen, () => h.edit(r.id)); b.dataset.guidePart = "numbers"; put(1, b); } // (a Subtract or an Intersect: its bubbles again, `in_2705`)
        if (r.fields?.length) { const b = btn(iconSvg("pencil"), r.open ? "Close the numbers of this step" : "Change the numbers of this step", () => h.edit(r.id)); b.dataset.guidePart = "numbers"; if (r.open) setSquare(b, "lit"); put(1, b, r.open); }
        // the suppress icon (`dec_feature_history_rows`, `in_2704`): beside the pencil and the bin, shown as they are (on the row under the pointer or chosen); on a suppressed step it stays in view and lit, as a closed eye does, since it is what puts the step back
        if (r.suppress) { const b = btn(iconSvg("suppress"), r.suppressed ? SUPPRESS_WORDS.off : SUPPRESS_WORDS.on, () => h.row(r.id, "suppress")); b.dataset.guidePart = "suppress"; if (r.suppressed) setSquare(b, "lit"); put(2, b, !!r.suppressed); }
        if (r.removable) put(r.suppress || !listKind ? 3 : 2, btn(iconSvg(listKind || p.kind === "fits" ? "trash" : "cross"), p.kind === "constraints" ? "Take this constraint away" : p.kind === "fits" ? "Delete" : p.kind === "parameters" ? "Take this parameter away (refused while something uses it)" : p.kind === "groups" ? "Break this group (what is inside it stays grouped)" : p.kind === "bodies" || (r.hidden !== undefined && !r.id.startsWith("sk:") && !r.fields) ? "Delete this body (with the steps that made it; the sketches stay)" : r.id.startsWith("sk:") ? "Delete this sketch and what is drawn in it" : "Take this step out", () => h.row(r.id, "remove")));
        if (r.doctor) { const b = btn(iconSvg("restore"), "Restore the curves of this coarse mesh", () => h.row(r.id, "doctor")); b.style.flex = "none"; row.appendChild(b); }
        if (r.repick) { const b = wordPill("Pick again", r.repick, () => h.row(r.id, "repick")); b.style.flex = "none"; b.dataset.rowButton = "1"; row.appendChild(b); } // (a step that is broken, left out or unsure: its edges or face are chosen anew, `interaction/repick.ts`)
        if (r.unisolate) { const b = exitIsolationButton(() => h.row(r.body ?? r.id, "unisolate"), "row"); row.appendChild(b); } // (before the row's icons, `in_3093`)
        flush();
        if (p.kind === "bodies" || p.kind === "groups" || isBody) row.addEventListener("click", (ev) => h.row(r.id, "select", ev.shiftKey || ev.ctrlKey || ev.metaKey)); // (Shift or Ctrl on a body's row adds it to the selection, as in the view: each click replaced it, `in_2689`, `multi-bodies-list-no-multi-select`)
        if (p.kind === "parameters") row.style.cursor = "default";
        if (p.kind === "constraints" || (p.kind === "fits" && !r.param)) row.addEventListener("click", () => h.row(r.id, "select"));
        if (r.child) { row.style.marginLeft = SPACE.wide; row.style.padding = `${SPACE.tight} ${SPACE.row}`; row.style.fontSize = TEXT_SIZE.note; row.title = r.child === "pick" ? "Select this sketch and show it" : "Select"; row.addEventListener("click", () => h.row(r.pickId ?? r.id, r.child!)); }
        else if ((p.kind === "history" || p.kind === "sketches") && r.pickId) { row.title = "Select what is drawn in this sketch"; row.addEventListener("click", () => h.row(r.pickId!, "pick")); } // (a sketch's own row, `dec_normal_cad_sketches` stage 7)
        else if (p.kind === "history" && !isBody) { row.title = r.future ? "A step that comes after: go to it" : r.made ? "The step that made the face or edge selected. Click to choose this step" : "Choose this step: what it is about is lit"; row.addEventListener("click", () => (r.future ? h.go(row.dataset.step ?? r.id) : h.row(r.id, "select"))); } // (a step's row is chosen, and what it is about is lit; the bar and the pencil are what go to it, `in_2007`)
        if (p.kind === "history" && r.move && row.dataset.step === r.id) { row.title = `${row.title ? `${row.title}. ` : ""}${COARSE ? REORDER_WORDS.rowTouch : REORDER_WORDS.row}`; dragRow(row, r.id); } // (a step's row is dragged to another place, `dec_feature_history_rows`, `in_2705`)
        if (r.suppressed) { row.title = SUPPRESS_WORDS.row; label.title = SUPPRESS_WORDS.row; } // (what the pointer says on a suppressed step, over the words for choosing and renaming)
        if (r.error) { row.title = r.error; label.title = r.error; } // (why it could not be made stays what the pointer says, on the row and on its name: the words for choosing and for renaming were put over it, `in_2689`, `change-broken-step-gives-no-reason-and-no-repair`)
        if (r.unsure) { row.title = r.unsure; label.title = r.unsure; }
        if (r.current) label.style.fontWeight = WEIGHT.strong;
        if (r.flash) seen = row;
        if (r.flash) { (row as { animate?: HTMLElement["animate"] }).animate?.([{ background: C.teal }, { background: r.active || r.current ? C.tealSelected : "transparent" }], { duration: 800, easing: "ease-out" }); (row as { scrollIntoView?: HTMLElement["scrollIntoView"] }).scrollIntoView?.({ block: "nearest" }); } // (its thing was just changed, `in_2014`)
        body.appendChild(row);
        if (r.open && r.fields) {
          const box = document.createElement("div");
          box.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.tight};padding:${SPACE.hair} ${SPACE.row} ${SPACE.row} ${SPACE.wide}`;
          for (const f of r.fields) {
            const line = document.createElement("label");
            line.style.cssText = `display:flex;align-items:center;gap:${SPACE.row};font-size:${TEXT_SIZE.note}`;
            const name = document.createElement("span"); name.textContent = f.label; name.style.flex = "1";
            const input = document.createElement("input");
            input.type = "text"; input.value = f.expr ?? String(f.value); plainField(input, "text"); input.title = f.expr ? `a formula: now ${f.value}` : "a number, or a name or formula of parameters";
            dressBox(input, CONTROL.numberBox, "flex:none");
            // (Enter applies and puts the keyboard away, `in_3017`: it is given once, as entered. The box losing the keyboard right after fired `change` and gave the same number a second time)
            let entered = false;
            const commit = (byEnter = false): boolean => { const t = input.value.trim(); if (entered || t === "" || t === (f.expr ?? String(f.value))) return false; entered = byEnter; if (/^-?(\d+\.?\d*|\.\d+)$/.test(t)) h.set(r.id, f.key, Number(t), byEnter); else h.link(r.id, f.key, t, byEnter); return true; };
            input.addEventListener("input", () => { entered = false; });
            input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { entered = false; const sent = commit(true); input.blur(); if (!sent) h.edit(r.id); /* (nothing to change: Enter still closes the numbers, as the pencil pressed again does, and a model shown at that step goes back to the end) */ } else if (e.key === "Escape") { input.value = f.expr ?? String(f.value); h.edit(r.id); } /* (Esc in the box gives the numbers up, as the pencil pressed again does: the box has the keys now, `in_2689`) */ });
            input.addEventListener("change", () => commit());
            input.addEventListener("click", (e) => e.stopPropagation());
            input.dataset.stepField = fieldName(r.id, f.key);
            if (typing && typing.field === input.dataset.stepField) { input.value = typing.text; keptBox = input; }
            if (!typeIn && r.id !== openWas) typeIn = input; // (the numbers were just opened: what is typed next is for them, `in_2689`)
            line.append(name, input);
            box.appendChild(line);
          }
          body.appendChild(box);
          if (block?.id === r.id) block.els.push(box); // (the open numbers of a step stand with its row)
        }
      }
      if (!barPut) body.appendChild(bar());
      if (listKind) drawSections();
      if (p.kind === "parameters") {
        const add = document.createElement("div");
        add.style.cssText = `display:flex;gap:${SPACE.tight};padding:${SPACE.close} ${SPACE.row} ${SPACE.tight};align-items:center`;
        const mk = (ph: string, extra: string, kind: "name" | "text" = "text") => { const i = document.createElement("input"); i.type = "text"; i.placeholder = ph; plainField(i, kind); /* (a parameter's name: the phone's keyboard; its value or formula: the keypad with abc, `in_2817`) */ dressBox(i, CONTROL.numberBox, extra); i.addEventListener("keydown", (e) => { e.stopPropagation(); }); return i; };
        const nm = mk("name", "flex:none;text-align:left", "name"), ex = mk("value or formula", "flex:1;min-width:0"); // (the value takes what the row has left, so its words are read)
        const go = () => { const n = nm.value.trim(), x = ex.value.trim(); if (n && x) { h.param(n, x); } };
        ex.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
        add.append(nm, ex, btn("+", "Add this parameter", go));
        body.appendChild(add);
      }
      if (!p.rows.length && p.kind !== "parameters" && p.kind !== "fits" && !p.sections) { const none = document.createElement("div"); none.textContent = ({ history: "No history", sketches: "No sketches", bodies: "No bodies", groups: "No groups", constraints: "No constraints" } as Record<string, string>)[p.kind] ?? "Nothing here"; none.style.cssText = `padding:${PAD.field};opacity:.5`; body.appendChild(none); }
      el.style.display = "flex";
      el.dataset.slotTitle = p.title; // (the bar it folds to, when another window opens over it, `in_2673`)
      if (wasShut) slot.take("list", el, h.close); // (out of its icon, `in_2000`)
      // the list stands where it stood before it was built again; opened, the History shows the bar and the newest steps above it, not its top with the newest cut off below the edge (`in_2689`, `sw-history-panel-fold-and-scroll-reset`, `multi-history-hides-newest-and-has-no-mates`)
      const bar0 = barEl as HTMLElement | null;
      body.scrollTop = wasShut && p.kind === "history" && bar0 ? Math.max(0, bar0.offsetTop - body.offsetTop + bar0.offsetHeight + 8 - body.clientHeight) : top;
      (seen as { scrollIntoView?: HTMLElement["scrollIntoView"] } | null)?.scrollIntoView?.({ block: "nearest" }); // (the row whose thing was just changed, `in_2014`: now that it is in the list)
      // the row of the step that made the face or edge just selected is brought into view, once for each such row: not again at every rebuild, or the list could not be scrolled away from it (`dec_feature_face_to_step`)
      if (madeRow && madeId !== madeWas) (madeRow as { scrollIntoView?: HTMLElement["scrollIntoView"] }).scrollIntoView?.({ block: "nearest" });
      madeWas = madeId;
      more();
      // the numbers of a step, just opened in the list: its first box takes what is typed (`in_2689`, `change-broken-step-gives-no-reason-and-no-repair`: the box of a round whose edge is gone did not take the keys, they went to the page)
      const box0 = typeIn as HTMLInputElement | null;
      const kept = keptBox as HTMLInputElement | null;
      if (box0) { box0.focus(); box0.select(); }
      else if (kept && typing) { kept.focus(); kept.setSelectionRange?.(typing.from, typing.to); }
      openWas = p.rows.find((r) => r.open && r.fields?.length)?.id ?? "";
    },
  };
}
