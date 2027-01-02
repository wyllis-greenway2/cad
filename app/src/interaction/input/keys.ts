// Keys: the keymap (settings) turns a press into an intent; digits, ".", ",", "+ - * /", brackets, Backspace, Tab, Enter and the arrows are typed into the number being entered.
// A digit of the top row with Ctrl or Shift held can be an action's key (the standard views at first, `in_2705`): it is found by the key's place on the keyboard, not by what it types.
import type { Intent, RawInput } from "../../shared/input.ts";
import type { settings } from "../../shared/settings.ts";
import { keyAction, digitOf } from "../keymap.ts";
import { KEY_ACTIONS } from "../preferences.ts";

type Key = Extract<RawInput, { kind: "key" }>;
const BEGIN = { toolRect: "rect", toolCircle: "circle", toolLine: "line", extrude: "extrude", edge: "edge", move: "move", rotate: "rotate", scale: "scale", dimension: "dimension" } as const;
const PLAIN = new Set(["undo", "redo", "home", "fitAll", "delete", "save", "open", "group", "ungroup"]);
const LOOK = { lookX: "X", lookY: "Y", lookZ: "Z", lookN: "N" } as const;
/** The actions that are a command of the ring or of the ⋯ list (`in_2705`: a keyboard action for every tool), and the standard views: both are said in the Keyboard list's own table. */
const RUN = new Map(KEY_ACTIONS.filter((a) => a.run !== undefined).map((a) => [a.id, a.run!]));
const VIEW = new Map(KEY_ACTIONS.filter((a) => a.view !== undefined).map((a) => [a.id, a.view!]));
const TYPED = /^([0-9.,+*/()\-]|Backspace|Tab|Enter|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/;

/**
 * The intents for a key going down (a release or Space is the caller's business). `typingNow`: a number or a formula is being typed by the keys.
 *
 * Shift with a digit key that is an action's (`in_2705`): what it types differs from one keyboard to the next ("!", "/", or the digit itself), so the action is found by the key's place (`code`). It is no
 * action when the press types a digit (a keyboard whose digits need Shift: a digit is always a typed number), nor while a number is being typed (there "*", "/" and the brackets belong to the sum, and a
 * view must not turn under the typing). Ctrl with a digit is the action's at any time.
 */
export function keyIntents(e: Key, I: typeof settings.input, typingNow = false): Intent[] {
  const found = keyAction(e.key, e.mods, I.keys, e.code);
  const shiftDigit = found !== null && e.mods.shift && !e.mods.ctrl && !e.mods.alt && e.code !== undefined && digitOf(e.key, e.code) !== null;
  const acts = shiftDigit && !/^[0-9]$/.test(e.key) && !typingNow; // (Shift and a digit key that is an action's, typing no digit, with no number open: the action's)
  const a = shiftDigit && !acts ? null : found;
  const typing = !acts && !e.mods.ctrl && !e.mods.alt && TYPED.test(e.key);
  if (typing) return [...(e.key === "Backspace" && a === "delete" ? [{ type: "delete" } as Intent] : []), { type: "typed", key: e.key, shift: e.mods.shift }];
  if (!a) return typingNow && !e.mods.ctrl && !e.mods.alt && e.key.length === 1 && e.key !== " " ? [{ type: "typed", key: e.key, shift: e.mods.shift }] : []; // (any other sign pressed into a number being typed is told on, so the box can refuse it in words: `5;5` was 55 with no word, `view-03`, `in_4151`)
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
  const run = RUN.get(a), view = VIEW.get(a);
  if (run !== undefined) return [{ type: "runAction", id: run, key: true }]; // (as the ring's or the ⋯ list's item of that id, `main.ts`)
  if (view !== undefined) return [{ type: "standardView", view }];
  if (a in LOOK) return [{ type: "look", plane: LOOK[a as keyof typeof LOOK] }];
  if (a in BEGIN) return [{ type: "begin", name: BEGIN[a as keyof typeof BEGIN] }];
  return [];
}
