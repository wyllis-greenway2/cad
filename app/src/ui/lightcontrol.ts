// Where the light comes from in the world view: a slider round the view, and a button back to the usual place. It is one setting for the whole app,
// shown in its own small window (the ⋯ list) and among Scan 3's rows.
import { textButton } from "./look.ts";
import { panelShell, panelTitle, panelRow } from "./panelkit.ts";
import { t } from "../shared/i18n.ts";

/** The usual place, in the slider's degrees. */
const USUAL = 128;
export interface Light { now(): number | null; set(turn: number | null): void }

export function lightRows(light: Light): { els: HTMLElement[]; sync(): void } {
  const slider = document.createElement("input");
  slider.type = "range"; slider.min = "0"; slider.max = "359"; slider.step = "1";
  const row = panelRow(t("Light direction"), slider);
  const sync = (): void => { slider.value = String(light.now() ?? USUAL); };
  slider.addEventListener("input", () => light.set(Number(slider.value)));
  const usual = textButton("Usual light", { click: () => { light.set(null); sync(); } });
  sync();
  return { els: [row.el, usual], sync };
}

export function createLightCard(host: HTMLElement, light: Light): { open(): void } {
  const card = panelShell(host, "light", () => close(), undefined, "left");
  const close = (): void => { card.style.display = "none"; };
  const rows = lightRows(light);
  card.append(panelTitle(t("Light direction")), ...rows.els, textButton("Close", { click: close }));
  return { open: () => { rows.sync(); card.style.display = "block"; } };
}
