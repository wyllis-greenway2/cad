// The brush's and the line editing's rows in the window of Views to 3D model (`dec_scan_views`), by Impression's names.
import { textButton } from "../../ui/look.ts";
import { panelRow } from "../../ui/panelkit.ts";
import { iconSvg } from "../../ui/icons.ts";
import { C, SPACE } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { unitName, lengthTypedText } from "../../shared/units.ts";

export type Kind = "push" | "pull" | "smooth" | "vee" | "gouge";
/** The brush as it is set: lengths in millimetres, `size` in pixels of the page. */
export interface Tool { on: boolean; kind: Kind; size: number; strength: number; width: number; deep: number; taper: boolean; along: boolean }
export const USUAL_TOOL: Tool = { on: false, kind: "push", size: 40, strength: 0.5, width: 4, deep: 2, taper: true, along: false };
export interface BrushSays {
  brush(change: Partial<Tool>): void; undo(): void; clear(): void;
  lines(on: boolean): void; lineWidth(mm: number): void; lineFlat(): void; lineGone(): void;
}
export interface BrushState { tool: Tool; strokes: number; editing: boolean; lineWidth: number; chosen: boolean }

export function createBrushRows(say: BrushSays) {
  const el = document.createElement("div");
  el.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.close};margin:${SPACE.close} 0`;
  const faded = (words: string): HTMLElement => { const d = document.createElement("div"); d.textContent = words; d.style.color = C.faded; return d; };
  const slider = (label: string, min: number, max: number, step: number, words: (v: number) => string, done: (v: number) => void) => {
    const input = document.createElement("input");
    input.type = "range"; input.min = String(min); input.max = String(max); input.step = String(step);
    const row = panelRow(label, input, " ");
    row.unit.style.cssText += ";width:8ch;flex:none;white-space:nowrap";
    input.addEventListener("input", () => { row.unit.textContent = words(Number(input.value)); });
    input.addEventListener("change", () => done(Number(input.value)));
    return { el: row.el, set: (v: number): void => { input.value = String(v); row.unit.textContent = words(v); } };
  };
  const mm = (v: number): string => `${lengthTypedText(v)} ${unitName("mm")}`;

  let on = false, editing = false;
  const brush = textButton("Brush", { click: () => say.brush({ on: !on }) });
  const kinds = document.createElement("div");
  kinds.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.close}`;
  const picks = ([["push", "brushSub", "Push in"], ["pull", "brushAdd", "Pull out"], ["smooth", "brushSmooth", "Smooth"], ["vee", "brushCrease", "V chisel"], ["gouge", "brushFlat", "Round gouge"]] as const).map(([id, icon, label]) => {
    const b = textButton("", { click: () => say.brush({ kind: id }) });
    b.innerHTML = iconSvg(icon); // i18n:ok markup
    const name = document.createElement("span");
    name.textContent = t(label);
    b.append(name);
    b.style.cssText += `;display:flex;flex:1 1 30%;flex-direction:column;align-items:center`;
    kinds.append(b);
    return { id, b };
  });
  const cutWide = slider(t("Cut width"), 1.5, 15, 0.5, mm, (v) => say.brush({ width: v }));
  const cutDeep = slider(t("Cut depth"), 0.2, 8, 0.2, mm, (v) => say.brush({ deep: v }));
  const tick = (label: string, set: (on: boolean) => void) => {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.addEventListener("change", () => set(input.checked));
    return { el: panelRow(label, input).el, input };
  };
  const taper = tick(t("Tapered ends"), (v) => say.brush({ taper: v })), along = tick(t("Only along the photo's lines"), (v) => say.brush({ along: v }));
  const size = slider(t("Brush size"), 5, 200, 1, String, (v) => say.brush({ size: v }));
  const strength = slider(t("Strength"), 5, 100, 5, (v) => `${v}%`, (v) => say.brush({ strength: v / 100 }));
  const undo = textButton("Undo", { click: () => say.undo() }), clear = textButton("Clear brush strokes", { click: () => say.clear() });
  const brushHelp = faded(t("Drag on the carving to brush, beside it to turn."));

  const edit = textButton("Edit lines", { click: () => say.lines(!editing) });
  const editHelp = faded(t("Drag a line up to pull it out, down to push it in."));
  const wide = slider(t("Line width"), 1, 12, 0.5, mm, (v) => say.lineWidth(v));
  const flat = textButton("Reset line", { click: () => say.lineFlat() }), gone = textButton("Remove line", { click: () => say.lineGone() });

  el.append(brush, brushHelp, kinds, cutWide.el, cutDeep.el, taper.el, along.el, size.el, strength.el, undo, clear, edit, editHelp, wide.el, flat, gone);
  return {
    el,
    show({ tool, strokes, editing: lines, lineWidth, chosen }: BrushState): void {
      on = tool.on; editing = lines;
      const cuts = tool.kind === "vee" || tool.kind === "gouge", shown = (e: HTMLElement, yes: boolean): void => { e.style.display = yes ? "" : "none"; };
      for (const [b, yes] of [[brush, on], [edit, editing]] as const) b.style.borderColor = yes ? C.teal : "";
      for (const e of [brushHelp, kinds, strength.el, size.el]) shown(e, on);
      for (const e of [cutWide.el, cutDeep.el, taper.el, along.el]) shown(e, on && cuts);
      shown(size.el, on && (!cuts || tool.along)); shown(strength.el, on && !cuts);
      if (on) kinds.style.display = "flex";
      for (const { id, b } of picks) b.style.borderColor = id === tool.kind ? C.teal : "";
      cutWide.set(tool.width); cutDeep.set(tool.deep); size.set(tool.size); strength.set(Math.round(tool.strength * 100));
      taper.input.checked = tool.taper; along.input.checked = tool.along;
      shown(undo, strokes > 0); shown(clear, on && strokes > 0);
      for (const e of [editHelp, wide.el]) shown(e, editing);
      wide.set(lineWidth);
      shown(flat, editing && chosen); shown(gone, editing && chosen);
    },
  };
}
