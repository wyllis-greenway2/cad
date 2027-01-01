import { bubbleCss, COARSE } from "./look.ts";
import { standClear } from "../interaction/bubbleplace.ts";
import { panelShell, panelTitle, panelRow, numberInput } from "./panelkit.ts";
import { C, LAYER, WEIGHT, fontOf, SPACE } from "../shared/style.ts";
import { plainField } from "./plainfield.ts";
import { paintLock, lockTitle } from "./lockmark.ts";
import { dragByHand } from "./bubbledrag.ts";
// The value bubble (`in_124`, `in_127`): while an operation or a tool runs, a small bubble like a constraint's number sits by what it sets (the tip of the push / pull arrow, the edge, the
// middle of the handles) and takes a typed number: the amount to push or pull, the fillet or chamfer size, the angle, the distance. It shows the live value while an arrow is dragged; Enter
// applies a typed one, Esc cancels. The words are in its tooltip. It displays what the interaction layer says. It can be dragged off its place (`in_3471`).
export interface ChipWord { name: string; value: string }
export interface ChipField { /** said before the number, and after it: a surface clearance's sizes (`dec_clearance_tool`), a press on one opens the clearances */ before?: ChipWord[]; more?: ChipWord[]; /** there is no number to type: only the words */ plain?: true; /** a word before the number that says what it is the number of */ tag?: string; /** a count: a whole number, with no sign button and the number pad of a phone without a point (`in_2808`) */ whole?: true; /** the lock by the number can be pressed (`in_2066`) */ pullLock?: true; refused?: true; /** no lock by this number: it is not kept as a constraint (`in_4151`) */ noLock?: true; label: string; value: string; active: boolean; typed: boolean; short?: string; /** which numbered field of its operation it is, when the operation has several bubbles (a repeat has one per axis) */ index?: number; /** this field's own unit, when it differs from the bubble's */ unit?: string }
const isDegrees = (u: string): boolean => u === "deg" || u === "°";
export interface ChipHandlers {
  /** a field's text changed by typing in the bubble */
  entry(field: number, text: string): boolean | void;
  /** one of the words beside the number was pressed */
  more?(): void;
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
  el.style.cssText = bubbleCss(C.line, `position:fixed;left:0;top:0;display:none;z-index:${LAYER.window}`);
  host.appendChild(el);
  // where it was dragged to, from its spot: it stays there, following the view, until the bubble goes away or is of other numbers
  let held: [number, number] | null = null, heldFor = "", spot: [number, number] = [0, 0];
  const onScreen = (x: number, y: number): [number, number] => [Math.round(Math.max(4, Math.min(window.innerWidth - el.offsetWidth - 4, x))), Math.round(Math.max(4, Math.min(window.innerHeight - el.offsetHeight - 4, y)))];
  dragByHand(el, (left, top) => { const [x, y] = onScreen(left, top); held = [x - spot[0], y - spot[1]]; el.style.transform = `translate(${x}px,${y}px)`; });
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
      if (!fields || !fields.length) { hideWin(); el.style.display = "none"; sig = ""; inputs = []; held = null; return; }
      if (fields.length > TOO_MANY && !constraint) { el.style.display = "none"; sig = ""; inputs = []; showWin(fields, unit); return; }
      hideWin();
      const of = JSON.stringify(fields.map((f) => [f.label, f.index]));
      if (of !== heldFor) { heldFor = of; held = null; }
      const now = JSON.stringify([fields.map((f) => [f.label, f.index, f.unit, !!f.whole, f.tag, !!f.plain, f.before?.map((w) => w.name), f.more?.map((w) => w.name)]), unit, touch, constraint, fields.map((f) => !!f.pullLock), fields.map((f) => !!f.noLock), swap]);
      if (now !== sig) {
        sig = now;
        el.replaceChildren();
        if (swap && h.swap) { // the type of the round, and the button that makes it the other (pulling the arrow in or out does too; a typed number never does, `in_2131`)
          const b = document.createElement("span"), to = swap === "chamfer" ? "fillet" : "chamfer";
          // a little corner: rounded for a fillet, cut straight for a chamfer; the one that shows is the kind it is now, a press makes the other (`in_2133`)
          const path = swap === "chamfer" ? "M3 15 V9 L9 3 H15" : "M3 15 V9 Q3 3 9 3 H15"; // (the corner at the upper left)
          b.innerHTML = `<svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
          b.dataset.swap = "1"; // (the guide points at it)
          b.title = `This is a ${swap}: press to make it a ${to} instead`;
          b.style.cssText = `display:inline-flex;padding:${SPACE.hair};color:${C.faded};cursor:pointer;user-select:none;-webkit-user-select:none`; // (a drawing in the bubble like the lock, with no button behind it)
          b.addEventListener("pointerenter", () => { b.style.color = C.tealStrong; }); b.addEventListener("pointerleave", () => { b.style.color = C.faded; });
          b.addEventListener("pointerdown", (ev) => ev.preventDefault());
          b.addEventListener("click", (ev) => { ev.stopPropagation(); h.swap!(to); });
          el.appendChild(b);
        }
        const word = (w: ChipWord): void => { // (its value is written each time, below)
          const b = document.createElement("span"), name = document.createElement("span"), value = document.createElement("span");
          name.textContent = w.name; name.style.cssText = "opacity:.6";
          value.dataset.word = w.name; value.style.cssText = `font-weight:${WEIGHT.strong}`;
          b.style.cssText = `display:inline-flex;gap:${SPACE.tight};cursor:pointer;user-select:none;-webkit-user-select:none`;
          b.append(name, value);
          b.addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
          b.addEventListener("click", (ev) => { ev.stopPropagation(); h.more?.(); });
          el.appendChild(b);
        };
        inputs = fields.map((f, i) => {
          f.before?.forEach(word);
          const input = document.createElement("input");
          input.type = "text";
          input.dataset.chipLabel = f.label; // (the guide finds a number by its English name: the title is translated)
          plainField(input, f.whole ? "whole" : "text", fields.length > 1 ? { next: true } : {}); /* (one keypad for every number of a sketch or an operation, the dimension bubble's: its units, signs and fractions, `in_2953`) */ /* (the keypad has the ±: the bubble has none of its own, `in_2949`; Next goes to the other number, `in_2817`) */ // (a count has no point: the whole-number pad, `in_2808`; the short pad with no suggestions, `in_2811`)
          { const u = isDegrees(f.unit ?? unit) ? "°" : f.unit ?? unit; const name = `${f.label}${u ? ` (${u})` : ""}`; input.title = COARSE ? `${name}: type a number` : `${name}: type a number and press Enter`; } // (a count has no unit: no empty brackets)
          input.style.cssText = `width:${(fields.length > 1 ? 46 : 54) + (COARSE ? 10 : 0)}px;font:${fontOf(COARSE ? "large" : "body", "strong")};text-align:center;border:none;outline:none;background:transparent;padding:0${COARSE ? ";height:100%;min-height:40px" : ""}`; // (with a finger the type is 16 px: under that a phone's browser zooms the page when the field takes the focus, `in_2689`, `laptop-touch-small-targets-remain`)
          let taken = "";
          input.addEventListener("focus", () => { taken = input.value; input.select(); h.focus?.(true); });
          input.addEventListener("blur", () => h.focus?.(false));
          input.addEventListener("input", (ev) => {
            if (h.entry(f.index ?? i, input.value) !== false) { taken = input.value; return; }
            // only the refused signs are taken out, so a number they were typed over stays replaced: the old number came back and the next digits were added to it (30, then q15 over it, made 3015)
            const d = (ev as InputEvent).data ?? "", at = (input.selectionStart ?? 0) - d.length;
            const left = d !== "" && at >= 0 && input.value.slice(at, at + d.length) === d ? input.value.slice(0, at) + input.value.slice(at + d.length) : taken;
            if (left !== taken && h.entry(f.index ?? i, left) === false) { input.value = taken; return; }
            input.value = taken = left;
            { const c = Math.max(0, Math.min(at, left.length)); input.setSelectionRange(c, c); }
          }); // (a refused key does not stay in the box: it showed 1e9 and applied 1, `view-10`, `in_4151`)
          input.addEventListener("keydown", (ev) => {
            ev.stopPropagation(); // the keys typed here are for this bubble
            if (ev.key === "Enter") { ev.preventDefault(); h.enter(); input.blur(); } else if (ev.key === "Escape") { ev.preventDefault(); input.blur(); h.cancel(); }
            else if (ev.key === "Tab") { // (Tab goes to the next number on the page, of this bubble or of another, and round again: from a repeat's distance it left for the page and the count was never reached, `in_2689`, `multi-line-repeat-bar-fields-scattered`)
              const all = Array.from(document.querySelectorAll<HTMLInputElement>("input[data-chip-field]")).filter((q) => q.offsetParent !== null);
              const at = all.indexOf(input);
              if (at >= 0 && all.length > 1) { ev.preventDefault(); all[(at + (ev.shiftKey ? all.length - 1 : 1)) % all.length]!.focus(); }
            }
          });
          input.dataset.chipField = "1"; input.dataset.chipIndex = String(f.index ?? i); // (the guide points at one of several numbers)
          if (f.tag) { const word = document.createElement("span"); word.textContent = f.tag; word.style.cssText = "opacity:.6"; el.appendChild(word); }
          if (f.short) { const tag = document.createElement("span"); tag.textContent = f.short; tag.title = f.label; tag.style.cssText = `font-weight:${WEIGHT.heavy};opacity:.6`; el.appendChild(tag); }
          el.appendChild(input);
          if (isDegrees(f.unit ?? unit)) { const mark = document.createElement("span"); mark.textContent = "°"; mark.style.cssText = `font:${fontOf("body", "strong")};opacity:.65;margin-left:-3px`; el.appendChild(mark); } // (a degree value always has its mark, `in_434`)
          if ((constraint && !f.noLock) || f.pullLock) {
            const lock = document.createElement("span");
            lock.dataset.lock = String(i);
            lock.style.cssText = `display:inline-flex;padding:${SPACE.hair};pointer-events:none`;
            el.appendChild(lock);
          }
          if (f.plain) input.remove();
          f.more?.forEach(word);
          return input;
        });
      }
      for (const w of fields.flatMap((f) => [...(f.before ?? []), ...(f.more ?? [])])) { const v = el.querySelector(`[data-word="${w.name}"]`); if (v) v.textContent = w.value; }
      fields.forEach((f, i) => {
        const input = inputs[i]!;
        const lock = el.querySelector(`[data-lock="${i}"]`) as HTMLElement | null;
        if (lock) { paintLock(lock, !!f.typed && !f.refused, !!f.pullLock); lock.style.pointerEvents = f.pullLock ? "auto" : "none"; lock.title = f.typed && !f.refused ? "Locked: the number typed is also a constraint, this size is kept" : "Type a number and it becomes a constraint: the size is kept"; }
        if (lock && f.pullLock) { // (the lock of a pull's number can be pressed: it keeps the number in the step, `in_2066`)
          if (COARSE) { lock.style.padding = SPACE.loose; lock.style.marginRight = "-8px"; } // (a lock that is pressed has the bubble's height round it for a finger; one that only shows keeps its size, `in_2689`, `laptop-touch-small-targets-remain`)
          lock.title = lockTitle(!!f.typed && !f.refused);
          if (!lock.dataset.bound) { lock.dataset.bound = "1"; lock.addEventListener("pointerdown", (ev) => ev.preventDefault()); lock.addEventListener("click", (ev) => { ev.stopPropagation(); h.opLock(); }); }
        }
        input.style.textDecoration = f.active && fields.length > 1 ? `underline ${C.teal}` : "none";
        if (document.activeElement !== input) input.value = f.value; // what is being typed in the bubble is left alone
      });
      el.style.display = "flex";
      const w = el.offsetWidth;
      const hgt = el.offsetHeight;
      let [x, y] = at ?? [window.innerWidth / 2, window.innerHeight - 40];
      spot = [x, y];
      if (at) {
        // out past the tip of the arrow, away from its other end (to the right when there is no direction), so it never sits on the arrow
        let [ux, uy] = from ? [at[0] - from[0], at[1] - from[1]] : [0, 0];
        const l = Math.hypot(ux, uy);
        // (with no arrow it is the middle of the handles, the orb: it stands well off down and to the right, clear of the arrows and rings round it, `in_659`)
        const centred = l < 6;
        if (centred) [ux, uy] = [0.8, 0.6]; else [ux, uy] = [ux / l, uy / l];
        const gap = centred ? 56 : COARSE ? 36 : 18; // (a finger: the number stands a thumb's width off the arrow's tip, so the tip can be taken, `in_2808`)
        let dx = ux * (w / 2 + gap), dy = uy * (hgt / 2 + gap);
        // (an arrow that slants: that spot can still lie over the tip it stands off, and the bubble was then moved a whole step away from its arrow, a variable fillet's by 100 px; it goes out along the arrow until it is clear of the tip)
        const clear = COARSE ? 34 : 14;
        if (!centred && Math.abs(dx) < w / 2 + clear && Math.abs(dy) < hgt / 2 + clear) { const d = Math.min((w / 2 + gap) / Math.abs(ux), (hgt / 2 + gap) / Math.abs(uy)); dx = ux * d; dy = uy * d; }
        x += dx;
        y += dy;
      }
      // clear of what is given (the tips of the arrows, the finger's drag icons, the bubbles of the operation already put down) and inside the screen (`in_2808`)
      const [px, py] = held ? onScreen(spot[0] + held[0], spot[1] + held[1]) : standClear([x, y], w, hgt, avoid, { w: window.innerWidth, h: window.innerHeight }); // (one put somewhere by hand stays there)
      el.style.transform = `translate(${px}px,${py}px)`;
    },
  };
}
