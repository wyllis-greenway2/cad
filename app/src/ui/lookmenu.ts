// The sliders of the light and the picture (`dec_look_controls`): the same rows in the window that opens beside the XYZ column and in the Settings page, each with a button back to the default.
import { textButton, onPress, pillCss, ruledRowCss } from "./look.ts";
import { panelShell, panelTitle } from "./panelkit.ts";
import { C, LAYER, SPACE, TEXT_SIZE } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";

export interface LookSlider {
  label: string;
  min: number; max: number; step: number;
  now(): number; set(v: number): void;
  words(v: number): string;
}

/** The rows and the button back to the default; `sync` shows the values as they are now. */
export function lookRows(sliders: readonly LookSlider[], reset: () => void): { els: HTMLElement[]; sync(): void } {
  const rows = sliders.map((s) => {
    const row = document.createElement("div");
    row.style.cssText = ruledRowCss("", true);
    const head = document.createElement("div");
    head.style.cssText = `display:flex;justify-content:space-between;gap:${SPACE.row}`;
    const name = document.createElement("span"), said = document.createElement("span");
    name.textContent = t(s.label);
    said.style.color = C.faded;
    head.append(name, said);
    const input = document.createElement("input");
    input.type = "range"; input.min = String(s.min); input.max = String(s.max); input.step = String(s.step);
    input.setAttribute("aria-label", t(s.label));
    input.style.cssText = `width:100%;margin:${SPACE.tight} 0 0;touch-action:pan-y`;
    // (the keys are the slider's own while it has them: they do not turn the view)
    input.addEventListener("keydown", (e) => { if (e.key.startsWith("Arrow")) e.stopPropagation(); });
    let last = "";
    const sync = (): void => {
      const v = s.now(), words = s.words(v), key = `${v}|${words}`;
      if (key === last) return;
      last = key;
      input.value = String(v);
      said.textContent = t(words);
      input.setAttribute("aria-valuetext", t(words));
    };
    input.addEventListener("input", () => { s.set(Number(input.value)); sync(); });
    row.append(head, input);
    sync();
    return { row, sync };
  });
  const sync = (): void => { for (const r of rows) r.sync(); };
  return { els: [...rows.map((r) => r.row), textButton("Back to default", { click: () => { reset(); sync(); } })], sync };
}

/** The window of the sliders, and the button beside the XYZ column that opens it. It stands at the right, so a window at the left (Scan 3's) stays. */
export function createLookMenu(host: HTMLElement, sliders: readonly LookSlider[], reset: () => void) {
  const card = panelShell(host, "lightmenu", () => close(), undefined, "right");
  const close = (): void => { card.style.display = "none"; };
  const rows = lookRows(sliders, reset);
  card.append(panelTitle(t("Light and quality"), "right"), ...rows.els, textButton("Close", { click: close }));
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = t("Light and quality");
  button.style.cssText = `${pillCss()};position:fixed;display:none;z-index:${LAYER.topButton};font-size:${TEXT_SIZE.note};white-space:nowrap`;
  for (const type of ["pointerdown", "pointerup", "wheel", "contextmenu"]) button.addEventListener(type, (e) => e.stopPropagation());
  onPress(button, () => { if (card.style.display === "none") { rows.sync(); card.style.display = "block"; } else close(); });
  host.appendChild(button);
  return {
    /** `beside`: the box of the XYZ column while it is open, or null. */
    update(beside: { left: number; bottom: number } | null): void {
      button.style.display = beside ? "inline-flex" : "none";
      if (beside) {
        button.style.right = `${Math.max(8, window.innerWidth - beside.left + 8)}px`;
        button.style.bottom = `${window.innerHeight - beside.bottom}px`;
      }
      if (card.style.display !== "none") rows.sync();
    },
  };
}
