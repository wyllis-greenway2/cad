// The window of the Connect tool (`dec_connect_tool`), made of the same pieces as the other tools' (`panelkit.ts`): the lip is already on the model, and each number typed makes it again.
import { panelShell, panelTitle, panelRow, numberInput, choiceSelect, fillSelect, noteBox, setNote, panelButtons } from "./panelkit.ts";
import { lengthTypedText, typedLength, unitName } from "../shared/units.ts";
import type { LipValues } from "../interaction/connect.ts";

export interface ConnectPanel { open(v: LipValues): void; say(text: string | null): void; close(): void }

export function createConnectPanel(host: HTMLElement, change: (v: LipValues) => void, done: () => void, cancel: () => void): ConnectPanel {
  const el = panelShell(host, "connect", () => done()); // (closing the window keeps the lip)
  el.style.display = "none";
  let values: LipValues = { width: 0, height: 0, gap: 0, flip: false };
  const read = (): void => {
    const [width, height, gap] = [boxes.width, boxes.height, boxes.gap].map((b) => typedLength(b.value));
    if (width == null || height == null || gap == null) return;
    const next = { width, height, gap, flip: side.value === "second" };
    if (JSON.stringify(next) === JSON.stringify(values)) return;
    values = next;
    change(next);
  };
  const box = (): HTMLInputElement => {
    const b = numberInput({ onInput: () => {}, onEnter: read, onEscape: cancel });
    b.addEventListener("change", read);
    return b;
  };
  const boxes = { width: box(), height: box(), gap: box() };
  const side = choiceSelect(read);
  const rows = [panelRow("Width", boxes.width, unitName("mm")), panelRow("Height", boxes.height, unitName("mm")), panelRow("Gap", boxes.gap, unitName("mm"))];
  const note = noteBox("warn");
  setNote(note, null);
  el.append(panelTitle("Connect"), note, panelRow("Lip on", side).el, ...rows.map((r) => r.el), panelButtons({ label: "Cancel", click: cancel }, { label: "Done", click: () => { read(); done(); } }));
  return {
    open: (v) => {
      values = v;
      for (const k of ["width", "height", "gap"] as const) boxes[k].value = lengthTypedText(v[k]);
      for (const r of rows) r.unit.textContent = unitName("mm");
      fillSelect(side, [{ id: "first", label: "First face" }, { id: "second", label: "Second face" }], v.flip ? "second" : "first");
      el.style.display = "block";
    },
    say: (text) => setNote(note, text),
    close: () => { el.style.display = "none"; },
  };
}
