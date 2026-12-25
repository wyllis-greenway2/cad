// The panel of the Split and key part screen (`dec_split_screen`): the largest piece, how many cuts go each way, the dowels, and Cut. The same panel, rows, boxes and buttons as the other tools (`panelkit.ts`). It only
// shows what the frame says and says what the person did.
import { SPACE } from "../shared/style.ts";
import type { SplitPanel } from "../interaction/api.ts";
import type { Intent } from "../shared/input.ts";
import { textButton } from "./look.ts";
import { panelShell, panelTitle, panelRow, numberInput, choiceSelect, fillSelect, noteBox, setNote, panelButtons } from "./panelkit.ts";
import { unitName } from "../shared/units.ts";

export function createSplitPanel(host: HTMLElement, say: (i: Extract<Intent, { type: "splitScreen" }>) => void, exportPieces: () => void) {
  const el = panelShell(host, "split", () => say({ type: "splitScreen", do: "hide" }));
  const warn = noteBox("warn"), info = noteBox("info");
  const typed = (): void => { if (max.value === max.dataset.shown) return; const text = max.value; delete max.dataset.shown; say({ type: "splitScreen", do: "max", text }); };
  const max = numberInput({ onInput: () => {}, onEnter: typed, onEscape: () => {} });
  max.addEventListener("change", typed);
  const counts = ["Cuts across X", "Cuts across Y", "Cuts across Z", "Slices"].map((label, axis) => {
    const box = document.createElement("div"), n = document.createElement("span");
    box.style.cssText = `display:flex;align-items:center;gap:${SPACE.row}`;
    n.style.cssText = "min-width:2ch;text-align:center";
    const step = (sign: string, by: number) => textButton(sign, { click: () => say({ type: "splitScreen", do: "count", axis, by }) });
    box.append(step("−", -1), n, step("+", 1));
    return { n, row: panelRow(label, box) };
  });
  const shape = choiceSelect(() => { say({ type: "splitScreen", do: "shape", to: shape.value as "grid" | "slices" | "draw" }); shape.blur(); });
  fillSelect(shape, [{ id: "grid", label: "Flat planes" }, { id: "slices", label: "Pie slices" }, { id: "draw", label: "Draw cuts" }], "grid");
  const around = choiceSelect(() => { say({ type: "splitScreen", do: "axis", axis: Number(around.value) }); around.blur(); });
  fillSelect(around, ["X", "Y", "Z"].map((label, i) => ({ id: String(i), label })), "2"); // i18n:ok the names of the axes
  const aroundRow = panelRow("Slice axis", around);
  const cored = (): void => { if (core.value === core.dataset.shown) return; const text = core.value; delete core.dataset.shown; say({ type: "splitScreen", do: "core", text }); };
  const core = numberInput({ onInput: () => {}, onEnter: cored, onEscape: () => {} });
  core.addEventListener("change", cored);
  const coreRow = panelRow("Middle core", core, unitName("mm"));
  const maxRow = panelRow("Largest piece", max, unitName("mm"));
  const keys = document.createElement("input");
  keys.type = "checkbox";
  keys.addEventListener("change", () => { say({ type: "splitScreen", do: "keys", on: keys.checked }); keys.blur(); });
  const dowels = ([["dia", "Dowel width"], ["len", "Dowel depth"], ["clearance", "Hole clearance"]] as const).map(([which, label]) => {
    const entered = (): void => { if (box.value === box.dataset.shown) return; const text = box.value; delete box.dataset.shown; say({ type: "splitScreen", do: "dowel", which, text }); };
    const box = numberInput({ onInput: () => {}, onEnter: entered, onEscape: () => {} });
    box.addEventListener("change", entered);
    return { which, box, row: panelRow(label, box, unitName("mm")) };
  });
  let cut = false;
  const buttons = panelButtons({ label: "Export pieces…", click: exportPieces }, { label: "Cut", click: () => say({ type: "splitScreen", do: "cut", on: true }) });
  const [exported, cutButton] = Array.from(buttons.children) as HTMLButtonElement[];
  const back = textButton("Move cuts", { click: () => say({ type: "splitScreen", do: "cut", on: false }) });
  buttons.appendChild(back);
  const pen = panelButtons({ label: "Remove last", click: () => say({ type: "splitScreen", do: "removeLast" }) }, { label: "Finish line", click: () => say({ type: "splitScreen", do: "finish" }) });
  const [removeButton, finishButton] = Array.from(pen.children) as HTMLButtonElement[];
  el.append(panelTitle("Split and key part"), warn, panelRow("Cut as", shape).el, maxRow.el, aroundRow.el, counts[3]!.row.el, coreRow.el, ...counts.slice(0, 3).map((c) => c.row.el), panelRow("Dowel keys", keys).el, ...dowels.map((d) => d.row.el), info, pen, buttons);

  let shown = false;
  return {
    update(v: SplitPanel | null): void {
      if (!v) { if (shown) { el.style.display = "none"; shown = false; delete max.dataset.shown; delete core.dataset.shown; for (const d of dowels) delete d.box.dataset.shown; } return; }
      if (!shown) { el.style.display = "block"; shown = true; }
      for (const row of [maxRow, coreRow, ...dowels.map((d) => d.row)]) if (row.unit.textContent !== unitName("mm")) row.unit.textContent = unitName("mm"); // (the setting may have changed since the panel was built)
      if (max.dataset.shown !== v.max) max.value = max.dataset.shown = v.max;
      shape.value = v.draw ? "draw" : v.slices ? "slices" : "grid";
      around.value = String(v.axis);
      if (core.dataset.shown !== v.core) core.value = core.dataset.shown = v.core;
      counts.forEach((c, i) => { c.n.textContent = String(i === 3 ? v.n : v.counts[i]); c.row.el.style.display = !v.draw && (i === 3 ? v.slices : !v.slices || i === v.axis) ? "" : "none"; });
      aroundRow.el.style.display = coreRow.el.style.display = v.slices ? "" : "none";
      keys.checked = v.keys;
      for (const d of dowels) {
        const text = d.which === "dia" ? v.dia : d.which === "len" ? v.depth : v.clearance;
        if (d.box.dataset.shown !== text) d.box.value = d.box.dataset.shown = text;
        d.row.el.style.display = v.keys ? "" : "none";
      }
      cut = v.cut;
      exported!.style.display = back.style.display = cut ? "" : "none";
      cutButton!.style.display = cut ? "none" : "";
      back.textContent = v.draw ? "Draw more" : "Move cuts";
      pen.style.display = v.draw && !cut && (v.pen || v.lines) ? "" : "none";
      removeButton!.disabled = !v.pen && !v.lines;
      finishButton!.disabled = v.pen < 2;
      info.textContent = !cut ? (!v.draw ? `Pieces: ${v.pieces}` : v.pen || v.lines ? `Lines: ${v.lines}` : "Click the part to draw a cut") : v.pieces ? `Pieces: ${v.pieces}. Dowels: ${v.dowels}` : "Working…";
      info.style.display = "block";
      setNote(warn, v.error);
    },
  };
}
