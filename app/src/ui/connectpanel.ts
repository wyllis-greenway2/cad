// The window of the Connect tool (`dec_connect_tool`), made of the same pieces as the other tools' (`panelkit.ts`): the lip is already on the model, and each number typed makes it again.
import { panelShell, panelTitle, panelRow, numberInput, choiceSelect, fillSelect, noteBox, setNote, panelButtons } from "./panelkit.ts";
import { lengthTypedText, typedLength, unitName } from "../shared/units.ts";
import type { LipValues, ConnectKind } from "../interaction/connect.ts";

export interface ConnectPanel { open(v: LipValues, kinds: ConnectKind[]): void; /** the numbers the person has typed, which a change of type keeps */ typed: Set<"width" | "height" | "gap" | "count" | "snap">; say(text: string | null): void; /** only the window and what to select, until the faces are picked */ wait(text: string): void; close(): void }

/** Per joint: the first and second numbers' names ("" for none), and which of gap, snap catch, count and the raised side it has. */
const SHOWN: Record<ConnectKind, [string, string, string]> = {
  lip: ["Width", "Height", "gsf"], tongue: ["Width", "Height", "gsf"], pegs: ["Diameter", "Height", "gcf"], pins: ["Diameter", "Depth", "gc"],
  hook: ["Width", "Length", "gscf"], rail: ["Width", "Height", "gf"], finger: ["", "", "gc"], dovetail: ["", "", "gc"], mitre: ["Spline", "", "g"],
  halflap: ["", "Length", "g"], scarf: ["", "Length", "g"], fingerscarf: ["", "Length", "gc"],
};
const NAMES: Record<ConnectKind, string> = {
  lip: "Lip", tongue: "Tongue and groove", pegs: "Pegs and sockets", pins: "Loose pins", hook: "Snap hooks", rail: "Sliding dovetail", finger: "Finger joint", dovetail: "Dovetail joint",
  mitre: "Mitre with spline", halflap: "Half-lap", scarf: "Scarf", fingerscarf: "Finger scarf",
};

export function createConnectPanel(host: HTMLElement, change: (v: LipValues) => void, done: () => void, cancel: () => void): ConnectPanel {
  const el = panelShell(host, "connect", () => done()); // (closing the window keeps the lip)
  el.style.display = "none";
  let values: LipValues = { kind: "lip", width: 0, height: 0, gap: 0, count: 2, snap: 0, flip: false };
  const typed = new Set<"width" | "height" | "gap" | "count" | "snap">();
  const read = (): void => {
    const [width, height, gap, snap] = [boxes.width, boxes.height, boxes.gap, boxes.snap].map((b) => typedLength(b.value));
    const count = Math.round(Number(boxes.count.value));
    if (width == null || height == null || gap == null || snap == null || snap < 0 || !(count >= 1)) return;
    const next = { kind: type.value as ConnectKind, width, height, gap, count, snap, flip: side.value === "second" };
    if (JSON.stringify(next) === JSON.stringify(values)) return;
    values = next;
    change(next);
  };
  const box = (key: "width" | "height" | "gap" | "count" | "snap"): HTMLInputElement => {
    const b = numberInput({ onInput: () => { typed.add(key); }, onEnter: read, onEscape: cancel });
    b.addEventListener("change", read);
    return b;
  };
  const boxes = { width: box("width"), height: box("height"), gap: box("gap"), count: box("count"), snap: box("snap") };
  const side = choiceSelect(read), type = choiceSelect(read);
  const rows = [panelRow("Width", boxes.width, unitName("mm")), panelRow("Height", boxes.height, unitName("mm")), panelRow("Gap", boxes.gap, unitName("mm"))];
  const counted = panelRow("Count", boxes.count), snapped = panelRow("Snap catch", boxes.snap, unitName("mm")), sided = panelRow("Raised side", side);
  const note = noteBox("warn");
  setNote(note, null);
  const prompt = noteBox("info"), typeRow = panelRow("Type", type);
  setNote(prompt, null);
  const form = document.createElement("div");
  form.append(typeRow.el, sided.el, ...rows.map((r) => r.el), snapped.el, counted.el);
  el.append(panelTitle("Connect"), prompt, note, form, panelButtons({ label: "Cancel", click: cancel }, { label: "Done", click: () => { read(); done(); } }));
  return {
    typed,
    open: (v, kinds) => {
      values = v;
      for (const k of ["width", "height", "gap", "snap"] as const) boxes[k].value = lengthTypedText(v[k]);
      boxes.count.value = String(v.count);
      for (const r of [...rows, snapped]) r.unit.textContent = unitName("mm");
      // which numbers each joint has, and what the first two are called
      const [first, second, has] = SHOWN[v.kind];
      rows[0]!.label.textContent = first;
      rows[1]!.label.textContent = second;
      [rows[0]!.el, rows[1]!.el, rows[2]!.el, snapped.el, counted.el].forEach((r, i) => { r.style.display = [first, second, has.includes("g"), has.includes("s"), has.includes("c")][i] ? "" : "none"; });
      sided.el.style.display = has.includes("f") ? "" : "none";
      fillSelect(type, kinds.map((id) => ({ id, label: NAMES[id] })), v.kind);
      fillSelect(side, [{ id: "first", label: "First face" }, { id: "second", label: "Second face" }], v.flip ? "second" : "first");
      setNote(prompt, null);
      form.style.display = "";
      el.style.display = "block";
    },
    wait: (text) => { setNote(prompt, text); setNote(note, null); form.style.display = "none"; el.style.display = "block"; },
    say: (text) => setNote(note, text),
    close: () => { el.style.display = "none"; },
  };
}
