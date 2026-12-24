// The gear box (`in_685`): the numbers of a gear as a labelled panel that stands still on the left of the page, every number named, with its unit and a line that says what it is, instead of a row of bare numbers
// that followed the pointer and let it through. It displays what the interaction layer says (`Entry.panel`) and reports typing, Enter and Esc as the number bubble does.
import type { Entry } from "../interaction/entry.ts";
import { panelShell, noteBox, setNote, panelTitle, panelRow, numberInput, sectionTitle } from "./panelkit.ts";
import { textButton } from "./look.ts";
import { C, LEADING, RADIUS, SPACE, TEXT_SIZE, lineOf } from "../shared/style.ts";

export interface GearBoxHandlers { entry(field: number, text: string): void; enter(): void; cancel(): void }

export function createGearBox(host: HTMLElement, h: GearBoxHandlers) {
  const el = panelShell(host, "gear", () => h.cancel());
  let sig = "";
  let inputs: HTMLInputElement[] = [];
  let toggles: (HTMLButtonElement[] | null)[] = [];
  let smallToggles: (HTMLButtonElement[] | undefined)[] = [];
  let hints: HTMLElement[] = [];
  let warn: HTMLElement | null = null;
  let suggest: HTMLElement | null = null;
  let info: HTMLElement | null = null;
  let focusedFor = "";
  let primaryButton: HTMLButtonElement | null = null;
  // the groups of a box with many numbers (`dec_piston_maker`): each has a heading that folds its rows; a group stays folded or open as the person left it, and one with the number being typed in opens when the typing moves into it
  const folded = new Set<string>();
  let rowsOf = new Map<string, { head: HTMLDivElement; rows: HTMLElement[] }>();
  let lastActive = "";
  const fold = (key: string, shut: boolean): void => {
    const g = rowsOf.get(key);
    if (!g) return;
    if (shut) folded.add(key); else folded.delete(key);
    g.rows.forEach((r) => { r.style.display = shut ? "none" : ""; });
    g.head.replaceChildren(`${shut ? "▸" : "▾"} `, key.split("|")[1]!, ` (${g.rows.length})`); // (the name in a text of its own, so it is put in the language, `dec_languages`)
  };
  return {
    rect(): DOMRect | null { return el.style.display === "none" ? null : el.getBoundingClientRect(); },
    /** `entry`: the panel to show (null hides it). */
    update(entry: Entry | null) {
      if (!entry || !entry.panel) { el.style.display = "none"; sig = ""; focusedFor = ""; inputs = []; return; }
      const now = JSON.stringify([entry.panel, entry.fields.map((f) => [f.label, f.unit ?? entry.unit, f.choices ?? null, f.toggle?.choices ?? null])]);
      if (now !== sig) {
        sig = now;
        el.replaceChildren();
        hints = [];
        el.appendChild(panelTitle(entry.panel)); // (the header first: a banner above it stood under the close cross, `advanced-11`)
        warn = noteBox("warn");
        el.appendChild(warn);
        suggest = noteBox("suggest");
        el.appendChild(suggest);
        info = noteBox("info");
        el.appendChild(info);
        toggles = [];
        smallToggles = [];
        rowsOf = new Map();
        let lastSection = "";
        const place = (rowEl: HTMLElement, section: string | undefined): void => { // (a heading when the group changes, then the row in it)
          if (section && section !== lastSection) {
            lastSection = section;
            const key = `${entry.panel}|${section}`, head = sectionTitle(section);
            head.style.cssText += ";cursor:pointer;user-select:none;margin-top:12px";
            head.addEventListener("click", () => fold(key, !folded.has(key)));
            el.appendChild(head);
            rowsOf.set(key, { head, rows: [] });
          }
          if (section) rowsOf.get(`${entry.panel}|${section}`)!.rows.push(rowEl);
          el.appendChild(rowEl);
        };
        inputs = entry.fields.map((f, i) => {
          if (f.choices) { // (a toggle button: one button for each value, the chosen one filled, `in_1175`)
            const group = document.createElement("div");
            const many = f.choices.length > 3; // (a long list of names wraps, each its own button, instead of running out of the panel)
            group.style.cssText = many ? `display:flex;flex-wrap:wrap;gap:${SPACE.tight};justify-content:flex-end;min-width:0` : "display:flex;gap:0";
            const buttons = f.choices.map((name, k) => { const b = textButton(name, { click: () => h.entry(f.index ?? i, String(k)) }); b.dataset.guidePick = `${f.index ?? i}:${k}`; b.dataset.guideToggle = `${f.index ?? i}:${k}`; /* (the guide points at a choice) */ b.style.cssText += ";padding:6px 12px;border-radius:" + (many ? RADIUS.box : k === 0 ? `${RADIUS.box} 0 0 ${RADIUS.box}` : k === f.choices!.length - 1 ? `0 ${RADIUS.box} ${RADIUS.box} 0` : "0"); return b; });
            group.append(...buttons);
            toggles[i] = buttons;
            const row = panelRow(f.label, group);
            hints[i] = row.hint;
            row.hint.textContent = f.hint ?? "";
            place(row.el, f.section);
            return document.createElement("input"); // (not shown: keeps the places of the fields)
          }
          toggles[i] = null;
          const input = numberInput({ onInput: (t) => h.entry(f.index ?? i, t), onEnter: () => h.enter(), onEscape: () => h.cancel() });
          input.dataset.guideField = String(f.index ?? i); // (the guide points at a number's box, `dec_mini_lessons`)
          if (f.locked) { input.disabled = true; input.style.opacity = ".55"; input.style.background = C.fillOff; } // (a number that comes from the body, `in_1251`)
          const u = f.unit ?? entry.unit;
          const row = panelRow(f.label, input, u === "°" || u === "deg" ? "°" : "");
          if (f.toggle) { // (a radius has a little toggle beside it to make it a chamfer, `in_1245`)
            const tg = f.toggle, group = document.createElement("div");
            group.style.cssText = "display:flex;gap:0;flex:none";
            const buttons = tg.choices.map((name, k) => { const b = textButton(name.slice(0, 1), { click: () => h.entry(tg.index, String(k)) }); b.dataset.guidePick = `${tg.index}:${k}`; b.title = name; b.style.cssText += `;padding:4px 7px;font-size:${TEXT_SIZE.note};border-radius:` + (k === 0 ? `${RADIUS.row} 0 0 ${RADIUS.row}` : k === tg.choices.length - 1 ? `0 ${RADIUS.row} ${RADIUS.row} 0` : "0"); return b; });
            group.append(...buttons);
            input.after(group);
            smallToggles[i] = buttons;
          }
          hints[i] = row.hint;
          row.hint.textContent = f.hint ?? "";
          place(row.el, f.section);
          return input;
        });
        for (const key of rowsOf.keys()) fold(key, folded.has(key)); // (the headings say how many numbers; a group folded stays folded)
        const note = document.createElement("div");
        note.textContent = entry.panel.startsWith("Planetary") ? "A sun, planets and a ring, each a body of its own, and an optional carrier. Select any of its gears and choose Edit gear to change the whole set." : entry.panel.includes("meshing") ? "Made to fit the gear it was started from: the module, pressure angle and spacing are taken from it." : "A partner that fits: select this gear, then Gear, Mesh gear (or Mesh rack).";
        note.style.cssText = `font-size:${TEXT_SIZE.hint};color:${C.textDim};margin-top:8px;padding-top:8px;border-top:${lineOf(C.rule)};line-height:${LEADING.hint}`;
        if (!entry.model) el.appendChild(note); // (the line about a partner gear is a gear box's: a model's box has none)
        const bar = document.createElement("div");
        bar.style.cssText = `display:flex;gap:${SPACE.row};justify-content:flex-end;margin-top:10px;position:sticky;bottom:-12px;padding:8px 0 4px;background:${C.paper};border-top:${lineOf(C.rule)}`; // (the buttons stay at the bottom of the panel while its long list of numbers is scrolled, `in_871`)
        // Cancel, and one button that makes or changes the gear and puts the tool away (`in_951`): Create for a gear to be made, Update when a gear that is made has numbers not yet applied, Done when it has none
        const primary = textButton("Create", { tone: "primary", click: () => h.enter() });
        primaryButton = primary;
        primary.dataset.guidePart = "boxCreate"; // (the guide points at it, `dec_mini_lessons`)
        bar.append(textButton("Cancel", { click: () => h.cancel() }), primary);
        el.appendChild(bar);
      }
      if (suggest) setNote(suggest, entry.suggest); // (a click that makes it mesh with the gear beside it, `in_709`)
      if (info) setNote(info, entry.info); // (a planetary set: the ratio for each part held)
      if (warn) setNote(warn, entry.warn); // (numbers that make no gear: why, in red)
      entry.fields.forEach((f, i) => {
        const bs = toggles[i];
        if (bs && f.choices) bs.forEach((b, k) => { const on = Number(f.value) === k; b.style.background = on ? C.teal : C.paper; b.style.borderColor = on ? C.tealDeep : C.line; b.style.color = on ? C.onDark : C.inkDeep; });
      });
      entry.fields.forEach((f, i) => { // (a radius's little toggle: the kind it has is filled)
        const bs = smallToggles[i];
        if (bs && f.toggle) bs.forEach((b, k) => { const on = f.toggle!.value === k; b.style.background = on ? C.teal : C.paper; b.style.borderColor = on ? C.tealDeep : C.line; b.style.color = on ? C.onDark : C.inkDeep; });
      });
      entry.fields.forEach((f, i) => { // (a number just taken back to one that makes a gear flashes red, `in_690`)
        const input = inputs[i]!;
        if (hints[i] && hints[i]!.textContent !== (f.hint ?? "")) hints[i]!.textContent = f.hint ?? ""; // (the line for a bore's standard key follows the bore typed)
        if (document.activeElement !== input || f.bad) input.value = f.value;
        input.style.background = f.bad ? C.dangerFill : "";
        const wasBad = input.dataset.bad === "1";
        input.dataset.bad = f.bad ? "1" : "0";
        if (f.bad) input.style.borderColor = C.red; else if (wasBad || document.activeElement !== input) input.style.borderColor = document.activeElement === input ? C.teal : C.line; // (a box that is happy again is not left red, `in_1245`)
      });
      // a folded group opens when the typing moves into it, or when one of its numbers is the one that spoils the model (red)
      const activeAt = entry.fields.findIndex((f) => f.active), activeNow = activeAt >= 0 ? `${entry.panel}|${entry.fields[activeAt]!.section ?? ""}|${activeAt}` : "";
      if (activeNow !== lastActive) { lastActive = activeNow; const s = activeAt >= 0 ? entry.fields[activeAt]!.section : undefined; if (s && folded.has(`${entry.panel}|${s}`)) fold(`${entry.panel}|${s}`, false); }
      for (const f of entry.fields) if (f.bad && f.section && folded.has(`${entry.panel}|${f.section}`)) fold(`${entry.panel}|${f.section}`, false);
      if (primaryButton) primaryButton.textContent = !entry.gearButtons?.edit ? "Create" : entry.gearButtons.changed ? "Update" : "Done";
      el.style.display = "block";
      if (entry.focus && focusedFor !== sig) { // (the box was opened on a number, as the Helix item of a gear's icon does: it takes the keyboard there and scrolls to it, `in_771`)
        focusedFor = sig;
        const at = Math.max(0, entry.fields.findIndex((f) => f.active));
        const input = inputs[at];
        if (input) { input.focus(); input.select(); input.scrollIntoView({ block: "center" }); }
      }
    },
  };
}
