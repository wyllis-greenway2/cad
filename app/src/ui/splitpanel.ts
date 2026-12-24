// The panel of the Split and key part screen (`dec_split_screen`): the largest piece a printer takes, where the cuts are, the dowels, how far apart the pieces stand, and the ways out. The same panel, rows, boxes and
// buttons as the other tools (`panelkit.ts`). It only shows what the frame says and says what the person did.
import type { SplitPanel } from "../interaction/api.ts";
import type { Intent } from "../shared/input.ts";
import { textButton } from "./look.ts";
import { panelShell, panelTitle, sectionTitle, panelRow, numberInput, dressBox, noteBox, setNote, panelButtons } from "./panelkit.ts";
import type { Row } from "./panelkit.ts";
import { plainField } from "./plainfield.ts";
import { unitName } from "../shared/units.ts";

export function createSplitPanel(host: HTMLElement, say: (i: Extract<Intent, { type: "splitScreen" }>) => void) {
  const el = panelShell(host, "split", () => say({ type: "splitScreen", do: "done" }));
  const warn = noteBox("warn"), info = noteBox("info");
  // a box says what is in it when it is left or Enter is pressed, and only if that is not what was put in it
  const watch = (input: HTMLInputElement, typed: (text: string) => void): (() => void) => {
    const commit = (): void => { if (input.value === input.dataset.shown) return; input.dataset.shown = input.value; typed(input.value); };
    input.addEventListener("change", commit);
    input.addEventListener("blur", commit);
    return commit;
  };
  const boxes: HTMLInputElement[] = [];
  const num = (label: string, typed: (text: string) => void): Row => {
    let commit = (): void => {};
    const input = numberInput({ onInput: () => {}, onEnter: () => commit(), onEscape: () => say({ type: "splitScreen", do: "done" }) });
    commit = watch(input, typed);
    boxes.push(input);
    return panelRow(label, input, unitName("mm"));
  };
  const places = (label: string, typed: (text: string) => void): Row => { // (a list of places, so a box that takes text)
    const input = document.createElement("input");
    plainField(input, "text");
    dressBox(input, 140, "text-align:left");
    input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") input.blur(); });
    watch(input, typed);
    boxes.push(input);
    return panelRow(label, input, unitName("mm"));
  };

  const size = ["Width (X)", "Depth (Y)", "Height (Z)"].map((label, axis) => num(label, (text) => say({ type: "splitScreen", do: "size", axis, text })));
  const cuts = ["Along X", "Along Y", "Along Z"].map((label, axis) => places(label, (text) => say({ type: "splitScreen", do: "cuts", axis, text })));
  const spread = num("Spread", (text) => say({ type: "splitScreen", do: "spread", text }));
  const keys = document.createElement("input");
  keys.type = "checkbox";
  keys.addEventListener("change", () => { say({ type: "splitScreen", do: "keys", on: keys.checked }); keys.blur(); });
  const keyRow = panelRow("Dowel keys", keys);
  const again = textButton("Plan cuts again", { click: () => say({ type: "splitScreen", do: "replan" }) });
  const exported = textButton("Export pieces…", { click: () => say({ type: "splitScreen", do: "export" }) });
  el.append(
    panelTitle("Split and key part"), warn,
    sectionTitle("Largest piece"), ...size.map((r) => r.el),
    sectionTitle("Cuts from the low side"), ...cuts.map((r) => r.el), again,
    sectionTitle("Pieces"), keyRow.el, spread.el, info, exported,
    panelButtons({ label: "Cancel", click: () => say({ type: "splitScreen", do: "cancel" }) }, { label: "Done", click: () => say({ type: "splitScreen", do: "done" }) }),
  );

  let shown = false;
  const put = (input: HTMLInputElement, value: string): void => { if (document.activeElement !== input) input.value = input.dataset.shown = value; };
  return {
    update(v: SplitPanel | null): void {
      if (!v) { if (shown) { el.style.display = "none"; shown = false; } return; }
      if (!shown) { el.style.display = "block"; shown = true; }
      [...v.size, ...v.cuts, v.spread].forEach((value, i) => put(boxes[i]!, value));
      keys.checked = v.keys;
      info.textContent = "";
      for (const text of [`Pieces: ${v.pieces}. Dowels: ${v.dowels}`, !v.pieces ? "Working…" : v.tooBig ? `Too big: ${v.tooBig}` : "Every piece fits"]) { const d = document.createElement("div"); d.textContent = text; info.appendChild(d); }
      info.style.display = "block";
      setNote(warn, v.error);
    },
  };
}
