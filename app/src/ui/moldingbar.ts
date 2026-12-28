// The buttons under the view for traced trim (`dec_traced_trim`): its section (a press shows them all, each with its picture, and "From a sketch"), raised or cut, its place on the line, and over an edge a peaked
// or rounded crest.
import { onPress, textButton, WINDOW, ROW_HOVER, ROW_LIT } from "./look.ts";
import { C, LAYER, SPACE } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";
type Profile = "round" | "bead" | "ogee" | "cove" | "quarter" | "bevel" | "steps" | "reeds" | "crown" | "dentil" | "rope" | "own";

const SECTION: Record<Profile, string> = { round: "Trim: round", bead: "Trim: bead", ogee: "Trim: ogee", cove: "Trim: cove", quarter: "Trim: quarter round", bevel: "Trim: bevel", steps: "Trim: steps", reeds: "Trim: reeded", crown: "Trim: crown", dentil: "Trim: dentil", rope: "Trim: rope", own: "Trim: own shape" };

const SIDE = { middle: "On line: middle", outer: "On line: outer edge", inner: "On line: inner edge", left: "On line: left edge", right: "On line: right edge", both: "On edge: over both", one: "On edge: one face", other: "On edge: other face" } as const;

export interface TrimPicture { id: Profile; /** the top of the section: across from -1 to 1, up from 0 to 1 */ points: readonly (readonly [number, number])[]; /** its depth for its width */ ratio: number }

/** A section drawn as the end of a stick of it, as deep for its width as the trim is. */
const picture = (points: TrimPicture["points"], ratio: number): string => {
  const wide = Math.min(44, 27 / ratio), high = wide * ratio, left = 24 - wide / 2;
  const d = points.map(([u, h]) => `${(24 + (u * wide) / 2).toFixed(1)} ${(28 - h * high).toFixed(1)}`).join("L");
  return `<svg viewBox="0 0 48 30" width="96" height="60" aria-hidden="true"><path d="M${left.toFixed(1)} 28L${d}L${(left + wide).toFixed(1)} 28Z" fill="${C.tealHover}" stroke="${C.tealStrong}" stroke-width="0.8" stroke-linejoin="round"/></svg>`;
};

export function createMoldingBar(press: (what: "mode" | "draw" | "side" | "crest" | "sketch" | { profile: Profile }) => void, pictures: readonly TrimPicture[]) {
  const button = (words: string, fire: () => void): HTMLButtonElement => {
    const b = textButton(words, {});
    b.style.display = "none"; b.style.flex = "none"; b.style.whiteSpace = "nowrap";
    onPress(b, fire);
    return b;
  };
  const list = document.createElement("div");
  list.style.cssText = `position:fixed;display:none;grid-template-columns:repeat(3,1fr);gap:${SPACE.tight};left:50%;transform:translateX(-50%);bottom:64px;width:min(360px,calc(100vw - 16px));max-height:calc(100vh - 140px);overflow-y:auto;box-sizing:border-box;z-index:${LAYER.menu};${WINDOW}`;
  list.addEventListener("pointerdown", (e) => e.stopPropagation());
  document.body.appendChild(list);
  const shut = (): void => { list.style.display = "none"; };
  let chosen: Profile = "round";
  const tile = (art: string, words: string, fire: () => void, lit: boolean): HTMLElement => {
    const b = document.createElement("div");
    b.style.cssText = `display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:${SPACE.close};border-radius:10px;cursor:pointer;text-align:center;font-size:12px;background:${lit ? ROW_LIT : ""}`;
    const i = document.createElement("span"); i.innerHTML = art;
    const w = document.createElement("span"); w.textContent = t(words);
    b.append(i, w);
    b.addEventListener("pointerenter", () => { b.style.background = ROW_HOVER; });
    b.addEventListener("pointerleave", () => { b.style.background = lit ? ROW_LIT : ""; });
    onPress(b, () => { shut(); fire(); });
    return b;
  };
  const open = (): void => {
    list.replaceChildren(...pictures.map((p) => tile(picture(p.points, p.ratio), SECTION[p.id], () => press({ profile: p.id }), p.id === chosen)),
      tile(picture([[-1, 0.2], [-0.5, 0.2], [-0.2, 0.9], [0.2, 0.5], [0.6, 1], [1, 0.3]], 0.5), "From a sketch", () => press("sketch"), chosen === "own"));
    list.style.display = "grid";
  };
  const draw = button("Draw: freehand", () => press("draw")), profile = button("Trim: round", () => (list.style.display === "none" ? open() : shut())), mode = button("Raised", () => press("mode")), side = button("On line: middle", () => press("side")), crest = button("Crest: peaked", () => press("crest"));
  // (a press anywhere else puts the pictures away)
  window.addEventListener("pointerdown", (e) => { if (!list.contains(e.target as Node) && !profile.contains(e.target as Node)) shut(); }, true);
  return {
    els: [draw, profile, mode, side, crest] as readonly HTMLElement[],
    /** `drawing`: how the tool in hand draws, or null with none in hand; `next`: the section the next trim takes, where none has been made */
    update(of: { profile: Profile; raised: boolean; side: keyof typeof SIDE; crest: "peak" | "round" | null } | null, drawing: "free" | "points" | null, next: Profile = "round"): void {
      draw.style.display = drawing ? "inline-flex" : "none";
      const how = drawing ? t(drawing === "free" ? "Draw: freehand" : "Draw: point to point") : "";
      if (drawing && draw.textContent !== how) draw.textContent = how;
      profile.style.display = of || drawing ? "inline-flex" : "none";
      if (!of && !drawing) shut();
      for (const b of [mode, side]) b.style.display = of ? "inline-flex" : "none";
      crest.style.display = of?.crest ? "inline-flex" : "none";
      chosen = of?.profile ?? next;
      const a = t(SECTION[chosen]);
      if (profile.textContent !== a) profile.textContent = a;
      if (!of) return;
      const c = t(of.raised ? "Raised" : "Cut in");
      if (mode.textContent !== c) mode.textContent = c;
      const e = t(SIDE[of.side]);
      if (side.textContent !== e) side.textContent = e;
      const k = t(of.crest === "round" ? "Crest: rounded" : "Crest: peaked");
      if (crest.textContent !== k) crest.textContent = k;
    },
  };
}
