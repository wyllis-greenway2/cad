// The list card opened from the ⋯ menu (`in_132`): the bodies with their names, or the history of steps. It displays what the interaction layer says and reports which row was chosen.
import { iconSvg } from "./icons.ts";
import { slot, slotHeader, SLOT } from "./slot.ts";
import { COARSE, windowFrame, WINDOW, WINDOW_ROW, ROW_HOVER, ROW_LIT, ICON_AT, ROW_ICONS, SUPPRESSED_LOOK, growFrom, shrinkInto, stay, windowScroll } from "./look.ts";
import { SUPPRESS_WORDS } from "../interaction/suppress.ts";
import { C, V, LAYER, RADIUS, SPACE, TEXT_SIZE, WEIGHT, fontOf, halfOf, lineOf } from "../shared/style.ts";

export interface PanelData { kind: string; title: string; rows: { /** what the pencil of a row says on the pointer, when it is not about a step's numbers */ pencil?: string; /** a suppressed step (`dec_feature_history_rows`): its name is dimmed and struck through */ suppressed?: boolean; /** the row has the suppress icon */ suppress?: boolean; /** a step's row: it made the one face or edge selected in the view (`dec_feature_face_to_step`): lit with a mark on its left, and brought into view */ made?: boolean; /** its thing was just changed: it flashes once */ flash?: boolean; /** a step that is also the one body it made (`in_2029`): the body */ body?: string; pickId?: string; child?: "select" | "sketch" | "pick"; detail?: string; param?: { name: string; expr: string; value: number | null }; id: string; label: string; active: boolean; removable: boolean; edit?: boolean; error?: string; sketch?: boolean; draw?: boolean; numbers?: boolean; rename?: string; hidden?: boolean; future?: boolean; current?: boolean; fields?: { key: string; label: string; value: number; expr?: string }[]; open?: boolean }[]; note?: string; actions?: { id: string; label: string; title: string }[]; tabs?: { id: string; label: string; on: boolean }[]; insert?: { on: boolean }; sections?: { title: string; lines: { label: string; value: string }[] }[] }
export interface PanelHandlers { row(id: string, act: "select" | "remove" | "sketch" | "edit" | "hide" | "pick" | "suppress", /** with Shift, Ctrl or Cmd: add to the selection */ add?: boolean): void; action(id: string): void; go(id: string, /** to just before the step is made; or to the very beginning */ before?: boolean | "start"): void; tab(id: string): void; insert(): void; edit(id: string): void; set(id: string, key: string, value: number): void; link(id: string, key: string, expr: string): void; param(name: string, expr: string): void; rename(id: string, name: string): void; unparam(name: string): void; undo(): void; redo(): void; close(): void }

export function createPanel(host: HTMLElement, h: PanelHandlers) {
  const el = document.createElement("div");
  el.style.cssText = `position:fixed;left:${SLOT.left}px;top:${SLOT.top}px;display:none;width:${SLOT.width}px;max-width:calc(100vw - ${2 * SLOT.left}px);max-height:${SLOT.maxHeight};` + WINDOW + `;z-index:${LAYER.window};user-select:none;-webkit-user-select:none`; // (every window on the left is this one, `in_2074`)
  host.appendChild(el);
  let sig = "";
  let madeWas = ""; // (the row last brought into view as the step that made the selected face or edge)
  /** The mark of a row that is shown as the maker of the selection, not chosen: a line down its left edge (`dec_feature_face_to_step`). */
  const MADE_MARK = `inset 3px 0 0 ${C.teal}`;
  let shut = true, wasList = false;
  // (`in_2689`, `sw-history-panel-fold-and-scroll-reset`: the list is built again whenever what it says changes; the body that scrolls now, the list it was built for and the step whose numbers were open are kept, so the new one stands where the old one stood)
  let live: HTMLElement | null = null, kindWas = "", openWas = "";
  const btn = (text: string, title: string, on: () => void): HTMLElement => {
    const b = document.createElement("div");
    b.innerHTML = text;
    b.title = title;
    b.style.cssText = `display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;border-radius:${RADIUS.row};cursor:pointer`;
    b.addEventListener("pointerenter", () => (b.style.background = ROW_HOVER));
    b.addEventListener("pointerleave", () => (b.style.background = ""));
    b.addEventListener("click", (e) => { e.stopPropagation(); on(); });
    return b;
  };
  return {
    update(p: PanelData | null) {
      if (!p) { // (the History list goes back into its icon, `in_2002`)
        if (!shut) { shut = true; sig = ""; openWas = ""; madeWas = ""; slot.leave("list"); if (wasList) shrinkInto(el, "left", () => { if (shut) el.style.display = "none"; }); else el.style.display = "none"; }
        return;
      }
      const wasShut = shut;
      if (shut) { shut = false; stay(el); }
      const now = JSON.stringify(p);
      if (now === sig) return;
      sig = now;
      const top = !wasShut && live && kindWas === p.kind ? live.scrollTop : 0; // (a row clicked far down the list stays under the pointer: the list jumped back to its top, `in_2689`)
      const { head, body } = windowFrame(el); // (a header that stays and a body that scrolls under it, `in_2123`: the cross and the tabs do not scroll over the rows)
      live = body; kindWas = p.kind;
      // there is more below what is seen (`in_2689`, `sw-history-panel-fold-and-scroll-reset`): the bottom of the list fades out, since the thin scroll bar alone did not say so
      const fade = document.createElement("div");
      fade.style.cssText = `position:absolute;left:4px;right:14px;bottom:4px;height:22px;border-radius:0 0 ${RADIUS.tag} ${RADIUS.tag};background:linear-gradient(${C.paperClear},${C.paper});pointer-events:none;display:none`;
      el.appendChild(fade);
      const more = (): void => { fade.style.display = body.scrollHeight - body.scrollTop - body.clientHeight > 2 ? "block" : "none"; };
      body.addEventListener("scroll", more);
      let barEl: HTMLElement | null = null, seen: HTMLElement | null = null, madeRow: HTMLElement | null = null, madeId = "", typeIn: HTMLInputElement | null = null;
      const lists = p.kind === "history" || p.kind === "bodies" || p.kind === "sketches"; // (the History list has its three buttons at the top and nothing else: no title, no undo and redo, no cross; its icon closes it, `in_1988`)
      // the History list keeps one width, with room kept for its scroll bar, and has no words above its rows (`in_1991`): it stood wider and narrower as a line of words came and went and as the scroll bar showed
      el.style.width = `${SLOT.width}px`;
      // the History list stands where its icon stood (`in_2000`): the icon is its corner and its cross, and its three buttons are beside it. The other lists (opened from ⋯) stand in the same place with a title there instead (`in_2074`).
      Object.assign(el.style, { left: `${SLOT.left}px`, top: `${SLOT.top}px`, maxHeight: SLOT.maxHeight });
      el.style.boxSizing = "border-box";
      wasList = lists;
      if (!lists) head.appendChild(slotHeader(p.title)); // (the corner's cross closes it)
      if (p.tabs?.length) {
        const bar = document.createElement("div");
        bar.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.tight};align-items:center;box-sizing:border-box;min-height:${ICON_AT.size - 2}px;padding:0 4px 4px ${lists ? ICON_AT.size + 2 : 4}px`;
        for (const t of p.tabs) { const b = btn(t.label, ({ history: "Every step, with the sketches and the bodies it is made of", sketches: "Only the sketches", bodies: "Only the bodies" } as Record<string, string>)[t.id] ?? "" /* (they had no words on the pointer, `in_2689`, `onshape-history-names-duplicate-and-cut-called-extrude`) */, () => { if (!t.on) h.tab(t.id); }); b.dataset.guidePart = `tab:${t.id}`; b.style.cssText += `;flex:1 0 auto;height:32px;padding:0 8px;${t.on ? `background:${ROW_LIT};font-weight:${WEIGHT.strong}` : ""}`; if (t.on) b.onpointerleave = () => (b.style.background = ROW_LIT); bar.appendChild(b); }
        head.appendChild(bar);
      }
      if (p.actions?.length) {
        const bar = document.createElement("div");
        bar.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.tight};padding:0 4px 6px`;
        for (const a of p.actions) { const b = btn(a.label, a.title, () => h.action(a.id)); b.style.cssText += `;padding:0 8px;font-size:${TEXT_SIZE.note};border:${lineOf(C.line)}`; bar.appendChild(b); }
        head.appendChild(bar);
      }
      if (p.insert) {
        const bar = document.createElement("div");
        bar.style.cssText = `display:flex;gap:${SPACE.tight};padding:0 4px 6px`;
        const b = btn(p.insert.on ? "Inserting here: stop" : "Insert here", p.insert.on ? "Go back to dropping the faded steps when something is made here" : "What is made now goes in at this step, and the faded steps after it are made again", h.insert);
        b.style.cssText += `;padding:0 8px;font-size:${TEXT_SIZE.note};border:${lineOf(C.line)};${p.insert.on ? `background:${C.rowLit};font-weight:${WEIGHT.strong}` : ""}`;
        bar.appendChild(b);
        head.appendChild(bar);
      }
      const listKind = p.kind === "history" || p.kind === "bodies" || p.kind === "sketches";
      const drawSections = () => {
      for (const sec of p.sections ?? []) {
          const box = document.createElement("div");
          box.style.cssText = "padding:4px 8px 8px";
          const h2 = document.createElement("div"); h2.textContent = sec.title; h2.style.cssText = `font-weight:${WEIGHT.strong};font-size:${TEXT_SIZE.note};padding-bottom:3px;color:${C.ink}`; box.appendChild(h2);
          for (const l of sec.lines) {
            const line = document.createElement("div");
            line.style.cssText = `display:flex;gap:${SPACE.row};font-size:${TEXT_SIZE.note};padding:1px 0;user-select:text;-webkit-user-select:text`;
            const a = document.createElement("span"); a.textContent = l.label; a.style.cssText = `flex:0 0 38%;color:${C.textMuted}`;
            const b = document.createElement("span"); b.textContent = l.value; b.style.cssText = "flex:1";
            if (l.label) line.append(a, b); else { b.style.color = C.textMuted; line.append(b); }
            box.appendChild(line);
          }
          body.appendChild(box);
        }
      };
      if (!listKind) drawSections();
      if (p.note && !lists) { const note = document.createElement("div"); note.textContent = p.note; note.style.cssText = `padding:0 8px 6px;font-size:${TEXT_SIZE.note};color:${C.textMuted}`; body.appendChild(note); }
      // the bar of the history (`in_1986`): it lies under the step the model is at; dragged up or down the list, the model goes to the step it is let over
      const bar = (): HTMLElement => {
        const b = document.createElement("div");
        barEl = b;
        b.title = "Drag up or down: the model goes to the step the bar is under";
        b.style.cssText = `height:${COARSE ? 28 : 10}px;margin:1px 4px;display:flex;align-items:center;cursor:ns-resize;touch-action:none`;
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
      let lastStep = "";
      let waiting: HTMLElement[] = []; // (the sketch rows that stand before the next step's row)
      let barPut = p.kind !== "history" || !p.rows.some((r) => !r.child && !r.pickId);
      for (const r of p.rows) {
        if (!barPut && r.future) { body.appendChild(bar()); barPut = true; }
        const row = document.createElement("div");
        const isBody = r.hidden !== undefined && !r.body; // (a step's row that is also its one body is the step's row, `in_2029`) // (a body's row looks and works the same in every list, `in_1993`)
        if (p.kind === "history" && r.future && r.id.startsWith("later:")) { if (lastStep) row.dataset.step = lastStep; } // (a body to come: the bar over it is the bar over its step)
        else if (p.kind === "history" && !r.child && !r.pickId && !isBody && !r.id.startsWith("sk:")) { row.dataset.step = r.id; lastStep = r.id; for (const w of waiting) w.dataset.before = r.id; waiting = []; }
        else if (p.kind === "history" && (r.pickId?.startsWith("sk:") || (r.future && r.id.startsWith("sk:")))) waiting.push(row);
        row.style.cssText = `display:flex;align-items:center;gap:${SPACE.close};box-sizing:border-box;${WINDOW_ROW};cursor:${p.kind === "bodies" || p.kind === "groups" || p.kind === "history" || p.kind === "sketches" || p.kind === "constraints" ? "pointer" : "default"};background:${r.active || r.current || r.made ? ROW_LIT : ""};${r.made && !r.active ? `box-shadow:${MADE_MARK};` : ""}opacity:${r.future ? ".45" : "1"}`;
        if (r.made) { madeRow = row; madeId = r.id; }
        if (listKind && !(r.active || r.current || r.made)) { row.addEventListener("pointerenter", () => (row.style.background = ROW_HOVER)); row.addEventListener("pointerleave", () => (row.style.background = "")); } // (as a row of the ⋯ list is, `in_2000`)
        const label = document.createElement("span");
        label.textContent = r.label;
        label.style.flex = "1";
        if (r.detail && listKind && !r.child) row.title = r.detail; // (a row of the History list is its name and its icons, always the same height: what else there is to say is on the pointer, `in_2011`)
        else if (r.detail) { label.textContent = ""; const a = document.createElement("div"); a.textContent = r.label; const d = document.createElement("div"); d.textContent = r.detail; d.style.cssText = `font-size:${TEXT_SIZE.small};color:${C.textMuted};font-weight:${WEIGHT.plain}`; label.append(a, d); }
        if (r.error) { label.style.color = C.danger; row.title = r.error; label.textContent = `${r.label} ✕`; } // a step that could not be made: red, the reason on hover
        if (r.suppressed) { label.style.textDecoration = SUPPRESSED_LOOK.decoration; label.style.opacity = SUPPRESSED_LOOK.opacity; } // (`dec_feature_history_rows`: it stays in the list, drawn dimmed and struck)
        row.appendChild(label);
        if (r.rename) { // (a body or a sketch: a double click on its name puts a box there to type another; Enter keeps it, Escape leaves it, an empty name gives the number back, `in_1994`)
          label.title = COARSE ? "Double tap to rename" : "Double click to rename";
          label.addEventListener("dblclick", (e) => {
            e.stopPropagation();
            const input = document.createElement("input");
            input.type = "text"; input.value = r.label.split(" · ")[0]!;
            input.style.cssText = `width:100%;box-sizing:border-box;padding:2px 6px;border:${lineOf(C.teal)};border-radius:${RADIUS.small};font:${fontOf("body")}`;
            let done = false;
            const began = input.value;
            const keep = () => { if (done) return; done = true; if (input.value.trim() !== began.trim()) h.rename(r.rename!, input.value); /* (left as it was, nothing is renamed: Enter on the untouched name put a rename of the thing to its own name in the undo list, `in_2689`, `change-no-reorder-suppress-or-row-menu`) */ label.textContent = input.value.trim() || r.label; };
            input.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter") keep(); else if (ev.key === "Escape") { done = true; label.textContent = r.label; } });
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
          /* (a parameter is a bare number: the list does not know whether a length or an angle will follow it, and its value is said in full so that a formula can be checked by eye; it does not follow the Decimals choice) */ const val = document.createElement("div"); val.textContent = r.param.value === null ? "no value" : `= ${Math.round(r.param.value * 1e6) / 1e6}`; val.style.cssText = `font-size:${TEXT_SIZE.small};color:${r.error ? C.danger : C.textMuted}`;
          if (r.detail) val.textContent += ` · ${r.detail}`;
          label.append(nm, val);
          const input = document.createElement("input");
          input.type = "text"; input.value = r.param.expr; input.title = r.error ?? "the number, or a formula of other parameters";
          input.style.cssText = `width:92px;padding:3px 6px;border:${lineOf(C.line)};border-radius:${RADIUS.small};font:${fontOf("note")}`;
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
          const shown = (on: boolean) => { for (const q of places) if (q && !q.always) q.b.style.visibility = on ? "visible" : "hidden"; };
          const icons = document.createElement("span"); // (the places stand together, with no gap between them: the row's gap is only before the first, `ROW_ICONS`)
          icons.style.cssText = "display:inline-flex;align-items:center;flex:none";
          for (const q of places) { if (q) { q.b.style.minWidth = `${ROW_ICONS.width}px`; q.b.style.flex = "none"; icons.appendChild(q.b); } else { const gap = document.createElement("span"); gap.style.cssText = `display:inline-block;min-width:${ROW_ICONS.width}px;height:${ROW_ICONS.height}px;flex:none`; icons.appendChild(gap); } }
          row.appendChild(icons);
          shown(lit);
          if (!lit) { row.addEventListener("pointerenter", () => shown(true)); row.addEventListener("pointerleave", () => shown(false)); }
        };
        if (r.hidden !== undefined) { label.style.opacity = r.hidden ? ".45" : "1"; put(0, btn(iconSvg(r.hidden ? "eyeOff" : "eye"), r.hidden ? "Hidden: show this body" : "Shown: hide this body", () => h.row(r.body ?? r.id, "hide")), r.hidden); }
        if (r.sketch !== undefined) { const b = btn(iconSvg(r.sketch ? "eye" : "eyeOff"), r.sketch ? "Shown: put the sketch away" : r.id.startsWith("sk:") ? "Hidden: show this sketch" : "Hidden: show the sketch this extrusion was made from", () => h.row(r.id, "sketch")); put(0, b); } // (an eye, as a body has; the pencil is for editing, `in_1987`)
        if (r.draw !== undefined) { const b = btn(iconSvg("pencil"), r.draw ? "This sketch is open: what is drawn belongs to it (Exit sketch closes it)" : "Edit this sketch: the view goes to its plane and what is drawn belongs to it", () => h.row(r.id, "edit")); if (r.draw) b.style.background = C.rowLit; else b.dataset.guidePart = "sketchEdit"; put(1, b, r.draw); }
        if (r.numbers) { const nb = btn(iconSvg("pencil"), r.pencil ?? "Change the numbers of the step that made this body", () => h.row(r.body ?? r.id, "edit")); nb.dataset.guidePart = "numbers"; put(1, nb); }
        if (r.edit) put(1, btn(iconSvg("linear"), "Change the numbers of this repeat", () => h.row(r.id, "edit")));
        if (r.fields?.length) { const b = btn(iconSvg("pencil"), r.open ? "Close the numbers of this step" : "Change the numbers of this step", () => h.edit(r.id)); b.dataset.guidePart = "numbers"; if (r.open) b.style.background = C.rowLit; put(1, b, r.open); }
        // the suppress icon (`dec_feature_history_rows`, `in_2704`): beside the pencil and the bin, shown as they are (on the row under the pointer or chosen); on a suppressed step it stays in view and lit, as a closed eye does, since it is what puts the step back
        if (r.suppress) { const b = btn(iconSvg("suppress"), r.suppressed ? SUPPRESS_WORDS.off : SUPPRESS_WORDS.on, () => h.row(r.id, "suppress")); b.dataset.guidePart = "suppress"; if (r.suppressed) { b.style.background = C.rowLit; b.onpointerleave = () => (b.style.background = C.rowLit); /* (it stays lit after the pointer has been over it) */ } put(2, b, !!r.suppressed); }
        if (r.removable) put(3, btn(iconSvg(listKind ? "trash" : "cross"), p.kind === "constraints" ? "Take this constraint away" : p.kind === "parameters" ? "Take this parameter away (refused while something uses it)" : p.kind === "groups" ? "Break this group (what is inside it stays grouped)" : p.kind === "bodies" || (r.hidden !== undefined && !r.id.startsWith("sk:") && !r.fields) ? "Delete this body (with the steps and sketches that made it)" : r.id.startsWith("sk:") ? "Delete this sketch and what is drawn in it" : "Take this step out", () => h.row(r.id, "remove")));
        flush();
        if (p.kind === "bodies" || p.kind === "groups" || isBody) row.addEventListener("click", (ev) => h.row(r.id, "select", ev.shiftKey || ev.ctrlKey || ev.metaKey)); // (Shift or Ctrl on a body's row adds it to the selection, as in the view: each click replaced it, `in_2689`, `multi-bodies-list-no-multi-select`)
        if (p.kind === "parameters") row.style.cursor = "default";
        if (p.kind === "constraints") row.addEventListener("click", () => h.row(r.id, "select"));
        if (r.child) { row.style.marginLeft = "20px"; row.style.padding = "3px 8px"; row.style.fontSize = TEXT_SIZE.note; row.title = r.child === "pick" ? "Select this sketch and show it" : "Select"; row.addEventListener("click", () => h.row(r.pickId ?? r.id, r.child!)); }
        else if ((p.kind === "history" || p.kind === "sketches") && r.pickId) { row.title = "Select what is drawn in this sketch"; row.addEventListener("click", () => h.row(r.pickId!, "pick")); } // (a sketch's own row, `dec_normal_cad_sketches` stage 7)
        else if (p.kind === "history" && !isBody) { row.title = r.future ? "A step that comes after: go to it" : r.made ? "The step that made the face or edge selected. Click to choose this step" : "Choose this step: what it is about is lit"; row.addEventListener("click", () => (r.future ? h.go(row.dataset.step ?? r.id) : h.row(r.id, "select"))); } // (a step's row is chosen, and what it is about is lit; the bar and the pencil are what go to it, `in_2007`)
        if (r.suppressed) { row.title = SUPPRESS_WORDS.row; label.title = SUPPRESS_WORDS.row; } // (what the pointer says on a suppressed step, over the words for choosing and renaming)
        if (r.error) { row.title = r.error; label.title = r.error; } // (why it could not be made stays what the pointer says, on the row and on its name: the words for choosing and for renaming were put over it, `in_2689`, `change-broken-step-gives-no-reason-and-no-repair`)
        if (r.current) label.style.fontWeight = WEIGHT.strong;
        if (r.flash) seen = row;
        if (r.flash) { (row as { animate?: HTMLElement["animate"] }).animate?.([{ background: V.teal }, { background: r.active || r.current ? V.rowLit : "transparent" }], { duration: 800, easing: "ease-out" }); (row as { scrollIntoView?: HTMLElement["scrollIntoView"] }).scrollIntoView?.({ block: "nearest" }); } // (its thing was just changed, `in_2014`)
        body.appendChild(row);
        if (r.open && r.fields) {
          const box = document.createElement("div");
          box.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.tight};padding:2px 8px 8px 20px`;
          for (const f of r.fields) {
            const line = document.createElement("label");
            line.style.cssText = `display:flex;align-items:center;gap:${SPACE.row};font-size:${TEXT_SIZE.note}`;
            const name = document.createElement("span"); name.textContent = f.label; name.style.flex = "1";
            const input = document.createElement("input");
            input.type = "text"; input.value = f.expr ?? String(f.value); input.title = f.expr ? `a formula: now ${f.value}` : "a number, or a name or formula of parameters";
            input.style.cssText = `width:84px;padding:3px 6px;border:${lineOf(C.line)};border-radius:${RADIUS.small};font:${fontOf("note")}`;
            const commit = () => { const t = input.value.trim(); if (t === "" || t === (f.expr ?? String(f.value))) return; if (/^-?(\d+\.?\d*|\.\d+)$/.test(t)) h.set(r.id, f.key, Number(t)); else h.link(r.id, f.key, t); };
            input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { commit(); input.blur(); } else if (e.key === "Escape") { input.value = f.expr ?? String(f.value); h.edit(r.id); } /* (Esc in the box gives the numbers up, as the pencil pressed again does: the box has the keys now, `in_2689`) */ });
            input.addEventListener("change", commit);
            input.addEventListener("click", (e) => e.stopPropagation());
            if (!typeIn && r.id !== openWas) typeIn = input; // (the numbers were just opened: what is typed next is for them, `in_2689`)
            line.append(name, input);
            box.appendChild(line);
          }
          body.appendChild(box);
        }
      }
      if (!barPut) body.appendChild(bar());
      if (listKind) drawSections();
      if (p.kind === "parameters") {
        const add = document.createElement("div");
        add.style.cssText = `display:flex;gap:${SPACE.tight};padding:6px 8px 4px;align-items:center`;
        const mk = (ph: string, w: number) => { const i = document.createElement("input"); i.type = "text"; i.placeholder = ph; i.style.cssText = `width:${w}px;padding:3px 6px;border:${lineOf(C.line)};border-radius:${RADIUS.small};font:${fontOf("note")}`; i.addEventListener("keydown", (e) => { e.stopPropagation(); }); return i; };
        const nm = mk("name", 70), ex = mk("value or formula", 96);
        const go = () => { const n = nm.value.trim(), x = ex.value.trim(); if (n && x) { h.param(n, x); } };
        ex.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
        add.append(nm, ex, btn("+", "Add this parameter", go));
        body.appendChild(add);
      }
      if (!p.rows.length && p.kind !== "parameters" && !p.sections) { const none = document.createElement("div"); none.textContent = ({ history: "No history", sketches: "No sketches", bodies: "No bodies", groups: "No groups", constraints: "No constraints" } as Record<string, string>)[p.kind] ?? "Nothing here"; none.style.cssText = "padding:6px 8px;opacity:.5"; body.appendChild(none); }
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
      if (box0) { box0.focus(); box0.select(); }
      openWas = p.rows.find((r) => r.open && r.fields?.length)?.id ?? "";
    },
  };
}
