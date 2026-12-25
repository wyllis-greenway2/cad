// A LESSON AS THE PERSON HAS THE APP (`dec_controls_one_list`, `in_3474`, `in_3475`): the last thing done to a step before its words and pictures are shown. A lesson is written once, in the app's usual keys, a mouse and
// millimetres; what it writes is read here as the NAME of an action ("Ctrl+Z" is undo, "Press M" is move, "Right-click" is the menu, a step's `act` is its view gesture) and said and drawn from the one list of
// controls (`bindings.ts`) for the settings in use and the hand in use. With nothing changed (usual keys, a mouse, millimetres) a step comes out as it was written. Made again each picture, so it follows a setting
// changed in the middle of a lesson. Pure: no page.
import { controlFor, keyText, modLabels, sayFor, type ActionName, type ControlSettings, type Env } from "../bindings.ts";
import { KEY_ACTIONS, specText } from "../preferences.ts";
import { language, t, translateText } from "../../shared/i18n.ts";
import { lengthText, lengthWithUnit, units } from "../../shared/units.ts";
import type { Demo, WorldAnim } from "./lessons.ts";

/** The numbers of a sentence that are lengths, in millimetres, as they are written in it: `mm` the ones to be typed (a sum is written whole, "20+15"), `shows` the ones read off the page or merely told. */
export interface Lengths { mm?: readonly (number | string)[]; shows?: readonly number[] }

/** what a lesson writes for an action of the Keyboard list, the pattern that finds it in the English sentence, and the one that finds it in the sentence as translated: a key's name is left as it is by the
 * languages, save Ctrl, which German writes Strg */
const chord = (end: string): RegExp => new RegExp(`(?:Ctrl|Strg) ?\\+ ?${end}(?![A-Za-z])`, "g"); // i18n:ok a pattern for a key's name
const KEYS: readonly { id: string; written: string; re: RegExp; said?: RegExp; caps: readonly string[] }[] = [
  { id: "ungroup", written: "Ctrl+Shift+G", re: chord("Shift ?\\+ ?G"), caps: ["Ctrl", "Shift", "G"] },
  { id: "undo", written: "Ctrl+Z", re: chord("Z"), caps: ["Ctrl", "Z"] },
  { id: "redo", written: "Ctrl+Y", re: chord("Y"), caps: ["Ctrl", "Y"] },
  { id: "copy", written: "Ctrl+C", re: chord("C"), caps: ["Ctrl", "C"] },
  { id: "paste", written: "Ctrl+V", re: chord("V"), caps: ["Ctrl", "V"] },
  { id: "duplicate", written: "Ctrl+D", re: chord("D"), caps: ["Ctrl", "D"] },
  { id: "group", written: "Ctrl+G", re: chord("G"), caps: ["Ctrl", "G"] },
  { id: "cancel", written: "Esc", re: /\bEsc\b/g, caps: ["Esc"] },
  { id: "delete", written: "Delete", re: /(?<=[Pp]ress )Delete\b/g, said: /\bDelete\b/g, caps: ["Delete"] },
  { id: "move", written: "M", re: /(?<=Press )M(?![A-Za-z])/g, said: /(?<![A-Za-z0-9])M(?![A-Za-z0-9])/g, caps: ["M"] },
];
const compact = (s: string): string => s.replace(/ /g, "");
/** whether the key as the lesson writes it still does the action: it is one of the action's keys, the first or another (Ctrl+Y beside Ctrl+Shift+Z for redo) */
const asWritten = (k: (typeof KEYS)[number], s: ControlSettings): boolean => (s.keys[k.id] ?? []).some((spec) => compact(specText(spec)) === k.written);
/** the name of an action as its row under Settings has it, in the language chosen */
const actionName = (id: string): string => { const label = KEY_ACTIONS.find((a) => a.id === id)!.label; return translateText(label) ?? label; };

/** the mouse's sentences where a trackpad's or a pen's hand differs, each whole, so that it is translated as one (a finger's are `shared/words.ts`, done as the course is built; "Right-click an empty spot." alone is
 * said by the list, `sayFor`) */
const HAND: Readonly<Record<string, Readonly<{ trackpad: string; pen: string }>>> = {
  "Right-click an empty spot to put the tool away.": { trackpad: "Two-finger click an empty spot to put the tool away.", pen: "Side-button tap an empty spot to put the tool away." },
  "All of them show. Right-click an empty spot.": { trackpad: "All of them show. Two-finger click an empty spot.", pen: "All of them show. Side-button tap an empty spot." },
  "Right-click an empty spot to make it.": { trackpad: "Two-finger click an empty spot to make it.", pen: "Side-button tap an empty spot to make it." },
  "Right-click an empty spot to make the cut.": { trackpad: "Two-finger click an empty spot to make the cut.", pen: "Side-button tap an empty spot to make the cut." },
  "Right-click an empty spot to save the change.": { trackpad: "Two-finger click an empty spot to save the change.", pen: "Side-button tap an empty spot to save the change." },
  "Drag the view to see inside. Then press Ctrl+Z.": { trackpad: "Press and drag the view with one finger to see inside. Then press Ctrl+Z.", pen: "Drag the pen on the view to see inside. Then press Ctrl+Z." },
  "The view is flat. Drag the view to turn it.": { trackpad: "The view is flat. Press and drag the view with one finger to turn it.", pen: "The view is flat. Drag the pen on the view to turn it." },
};

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** the number `n` as it stands in a sentence on its own: not a piece of a longer one */
const numberIn = (n: number | string): RegExp => new RegExp(`(?<![0-9./+${String(n).startsWith("-") ? "" : "-"}])${escape(String(n))}(?![0-9]|[.,/+][0-9]|mm)`, "g");

/** A sentence of a lesson as it is to be said. `whole`: the sentence for the whole step when it is one action's (`sayFor`), used in place of the hand's rewrite. Unchanged, it is given back as written (the page translates it). */
export function saidText(text: string, env: Env, s: ControlSettings, len: Lengths = {}): string {
  if (!text) return text;
  if ((env === "trackpad" || env === "pen") && /^Right-click an empty spot\.$/.test(text)) return sayFor("confirm", env, s)!;
  const moved = KEYS.filter((k) => text.search(k.re) >= 0 && !asWritten(k, s)),
    none = moved.find((k) => keyText(k.id, s) === null);
  if (none) return t('Give "{0}" a key in Settings, under Keyboard.', actionName(none.id)); // (a sentence that asks for a key there is not would ask the impossible)
  const hand = env === "trackpad" || env === "pen" ? HAND[text]?.[env] ?? text : text,
    inches = units.system === "in" && !!(len.mm?.length || len.shows?.length);
  if (!moved.length && hand === text && !inches) return text;
  let out = translateText(text) ?? text;
  if (hand !== text) out = translateText(hand) ?? (language.code === "en" ? hand : out);
  for (const k of moved) out = out.replace(k.said ?? k.re, keyText(k.id, s)!);
  if (inches) {
    for (const n of len.shows ?? []) out = out.replace(new RegExp(`(?<![0-9.])${escape(String(n))} ?mm\\b`, "g"), lengthWithUnit(n)).replace(numberIn(n), lengthText(n));
    for (const n of len.mm ?? []) out = out.replace(new RegExp(`(?<![0-9./+-])${escape(String(n))} mm\\b`, "g"), `${n}mm`).replace(numberIn(n), `${n}mm`); // (typed with its unit: every length box reads it whatever the system, and the practice part's sizes are exact millimetres)
  }
  return out;
}

/** the key caps of a picture as the person has the keys (a chord written as the lesson writes it), with a typed length carrying its unit where lengths are in inches */
export function saidCaps(caps: readonly string[], s: ControlSettings, len: Lengths = {}): readonly string[] {
  const k = KEYS.find((x) => x.caps.length === caps.length && x.caps.every((c, i) => c === caps[i]));
  if (k) return asWritten(k, s) ? caps : (keyText(k.id, s)?.split(" + ") ?? [actionName(k.id)]);
  if (units.system !== "in" || !len.mm?.length) return caps;
  const out: string[] = [];
  let run = "",
    at = 0;
  const flush = (): void => {
    if (!run) return;
    const n = len.mm![at];
    if (n !== undefined && String(n).startsWith(run)) { out.push(`${n}mm`); at++; }
    else out.push(...run);
    run = "";
  };
  for (const c of caps) {
    if (/^[0-9.-]$/.test(c)) run += c;
    else { flush(); out.push(c); }
  }
  flush();
  return out;
}

/** whether the caps of a picture are a key of undo or of redo as they are set now (the picture then has its icon) */
export function keyDid(caps: readonly string[], s: Pick<ControlSettings, "keys">): "undo" | "redo" | null {
  const chordOf = caps.join("+");
  return (["undo", "redo"] as const).find((id) => (s.keys[id] ?? []).some((spec) => specText(spec) === chordOf)) ?? null;
}

/** the sentences that are one view action's whole step: said from the list in their place (a step with words of its own keeps them) */
const VIEW_SENTENCES: ReadonlySet<string> = new Set(["Click and drag the view.", "Press and drag with one finger.", "Drag one finger on the view.", "Drag the pen on the view.", "Click and drag the scroll wheel. Or hold Alt/Option and press the arrow keys.", "Hold Alt/Option and slide one finger, or press the arrow keys.", "Slide two fingers on the view.", "Slide two fingers, or hold Alt + Shift and drag the pen.", "Scroll the wheel.", "Pinch two fingers."]); // i18n:ok the list's own sentences, registered where `bindings.ts` says them

const DRAG: Demo["track"] = [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]];
const SLIDE: Demo["track"] = [[0, 90, 80], [0.15, 90, 80], [0.75, 150, 60], [1, 150, 60]];
/** a step that is a view gesture (`Lesson.act`): its sentence, its card and its ghost pointer from the list of controls, with the button, the held keys and the wheel's direction */
export function gestureAsSet<T extends { say: string; demo: Demo; world?: WorldAnim }>(l: T, act: ActionName, env: Env, s: ControlSettings): T {
  const g = controlFor(act, env, s)?.main;
  if (!g || (act !== "orbit" && act !== "pan" && act !== "zoom")) return l;
  const mods = modLabels(g),
    button = "button" in g ? g.button : undefined,
    hand = env === "mouse" ? {} : { noMouse: true as const },
    held = mods.length ? { mods } : {};
  let demo: Demo;
  if (act === "zoom") {
    const d: 1 | -1 = g.kind === "wheel" && !g.forwardIsIn ? 1 : -1; // (`dir` -1: the wheel rolled forward; first closer, then away)
    demo = { track: [[0, 120, 70], [1, 120, 70]], wheel: [{ from: 0.15, to: 0.45, dir: d }, { from: 0.55, to: 0.85, dir: -d as 1 | -1 }], ...(d === 1 ? { wheelReversed: true } : {}), scene: { kind: "cube", move: "zoom" }, ...held, ...hand };
  } else demo = { track: act === "pan" ? SLIDE : DRAG, hold: [{ from: 0.15, to: 0.75, button: button ?? "left" }], scene: { kind: "cube", move: act }, ...held, ...hand };
  return { ...l, say: VIEW_SENTENCES.has(l.say) ? sayFor(act, env, s)! : l.say, demo, ...(l.world ? { world: { ...l.world, ...(button && env === "mouse" && act !== "zoom" ? { button } : {}), mods } } : {}) };
}
