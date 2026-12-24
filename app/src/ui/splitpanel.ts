// The panel of the Split and key part screen (`dec_split_screen`): the largest piece a printer takes, where the cuts are, the dowels, how far apart the pieces stand, and the ways out. The same panel, rows, boxes and
// buttons as the other tools (`panelkit.ts`). It only shows what the frame says and says what the person did.
import type { SplitPanel } from "../interaction/api.ts";
import type { Intent } from "../shared/input.ts";
import { textButton } from "./look.ts";
import { panelShell, panelTitle, sectionTitle, panelRow, numberInput, dressBox, noteBox, setNote, panelButtons } from "./panelkit.ts";
import type { Row } from "./panelkit.ts";
import { plainField } from "./plainfield.ts";
import { unitName } from "../shared/units.ts";

export function createSplitPanel(host: HTMLElement, say: (i: Extract<Intent, { type: "splitScreen" }>) => void, exportPieces: () => void) {
  const el = panelShell(host, "split", () => say({ type: "splitScreen", do: "hide" }));
  const warn = noteBox("warn"), info = noteBox("info");
  // what is typed waits for Apply (or Enter): nothing is worked out while it is typed
  const boxes: HTMLInputElement[] = [];
  const keys = document.createElement("input");
  keys.type = "checkbox";
  const typed = (input: HTMLInputElement): string | null => (input.value === input.dataset.shown ? null : input.value);
  const apply = (): void => {
    const [w, d, h, x, y, z, spread] = boxes.map(typed);
    const on = keys.checked;
    for (const input of boxes) delete input.dataset.shown; // (each box then takes what the split has)
    delete keys.dataset.shown;
    say({ type: "splitScreen", do: "apply", size: [w!, d!, h!], cuts: [x!, y!, z!], spread: spread!, keys: on });
  };
  const num = (label: string): Row => {
    const input = numberInput({ onInput: () => {}, onEnter: apply, onEscape: () => {} });
    boxes.push(input);
    return panelRow(label, input, unitName("mm"));
  };
  const places = (label: string): Row => { // (a list of places, so a box that takes text)
    const input = document.createElement("input");
    plainField(input, "text");
    dressBox(input, 140, "text-align:left");
    input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { input.blur(); apply(); } });
    boxes.push(input);
    return panelRow(label, input, unitName("mm"));
  };

  const size = ["Width (X)", "Depth (Y)", "Height (Z)"].map(num);
  const cuts = ["Along X", "Along Y", "Along Z"].map(places);
  const spread = num("Spread");
  const keyRow = panelRow("Dowel keys", keys);
  const again = textButton("Plan cuts again", { click: () => { for (const input of boxes) delete input.dataset.shown; say({ type: "splitScreen", do: "replan" }); } });
  el.append(
    panelTitle("Split and key part"), warn,
    sectionTitle("Largest piece"), ...size.map((r) => r.el),
    sectionTitle("Cuts from the low side"), ...cuts.map((r) => r.el), again,
    sectionTitle("Pieces"), keyRow.el, spread.el, info,
    panelButtons({ label: "Export pieces…", click: exportPieces }, { label: "Apply", click: apply }),
  );

  let shown = false;
  // a box is written only when what the split has changes, so what is typed and not yet applied stays
  const put = (input: HTMLInputElement, value: string): void => { if (input.dataset.shown !== value) input.value = input.dataset.shown = value; };
  return {
    update(v: SplitPanel | null): void {
      if (!v) { if (shown) { el.style.display = "none"; shown = false; for (const input of boxes) delete input.dataset.shown; delete keys.dataset.shown; } return; }
      if (!shown) { el.style.display = "block"; shown = true; }
      [...v.size, ...v.cuts, v.spread].forEach((value, i) => put(boxes[i]!, value));
      if (keys.dataset.shown !== String(v.keys)) { keys.checked = v.keys; keys.dataset.shown = String(v.keys); }
      info.textContent = "";
      for (const text of [`Pieces: ${v.pieces}. Dowels: ${v.dowels}`, !v.pieces ? "Working…" : v.tooBig ? `Too big: ${v.tooBig}` : "Every piece fits"]) { const d = document.createElement("div"); d.textContent = text; info.appendChild(d); }
      info.style.display = "block";
      setNote(warn, v.error);
    },
  };
}
