// Keys: the keymap (settings) turns a press into an intent; digits, ".", ",", "+ - * /", brackets, Backspace, Tab, Enter and the arrows are typed into the number being entered.
import type { Intent, RawInput } from "../../shared/input.ts";
import type { settings } from "../../shared/settings.ts";
import { keyAction } from "../keymap.ts";

type Key = Extract<RawInput, { kind: "key" }>;
const BEGIN = { toolRect: "rect", toolCircle: "circle", toolLine: "line", extrude: "extrude", edge: "edge", move: "move", rotate: "rotate", scale: "scale", dimension: "dimension" } as const;
const PLAIN = new Set(["undo", "redo", "home", "fitAll", "delete", "save", "open", "group", "ungroup"]);
const LOOK = { lookX: "X", lookY: "Y", lookZ: "Z", lookN: "N" } as const;

/** The intents for a key going down (a release or Space is the caller's business). */
export function keyIntents(e: Key, I: typeof settings.input): Intent[] {
  const a = keyAction(e.key, e.mods, I.keys);
  const typing = !e.mods.ctrl && !e.mods.alt && /^([0-9.,+*/()\-]|Backspace|Tab|Enter|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(e.key);
  if (typing) return [...(e.key === "Backspace" && a === "delete" ? [{ type: "delete" } as Intent] : []), { type: "typed", key: e.key, shift: e.mods.shift }];
  if (!a) return [];
  if (PLAIN.has(a)) return [{ type: a } as Intent];
  if (a === "copy") return [{ type: "runAction", id: "clipboard:copy" }]; // (Ctrl+C only captures what is selected; Ctrl+V pastes it, `in_435`)
  if (a === "align") return [{ type: "runAction", id: "motion:align" }]; // (the Align tool, as from the ring, `dec_body_alignment`)
  if (a === "paste") return [{ type: "runAction", id: "clipboard:paste" }];
  if (a === "duplicate") return [{ type: "runAction", id: "clipboard:duplicate" }]; // (Ctrl+D: what is selected is copied and pasted beside itself, `in_2691` question 17; it did nothing and said nothing, `in_2689`, `print-direct-drag-habits-do-nothing`)
  if (a === "selectAll") return [{ type: "runAction", id: "select:bodies" }]; // (Ctrl+A: every body, as Select, All bodies, `in_2689`, `multi-bodies-list-no-multi-select`)
  if (a === "ring") return [{ type: "runAction", id: "ring:open" }];
  if (a === "snapToggle") return [{ type: "runAction", id: "snap:toggle" }];
  if (a === "construction") return [{ type: "runAction", id: "construction:toggle" }]; // (a key the person gives it in Settings; none at first, `dec_feature_construction_geometry`, `in_2704`)
  if (a === "suppress") return [{ type: "runAction", id: "step:suppress" }]; // (the step chosen in the History list; a key the person gives it in Settings, none at first: the icon is on the row, `dec_feature_history_rows`, `in_2704`)
  if (a === "cancel") return [{ type: "escape" }];
  if (a in LOOK) return [{ type: "look", plane: LOOK[a as keyof typeof LOOK] }];
  if (a in BEGIN) return [{ type: "begin", name: BEGIN[a as keyof typeof BEGIN] }];
  return [];
}
