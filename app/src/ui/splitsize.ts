// The window of Split part (`dec_split_screen`), made of the same pieces as the other tools' (`panelkit.ts`): the largest piece, and
// Update to make the lines afresh for it. It stands while those lines are not yet cut.
import { panelShell, panelTitle, panelRow, numberInput, panelButtons } from "./panelkit.ts";
import { unitName } from "../shared/units.ts";

export function createSplitSize(host: HTMLElement, update: (text: string) => void, cancel: () => void): { update: (max: string | null) => void } {
  const el = panelShell(host, "split", () => { el.style.display = "none"; }); // (closing the window leaves the lines)
  const box = numberInput({ onInput: () => {}, onEnter: () => update(box.value), onEscape: () => {} });
  const row = panelRow("Largest piece", box, unitName("mm"));
  el.append(panelTitle("Split part"), row.el, panelButtons({ label: "Cancel", click: cancel }, { label: "Update", click: () => update(box.value) }));
  let shown: string | null = null;
  return {
    update: (max) => {
      if (max === shown) return;
      shown = max;
      el.style.display = max === null ? "none" : "block";
      if (max === null) return;
      box.value = max;
      if (row.unit.textContent !== unitName("mm")) row.unit.textContent = unitName("mm");
    },
  };
}
