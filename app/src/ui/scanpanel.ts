// The Scan part screen (`dec_scan_part`): the photo with what was traced drawn over it, and a panel with the Cleanup dial, the part's width
// and the way out. It shows what it is told and says what the person did.
import { textButton, guardOpenClicks } from "./look.ts";
import { panelShell, panelTitle, panelRow, numberInput, noteBox, setNote, panelButtons } from "./panelkit.ts";
import { C, LAYER, SPACE, fontOf } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";
import { unitName } from "../shared/units.ts";

export interface ScanSays { choose(): void; cleanup(level: number): void; make(width: string): void; close(): void }
export interface ScanShown { picture: HTMLCanvasElement | null; lines: [number, number][][]; note: string | null }

export function createScanPanel(host: HTMLElement, steps: readonly string[], say: ScanSays) {
  const veil = document.createElement("div");
  veil.style.cssText = `position:fixed;inset:0;display:none;background:${C.paper};z-index:${LAYER.dialog};font:${fontOf("page")}`;
  const view = document.createElement("canvas");
  view.style.cssText = `position:absolute;right:${SPACE.loose};top:50%;transform:translateY(-50%);max-width:calc(100% - 340px);max-height:90%`;
  const card = panelShell(veil, "scan", () => say.close(), veil, "left");
  card.style.zIndex = LAYER.dialogCard;
  const armed = guardOpenClicks(veil);
  host.appendChild(veil);
  veil.append(view);

  const note = noteBox("info");
  const choose = textButton("Choose photo…", { click: () => say.choose() });
  const dial = document.createElement("input");
  dial.type = "range"; dial.min = "0"; dial.max = String(steps.length - 1); dial.step = "1";
  const dialRow = panelRow(t("Cleanup"), dial);
  dial.addEventListener("input", () => { dialRow.hint.textContent = t(steps[Number(dial.value)]!); });
  dial.addEventListener("change", () => say.cleanup(Number(dial.value)));
  const width = numberInput({ onInput: () => {}, onEnter: () => say.make(width.value), onEscape: () => say.close() });
  const widthRow = panelRow(t("Width"), width, unitName("mm"));
  const setUnit = (): void => { widthRow.unit.textContent = unitName("mm"); }; // (the setting may have changed since the panel was built)
  const buttons = panelButtons({ label: "Cancel", click: () => say.close() }, { label: "Make sketch", click: () => say.make(width.value) });
  card.append(panelTitle(t("Scan part")), note, choose, dialRow.el, widthRow.el, buttons);

  // while the screen is open its keys and pointers are its own: nothing reaches the model
  const onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.type === "keydown" && e.key === "Escape") { e.preventDefault(); say.close(); }
    // (Enter is answered here: a key stopped at the window never reaches the box)
    else if (e.type === "keydown" && e.key === "Enter" && !e.repeat && !(e.target instanceof HTMLButtonElement) && widthRow.el.style.display !== "none") { e.preventDefault(); say.make(width.value); }
  };
  for (const type of ["pointerdown", "wheel", "contextmenu"]) veil.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });

  return {
    open(level: number, widthText: string): void {
      armed();
      dial.value = String(level);
      dialRow.hint.textContent = t(steps[level]!);
      width.value = widthText;
      setUnit();
      veil.style.display = card.style.display = "block";
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("keyup", onKey, true);
    },
    close(): void {
      veil.style.display = card.style.display = "none";
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
    },
    show(v: ScanShown): void {
      setNote(note, v.note);
      view.style.display = v.picture ? "block" : "none";
      for (const el of [dialRow.el, widthRow.el]) el.style.display = v.picture && v.lines.length ? "block" : "none";
      if (!v.picture) return;
      view.width = v.picture.width;
      view.height = v.picture.height;
      const g = view.getContext("2d")!;
      g.drawImage(v.picture, 0, 0);
      g.lineJoin = "round";
      const wide = Math.max(2, v.picture.width / 350);
      for (const [colour, extra] of [[C.paper, 2], [C.teal, 0]] as const) {
        g.strokeStyle = colour.startsWith("var(") ? getComputedStyle(veil).getPropertyValue(colour.slice(4, -1)) : colour;
        g.lineWidth = wide + extra;
        for (const line of v.lines) { g.beginPath(); line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
      }
    },
  };
}
