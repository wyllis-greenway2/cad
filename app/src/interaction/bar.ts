// The helpful bar (`in_1160`): every icon that belongs to what is selected (the eye and the play button of a body, the icon of its constraints once it has been double clicked, the gear's list, a sheet's four) is one row of round
// buttons with the suggested constraints (`suggest.ts`): the icons to the left, the suggested constraints to the right. The constraints themselves keep their bubbles on the parts. Pure: the facts in, the row out.
// Since `in_1952` the page shows each of these as a bubble (`actAnnotations`, `ui/bubbles.ts`), in a row beside the part; this file still says which icons there are.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { CONSTRUCTION_WORDS } from "./construction.ts";
import { TEXT_EDIT_ID, TEXT_WORDS } from "./texttool.ts";

/** A round button of the bar: what pressing it runs (`runAction`), its icon and its tooltip; `on` when what it switches is on. */
export interface BarIcon { id: string; icon: string; title: string; on?: true }
/** The gear's own icon and the short list it opens (`gearChip` of the frame). */
export interface BarGear { part: Ref; items: { id: string; label: string; icon: string; enabled: boolean; why: string | null }[] }
export interface Bar { at: Vec3 | null; icons: BarIcon[]; gear: BarGear | null }

/** The facts the bar is made from. */
export interface BarFacts {
  /** the bodies that are selected (or have a face selected), and where the top of the first one is (the row stands there when no part has suggestions) */
  bodies: { ref: Ref; top: Vec3; /** the step that made it from a sketch, and whether that sketch is shown now (`in_1954`: a used sketch is hidden, and shown when asked for) */ sketch?: { step: string; on: boolean } }[];
  /** a body hooked up to an animation, and whether it plays now */
  play: { body: Ref; playing: boolean } | null;
  /** the body that was double clicked, and the bodies whose constraints are all shown */
  consFor: Ref | null;
  consOn: readonly Ref[];
  /** the one face of a body that is selected: it has the lock for its constraints too (`in_1177`) */
  face: Ref | null;
  gear: { part: Ref; at: Vec3; items: BarGear["items"] } | null;
  /** the figure of a cut is selected (its ghost was clicked): the step, whether it goes both ways, and where its row stands (`dec_cut_tools`, `in_1348`) */
  cut?: { step: string; both: boolean; at: Vec3; /** the cut is kept through the body (`dec_feature_through_cut`): said in the button's words */ through?: { fwd: boolean; back: boolean } } | null;
  /** lines, arcs or circles of a sketch are selected: whether all of them are construction geometry now, and where the row stands (`dec_feature_construction_geometry`, `in_2704`) */
  construction?: { on: boolean; at: Vec3 } | null;
  /** a text of a sketch is selected (its lines or the figures of its letters, and nothing else): where it begins, for the row (`dec_feature_text`) */
  text?: { at: Vec3 } | null;
}

/** What is said of a cut that is kept through the body (`dec_feature_through_cut`, `in_2704`), after the words of its button: nothing for an ordinary cut. */
export function throughWords(t: { fwd: boolean; back: boolean } | undefined, both: boolean): string {
  if (!t || (!t.fwd && !t.back)) return "";
  const which = !both || (t.fwd && t.back) ? "It came out of the far side of the body, so it" : "One way it came out of the far side of the body, so that way it";
  return `. ${which} stays through when the body changes. A new depth shorter than the body makes it a cut of that depth`;
}
/** The row: the icons of what is selected, in a fixed order (the same place for the same icon), where the row is anchored, and the gear. Null when there is nothing to put in it. */
export function barOf(f: BarFacts, suggestAt: Vec3 | null): Bar | null {
  const icons: BarIcon[] = [];
  if (f.bodies.length === 1) {
    const b = f.bodies[0]!;
    // (no eye on the body itself: a body is hidden and shown with the eye of its row in the History list, as a sketch is, `in_2005`)
    // (no pencil for its sketch and no lock for its constraints on the body either, `in_2016`: the sketch is shown from its row)
    if (f.play && f.play.body === b.ref) icons.push({ id: `body:play:${b.ref}`, icon: f.play.playing ? "pause" : "play", title: f.play.playing ? "Pause the animation" : "Play the animation" });
  }
  if (f.cut) icons.push({ id: `cut:both:${f.cut.step}`, icon: "cutBoth", title: `${f.cut.both ? "This cut goes through both ways from its plane: tap to cut one way again" : "This cut goes one way from its plane: tap to cut through both ways"}${throughWords(f.cut.through, f.cut.both)}`, ...(f.cut.both ? { on: true as const } : {}) });
  if (f.construction) icons.push({ id: "construction:toggle", icon: "construction", title: f.construction.on ? CONSTRUCTION_WORDS.makeOff : CONSTRUCTION_WORDS.makeOn, ...(f.construction.on ? { on: true as const } : {}) });
  if (f.text) icons.push({ id: TEXT_EDIT_ID, icon: "text", title: TEXT_WORDS.edit });
  const gear = f.gear ? { part: f.gear.part, items: f.gear.items } : null;
  if (!icons.length && !gear) return null;
  const at = suggestAt ?? (f.gear ? f.gear.at : f.bodies[0]?.top ?? f.cut?.at ?? f.construction?.at ?? f.text?.at ?? null);
  return { at, icons, gear };
}
