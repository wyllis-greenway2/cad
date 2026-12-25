// The gear box (`in_685`): the numbers of a gear as a labelled panel that stands still on the left of the page, every number named, with its unit and a line that says what it is, instead of a row of bare numbers
// that followed the pointer and let it through. It displays what the interaction layer says (`Entry.panel`) and reports typing, Enter and Esc as the number bubble does.
import type { Entry } from "../interaction/entry.ts";
import { panelShell, noteBox, setNote, panelTitle, panelRow, numberInput, sectionTitle, panelButtons } from "./panelkit.ts";
import { textButton, squareButton, setSquare, BAR_BTN } from "./look.ts";
import { units } from "../shared/units.ts";
import { C, LEADING, SPACE, SPACE_PX, TEXT_SIZE, lineOf } from "../shared/style.ts";

export interface GearBoxHandlers { entry(field: number, text: string): void; enter(): void; cancel(): void }

export function createGearBox(host: HTMLElement, h: GearBoxHandlers) {
  const el = panelShell(host, "gear", () => h.cancel());
  let sig = "";
  let titled = ""; // (the title as last set: it may change while a number is typed, the Hypoid offset's)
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
      const kind = entry.panel.replace("Hypoid bevel gear", "Spiral bevel gear"); // (one box for both: made again, it would take the keyboard from the offset being typed)
      const now = JSON.stringify([kind, entry.fields.map((f) => [f.label, f.unit ?? entry.unit, f.choices ?? null, f.toggle?.choices ?? null])]);
      if (now !== sig) {
        sig = now;
        el.replaceChildren();
        hints = [];
        titled = entry.panel;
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
            head.style.cssText += `;cursor:pointer;user-select:none;margin-top:${SPACE.loose}`;
            head.addEventListener("click", () => fold(key, !folded.has(key)));
            el.appendChild(head);
            rowsOf.set(key, { head, rows: [] });
          }
          if (section) rowsOf.get(`${entry.panel}|${section}`)!.rows.push(rowEl);
          el.appendChild(rowEl);
        };
        inputs = entry.fields.map((f, i) => {
          if (f.choices) { // (a toggle button: one button for each value, the chosen one filled, `in_1175`; separate squarer buttons, the others pale, `dec_control_styles`)
            const group = document.createElement("div");
            const many = f.choices.length > 3; // (a long list of names wraps, each its own button, instead of running out of the panel)
            group.style.cssText = `display:flex;gap:${SPACE.tight}${many ? ";flex-wrap:wrap;justify-content:flex-end;min-width:0" : ""}`;
            const buttons = f.choices.map((name, k) => squareButton(textButton(name, { click: () => h.entry(f.index ?? i, String(k)) }), { state: "pale", height: BAR_BTN, size: "body", strong: true }));
            buttons.forEach((bt, k) => { bt.dataset.guidePick = bt.dataset.guideToggle = `${f.index ?? i}:${k}`; }); // (the guide points at a choice)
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
          if (f.locked) { input.disabled = true; input.style.opacity = ".55"; input.style.background = C.pale; } // (a number that comes from the body, `in_1251`)
          const u = f.unit ?? entry.unit;
          // (in inches a length says so, and a module says it is still millimetres; in millimetres nothing is said, as before)
          const row = panelRow(f.label, input, u === "°" || u === "deg" ? "°" : u === "in" ? "in" : units.system === "in" ? f.standard ?? "" : "");
          if (f.toggle) { // (a radius has a little toggle beside it to make it a chamfer, `in_1245`)
            const tg = f.toggle, group = document.createElement("div");
            group.style.cssText = `display:flex;gap:${SPACE.tight};flex:none`;
            const buttons = tg.choices.map((name, k) => { const b = squareButton(textButton(name.slice(0, 1), { click: () => h.entry(tg.index, String(k)) }), { state: "pale", height: BAR_BTN, pad: SPACE_PX.row, size: "note", strong: true }); b.title = name; b.dataset.guidePick = `${tg.index}:${k}`; return b; });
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
        note.style.cssText = `font-size:${TEXT_SIZE.hint};color:${C.faded};margin-top:${SPACE.row};padding-top:${SPACE.row};border-top:${lineOf(C.pale)};line-height:${LEADING.hint}`;
        if (!entry.model) el.appendChild(note); // (the line about a partner gear is a gear box's: a model's box has none)
        // Cancel, and one button that makes or changes the gear and puts the tool away (`in_951`): Create for a gear to be made, Update when a gear that is made has numbers not yet applied, Done when it has none
        const bar = panelButtons({ label: "Cancel", click: () => h.cancel() }, { label: "Create", click: () => h.enter() }); // (the buttons stay at the bottom of the panel while its long list of numbers is scrolled, `in_871`)
        primaryButton = bar.lastElementChild as HTMLButtonElement;
        primaryButton.dataset.guidePart = "boxCreate"; // (the guide points at it, `dec_mini_lessons`)
        el.appendChild(bar);
      }
      if (titled !== entry.panel) { titled = entry.panel; const name = el.querySelector("[data-slot-title] > span"); if (name) name.textContent = entry.panel; } // i18n:ok a selector
      if (suggest) setNote(suggest, entry.suggest); // (a click that makes it mesh with the gear beside it, `in_709`)
      if (info) setNote(info, entry.info); // (a planetary set: the ratio for each part held)
      if (warn) setNote(warn, entry.warn); // (numbers that make no gear: why, in red)
      entry.fields.forEach((f, i) => {
        const bs = toggles[i];
        if (bs && f.choices) bs.forEach((b, k) => setSquare(b, Number(f.value) === k ? "chosen" : "pale", { strong: true }));
      });
      entry.fields.forEach((f, i) => { // (a radius's little toggle: the kind it has is filled)
        const bs = smallToggles[i];
        if (bs && f.toggle) bs.forEach((b, k) => setSquare(b, f.toggle!.value === k ? "chosen" : "pale", { strong: true }));
      });
      entry.fields.forEach((f, i) => { // (a number just taken back to one that makes a gear flashes red, `in_690`)
        const input = inputs[i]!;
        if (hints[i] && hints[i]!.textContent !== (f.hint ?? "")) hints[i]!.textContent = f.hint ?? ""; // (the line for a bore's standard key follows the bore typed)
        if (document.activeElement !== input || f.bad) input.value = f.value;
        input.style.background = f.bad ? C.redSelected : f.locked ? C.pale : C.paper;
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
