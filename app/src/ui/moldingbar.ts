// The buttons under the view for the newest traced trim (`dec_traced_trim`): its section (a press tries the next), and raised or cut.
import { onPress, textButton } from "./look.ts";
import { t } from "../shared/i18n.ts";
type Profile = "round" | "bead" | "ogee" | "dentil" | "rope";

const SECTION: Record<Profile, string> = { round: "Trim: round", bead: "Trim: bead", ogee: "Trim: ogee", dentil: "Trim: dentil", rope: "Trim: rope" };

export function createMoldingBar(press: (what: "profile" | "mode") => void) {
  const button = (words: string, what: "profile" | "mode"): HTMLButtonElement => {
    const b = textButton(words, {});
    b.style.display = "none"; b.style.flex = "none"; b.style.whiteSpace = "nowrap";
    onPress(b, () => press(what));
    return b;
  };
  const profile = button("Trim: round", "profile"), mode = button("Raised", "mode");
  return {
    els: [profile, mode] as readonly HTMLElement[],
    update(of: { profile: Profile; raised: boolean } | null): void {
      for (const b of [profile, mode]) b.style.display = of ? "inline-flex" : "none";
      if (!of) return;
      const a = t(SECTION[of.profile]), c = t(of.raised ? "Raised" : "Cut in");
      if (profile.textContent !== a) profile.textContent = a;
      if (mode.textContent !== c) mode.textContent = c;
    },
  };
}
