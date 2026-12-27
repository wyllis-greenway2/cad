// The window of a body's colour and finish (`dec_look_controls`), and the button of the bottom bar that opens it while a body is selected. It only shows and reports.
import { pillCss, onPress, textButton } from "./look.ts";
import { panelShell, panelTitle, panelRow, noteBox, setNote } from "./panelkit.ts";
import { iconSvg } from "./icons.ts";
import { C, CONTROL, SPACE, lineOf } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";

export interface LookSays {
  /** "#rrggbb", or null for the usual grey */ colour(hex: string | null): void;
  /** 0 matte to 100 glossy, or null for usual */ finish(v: number | null): void;
}
export interface LookShown { colour: string | null; finish: number | null; /** all bodies are being drawn with one finish */ overridden: boolean }

export function createLookCard(host: HTMLElement, bar: HTMLElement, swatches: readonly { label: string; hex: string | null }[], usualGrey: string, say: LookSays) {
  const card = panelShell(host, "look", () => close(), undefined, "left");
  const close = (): void => { card.style.display = "none"; };
  const note = noteBox("info");
  const grid = document.createElement("div");
  grid.style.cssText = `display:grid;grid-template-columns:repeat(6,1fr);gap:${SPACE.close};margin:${SPACE.close} 0`;
  for (const s of swatches) {
    const b = document.createElement("button");
    b.type = "button"; b.title = t(s.label); b.setAttribute("aria-label", t(s.label));
    b.style.cssText = `height:30px;border-radius:50%;border:${lineOf(C.line, "bold")};background:${s.hex ?? usualGrey};cursor:pointer;padding:0`;
    onPress(b, () => say.colour(s.hex));
    grid.appendChild(b);
  }
  const own = document.createElement("input");
  own.type = "color";
  own.addEventListener("change", () => say.colour(own.value));
  const ownRow = panelRow(t("Own colour"), own);
  const finish = document.createElement("input");
  finish.type = "range"; finish.min = "0"; finish.max = "100"; finish.step = "5";
  finish.addEventListener("change", () => say.finish(Number(finish.value)));
  const finishRow = panelRow(t("Matte or gloss"), finish);
  const usual = textButton("Usual finish", { click: () => say.finish(null) });
  card.append(panelTitle(t("Colour and finish")), note, grid, ownRow.el, finishRow.el, usual, textButton("Close", { click: close }));

  const button = document.createElement("button");
  button.type = "button";
  button.innerHTML = iconSvg("palette");
  button.title = t("Colour and finish"); button.setAttribute("aria-label", button.title);
  button.style.cssText = `${pillCss()};flex:none;align-self:center;width:${CONTROL.small}px;justify-content:center;display:none`;
  const open = (): void => { last = ""; card.style.display = "block"; };
  onPress(button, () => (card.style.display === "none" ? open() : close()));
  bar.appendChild(button);
  let last = "";
  return {
    els: [button],
    open,
    /** `shown`: what the selected body has; null when no body is selected. */
    update(shown: LookShown | null): void {
      button.style.display = shown ? "inline-flex" : "none";
      if (shown) button.dataset.on = "1"; else delete button.dataset.on;
      if (!shown) { if (card.style.display !== "none") close(); return; }
      const key = JSON.stringify(shown);
      if (card.style.display === "none" || key === last) return;
      last = key;
      own.value = shown.colour ?? usualGrey;
      finish.value = String(shown.finish ?? 50);
      setNote(note, shown.overridden ? "The All parts knob (beside XYZ) is covering each part's own finish." : null);
    },
  };
}
