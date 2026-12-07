import { iconSvg } from "./icons.ts";
import { bubbleCss, WINDOW, ICON_AT } from "./look.ts";
import { slot, SLOT, slotHeader } from "./slot.ts";
// The value bubble (`in_124`, `in_127`): while an operation or a tool runs, a small bubble like a constraint's number sits by what it sets (the tip of the push / pull arrow, the edge, the
// middle of the handles) and takes a typed number: the amount to push or pull, the fillet or chamfer size, the angle, the distance. It shows the live value while an arrow is dragged; Enter
// applies a typed one, Esc cancels. The words are in its tooltip. It displays what the interaction layer says.
export interface ChipField { /** the lock by the number can be pressed (`in_2066`) */ pullLock?: true; label: string; value: string; active: boolean; typed: boolean; short?: string; /** which numbered field of its operation it is, when the operation has several bubbles (a repeat has one per axis) */ index?: number; /** this field's own unit, when it differs from the bubble's */ unit?: string }
const isDegrees = (u: string): boolean => u === "deg" || u === "°";
export interface ChipHandlers {
  /** a field's text changed by typing in the bubble */
  entry(field: number, text: string): void;
  /** the lock by the number of a pull, a push or a round was pressed (`in_2066`) */
  opLock(): void;
  enter(): void;
  cancel(): void;
}

/** more numbers than this do not fit a bubble by the geometry: they stand in a window of the History kind, one row each, as the gear creator's do (`in_2125`, `in_2128`) */
const TOO_MANY = 4;
export function createChip(host: HTMLElement, h: ChipHandlers) {
  const el = document.createElement("div");
  el.style.cssText = bubbleCss("#d6d7db", "position:fixed;left:0;top:0;display:none;gap:4px;padding:0 6px;z-index:9");
  host.appendChild(el);
  let sig = "";
  let inputs: HTMLInputElement[] = [];
  let inWin = false;
  const bubbleStyle = el.style.cssText;
  const leaveWindow = (): void => { if (!inWin) return; inWin = false; slot.leave("chip"); el.style.cssText = bubbleStyle; sig = ""; };
  return {
    /** Where the bubble is on the page now (null while it is hidden): the switch beside the handles keeps off it. */
    rect(): DOMRect | null { return el.style.display === "none" ? null : el.getBoundingClientRect(); },
    /** `at`: what the bubble is by, in pixels (null: the bottom middle); `from`: the other end of the arrow `at` is the tip of, so the bubble stands out past the tip */
    update(fields: ChipField[] | null, unit: string, at: [number, number] | null, from: [number, number] | null = null, through = false, touch = false, constraint = false, opacity = 1) {
      el.style.opacity = String(opacity); // (a number that fades away, `in_439`)
      el.style.pointerEvents = through ? "none" : ""; // while a figure is being drawn its size is typed on the keyboard: the pointer passes over the bubble, so it cannot swallow the moves and clicks of drawing
      if (!fields || !fields.length) { leaveWindow(); el.style.display = "none"; sig = ""; inputs = []; return; }
      const win = fields.length > TOO_MANY && !constraint;
      if (!win) leaveWindow();
      else if (!inWin) {
        inWin = true; sig = "";
        el.style.cssText = `position:fixed;left:${SLOT.left}px;top:${SLOT.top}px;width:${SLOT.width}px;max-width:calc(100vw - ${2 * SLOT.left}px);max-height:${SLOT.maxHeight};overflow-y:auto;box-sizing:border-box;display:none;flex-direction:column;gap:2px;z-index:9;transform:none;` + WINDOW;
        slot.take("chip", el, h.cancel);
      }
      const now = JSON.stringify([fields.map((f) => [f.label, f.index, f.unit]), unit, touch, constraint, fields.map((f) => !!f.pullLock), win]);
      if (now !== sig) {
        sig = now;
        el.replaceChildren();
        if (win) el.appendChild(slotHeader("Sizes along the edge"));
        const into = el; // (a row of its own for each number in the window)
        inputs = fields.map((f, i) => {
          const el = win ? document.createElement("div") : into;
          if (win) { el.style.cssText = "display:flex;align-items:center;gap:8px;padding:2px 8px"; into.appendChild(el); }
          const input = document.createElement("input");
          input.type = "text";
          input.inputMode = "decimal";
          input.autocomplete = "off";
          input.title = `${f.label} (${isDegrees(f.unit ?? unit) ? "°" : f.unit ?? unit}): type a number and press Enter`;
          input.style.cssText = `width:${fields.length > 1 ? 46 : 54}px;font:600 13px system-ui,sans-serif;text-align:center;border:none;outline:none;background:transparent;padding:0`;
          input.addEventListener("focus", () => input.select());
          input.addEventListener("input", () => h.entry(f.index ?? i, input.value));
          input.addEventListener("keydown", (ev) => {
            ev.stopPropagation(); // the keys typed here are for this bubble
            if (ev.key === "Enter") { ev.preventDefault(); h.enter(); input.blur(); } else if (ev.key === "Escape") { ev.preventDefault(); input.blur(); h.cancel(); }
          });
          if (f.short) { const tag = document.createElement("span"); tag.textContent = win ? f.label : f.short; tag.title = f.label; tag.style.cssText = win ? "flex:1;font-weight:600;font-size:13px" : "font-weight:700;opacity:.6"; el.appendChild(tag); }
          if (touch) {
            // a phone's number keyboard has no minus: a button flips the sign of the number in the field (an inward offset, a move back), `in_292`; it stands on the left so the lock on the right is clear of it (`in_384`)
            const sign = document.createElement("span");
            sign.textContent = "±";
            sign.title = "Change the sign (a minus)";
            sign.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:26px;height:22px;border-radius:11px;background:#eef0f2;font:700 14px system-ui,sans-serif;cursor:pointer;user-select:none;-webkit-user-select:none";
            sign.addEventListener("pointerdown", (ev) => ev.preventDefault()); // (the field keeps the focus and the keyboard)
            sign.addEventListener("click", (ev) => { ev.stopPropagation(); const v = input.value; input.value = v.startsWith("-") ? v.slice(1) : `-${v}`; h.entry(f.index ?? i, input.value); input.focus(); });
            el.appendChild(sign);
          }
          el.appendChild(input);
          if (isDegrees(f.unit ?? unit)) { const mark = document.createElement("span"); mark.textContent = "°"; mark.style.cssText = "font:600 13px system-ui,sans-serif;opacity:.65;margin-left:-3px"; el.appendChild(mark); } // (a degree value always has its mark, `in_434`)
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
        if (lock) { const key = f.typed ? "lock" : "unlock"; if (lock.dataset.k !== key) { lock.dataset.k = key; lock.innerHTML = iconSvg(key); } lock.style.color = f.typed ? "#1a8f8b" : "#8a8c91"; lock.title = f.typed ? "Locked: the number typed is also a constraint, this size is kept" : "Type a number and it becomes a constraint: the size is kept"; }
        if (lock && f.pullLock) { // (the lock of a pull's number can be pressed: it keeps the number in the step, `in_2066`)
          lock.style.pointerEvents = "auto"; lock.style.cursor = "pointer";
          lock.title = f.typed ? "Locked: this number is kept (press to let it go)" : "Press to keep this number: the arrow and typing leave it as it is";
          if (!lock.dataset.bound) { lock.dataset.bound = "1"; lock.addEventListener("pointerdown", (ev) => ev.preventDefault()); lock.addEventListener("click", (ev) => { ev.stopPropagation(); h.opLock(); }); }
        }
        input.style.textDecoration = f.active && fields.length > 1 ? "underline #1ab8b3" : "none";
        if (document.activeElement !== input) input.value = f.value; // what is being typed in the bubble is left alone
      });
      el.style.display = "flex";
      if (win) return; // (the window stands in its place)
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
        const gap = centred ? 56 : 18;
        x += ux * (w / 2 + gap);
        y += uy * (hgt / 2 + gap);
      }
      el.style.transform = `translate(${Math.round(Math.max(4, Math.min(window.innerWidth - w - 4, x - w / 2)))}px,${Math.round(Math.max(4, Math.min(window.innerHeight - hgt - 4, y - hgt / 2)))}px)`;
    },
  };
}
