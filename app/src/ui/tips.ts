// Info bubbles for a finger (`in_300`): a phone has no hover, so the tooltip of a button (its `title`) shows when it is pressed and held; the press that showed it does not click the button.
import { touchWords } from "../shared/words.ts";
const HOLD_MS = 450;

/** Install once: a held press on anything that has a title (or sits in something that has) says the title in the bottom bar's line (no bubble of its own, `in_2754`), until a moment has passed. `say` puts the words there; `clear` takes them away if they are still the ones shown. */
export function installTouchTips(say: (text: string) => void, clear: (text: string) => void, doc: Document = document): void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let shown = false;
  let start: [number, number] = [0, 0];
  let said = "";
  const hide = () => { if (hideTimer) clearTimeout(hideTimer); hideTimer = null; if (said) clear(said); said = ""; };
  const cancel = () => { if (timer) clearTimeout(timer); timer = null; };
  doc.addEventListener("pointerdown", (e) => {
    cancel();
    shown = false;
    start = [e.clientX, e.clientY];
    if (e.pointerType !== "touch") return;
    const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("[title]");
    const text = el?.getAttribute("title");
    if (!el || !text) { hide(); return; }
    timer = setTimeout(() => {
      shown = true;
      if (hideTimer) clearTimeout(hideTimer);
      said = touchWords(text); // (a finger holds: the words are a finger's, `in_2749` item 4)
      say(said);
      hideTimer = setTimeout(hide, 4000);
    }, HOLD_MS);
  }, true);
  doc.addEventListener("pointerup", cancel, true);
  doc.addEventListener("pointercancel", cancel, true);
  doc.addEventListener("pointermove", (e) => { if (e.pointerType === "touch" && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 12) cancel(); }, true); // (a finger that moves is not holding)
  // the press that showed a bubble is not a click on the button
  doc.addEventListener("click", (e) => { if (shown) { e.stopPropagation(); e.preventDefault(); shown = false; } }, true);
}
