// The bar of the Sculpt tool (`dec_sculpt`): the brushes, their size and strength, how fine they make the triangles, and Undo, Cancel and Done. It stands over the view, where the other tool bars stand; the view itself is
// brushed (`main.ts`). The ring under the pointer shows how far the brush reaches.
import { floatingBarCss, smallPill } from "./previewbar.ts";
import { C, SPACE } from "../shared/style.ts";
import { settings } from "../shared/settings.ts";
import { t } from "../shared/i18n.ts";

export interface BrushChoice { brush: "add" | "sub" | "smooth" | "flat"; detail: "coarse" | "medium" | "fine"; radius: number; strength: number; mirror: boolean; wire: boolean }

export function createSculptBar(host: HTMLElement, say: { changed(): void; undo(): void; cancel(): void; done(): void }) {
  const choice: BrushChoice = { brush: "add", detail: "medium", radius: 5, strength: 0.4, mirror: false, wire: false };
  const bar = document.createElement("div");
  bar.style.cssText = floatingBarCss(settings.assembly.barLiftPx);
  bar.style.display = "none";
  bar.setAttribute("data-sculpt-bar", "");
  const ring = document.createElement("div");
  ring.style.cssText = `position:fixed;border:1.5px solid ${C.pale};outline:1px solid #000;border-radius:50%;pointer-events:none;display:none;transform:translate(-50%,-50%)`;
  const marks: [HTMLButtonElement, () => boolean][] = [];
  const refresh = (): void => { for (const [b, on] of marks) { const is = on(); b.setAttribute("aria-pressed", String(is)); b.style.outline = is ? `2px solid ${C.teal}` : "none"; } };
  const button = (label: string, press: () => void, on?: () => boolean): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.style.cssText = smallPill({}, "flex:none");
    b.addEventListener("click", () => { press(); refresh(); say.changed(); b.blur(); });
    if (on) marks.push([b, on]);
    bar.append(b);
    return b;
  };
  const slider = (label: string, value: (v: number) => void): HTMLInputElement => {
    const wrap = document.createElement("label");
    wrap.style.cssText = `display:flex;align-items:center;gap:${SPACE.tight}`;
    const name = document.createElement("span");
    name.textContent = label;
    const input = document.createElement("input");
    input.type = "range"; input.step = "0.5";
    input.style.width = "90px";
    input.addEventListener("input", () => { value(Number(input.value)); say.changed(); });
    input.addEventListener("pointerup", () => input.blur());
    wrap.append(name, input);
    bar.append(wrap);
    return input;
  };
  for (const [id, label] of [["add", "Add material"], ["sub", "Remove material"], ["smooth", "Smooth"], ["flat", "Flatten"]] as const) button(label, () => { choice.brush = id; }, () => choice.brush === id);
  const size = slider("Brush size", (v) => { choice.radius = v; }), strength = slider("Strength", (v) => { choice.strength = v / 100; });
  for (const [id, label] of [["coarse", "Coarse"], ["medium", "Medium"], ["fine", "Fine"]] as const) button(label, () => { choice.detail = id; }, () => choice.detail === id);
  button("Mirror", () => { choice.mirror = !choice.mirror; }, () => choice.mirror);
  button("Show triangles", () => { choice.wire = !choice.wire; }, () => choice.wire);
  const count = document.createElement("span");
  bar.append(count);
  const undo = button("Undo", () => say.undo());
  button("Cancel", () => say.cancel());
  button("Done", () => say.done());
  host.append(bar, ring);
  for (const ev of ["pointerdown", "pointerup", "pointermove", "wheel"]) bar.addEventListener(ev, (e) => e.stopPropagation()); // (the view behind does not take them)

  return {
    choice,
    /** `half`: half the largest length of what is brushed */
    show(half: number): void {
      size.min = "1"; size.max = String(Math.max(3, Math.round(half / 2)));
      choice.radius = Math.max(1, Math.round(half / 5));
      size.value = String(choice.radius);
      strength.min = "5"; strength.max = "100"; strength.value = String(choice.strength * 100);
      bar.style.display = "flex";
      refresh();
    },
    hide(): void { bar.style.display = "none"; ring.style.display = "none"; },
    counted(n: { triangles: number; most: number; full: boolean }, canUndo: boolean): void {
      count.textContent = n.full ? t("triangle limit reached: the brush shapes but adds no detail") : t("{0} of {1} triangles", n.triangles.toLocaleString("en-US"), n.most.toLocaleString("en-US"));
      undo.disabled = !canUndo;
    },
    /** the brush's reach under the pointer (page pixels); null takes it away */
    ringAt(p: { x: number; y: number; px: number } | null): void {
      if (!p) { ring.style.display = "none"; return; }
      Object.assign(ring.style, { display: "block", left: `${p.x}px`, top: `${p.y}px`, width: `${p.px}px`, height: `${p.px}px` });
    },
  };
}
