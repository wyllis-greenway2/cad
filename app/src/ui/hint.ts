// The constraint hints while a line is drawn (`in_152`): a few small round icons beside the end of the line, one for each constraint it will be made with. They only show; the click is the line's.
import { iconKey } from "./icons.ts";
import { roundButton } from "./look.ts";
import { settings } from "../shared/settings.ts";
import { LAYER, SPACE, SPACE_PX } from "../shared/style.ts";

export function createHints(host: HTMLElement) {
  const el = document.createElement("div");
  el.style.cssText = `position:fixed;left:0;top:0;display:none;gap:${SPACE.tight};z-index:${LAYER.hint};pointer-events:none`;
  host.appendChild(el);
  let shown = "";
  return {
    /** The box it fills while shown (what the constraint bubbles give way to, `in_261`). */
    rect(): DOMRect | null { return el.style.display === "none" ? null : el.getBoundingClientRect(); },
    /** `kinds`: the constraints (none: hide); `at`: the page position of the end of the line. */
    update(kinds: string[], at: [number, number] | null, avoid: readonly DOMRect[] = []) {
      if (!kinds.length || !at) { el.style.display = "none"; shown = ""; return; }
      const sig = kinds.join(",");
      if (sig !== shown) {
        shown = sig;
        el.replaceChildren(...kinds.map((k) => {
          const b = roundButton({ icon: iconKey(k), size: 26, tone: "accent", mark: true }); // (a mark, not a button: the click is the line's)
          b.style.borderColor = settings.theme.sketch.bubbleOffer; // (amber, the colour of what is on offer: it is the offer the line will have when it is there, `in_2026`)
          return b;
        }));
      }
      el.style.display = "flex";
      // beside the end of the line, but not under the tool badge or a number box: the first of these places that is clear of them and on the screen (`in_2682`)
      const w = kinds.length * 26 + (kinds.length - 1) * SPACE_PX.tight, h = 26, pad = 3;
      const spots: [number, number][] = [[16, 16], [42, 16], [16, -16 - h], [-w - 16, 16], [-w - 16, -16 - h], [42, -16 - h], [16, 48], [-w - 16, 48]];
      const clear = ([dx, dy]: [number, number]): boolean => {
        const [l, t] = [at[0] + dx, at[1] + dy];
        if (l < 4 || t < 4 || l + w > innerWidth - 4 || t + h > innerHeight - 4) return false;
        return !avoid.some((r) => l < r.right + pad && l + w > r.left - pad && t < r.bottom + pad && t + h > r.top - pad);
      };
      const [dx, dy] = spots.find(clear) ?? spots[0]!;
      el.style.transform = `translate(${Math.round(at[0] + dx)}px, ${Math.round(at[1] + dy)}px)`;
    },
  };
}
