// The sliders of the light and the picture (`dec_look_controls`): the rows of the window that the sun button opens (not in Settings: what they change is judged against the model), each with a button back to the default.
import { textButton, ruledRowCss } from "./look.ts";
import { panelShell, panelTitle } from "./panelkit.ts";
import { C, SPACE } from "../shared/style.ts";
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

/** The window of the sliders, opened from the sun button of the XYZ column or the View ring. It stands at the right, so a window at the left (Scan 3's) stays. */
export function createLookMenu(host: HTMLElement, sliders: readonly LookSlider[], reset: () => void) {
  const card = panelShell(host, "lightmenu", () => close(), undefined, "right");
  const close = (): void => { card.style.display = "none"; };
  const rows = lookRows(sliders, reset);
  card.append(panelTitle(t("Light and quality"), "right"), ...rows.els, textButton("Close", { click: close }));
  return {
    toggle(): void { if (card.style.display === "none") { rows.sync(); card.style.display = "block"; } else close(); },
    /** `away`: a sheet is open, which has no light. */
    update(away: boolean): void {
      if (away) close();
      if (card.style.display !== "none") rows.sync();
    },
  };
}
