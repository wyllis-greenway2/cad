// The buttons under the view for the newest traced trim (`dec_traced_trim`): its section (a press tries the next), raised or cut, its place on the line, and over an edge a peaked or rounded crest.
import { onPress, textButton } from "./look.ts";
import { t } from "../shared/i18n.ts";
type Profile = "round" | "bead" | "ogee" | "dentil" | "rope";

const SECTION: Record<Profile, string> = { round: "Trim: round", bead: "Trim: bead", ogee: "Trim: ogee", dentil: "Trim: dentil", rope: "Trim: rope" };

const SIDE = { middle: "On line: middle", outer: "On line: outer edge", inner: "On line: inner edge", left: "On line: left edge", right: "On line: right edge", both: "On edge: over both", one: "On edge: one face", other: "On edge: other face" } as const;

export function createMoldingBar(press: (what: "profile" | "mode" | "draw" | "side" | "crest") => void) {
  const button = (words: string, what: "profile" | "mode" | "draw" | "side" | "crest"): HTMLButtonElement => {
    const b = textButton(words, {});
    b.style.display = "none"; b.style.flex = "none"; b.style.whiteSpace = "nowrap";
    onPress(b, () => press(what));
    return b;
  };
  const draw = button("Draw: freehand", "draw"), profile = button("Trim: round", "profile"), mode = button("Raised", "mode"), side = button("On line: middle", "side"), crest = button("Crest: peaked", "crest");
  return {
    els: [draw, profile, mode, side, crest] as readonly HTMLElement[],
    /** `drawing`: how the tool in hand draws, or null with none in hand */
    update(of: { profile: Profile; raised: boolean; side: keyof typeof SIDE; crest: "peak" | "round" | null } | null, drawing: "free" | "points" | null): void {
      draw.style.display = drawing ? "inline-flex" : "none";
      const how = drawing ? t(drawing === "free" ? "Draw: freehand" : "Draw: point to point") : "";
      if (drawing && draw.textContent !== how) draw.textContent = how;
      for (const b of [profile, mode, side]) b.style.display = of ? "inline-flex" : "none";
      crest.style.display = of?.crest ? "inline-flex" : "none";
      if (!of) return;
      const a = t(SECTION[of.profile]), c = t(of.raised ? "Raised" : "Cut in");
      if (profile.textContent !== a) profile.textContent = a;
      if (mode.textContent !== c) mode.textContent = c;
      const e = t(SIDE[of.side]);
      if (side.textContent !== e) side.textContent = e;
      const k = t(of.crest === "round" ? "Crest: rounded" : "Crest: peaked");
      if (crest.textContent !== k) crest.textContent = k;
    },
  };
}
