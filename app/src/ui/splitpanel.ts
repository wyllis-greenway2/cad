// The panel of the Split and key part screen (`dec_split_screen`): the largest piece, how many cuts go each way, the dowels, and Cut. The same panel, rows, boxes and buttons as the other tools (`panelkit.ts`). It only
// shows what the frame says and says what the person did.
import type { SplitPanel } from "../interaction/api.ts";
import type { Intent } from "../shared/input.ts";
import { textButton } from "./look.ts";
import { panelShell, panelTitle, panelRow, numberInput, noteBox, setNote, panelButtons } from "./panelkit.ts";
import { unitName } from "../shared/units.ts";

export function createSplitPanel(host: HTMLElement, say: (i: Extract<Intent, { type: "splitScreen" }>) => void, exportPieces: () => void) {
  const el = panelShell(host, "split", () => say({ type: "splitScreen", do: "hide" }));
  const warn = noteBox("warn"), info = noteBox("info");
  const typed = (): void => { if (max.value === max.dataset.shown) return; const text = max.value; delete max.dataset.shown; say({ type: "splitScreen", do: "max", text }); };
  const max = numberInput({ onInput: () => {}, onEnter: typed, onEscape: () => {} });
  max.addEventListener("change", typed);
  const counts = ["Cuts across X", "Cuts across Y", "Cuts across Z"].map((label, axis) => {
    const box = document.createElement("div"), n = document.createElement("span");
    box.style.cssText = "display:flex;align-items:center;gap:8px";
    n.style.cssText = "min-width:2ch;text-align:center";
    const step = (sign: string, by: number) => textButton(sign, { click: () => say({ type: "splitScreen", do: "count", axis, by }) });
    box.append(step("−", -1), n, step("+", 1));
    return { n, row: panelRow(label, box) };
  });
  const keys = document.createElement("input");
  keys.type = "checkbox";
  keys.addEventListener("change", () => { say({ type: "splitScreen", do: "keys", on: keys.checked }); keys.blur(); });
  let cut = false;
  const buttons = panelButtons({ label: "Export pieces…", click: exportPieces }, { label: "Cut", click: () => say({ type: "splitScreen", do: "cut", on: true }) });
  const [exported, cutButton] = Array.from(buttons.children) as HTMLButtonElement[];
  const back = textButton("Move cuts", { click: () => say({ type: "splitScreen", do: "cut", on: false }) });
  buttons.appendChild(back);
  el.append(panelTitle("Split and key part"), warn, panelRow("Largest piece", max, unitName("mm")).el, ...counts.map((c) => c.row.el), panelRow("Dowel keys", keys).el, info, buttons);

  let shown = false;
  return {
    update(v: SplitPanel | null): void {
      if (!v) { if (shown) { el.style.display = "none"; shown = false; delete max.dataset.shown; } return; }
      if (!shown) { el.style.display = "block"; shown = true; }
      if (max.dataset.shown !== v.max) max.value = max.dataset.shown = v.max;
      counts.forEach((c, i) => { c.n.textContent = String(v.counts[i]); });
      keys.checked = v.keys;
      cut = v.cut;
      exported!.style.display = back.style.display = cut ? "" : "none";
      cutButton!.style.display = cut ? "none" : "";
      info.textContent = !cut ? `Pieces: ${v.pieces}` : v.pieces ? `Pieces: ${v.pieces}. Dowels: ${v.dowels}` : "Working…";
      info.style.display = "block";
      setNote(warn, v.error);
    },
  };
}
