// The panel of the Split and key part screen (`dec_split_screen`): the largest piece a printer takes, where the cuts are, the dowels, how far apart the pieces stand, and the ways out. It only shows what the frame
// says and says what the person did.
import type { SplitPanel } from "../interaction/api.ts";
import type { Intent } from "../shared/input.ts";
import { smallPill } from "./previewbar.ts";
import { WHITE_PILL } from "./look.ts";

export function createSplitPanel(host: HTMLElement, say: (i: Extract<Intent, { type: "splitScreen" }>) => void) {
  const box = document.createElement("div");
  box.setAttribute("data-split-panel", "");
  box.style.cssText = `${WHITE_PILL};top:64px;right:10px;width:250px;max-height:calc(100% - 150px);overflow:auto;flex-direction:column;align-items:stretch;border-radius:12px;box-sizing:border-box;padding:12px`;
  const line = (text: string, bold = false): HTMLElement => { const el = document.createElement("div"); el.textContent = text; if (bold) el.style.fontWeight = "600"; box.appendChild(el); return el; };
  const field = (label: string, typed: (text: string) => void): HTMLInputElement => {
    const row = document.createElement("label"), name = document.createElement("span"), input = document.createElement("input");
    row.style.cssText = "display:flex;gap:8px;align-items:center;justify-content:space-between";
    name.textContent = label;
    input.style.cssText = "width:110px;font:inherit;padding:3px 6px";
    input.addEventListener("change", () => typed(input.value));
    input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") input.blur(); });
    row.append(name, input); box.appendChild(row);
    return input;
  };
  const button = (row: HTMLElement, label: string, press: () => void): void => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.style.cssText = smallPill({}, "flex:1");
    b.addEventListener("click", () => { press(); b.blur(); });
    row.appendChild(b);
  };
  const buttons = (): HTMLElement => { const row = document.createElement("div"); row.style.cssText = "display:flex;gap:6px"; box.appendChild(row); return row; };

  line("Split and key part", true);
  line("Largest piece (mm)");
  const size = ["Width (X)", "Depth (Y)", "Height (Z)"].map((label, axis) => field(label, (text) => say({ type: "splitScreen", do: "size", axis, text })));
  line("Cuts from the low side");
  const cuts = ["Along X", "Along Y", "Along Z"].map((label, axis) => field(label, (text) => say({ type: "splitScreen", do: "cuts", axis, text })));
  button(buttons(), "Plan cuts again", () => say({ type: "splitScreen", do: "replan" }));
  const keyRow = document.createElement("label"), keys = document.createElement("input"), keyName = document.createElement("span");
  keys.type = "checkbox"; keyName.textContent = "Dowel keys"; keyRow.style.cssText = "display:flex;gap:8px;align-items:center";
  keys.addEventListener("change", () => { say({ type: "splitScreen", do: "keys", on: keys.checked }); keys.blur(); });
  keyRow.append(keys, keyName); box.appendChild(keyRow);
  const spread = field("Spread", (text) => say({ type: "splitScreen", do: "spread", text }));
  const count = line(""), fit = line(""), problem = line("");
  problem.style.color = "#b42318";
  const ways = buttons();
  button(ways, "Done", () => say({ type: "splitScreen", do: "done" }));
  button(ways, "Cancel", () => say({ type: "splitScreen", do: "cancel" }));
  button(buttons(), "Export pieces…", () => say({ type: "splitScreen", do: "export" }));
  for (const ev of ["pointerdown", "pointerup", "pointermove", "wheel"]) box.addEventListener(ev, (e) => e.stopPropagation()); // (the page behind does not take them)
  host.appendChild(box);
  let shown = false;
  const put = (input: HTMLInputElement, value: string): void => { if (document.activeElement !== input) input.value = value; };
  return {
    update(v: SplitPanel | null): void {
      if (!v) { if (shown) { box.style.display = "none"; shown = false; } return; }
      if (!shown) { box.style.display = "flex"; shown = true; }
      size.forEach((input, i) => put(input, v.size[i]!));
      cuts.forEach((input, i) => put(input, v.cuts[i]!));
      put(spread, v.spread);
      keys.checked = v.keys;
      count.textContent = `Pieces: ${v.pieces}. Dowels: ${v.dowels}`;
      fit.textContent = !v.pieces ? "Working…" : v.tooBig ? `Too big: ${v.tooBig}` : "Every piece fits";
      problem.textContent = v.error ?? "";
    },
  };
}
