// THE ONE WAIT SIGN (`in_2814`, `in_2817`): a small turning ring and a few words ("Opening the project…"), in the upper middle of the page (`in_3101`; it was in the bottom line, where it was easy to miss), for every wait there is: the geometry
// kernel at start, a project opened, a file made or read, a copy made, a model worked out. The person is never left wondering what is going on, and there is one sign for it, not several.
// A wait that can be stopped has its Cancel here too, after a few seconds; it keeps one height and the same words from start to end (the turning ring says it is not frozen), with room for the Cancel from the start. It never takes a press, but for the Cancel (pointer-events:none on the rest).
import { C, LAYER, RADIUS, SPACE, fontOf, lineOf, SPACE_PX } from "../shared/style.ts";
import { BAR_BTN, choiceRow, pillShape } from "./look.ts";

const SHOW_AFTER_MS = 250; // (a quick answer never flashes it)
const CANCEL_AFTER_MS = 3000; // (how long a wait that can be stopped has been up before it offers Cancel, `dec_work_limits_hold`)
export interface WaitOptions {
  /** the wait before the sign shows (ms; 0: at once) */
  delayMs?: number;
  /** what Cancel does; with none the wait offers no Cancel */
  cancel?: () => void;
  cancelTitle?: string;
  cancelAfterMs?: number;
}
/** The end of a wait (call it once the wait is over: more calls do nothing); `update` changes its words or its Cancel while it lasts. */
export type Wait = (() => void) & { update: (label: string, cancel?: (() => void) | null) => void };
interface Open { label: string; cancel: (() => void) | null; title: string; shown: boolean; offer: boolean; timers: ReturnType<typeof setTimeout>[] }
const plain = (label: string): string => label.replace(/[\s….]+$/, "");

export function createSpinner(onChange: () => void = () => {}) { // (`onChange`: the page draws again when the sign shows or goes, so the strip's height reaches the buttons above it, `in_2817`)
  const style = document.createElement("style");
  style.textContent = "@keyframes cadSpin{to{transform:rotate(360deg)}}"; // (a CSS turn: it keeps turning while the page's thread is busy drawing)
  document.head.appendChild(style);
  const el = document.createElement("span");
  el.dataset.spinner = "1";
  el.setAttribute("role", "status");
  el.style.cssText = pillShape({ height: BAR_BTN + 10, pad: SPACE_PX.wide, shadow: true, min: 0 }, `position:fixed;left:50%;top:max(70px, var(--under-list, 0px));transform:translateX(-50%);z-index:${LAYER.doneNotice};display:none;gap:${SPACE.row};height:auto;min-height:${BAR_BTN + 10}px;padding-block:${SPACE.tight};width:max-content;max-width:92vw;white-space:normal;pointer-events:none`); // (a message is the round pill, `dec_control_styles`; the words may wrap)
  const ring = document.createElement("span");
  ring.setAttribute("aria-hidden", "true");
  ring.style.cssText = `box-sizing:border-box;flex:none;width:14px;height:14px;border-radius:${RADIUS.circle};border:${lineOf(C.line, "bold")};border-top-color:${C.teal};animation:cadSpin .8s linear infinite`;
  const words = document.createElement("span");
  words.style.cssText = `font:${fontOf("notice")}`;
  const cancelRow = document.createElement("span");
  cancelRow.style.cssText = "display:none;pointer-events:auto";
  el.append(ring, words, cancelRow);
  const waits: Open[] = []; // (the waits that are on, the oldest first: the sign tells of the newest one that is shown)
  let drawn: Open | null = null, drawnOffer = "";
  const render = () => {
    onChange();
    let now: Open | null = null;
    for (const w of waits) if (w.shown) now = w;
    if (!now) { el.style.display = "none"; delete el.dataset.on; drawn = null; drawnOffer = ""; return; }
    el.style.display = "inline-flex"; el.dataset.on = "1";
    words.textContent = `${plain(now.label)}…`;
    const offer = now.offer && now.cancel ? now.title : "";
    if (now !== drawn || offer !== drawnOffer) {
      drawn = now; drawnOffer = offer;
      if (offer) { const w = now; choiceRow(cancelRow, [{ id: "cancel", text: "Cancel", title: offer, on: false }], () => w.cancel?.()); cancelRow.style.display = "inline-flex"; }
      else { cancelRow.replaceChildren(); cancelRow.style.display = "none"; }
    }
  };
  const stop = (w: Open) => { for (const t of w.timers) clearTimeout(t); w.timers = []; };
  return {
    el,
    /** a wait begins; the returned function ends it (also an exception ends it: put it in a `finally`). The sign shows after `delayMs` (0: at once) and tells of the newest wait that is on. */
    begin(label = "Working", o: WaitOptions = {}): Wait {
      const w: Open = { label, cancel: o.cancel ?? null, title: o.cancelTitle ?? "Stop working this out and take back what was begun (Esc does the same)", shown: false, offer: false, timers: [] };
      waits.push(w);
      const later = (ms: number, fn: () => void) => { if (ms <= 0) fn(); else w.timers.push(setTimeout(fn, ms)); };
      later(o.delayMs ?? SHOW_AFTER_MS, () => { w.shown = true; render(); });
      later(o.cancelAfterMs ?? CANCEL_AFTER_MS, () => { w.offer = true; render(); });
      let ended = false;
      const end = (() => {
        if (ended) return;
        ended = true;
        stop(w);
        const at = waits.indexOf(w);
        if (at >= 0) waits.splice(at, 1);
        render();
      }) as Wait;
      end.update = (text, cancel) => { if (ended) return; w.label = text; if (cancel !== undefined) w.cancel = cancel; render(); };
      render();
      return end;
    },
    /** runs the wait of a promise (or of a function that makes one) under the sign: it is cleared on success, on an error and when the promise is cancelled */
    async wrap<T>(label: string, p: Promise<T> | (() => Promise<T>), o: WaitOptions = {}): Promise<T> {
      const end = this.begin(label, o);
      try { return await (typeof p === "function" ? p() : p); } finally { end(); }
    },
    active: () => waits.length > 0,
  };
}
