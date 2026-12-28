// The window of the Connect tool (`dec_connect_tool`), made of the same pieces as the other tools' (`panelkit.ts`): the lip is already on the model, and each number typed makes it again.
import { panelShell, panelTitle, panelRow, numberInput, choiceSelect, fillSelect, noteBox, setNote, panelButtons } from "./panelkit.ts";
import { lengthTypedText, typedLength, unitName } from "../shared/units.ts";
import type { LipValues, ConnectKind } from "../interaction/connect.ts";
import type { Layout } from "../interaction/connectlayout.ts";
import type { PlaceSpec } from "../interaction/engine.ts";
import { textButton } from "./look.ts";
import { settings } from "../shared/settings.ts";

export interface ConnectPanel { /** the box that has a change made to every joint of the cut this one is of: shown for such a joint, ticked at first */ all(show: boolean): void; allOn(): boolean; open(v: LipValues, kinds: ConnectKind[]): void; /** the numbers the person has typed, which a change of type keeps */ typed: Set<"width" | "height" | "gap" | "count" | "snap" | "shape" | "turn">; say(text: string | null): void; /** only the window and what to select, until the faces are picked */ wait(text: string): void; close(): void; /** the places of the parts that have their own; null: this type has none */ lay(l: Layout | null, kind: ConnectKind, rim?: boolean): void; /** where a face of a different size goes on the larger one; null: nothing to place */ place(spec: PlaceSpec | null): void; /** more buttons, or none */ extra(buttons: readonly { label: string; click: () => void }[]): void; /** the thickness of a part made to mate; null: none is made */ thickness(value: number | null, change?: (v: number) => void): void }

/** Per joint: the first and second numbers' names ("" for none), and which of gap, snap catch, count and the raised side it has. */
const SHOWN: Record<ConnectKind, [string, string, string]> = {
  lip: ["Width", "Height", "gsf"], tongue: ["Width", "Height", "gsf"], pegs: ["Diameter", "Height", "gcf"], pins: ["Diameter", "Depth", "gc"],
  hook: ["Width", "Length", "gscf"], rail: ["Width", "Height", "gf"], finger: ["", "", "gc"], dovetail: ["", "", "gc"], mitre: ["Spline", "", "g"],
  halflap: ["", "Length", "g"], scarf: ["", "Length", "g"], fingerscarf: ["", "Length", "gc"],
};
export const NAMES: Record<ConnectKind, string> = {
  lip: "Lip", tongue: "Tongue and groove", pegs: "Pegs and sockets", pins: "Loose pins", hook: "Snap hooks", rail: "Sliding dovetail", finger: "Finger joint", dovetail: "Dovetail joint",
  mitre: "Mitre with spline", halflap: "Half-lap", scarf: "Scarf", fingerscarf: "Finger scarf",
};

export function createConnectPanel(host: HTMLElement, change: (v: LipValues) => void, done: () => void, cancel: () => void, relay: (l: Layout) => void, reset: () => void, replaced: (s: PlaceSpec) => void): ConnectPanel {
  const el = panelShell(host, "connect", () => done()); // (closing the window keeps the lip)
  el.style.display = "none";
  let values: LipValues = { kind: "lip", width: 0, height: 0, gap: 0, count: 2, snap: 0, flip: false };
  const typed = new Set<"width" | "height" | "gap" | "count" | "snap" | "shape" | "turn">();
  const read = (): void => {
    const [width, height, gap, snap] = [boxes.width, boxes.height, boxes.gap, boxes.snap].map((b) => typedLength(b.value));
    const count = Math.round(Number(boxes.count.value));
    const turn = Number(hexTurn.value);
    if (width == null || height == null || gap == null || snap == null || snap < 0 || !(count >= 1) || !Number.isFinite(turn)) return;
    const next = { kind: type.value as ConnectKind, width, height, gap, count, snap, flip: side.value === "second", shape: shape.value === "hex" ? "hex" as const : "round" as const, turn };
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
  const shape = choiceSelect(() => { typed.add("shape"); read(); });
  const hexTurn = numberInput({ onInput: () => { typed.add("turn"); }, onEnter: read, onEscape: cancel });
  hexTurn.addEventListener("change", read);
  const shaped = panelRow("Shape", shape), turned = panelRow("Turn", hexTurn, "°");
  const rows = [panelRow("Width", boxes.width, unitName("mm")), panelRow("Height", boxes.height, unitName("mm")), panelRow("Gap", boxes.gap, unitName("mm"))];
  const counted = panelRow("Count", boxes.count), snapped = panelRow("Snap catch", boxes.snap, unitName("mm")), sided = panelRow("Raised side", side);
  const note = noteBox("warn");
  const every1 = document.createElement("input");
  every1.type = "checkbox";
  every1.addEventListener("change", () => change(values));
  const everyRow = panelRow("All joints of this cut", every1);
  everyRow.el.style.display = "none";
  setNote(note, null);
  // where the parts stand (`connectlayout.ts`): the Fastener tool's patterns, by number or spacing; each part is then dragged in the view
  let layout: Layout | null = null;
  const relaid = (): void => {
    if (!layout) return;
    const length = (b: HTMLInputElement, was: number): number => typedLength(b.value) ?? was;
    const next: Layout = {
      pattern: pattern.value as Layout["pattern"], by: by.value as Layout["by"],
      count: Math.max(1, Math.min(100, Math.round(Number(inCount.value)) || layout.count)), every: length(every, layout.every), inset: Math.max(0, length(inset, layout.inset)),
      rows: Math.max(1, Math.min(20, Math.round(Number(inRows.value)) || layout.rows)), rowGap: length(rowGap, layout.rowGap), angle: Number.isFinite(Number(angle.value)) ? Number(angle.value) : layout.angle,
      moved: layout.moved, removed: layout.removed,
    };
    if (JSON.stringify(next) === JSON.stringify(layout)) return;
    if (next.pattern === "auto" && layout.pattern !== "auto") Object.assign(next, { inset: settings.fastener.inset, every: settings.fastener.spacing });
    layout = { ...next, moved: {}, removed: [] }; // (the rules changed: the places are made again)
    relay(layout);
  };
  const laidBox = (): HTMLInputElement => { const b = numberInput({ onInput: () => {}, onEnter: relaid, onEscape: cancel }); b.addEventListener("change", relaid); return b; };
  const pattern = choiceSelect(relaid), by = choiceSelect(relaid);
  const inCount = laidBox(), every = laidBox(), inset = laidBox(), inRows = laidBox(), rowGap = laidBox(), angle = laidBox();
  const laidRows = {
    pattern: panelRow("Pattern", pattern), by: panelRow("Spacing", by), count: panelRow("Number", inCount), every: panelRow("Every", every, unitName("mm")), inset: panelRow("Inset", inset, unitName("mm")),
    rows: panelRow("Rows", inRows), rowGap: panelRow("Row spacing", rowGap, unitName("mm")), angle: panelRow("Angle", angle, "°"),
  };
  const laidForm = document.createElement("div");
  laidForm.append(...Object.values(laidRows).map((r) => r.el), textButton("Reset positions", { click: reset }));
  laidForm.style.display = "none";
  // where a face of a different shape goes on the larger one: dragged in the view, or typed here
  let spot: PlaceSpec | null = null;
  const respot = (): void => {
    if (!spot) return;
    const d = (b: HTMLInputElement, was: number): number => typedLength(b.value) ?? was;
    const next: PlaceSpec = { x: { mode: fromX.value as PlaceSpec["x"]["mode"], d: d(dx, spot.x.d) }, y: { mode: fromY.value as PlaceSpec["y"]["mode"], d: d(dy, spot.y.d) }, deg: Number.isFinite(Number(turn.value)) ? Number(turn.value) : spot.deg };
    if (JSON.stringify(next) === JSON.stringify(spot)) return;
    spot = next;
    replaced(next);
  };
  const spotBox = (): HTMLInputElement => { const b = numberInput({ onInput: () => {}, onEnter: respot, onEscape: cancel }); b.addEventListener("change", respot); return b; };
  const fromX = choiceSelect(respot), fromY = choiceSelect(respot), dx = spotBox(), dy = spotBox(), turn = spotBox();
  const spotRows = [panelRow("Across", fromX), panelRow("Distance", dx, unitName("mm")), panelRow("Up", fromY), panelRow("Distance", dy, unitName("mm")), panelRow("Turn", turn, "°")];
  const spotForm = document.createElement("div"), spotNote = noteBox("info");
  setNote(spotNote, "Drag the outline to where it goes. Click an edge to measure from it.");
  spotForm.append(spotNote, ...spotRows.map((r) => r.el));
  spotForm.style.display = "none";
  const more = document.createElement("div");
  let thickened: ((v: number) => void) | null = null;
  const thick = numberInput({ onInput: () => {}, onEnter: () => rethick(), onEscape: cancel });
  const rethick = (): void => { const v = typedLength(thick.value); if (v !== null && v > 0) thickened?.(v); };
  thick.addEventListener("change", rethick);
  const thickRow = panelRow("Part thickness", thick, unitName("mm"));
  thickRow.el.style.display = "none";
  const prompt = noteBox("info"), typeRow = panelRow("Type", type);
  setNote(prompt, null);
  const form = document.createElement("div");
  form.append(everyRow.el, typeRow.el, sided.el, shaped.el, turned.el, ...rows.map((r) => r.el), snapped.el, counted.el, laidForm, spotForm);
  el.append(panelTitle("Connect"), prompt, note, form, thickRow.el, more, panelButtons({ label: "Cancel", click: cancel }, { label: "Done", click: () => { read(); done(); } }));
  return {
    typed,
    all: (show) => { everyRow.el.style.display = show ? "" : "none"; every1.checked = show; },
    allOn: () => every1.checked,
    open: (v, kinds) => {
      values = v;
      for (const k of ["width", "height", "gap", "snap"] as const) boxes[k].value = lengthTypedText(v[k]);
      boxes.count.value = String(v.count);
      for (const r of [...rows, snapped]) r.unit.textContent = unitName("mm");
      // which numbers each joint has, and what the first two are called
      const [first, second, has] = SHOWN[v.kind];
      const pin = v.kind === "pegs" || v.kind === "pins", hex = pin && v.shape === "hex";
      shaped.el.style.display = pin ? "" : "none";
      turned.el.style.display = hex ? "" : "none";
      fillSelect(shape, [{ id: "round", label: "Round" }, { id: "hex", label: "Hexagon" }], v.shape ?? "round");
      hexTurn.value = String(v.turn ?? 0);
      rows[0]!.label.textContent = hex ? "Across flats" : first;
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
    place: (s) => {
      spot = s;
      spotForm.style.display = s ? "" : "none";
      if (!s) return;
      const ways = [{ id: "c", label: "Centred" }, { id: "lo", label: "From one edge" }, { id: "hi", label: "From the other edge" }];
      fillSelect(fromX, ways, s.x.mode); fillSelect(fromY, ways, s.y.mode);
      dx.value = lengthTypedText(s.x.d); dy.value = lengthTypedText(s.y.d); turn.value = String(s.deg);
    },
    extra: (buttons) => { more.replaceChildren(...buttons.map((b) => textButton(b.label, { click: b.click }))); },
    thickness: (value, change) => { thickened = change ?? null; thickRow.el.style.display = value === null ? "none" : ""; if (value !== null) thick.value = lengthTypedText(value); },
    lay: (l, kind, rim) => {
      layout = l;
      laidForm.style.display = l ? "" : "none";
      if (!l) return;
      counted.el.style.display = "none"; // (the number is one of the layout's)
      fillSelect(pattern, [...(rim ? [] : [{ id: "auto", label: "Automatic" }]), { id: "outline", label: "Around the edges" }, { id: "midline", label: "Along the middle" }, { id: "edge", label: "Along one edge" }], l.pattern);
      fillSelect(by, [{ id: "count", label: "Number" }, { id: "distance", label: "Every" }], l.by);
      for (const [b, v] of [[every, l.every], [inset, l.inset], [rowGap, l.rowGap]] as const) b.value = lengthTypedText(v);
      for (const r of [laidRows.every, laidRows.inset, laidRows.rowGap]) r.unit.textContent = unitName("mm");
      inCount.value = String(l.count); inRows.value = String(l.rows); angle.value = String(l.angle);
      const rail = kind === "rail";
      for (const [row, shown] of [[laidRows.pattern, !rail], [laidRows.by, !rail], [laidRows.count, rail || l.by === "count"], [laidRows.every, !rail && l.by === "distance"], [laidRows.inset, !rail], [laidRows.rows, !rail], [laidRows.rowGap, rail || l.rows > 1], [laidRows.angle, rail || kind === "hook"]] as const) row.el.style.display = shown ? "" : "none";
    },
  };
}
