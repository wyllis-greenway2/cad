// The window of Split part (`dec_split_screen`), made of the same pieces as the other tools' (`panelkit.ts`): the one window of the
// automatic split, from its first look to Apply. The largest piece and the joint type are chosen here, over the pieces shown apart.
import { panelShell, panelTitle, panelRow, numberInput, choiceSelect, fillSelect, panelButtons } from "./panelkit.ts";
import { SPLIT_JOINTS } from "../interaction/connect.ts";
import { NAMES } from "./connectpanel.ts";
import { textButton } from "./look.ts";
import { unitName } from "../shared/units.ts";

export function createSplitSize(host: HTMLElement, update: (text: string) => void, cancel: () => void, preview: () => void, apply: () => void, joined: (kind: string) => void, more: () => void): { update: (max: string | null, joint?: string, previewed?: boolean) => void } {
  const el = panelShell(host, "split", () => { el.style.display = "none"; cancel(); }); // (this window is the tool: closing it gives the split up)
  let shown: string | null = null;
  const take = (): void => { if (box.value !== shown) update(box.value); }; // (a size typed is taken up: what is shown and applied is what the box says)
  const box = numberInput({ onInput: () => {}, onEnter: take, onEscape: () => {} });
  box.addEventListener("change", take);
  const row = panelRow("Largest piece", box, unitName("mm"));
  const joint = choiceSelect(() => joined(joint.value));
  const joints = panelRow("Joint type", joint);
  const look = textButton("Preview cuts", { click: () => { take(); preview(); } }); // (only when the preview was left, to work on the lines)
  look.style.cssText += ";display:block;width:100%;margin-top:8px";
  const back = textButton("Draw more cuts", { click: () => { take(); more(); } }); // (in the preview, where Preview cuts stands otherwise: back to the pen)
  back.style.cssText += ";display:block;width:100%;margin-top:8px";
  el.append(panelTitle("Split part"), row.el, joints.el, look, back, panelButtons({ label: "Cancel", click: cancel }, { label: "Apply cuts", click: () => { take(); apply(); } }));
  return {
    update: (max, kind = "", previewed = false) => {
      if (max !== null) {
        fillSelect(joint, [{ id: "", label: "None" }, ...SPLIT_JOINTS.map((id) => ({ id, label: NAMES[id] }))], kind);
        look.style.display = previewed ? "none" : "block";
        back.style.display = previewed ? "block" : "none";
      }
      if (max === shown) return;
      shown = max;
      el.style.display = max === null ? "none" : "block";
      if (max === null) return;
      box.value = max;
      if (row.unit.textContent !== unitName("mm")) row.unit.textContent = unitName("mm");
    },
  };
}
