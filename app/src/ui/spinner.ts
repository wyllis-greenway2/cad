// The loading sign (`in_2754`): a small turning ring that stands before the words of the bottom line while the page loads or the kernel is worked on, once the wait is longer than a moment.
// It is no bubble of its own: it lives in the bottom line (`#status`), which `notices.ts` puts it at the front of whenever it rewrites the line. It never takes a press (pointer-events:none).
import { C, RADIUS, SPACE, lineOf } from "../shared/style.ts";

const SHOW_AFTER_MS = 250; // (a quick answer never flashes it)
export function createSpinner() {
  const style = document.createElement("style");
  style.textContent = "@keyframes cadSpin{to{transform:rotate(360deg)}}"; // (a CSS turn: it keeps turning while the page's thread is busy drawing)
  document.head.appendChild(style);
  const el = document.createElement("span");
  el.dataset.spinner = "1";
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = `display:none;box-sizing:border-box;width:14px;height:14px;vertical-align:middle;margin-right:${SPACE.row};border-radius:${RADIUS.circle};border:${lineOf(C.lineSoft, "bold")};border-top-color:${C.teal};animation:cadSpin .8s linear infinite;pointer-events:none`;
  let open = 0;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const hide = () => { el.style.display = "none"; delete el.dataset.on; };
  return {
    el,
    /** a wait begins; the returned function ends it. The ring shows after `delayMs` (0: at once) while any wait is open. */
    begin(delayMs = SHOW_AFTER_MS): () => void {
      open++;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const show = () => { if (open > 0) { el.style.display = "inline-block"; el.dataset.on = "1"; } };
      if (delayMs <= 0) show(); else { timer = setTimeout(() => { timers.delete(timer!); show(); }, delayMs); timers.add(timer); }
      let ended = false;
      return () => {
        if (ended) return;
        ended = true;
        open--;
        if (timer) { clearTimeout(timer); timers.delete(timer); }
        if (open <= 0) { open = 0; for (const t of timers) clearTimeout(t); timers.clear(); hide(); }
      };
    },
    /** runs the wait of a promise (or of a function that makes one) under the ring */
    async wrap<T>(p: Promise<T> | (() => Promise<T>), delayMs = SHOW_AFTER_MS): Promise<T> {
      const end = this.begin(delayMs);
      try { return await (typeof p === "function" ? p() : p); } finally { end(); }
    },
    active: () => open > 0,
  };
}
