// The buttons under the view for traced trim (`dec_traced_trim`): its section (a press opens the moulding catalog), raised or cut, its place on the line, and over an edge a peaked or rounded crest.
import { onPress, textButton } from "./look.ts";
import { t } from "../shared/i18n.ts";
type Profile = "round" | "bead" | "ogee" | "cove" | "quarter" | "bevel" | "steps" | "reeds" | "crown" | "dentil" | "rope" | "own";

const SECTION: Record<Profile, string> = { round: "Trim: round", bead: "Trim: bead", ogee: "Trim: ogee", cove: "Trim: cove", quarter: "Trim: quarter round", bevel: "Trim: bevel", steps: "Trim: steps", reeds: "Trim: reeded", crown: "Trim: crown", dentil: "Trim: dentil", rope: "Trim: rope", own: "Trim: own shape" };

const SIDE = { middle: "On line: middle", outer: "On line: outer edge", inner: "On line: inner edge", left: "On line: left edge", right: "On line: right edge", both: "On edge: over both", one: "On edge: one face", other: "On edge: other face" } as const;

export function createMoldingBar(press: (what: "mode" | "draw" | "side" | "crest" | "catalog") => void) {
  const button = (words: string, fire: () => void): HTMLButtonElement => {
    const b = textButton(words, {});
    b.style.display = "none"; b.style.flex = "none"; b.style.whiteSpace = "nowrap";
    onPress(b, fire);
    return b;
  };
  const draw = button("Draw: freehand", () => press("draw")), profile = button("Trim: round", () => press("catalog")), mode = button("Raised", () => press("mode")), side = button("On line: middle", () => press("side")), crest = button("Crest: peaked", () => press("crest"));
  return {
    els: [draw, profile, mode, side, crest] as readonly HTMLElement[],
    /** `drawing`: how the tool in hand draws, or null with none in hand; `next`: the section the next trim takes, where none has been made */
    update(of: { profile: Profile; name: string; raised: boolean; side: keyof typeof SIDE; crest: "peak" | "round" | null } | null, drawing: "free" | "points" | null, next: { profile: Profile; name?: string } | null = null): void {
      draw.style.display = drawing ? "inline-flex" : "none";
      const how = drawing ? t(drawing === "free" ? "Draw: freehand" : "Draw: point to point") : "";
      if (drawing && draw.textContent !== how) draw.textContent = how;
      profile.style.display = of || drawing ? "inline-flex" : "none";
      for (const b of [mode, side]) b.style.display = of ? "inline-flex" : "none";
      crest.style.display = of?.crest ? "inline-flex" : "none";
      const chosen = of ?? next ?? { profile: "round" as const };
      // (the catalog's names carry the word already; one's own is given it)
      const a = !chosen.name ? t(SECTION[chosen.profile]) : chosen.name.startsWith("Trim: ") ? t(chosen.name) : t("Trim: {0}", chosen.name);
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
