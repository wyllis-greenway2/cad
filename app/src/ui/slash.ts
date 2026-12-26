// What the Slash tool shows (`dec_slash`): the drag as it is drawn, and under the view two buttons for the slash just made: how it was fitted (a press tries the next) and which side it takes.
import { onPress, textButton } from "./look.ts";
import { C, LAYER } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";
type SlashKind = "flat" | "arc" | "spline";

const WORDS: Record<SlashKind, string> = { flat: "Cut: flat", arc: "Cut: arc", spline: "Cut: spline" };

export function createSlashUi(host: HTMLElement, press: (what: "kind" | "side") => void) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "polyline");
  svg.style.cssText = `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none;z-index:${LAYER.window}`;
  path.style.cssText = `fill:none;stroke:${C.teal};stroke-width:3;stroke-linecap:round;stroke-linejoin:round`;
  svg.append(path);
  host.append(svg);

  const button = (words: string, what: "kind" | "side"): HTMLButtonElement => {
    const b = textButton(words, {});
    b.style.display = "none"; b.style.flex = "none"; b.style.whiteSpace = "nowrap";
    onPress(b, () => press(what));
    return b;
  };
  const kind = button("Cut: flat", "kind"), side = button("Other side", "side");
  let shown = "";
  return {
    els: [kind, side] as readonly HTMLElement[],
    /** the drag so far, in screen points; none takes it away */
    drag(points: readonly (readonly [number, number])[]): void {
      svg.style.display = points.length > 1 ? "block" : "none";
      path.setAttribute("points", points.map((p) => `${p[0]},${p[1]}`).join(" "));
    },
    /** the buttons for the newest slash, or none */
    update(of: SlashKind | null): void {
      for (const b of [kind, side]) b.style.display = of ? "inline-flex" : "none";
      if (of && WORDS[of] !== shown) { shown = WORDS[of]; kind.textContent = t(shown); }
    },
  };
}
