// A bubble drawn apart from the constraint bubbles (a value bubble, `chip.ts`; a clearance's size, `fitbubbles.ts`) can be dragged off to where it reads better, as those can (`in_1900`, `in_3471`): a press that
// moves further than a click does carries it, and the click that would follow does nothing. The caller keeps where it was put, relative to its spot, and puts it there.
import { settings } from "../shared/settings.ts";

/** `moved`: the left and the top the bubble has been carried to, on the page. */
export function dragByHand(el: HTMLElement, moved: (left: number, top: number) => void): void {
  let swallow = false; // the click that ends a drag is not a click on the bubble
  el.style.touchAction = "none";
  el.addEventListener("pointerdown", (ev) => {
    swallow = false;
    const field = ev.target instanceof HTMLInputElement ? ev.target : null;
    if (ev.button !== 0 || (field && document.activeElement === field)) return; // (in a box that is being typed in, a drag selects its text)
    const box = el.getBoundingClientRect(), id = ev.pointerId;
    if (field) ev.preventDefault(); // (not given the focus at the press, or a drag from the box drags the text that focus selects, and the bubble stops; the click below gives it)
    let going = false;
    const move = (m: PointerEvent): void => {
      if (m.pointerId !== id) return;
      const dx = m.clientX - ev.clientX, dy = m.clientY - ev.clientY;
      if (!going && Math.hypot(dx, dy) <= settings.sketch.bubbleDragPx) return;
      going = true;
      el.style.userSelect = "none";
      moved(box.left + dx, box.top + dy);
    };
    const end = (m: PointerEvent): void => {
      if (m.pointerId !== id) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (going) { swallow = true; el.style.userSelect = ""; setTimeout(() => { swallow = false; }, 0); }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  });
  el.addEventListener("click", (ev) => {
    if (swallow) { swallow = false; ev.stopPropagation(); ev.preventDefault(); }
    else if (ev.target instanceof HTMLInputElement && document.activeElement !== ev.target) ev.target.focus();
  }, true);
}
