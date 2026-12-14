import { iconSvg } from "./icons.ts";
import { bubbleCss, COARSE } from "./look.ts";
import { standClear } from "../interaction/bubbleplace.ts";
import { panelShell, panelTitle, panelRow, numberInput } from "./panelkit.ts";
import { C, LAYER, SPACE, WEIGHT, fontOf, halfOf } from "../shared/style.ts";
import { plainField } from "./plainfield.ts";
// The value bubble (`in_124`, `in_127`): while an operation or a tool runs, a small bubble like a constraint's number sits by what it sets (the tip of the push / pull arrow, the edge, the
// middle of the handles) and takes a typed number: the amount to push or pull, the fillet or chamfer size, the angle, the distance. It shows the live value while an arrow is dragged; Enter
// applies a typed one, Esc cancels. The words are in its tooltip. It displays what the interaction layer says.
export interface ChipField { /** a count: a whole number, with no sign button and the number pad of a phone without a point (`in_2808`) */ whole?: true; /** the lock by the number can be pressed (`in_2066`) */ pullLock?: true; label: string; value: string; active: boolean; typed: boolean; short?: string; /** which numbered field of its operation it is, when the operation has several bubbles (a repeat has one per axis) */ index?: number; /** this field's own unit, when it differs from the bubble's */ unit?: string }
const isDegrees = (u: string): boolean => u === "deg" || u === "°";
export interface ChipHandlers {
  /** a field's text changed by typing in the bubble */
  entry(field: number, text: string): void;
  /** the focus is in (or has left) a number box of the bubble (`in_2402`): what the number measures is drawn only while it is in */
  focus?(on: boolean): void;
  /** the lock by the number of a pull, a push or a round was pressed (`in_2066`) */
  opLock(): void;
  enter(): void;
  cancel(): void;
  /** the button of a fillet or chamfer's bubble: make it the other (`in_2131`) */
  swap?(to: "fillet" | "chamfer"): void;
}

/** more numbers than this do not fit a bubble by the geometry: they stand in a window of the History kind, with the rows of the gear box (`in_2125`, `in_2128`, `in_2130`) */
const TOO_MANY = 4;
export function createChip(host: HTMLElement, h: ChipHandlers) {
  const el = document.createElement("div");
  el.style.cssText = bubbleCss(C.lineSoft, `position:fixed;left:0;top:0;display:none;gap:${SPACE.tight};padding:0 6px;z-index:${LAYER.window}`);
  host.appendChild(el);
  let sig = "";
  let inputs: HTMLInputElement[] = [];
  // the window: made when first needed, shown by its display (the shell takes the place on the left while it is shown)
  let win: HTMLDivElement | null = null;
  let winSig = "";
  let winInputs: HTMLInputElement[] = [];
  const hideWin = (): void => { if (win) win.style.display = "none"; winSig = ""; winInputs = []; };
  const showWin = (fields: ChipField[], unit: string): void => {
    win ??= panelShell(host, "chip", h.cancel);
    const sigNow = JSON.stringify(fields.map((f) => [f.label, f.index]));
    if (sigNow !== winSig) {
      winSig = sigNow;
      win.replaceChildren(panelTitle("Sizes along the edge"));
      winInputs = fields.map((f) => {
        const input = numberInput({ placeholder: "-", onInput: (t) => h.entry(f.index ?? 0, t), onEnter: () => h.enter(), onEscape: () => h.cancel() });
        const row = panelRow(f.label, input, f.unit ?? unit);
        win!.appendChild(row.el);
        return input;
      });
    }
    fields.forEach((f, i) => {
      const input = winInputs[i]!;
      input.style.borderColor = f.active ? C.teal : "";
      if (document.activeElement !== input) input.value = f.typed ? f.value : ""; // (a size not given is an empty box that shows, greyed, the size the round has there now: it follows the ones that are given)
      input.placeholder = f.typed ? "" : f.value;
    });
    win.style.display = "block";
  };
  return {
    /** Where the bubble is on the page now (null while it is hidden): the switch beside the handles keeps off it. */
    rect(): DOMRect | null { return el.style.display === "none" ? null : el.getBoundingClientRect(); },
    /** `at`: what the bubble is by, in pixels (null: the bottom middle); `from`: the other end of the arrow `at` is the tip of, so the bubble stands out past the tip */
    update(fields: ChipField[] | null, unit: string, at: [number, number] | null, from: [number, number] | null = null, through = false, touch = false, constraint = false, opacity = 1, swap: "fillet" | "chamfer" | null = null, avoid: readonly (readonly [number, number, number, number])[] = []) {
      el.style.opacity = String(opacity); // (a number that fades away, `in_439`)
      el.style.pointerEvents = through ? "none" : ""; // while a figure is being drawn its size is typed on the keyboard: the pointer passes over the bubble, so it cannot swallow the moves and clicks of drawing
      if (!fields || !fields.length) { hideWin(); el.style.display = "none"; sig = ""; inputs = []; return; }
      if (fields.length > TOO_MANY && !constraint) { el.style.display = "none"; sig = ""; inputs = []; showWin(fields, unit); return; }
      hideWin();
      const now = JSON.stringify([fields.map((f) => [f.label, f.index, f.unit, !!f.whole]), unit, touch, constraint, fields.map((f) => !!f.pullLock), swap]);
      if (now !== sig) {
        sig = now;
        el.replaceChildren();
        if (swap && h.swap) { // the type of the round, and the button that makes it the other (pulling the arrow in or out does too; a typed number never does, `in_2131`)
          const b = document.createElement("span"), to = swap === "chamfer" ? "fillet" : "chamfer";
          // a little corner: rounded for a fillet, cut straight for a chamfer; the one that shows is the kind it is now, a press makes the other (`in_2133`)
          const path = swap === "chamfer" ? "M3 15 V9 L9 3 H15" : "M3 15 V9 Q3 3 9 3 H15"; // (the corner at the upper left)
          b.innerHTML = `<svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
          b.title = `This is a ${swap}: press to make it a ${to} instead`;
          b.style.cssText = `display:inline-flex;padding:1px;color:${C.lockIdle};cursor:pointer;user-select:none;-webkit-user-select:none`; // (a drawing in the bubble like the lock, with no button behind it)
          b.addEventListener("pointerenter", () => { b.style.color = C.tealHover; }); b.addEventListener("pointerleave", () => { b.style.color = C.lockIdle; });
          b.addEventListener("pointerdown", (ev) => ev.preventDefault());
          b.addEventListener("click", (ev) => { ev.stopPropagation(); h.swap!(to); });
          el.appendChild(b);
        }
        inputs = fields.map((f, i) => {
          const input = document.createElement("input");
          input.type = "text";
          plainField(input, f.whole ? "whole" : "number", { sign: touch ? "none" : "flip", ...(fields.length > 1 ? { next: true } : {}) }); /* (the keypad: the bubble has its own ± on a finger, the keypad has one where it has not; Next goes to the other number, `in_2817`) */ // (a count has no point: the whole-number pad, `in_2808`; the short pad with no suggestions, `in_2811`)
          { const u = isDegrees(f.unit ?? unit) ? "°" : f.unit ?? unit; input.title = `${f.label}${u ? ` (${u})` : ""}: type a number${COARSE ? "" : " and press Enter"}`; } // (a count has no unit: no empty brackets)
          input.style.cssText = `width:${(fields.length > 1 ? 46 : 54) + (COARSE ? 10 : 0)}px;font:${fontOf(COARSE ? "large" : "body", "strong")};text-align:center;border:none;outline:none;background:transparent;padding:0${COARSE ? ";height:100%;min-height:40px" : ""}`; // (with a finger the type is 16 px: under that a phone's browser zooms the page when the field takes the focus, `in_2689`, `laptop-touch-small-targets-remain`)
          input.addEventListener("focus", () => { input.select(); h.focus?.(true); });
          input.addEventListener("blur", () => h.focus?.(false));
          input.addEventListener("input", () => h.entry(f.index ?? i, input.value));
          input.addEventListener("keydown", (ev) => {
            ev.stopPropagation(); // the keys typed here are for this bubble
            if (ev.key === "Enter") { ev.preventDefault(); h.enter(); input.blur(); } else if (ev.key === "Escape") { ev.preventDefault(); input.blur(); h.cancel(); }
            else if (ev.key === "Tab") { // (Tab goes to the next number on the page, of this bubble or of another, and round again: from a repeat's distance it left for the page and the count was never reached, `in_2689`, `multi-line-repeat-bar-fields-scattered`)
              const all = Array.from(document.querySelectorAll<HTMLInputElement>("input[data-chip-field]")).filter((q) => q.offsetParent !== null);
              const at = all.indexOf(input);
              if (at >= 0 && all.length > 1) { ev.preventDefault(); all[(at + (ev.shiftKey ? all.length - 1 : 1)) % all.length]!.focus(); }
            }
          });
          input.dataset.chipField = "1";
          if (f.short) { const tag = document.createElement("span"); tag.textContent = f.short; tag.title = f.label; tag.style.cssText = `font-weight:${WEIGHT.heavy};opacity:.6`; el.appendChild(tag); }
          if (touch && !f.whole) { // (a count is a whole number of at least 3, 1 or more: a minus means nothing, `in_2808`)
            // a phone's number keyboard has no minus: a button flips the sign of the number in the field (an inward offset, a move back), `in_292`; it stands on the left so the lock on the right is clear of it (`in_384`)
            const sign = document.createElement("span");
            sign.textContent = "±";
            sign.title = "Change the sign (a minus)";
            sign.style.cssText = `display:inline-flex;align-items:center;justify-content:center;${COARSE ? `width:44px;height:38px;border-radius:${halfOf(38)};margin-left:-6px` : `width:26px;height:22px;border-radius:${halfOf(22)}`};` + `background:${C.fillPale};font:${fontOf("page", "heavy")};cursor:pointer;user-select:none;-webkit-user-select:none`;
            sign.addEventListener("pointerdown", (ev) => ev.preventDefault()); // (the field keeps the focus and the keyboard)
            sign.addEventListener("click", (ev) => { ev.stopPropagation(); const v = input.value; input.value = v.startsWith("-") ? v.slice(1) : `-${v}`; h.entry(f.index ?? i, input.value); input.focus(); });
            el.appendChild(sign);
          }
          el.appendChild(input);
          if (isDegrees(f.unit ?? unit)) { const mark = document.createElement("span"); mark.textContent = "°"; mark.style.cssText = `font:${fontOf("body", "strong")};opacity:.65;margin-left:-3px`; el.appendChild(mark); } // (a degree value always has its mark, `in_434`)
          if (constraint || f.pullLock) {
            const lock = document.createElement("span");
            lock.dataset.lock = String(i);
            lock.style.cssText = "display:inline-flex;padding:1px;pointer-events:none";
            el.appendChild(lock);
          }
          return input;
        });
      }
      fields.forEach((f, i) => {
        const input = inputs[i]!;
        const lock = el.querySelector(`[data-lock="${i}"]`) as HTMLElement | null;
        if (lock) { const key = f.typed ? "lock" : "unlock"; if (lock.dataset.k !== key) { lock.dataset.k = key; lock.innerHTML = iconSvg(key); } lock.style.color = f.typed ? C.tealHover : C.lockIdle; lock.title = f.typed ? "Locked: the number typed is also a constraint, this size is kept" : "Type a number and it becomes a constraint: the size is kept"; }
        if (lock && f.pullLock) { // (the lock of a pull's number can be pressed: it keeps the number in the step, `in_2066`)
          lock.style.pointerEvents = "auto"; lock.style.cursor = "pointer";
          if (COARSE) { lock.style.padding = "11px 12px"; lock.style.marginRight = "-8px"; } // (a lock that is pressed has the bubble's height round it for a finger; one that only shows keeps its size, `in_2689`, `laptop-touch-small-targets-remain`)
          lock.title = f.typed ? "Locked: this number is kept (press to let it go)" : "Press to keep this number: the arrow and typing leave it as it is";
          if (!lock.dataset.bound) { lock.dataset.bound = "1"; lock.addEventListener("pointerdown", (ev) => ev.preventDefault()); lock.addEventListener("click", (ev) => { ev.stopPropagation(); h.opLock(); }); }
        }
        input.style.textDecoration = f.active && fields.length > 1 ? `underline ${C.teal}` : "none";
        if (document.activeElement !== input) input.value = f.value; // what is being typed in the bubble is left alone
      });
      el.style.display = "flex";
      const w = el.offsetWidth;
      const hgt = el.offsetHeight;
      let [x, y] = at ?? [window.innerWidth / 2, window.innerHeight - 40];
      if (at) {
        // out past the tip of the arrow, away from its other end (to the right when there is no direction), so it never sits on the arrow
        let [ux, uy] = from ? [at[0] - from[0], at[1] - from[1]] : [0, 0];
        const l = Math.hypot(ux, uy);
        // (with no arrow it is the middle of the handles, the orb: it stands well off down and to the right, clear of the arrows and rings round it, `in_659`)
        const centred = l < 6;
        if (centred) [ux, uy] = [0.8, 0.6]; else [ux, uy] = [ux / l, uy / l];
        const gap = centred ? 56 : COARSE ? 36 : 18; // (a finger: the number stands a thumb's width off the arrow's tip, so the tip can be taken, `in_2808`)
        x += ux * (w / 2 + gap);
        y += uy * (hgt / 2 + gap);
      }
      // clear of what is given (the tips of the arrows, the finger's drag icons, the bubbles of the operation already put down) and inside the screen (`in_2808`)
      const [px, py] = standClear([x, y], w, hgt, avoid, { w: window.innerWidth, h: window.innerHeight });
      el.style.transform = `translate(${px}px,${py}px)`;
    },
  };
}
