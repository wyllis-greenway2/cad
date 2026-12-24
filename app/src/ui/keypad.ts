// THE APP'S OWN KEYPAD (`in_2817`): on a touch screen a box that takes a number, a sum or a unit does not ask the phone for its keyboard (`inputmode="none"`: the caret and the selection still work), and a
// panel of keys docked at the bottom of the screen types for it instead. It takes up less room than the phone's keyboard, has nothing in it that is not wanted (no suggestions, no emoji, no clipboard), and is the same on
// every phone. Every key writes into the box as typing does and sends a real `input` event, so what already listens (the bubble's entry, the panels' parsers) runs exactly as for typed keys; Enter sends the Enter key and puts the keypad away; the angle key above it puts it away alone (`in_3001`).
// A mouse and a hardware keyboard are untouched: nothing here is used unless the device is a finger (`useKeypad`).
//
// WHAT HAS IT: every box the app makes (`plainField`, and a box of several lines through `attachKeypad`, its Enter a new line), a name and a file name and the title block of a sheet too (`in_2961`); the only boxes left to the phone are those that are not typed in (a slider, a file chooser). While it is up the white bar is under it (`html[data-keypad]`), and the box typed in is never under it: scrolled clear, or lifted just above it.
import { C, CONTROL, LAYER, SHADOW, SPACE_PX, TEXT_SIZE, lineOf } from "../shared/style.ts";
import { squareCss } from "./look.ts";
import { iconSvg } from "./icons.ts";
import { device } from "../shared/words.ts";
import type { FieldKind } from "./plainfield.ts";

/** What a box may ask of the keypad: `sign`: `minus` inserts a minus at the caret, `flip` is a ± that turns the whole number's sign, `none` has no sign key (a count, or a box whose bubble has its own ±); `next` is no longer used: Enter enters and closes (`in_3001`). */
export interface KeypadOptions { sign?: "minus" | "flip" | "none"; next?: boolean }

const KEY = CONTROL.touch; // (a finger needs 44 px)
const GAP = SPACE_PX.close;
const coarse = (): boolean => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
/** The keypad stands in for the phone's keyboard: a touch screen whose last pointer was a finger or a pen. A mouse last (a laptop with a touch screen, a tablet with a mouse): the real keyboard, as before. */
function useKeypad(): boolean { return coarse() && device() !== "mouse"; }
/** The kinds of `plainField` that the keypad types for. */
const isKeypadKind = (_kind: FieldKind): boolean => true; // (a name too: it has the letters, `in_2955`)

interface Entry { kind: FieldKind; opts: KeypadOptions; type: string; mode: string; /** the phone's keyboard was asked for with `abc`, until the box is left */ device: boolean }
const entries = new WeakMap<HTMLInputElement, Entry>();
let panel: Keypad | null = null;

/** Puts the box on the keypad's terms for the device in use now: no phone keyboard (and a text box where it was a number box, which has no caret to put a key at), or as it was. */
function sync(input: HTMLInputElement): void {
  const e = entries.get(input);
  if (!e) return;
  if (useKeypad() && !e.device) { if (e.type === "number") input.type = "text"; input.inputMode = "none"; }
  else { if (input.type !== e.type && document.activeElement !== input) input.type = e.type; input.inputMode = e.device ? "text" : (e.mode as HTMLInputElement["inputMode"]); }
}

/**
 * Hands a box to the keypad (`plainField` does it for every box of a keypad kind): on a touch screen the box has no phone keyboard and the keypad opens when it takes the focus and closes when it loses it.
 * The device is read again when the box is pressed, so a laptop with a touch screen follows the hand in use.
 */
export function attachKeypad(box: HTMLInputElement | HTMLTextAreaElement, kind: FieldKind, opts: KeypadOptions = {}): void {
  const input = box as HTMLInputElement; // (a box of several lines takes the same keys: it has the same caret, selection and range, and its Enter is a new line)
  if (!isKeypadKind(kind) || entries.has(input)) return;
  entries.set(input, { kind, opts, type: input.type, mode: input.inputMode, device: false });
  sync(input);
  input.addEventListener("pointerdown", () => sync(input)); // (before the focus: the phone asks for its keyboard at the focus)
  input.addEventListener("focus", () => { if (useKeypad() && !entries.get(input)!.device) panel?.open(input); });
  input.addEventListener("blur", () => {
    const e = entries.get(input)!;
    if (e.device) { e.device = false; sync(input); } // (left: the next time it is the keypad again)
    panel?.leave(input);
  });
}

/** The keypad: made once, in the page (`main.ts`), and used by every box that was attached. */
export interface Keypad {
  open(input: HTMLInputElement): void;
  /** the box lost the focus: the keypad closes unless another box has it */
  leave(input: HTMLInputElement): void;
  close(): void;
  /** Where it stands on the page now (null while it is shut): the bubbles, the chips and the rows of buttons keep clear of it. */
  rect(): DOMRect | null;
  /** `cb` is called when it opens or shuts (the page draws again: the bar and the buttons stand above it). */
  onChange(cb: () => void): void;
}

export function createKeypad(host: HTMLElement): Keypad {
  const root = document.createElement("div");
  root.dataset.keypad = "1";
  root.style.cssText = `position:fixed;left:0;right:0;bottom:0;display:none;justify-content:center;box-sizing:border-box;padding:${GAP}px ${GAP}px calc(${GAP}px + env(safe-area-inset-bottom, 0px));background:${C.paper};border-top:${lineOf(C.line)};box-shadow:${SHADOW.control};z-index:${LAYER.topButton};user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:none;overscroll-behavior:none`;
  const pad = document.createElement("div");
  pad.style.cssText = `display:flex;flex-direction:column;gap:${GAP}px;width:100%;max-width:440px`;
  root.appendChild(pad);
  host.appendChild(root);
  // nothing on it scrolls or zooms the page, and no press on it is a tap on the page behind (`in_2817`)
  for (const t of ["pointerdown", "pointerup", "click", "contextmenu", "wheel", "mousedown", "dblclick"]) root.addEventListener(t, (e) => { e.stopPropagation(); if (t === "contextmenu" || t === "mousedown" || t === "dblclick") e.preventDefault(); });
  root.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });

  let cur: HTMLInputElement | null = null;
  let sig = "";
  let changed: () => void = () => {};
  let watch: ReturnType<typeof setInterval> | null = null;

  const fire = (input: HTMLInputElement, data: string | null): void => {
    const init = { bubbles: true, inputType: data === null ? "deleteContentBackward" : "insertText", data };
    input.dispatchEvent(typeof InputEvent === "function" ? new InputEvent("input", init) : new Event("input", { bubbles: true }));
  };
  const put = (s: string): void => {
    const input = cur; if (!input) return;
    const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
    if (input.maxLength > 0 && input.value.length - (b - a) + s.length > input.maxLength) return;
    input.setRangeText(s, a, b, "end");
    fire(input, s);
  };
  const back = (): void => {
    const input = cur; if (!input) return;
    const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
    if (a === b && a === 0) return;
    input.setRangeText("", a === b ? a - 1 : a, b, "end");
    fire(input, null);
  };
  const enter = (): void => {
    const input = cur; if (!input) return;
    if (input instanceof HTMLTextAreaElement) { put("\n"); return; }
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); // (the handlers the box has for the key run as they do for the real one)
    if (document.activeElement === input) input.blur(); // (Enter is entered and puts the keypad away; the next box is tapped if it is wanted, `in_3001`)
  };
  const key = (label: string | { html: string }, o: { area?: string; tone?: "go" | "quiet"; hold?: boolean; title: string; press(): void; onClick?: true; /** a letter key: as narrow as the row needs, with a weight (`flex`) */ narrow?: number }): HTMLElement => {
    const b = document.createElement("div");
    if (typeof label === "string") b.textContent = label; else b.innerHTML = label.html;
    b.setAttribute("role", "button"); b.setAttribute("aria-label", o.title); b.title = o.title;
    const rest = o.tone === "go" ? C.teal : C.pale, down = o.tone === "go" ? C.tealStrong : C.tealSelected;
    b.style.cssText = squareCss({ state: o.tone === "go" ? "chosen" : "pale", height: KEY, min: o.narrow ? 0 : KEY, pad: 0, size: "large", strong: true }, `${o.area ? `grid-area:${o.area}` : `flex:${o.narrow ?? 1} 1 0`};touch-action:none;-webkit-touch-callout:none`); // (no scrolling or zooming from a key: after the shape's own `touch-action`)
    let timer: ReturnType<typeof setTimeout> | null = null, again: ReturnType<typeof setInterval> | null = null;
    const stop = (): void => { if (timer) clearTimeout(timer); if (again) clearInterval(again); timer = again = null; b.style.background = rest; b.style.color = C.ink; };
    if (o.onClick) { b.addEventListener("pointerdown", (e) => { e.preventDefault(); }); b.addEventListener("click", (e) => { e.preventDefault(); o.press(); }); return b; }
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault(); // (the box keeps the focus, so the caret and the selection stay: this is what keeps the keypad up)
      try { b.setPointerCapture(e.pointerId); } catch { /* (a pointer that is gone) */ }
      b.style.background = down;
      if (o.tone === "go") b.style.color = C.paper; // (ink on the strong teal is hard to read in both themes; paper on it is not)
      o.press();
      if (o.hold) timer = setTimeout(() => { again = setInterval(o.press, 55); }, 420); // (a long press on Backspace goes on deleting)
    });
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(t, stop);
    return b;
  };
  const row = (...keys: HTMLElement[]): HTMLElement => { const r = document.createElement("div"); r.style.cssText = `display:flex;gap:${GAP}px`; r.append(...keys); return r; };

  /** the page of a `text` box that is shown: the numbers, or the units and signs (`in_2949`: the two top rows moved to a page of their own, as a phone's keyboard swaps abc and 123) */
  let page: "numbers" | "symbols" | "letters" = "numbers";
  let shift = false; // (one capital letter: the next letter key)
  const build = (kind: FieldKind, opts: KeypadOptions): void => {
    const words = kind === "text";
    const grid = document.createElement("div");
    grid.style.cssText = `display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,${KEY}px);gap:${GAP}px`;
    const at = (r: number, c: number, c2 = c + 1, r2 = r + 1): string => `${r}/${c}/${r2}/${c2}`;
    const enterKey = (area: string): HTMLElement => key("Enter", { area, tone: "go", title: "Enter", press: enter });
    const hide = (area: string): HTMLElement => key({ html: iconSvg("collapse") }, { area, tone: "quiet", title: "Put the keypad away", onClick: true, press: () => cur?.blur() }); // (always a way out that applies nothing, `in_3001`)
    const bs = (r: number): HTMLElement => key({ html: `<span style="font-size:${TEXT_SIZE.key}">⌫</span>` }, { area: at(r, 4), title: "Backspace", hold: true, press: back });
    // THE SWAP IS ALWAYS AT THE LOWER LEFT (`in_3009`): numbers, then units and signs (a box of sums), then letters (a box of words), then the numbers again, each press taking the next; the label says which comes. Backspace is above Enter, the collapse key is left of it.
    const order: ("numbers" | "symbols" | "letters")[] = words ? ["numbers", "symbols", "letters"] : kind === "name" ? ["numbers", "letters"] : ["numbers"];
    const nextPage = order[(order.indexOf(page) + 1) % order.length]!;
    const swapKey = (narrow?: number, area?: string): HTMLElement | null => order.length < 2 ? null : key(nextPage === "numbers" ? "123" : nextPage === "symbols" ? "mm /" : "abc", { ...(area ? { area } : {}), ...(narrow ? { narrow } : {}), tone: "quiet", title: nextPage === "numbers" ? "The numbers" : nextPage === "symbols" ? "Units and signs: mm, in, /, ( )" : "Letters", onClick: true, press: () => { page = nextPage; build(kind, opts); } });
    if (page === "letters") { // (the letters, `in_2955`: a phone's own keyboard is as tall as the page; this one is four rows)
      const L = (c: string): string => (shift ? c.toUpperCase() : c);
      const typed = (c: string): void => { put(c); if (shift) { shift = false; build(kind, opts); } };
      const letterRow = (cs: string, pad = 0): HTMLElement => { const r = row(...cs.split("").map((c) => key(L(c), { narrow: 1, title: c, press: () => typed(L(c)) }))); if (pad) r.style.padding = `0 ${pad}%`; return r; };
      const back3 = swapKey(1.6)!;
      pad.replaceChildren(
        letterRow("qwertyuiop"), letterRow("asdfghjkl", 5),
        row(key("⇧", { narrow: 1.6, tone: shift ? "go" : "quiet", title: "Capital", onClick: true, press: () => { shift = !shift; build(kind, opts); } }), ...("zxcvbnm".split("").map((c) => key(L(c), { narrow: 1, title: c, press: () => typed(L(c)) }))), key({ html: `<span style="font-size:${TEXT_SIZE.key}">⌫</span>` }, { narrow: 1.8, title: "Backspace", hold: true, press: back })),
        row(back3, key("_", { narrow: 1, title: "underscore", press: () => put("_") }), key("space", { narrow: 4, title: "space", press: () => put(" ") }), key(".", { narrow: 1, title: "point", press: () => put(".") }), key({ html: iconSvg("collapse") }, { narrow: 1, tone: "quiet", title: "Put the keypad away", onClick: true, press: () => cur?.blur() }), key("Enter", { narrow: 1.8, tone: "go", title: "Enter", press: enter })),
      );
      return;
    }
    if (words && page === "symbols") { // (a length may have its unit after it, a number may be a sum or a fraction: the letters and signs the typed-number reader knows)
      const keys: [string, string, string][] = [["mm", "mm", "mm"], ["cm", "cm", "cm"], ["m", "m", "m"], ["in", "in", "in"], ['"', '"', "inches"], ["(", "(", "("], [")", ")", ")"], ["/", "/", "divided by (a fraction)"], ["+", "+", "+"], ["−", "-", "minus"], ["×", "*", "times"]];
      const slots: [number, number][] = [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [3, 1], [3, 2], [3, 3], [1, 4], [2, 4]];
      keys.forEach(([l, v, t], i) => grid.appendChild(key(l, { area: at(...slots[i]!), title: t, press: () => put(v) })));
      grid.appendChild(key("0", { area: at(4, 2), title: "0", press: () => put("0") }));
      grid.appendChild(swapKey(undefined, at(4, 1))!);
      grid.appendChild(bs(3));
      grid.appendChild(hide(at(4, 3)));
      grid.appendChild(enterKey(at(4, 4)));
      pad.replaceChildren(grid);
      return;
    }
    "789456123".split("").forEach((d, i) => grid.appendChild(key(d, { area: at(1 + Math.floor(i / 3), 1 + (i % 3)), title: d, press: () => put(d) })));
    // one keypad for every box (`in_2953`, `in_3009`): the digits; at the right a minus, a point, Backspace and Enter, one under the other; at the bottom the swap to the other pages at the left, 0, and the key that puts the keypad away left of Enter. A count has no minus and no point.
    const swap = swapKey(undefined, at(4, 1));
    if (swap) grid.appendChild(swap);
    grid.appendChild(key("0", { area: swap ? at(4, 2) : at(4, 1, 3), title: "0", press: () => put("0") }));
    if (kind !== "whole") {
      grid.appendChild(key("−", { area: at(1, 4), title: "Minus", press: () => put("-") }));
      grid.appendChild(key(".", { area: at(2, 4), title: "point", press: () => put(".") }));
    }
    grid.appendChild(bs(3));
    grid.appendChild(hide(at(4, 3)));
    grid.appendChild(enterKey(at(4, 4)));
    pad.replaceChildren(grid);
  };

  const height = (): number => (root.style.display === "none" ? 0 : root.offsetHeight);
  const setLift = (): void => { document.documentElement.style.setProperty("--keypad-h", `${height()}px`); };
  /**
   * The box being typed in is never under the keypad (`in_2961`): one inside a window that scrolls is brought up clear of it by scrolling the window; one that would still be covered (it stands low in a window that
   * does not scroll, or on the page) is moved up, as it is drawn, to stand just above the keypad, and goes back where it was when the keypad goes.
   */
  const reveal = (input: HTMLInputElement): void => {
    const top = root.getBoundingClientRect().top - 10;
    input.style.translate = ""; // (measured where it stands, not where it was lifted to)
    for (let a: HTMLElement | null = input.parentElement; a && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if ((s.overflowY === "auto" || s.overflowY === "scroll") && a.scrollHeight > a.clientHeight) { const over = input.getBoundingClientRect().bottom - top; if (over > 0) a.scrollTop += over; break; }
    }
    const over = input.getBoundingClientRect().bottom - top;
    if (over > 0) { const r = input.getBoundingClientRect(); input.style.translate = `0 -${Math.min(over, Math.max(0, r.top - 4))}px`; input.style.position ||= "relative"; input.style.zIndex ||= String(LAYER.topButton); }
  };
  const unlift = (input: HTMLInputElement | null): void => { if (input) input.style.translate = ""; };
  function close(): void {
    if (watch) { clearInterval(watch); watch = null; }
    unlift(cur);
    cur = null; page = "numbers"; shift = false;
    if (root.style.display === "none") return;
    root.style.display = "none";
    delete document.documentElement.dataset.keypad;
    setLift(); changed();
  }
  const api: Keypad = {
    open(input) {
      const e = entries.get(input);
      if (!e) return;
      const fresh = cur !== input;
      if (fresh) unlift(cur);
      cur = input;
      if (fresh) { page = e.kind === "name" ? "letters" : "numbers"; shift = false; } // (a box is begun on the numbers, a name on the letters)
      const now = `${e.kind}|${e.opts.sign ?? ""}|${!!e.opts.next}|${page}`;
      if (fresh || now !== sig) { sig = now; build(e.kind, e.opts); }
      const was = root.style.display !== "none";
      root.style.display = "flex";
      document.documentElement.dataset.keypad = "1"; // (the white bar is under it: the keypad covers it, and the view has the room, `in_2961`)
      setLift();
      if (!was) changed();
      requestAnimationFrame(() => { if (cur === input) reveal(input); });
      // a box that goes away or is hidden without a blur (the bubble is drawn again, an operation ends) takes the keypad with it
      watch ??= setInterval(() => { if (cur && (!cur.isConnected || cur.getClientRects().length === 0 || document.activeElement !== cur)) close(); else if (cur) reveal(cur); }, 200); // (and again as the page moves under it: the bar goes, a box is drawn again)
    },
    leave(input) { setTimeout(() => { if (cur === input && document.activeElement !== input) close(); }, 0); },
    close,
    rect: () => (root.style.display === "none" ? null : root.getBoundingClientRect()),
    onChange(cb) { changed = cb; },
  };
  // a tap on the model itself ends the box, as it does with a mouse (a press on a button keeps what that button does)
  window.addEventListener("pointerdown", (e) => { if (cur && e.target instanceof HTMLCanvasElement) cur.blur(); }, true);
  addEventListener("resize", () => { if (cur) setLift(); changed(); });
  panel = api;
  return api;
}
